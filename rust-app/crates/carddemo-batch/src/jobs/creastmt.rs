//! Statement generation batch job (`CBSTM03A` + `CBSTM03B` / `CREASTMT.JCL`).

use anyhow::Result;
use carddemo_core::{
    db::Db,
    models::{Account, CardXref, Customer, JobArtifact, Transaction},
    money::Money,
};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde_json::Value;
use std::collections::HashMap;
use std::fmt::Write;

use crate::{
    format::{pad_right, pic_trailing_sign_space_pad, pic_trailing_sign_zero_pad},
    jobs::JobOutcome,
};

/// `CREASTMT` (`CBSTM03A` / `CBSTM03B`) — Generate 80-column text (`STMTFILE`)
/// and 100-column HTML (`HTMLFILE`) account statements per card in `card_xref`.
///
/// Mirrors `app/jcl/CREASTMT.JCL`, `app/cbl/CBSTM03A.CBL`, `app/cbl/CBSTM03B.CBL`,
/// and `app/cpy/COSTM01.CPY`.
pub async fn run_creastmt(db: &Db, _params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF PROGRAM CBSTM03A")?;

    // STEP010 SORT FIELDS=(TRNX-CARD-NUM,A,TRNX-ID,A)
    let txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "cardNum": 1, "tranId": 1 })
        .await?
        .try_collect()
        .await?;

    let mut txns_by_card: HashMap<String, Vec<Transaction>> = HashMap::new();
    for tx in txns {
        txns_by_card
            .entry(tx.card_num.clone())
            .or_default()
            .push(tx);
    }

    let xrefs: Vec<CardXref> = db
        .card_xref()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;

    let mut customers: HashMap<i64, Customer> = HashMap::new();
    let mut cursor = db.customers().find(doc! {}).await?;
    while let Some(c) = cursor.try_next().await? {
        customers.insert(c.cust_id, c);
    }

    let mut accounts: HashMap<i64, Account> = HashMap::new();
    let mut cursor = db.accounts().find(doc! {}).await?;
    while let Some(a) = cursor.try_next().await? {
        accounts.insert(a.acct_id, a);
    }

    let mut stmt_out = String::new();
    let mut html_out = String::new();

    let stmt_line = |out: &mut String, s: &str| {
        out.push_str(&pad_right(s, 80));
        out.push('\n');
    };
    let html_line = |out: &mut String, s: &str| {
        out.push_str(&pad_right(s, 100));
        out.push('\n');
    };

    let dash80 = "-".repeat(80);

    for xref in &xrefs {
        let Some(cust) = customers.get(&xref.cust_id) else {
            continue;
        };
        let Some(acct) = accounts.get(&xref.acct_id) else {
            continue;
        };

        // Match COBOL STRING ... DELIMITED BY '  ' into WS-FL-DD (80 chars)
        let full_name = cobol_string_join(&[
            cust.first_name.trim_end(),
            cust.middle_name.trim_end(),
            cust.last_name.trim_end(),
        ]);
        let addr1 = cust.addr_line_1.trim_end().to_string();
        let addr2 = cust.addr_line_2.trim_end().to_string();
        let addr3 = cobol_string_join(&[
            cust.addr_line_3.trim_end(),
            cust.addr_state_cd.trim_end(),
            cust.addr_country_cd.trim_end(),
            cust.addr_zip.trim_end(),
        ]);

        let acct_id_str = format!("{:011}", acct.acct_id);
        let curr_bal_str = pic_trailing_sign_zero_pad(acct.curr_bal);
        let fico_str = format!("{:03}", cust.fico_credit_score);

        // --- STMTFILE (80-col text) ---
        stmt_line(
            &mut stmt_out,
            "*******************************START OF STATEMENT*******************************",
        );
        stmt_line(&mut stmt_out, &full_name);
        stmt_line(&mut stmt_out, &addr1);
        stmt_line(&mut stmt_out, &addr2);
        stmt_line(&mut stmt_out, &addr3);
        stmt_line(&mut stmt_out, &dash80);
        stmt_line(
            &mut stmt_out,
            "                                 Basic Details                                  ",
        );
        stmt_line(&mut stmt_out, &dash80);
        stmt_line(&mut stmt_out, &format!("Account ID         :{acct_id_str}"));
        stmt_line(
            &mut stmt_out,
            &format!("Current Balance    :{curr_bal_str}"),
        );
        stmt_line(&mut stmt_out, &format!("FICO Score         :{fico_str}"));
        stmt_line(&mut stmt_out, &dash80);
        stmt_line(
            &mut stmt_out,
            "                              TRANSACTION SUMMARY                               ",
        );
        stmt_line(&mut stmt_out, &dash80);
        stmt_line(
            &mut stmt_out,
            "Tran ID         Tran Details                                         Tran Amount",
        );
        stmt_line(&mut stmt_out, &dash80);

        // --- HTMLFILE (100-col HTML) ---
        html_line(&mut html_out, "<!DOCTYPE html>");
        html_line(&mut html_out, "<html lang=\"en\">");
        html_line(&mut html_out, "<head>");
        html_line(&mut html_out, "<meta charset=\"utf-8\">");
        html_line(&mut html_out, "<title>HTML Table Layout</title>");
        html_line(&mut html_out, "</head>");
        html_line(&mut html_out, "<body style=\"margin:0px;\">");
        html_line(
            &mut html_out,
            "<table  align=\"center\" frame=\"box\" style=\"width:70%; font:12px Segoe UI,sans-serif;\">",
        );
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#1d1d96b3;\">",
        );
        html_line(
            &mut html_out,
            &format!(
                "<h3>Statement for Account Number: {}</h3>",
                pad_right(&acct_id_str, 20)
            ),
        );
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#FFAF33;\">",
        );
        html_line(&mut html_out, "<p style=\"font-size:16px\">Bank of XYZ</p>");
        html_line(&mut html_out, "<p>410 Terry Ave N</p>");
        html_line(&mut html_out, "<p>Seattle WA 99999</p>");
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#f2f2f2;\">",
        );
        // CBSTM03A STRING WS-FL-DD DELIMITED BY '   ' leaves 2 trailing spaces before </p>
        html_line(
            &mut html_out,
            &format!(
                "<p style=\"font-size:16px\">{}</p>",
                html_delim3(&full_name)
            ),
        );
        html_line(&mut html_out, &format!("<p>{}</p>", html_delim3(&addr1)));
        html_line(&mut html_out, &format!("<p>{}</p>", html_delim3(&addr2)));
        html_line(&mut html_out, &format!("<p>{}</p>", html_delim3(&addr3)));
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#33FFD1; text-align:center;\">",
        );
        html_line(
            &mut html_out,
            "<p style=\"font-size:16px\">Basic Details</p>",
        );
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#f2f2f2;\">",
        );
        html_line(
            &mut html_out,
            &format!(
                "<p>Account ID         : {}</p>",
                pad_right(&acct_id_str, 20)
            ),
        );
        html_line(
            &mut html_out,
            &format!("<p>Current Balance    : {curr_bal_str}</p>"),
        );
        html_line(
            &mut html_out,
            &format!("<p>FICO Score         : {}</p>", pad_right(&fico_str, 20)),
        );
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#33FFD1; text-align:center;\">",
        );
        html_line(
            &mut html_out,
            "<p style=\"font-size:16px\">Transaction Summary</p>",
        );
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td style=\"width:25%; padding:0px 5px; background-color:#33FF5E; text-align:left;\">",
        );
        html_line(&mut html_out, "<p style=\"font-size:16px\">Tran ID</p>");
        html_line(&mut html_out, "</td>");
        html_line(
            &mut html_out,
            "<td style=\"width:55%; padding:0px 5px; background-color:#33FF5E; text-align:left;\">",
        );
        html_line(
            &mut html_out,
            "<p style=\"font-size:16px\">Tran Details</p>",
        );
        html_line(&mut html_out, "</td>");
        html_line(
            &mut html_out,
            "<td style=\"width:20%; padding:0px 5px; background-color:#33FF5E; text-align:right;\">",
        );
        html_line(&mut html_out, "<p style=\"font-size:16px\">Amount</p>");
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");

        // Transactions for this card
        let mut total_amt = Money::ZERO;
        if let Some(card_txns) = txns_by_card.get(&xref.card_num) {
            for tx in card_txns {
                total_amt += tx.amt;
                let amt_str = pic_trailing_sign_space_pad(tx.amt);
                let desc49 = pad_right(&tx.desc, 49);
                let id16 = pad_right(&tx.tran_id, 16);

                stmt_line(&mut stmt_out, &format!("{id16} {desc49}${amt_str}"));

                html_line(&mut html_out, "<tr>");
                html_line(
                    &mut html_out,
                    "<td style=\"width:25%; padding:0px 5px; background-color:#f2f2f2; text-align:left;\">",
                );
                html_line(&mut html_out, &format!("<p>{id16}</p>"));
                html_line(&mut html_out, "</td>");
                html_line(
                    &mut html_out,
                    "<td style=\"width:55%; padding:0px 5px; background-color:#f2f2f2; text-align:left;\">",
                );
                html_line(&mut html_out, &format!("<p>{desc49}</p>"));
                html_line(&mut html_out, "</td>");
                html_line(
                    &mut html_out,
                    "<td style=\"width:20%; padding:0px 5px; background-color:#f2f2f2; text-align:right;\">",
                );
                html_line(&mut html_out, &format!("<p>{amt_str}</p>"));
                html_line(&mut html_out, "</td>");
                html_line(&mut html_out, "</tr>");
            }
        }

        // Statement footer
        stmt_line(&mut stmt_out, &dash80);
        let total_str = pic_trailing_sign_space_pad(total_amt);
        stmt_line(
            &mut stmt_out,
            &format!("Total EXP:{} ${total_str}", " ".repeat(55)),
        );
        stmt_line(
            &mut stmt_out,
            "********************************END OF STATEMENT********************************",
        );

        html_line(&mut html_out, "<tr>");
        html_line(
            &mut html_out,
            "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#1d1d96b3;\">",
        );
        html_line(&mut html_out, "<h3>End of Statement</h3>");
        html_line(&mut html_out, "</td>");
        html_line(&mut html_out, "</tr>");
        html_line(&mut html_out, "</table>");
        html_line(&mut html_out, "</body>");
        html_line(&mut html_out, "</html>");
    }

    writeln!(log, "STATEMENTS GENERATED :{:09}", xrefs.len())?;
    writeln!(log, "END OF EXECUTION OF PROGRAM CBSTM03A")?;

    let artifacts = vec![
        JobArtifact {
            name: "STMTFILE".to_string(),
            content_type: "text/plain".to_string(),
            content: stmt_out,
        },
        JobArtifact {
            name: "HTMLFILE".to_string(),
            content_type: "text/html".to_string(),
            content: html_out,
        },
    ];

    Ok(JobOutcome::ok(log, artifacts))
}

/// Replicates COBOL `STRING f1 DELIMITED BY ' ' ' ' DELIMITED BY SIZE f2 DELIMITED BY ' ' ...`
/// (`CBSTM03A.CBL` lines 461-480).
fn cobol_string_join(parts: &[&str]) -> String {
    let mut out = String::new();
    for (i, p) in parts.iter().enumerate() {
        if i > 0 {
            out.push(' ');
        }
        out.push_str(p.split(' ').next().unwrap_or(""));
    }
    out
}

/// Replicates COBOL `STRING WS-FL-DD DELIMITED BY '   '` on an 80-char space-padded field:
/// stops at the first run of 3 spaces, leaving 2 trailing spaces after the content.
fn html_delim3(s: &str) -> String {
    let padded = pad_right(s, 80);
    if let Some(pos) = padded.find("   ") {
        padded[..pos + 2].to_string()
    } else {
        padded
    }
}
