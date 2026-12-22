//! MongoDB access: collection names, typed handles and the indexes that
//! replace the VSAM KSDS primary keys and alternate indexes (AIX).

use mongodb::bson::{doc, Document};
use mongodb::options::IndexOptions;
use mongodb::{Client, Collection, Database, IndexModel};

use crate::models::*;

pub mod names {
    pub const ACCOUNTS: &str = "accounts";
    pub const CARDS: &str = "cards";
    pub const CARD_XREF: &str = "card_xref";
    pub const CUSTOMERS: &str = "customers";
    pub const TRANSACTIONS: &str = "transactions";
    pub const SYSTEM_TRANSACTIONS: &str = "system_transactions";
    pub const TRANSACTION_BACKUPS: &str = "transaction_backups";
    pub const DAILY_TRANSACTIONS: &str = "daily_transactions";
    pub const DAILY_REJECTS: &str = "daily_rejects";
    pub const TRAN_CAT_BALANCES: &str = "tran_cat_balances";
    pub const DISCLOSURE_GROUPS: &str = "disclosure_groups";
    pub const TRANSACTION_TYPES: &str = "transaction_types";
    pub const TRANSACTION_CATEGORIES: &str = "transaction_categories";
    pub const USERS: &str = "users";
    pub const BATCH_JOBS: &str = "batch_jobs";
    pub const REVOKED_TOKENS: &str = "revoked_tokens";
}

pub const DEFAULT_URI: &str = "mongodb://localhost:27017/?directConnection=true";
pub const DEFAULT_DB: &str = "carddemo";

#[derive(Clone)]
pub struct Db {
    pub client: Client,
    pub db: Database,
}

impl Db {
    /// Connects using `MONGODB_URI` / `MONGODB_DB` (defaults:
    /// `mongodb://localhost:27017`, `carddemo`).
    pub async fn from_env() -> anyhow::Result<Self> {
        let uri = std::env::var("MONGODB_URI").unwrap_or_else(|_| DEFAULT_URI.to_string());
        let name = std::env::var("MONGODB_DB").unwrap_or_else(|_| DEFAULT_DB.to_string());
        Self::connect(&uri, &name).await
    }

    pub async fn connect(uri: &str, db_name: &str) -> anyhow::Result<Self> {
        let client = Client::with_uri_str(uri).await?;
        let db = client.database(db_name);
        db.run_command(doc! { "ping": 1 }).await?;
        Ok(Self { client, db })
    }

    pub fn accounts(&self) -> Collection<Account> {
        self.db.collection(names::ACCOUNTS)
    }
    pub fn cards(&self) -> Collection<Card> {
        self.db.collection(names::CARDS)
    }
    pub fn card_xref(&self) -> Collection<CardXref> {
        self.db.collection(names::CARD_XREF)
    }
    pub fn customers(&self) -> Collection<Customer> {
        self.db.collection(names::CUSTOMERS)
    }
    pub fn transactions(&self) -> Collection<Transaction> {
        self.db.collection(names::TRANSACTIONS)
    }
    pub fn system_transactions(&self) -> Collection<Transaction> {
        self.db.collection(names::SYSTEM_TRANSACTIONS)
    }
    pub fn transaction_backups(&self) -> Collection<Transaction> {
        self.db.collection(names::TRANSACTION_BACKUPS)
    }
    pub fn daily_transactions(&self) -> Collection<Transaction> {
        self.db.collection(names::DAILY_TRANSACTIONS)
    }
    pub fn daily_rejects(&self) -> Collection<DailyReject> {
        self.db.collection(names::DAILY_REJECTS)
    }
    pub fn tran_cat_balances(&self) -> Collection<TranCatBalance> {
        self.db.collection(names::TRAN_CAT_BALANCES)
    }
    pub fn disclosure_groups(&self) -> Collection<DisclosureGroup> {
        self.db.collection(names::DISCLOSURE_GROUPS)
    }
    pub fn transaction_types(&self) -> Collection<TransactionType> {
        self.db.collection(names::TRANSACTION_TYPES)
    }
    pub fn transaction_categories(&self) -> Collection<TransactionCategory> {
        self.db.collection(names::TRANSACTION_CATEGORIES)
    }
    pub fn users(&self) -> Collection<User> {
        self.db.collection(names::USERS)
    }
    pub fn batch_jobs(&self) -> Collection<BatchJob> {
        self.db.collection(names::BATCH_JOBS)
    }
    /// Signed-off JWT ids (`jti`, `expiresAt`), purged by a TTL index once the token expires.
    pub fn revoked_tokens(&self) -> Collection<Document> {
        self.db.collection(names::REVOKED_TOKENS)
    }

    /// Creates the indexes equivalent to the VSAM cluster keys and AIX
    /// paths defined in the IDCAMS JCL (ACCTFILE, CARDFILE, XREFFILE,
    /// CUSTFILE, TRANFILE/TRANIDX, TCATBALF, DISCGRP, TRANTYPE, TRANCATG,
    /// DUSRSECJ). Idempotent.
    pub async fn ensure_indexes(&self) -> anyhow::Result<()> {
        for (coll, keys, unique, name) in index_specs() {
            let model = IndexModel::builder()
                .keys(keys)
                .options(
                    IndexOptions::builder()
                        .unique(unique)
                        .name(name.to_string())
                        .build(),
                )
                .build();
            self.db
                .collection::<Document>(coll)
                .create_index(model)
                .await?;
        }
        let ttl = IndexModel::builder()
            .keys(doc! { "expiresAt": 1 })
            .options(
                IndexOptions::builder()
                    .expire_after(std::time::Duration::ZERO)
                    .name("REVOKED_TOKENS_TTL".to_string())
                    .build(),
            )
            .build();
        self.revoked_tokens().create_index(ttl).await?;
        Ok(())
    }
}

/// (collection, keys, unique, index name)
pub fn index_specs() -> Vec<(&'static str, Document, bool, &'static str)> {
    use names::*;
    vec![
        (ACCOUNTS, doc! { "acctId": 1 }, true, "ACCTDATA_KSDS"),
        (CARDS, doc! { "cardNum": 1 }, true, "CARDDATA_KSDS"),
        (
            REVOKED_TOKENS,
            doc! { "jti": 1 },
            true,
            "REVOKED_TOKENS_JTI",
        ),
        (
            CARDS,
            doc! { "acctId": 1, "cardNum": 1 },
            false,
            "CARDDATA_AIX_ACCTID",
        ),
        (CARD_XREF, doc! { "cardNum": 1 }, true, "CARDXREF_KSDS"),
        (
            CARD_XREF,
            doc! { "acctId": 1 },
            false,
            "CARDXREF_AIX_ACCTID",
        ),
        (CARD_XREF, doc! { "custId": 1 }, false, "CARDXREF_CUSTID"),
        (CUSTOMERS, doc! { "custId": 1 }, true, "CUSTDATA_KSDS"),
        (CUSTOMERS, doc! { "ssn": 1 }, false, "CUSTDATA_SSN"),
        (TRANSACTIONS, doc! { "tranId": 1 }, true, "TRANSACT_KSDS"),
        (
            TRANSACTIONS,
            doc! { "procTs": 1 },
            false,
            "TRANSACT_AIX_PROCTS",
        ),
        (
            TRANSACTIONS,
            doc! { "cardNum": 1, "tranId": 1 },
            false,
            "TRANSACT_CARDNUM",
        ),
        (
            SYSTEM_TRANSACTIONS,
            doc! { "tranId": 1 },
            false,
            "SYSTRAN_TRANID",
        ),
        (
            TRANSACTION_BACKUPS,
            doc! { "tranId": 1 },
            false,
            "TRANBKP_TRANID",
        ),
        (
            DAILY_TRANSACTIONS,
            doc! { "tranId": 1 },
            false,
            "DALYTRAN_TRANID",
        ),
        (DAILY_REJECTS, doc! { "jobId": 1 }, false, "DALYREJS_JOBID"),
        (
            TRAN_CAT_BALANCES,
            doc! { "acctId": 1, "typeCd": 1, "catCd": 1 },
            true,
            "TCATBALF_KSDS",
        ),
        (
            DISCLOSURE_GROUPS,
            doc! { "acctGroupId": 1, "tranTypeCd": 1, "tranCatCd": 1 },
            true,
            "DISCGRP_KSDS",
        ),
        (
            TRANSACTION_TYPES,
            doc! { "typeCd": 1 },
            true,
            "TRANTYPE_KSDS",
        ),
        (
            TRANSACTION_CATEGORIES,
            doc! { "typeCd": 1, "catCd": 1 },
            true,
            "TRANCATG_KSDS",
        ),
        (USERS, doc! { "userId": 1 }, true, "USRSEC_KSDS"),
        (BATCH_JOBS, doc! { "jobId": 1 }, true, "BATCHJOB_ID"),
        (
            BATCH_JOBS,
            doc! { "status": 1, "submittedAt": 1 },
            false,
            "BATCHJOB_QUEUE",
        ),
    ]
}
