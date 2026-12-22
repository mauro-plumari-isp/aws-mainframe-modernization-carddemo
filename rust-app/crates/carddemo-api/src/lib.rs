//! CardDemo REST API backend (axum + mongodb + tokio).
//!
//! Replicates the online CICS COBOL transactions in `app/cbl/CO*.cbl`
//! according to `rust-app/docs/API.md`.

pub mod auth;
pub mod error;
pub mod pagination;
pub mod routes;

use std::collections::HashSet;
use std::sync::Arc;

use axum::routing::{get, post};
use axum::Router;
use carddemo_core::Db;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub jwt_secret: String,
    pub revoked_tokens: Arc<RwLock<HashSet<String>>>,
}

impl AppState {
    pub fn new(db: Db, jwt_secret: String) -> Self {
        Self {
            db,
            jwt_secret,
            revoked_tokens: Arc::new(RwLock::new(HashSet::new())),
        }
    }
}

pub fn build_router(state: AppState) -> Router {
    Router::new()
        // Health
        .route("/api/health", get(routes::health))
        // Auth (COSGN00C)
        .route("/api/auth/signon", post(auth::signon))
        .route("/api/auth/signoff", post(auth::signoff))
        .route("/api/auth/me", get(auth::me))
        // Menus (COMEN01C / COADM01C)
        .route("/api/menu", get(routes::menu))
        // Accounts (COACTVWC / COACTUPC)
        .route(
            "/api/accounts/{acct_id}",
            get(routes::accounts::get_account).put(routes::accounts::update_account),
        )
        // Cards (COCRDLIC / COCRDSLC / COCRDUPC)
        .route("/api/cards", get(routes::cards::list_cards))
        .route(
            "/api/cards/{card_num}",
            get(routes::cards::get_card).put(routes::cards::update_card),
        )
        // Transactions (COTRN00C / COTRN01C / COTRN02C)
        .route(
            "/api/transactions",
            get(routes::transactions::list_transactions)
                .post(routes::transactions::add_transaction),
        )
        .route(
            "/api/transactions/{tran_id}",
            get(routes::transactions::get_transaction),
        )
        // Bill payment (COBIL00C)
        .route(
            "/api/bill-payment/{acct_id}",
            get(routes::bill_payment::get_bill_payment),
        )
        .route("/api/bill-payment", post(routes::bill_payment::pay_bill))
        // Users (COUSR00C-03C) — admin only
        .route(
            "/api/users",
            get(routes::users::list_users).post(routes::users::add_user),
        )
        .route(
            "/api/users/{user_id}",
            get(routes::users::get_user)
                .put(routes::users::update_user)
                .delete(routes::users::delete_user),
        )
        // Reports (CORPT00C)
        .route("/api/reports", post(routes::reports::submit_report))
        // Batch jobs
        .route(
            "/api/batch/jobs",
            get(routes::batch::list_jobs).post(routes::batch::submit_job),
        )
        .route("/api/batch/jobs/{job_id}", get(routes::batch::get_job))
        .route(
            "/api/batch/jobs/{job_id}/artifacts/{name}",
            get(routes::batch::get_artifact),
        )
        // Reference data
        .route(
            "/api/reference/transaction-types",
            get(routes::list_transaction_types),
        )
        .route(
            "/api/reference/transaction-categories",
            get(routes::list_transaction_categories),
        )
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
