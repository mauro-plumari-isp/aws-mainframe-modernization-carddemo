//! Account view & update endpoints replicating COACTVWC and COACTUPC.

use axum::extract::{Path, State};
use axum::Json;
use carddemo_core::dates::{now, validate_ymd};
use carddemo_core::models::{Account, Card, Customer};
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde::{Deserialize, Serialize};

use crate::auth::AuthUser;
use crate::error::{record_filter, ApiError, ApiResult};
use crate::routes::lookups::{is_valid_area_code, is_valid_state_zip2, is_valid_us_state};
use crate::AppState;

/// COACTVWC `2210-EDIT-ACCOUNT`: must be a non-zero 11-digit numeric account ID.
pub fn parse_acct_id(raw: &str) -> ApiResult<i64> {
    let s = raw.trim();
    if s.len() != 11 || !s.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Account Filter must  be a non-zero 11 digit number",
            Some("ACCTSID"),
        ));
    }
    let id: i64 = s.parse().unwrap_or(0);
    if id <= 0 {
        return Err(ApiError::bad_request(
            "Account Filter must  be a non-zero 11 digit number",
            Some("ACCTSID"),
        ));
    }
    Ok(id)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountViewResponse {
    pub account: Account,
    pub customer: Customer,
    pub cards: Vec<Card>,
}

/// `GET /api/accounts/{acctId}` — replicates COACTVWC `9000-READ-ACCT`.
pub async fn get_account(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(acct_id_raw): Path<String>,
) -> ApiResult<Json<AccountViewResponse>> {
    let acct_id = parse_acct_id(&acct_id_raw)?;

    let xref = state
        .db
        .card_xref()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find this account in account card xref file",
                Some("ACCTSID"),
            )
        })?;

    let account = state
        .db
        .accounts()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find this account in account master file",
                Some("ACCTSID"),
            )
        })?;

    let customer = state
        .db
        .customers()
        .find_one(doc! { "custId": xref.cust_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find associated customer in master file",
                Some("ACCTSID"),
            )
        })?;

    let cards: Vec<Card> = state
        .db
        .cards()
        .find(doc! { "acctId": acct_id })
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;

    Ok(Json(AccountViewResponse {
        account,
        customer,
        cards,
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountRequest {
    pub account: Account,
    pub customer: Customer,
    /// The records as originally read by the client, required for optimistic
    /// concurrency detection (COACTUPC `9600-WRITE-PROCESSING`).
    #[serde(default)]
    pub original_account: Option<Account>,
    #[serde(default)]
    pub original_customer: Option<Customer>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountResponse {
    pub account: Account,
    pub customer: Customer,
    pub message: &'static str,
}

/// `PUT /api/accounts/{acctId}` — replicates COACTUPC `1200-EDIT-MAP-INPUTS` & `9600-WRITE-PROCESSING`.
pub async fn update_account(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(acct_id_raw): Path<String>,
    Json(mut req): Json<UpdateAccountRequest>,
) -> ApiResult<Json<UpdateAccountResponse>> {
    let acct_id = parse_acct_id(&acct_id_raw)?;

    let xref = state
        .db
        .card_xref()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find this account in account card xref file",
                Some("ACCTSID"),
            )
        })?;

    let existing_account = state
        .db
        .accounts()
        .find_one(doc! { "acctId": acct_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find this account in account master file",
                Some("ACCTSID"),
            )
        })?;

    let existing_customer = state
        .db
        .customers()
        .find_one(doc! { "custId": xref.cust_id })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find associated customer in master file",
                Some("ACCTSID"),
            )
        })?;

    // COACTUPC 9600-WRITE-PROCESSING: compare with the records as originally read.
    let (Some(orig_account), Some(orig_customer)) =
        (req.original_account.take(), req.original_customer.take())
    else {
        return Err(ApiError::bad_request(
            "originalAccount and originalCustomer (the records as read) are required",
            None,
        ));
    };
    if orig_account != existing_account || orig_customer != existing_customer {
        return Err(ApiError::conflict(
            "Record changed by some one else. Please review",
            None,
        ));
    }

    if req.account.acct_id != acct_id {
        return Err(ApiError::bad_request(
            "Account Filter must  be a non-zero 11 digit number",
            Some("ACCTSID"),
        ));
    }
    if req.customer.cust_id != existing_customer.cust_id {
        return Err(ApiError::bad_request(
            "Customer ID cannot be modified",
            Some("ACCTSID"),
        ));
    }

    // Normalize Y/N flags to uppercase (COACTUPC 1205-COMPARE-OLD-NEW).
    req.account.active_status = req.account.active_status.trim().to_uppercase();
    req.customer.pri_card_holder_ind = req.customer.pri_card_holder_ind.trim().to_uppercase();
    req.customer.addr_state_cd = req.customer.addr_state_cd.trim().to_uppercase();
    req.customer.addr_country_cd = req.customer.addr_country_cd.trim().to_uppercase();
    // NUMVAL-C into PIC S9(10)V99 drops digits past the cents.
    for m in [
        &mut req.account.curr_bal,
        &mut req.account.credit_limit,
        &mut req.account.cash_credit_limit,
        &mut req.account.curr_cyc_credit,
        &mut req.account.curr_cyc_debit,
    ] {
        *m = m.truncated();
    }

    // COACTUPC 1205-COMPARE-OLD-NEW: reject if nothing changed.
    if req.account == existing_account && req.customer == existing_customer {
        return Err(ApiError::bad_request(
            "No change detected with respect to values fetched.",
            None,
        ));
    }

    // COACTUPC 1200-EDIT-MAP-INPUTS validations.
    validate_account_and_customer(&req.account, &req.customer, &existing_customer)?;

    // Both REWRITEs in one transaction (CICS SYNCPOINT), each only if unchanged since read.
    let mut session = state.db.client.start_session().await?;
    session.start_transaction().await?;
    let acct_res = state
        .db
        .accounts()
        .replace_one(record_filter(&orig_account)?, &req.account)
        .session(&mut session)
        .await?;
    let cust_res = state
        .db
        .customers()
        .replace_one(record_filter(&orig_customer)?, &req.customer)
        .session(&mut session)
        .await?;
    if acct_res.matched_count == 0 || cust_res.matched_count == 0 {
        session.abort_transaction().await?;
        return Err(ApiError::conflict(
            "Record changed by some one else. Please review",
            None,
        ));
    }
    session.commit_transaction().await?;

    Ok(Json(UpdateAccountResponse {
        account: req.account,
        customer: req.customer,
        message: "Changes committed to database",
    }))
}

fn validate_account_and_customer(
    acct: &Account,
    cust: &Customer,
    existing_cust: &Customer,
) -> ApiResult<()> {
    // 1. Account Status (1220-EDIT-YESNO)
    edit_yesno("Account Status", &acct.active_status, "ACSTTUS")?;

    // 2. Open Date (EDIT-DATE-CCYYMMDD)
    edit_iso_date("Open Date", &acct.open_date, "OPNYEAR")?;

    // 3. Expiry Date (EDIT-DATE-CCYYMMDD)
    edit_iso_date("Expiry Date", &acct.expiration_date, "EXPYEAR")?;

    // 4. Reissue Date (EDIT-DATE-CCYYMMDD)
    edit_iso_date("Reissue Date", &acct.reissue_date, "RISYEAR")?;

    // 5. SSN (1265-EDIT-US-SSN) — validate whenever SSN changed from stored seed record
    if cust.ssn != existing_cust.ssn {
        edit_us_ssn(cust.ssn)?;
    }

    // 6. Date of Birth (EDIT-DATE-CCYYMMDD + EDIT-DATE-OF-BIRTH)
    let dob = edit_iso_date("Date of Birth", &cust.dob, "DOBYEAR")?;
    let today = now().date();
    if dob >= today {
        return Err(ApiError::bad_request(
            "Date of Birth:cannot be in the future",
            Some("DOBYEAR"),
        ));
    }

    // 7. FICO Score (1275-EDIT-FICO-SCORE: 300..=850) — validate whenever changed
    if cust.fico_credit_score != existing_cust.fico_credit_score
        && !(300..=850).contains(&cust.fico_credit_score)
    {
        return Err(ApiError::bad_request(
            "FICO Score: should be between 300 and 850",
            Some("ACSTFCO"),
        ));
    }

    // 8. Names (1225-EDIT-ALPHA-REQD / 1235-EDIT-ALPHA-OPT)
    edit_alpha_reqd("First Name", &cust.first_name, "ACSFNAM")?;
    edit_alpha_opt("Middle Name", &cust.middle_name, "ACSMNAM")?;
    edit_alpha_reqd("Last Name", &cust.last_name, "ACSLNAM")?;

    // 9. Address Line 1 (1215-EDIT-MANDATORY)
    if cust.addr_line_1.trim().is_empty() {
        return Err(ApiError::bad_request(
            "Address Line 1 must be supplied.",
            Some("ACSADL1"),
        ));
    }

    // 10. State (1225-EDIT-ALPHA-REQD + 1270-EDIT-US-STATE-CD)
    edit_alpha_reqd("State", &cust.addr_state_cd, "ACSSTTE")?;
    if !is_valid_us_state(&cust.addr_state_cd) {
        return Err(ApiError::bad_request(
            "State: is not a valid state code",
            Some("ACSSTTE"),
        ));
    }

    // 11. Zip (1245-EDIT-NUM-REQD on first 5 chars) — validate whenever zip or state changed
    let zip_changed = cust.addr_zip != existing_cust.addr_zip;
    let state_changed = cust.addr_state_cd != existing_cust.addr_state_cd;
    if zip_changed || state_changed {
        let zip5: String = cust.addr_zip.trim().chars().take(5).collect();
        edit_num_reqd("Zip", &zip5, 5, "ACSZIPC")?;
        // 1280-EDIT-US-STATE-ZIP-CD
        if !is_valid_state_zip2(&cust.addr_state_cd, &zip5) {
            return Err(ApiError::bad_request(
                "Invalid zip code for state",
                Some("ACSZIPC"),
            ));
        }
    }

    // 12. City (addr_line_3, 1225-EDIT-ALPHA-REQD)
    edit_alpha_reqd("City", &cust.addr_line_3, "ACSCITY")?;

    // 13. Country (1225-EDIT-ALPHA-REQD)
    edit_alpha_reqd("Country", &cust.addr_country_cd, "ACSCTRY")?;

    // 14. Phone Numbers (1260-EDIT-US-PHONE-NUM) — validate whenever changed
    if cust.phone_num_1 != existing_cust.phone_num_1 {
        edit_us_phone(
            "Phone Number 1",
            &cust.phone_num_1,
            "ACSPH1A",
            "ACSPH1B",
            "ACSPH1C",
        )?;
    }
    if cust.phone_num_2 != existing_cust.phone_num_2 {
        edit_us_phone(
            "Phone Number 2",
            &cust.phone_num_2,
            "ACSPH2A",
            "ACSPH2B",
            "ACSPH2C",
        )?;
    }

    // 15. EFT Account ID (1245-EDIT-NUM-REQD, 10 digits)
    edit_num_reqd("EFT Account Id", cust.eft_account_id.trim(), 10, "ACSEFTC")?;

    // 16. Primary Card Holder (1220-EDIT-YESNO)
    edit_yesno("Primary Card Holder", &cust.pri_card_holder_ind, "ACSPFLG")?;

    Ok(())
}

fn edit_yesno(label: &str, val: &str, field: &str) -> ApiResult<()> {
    let v = val.trim();
    if v.is_empty() {
        return Err(ApiError::bad_request(
            format!("{label} must be supplied."),
            Some(field),
        ));
    }
    if v != "Y" && v != "N" {
        return Err(ApiError::bad_request(
            format!("{label} must be Y or N."),
            Some(field),
        ));
    }
    Ok(())
}

fn edit_iso_date(label: &str, val: &str, field: &str) -> ApiResult<chrono::NaiveDate> {
    let s = val.trim();
    if s.is_empty() {
        return Err(ApiError::bad_request(
            format!("{label} must be supplied."),
            Some(field),
        ));
    }
    let parts: Vec<&str> = s.split('-').collect();
    if parts.len() != 3 {
        return Err(ApiError::bad_request(
            format!("{label} : Not a valid date."),
            Some(field),
        ));
    }
    validate_ymd(label, parts[0], parts[1], parts[2])
        .map_err(|msg| ApiError::bad_request(msg, Some(field)))
}

fn edit_alpha_reqd(label: &str, val: &str, field: &str) -> ApiResult<()> {
    let s = val.trim();
    if s.is_empty() {
        return Err(ApiError::bad_request(
            format!("{label} must be supplied."),
            Some(field),
        ));
    }
    if !s.chars().all(|c| c.is_ascii_alphabetic() || c == ' ') {
        return Err(ApiError::bad_request(
            format!("{label} can have alphabets only."),
            Some(field),
        ));
    }
    Ok(())
}

fn edit_alpha_opt(label: &str, val: &str, field: &str) -> ApiResult<()> {
    let s = val.trim();
    if s.is_empty() {
        return Ok(());
    }
    if !s.chars().all(|c| c.is_ascii_alphabetic() || c == ' ') {
        return Err(ApiError::bad_request(
            format!("{label} can have alphabets only."),
            Some(field),
        ));
    }
    Ok(())
}

fn edit_num_reqd(label: &str, val: &str, expected_len: usize, field: &str) -> ApiResult<()> {
    if val.is_empty() {
        return Err(ApiError::bad_request(
            format!("{label} must be supplied."),
            Some(field),
        ));
    }
    if val.len() != expected_len || !val.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            format!("{label} must be all numeric."),
            Some(field),
        ));
    }
    if val.chars().all(|c| c == '0') {
        return Err(ApiError::bad_request(
            format!("{label} must not be zero."),
            Some(field),
        ));
    }
    Ok(())
}

fn edit_us_ssn(ssn: i64) -> ApiResult<()> {
    if !(0..=999_999_999).contains(&ssn) {
        return Err(ApiError::bad_request(
            "SSN: First 3 chars must be all numeric.",
            Some("ACTSSN1"),
        ));
    }
    let formatted = format!("{ssn:09}");
    let p1 = &formatted[0..3];
    let p2 = &formatted[3..5];
    let p3 = &formatted[5..9];

    let p1_num: u32 = p1.parse().unwrap_or(0);
    if p1_num == 0 || p1_num == 666 || (900..=999).contains(&p1_num) {
        return Err(ApiError::bad_request(
            "SSN: First 3 chars: should not be 000, 666, or between 900 and 999",
            Some("ACTSSN1"),
        ));
    }
    edit_num_reqd("SSN 4th & 5th chars", p2, 2, "ACTSSN2")?;
    edit_num_reqd("SSN Last 4 chars", p3, 4, "ACTSSN3")?;
    Ok(())
}

fn edit_us_phone(
    label: &str,
    raw: &str,
    field_a: &str,
    field_b: &str,
    field_c: &str,
) -> ApiResult<()> {
    let s = raw.trim();
    if s.is_empty() {
        return Ok(());
    }
    // Expected format: (999)999-9999
    let bytes = s.as_bytes();
    if bytes.len() != 13 || bytes[0] != b'(' || bytes[4] != b')' || bytes[8] != b'-' {
        return Err(ApiError::bad_request(
            format!("{label}: Area code must be A 3 digit number."),
            Some(field_a),
        ));
    }
    let area = &s[1..4];
    let prefix = &s[5..8];
    let line = &s[9..13];

    if !area.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            format!("{label}: Area code must be A 3 digit number."),
            Some(field_a),
        ));
    }
    if area == "000" {
        return Err(ApiError::bad_request(
            format!("{label}: Area code cannot be zero"),
            Some(field_a),
        ));
    }
    if !is_valid_area_code(area) {
        return Err(ApiError::bad_request(
            format!("{label}: Not valid North America general purpose area code"),
            Some(field_a),
        ));
    }

    if !prefix.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            format!("{label}: Prefix code must be A 3 digit number."),
            Some(field_b),
        ));
    }
    if prefix == "000" {
        return Err(ApiError::bad_request(
            format!("{label}: Prefix code cannot be zero"),
            Some(field_b),
        ));
    }

    if !line.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            format!("{label}: Line number code must be A 4 digit number."),
            Some(field_c),
        ));
    }
    if line == "0000" {
        return Err(ApiError::bad_request(
            format!("{label}: Line number code cannot be zero"),
            Some(field_c),
        ));
    }

    Ok(())
}
