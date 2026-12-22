use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use mongodb::error::{ErrorKind, WriteFailure};
use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorBody {
    pub error: String,
    pub field: Option<String>,
}

#[derive(Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub error: String,
    pub field: Option<String>,
}

impl ApiError {
    pub fn new(status: StatusCode, error: impl Into<String>, field: Option<&str>) -> Self {
        Self {
            status,
            error: error.into(),
            field: field.map(str::to_string),
        }
    }

    pub fn bad_request(msg: impl Into<String>, field: Option<&str>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, msg, field)
    }

    pub fn unauthorized(msg: impl Into<String>, field: Option<&str>) -> Self {
        Self::new(StatusCode::UNAUTHORIZED, msg, field)
    }

    pub fn forbidden(msg: impl Into<String>) -> Self {
        Self::new(StatusCode::FORBIDDEN, msg, None)
    }

    pub fn not_found(msg: impl Into<String>, field: Option<&str>) -> Self {
        Self::new(StatusCode::NOT_FOUND, msg, field)
    }

    pub fn conflict(msg: impl Into<String>, field: Option<&str>) -> Self {
        Self::new(StatusCode::CONFLICT, msg, field)
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, msg, None)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(ErrorBody {
                error: self.error,
                field: self.field,
            }),
        )
            .into_response()
    }
}

impl From<mongodb::error::Error> for ApiError {
    fn from(err: mongodb::error::Error) -> Self {
        // Write conflicts inside a multi-document transaction (concurrent update).
        if err.contains_label(mongodb::error::TRANSIENT_TRANSACTION_ERROR) {
            return ApiError::conflict("Record changed by some one else. Please review", None);
        }
        tracing::error!(error = %err, "MongoDB error");
        ApiError::internal(format!("Database error: {err}"))
    }
}

pub type ApiResult<T> = Result<T, ApiError>;

pub fn is_duplicate_key_error(err: &mongodb::error::Error) -> bool {
    match err.kind.as_ref() {
        ErrorKind::Write(WriteFailure::WriteError(we)) => we.code == 11000,
        ErrorKind::Write(WriteFailure::WriteConcernError(wce)) => wce.code == 11000,
        ErrorKind::Command(ce) => ce.code == 11000,
        _ => false,
    }
}

/// Equality filter on every field of the record as originally read: an update
/// using it matches nothing if the stored record changed since (COBOL
/// `9600-WRITE-PROCESSING` compare-before-REWRITE).
pub fn record_filter<T: serde::Serialize>(orig: &T) -> ApiResult<mongodb::bson::Document> {
    mongodb::bson::to_raw_document_buf(orig)
        .map_err(|e| ApiError::internal(e.to_string()))?
        .to_document()
        .map_err(|e| ApiError::internal(e.to_string()))
}
