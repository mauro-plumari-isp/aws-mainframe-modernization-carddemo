//! Transaction detail report batch job (`CBTRN03C` / `TRANREPT.jcl`).

use anyhow::Result;
use carddemo_core::{
    db::Db,
    models::{CardXref, JobArtifact, Transaction, TransactionCategory, TransactionType},
    money::Money,
};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde_json::Value;
use std::collections::HashMap;
use std::fmt::Write;

use crate::{
    format::{pad_right, pic_signed_comma_amount},
    jobs::JobOutcome,
};

const PAGE_SIZE: usize = 20;

/// `TRANREPT` (`CBTRN03C`) — Generate the 133-column Daily Transaction Report.
///
/// Mirrors `app/jcl/TRANREPT.jcl` + `app/cbl/CBTRN03C.cbl` + `app/cpy/CVTRA07Y.cpy`:
/// - Reads `transactions` sorted by `(cardNum ASC, tranId ASC)` (per `TRANREPT.jcl` STEP05R SORT).
/// - Filters by `startDate <= procTs[..10] <= endDate`.
/// - Joins `card_xref`, `transaction_types`, `transaction_categories`.
/// - Emits 133-character report lines with page headers (`PAGE_SIZE = 20`), account totals,
///   page totals, and grand total as the `TRANREPT` artifact.
///
/// Params:
/// - `startDate`: `YYYY-MM-DD` (default `"2020-01-01"`)
/// - `endDate`: `YYYY-MM-DD` (default `"2099-12-31"`)
pub async fn run_tranrept(db: &Db, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF PROGRAM CBTRN03C")?;

    let start_date = params
        .get("startDate")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("2020-01-01");
    let end_date = params
        .get("endDate")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("2099-12-31");

    writeln!(log, "Reporting from {start_date} to {end_date}")?;

    // STEP05R SORT FIELDS=(TRAN-CARD-NUM,A) on TRANSACT (already ordered by tranId)
    let txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "cardNum": 1, "tranId": 1 })
        .await?
        .try_collect()
        .await?;

    let mut xrefs: HashMap<String, CardXref> = HashMap::new();
    let mut cursor = db.card_xref().find(doc! {}).await?;
    while let Some(x) = cursor.try_next().await? {
        xrefs.insert(x.card_num.clone(), x);
    }

    let mut tran_types: HashMap<String, TransactionType> = HashMap::new();
    let mut cursor = db.transaction_types().find(doc! {}).await?;
    while let Some(tt) = cursor.try_next().await? {
        tran_types.insert(tt.type_cd.clone(), tt);
    }

    let mut tran_cats: HashMap<(String, i32), TransactionCategory> = HashMap::new();
    let mut cursor = db.transaction_categories().find(doc! {}).await?;
    while let Some(tc) = cursor.try_next().await? {
        tran_cats.insert((tc.type_cd.clone(), tc.cat_cd), tc);
    }

    let mut report = String::new();
    let mut ws_first_time = true;
    let mut ws_line_counter: usize = 0;
    let mut ws_curr_card_num = String::new();
    let mut ws_curr_acct_id: i64 = 0;
    let mut ws_page_total = Money::ZERO;
    let mut ws_account_total = Money::ZERO;
    let mut ws_grand_total = Money::ZERO;
    let mut last_in_range_amt: Option<Money> = None;

    let dash_line = "-".repeat(133);
    let blank_line = " ".repeat(133);
    let header_name = format!(
        "{}{}{}{}{}{}{}{}{}",
        pad_right("DALYREPT", 38),
        pad_right("Daily Transaction Report", 41),
        "Date Range: ",
        pad_right(start_date, 10),
        " to ",
        pad_right(end_date, 10),
        "",
        "",
        " ".repeat(18)
    );
    let header_cols = pad_right(
        "Transaction ID   Account ID  Transaction Type   Tran Category                      Tran Source            Amount",
        133,
    );

    let write_headers = |report: &mut String, line_counter: &mut usize| {
        report.push_str(&header_name);
        report.push('\n');
        *line_counter += 1;
        report.push_str(&blank_line);
        report.push('\n');
        *line_counter += 1;
        report.push_str(&header_cols);
        report.push('\n');
        *line_counter += 1;
        report.push_str(&dash_line);
        report.push('\n');
        *line_counter += 1;
    };

    let write_page_totals = |report: &mut String,
                             line_counter: &mut usize,
                             page_total: &mut Money,
                             grand_total: &mut Money| {
        let line = format!(
            "{}{}{}{}",
            "Page Total ",
            ".".repeat(86),
            pic_signed_comma_amount(*page_total, true),
            " ".repeat(21)
        );
        report.push_str(&line);
        report.push('\n');
        *grand_total += *page_total;
        *page_total = Money::ZERO;
        *line_counter += 1;
        report.push_str(&dash_line);
        report.push('\n');
        *line_counter += 1;
    };

    let write_account_totals =
        |report: &mut String, line_counter: &mut usize, account_total: &mut Money| {
            let line = format!(
                "{}{}{}{}",
                "Account Total",
                ".".repeat(84),
                pic_signed_comma_amount(*account_total, true),
                " ".repeat(21)
            );
            report.push_str(&line);
            report.push('\n');
            *account_total = Money::ZERO;
            *line_counter += 1;
            report.push_str(&dash_line);
            report.push('\n');
            *line_counter += 1;
        };

    for tx in &txns {
        let proc_date = tx.proc_ts.get(..10).unwrap_or(&tx.proc_ts);
        let in_range = proc_date >= start_date && proc_date <= end_date;
        if !in_range {
            last_in_range_amt = None;
            continue;
        }
        last_in_range_amt = Some(tx.amt);

        if ws_curr_card_num != tx.card_num {
            if !ws_first_time {
                write_account_totals(&mut report, &mut ws_line_counter, &mut ws_account_total);
            }
            ws_curr_card_num = tx.card_num.clone();
            ws_curr_acct_id = xrefs.get(&tx.card_num).map(|x| x.acct_id).unwrap_or(0);
        }

        let type_desc = tran_types
            .get(&tx.type_cd)
            .map(|tt| tt.description.as_str())
            .unwrap_or("");
        let cat_desc = tran_cats
            .get(&(tx.type_cd.clone(), tx.cat_cd))
            .map(|tc| tc.description.as_str())
            .unwrap_or("");

        // 1100-WRITE-TRANSACTION-REPORT
        if ws_first_time {
            ws_first_time = false;
            write_headers(&mut report, &mut ws_line_counter);
        }

        if ws_line_counter.is_multiple_of(PAGE_SIZE) {
            write_page_totals(
                &mut report,
                &mut ws_line_counter,
                &mut ws_page_total,
                &mut ws_grand_total,
            );
            write_headers(&mut report, &mut ws_line_counter);
        }

        ws_page_total += tx.amt;
        ws_account_total += tx.amt;

        // 1120-WRITE-DETAIL (CVTRA07Y TRANSACTION-DETAIL-REPORT, 133 chars)
        let detail = format!(
            "{} {:011} {}-{} {:04}-{} {}    {}{}",
            pad_right(&tx.tran_id, 16),
            ws_curr_acct_id,
            pad_right(&tx.type_cd, 2),
            pad_right(type_desc, 15),
            tx.cat_cd,
            pad_right(cat_desc, 29),
            pad_right(&tx.source, 10),
            pic_signed_comma_amount(tx.amt, false),
            " ".repeat(21)
        );
        report.push_str(&detail);
        report.push('\n');
        ws_line_counter += 1;
    }

    // CBTRN03C lines 197-204 EOF handling:
    // If the final record's date was in range, COBOL's buffer still holds its TRAN-AMT,
    // which is added to WS-PAGE-TOTAL before writing final Page Total and Grand Total.
    if let Some(last_amt) = last_in_range_amt {
        ws_page_total += last_amt;
        write_page_totals(
            &mut report,
            &mut ws_line_counter,
            &mut ws_page_total,
            &mut ws_grand_total,
        );
        let grand_line = format!(
            "{}{}{}{}",
            "Grand Total",
            ".".repeat(86),
            pic_signed_comma_amount(ws_grand_total, true),
            " ".repeat(21)
        );
        report.push_str(&grand_line);
        report.push('\n');
    }

    writeln!(log, "END OF EXECUTION OF PROGRAM CBTRN03C")?;

    let artifacts = vec![JobArtifact {
        name: "TRANREPT".to_string(),
        content_type: "text/plain".to_string(),
        content: report,
    }];

    Ok(JobOutcome::ok(log, artifacts))
}
