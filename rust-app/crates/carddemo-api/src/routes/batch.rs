//! Batch job submission and inspection endpoints (replaces JCL / Control-M).
//!
//! This service only enqueues `PENDING` [`BatchJob`] documents into `batch_jobs`;
//! `carddemo-batch worker` executes them and populates status, logs, and artifacts.

use axum::extract::{Path, Query, State};
use axum::http::header::CONTENT_TYPE;
use axum::http::{HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use carddemo_core::models::{BatchJob, JobStatus};
use chrono::Utc;
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde::Deserialize;
use uuid::Uuid;

use crate::auth::{AdminUser, AuthUser, Claims};
use crate::error::{ApiError, ApiResult};
use crate::pagination::{PageParams, PageResponse};
use crate::AppState;

const BATCH_DEFAULT_PAGE_SIZE: usize = 20;

/// Supported JCL job names accepted by `POST /api/batch/jobs`.
pub const VALID_JOB_NAMES: &[&str] = &[
    "POSTTRAN", "INTCALC", "COMBTRAN", "CREASTMT", "TRANREPT", "TRANBKP", "CBEXPORT", "CBIMPORT",
];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubmitJobRequest {
    #[serde(default)]
    pub job_name: String,
    #[serde(default = "default_params")]
    pub params: serde_json::Value,
}

fn default_params() -> serde_json::Value {
    serde_json::json!({})
}

/// `POST /api/batch/jobs` — admin only, enqueues a PENDING batch job.
pub async fn submit_job(
    State(state): State<AppState>,
    AdminUser(claims): AdminUser,
    Json(req): Json<SubmitJobRequest>,
) -> ApiResult<(StatusCode, Json<BatchJob>)> {
    let job_name = req.job_name.trim().to_uppercase();
    if !VALID_JOB_NAMES.contains(&job_name.as_str()) {
        return Err(ApiError::bad_request(
            format!(
                "Invalid job name '{}'. Allowed: {}",
                job_name,
                VALID_JOB_NAMES.join(", ")
            ),
            Some("JOBNAME"),
        ));
    }

    let job = BatchJob {
        job_id: Uuid::new_v4().to_string(),
        job_name,
        params: req.params,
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
    Ok((StatusCode::ACCEPTED, Json(job)))
}

/// `GET /api/batch/jobs` — newest first; admins see all jobs, regular users see their own report jobs.
pub async fn list_jobs(
    State(state): State<AppState>,
    AuthUser(claims): AuthUser,
    Query(page_params): Query<PageParams>,
) -> ApiResult<Json<PageResponse<BatchJob>>> {
    let filter = if claims.is_admin() {
        doc! {}
    } else {
        doc! { "submittedBy": &claims.sub, "jobName": "TRANREPT" }
    };

    let (page, page_size, skip) = page_params.resolve(BATCH_DEFAULT_PAGE_SIZE);
    let items: Vec<BatchJob> = state
        .db
        .batch_jobs()
        .find(filter)
        .sort(doc! { "submittedAt": -1 })
        .skip(skip)
        .limit((page_size + 1) as i64)
        .await?
        .try_collect()
        .await?;

    Ok(Json(PageResponse::from_fetched(items, page, page_size)))
}

fn can_access_job(claims: &Claims, job: &BatchJob) -> bool {
    claims.is_admin() || (job.submitted_by == claims.sub && job.job_name == "TRANREPT")
}

/// `GET /api/batch/jobs/{jobId}` — admin or owner of own report job.
pub async fn get_job(
    State(state): State<AppState>,
    AuthUser(claims): AuthUser,
    Path(job_id): Path<String>,
) -> ApiResult<Json<BatchJob>> {
    let job = state
        .db
        .batch_jobs()
        .find_one(doc! { "jobId": job_id.trim() })
        .await?
        .ok_or_else(|| ApiError::not_found("Batch job not found", None))?;

    if !can_access_job(&claims, &job) {
        return Err(ApiError::forbidden("Admin privileges required"));
    }

    Ok(Json(job))
}

/// `GET /api/batch/jobs/{jobId}/artifacts/{name}` — raw artifact content with its content type.
pub async fn get_artifact(
    State(state): State<AppState>,
    AuthUser(claims): AuthUser,
    Path((job_id, name)): Path<(String, String)>,
) -> ApiResult<Response> {
    let job = state
        .db
        .batch_jobs()
        .find_one(doc! { "jobId": job_id.trim() })
        .await?
        .ok_or_else(|| ApiError::not_found("Batch job not found", None))?;

    if !can_access_job(&claims, &job) {
        return Err(ApiError::forbidden("Admin privileges required"));
    }

    let artifact = job
        .artifacts
        .into_iter()
        .find(|a| a.name == name)
        .ok_or_else(|| ApiError::not_found("Artifact not found", None))?;

    let content_type = HeaderValue::from_str(&artifact.content_type)
        .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream"));

    Ok((
        StatusCode::OK,
        [(CONTENT_TYPE, content_type)],
        artifact.content,
    )
        .into_response())
}
