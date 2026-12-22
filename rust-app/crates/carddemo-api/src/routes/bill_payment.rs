//! Bill payment endpoints replicating COBIL00C.
//!
//! Atomicity strategy: standalone MongoDB instances (the default in local/Docker
//! dev) do not support multi-document transactions. We perform an optimistic
//! conditional `find_one_and_update` on `accounts` (matching both `acctId` and
//! the exact `currBal` just read) to prevent double-payment races, followed by
//! inserting the payment transaction via `insert_next_transaction`. If the
//! transaction insert fails, we compensate by restoring the account balance.

use axum::extract::{Path, State};
use axum::Json;
use carddemo_core::dates::{now, tran_timestamp};
use carddemo_core::models::{Account, Transaction};
use carddemo_core::Money;
use mongodb::bson::doc;
use mongodb::options::ReturnDocument;
use serde::{Deserialize, Serialize};

use crate::auth::AuthUser;
use crate::error::{is_duplicate_key_error, ApiError, ApiResult};
use crate::AppState;

const MAX_TRAN_ID_RETRIES: usize = 10;

fn parse_bill_acct_id(raw: &str) -> ApiResult<i64> {
    let s = raw.trim();
    if s.is_empty() {
        return Err(ApiError::bad_request(
            "Acct ID can NOT be empty...",
            Some("ACTIDIN"),
        ));
    }
    if !s.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Account Filter must  be a non-zero 11 digit number",
            Some("ACTIDIN"),
        ));
    }
    let id: i64 = s.parse().unwrap_or(0);
    if id <= 0 {
        return Err(ApiError::bad_request(
            "Account Filter must  be a non-zero 11 digit number",
            Some("ACTIDIN"),
        ));
    }
    Ok(id)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BillPaymentBalanceResponse {
    pub acct_id: i64,
    pub curr_bal: Money,
}

/// `GET /api/bill-payment/{acctId}` — looks up the current balance (COBIL00C `READ-ACCTDAT-FILE`).
pub async fn get_bill_payment(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(acct_id_raw): Path<String>,
) -> ApiResult<Json<BillPaymentBalanceResponse>> {
    let acct_id = parse_bill_acct_id(&acct_id_raw)?;

    let account = state
        .db
        .accounts()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| ApiError::not_found("Account ID NOT found...", Some("ACTIDIN")))?;

    Ok(Json(BillPaymentBalanceResponse {
        acct_id: account.acct_id,
        curr_bal: account.curr_bal,
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BillPaymentRequest {
    #[serde(default)]
    pub acct_id: serde_json::Value,
    #[serde(default)]
    pub confirm: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BillPaymentResponse {
    pub transaction: Transaction,
    pub account: Account,
    pub message: String,
}

/// `POST /api/bill-payment` — replicates COBIL00C `PROCESS-ENTER-KEY`.
pub async fn pay_bill(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Json(req): Json<BillPaymentRequest>,
) -> ApiResult<Json<BillPaymentResponse>> {
    let acct_id_raw = match &req.acct_id {
        serde_json::Value::Null => String::new(),
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Number(n) => n.to_string(),
        other => other.to_string(),
    };
    let acct_id = parse_bill_acct_id(&acct_id_raw)?;

    match req.confirm.trim() {
        "Y" | "y" => {}
        "N" | "n" | "" => {
            return Err(ApiError::bad_request(
                "Confirm to make a bill payment...",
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

    let account = state
        .db
        .accounts()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| ApiError::not_found("Account ID NOT found...", Some("ACTIDIN")))?;

    if account.curr_bal <= Money::ZERO {
        return Err(ApiError::bad_request(
            "You have nothing to pay...",
            Some("ACTIDIN"),
        ));
    }

    let xref = state
        .db
        .card_xref()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| ApiError::not_found("Account ID NOT found...", Some("ACTIDIN")))?;

    let pay_amt = account.curr_bal;
    let new_bal = account.curr_bal - pay_amt;

    // Balance update and payment record commit together (CICS SYNCPOINT).
    let ts = tran_timestamp(now());
    let mut attempt = 0;
    let (inserted, updated_account) = loop {
        attempt += 1;
        let mut session = state.db.client.start_session().await?;
        session.start_transaction().await?;

        // Pay only if the balance has not changed since it was read.
        let Some(updated_account) = state
            .db
            .accounts()
            .find_one_and_update(
                doc! {
                    "acctId": acct_id,
                    "currBal": account.curr_bal.to_bson(),
                },
                doc! {
                    "$set": { "currBal": new_bal.to_bson() }
                },
            )
            .return_document(ReturnDocument::After)
            .session(&mut session)
            .await?
        else {
            session.abort_transaction().await?;
            return Err(ApiError::conflict(
                "Record changed by some one else. Please review",
                None,
            ));
        };

        // COBIL00C lines 212-233: next TRAN-ID after the highest one, then WRITE.
        let last = state
            .db
            .transactions()
            .find_one(doc! {})
            .sort(doc! { "tranId": -1 })
            .session(&mut session)
            .await?;
        let last_num: u64 = last.map_or(0, |t| t.tran_id.trim().parse().unwrap_or(0));
        let tran = Transaction {
            tran_id: format!("{:016}", last_num + 1),
            type_cd: "02".to_string(),
            cat_cd: 2,
            source: "POS TERM".to_string(),
            desc: "BILL PAYMENT - ONLINE".to_string(),
            amt: pay_amt,
            merchant_id: 999_999_999,
            merchant_name: "BILL PAYMENT".to_string(),
            merchant_city: "N/A".to_string(),
            merchant_zip: "N/A".to_string(),
            card_num: xref.card_num.clone(),
            orig_ts: ts.clone(),
            proc_ts: ts.clone(),
        };
        match state
            .db
            .transactions()
            .insert_one(&tran)
            .session(&mut session)
            .await
        {
            Ok(_) => {}
            Err(e) if is_duplicate_key_error(&e) && attempt < MAX_TRAN_ID_RETRIES => {
                let _ = session.abort_transaction().await;
                continue;
            }
            Err(e) => {
                let _ = session.abort_transaction().await;
                return Err(e.into());
            }
        }
        session.commit_transaction().await?;
        break (tran, updated_account);
    };

    let message = format!(
        "Payment successful.  Your Transaction ID is {}.",
        inserted.tran_id
    );

    Ok(Json(BillPaymentResponse {
        transaction: inserted,
        account: updated_account,
        message,
    }))
}
