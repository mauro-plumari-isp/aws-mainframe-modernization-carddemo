//! Combine system interest transactions into `transactions` (`COMBTRAN.jcl`).

use anyhow::Result;
use carddemo_core::{db::Db, models::Transaction};
use futures::TryStreamExt;
use mongodb::{
    bson::{doc, to_raw_document_buf},
    options::ReplaceOptions,
};
use serde_json::Value;
use std::fmt::Write;

use crate::jobs::JobOutcome;

/// `COMBTRAN` — Merge `system_transactions` (produced by `INTCALC`) into `transactions`.
///
/// Mirrors `app/jcl/COMBTRAN.jcl` (STEP05 SORT + STEP10 IDCAMS REPRO into `TRANSACT.VSAM.KSDS`):
/// - Restores backed-up transactions missing from `transactions` (i.e. `TRANBKP` cleared it).
/// - Upserts all `system_transactions` sorted by `tranId` into `transactions`.
/// - Clears `system_transactions` staging collection after merge.
pub async fn run_combtran(db: &Db, _params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF JOB COMBTRAN")?;

    let upsert = ReplaceOptions::builder().upsert(true).build();
    let mut restored_count = 0usize;

    // Restore backed-up transactions missing from the ledger (TRANBKP with clearTransactions),
    // without overwriting transactions written since.
    let backups: Vec<Transaction> = db
        .transaction_backups()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    for tx in &backups {
        let res = db
            .transactions()
            .update_one(
                doc! { "tranId": &tx.tran_id },
                doc! { "$setOnInsert": to_raw_document_buf(tx)?.to_document()? },
            )
            .upsert(true)
            .await?;
        if res.upserted_id.is_some() {
            restored_count += 1;
        }
    }
    if restored_count > 0 {
        writeln!(
            log,
            "RESTORED {:09} TRANSACTIONS FROM TRANSACTION_BACKUPS",
            restored_count
        )?;
    }

    let sys_txns: Vec<Transaction> = db
        .system_transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;

    let mut merged_count = 0usize;
    for tx in &sys_txns {
        db.transactions()
            .replace_one(doc! { "tranId": &tx.tran_id }, tx)
            .with_options(upsert.clone())
            .await?;
        merged_count += 1;
    }

    if !sys_txns.is_empty() {
        db.system_transactions().delete_many(doc! {}).await?;
    }

    let total = db.transactions().count_documents(doc! {}).await?;
    writeln!(log, "SYSTEM TRANSACTIONS MERGED :{:09}", merged_count)?;
    writeln!(log, "TOTAL TRANSACTIONS IN FILE :{:09}", total)?;
    writeln!(log, "END OF EXECUTION OF JOB COMBTRAN")?;

    Ok(JobOutcome::ok(log, Vec::new()))
}
