use std::net::SocketAddr;

use carddemo_api::{build_router, AppState};
use carddemo_core::Db;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(8080);

    let jwt_secret =
        std::env::var("JWT_SECRET").unwrap_or_else(|_| "change-me-carddemo-dev-secret".to_string());

    let db = Db::from_env().await?;
    db.ensure_indexes().await?;

    let state = AppState::new(db, jwt_secret);
    let app = build_router(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!(%addr, "carddemo-api listening");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
