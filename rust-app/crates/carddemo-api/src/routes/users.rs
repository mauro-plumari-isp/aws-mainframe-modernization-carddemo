//! Admin-only user management endpoints replicating COUSR00C, COUSR01C, COUSR02C, and COUSR03C.

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use carddemo_core::auth::{hash_password, normalize_credential, verify_password};
use carddemo_core::models::User;
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde::{Deserialize, Serialize};

use crate::auth::AdminUser;
use crate::error::{is_duplicate_key_error, ApiError, ApiResult};
use crate::pagination::{PageParams, PageResponse};
use crate::AppState;

const USERS_DEFAULT_PAGE_SIZE: usize = 10;

/// Public user projection that never exposes `passwordHash`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserView {
    pub user_id: String,
    pub first_name: String,
    pub last_name: String,
    pub user_type: String,
}

impl From<User> for UserView {
    fn from(u: User) -> Self {
        Self {
            user_id: u.user_id,
            first_name: u.first_name,
            last_name: u.last_name,
            user_type: u.user_type,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserListQuery {
    pub start_user_id: Option<String>,
    #[serde(flatten)]
    pub page: PageParams,
}

/// `GET /api/users` — replicates COUSR00C (10 rows per page, admin only).
pub async fn list_users(
    State(state): State<AppState>,
    AdminUser(_): AdminUser,
    Query(q): Query<UserListQuery>,
) -> ApiResult<Json<PageResponse<UserView>>> {
    let mut filter = doc! {};
    if let Some(ref start) = q.start_user_id {
        let s = normalize_credential(start);
        if !s.is_empty() {
            filter.insert("userId", doc! { "$gte": s });
        }
    }

    let (page, page_size, skip) = q.page.resolve(USERS_DEFAULT_PAGE_SIZE);
    let users: Vec<User> = state
        .db
        .users()
        .find(filter)
        .sort(doc! { "userId": 1 })
        .skip(skip)
        .limit((page_size + 1) as i64)
        .await?
        .try_collect()
        .await?;

    let views: Vec<UserView> = users.into_iter().map(UserView::from).collect();
    Ok(Json(PageResponse::from_fetched(views, page, page_size)))
}

/// `GET /api/users/{userId}` — admin only, never returns `passwordHash`.
pub async fn get_user(
    State(state): State<AppState>,
    AdminUser(_): AdminUser,
    Path(user_id_raw): Path<String>,
) -> ApiResult<Json<UserView>> {
    let user_id = normalize_credential(&user_id_raw);
    if user_id.is_empty() {
        return Err(ApiError::bad_request(
            "User ID can NOT be empty...",
            Some("USRIDIN"),
        ));
    }

    let user = state
        .db
        .users()
        .find_one(doc! { "userId": &user_id })
        .await?
        .ok_or_else(|| ApiError::not_found("User ID NOT found...", Some("USRIDIN")))?;

    Ok(Json(UserView::from(user)))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddUserRequest {
    #[serde(default)]
    pub user_id: String,
    #[serde(default)]
    pub first_name: String,
    #[serde(default)]
    pub last_name: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub user_type: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserMutationResponse {
    pub user: UserView,
    pub message: String,
}

/// `POST /api/users` — replicates COUSR01C `PROCESS-ENTER-KEY` & `WRITE-USER-SEC-FILE`.
pub async fn add_user(
    State(state): State<AppState>,
    AdminUser(_): AdminUser,
    Json(req): Json<AddUserRequest>,
) -> ApiResult<(StatusCode, Json<UserMutationResponse>)> {
    let first_name = req.first_name.trim().to_string();
    if first_name.is_empty() {
        return Err(ApiError::bad_request(
            "First Name can NOT be empty...",
            Some("FNAME"),
        ));
    }
    let last_name = req.last_name.trim().to_string();
    if last_name.is_empty() {
        return Err(ApiError::bad_request(
            "Last Name can NOT be empty...",
            Some("LNAME"),
        ));
    }
    let user_id = normalize_credential(&req.user_id);
    if user_id.is_empty() {
        return Err(ApiError::bad_request(
            "User ID can NOT be empty...",
            Some("USERID"),
        ));
    }
    let password = req.password.trim();
    if password.is_empty() {
        return Err(ApiError::bad_request(
            "Password can NOT be empty...",
            Some("PASSWD"),
        ));
    }
    let user_type = normalize_credential(&req.user_type);
    if user_type.is_empty() {
        return Err(ApiError::bad_request(
            "User Type can NOT be empty...",
            Some("USRTYPE"),
        ));
    }
    if user_type != "A" && user_type != "U" {
        return Err(ApiError::bad_request(
            "User Type must be A or U...",
            Some("USRTYPE"),
        ));
    }

    let password_hash =
        hash_password(password).map_err(|e| ApiError::internal(format!("Hash error: {e}")))?;

    let user = User {
        user_id: user_id.clone(),
        first_name,
        last_name,
        password_hash,
        user_type,
    };

    if let Err(e) = state.db.users().insert_one(&user).await {
        if is_duplicate_key_error(&e) {
            return Err(ApiError::conflict(
                "User ID already exist...",
                Some("USERID"),
            ));
        }
        return Err(e.into());
    }

    let message = format!("User {user_id} has been added ...");
    Ok((
        StatusCode::CREATED,
        Json(UserMutationResponse {
            user: UserView::from(user),
            message,
        }),
    ))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateUserRequest {
    #[serde(default)]
    pub first_name: String,
    #[serde(default)]
    pub last_name: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub user_type: String,
}

/// `PUT /api/users/{userId}` — replicates COUSR02C `UPDATE-USER-INFO` & `UPDATE-USER-SEC-FILE`.
pub async fn update_user(
    State(state): State<AppState>,
    AdminUser(_): AdminUser,
    Path(user_id_raw): Path<String>,
    Json(req): Json<UpdateUserRequest>,
) -> ApiResult<Json<UserMutationResponse>> {
    let user_id = normalize_credential(&user_id_raw);
    if user_id.is_empty() {
        return Err(ApiError::bad_request(
            "User ID can NOT be empty...",
            Some("USRIDIN"),
        ));
    }

    let first_name = req.first_name.trim().to_string();
    if first_name.is_empty() {
        return Err(ApiError::bad_request(
            "First Name can NOT be empty...",
            Some("FNAME"),
        ));
    }
    let last_name = req.last_name.trim().to_string();
    if last_name.is_empty() {
        return Err(ApiError::bad_request(
            "Last Name can NOT be empty...",
            Some("LNAME"),
        ));
    }
    // Unlike COBOL COUSR02C (which pre-filled the plaintext password), GET /api/users/{id}
    // never returns passwordHash, so an empty password here means "keep existing password".
    let password = req.password.trim();
    let user_type = normalize_credential(&req.user_type);
    if user_type.is_empty() {
        return Err(ApiError::bad_request(
            "User Type can NOT be empty...",
            Some("USRTYPE"),
        ));
    }
    if user_type != "A" && user_type != "U" {
        return Err(ApiError::bad_request(
            "User Type must be A or U...",
            Some("USRTYPE"),
        ));
    }

    let existing = state
        .db
        .users()
        .find_one(doc! { "userId": &user_id })
        .await?
        .ok_or_else(|| ApiError::not_found("User ID NOT found...", Some("USRIDIN")))?;

    let pwd_changed = !password.is_empty() && !verify_password(password, &existing.password_hash);
    let modified = first_name != existing.first_name
        || last_name != existing.last_name
        || user_type != existing.user_type
        || pwd_changed;

    if !modified {
        return Err(ApiError::bad_request("Please modify to update ...", None));
    }

    let mut set_doc = doc! {
        "firstName": &first_name,
        "lastName": &last_name,
        "userType": &user_type,
    };
    if pwd_changed {
        let new_hash =
            hash_password(password).map_err(|e| ApiError::internal(format!("Hash error: {e}")))?;
        set_doc.insert("passwordHash", new_hash);
    }

    state
        .db
        .users()
        .update_one(doc! { "userId": &user_id }, doc! { "$set": set_doc })
        .await?;

    let message = format!("User {user_id} has been updated ...");
    Ok(Json(UserMutationResponse {
        user: UserView {
            user_id: existing.user_id,
            first_name,
            last_name,
            user_type,
        },
        message,
    }))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteUserResponse {
    pub message: String,
}

/// `DELETE /api/users/{userId}` — replicates COUSR03C `DELETE-USER-SEC-FILE`.
pub async fn delete_user(
    State(state): State<AppState>,
    AdminUser(_): AdminUser,
    Path(user_id_raw): Path<String>,
) -> ApiResult<Json<DeleteUserResponse>> {
    let user_id = normalize_credential(&user_id_raw);
    if user_id.is_empty() {
        return Err(ApiError::bad_request(
            "User ID can NOT be empty...",
            Some("USRIDIN"),
        ));
    }

    let res = state
        .db
        .users()
        .delete_one(doc! { "userId": &user_id })
        .await?;
    if res.deleted_count == 0 {
        return Err(ApiError::not_found("User ID NOT found...", Some("USRIDIN")));
    }

    Ok(Json(DeleteUserResponse {
        message: format!("User {user_id} has been deleted ..."),
    }))
}
