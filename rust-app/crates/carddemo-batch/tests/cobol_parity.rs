//! End-to-end COBOL parity tests for `carddemo-batch`.
//!
//! Seeds an isolated MongoDB database from `app/data/ASCII` via `carddemo-migrate`,
//! executes the CardDemo batch pipeline (`POSTTRAN -> INTCALC -> TRANBKP -> COMBTRAN -> TRANREPT -> CREASTMT`),
//! and compares every collection, reject, report, and statement against the GnuCOBOL golden files
//! under `rust-app/parity/golden/`.

use anyhow::Result;
use carddemo_batch::{
    enqueue_job, format::format_reject_record, process_one_pending_job, run_and_record_job,
};
use carddemo_core::{
    db::Db,
    models::{Account, Card, CardXref, Customer, JobStatus, TranCatBalance, Transaction},
};
use carddemo_migrate::{
    parse_account, parse_card, parse_customer, parse_disclosure_group, parse_tran_cat_balance,
    parse_transaction, parse_transaction_category, parse_transaction_type, parse_xref, records,
};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde_json::json;
use std::path::{Path, PathBuf};
use uuid::Uuid;

fn repo_root() -> PathBuf {
    // CARGO_MANIFEST_DIR is rust-app/crates/carddemo-batch
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf()
}

fn ascii_dir() -> PathBuf {
    repo_root().join("app/data/ASCII")
}

fn golden_dir() -> PathBuf {
    repo_root().join("rust-app/parity/golden")
}

fn mongo_uri() -> String {
    std::env::var("MONGODB_URI").unwrap_or_else(|_| "mongodb://localhost:27017".to_string())
}

async fn seed_fresh_db() -> Result<(Db, String)> {
    let db_name = format!("carddemo_parity_{}", Uuid::new_v4().simple());
    let db = Db::connect(&mongo_uri(), &db_name).await?;
    db.ensure_indexes().await?;

    let dir = ascii_dir();
    let read_file = |name: &str| std::fs::read_to_string(dir.join(name));

    let accounts: Vec<Account> = records(&read_file("acctdata.txt")?)
        .map(parse_account)
        .collect::<Result<_>>()?;
    db.accounts().insert_many(&accounts).await?;

    let cards: Vec<Card> = records(&read_file("carddata.txt")?)
        .map(parse_card)
        .collect::<Result<_>>()?;
    db.cards().insert_many(&cards).await?;

    let xrefs: Vec<CardXref> = records(&read_file("cardxref.txt")?)
        .map(parse_xref)
        .collect::<Result<_>>()?;
    db.card_xref().insert_many(&xrefs).await?;

    let customers: Vec<Customer> = records(&read_file("custdata.txt")?)
        .map(parse_customer)
        .collect::<Result<_>>()?;
    db.customers().insert_many(&customers).await?;

    let daily: Vec<Transaction> = records(&read_file("dailytran.txt")?)
        .map(parse_transaction)
        .collect::<Result<_>>()?;
    db.daily_transactions().insert_many(&daily).await?;

    let disc = records(&read_file("discgrp.txt")?)
        .map(parse_disclosure_group)
        .collect::<Result<Vec<_>>>()?;
    db.disclosure_groups().insert_many(&disc).await?;

    let tcat = records(&read_file("tcatbal.txt")?)
        .map(parse_tran_cat_balance)
        .collect::<Result<Vec<_>>>()?;
    db.tran_cat_balances().insert_many(&tcat).await?;

    let types = records(&read_file("trantype.txt")?)
        .map(parse_transaction_type)
        .collect::<Result<Vec<_>>>()?;
    db.transaction_types().insert_many(&types).await?;

    let cats = records(&read_file("trancatg.txt")?)
        .map(parse_transaction_category)
        .collect::<Result<Vec<_>>>()?;
    db.transaction_categories().insert_many(&cats).await?;

    Ok((db, db_name))
}

/// Compare two `Transaction` values ignoring runtime-generated timestamps when requested.
fn assert_tx_eq_ignore_ts(actual: &Transaction, expected: &Transaction, ignore_orig_ts: bool) {
    assert_eq!(actual.tran_id, expected.tran_id, "tran_id mismatch");
    assert_eq!(
        actual.type_cd, expected.type_cd,
        "type_cd mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.cat_cd, expected.cat_cd,
        "cat_cd mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.source, expected.source,
        "source mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.desc, expected.desc,
        "desc mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.amt, expected.amt,
        "amt mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.merchant_id, expected.merchant_id,
        "merchant_id mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.merchant_name, expected.merchant_name,
        "merchant_name mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.merchant_city, expected.merchant_city,
        "merchant_city mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.merchant_zip, expected.merchant_zip,
        "merchant_zip mismatch for {}",
        actual.tran_id
    );
    assert_eq!(
        actual.card_num, expected.card_num,
        "card_num mismatch for {}",
        actual.tran_id
    );
    if !ignore_orig_ts {
        assert_eq!(
            actual.orig_ts, expected.orig_ts,
            "orig_ts mismatch for {}",
            actual.tran_id
        );
    }
    assert_eq!(
        actual.proc_ts.len(),
        26,
        "proc_ts must be 26-char DB2 timestamp"
    );
}

#[tokio::test]
async fn full_cobol_batch_pipeline_parity() -> Result<()> {
    let (db, _db_name) = seed_fresh_db().await?;
    let gdir = golden_dir();

    // =========================================================================
    // 1. POSTTRAN (CBTRN02C)
    // =========================================================================
    let post_job = run_and_record_job(&db, "POSTTRAN", json!({}), "parity-test").await?;
    let expected_rc: i32 = std::fs::read_to_string(gdir.join("posttran_rc.txt"))?
        .trim()
        .parse()?;
    assert_eq!(post_job.status, JobStatus::Completed);
    assert_eq!(post_job.return_code, Some(expected_rc));

    // Compare posted transactions against posttran_transact.txt
    let expected_post_txns: Vec<Transaction> = records(&std::fs::read_to_string(
        gdir.join("posttran_transact.txt"),
    )?)
    .map(parse_transaction)
    .collect::<Result<_>>()?;
    let actual_post_txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_post_txns.len(), expected_post_txns.len());
    assert_eq!(actual_post_txns.len(), 262);
    for (act, exp) in actual_post_txns.iter().zip(expected_post_txns.iter()) {
        assert_tx_eq_ignore_ts(act, exp, false);
    }

    // Compare rejects byte-for-byte against posttran_rejects.txt
    let golden_rejects = std::fs::read_to_string(gdir.join("posttran_rejects.txt"))?;
    let rej_artifact = post_job
        .artifacts
        .iter()
        .find(|a| a.name == "DALYREJS")
        .expect("POSTTRAN must emit DALYREJS artifact");
    assert_eq!(rej_artifact.content, golden_rejects);

    let db_rejects: Vec<_> = db
        .daily_rejects()
        .find(doc! {})
        .await?
        .try_collect()
        .await?;
    assert_eq!(db_rejects.len(), 38);
    let formatted_db_rejects: String = db_rejects
        .iter()
        .map(|r| format!("{}\n", format_reject_record(r)))
        .collect();
    assert_eq!(formatted_db_rejects, golden_rejects);

    // Compare accounts after POSTTRAN against posttran_acctdata.txt
    let expected_post_accts: Vec<Account> = records(&std::fs::read_to_string(
        gdir.join("posttran_acctdata.txt"),
    )?)
    .map(parse_account)
    .collect::<Result<_>>()?;
    let actual_post_accts: Vec<Account> = db
        .accounts()
        .find(doc! {})
        .sort(doc! { "acctId": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_post_accts, expected_post_accts);

    // Compare TCATBAL after POSTTRAN against posttran_tcatbal.txt
    let expected_tcat: Vec<TranCatBalance> =
        records(&std::fs::read_to_string(gdir.join("posttran_tcatbal.txt"))?)
            .map(parse_tran_cat_balance)
            .collect::<Result<_>>()?;
    let actual_tcat: Vec<TranCatBalance> = db
        .tran_cat_balances()
        .find(doc! {})
        .sort(doc! { "acctId": 1, "typeCd": 1, "catCd": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_tcat, expected_tcat);

    // =========================================================================
    // 2. INTCALC (CBACT04C) with runDate = 2022071800
    // =========================================================================
    let int_job = run_and_record_job(
        &db,
        "INTCALC",
        json!({ "runDate": "2022071800" }),
        "parity-test",
    )
    .await?;
    assert_eq!(int_job.status, JobStatus::Completed);
    assert_eq!(int_job.return_code, Some(0));

    let expected_systran: Vec<Transaction> =
        records(&std::fs::read_to_string(gdir.join("intcalc_systran.txt"))?)
            .map(parse_transaction)
            .collect::<Result<_>>()?;
    let actual_systran: Vec<Transaction> = db
        .system_transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_systran.len(), expected_systran.len());
    assert_eq!(actual_systran.len(), 50);
    for (act, exp) in actual_systran.iter().zip(expected_systran.iter()) {
        assert_tx_eq_ignore_ts(act, exp, true);
    }

    let expected_int_accts: Vec<Account> =
        records(&std::fs::read_to_string(gdir.join("intcalc_acctdata.txt"))?)
            .map(parse_account)
            .collect::<Result<_>>()?;
    let actual_int_accts: Vec<Account> = db
        .accounts()
        .find(doc! {})
        .sort(doc! { "acctId": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_int_accts, expected_int_accts);

    // =========================================================================
    // 3. TRANBKP + COMBTRAN
    // =========================================================================
    let bkp_job = run_and_record_job(&db, "TRANBKP", json!({}), "parity-test").await?;
    assert_eq!(bkp_job.status, JobStatus::Completed);
    assert_eq!(bkp_job.return_code, Some(0));
    assert_eq!(
        db.transaction_backups().count_documents(doc! {}).await?,
        262
    );

    let comb_job = run_and_record_job(&db, "COMBTRAN", json!({}), "parity-test").await?;
    assert_eq!(comb_job.status, JobStatus::Completed);
    assert_eq!(comb_job.return_code, Some(0));

    let expected_comb_txns: Vec<Transaction> = records(&std::fs::read_to_string(
        gdir.join("combtran_transact.txt"),
    )?)
    .map(parse_transaction)
    .collect::<Result<_>>()?;
    let actual_comb_txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    assert_eq!(actual_comb_txns.len(), expected_comb_txns.len());
    assert_eq!(actual_comb_txns.len(), 312);
    for (act, exp) in actual_comb_txns.iter().zip(expected_comb_txns.iter()) {
        assert_tx_eq_ignore_ts(act, exp, act.source == "System");
    }

    // =========================================================================
    // 4. TRANREPT (CBTRN03C) — byte-for-byte 133-col report parity
    // =========================================================================
    let rept_job = run_and_record_job(
        &db,
        "TRANREPT",
        json!({ "startDate": "2020-01-01", "endDate": "2099-12-31" }),
        "parity-test",
    )
    .await?;
    assert_eq!(rept_job.status, JobStatus::Completed);
    assert_eq!(rept_job.return_code, Some(0));

    let golden_report = std::fs::read_to_string(gdir.join("tranrept_report.txt"))?;
    let rept_artifact = rept_job
        .artifacts
        .iter()
        .find(|a| a.name == "TRANREPT")
        .expect("TRANREPT artifact missing");
    assert_eq!(rept_artifact.content, golden_report);

    // =========================================================================
    // 5. CREASTMT (CBSTM03A/B) — byte-for-byte 80-col text + 100-col HTML parity
    // =========================================================================
    let stmt_job = run_and_record_job(&db, "CREASTMT", json!({}), "parity-test").await?;
    assert_eq!(stmt_job.status, JobStatus::Completed);
    assert_eq!(stmt_job.return_code, Some(0));

    let golden_stmt = std::fs::read_to_string(gdir.join("creastmt_stmt.txt"))?;
    let stmt_artifact = stmt_job
        .artifacts
        .iter()
        .find(|a| a.name == "STMTFILE")
        .expect("STMTFILE artifact missing");
    assert_eq!(stmt_artifact.content, golden_stmt);

    let golden_html = std::fs::read_to_string(gdir.join("creastmt_html.html"))?;
    let html_artifact = stmt_job
        .artifacts
        .iter()
        .find(|a| a.name == "HTMLFILE")
        .expect("HTMLFILE artifact missing");
    assert_eq!(html_artifact.content, golden_html);

    db.db.drop().await?;
    Ok(())
}

#[tokio::test]
async fn worker_queue_and_export_import_roundtrip() -> Result<()> {
    let (db, _db_name) = seed_fresh_db().await?;

    // Test worker atomic claim PENDING -> RUNNING -> COMPLETED with VERIFYTRAN (CBTRN01C)
    let queued = enqueue_job(&db, "VERIFYTRAN", json!({}), "api-user").await?;
    assert_eq!(queued.status, JobStatus::Pending);

    let processed = process_one_pending_job(&db)
        .await?
        .expect("worker must claim pending job");
    assert_eq!(processed.job_id, queued.job_id);
    assert_eq!(processed.status, JobStatus::Completed);
    assert!(processed.started_at.is_some());
    assert!(processed.finished_at.is_some());
    assert!(processed
        .log
        .iter()
        .any(|l| l.contains("START OF EXECUTION OF PROGRAM CBTRN01C")));

    // Second poll finds nothing
    assert!(process_one_pending_job(&db).await?.is_none());

    // Post transactions first so CBEXPORT has all 5 entity types populated
    run_and_record_job(&db, "POSTTRAN", json!({}), "test").await?;

    let orig_customers: Vec<Customer> = db
        .customers()
        .find(doc! {})
        .sort(doc! { "custId": 1 })
        .await?
        .try_collect()
        .await?;
    let orig_accounts: Vec<Account> = db
        .accounts()
        .find(doc! {})
        .sort(doc! { "acctId": 1 })
        .await?
        .try_collect()
        .await?;
    let orig_xrefs: Vec<CardXref> = db
        .card_xref()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;
    let orig_txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    let orig_cards: Vec<Card> = db
        .cards()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;

    // Export all 5 collections into CVEXPORT binary format
    let exp_job = run_and_record_job(&db, "CBEXPORT", json!({}), "test").await?;
    assert_eq!(exp_job.status, JobStatus::Completed);
    assert_eq!(exp_job.return_code, Some(0));
    assert!(exp_job.artifacts.iter().any(|a| a.name == "EXPFILE"));

    // Wipe all 5 collections
    db.customers().delete_many(doc! {}).await?;
    db.accounts().delete_many(doc! {}).await?;
    db.card_xref().delete_many(doc! {}).await?;
    db.transactions().delete_many(doc! {}).await?;
    db.cards().delete_many(doc! {}).await?;

    // Import back from sourceJobId
    let imp_job = run_and_record_job(
        &db,
        "CBIMPORT",
        json!({ "sourceJobId": exp_job.job_id }),
        "test",
    )
    .await?;
    assert_eq!(imp_job.status, JobStatus::Completed);
    assert_eq!(imp_job.return_code, Some(0));

    let restored_customers: Vec<Customer> = db
        .customers()
        .find(doc! {})
        .sort(doc! { "custId": 1 })
        .await?
        .try_collect()
        .await?;
    let restored_accounts: Vec<Account> = db
        .accounts()
        .find(doc! {})
        .sort(doc! { "acctId": 1 })
        .await?
        .try_collect()
        .await?;
    let restored_xrefs: Vec<CardXref> = db
        .card_xref()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;
    let restored_txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    let restored_cards: Vec<Card> = db
        .cards()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;

    assert_eq!(restored_customers, orig_customers);
    assert_eq!(restored_accounts, orig_accounts);
    assert_eq!(restored_xrefs, orig_xrefs);
    assert_eq!(restored_txns, orig_txns);
    assert_eq!(restored_cards, orig_cards);

    db.db.drop().await?;
    Ok(())
}
