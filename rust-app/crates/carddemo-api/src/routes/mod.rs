pub mod accounts;
pub mod batch;
pub mod bill_payment;
pub mod cards;
pub mod lookups;
pub mod reports;
pub mod transactions;
pub mod users;

use axum::extract::State;
use axum::Json;
use carddemo_core::models::{TransactionCategory, TransactionType};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde::Serialize;

use crate::auth::AuthUser;
use crate::error::ApiResult;
use crate::AppState;

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
}

/// `GET /api/health`
pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse { status: "ok" })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuOption {
    pub num: u8,
    pub name: &'static str,
    pub program: &'static str,
    pub route: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuResponse {
    pub title: &'static str,
    pub options: Vec<MenuOption>,
}

/// `GET /api/menu` — replicates COMEN01C/COMEN02Y (regular user) and COADM01C/COADM02Y (admin).
pub async fn menu(AuthUser(claims): AuthUser) -> Json<MenuResponse> {
    if claims.is_admin() {
        Json(MenuResponse {
            title: "Admin Menu",
            options: vec![
                MenuOption {
                    num: 1,
                    name: "User List (Security)",
                    program: "COUSR00C",
                    route: "/users",
                },
                MenuOption {
                    num: 2,
                    name: "User Add (Security)",
                    program: "COUSR01C",
                    route: "/users/add",
                },
                MenuOption {
                    num: 3,
                    name: "User Update (Security)",
                    program: "COUSR02C",
                    route: "/users/update",
                },
                MenuOption {
                    num: 4,
                    name: "User Delete (Security)",
                    program: "COUSR03C",
                    route: "/users/delete",
                },
                MenuOption {
                    num: 5,
                    name: "Batch Jobs",
                    program: "BATCH",
                    route: "/batch",
                },
            ],
        })
    } else {
        Json(MenuResponse {
            title: "Main Menu",
            options: vec![
                MenuOption {
                    num: 1,
                    name: "Account View",
                    program: "COACTVWC",
                    route: "/accounts/view",
                },
                MenuOption {
                    num: 2,
                    name: "Account Update",
                    program: "COACTUPC",
                    route: "/accounts/update",
                },
                MenuOption {
                    num: 3,
                    name: "Credit Card List",
                    program: "COCRDLIC",
                    route: "/cards",
                },
                MenuOption {
                    num: 4,
                    name: "Credit Card View",
                    program: "COCRDSLC",
                    route: "/cards/view",
                },
                MenuOption {
                    num: 5,
                    name: "Credit Card Update",
                    program: "COCRDUPC",
                    route: "/cards/update",
                },
                MenuOption {
                    num: 6,
                    name: "Transaction List",
                    program: "COTRN00C",
                    route: "/transactions",
                },
                MenuOption {
                    num: 7,
                    name: "Transaction View",
                    program: "COTRN01C",
                    route: "/transactions/view",
                },
                MenuOption {
                    num: 8,
                    name: "Transaction Add",
                    program: "COTRN02C",
                    route: "/transactions/add",
                },
                MenuOption {
                    num: 9,
                    name: "Transaction Reports",
                    program: "CORPT00C",
                    route: "/reports",
                },
                MenuOption {
                    num: 10,
                    name: "Bill Payment",
                    program: "COBIL00C",
                    route: "/bill-payment",
                },
            ],
        })
    }
}

/// `GET /api/reference/transaction-types`
pub async fn list_transaction_types(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
) -> ApiResult<Json<Vec<TransactionType>>> {
    let items: Vec<TransactionType> = state
        .db
        .transaction_types()
        .find(doc! {})
        .sort(doc! { "typeCd": 1 })
        .await?
        .try_collect()
        .await?;
    Ok(Json(items))
}

/// `GET /api/reference/transaction-categories`
pub async fn list_transaction_categories(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
) -> ApiResult<Json<Vec<TransactionCategory>>> {
    let items: Vec<TransactionCategory> = state
        .db
        .transaction_categories()
        .find(doc! {})
        .sort(doc! { "typeCd": 1, "catCd": 1 })
        .await?
        .try_collect()
        .await?;
    Ok(Json(items))
}
