//! Batch job dispatcher and implementations.

pub mod combtran;
pub mod creastmt;
pub mod export_import;
pub mod intcalc;
pub mod posttran;
pub mod tranbkp;
pub mod tranrept;

use anyhow::Result;
use carddemo_core::{db::Db, models::JobArtifact};
use serde_json::Value;

/// Result returned by executing a batch job.
#[derive(Debug, Clone)]
pub struct JobOutcome {
    /// COBOL RETURN-CODE (0 = OK, 4 = warnings/rejects, >= 8 = error).
    pub return_code: i32,
    /// Captured SYSOUT log lines.
    pub log: String,
    /// Generated output artifacts (reports, statements, rejects, export files).
    pub artifacts: Vec<JobArtifact>,
}

impl JobOutcome {
    pub fn ok(log: String, artifacts: Vec<JobArtifact>) -> Self {
        Self {
            return_code: 0,
            log,
            artifacts,
        }
    }

    pub fn with_rc(return_code: i32, log: String, artifacts: Vec<JobArtifact>) -> Self {
        Self {
            return_code,
            log,
            artifacts,
        }
    }
}

/// All supported CardDemo batch job names (canonical uppercase).
pub const SUPPORTED_JOBS: &[&str] = &[
    "POSTTRAN",
    "VERIFYTRAN",
    "INTCALC",
    "COMBTRAN",
    "TRANBKP",
    "CREASTMT",
    "TRANREPT",
    "CBEXPORT",
    "CBIMPORT",
];

/// Execute a batch job by name against `db`.
pub async fn dispatch(db: &Db, job_name: &str, job_id: &str, params: &Value) -> Result<JobOutcome> {
    let canonical = job_name.trim().to_ascii_uppercase();
    match canonical.as_str() {
        "POSTTRAN" | "CBTRN02C" => posttran::run_posttran(db, job_id, params).await,
        "VERIFYTRAN" | "CBTRN01C" => posttran::run_verifytran(db, params).await,
        "INTCALC" | "CBACT04C" => intcalc::run_intcalc(db, params).await,
        "COMBTRAN" => combtran::run_combtran(db, params).await,
        "TRANBKP" => tranbkp::run_tranbkp(db, params).await,
        "CREASTMT" | "CBSTM03A" => creastmt::run_creastmt(db, params).await,
        "TRANREPT" | "CBTRN03C" => tranrept::run_tranrept(db, params).await,
        "CBEXPORT" => export_import::run_cbexport(db, params).await,
        "CBIMPORT" => export_import::run_cbimport(db, params).await,
        other => Ok(JobOutcome::with_rc(
            12,
            format!(
                "UNKNOWN BATCH JOB: {other}\nSUPPORTED JOBS: {}\n",
                SUPPORTED_JOBS.join(", ")
            ),
            Vec::new(),
        )),
    }
}
