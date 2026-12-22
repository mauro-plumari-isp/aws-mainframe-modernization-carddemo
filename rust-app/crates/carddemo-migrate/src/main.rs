//! `carddemo-migrate`: replaces the IDCAMS REPRO load jobs (ACCTFILE,
//! CARDFILE, XREFFILE, CUSTFILE, TRANCATG, TRANTYPE, DISCGRP, TCATBALF,
//! DUSRSECJ) by loading the ASCII sample data into MongoDB.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use carddemo_core::auth::hash_password;
use carddemo_core::models::User;
use carddemo_core::Db;
use carddemo_migrate::*;
use clap::Parser;
use mongodb::bson::doc;
use mongodb::Collection;
use serde::Serialize;

#[derive(Parser, Debug)]
#[command(about = "Load CardDemo ASCII sample data into MongoDB")]
struct Args {
    /// Directory containing acctdata.txt, carddata.txt, ...
    #[arg(long, env = "CARDDEMO_DATA_DIR", default_value = "../app/data/ASCII")]
    data_dir: PathBuf,
    /// JCL with the in-stream USRSEC records.
    #[arg(
        long,
        env = "CARDDEMO_USERS_JCL",
        default_value = "../app/jcl/DUSRSECJ.jcl"
    )]
    users_jcl: PathBuf,
    #[arg(long, env = "MONGODB_URI", default_value = carddemo_core::db::DEFAULT_URI)]
    mongodb_uri: String,
    #[arg(long, env = "MONGODB_DB", default_value = carddemo_core::db::DEFAULT_DB)]
    mongodb_db: String,
    /// Drop existing collections before loading (IDCAMS DELETE/DEFINE).
    #[arg(long)]
    drop: bool,
    /// Do nothing if the accounts collection already has data
    /// (used by the docker-compose seed container).
    #[arg(long)]
    if_empty: bool,
}

async fn load<T: Serialize + Send + Sync>(coll: Collection<T>, docs: Vec<T>) -> Result<usize> {
    let n = docs.len();
    if n > 0 {
        coll.insert_many(docs)
            .await
            .with_context(|| format!("insert into {}", coll.name()))?;
    }
    tracing::info!("{:<24} {:>5} records", coll.name(), n);
    Ok(n)
}

fn read(dir: &Path, file: &str) -> Result<String> {
    let p = dir.join(file);
    std::fs::read_to_string(&p).with_context(|| format!("reading {}", p.display()))
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();
    let args = Args::parse();
    let db = Db::connect(&args.mongodb_uri, &args.mongodb_db).await?;

    if args.if_empty && db.accounts().estimated_document_count().await? > 0 {
        tracing::info!("database {} already seeded, skipping", args.mongodb_db);
        db.ensure_indexes().await?;
        return Ok(());
    }
    if args.drop {
        tracing::info!("dropping database {}", args.mongodb_db);
        db.db.drop().await?;
    }
    db.ensure_indexes().await?;

    let d = &args.data_dir;
    load(
        db.accounts(),
        parse_all(&read(d, "acctdata.txt")?, parse_account)?,
    )
    .await?;
    load(
        db.cards(),
        parse_all(&read(d, "carddata.txt")?, parse_card)?,
    )
    .await?;
    load(
        db.card_xref(),
        parse_all(&read(d, "cardxref.txt")?, parse_xref)?,
    )
    .await?;
    load(
        db.customers(),
        parse_all(&read(d, "custdata.txt")?, parse_customer)?,
    )
    .await?;
    load(
        db.daily_transactions(),
        parse_all(&read(d, "dailytran.txt")?, parse_transaction)?,
    )
    .await?;
    load(
        db.disclosure_groups(),
        parse_all(&read(d, "discgrp.txt")?, parse_disclosure_group)?,
    )
    .await?;
    load(
        db.tran_cat_balances(),
        parse_all(&read(d, "tcatbal.txt")?, parse_tran_cat_balance)?,
    )
    .await?;
    load(
        db.transaction_types(),
        parse_all(&read(d, "trantype.txt")?, parse_transaction_type)?,
    )
    .await?;
    load(
        db.transaction_categories(),
        parse_all(&read(d, "trancatg.txt")?, parse_transaction_category)?,
    )
    .await?;

    let jcl = std::fs::read_to_string(&args.users_jcl)
        .with_context(|| format!("reading {}", args.users_jcl.display()))?;
    let users = users_from_jcl(&jcl)?
        .into_iter()
        .map(|u| {
            Ok(User {
                user_id: u.user_id,
                first_name: u.first_name,
                last_name: u.last_name,
                password_hash: hash_password(&u.password)?,
                user_type: u.user_type,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    load(db.users(), users).await?;

    let n = db
        .db
        .collection::<mongodb::bson::Document>("accounts")
        .count_documents(doc! {})
        .await?;
    tracing::info!("migration complete ({n} accounts)");
    Ok(())
}
