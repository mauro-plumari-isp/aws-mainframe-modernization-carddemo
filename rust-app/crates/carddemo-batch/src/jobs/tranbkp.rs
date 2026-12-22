//! Transaction file backup job (`TRANBKP.jcl`).

use anyhow::Result;
use carddemo_core::{
    db::Db,
    models::{JobArtifact, Transaction},
};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde_json::Value;
use std::fmt::Write;

use crate::{format::format_transaction_record, jobs::JobOutcome};

/// `TRANBKP` — Back up `transactions` to `transaction_backups` and emit `TRANSACT.BKUP` artifact.
///
/// Mirrors `app/jcl/TRANBKP.jcl` (STEP05R IDCAMS REPRO to `TRANSACT.BKUP(+1)`).
/// Optional param `clearTransactions: true` also empties `transactions` (matching JCL STEP05/STEP10
/// VSAM DELETE/DEFINE before `COMBTRAN`). By default `transactions` is preserved for live API queries.
pub async fn run_tranbkp(db: &Db, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF JOB TRANBKP")?;

    let txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;

    if txns.is_empty() {
        let existing_bkp = db.transaction_backups().count_documents(doc! {}).await?;
        writeln!(
            log,
            "NO TRANSACTIONS TO BACK UP; PRESERVING EXISTING SNAPSHOT ({existing_bkp:09} RECORDS)"
        )?;
        writeln!(log, "END OF EXECUTION OF JOB TRANBKP")?;
        return Ok(JobOutcome::with_rc(4, log, Vec::new()));
    }

    db.transaction_backups().delete_many(doc! {}).await?;
    db.transaction_backups().insert_many(&txns).await?;

    let mut bkup_content = String::with_capacity(txns.len() * 351);
    for tx in &txns {
        writeln!(bkup_content, "{}", format_transaction_record(tx))?;
    }

    if params
        .get("clearTransactions")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        db.transactions().delete_many(doc! {}).await?;
        writeln!(log, "TRANSACT COLLECTION CLEARED (clearTransactions=true)")?;
    }

    writeln!(log, "TRANSACTIONS BACKED UP :{:09}", txns.len())?;
    writeln!(log, "END OF EXECUTION OF JOB TRANBKP")?;

    let artifacts = vec![JobArtifact {
        name: "TRANSACT.BKUP".to_string(),
        content_type: "text/plain".to_string(),
        content: bkup_content,
    }];

    Ok(JobOutcome::ok(log, artifacts))
}
