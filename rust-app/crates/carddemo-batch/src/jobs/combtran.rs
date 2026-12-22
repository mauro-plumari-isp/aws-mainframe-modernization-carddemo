//! Combine system interest transactions into `transactions` (`COMBTRAN.jcl`).

use anyhow::Result;
use carddemo_core::{db::Db, models::Transaction};
use futures::TryStreamExt;
use mongodb::{bson::doc, options::ReplaceOptions};
use serde_json::Value;
use std::fmt::Write;

use crate::jobs::JobOutcome;

/// `COMBTRAN` — Merge `system_transactions` (produced by `INTCALC`) into `transactions`.
///
/// Mirrors `app/jcl/COMBTRAN.jcl` (STEP05 SORT + STEP10 IDCAMS REPRO into `TRANSACT.VSAM.KSDS`):
/// - If `transactions` is empty and `transaction_backups` has records (i.e. `TRANBKP` cleared it),
///   restores backed-up transactions first.
/// - Upserts all `system_transactions` sorted by `tranId` into `transactions`.
/// - Clears `system_transactions` staging collection after merge.
pub async fn run_combtran(db: &Db, _params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "START OF EXECUTION OF JOB COMBTRAN")?;

    let upsert = ReplaceOptions::builder().upsert(true).build();
    let existing_count = db.transactions().count_documents(doc! {}).await?;
    let mut restored_count = 0usize;

    if existing_count == 0 {
        let backups: Vec<Transaction> = db
            .transaction_backups()
            .find(doc! {})
            .sort(doc! { "tranId": 1 })
            .await?
            .try_collect()
            .await?;
        for tx in &backups {
            db.transactions()
                .replace_one(doc! { "tranId": &tx.tran_id }, tx)
                .with_options(upsert.clone())
                .await?;
            restored_count += 1;
        }
        if restored_count > 0 {
            writeln!(
                log,
                "RESTORED {:09} TRANSACTIONS FROM TRANSACTION_BACKUPS",
                restored_count
            )?;
        }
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
