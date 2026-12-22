//! Daily transaction verification (`CBTRN01C`) and posting (`CBTRN02C` / `POSTTRAN.jcl`).

use anyhow::Result;
use carddemo_core::{
    dates::db2_timestamp,
    db::Db,
    models::{Account, CardXref, DailyReject, JobArtifact, TranCatBalance, Transaction},
    money::Money,
};
use chrono::Utc;
use futures::TryStreamExt;
use mongodb::{bson::doc, options::ReplaceOptions};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fmt::Write;

use crate::{format::format_reject_record, jobs::JobOutcome};

/// `CBTRN01C` — Daily transaction verification against `card_xref` and `accounts`.
///
/// Mirrors `app/cbl/CBTRN01C.cbl`: reads `daily_transactions`, verifies each card
/// exists in `card_xref` and its account exists in `accounts`.
pub async fn run_verifytran(db: &Db, _params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF PROGRAM CBTRN01C")?;

    let txns: Vec<Transaction> = db
        .daily_transactions()
        .find(doc! {})
        .await?
        .try_collect()
        .await?;

    let mut xrefs: HashMap<String, CardXref> = HashMap::new();
    let mut cursor = db.card_xref().find(doc! {}).await?;
    while let Some(x) = cursor.try_next().await? {
        xrefs.insert(x.card_num.clone(), x);
    }

    let mut accts: HashMap<i64, Account> = HashMap::new();
    let mut cursor = db.accounts().find(doc! {}).await?;
    while let Some(a) = cursor.try_next().await? {
        accts.insert(a.acct_id, a);
    }

    let mut missing_cards = 0usize;
    let mut missing_accts = 0usize;

    for t in &txns {
        match xrefs.get(&t.card_num) {
            Some(xref) => {
                writeln!(
                    log,
                    "SUCCESSFUL READ OF XREF - CARD: {} ACCT: {:011}",
                    xref.card_num, xref.acct_id
                )?;
                if !accts.contains_key(&xref.acct_id) {
                    missing_accts += 1;
                    writeln!(
                        log,
                        "ACCOUNT {:011} NOT FOUND FOR CARD {}",
                        xref.acct_id, t.card_num
                    )?;
                }
            }
            None => {
                missing_cards += 1;
                writeln!(
                    log,
                    "CARD NUMBER {} COULD NOT BE VERIFIED. SKIPPING TRANSACTION ID-{}",
                    t.card_num, t.tran_id
                )?;
            }
        }
    }

    writeln!(
        log,
        "CBTRN01C SUMMARY: VERIFIED={}, MISSING_CARDS={}, MISSING_ACCTS={}",
        txns.len(),
        missing_cards,
        missing_accts
    )?;
    writeln!(log, "END OF EXECUTION OF PROGRAM CBTRN01C")?;

    let rc = if missing_cards > 0 || missing_accts > 0 {
        4
    } else {
        0
    };
    Ok(JobOutcome::with_rc(rc, log, Vec::new()))
}

/// `POSTTRAN` (`CBTRN02C`) — Post daily transactions to `transactions`, updating
/// `accounts` and `tran_cat_balances`, and recording rejects in `daily_rejects`.
///
/// Mirrors `app/cbl/CBTRN02C.cbl` paragraphs:
/// - `1500-VALIDATE-TRAN` (`1500-A-LOOKUP-XREF`, `1500-B-LOOKUP-ACCT`)
/// - `2000-POST-TRANSACTION` (`2700-UPDATE-TCATBAL`, `2800-UPDATE-ACCOUNT-REC`, `2900-WRITE-TRANSACTION-FILE`)
/// - `2500-WRITE-REJECT-REC`
///
/// Optional params:
/// - `verify`: `true` to run `CBTRN01C` verification before `CBTRN02C`
/// - `procTs`: override DB2 processing timestamp (used in deterministic tests)
pub async fn run_posttran(db: &Db, job_id: &str, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();

    if params
        .get("verify")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        let verify_out = run_verifytran(db, params).await?;
        log.push_str(&verify_out.log);
    }

    writeln!(log, "START OF EXECUTION OF PROGRAM CBTRN02C")?;

    let override_ts = params
        .get("procTs")
        .and_then(|v| v.as_str())
        .map(String::from);

    let daily_txns: Vec<Transaction> = db
        .daily_transactions()
        .find(doc! {})
        .await?
        .try_collect()
        .await?;

    let mut xrefs: HashMap<String, CardXref> = HashMap::new();
    let mut cursor = db.card_xref().find(doc! {}).await?;
    while let Some(x) = cursor.try_next().await? {
        xrefs.insert(x.card_num.clone(), x);
    }

    let mut accts: HashMap<i64, Account> = HashMap::new();
    let mut cursor = db.accounts().find(doc! {}).await?;
    while let Some(a) = cursor.try_next().await? {
        accts.insert(a.acct_id, a);
    }

    let orig_accts = accts.clone();

    let mut tcatbals: HashMap<(i64, String, i32), TranCatBalance> = HashMap::new();
    let mut cursor = db.tran_cat_balances().find(doc! {}).await?;
    while let Some(b) = cursor.try_next().await? {
        tcatbals.insert((b.acct_id, b.type_cd.clone(), b.cat_cd), b);
    }

    let mut existing_tran_ids: HashSet<String> = HashSet::new();
    let mut cursor = db.transactions().find(doc! {}).await?;
    while let Some(t) = cursor.try_next().await? {
        existing_tran_ids.insert(t.tran_id);
    }
    // A clearing TRANBKP moves posted transactions to the backup collection.
    let mut cursor = db.transaction_backups().find(doc! {}).await?;
    while let Some(t) = cursor.try_next().await? {
        existing_tran_ids.insert(t.tran_id);
    }

    let mut tran_count: u64 = 0;
    let mut skipped_count: u64 = 0;
    let mut reject_count: u64 = 0;
    let mut reject_lines = String::new();
    let mut new_rejects: Vec<DailyReject> = Vec::new();
    let mut posted_txns: Vec<Transaction> = Vec::new();
    let mut dirty_accts: HashMap<i64, Account> = HashMap::new();
    let mut dirty_tcatbals: HashMap<(i64, String, i32), TranCatBalance> = HashMap::new();

    for tran in daily_txns {
        if existing_tran_ids.contains(&tran.tran_id) {
            skipped_count += 1;
            continue;
        }
        tran_count += 1;
        let mut reason_code: i32 = 0;
        let mut reason_desc = String::new();

        // 1500-A-LOOKUP-XREF
        let maybe_acct_id = match xrefs.get(&tran.card_num) {
            Some(xref) => Some(xref.acct_id),
            None => {
                reason_code = 100;
                reason_desc = "INVALID CARD NUMBER FOUND".to_string();
                None
            }
        };

        // 1500-B-LOOKUP-ACCT
        if let Some(acct_id) = maybe_acct_id {
            match accts.get(&acct_id) {
                None => {
                    reason_code = 101;
                    reason_desc = "ACCOUNT RECORD NOT FOUND".to_string();
                }
                Some(acct) => {
                    // CBTRN02C lines 413-431: check overlimit, then expiration.
                    // Note: COBOL evaluates both IFs sequentially, so expiration overwrites 102.
                    let ws_temp_bal = acct.curr_cyc_credit - acct.curr_cyc_debit + tran.amt;
                    if acct.credit_limit < ws_temp_bal {
                        reason_code = 102;
                        reason_desc = "OVERLIMIT TRANSACTION".to_string();
                    }
                    let orig_date = tran.orig_ts.get(..10).unwrap_or(&tran.orig_ts);
                    if acct.expiration_date.as_str() < orig_date {
                        reason_code = 103;
                        reason_desc = "TRANSACTION RECEIVED AFTER ACCT EXPIRATION".to_string();
                    }
                }
            }
        }

        if reason_code == 0 {
            let acct_id = maybe_acct_id.expect("valid xref guarantees acct_id");
            let proc_ts = match &override_ts {
                Some(ts) => ts.clone(),
                None => db2_timestamp(Utc::now().naive_utc()),
            };

            // 2700-UPDATE-TCATBAL
            let key = (acct_id, tran.type_cd.clone(), tran.cat_cd);
            let tcb = match tcatbals.get_mut(&key) {
                Some(existing) => {
                    existing.balance += tran.amt;
                    existing.clone()
                }
                None => {
                    writeln!(
                        log,
                        "TCATBAL record not found for key : {:011}{}{:04}.. Creating.",
                        acct_id, tran.type_cd, tran.cat_cd
                    )?;
                    let created = TranCatBalance {
                        acct_id,
                        type_cd: tran.type_cd.clone(),
                        cat_cd: tran.cat_cd,
                        balance: tran.amt,
                    };
                    tcatbals.insert(key.clone(), created.clone());
                    created
                }
            };
            dirty_tcatbals.insert(key, tcb);

            // 2800-UPDATE-ACCOUNT-REC
            if let Some(acct) = accts.get_mut(&acct_id) {
                acct.curr_bal += tran.amt;
                if tran.amt >= Money::ZERO {
                    acct.curr_cyc_credit += tran.amt;
                } else {
                    acct.curr_cyc_debit += tran.amt;
                }
                dirty_accts.insert(acct_id, acct.clone());
            }

            // 2900-WRITE-TRANSACTION-FILE
            existing_tran_ids.insert(tran.tran_id.clone());
            let mut posted = tran;
            posted.proc_ts = proc_ts;
            posted_txns.push(posted);
        } else {
            // 2500-WRITE-REJECT-REC
            reject_count += 1;
            let reject = DailyReject {
                transaction: tran,
                reason_code,
                reason_desc,
                job_id: job_id.to_string(),
            };
            writeln!(reject_lines, "{}", format_reject_record(&reject))?;
            new_rejects.push(reject);
        }
    }

    // Persist changes to MongoDB
    let upsert = ReplaceOptions::builder().upsert(true).build();
    // Apply deltas so online updates made while the job ran are kept.
    for acct in dirty_accts.values() {
        let orig = &orig_accts[&acct.acct_id];
        db.accounts()
            .update_one(
                doc! { "acctId": acct.acct_id },
                doc! { "$inc": {
                    "currBal": (acct.curr_bal - orig.curr_bal).to_bson(),
                    "currCycCredit": (acct.curr_cyc_credit - orig.curr_cyc_credit).to_bson(),
                    "currCycDebit": (acct.curr_cyc_debit - orig.curr_cyc_debit).to_bson(),
                } },
            )
            .await?;
    }
    for tcb in dirty_tcatbals.values() {
        db.tran_cat_balances()
            .replace_one(
                doc! {
                    "acctId": tcb.acct_id,
                    "typeCd": &tcb.type_cd,
                    "catCd": tcb.cat_cd,
                },
                tcb,
            )
            .with_options(upsert.clone())
            .await?;
    }
    for posted in &posted_txns {
        db.transactions()
            .replace_one(doc! { "tranId": &posted.tran_id }, posted)
            .with_options(upsert.clone())
            .await?;
    }
    if !new_rejects.is_empty() {
        db.daily_rejects().insert_many(&new_rejects).await?;
    }

    if skipped_count > 0 {
        writeln!(
            log,
            "TRANSACTIONS SKIPPED (ALREADY POSTED) :{:09}",
            skipped_count
        )?;
    }
    writeln!(log, "TRANSACTIONS PROCESSED :{:09}", tran_count)?;
    writeln!(log, "TRANSACTIONS REJECTED  :{:09}", reject_count)?;
    writeln!(log, "END OF EXECUTION OF PROGRAM CBTRN02C")?;

    let rc = if reject_count > 0 { 4 } else { 0 };
    let mut artifacts = Vec::new();
    if !reject_lines.is_empty() {
        artifacts.push(JobArtifact {
            name: "DALYREJS".to_string(),
            content_type: "text/plain".to_string(),
            content: reject_lines,
        });
    }

    Ok(JobOutcome::with_rc(rc, log, artifacts))
}
