//! CardDemo Batch Engine — Rust migration of CardDemo JCL/COBOL batch programs.
//!
//! Supported jobs:
//! - `POSTTRAN` (`CBTRN02C` + optional `CBTRN01C` verification)
//! - `VERIFYTRAN` (`CBTRN01C`)
//! - `INTCALC` (`CBACT04C`)
//! - `COMBTRAN` (`COMBTRAN.jcl`)
//! - `TRANBKP` (`TRANBKP.jcl`)
//! - `CREASTMT` (`CBSTM03A` + `CBSTM03B`)
//! - `TRANREPT` (`CBTRN03C`)
//! - `CBEXPORT` (`CBEXPORT.cbl`)
//! - `CBIMPORT` (`CBIMPORT.cbl`)

pub mod format;
pub mod jobs;
pub mod worker;

use anyhow::Result;
use carddemo_core::{
    db::Db,
    models::{BatchJob, JobStatus},
};
use chrono::Utc;
use mongodb::bson::doc;
use serde_json::Value;
use uuid::Uuid;

pub use jobs::{JobOutcome, SUPPORTED_JOBS};
pub use worker::{
    claim_next_pending_job, execute_claimed_job, parse_schedule, process_one_pending_job,
    run_worker, CronExpr, ScheduleEntry,
};

/// Execute a batch job synchronously, recording its lifecycle in `batch_jobs`,
/// and return the persisted `BatchJob` record.
pub async fn run_and_record_job(
    db: &Db,
    job_name: &str,
    params: Value,
    submitted_by: &str,
) -> Result<BatchJob> {
    let now = Utc::now();
    let job_id = Uuid::new_v4().to_string();
    let canonical = job_name.trim().to_ascii_uppercase();

    let job = BatchJob {
        job_id: job_id.clone(),
        job_name: canonical,
        status: JobStatus::Running,
        params,
        submitted_by: submitted_by.to_string(),
        submitted_at: now,
        started_at: Some(now),
        finished_at: None,
        return_code: None,
        log: Vec::new(),
        artifacts: Vec::new(),
    };
    db.batch_jobs().insert_one(&job).await?;

    execute_claimed_job(db, &job).await
}

/// Enqueue a `PENDING` job into `batch_jobs` (for worker execution).
pub async fn enqueue_job(
    db: &Db,
    job_name: &str,
    params: Value,
    submitted_by: &str,
) -> Result<BatchJob> {
    let job = BatchJob {
        job_id: Uuid::new_v4().to_string(),
        job_name: job_name.trim().to_ascii_uppercase(),
        status: JobStatus::Pending,
        params,
        submitted_by: submitted_by.to_string(),
        submitted_at: Utc::now(),
        started_at: None,
        finished_at: None,
        return_code: None,
        log: Vec::new(),
        artifacts: Vec::new(),
    };
    db.batch_jobs().insert_one(&job).await?;
    Ok(job)
}

/// Fetch a `BatchJob` by `jobId`.
pub async fn get_job(db: &Db, job_id: &str) -> Result<Option<BatchJob>> {
    Ok(db.batch_jobs().find_one(doc! { "jobId": job_id }).await?)
}
