//! Interest calculation batch job (`CBACT04C` / `INTCALC.jcl`).

use anyhow::Result;
use carddemo_core::{
    dates::db2_timestamp,
    db::Db,
    models::{Account, CardXref, DisclosureGroup, JobArtifact, TranCatBalance, Transaction},
    money::Money,
};
use chrono::Utc;
use futures::TryStreamExt;
use mongodb::bson::doc;
use rust_decimal_macros::dec;
use serde_json::Value;
use std::collections::HashMap;
use std::fmt::Write;

use crate::{format::format_transaction_record, jobs::JobOutcome};

/// `INTCALC` (`CBACT04C`) — Calculate monthly interest per `tran_cat_balances` record,
/// write system interest transactions to `system_transactions`, and update `accounts`.
///
/// Mirrors `app/cbl/CBACT04C.cbl`:
/// - `1000-TCATBALF-GET-NEXT` (sequential by `acctId`, `typeCd`, `catCd`)
/// - `1050-UPDATE-ACCOUNT` (adds `ws_total_int` to `curr_bal`, resets `curr_cyc_credit`/`curr_cyc_debit` to 0)
/// - `1200-GET-INTEREST-RATE` (looks up `disclosure_groups` by `groupId`, falling back to `"DEFAULT"`)
/// - `1300-COMPUTE-INTEREST` (`(balance * int_rate) / 1200`, truncated to 2 decimals per COBOL `COMPUTE` without `ROUNDED`)
/// - `1300-B-WRITE-TX` (writes `typeCd = "01"`, `catCd = 5`, `source = "System"`, `desc = "Int. for a/c <acctId>"`)
///
/// Params:
/// - `runDate`: 10-char PARM date (e.g. `"2022071800"`), defaults to today's `YYYYMMDD00`
/// - `procTs`: optional DB2 timestamp override for deterministic tests
pub async fn run_intcalc(db: &Db, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF PROGRAM CBACT04C")?;

    let raw_run_date = params
        .get("runDate")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| format!("{}00", Utc::now().format("%Y%m%d")));
    let parm_date: String = format!("{raw_run_date:<10}").chars().take(10).collect();

    let override_ts = params
        .get("procTs")
        .and_then(|v| v.as_str())
        .map(String::from);

    let force = params
        .get("force")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if !force {
        let filter = doc! {
            "source": "System",
            "tranId": {
                "$gte": format!("{parm_date}000000"),
                "$lte": format!("{parm_date}999999"),
            },
        };
        let in_sys = db
            .system_transactions()
            .count_documents(filter.clone())
            .await?;
        let in_main = db.transactions().count_documents(filter).await?;
        if in_sys > 0 || in_main > 0 {
            writeln!(
                log,
                "INTEREST ALREADY CALCULATED FOR RUN DATE {parm_date} (system_transactions={in_sys}, transactions={in_main}); SKIPPING TO AVOID DOUBLE-CHARGING"
            )?;
            writeln!(log, "END OF EXECUTION OF PROGRAM CBACT04C")?;
            return Ok(JobOutcome::with_rc(4, log, Vec::new()));
        }
    }

    // Clear staging collection (replaces SYSTRAN(+1) DISP=(NEW,CATLG,DELETE))
    db.system_transactions().delete_many(doc! {}).await?;

    // Load TCATBALF in KSDS key order: (acctId, typeCd, catCd)
    let tcatbals: Vec<TranCatBalance> = db
        .tran_cat_balances()
        .find(doc! {})
        .sort(doc! { "acctId": 1, "typeCd": 1, "catCd": 1 })
        .await?
        .try_collect()
        .await?;

    let mut accts: HashMap<i64, Account> = HashMap::new();
    let mut cursor = db.accounts().find(doc! {}).await?;
    while let Some(a) = cursor.try_next().await? {
        accts.insert(a.acct_id, a);
    }

    // XREF AIX by acctId (take first cardNum in ascending order, matching AIX primary sequence)
    let mut xrefs_by_acct: HashMap<i64, CardXref> = HashMap::new();
    let mut cursor = db
        .card_xref()
        .find(doc! {})
        .sort(doc! { "acctId": 1, "cardNum": 1 })
        .await?;
    while let Some(x) = cursor.try_next().await? {
        xrefs_by_acct.entry(x.acct_id).or_insert(x);
    }

    let mut disc_groups: HashMap<(String, String, i32), DisclosureGroup> = HashMap::new();
    let mut cursor = db.disclosure_groups().find(doc! {}).await?;
    while let Some(d) = cursor.try_next().await? {
        disc_groups.insert(
            (
                d.acct_group_id.clone(),
                d.tran_type_cd.clone(),
                d.tran_cat_cd,
            ),
            d,
        );
    }

    let mut ws_last_acct_num: Option<i64> = None;
    let mut ws_first_time = true;
    let mut ws_total_int = Money::ZERO;
    let mut ws_tranid_suffix: u64 = 0;
    let mut sys_txns: Vec<Transaction> = Vec::new();
    let mut systran_lines = String::new();
    let mut updated_accts: Vec<(Account, Money)> = Vec::new();
    let mut current_acct: Option<Account> = None;
    let mut current_xref: Option<CardXref> = None;

    for tcb in &tcatbals {
        if ws_last_acct_num != Some(tcb.acct_id) {
            if !ws_first_time {
                // 1050-UPDATE-ACCOUNT for previous account
                if let Some(mut prev) = current_acct.take() {
                    prev.curr_bal += ws_total_int;
                    prev.curr_cyc_credit = Money::ZERO;
                    prev.curr_cyc_debit = Money::ZERO;
                    updated_accts.push((prev, ws_total_int));
                }
            } else {
                ws_first_time = false;
            }
            ws_total_int = Money::ZERO;
            ws_last_acct_num = Some(tcb.acct_id);
            current_acct = accts.get(&tcb.acct_id).cloned();
            current_xref = xrefs_by_acct.get(&tcb.acct_id).cloned();
        }

        let Some(acct) = current_acct.as_ref() else {
            writeln!(log, "ACCOUNT {:011} NOT FOUND", tcb.acct_id)?;
            continue;
        };

        // 1200-GET-INTEREST-RATE (groupId, then DEFAULT fallback)
        let rate = match disc_groups.get(&(acct.group_id.clone(), tcb.type_cd.clone(), tcb.cat_cd))
        {
            Some(dg) => dg.int_rate,
            None => {
                writeln!(log, "DISCLOSURE GROUP RECORD MISSING")?;
                writeln!(log, "TRY WITH DEFAULT GROUP CODE")?;
                disc_groups
                    .get(&("DEFAULT".to_string(), tcb.type_cd.clone(), tcb.cat_cd))
                    .map(|dg| dg.int_rate)
                    .unwrap_or(Money::ZERO)
            }
        };

        if rate != Money::ZERO {
            // 1300-COMPUTE-INTEREST: (TRAN-CAT-BAL * DIS-INT-RATE) / 1200 (truncated to 2 decimals)
            let raw = (tcb.balance.0 * rate.0) / dec!(1200);
            let monthly_int = Money(raw).truncated();
            ws_total_int += monthly_int;

            // 1300-B-WRITE-TX
            ws_tranid_suffix += 1;
            let ts = match &override_ts {
                Some(t) => t.clone(),
                None => db2_timestamp(Utc::now().naive_utc()),
            };
            let card_num = current_xref
                .as_ref()
                .map(|x| x.card_num.clone())
                .unwrap_or_default();
            let tx = Transaction {
                tran_id: format!("{parm_date}{ws_tranid_suffix:06}"),
                type_cd: "01".to_string(),
                cat_cd: 5,
                source: "System".to_string(),
                desc: format!("Int. for a/c {:011}", acct.acct_id),
                amt: monthly_int,
                merchant_id: 0,
                merchant_name: String::new(),
                merchant_city: String::new(),
                merchant_zip: String::new(),
                card_num,
                orig_ts: ts.clone(),
                proc_ts: ts,
            };
            writeln!(systran_lines, "{}", format_transaction_record(&tx))?;
            sys_txns.push(tx);
        }
    }

    // Note: CBACT04C lines 188-222 exit the PERFORM UNTIL END-OF-FILE = 'Y' loop
    // immediately on EOF without calling 1050-UPDATE-ACCOUNT for the final account.
    // We preserve this exact COBOL behavior for 100% parity with CBACT04C.

    // Add the interest instead of rewriting the balance read at start (online updates are kept).
    for (acct, interest) in &updated_accts {
        db.accounts()
            .update_one(
                doc! { "acctId": acct.acct_id },
                doc! {
                    "$inc": { "currBal": interest.to_bson() },
                    "$set": {
                        "currCycCredit": Money::ZERO.to_bson(),
                        "currCycDebit": Money::ZERO.to_bson(),
                    },
                },
            )
            .await?;
    }
    if !sys_txns.is_empty() {
        db.system_transactions().insert_many(&sys_txns).await?;
    }

    writeln!(
        log,
        "INTEREST TRANSACTIONS GENERATED :{:09}",
        sys_txns.len()
    )?;
    writeln!(log, "END OF EXECUTION OF PROGRAM CBACT04C")?;

    let mut artifacts = Vec::new();
    if !systran_lines.is_empty() {
        artifacts.push(JobArtifact {
            name: "SYSTRAN".to_string(),
            content_type: "text/plain".to_string(),
            content: systran_lines,
        });
    }

    Ok(JobOutcome::ok(log, artifacts))
}
