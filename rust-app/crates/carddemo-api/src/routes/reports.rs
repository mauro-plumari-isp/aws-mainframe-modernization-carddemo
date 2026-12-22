//! Transaction report submission endpoint replicating CORPT00C.

use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use carddemo_core::dates::{now, parse_iso_date};
use carddemo_core::models::{BatchJob, JobStatus};
use chrono::{Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

use crate::auth::AuthUser;
use crate::error::{ApiError, ApiResult};
use crate::AppState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubmitReportRequest {
    #[serde(default)]
    pub report_type: String,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default)]
    pub confirm: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubmitReportResponse {
    pub job: BatchJob,
    pub message: String,
}

/// `POST /api/reports` — replicates CORPT00C `PROCESS-ENTER-KEY` & `SUBMIT-JOB-TO-INTRDR`.
/// Enqueues a `TRANREPT` batch job (executed by `carddemo-batch worker`).
pub async fn submit_report(
    State(state): State<AppState>,
    AuthUser(claims): AuthUser,
    Json(req): Json<SubmitReportRequest>,
) -> ApiResult<(StatusCode, Json<SubmitReportResponse>)> {
    let report_type = req.report_type.trim().to_lowercase();
    let today = now().date();

    let (report_name, start_date, end_date) = match report_type.as_str() {
        "monthly" => {
            // CORPT00C lines 215-236: 1st of current month through last day of current month.
            let start = NaiveDate::from_ymd_opt(today.year(), today.month(), 1)
                .expect("day 1 is always valid");
            let (next_y, next_m) = if today.month() == 12 {
                (today.year() + 1, 1)
            } else {
                (today.year(), today.month() + 1)
            };
            let end = NaiveDate::from_ymd_opt(next_y, next_m, 1)
                .expect("day 1 is always valid")
                .pred_opt()
                .expect("previous day exists");
            (
                "Monthly",
                start.format("%Y-%m-%d").to_string(),
                end.format("%Y-%m-%d").to_string(),
            )
        }
        "yearly" => {
            // CORPT00C lines 241-253: YYYY-01-01 through YYYY-12-31.
            let y = today.year();
            ("Yearly", format!("{y:04}-01-01"), format!("{y:04}-12-31"))
        }
        "custom" => {
            let sd_raw = req.start_date.as_deref().unwrap_or("").trim();
            if sd_raw.is_empty() {
                return Err(ApiError::bad_request(
                    "Start Date - Month can NOT be empty...",
                    Some("SDTMM"),
                ));
            }
            let ed_raw = req.end_date.as_deref().unwrap_or("").trim();
            if ed_raw.is_empty() {
                return Err(ApiError::bad_request(
                    "End Date - Month can NOT be empty...",
                    Some("EDTMM"),
                ));
            }
            let sd = parse_iso_date(sd_raw).ok_or_else(|| {
                ApiError::bad_request("Start Date - Not a valid date...", Some("SDTMM"))
            })?;
            let ed = parse_iso_date(ed_raw).ok_or_else(|| {
                ApiError::bad_request("End Date - Not a valid date...", Some("EDTMM"))
            })?;
            (
                "Custom",
                sd.format("%Y-%m-%d").to_string(),
                ed.format("%Y-%m-%d").to_string(),
            )
        }
        _ => {
            return Err(ApiError::bad_request(
                "Select a report type to print report...",
                Some("MONTHLY"),
            ));
        }
    };

    // CORPT00C SUBMIT-JOB-TO-INTRDR confirmation check
    let confirm = req.confirm.trim();
    match confirm {
        "Y" | "y" => {}
        "" | "N" | "n" => {
            return Err(ApiError::bad_request(
                format!("Please confirm to print the {report_name} report..."),
                Some("CONFIRM"),
            ));
        }
        other => {
            return Err(ApiError::bad_request(
                format!("\"{other}\" is not a valid value to confirm..."),
                Some("CONFIRM"),
            ));
        }
    }

    let job = BatchJob {
        job_id: Uuid::new_v4().to_string(),
        job_name: "TRANREPT".to_string(),
        params: json!({
            "startDate": start_date,
            "endDate": end_date,
            "reportType": report_type,
        }),
        status: JobStatus::Pending,
        return_code: None,
        submitted_by: claims.sub,
        submitted_at: Utc::now(),
        started_at: None,
        finished_at: None,
        log: Vec::new(),
        artifacts: Vec::new(),
    };

    state.db.batch_jobs().insert_one(&job).await?;

    Ok((
        StatusCode::ACCEPTED,
        Json(SubmitReportResponse {
            job,
            message: format!("{report_name} report submitted for printing ..."),
        }),
    ))
}
