//! Record layouts translated from the COBOL copybooks in `app/cpy/`.
//!
//! JSON/BSON field names are camelCase. Business keys keep the copybook
//! names (`acctId`, `cardNum`, ...) and are enforced unique by indexes
//! (see [`crate::db::Db::ensure_indexes`]); MongoDB's `_id` is an
//! auto-generated ObjectId and is ignored by these structs.
//!
//! Dates that COBOL keeps as `PIC X(10)` stay `String` in `YYYY-MM-DD`
//! form, and timestamps (`PIC X(26)`) stay COBOL-formatted strings, so that
//! batch output can be compared byte-for-byte with the mainframe version.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::money::Money;

/// CVACT01Y `ACCOUNT-RECORD` (RECLN 300) — ACCTDATA KSDS, key `ACCT-ID`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    /// ACCT-ID PIC 9(11)
    pub acct_id: i64,
    /// ACCT-ACTIVE-STATUS PIC X(01) — 'Y' / 'N'
    pub active_status: String,
    /// ACCT-CURR-BAL PIC S9(10)V99
    pub curr_bal: Money,
    /// ACCT-CREDIT-LIMIT PIC S9(10)V99
    pub credit_limit: Money,
    /// ACCT-CASH-CREDIT-LIMIT PIC S9(10)V99
    pub cash_credit_limit: Money,
    /// ACCT-OPEN-DATE PIC X(10)
    pub open_date: String,
    /// ACCT-EXPIRAION-DATE PIC X(10)
    pub expiration_date: String,
    /// ACCT-REISSUE-DATE PIC X(10)
    pub reissue_date: String,
    /// ACCT-CURR-CYC-CREDIT PIC S9(10)V99
    pub curr_cyc_credit: Money,
    /// ACCT-CURR-CYC-DEBIT PIC S9(10)V99
    pub curr_cyc_debit: Money,
    /// ACCT-ADDR-ZIP PIC X(10)
    pub addr_zip: String,
    /// ACCT-GROUP-ID PIC X(10) — disclosure group (DISCGRP key part)
    pub group_id: String,
}

/// CVACT02Y `CARD-RECORD` (RECLN 150) — CARDDATA KSDS key `CARD-NUM`,
/// AIX on `CARD-ACCT-ID`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    /// CARD-NUM PIC X(16)
    pub card_num: String,
    /// CARD-ACCT-ID PIC 9(11)
    pub acct_id: i64,
    /// CARD-CVV-CD PIC 9(03)
    pub cvv_cd: i32,
    /// CARD-EMBOSSED-NAME PIC X(50)
    pub embossed_name: String,
    /// CARD-EXPIRAION-DATE PIC X(10)
    pub expiration_date: String,
    /// CARD-ACTIVE-STATUS PIC X(01) — 'Y' / 'N'
    pub active_status: String,
}

/// CVACT03Y `CARD-XREF-RECORD` (RECLN 50) — CARDXREF KSDS key
/// `XREF-CARD-NUM`, AIX on `XREF-ACCT-ID`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardXref {
    /// XREF-CARD-NUM PIC X(16)
    pub card_num: String,
    /// XREF-CUST-ID PIC 9(09)
    pub cust_id: i64,
    /// XREF-ACCT-ID PIC 9(11)
    pub acct_id: i64,
}

/// CVCUS01Y `CUSTOMER-RECORD` (RECLN 500) — CUSTDATA KSDS key `CUST-ID`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Customer {
    /// CUST-ID PIC 9(09)
    pub cust_id: i64,
    pub first_name: String,
    pub middle_name: String,
    pub last_name: String,
    pub addr_line_1: String,
    pub addr_line_2: String,
    pub addr_line_3: String,
    /// CUST-ADDR-STATE-CD PIC X(02)
    pub addr_state_cd: String,
    /// CUST-ADDR-COUNTRY-CD PIC X(03)
    pub addr_country_cd: String,
    pub addr_zip: String,
    /// CUST-PHONE-NUM-1 PIC X(15), e.g. `(908)119-8310`
    pub phone_num_1: String,
    pub phone_num_2: String,
    /// CUST-SSN PIC 9(09)
    pub ssn: i64,
    pub govt_issued_id: String,
    /// CUST-DOB-YYYY-MM-DD PIC X(10)
    pub dob: String,
    pub eft_account_id: String,
    /// CUST-PRI-CARD-HOLDER-IND PIC X(01) — 'Y' / 'N'
    pub pri_card_holder_ind: String,
    /// CUST-FICO-CREDIT-SCORE PIC 9(03)
    pub fico_credit_score: i32,
}

/// CVTRA05Y `TRAN-RECORD` (RECLN 350) — TRANSACT KSDS key `TRAN-ID`,
/// AIX on `TRAN-PROC-TS`. CVTRA06Y `DALYTRAN-RECORD` has the identical
/// layout and is stored with this struct in `daily_transactions`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    /// TRAN-ID PIC X(16)
    pub tran_id: String,
    /// TRAN-TYPE-CD PIC X(02)
    pub type_cd: String,
    /// TRAN-CAT-CD PIC 9(04)
    pub cat_cd: i32,
    /// TRAN-SOURCE PIC X(10)
    pub source: String,
    /// TRAN-DESC PIC X(100)
    pub desc: String,
    /// TRAN-AMT PIC S9(09)V99
    pub amt: Money,
    /// TRAN-MERCHANT-ID PIC 9(09)
    pub merchant_id: i64,
    pub merchant_name: String,
    pub merchant_city: String,
    pub merchant_zip: String,
    /// TRAN-CARD-NUM PIC X(16)
    pub card_num: String,
    /// TRAN-ORIG-TS PIC X(26)
    pub orig_ts: String,
    /// TRAN-PROC-TS PIC X(26)
    pub proc_ts: String,
}

/// CBTRN02C reject record: the daily transaction plus the 80-byte
/// validation trailer (`WS-VALIDATION-FAIL-REASON` + description).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyReject {
    pub transaction: Transaction,
    pub reason_code: i32,
    pub reason_desc: String,
    /// Id of the batch job run that produced this reject.
    pub job_id: String,
}

/// CVTRA01Y `TRAN-CAT-BAL-RECORD` (RECLN 50) — TCATBALF KSDS key
/// (`TRANCAT-ACCT-ID`, `TRANCAT-TYPE-CD`, `TRANCAT-CD`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranCatBalance {
    pub acct_id: i64,
    pub type_cd: String,
    pub cat_cd: i32,
    /// TRAN-CAT-BAL PIC S9(09)V99
    pub balance: Money,
}

/// CVTRA02Y `DIS-GROUP-RECORD` (RECLN 50) — DISCGRP KSDS key
/// (`DIS-ACCT-GROUP-ID`, `DIS-TRAN-TYPE-CD`, `DIS-TRAN-CAT-CD`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisclosureGroup {
    pub acct_group_id: String,
    pub tran_type_cd: String,
    pub tran_cat_cd: i32,
    /// DIS-INT-RATE PIC S9(04)V99 — annual percentage rate.
    pub int_rate: Money,
}

/// CVTRA03Y `TRAN-TYPE-RECORD` (RECLN 60) — TRANTYPE KSDS key `TRAN-TYPE`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionType {
    pub type_cd: String,
    pub description: String,
}

/// CVTRA04Y `TRAN-CAT-RECORD` (RECLN 60) — TRANCATG KSDS key
/// (`TRAN-TYPE-CD`, `TRAN-CAT-CD`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionCategory {
    pub type_cd: String,
    pub cat_cd: i32,
    pub description: String,
}

/// CSUSR01Y `SEC-USER-DATA` (RECLN 80) — USRSEC KSDS key `SEC-USR-ID`.
///
/// Deviation from COBOL: the password is stored as an Argon2 hash instead
/// of plain `PIC X(08)`. Verification still upper-cases the input first,
/// as COSGN00C does.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    /// SEC-USR-ID PIC X(08)
    pub user_id: String,
    /// SEC-USR-FNAME PIC X(20)
    pub first_name: String,
    /// SEC-USR-LNAME PIC X(20)
    pub last_name: String,
    /// Argon2 PHC string. Never serialized to API clients.
    #[serde(default)]
    pub password_hash: String,
    /// SEC-USR-TYPE PIC X(01) — 'A' admin, 'U' regular user.
    pub user_type: String,
}

impl User {
    pub fn is_admin(&self) -> bool {
        self.user_type == "A"
    }
}

/// Status of a batch job run (replaces JES job status / RC).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum JobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

/// A file produced by a job step (report, statement, export, ...).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobArtifact {
    /// Logical DD/DSN name, e.g. `STMTFILE`, `HTMLFILE`, `TRANREPT`.
    pub name: String,
    pub content_type: String,
    pub content: String,
}

/// One submitted batch job (replaces JCL submission via the internal
/// reader / Control-M). Stored in `batch_jobs`; the API enqueues
/// `PENDING` jobs and the batch worker executes them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchJob {
    /// UUID string.
    pub job_id: String,
    /// JCL job name: POSTTRAN, INTCALC, COMBTRAN, CREASTMT, TRANREPT,
    /// TRANBKP, CBEXPORT, CBIMPORT, ...
    pub job_name: String,
    /// Job parameters (e.g. `{"startDate":"2022-01-01","endDate":"2022-12-31"}`
    /// for TRANREPT, `{"runDate":"2022071800"}` for INTCALC's PARM).
    #[serde(default)]
    pub params: serde_json::Value,
    pub status: JobStatus,
    /// COBOL RETURN-CODE (0 ok, 4 warning e.g. rejects, 8/12/16 error).
    pub return_code: Option<i32>,
    pub submitted_by: String,
    pub submitted_at: DateTime<Utc>,
    pub started_at: Option<DateTime<Utc>>,
    pub finished_at: Option<DateTime<Utc>>,
    /// SYSOUT lines (the program's DISPLAY output).
    #[serde(default)]
    pub log: Vec<String>,
    #[serde(default)]
    pub artifacts: Vec<JobArtifact>,
}
