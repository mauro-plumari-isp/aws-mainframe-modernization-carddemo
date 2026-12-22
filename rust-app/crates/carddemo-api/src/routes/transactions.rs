//! Transaction list, view, and add endpoints replicating COTRN00C, COTRN01C, and COTRN02C.

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use carddemo_core::dates::parse_iso_date;
use carddemo_core::models::Transaction;
use carddemo_core::{Db, Money};
use futures::TryStreamExt;
use mongodb::bson::doc;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use std::str::FromStr;

use crate::auth::AuthUser;
use crate::error::{is_duplicate_key_error, ApiError, ApiResult};
use crate::pagination::{PageParams, PageResponse};
use crate::AppState;

const TRANSACTIONS_DEFAULT_PAGE_SIZE: usize = 10;
const MAX_TRAN_ID_RETRIES: usize = 10;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionListQuery {
    pub start_tran_id: Option<String>,
    #[serde(flatten)]
    pub page: PageParams,
}

/// `GET /api/transactions` — replicates COTRN00C (10 rows per page, ordered by tranId).
pub async fn list_transactions(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Query(q): Query<TransactionListQuery>,
) -> ApiResult<Json<PageResponse<Transaction>>> {
    let mut filter = doc! {};
    if let Some(ref start) = q.start_tran_id {
        let s = start.trim();
        if !s.is_empty() {
            filter.insert("tranId", doc! { "$gte": s });
        }
    }

    let (page, page_size, skip) = q.page.resolve(TRANSACTIONS_DEFAULT_PAGE_SIZE);
    let items: Vec<Transaction> = state
        .db
        .transactions()
        .find(filter)
        .sort(doc! { "tranId": 1 })
        .skip(skip)
        .limit((page_size + 1) as i64)
        .await?
        .try_collect()
        .await?;

    Ok(Json(PageResponse::from_fetched(items, page, page_size)))
}

/// `GET /api/transactions/{tranId}` — replicates COTRN01C.
pub async fn get_transaction(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(tran_id_raw): Path<String>,
) -> ApiResult<Json<Transaction>> {
    let tran_id = tran_id_raw.trim();
    if tran_id.is_empty() {
        return Err(ApiError::bad_request(
            "Tran ID can NOT be empty...",
            Some("TRNIDIN"),
        ));
    }

    let tran = state
        .db
        .transactions()
        .find_one(doc! { "tranId": tran_id })
        .await?
        .ok_or_else(|| ApiError::not_found("Transaction ID NOT found...", Some("TRNIDIN")))?;

    Ok(Json(tran))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddTransactionRequest {
    #[serde(default)]
    pub acct_id: Option<serde_json::Value>,
    #[serde(default)]
    pub card_num: Option<String>,
    #[serde(default)]
    pub type_cd: String,
    #[serde(default)]
    pub cat_cd: serde_json::Value,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub desc: String,
    #[serde(default)]
    pub amt: serde_json::Value,
    #[serde(default)]
    pub orig_date: String,
    #[serde(default)]
    pub proc_date: String,
    #[serde(default)]
    pub merchant_id: serde_json::Value,
    #[serde(default)]
    pub merchant_name: String,
    #[serde(default)]
    pub merchant_city: String,
    #[serde(default)]
    pub merchant_zip: String,
    #[serde(default)]
    pub confirm: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddTransactionResponse {
    pub transaction: Transaction,
    pub message: String,
}

fn value_as_trimmed_string(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::Null => String::new(),
        serde_json::Value::String(s) => s.trim().to_string(),
        serde_json::Value::Number(n) => n.to_string(),
        other => other.to_string(),
    }
}

/// `POST /api/transactions` — replicates COTRN02C `PROCESS-ENTER-KEY` & `ADD-TRANSACTION`.
pub async fn add_transaction(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Json(req): Json<AddTransactionRequest>,
) -> ApiResult<(StatusCode, Json<AddTransactionResponse>)> {
    // COTRN02C VALIDATE-INPUT-KEY-FIELDS
    let acct_id_str = req
        .acct_id
        .as_ref()
        .map(value_as_trimmed_string)
        .unwrap_or_default();
    let card_num_str = req
        .card_num
        .as_deref()
        .map(str::trim)
        .unwrap_or_default()
        .to_string();

    let resolved_card_num = if !acct_id_str.is_empty() {
        if !acct_id_str.chars().all(|c| c.is_ascii_digit()) {
            return Err(ApiError::bad_request(
                "Account ID must be Numeric...",
                Some("ACTIDIN"),
            ));
        }
        let acct_id: i64 = acct_id_str
            .parse()
            .map_err(|_| ApiError::bad_request("Account ID must be Numeric...", Some("ACTIDIN")))?;
        let xref = state
            .db
            .card_xref()
            .find_one(doc! { "acctId": acct_id })
            .await?
            .ok_or_else(|| ApiError::not_found("Account ID NOT found...", Some("ACTIDIN")))?;
        xref.card_num
    } else if !card_num_str.is_empty() {
        if !card_num_str.chars().all(|c| c.is_ascii_digit()) {
            return Err(ApiError::bad_request(
                "Card Number must be Numeric...",
                Some("CARDNIN"),
            ));
        }
        let xref = state
            .db
            .card_xref()
            .find_one(doc! { "cardNum": &card_num_str })
            .await?
            .ok_or_else(|| ApiError::not_found("Card Number NOT found...", Some("CARDNIN")))?;
        xref.card_num
    } else {
        return Err(ApiError::bad_request(
            "Account or Card Number must be entered...",
            Some("ACTIDIN"),
        ));
    };

    // COTRN02C VALIDATE-INPUT-DATA-FIELDS — mandatory checks
    let type_cd = req.type_cd.trim().to_string();
    if type_cd.is_empty() {
        return Err(ApiError::bad_request(
            "Type CD can NOT be empty...",
            Some("TTYPCD"),
        ));
    }
    let cat_cd_str = value_as_trimmed_string(&req.cat_cd);
    if cat_cd_str.is_empty() {
        return Err(ApiError::bad_request(
            "Category CD can NOT be empty...",
            Some("TCATCD"),
        ));
    }
    let source = req.source.trim().to_string();
    if source.is_empty() {
        return Err(ApiError::bad_request(
            "Source can NOT be empty...",
            Some("TRNSRC"),
        ));
    }
    let desc = req.desc.trim().to_string();
    if desc.is_empty() {
        return Err(ApiError::bad_request(
            "Description can NOT be empty...",
            Some("TDESC"),
        ));
    }
    let amt_str = value_as_trimmed_string(&req.amt);
    if amt_str.is_empty() {
        return Err(ApiError::bad_request(
            "Amount can NOT be empty...",
            Some("TRNAMT"),
        ));
    }
    let orig_date = req.orig_date.trim().to_string();
    if orig_date.is_empty() {
        return Err(ApiError::bad_request(
            "Orig Date can NOT be empty...",
            Some("TORIGDT"),
        ));
    }
    let proc_date = req.proc_date.trim().to_string();
    if proc_date.is_empty() {
        return Err(ApiError::bad_request(
            "Proc Date can NOT be empty...",
            Some("TPROCDT"),
        ));
    }
    let merchant_id_str = value_as_trimmed_string(&req.merchant_id);
    if merchant_id_str.is_empty() {
        return Err(ApiError::bad_request(
            "Merchant ID can NOT be empty...",
            Some("MID"),
        ));
    }
    let merchant_name = req.merchant_name.trim().to_string();
    if merchant_name.is_empty() {
        return Err(ApiError::bad_request(
            "Merchant Name can NOT be empty...",
            Some("MNAME"),
        ));
    }
    let merchant_city = req.merchant_city.trim().to_string();
    if merchant_city.is_empty() {
        return Err(ApiError::bad_request(
            "Merchant City can NOT be empty...",
            Some("MCITY"),
        ));
    }
    let merchant_zip = req.merchant_zip.trim().to_string();
    if merchant_zip.is_empty() {
        return Err(ApiError::bad_request(
            "Merchant Zip can NOT be empty...",
            Some("MZIP"),
        ));
    }

    // Numeric & format checks
    if !type_cd.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Type CD must be Numeric...",
            Some("TTYPCD"),
        ));
    }
    if !cat_cd_str.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Category CD must be Numeric...",
            Some("TCATCD"),
        ));
    }
    let cat_cd: i32 = cat_cd_str
        .parse()
        .map_err(|_| ApiError::bad_request("Category CD must be Numeric...", Some("TCATCD")))?;

    let amt = parse_tran_amount(&amt_str)?;

    validate_tran_date(&orig_date, "Orig Date", "TORIGDT")?;
    validate_tran_date(&proc_date, "Proc Date", "TPROCDT")?;

    if !merchant_id_str.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Merchant ID must be Numeric...",
            Some("MID"),
        ));
    }
    let merchant_id: i64 = merchant_id_str
        .parse()
        .map_err(|_| ApiError::bad_request("Merchant ID must be Numeric...", Some("MID")))?;

    // COTRN02C PROCESS-ENTER-KEY confirmation check
    match req.confirm.trim() {
        "Y" | "y" => {}
        "N" | "n" | "" => {
            return Err(ApiError::bad_request(
                "Confirm to add this transaction...",
                Some("CONFIRM"),
            ));
        }
        _ => {
            return Err(ApiError::bad_request(
                "Invalid value. Valid values are (Y/N)...",
                Some("CONFIRM"),
            ));
        }
    }

    let mut template = Transaction {
        tran_id: String::new(),
        type_cd,
        cat_cd,
        source,
        desc,
        amt,
        merchant_id,
        merchant_name,
        merchant_city,
        merchant_zip,
        card_num: resolved_card_num,
        orig_ts: orig_date,
        proc_ts: proc_date,
    };

    let inserted = insert_next_transaction(&state.db, &mut template).await?;
    let message = format!(
        "Transaction added successfully.  Your Tran ID is {}.",
        inserted.tran_id
    );

    Ok((
        StatusCode::CREATED,
        Json(AddTransactionResponse {
            transaction: inserted,
            message,
        }),
    ))
}

fn parse_tran_amount(raw: &str) -> ApiResult<Money> {
    let s = raw.trim();
    // Accept optional leading +/- followed by digits and optional .dd, within PIC S9(8)V99
    let unsigned = s
        .strip_prefix('-')
        .or_else(|| s.strip_prefix('+'))
        .unwrap_or(s);
    let mut parts = unsigned.split('.');
    let int_part = parts.next().unwrap_or("");
    let frac_part = parts.next();
    if parts.next().is_some()
        || int_part.is_empty()
        || int_part.len() > 8
        || !int_part.chars().all(|c| c.is_ascii_digit())
    {
        return Err(ApiError::bad_request(
            "Amount should be in format -99999999.99",
            Some("TRNAMT"),
        ));
    }
    if let Some(f) = frac_part {
        if f.is_empty() || f.len() > 2 || !f.chars().all(|c| c.is_ascii_digit()) {
            return Err(ApiError::bad_request(
                "Amount should be in format -99999999.99",
                Some("TRNAMT"),
            ));
        }
    }
    let dec = Decimal::from_str(s).map_err(|_| {
        ApiError::bad_request("Amount should be in format -99999999.99", Some("TRNAMT"))
    })?;
    Ok(Money::new(dec).rounded())
}

fn validate_tran_date(s: &str, label: &str, field: &str) -> ApiResult<()> {
    let bytes = s.as_bytes();
    let format_ok = bytes.len() == 10
        && bytes[0..4].iter().all(|b| b.is_ascii_digit())
        && bytes[4] == b'-'
        && bytes[5..7].iter().all(|b| b.is_ascii_digit())
        && bytes[7] == b'-'
        && bytes[8..10].iter().all(|b| b.is_ascii_digit());
    if !format_ok {
        return Err(ApiError::bad_request(
            format!("{label} should be in format YYYY-MM-DD"),
            Some(field),
        ));
    }
    if parse_iso_date(s).is_none() {
        return Err(ApiError::bad_request(
            format!("{label} - Not a valid date..."),
            Some(field),
        ));
    }
    Ok(())
}

/// Inserts a new transaction with `tranId = highest existing tranId + 1` zero-padded to 16 chars
/// (COTRN02C `ADD-TRANSACTION` / COBIL00C `PROCESS-ENTER-KEY`), retrying on duplicate-key races.
pub async fn insert_next_transaction(db: &Db, tran: &mut Transaction) -> ApiResult<Transaction> {
    let coll = db.transactions();
    for _ in 0..MAX_TRAN_ID_RETRIES {
        let mut cursor = coll
            .find(doc! {})
            .sort(doc! { "tranId": -1 })
            .limit(1)
            .await?;

        let last_num: u64 = if let Some(last) = cursor.try_next().await? {
            last.tran_id.trim().parse().unwrap_or(0)
        } else {
            0
        };

        let next_id = format!("{:016}", last_num + 1);
        tran.tran_id = next_id;

        match coll.insert_one(&*tran).await {
            Ok(_) => return Ok(tran.clone()),
            Err(e) if is_duplicate_key_error(&e) => continue,
            Err(e) => return Err(e.into()),
        }
    }

    Err(ApiError::conflict("Tran ID already exist...", None))
}
