//! Authentication & authorization replicating COSGN00C sign-on,
//! JWT HS256 issuance, and server-side sign-off token revocation.

use axum::extract::{FromRequestParts, State};
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use axum::http::StatusCode;
use axum::Json;
use carddemo_core::auth::{normalize_credential, verify_password};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use mongodb::bson::doc;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{ApiError, ApiResult};
use crate::AppState;

/// JWT claims per `rust-app/docs/API.md`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Claims {
    pub sub: String,
    pub user_type: String,
    pub first_name: String,
    pub last_name: String,
    pub exp: usize,
    pub jti: String,
}

impl Claims {
    pub fn is_admin(&self) -> bool {
        self.user_type == "A"
    }
}

/// Extractor for any authenticated user (`Authorization: Bearer <jwt>`).
#[derive(Debug, Clone)]
pub struct AuthUser(pub Claims);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| ApiError::unauthorized("Missing Authorization header", None))?;

        let token = header
            .strip_prefix("Bearer ")
            .or_else(|| header.strip_prefix("bearer "))
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| ApiError::unauthorized("Invalid Authorization header", None))?;

        let mut validation = Validation::new(Algorithm::HS256);
        validation.validate_exp = true;

        let data = decode::<Claims>(
            token,
            &DecodingKey::from_secret(state.jwt_secret.as_bytes()),
            &validation,
        )
        .map_err(|_| ApiError::unauthorized("Invalid or expired token", None))?;

        if state
            .db
            .revoked_tokens()
            .find_one(doc! { "jti": &data.claims.jti })
            .await?
            .is_some()
        {
            return Err(ApiError::unauthorized("Token has been revoked", None));
        }

        Ok(AuthUser(data.claims))
    }
}

/// Extractor requiring an Admin user (`userType == "A"`). Returns 403 for `"U"`.
#[derive(Debug, Clone)]
pub struct AdminUser(pub Claims);

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(claims) = AuthUser::from_request_parts(parts, state).await?;
        if !claims.is_admin() {
            return Err(ApiError::forbidden("Admin privileges required"));
        }
        // The token's role may be stale: the user could have been deleted or demoted.
        let user = state
            .db
            .users()
            .find_one(doc! { "userId": &claims.sub })
            .await?
            .ok_or_else(|| ApiError::unauthorized("User not found. Try again ...", None))?;
        if user.user_type != "A" {
            return Err(ApiError::forbidden("Admin privileges required"));
        }
        Ok(AdminUser(claims))
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignonRequest {
    #[serde(default)]
    pub user_id: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SignonResponse {
    pub token: String,
    pub user_id: String,
    pub user_type: String,
    pub first_name: String,
    pub last_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeResponse {
    pub user_id: String,
    pub user_type: String,
    pub first_name: String,
    pub last_name: String,
}

/// `POST /api/auth/signon` — replicates COSGN00C `PROCESS-ENTER-KEY` & `READ-USER-SEC-FILE`.
pub async fn signon(
    State(state): State<AppState>,
    Json(req): Json<SignonRequest>,
) -> ApiResult<Json<SignonResponse>> {
    let raw_id = req.user_id.trim();
    if raw_id.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter User ID ...",
            Some("USERID"),
        ));
    }
    let raw_pwd = req.password.trim();
    if raw_pwd.is_empty() {
        return Err(ApiError::bad_request(
            "Please enter Password ...",
            Some("PASSWD"),
        ));
    }

    let user_id = normalize_credential(raw_id);
    let user = state
        .db
        .users()
        .find_one(doc! { "userId": &user_id })
        .await?
        .ok_or_else(|| ApiError::unauthorized("User not found. Try again ...", Some("USERID")))?;

    if !verify_password(raw_pwd, &user.password_hash) {
        return Err(ApiError::unauthorized(
            "Wrong Password. Try again ...",
            Some("PASSWD"),
        ));
    }

    let exp = (Utc::now() + Duration::hours(24)).timestamp() as usize;
    let claims = Claims {
        sub: user.user_id.clone(),
        user_type: user.user_type.clone(),
        first_name: user.first_name.clone(),
        last_name: user.last_name.clone(),
        exp,
        jti: Uuid::new_v4().to_string(),
    };

    let token = encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(state.jwt_secret.as_bytes()),
    )
    .map_err(|e| ApiError::internal(format!("Failed to sign JWT: {e}")))?;

    Ok(Json(SignonResponse {
        token,
        user_id: user.user_id,
        user_type: user.user_type,
        first_name: user.first_name,
        last_name: user.last_name,
    }))
}

/// `POST /api/auth/signoff` — revokes the caller's JWT server-side.
/// Persisted in `revoked_tokens` until the token expires (TTL index), so it survives restarts.
pub async fn signoff(
    State(state): State<AppState>,
    AuthUser(claims): AuthUser,
) -> ApiResult<StatusCode> {
    let expires_at = mongodb::bson::DateTime::from_millis(claims.exp as i64 * 1000);
    state
        .db
        .revoked_tokens()
        .update_one(
            doc! { "jti": &claims.jti },
            doc! { "$set": { "expiresAt": expires_at } },
        )
        .upsert(true)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/auth/me` — returns the authenticated user's profile.
pub async fn me(AuthUser(claims): AuthUser) -> Json<MeResponse> {
    Json(MeResponse {
        user_id: claims.sub,
        user_type: claims.user_type,
        first_name: claims.first_name,
        last_name: claims.last_name,
    })
}
