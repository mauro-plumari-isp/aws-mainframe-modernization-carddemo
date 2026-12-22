//! Credit card list, view, and update endpoints replicating COCRDLIC, COCRDSLC, and COCRDUPC.

use axum::extract::{Path, Query, State};
use axum::Json;
use carddemo_core::models::Card;
use chrono::NaiveDate;
use futures::TryStreamExt;
use mongodb::bson::doc;
use serde::{Deserialize, Deserializer, Serialize};

use crate::auth::AuthUser;
use crate::error::{record_filter, ApiError, ApiResult};
use crate::pagination::{PageParams, PageResponse};
use crate::AppState;

const CARDS_DEFAULT_PAGE_SIZE: usize = 7;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardListQuery {
    pub acct_id: Option<String>,
    pub card_num: Option<String>,
    #[serde(flatten)]
    pub page: PageParams,
}

/// `GET /api/cards` — replicates COCRDLIC (7 rows per page, optional acctId/cardNum filters).
pub async fn list_cards(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Query(q): Query<CardListQuery>,
) -> ApiResult<Json<PageResponse<Card>>> {
    let mut filter = doc! {};

    // COCRDLIC 2210-EDIT-ACCOUNT
    if let Some(ref raw_acct) = q.acct_id {
        let s = raw_acct.trim();
        if !s.is_empty() && !s.chars().all(|c| c == '0') {
            if s.len() != 11 || !s.chars().all(|c| c.is_ascii_digit()) {
                return Err(ApiError::bad_request(
                    "ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER",
                    Some("ACCTSID"),
                ));
            }
            let acct_id: i64 = s.parse().unwrap_or(0);
            filter.insert("acctId", acct_id);
        }
    }

    // COCRDLIC 2220-EDIT-CARD
    if let Some(ref raw_card) = q.card_num {
        let s = raw_card.trim();
        if !s.is_empty() && !s.chars().all(|c| c == '0') {
            if s.len() != 16 || !s.chars().all(|c| c.is_ascii_digit()) {
                return Err(ApiError::bad_request(
                    "CARD ID FILTER,IF SUPPLIED MUST BE A 16 DIGIT NUMBER",
                    Some("CARDSID"),
                ));
            }
            filter.insert("cardNum", s);
        }
    }

    let (page, page_size, skip) = q.page.resolve(CARDS_DEFAULT_PAGE_SIZE);
    let items: Vec<Card> = state
        .db
        .cards()
        .find(filter)
        .sort(doc! { "cardNum": 1 })
        .skip(skip)
        .limit((page_size + 1) as i64)
        .await?
        .try_collect()
        .await?;

    Ok(Json(PageResponse::from_fetched(items, page, page_size)))
}

fn validate_card_num(raw: &str) -> ApiResult<String> {
    let s = raw.trim();
    if s.is_empty() || s.chars().all(|c| c == '0') {
        return Err(ApiError::bad_request(
            "Card number not provided",
            Some("CARDSID"),
        ));
    }
    if s.len() != 16 || !s.chars().all(|c| c.is_ascii_digit()) {
        return Err(ApiError::bad_request(
            "Card number if supplied must be a 16 digit number",
            Some("CARDSID"),
        ));
    }
    Ok(s.to_string())
}

/// `GET /api/cards/{cardNum}` — replicates COCRDSLC.
pub async fn get_card(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(card_num_raw): Path<String>,
) -> ApiResult<Json<Card>> {
    let card_num = validate_card_num(&card_num_raw)?;
    let card = state
        .db
        .cards()
        .find_one(doc! { "cardNum": &card_num })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find cards for this search condition",
                Some("CARDSID"),
            )
        })?;
    Ok(Json(card))
}

fn deserialize_opt_acct_id<'de, D>(deserializer: D) -> Result<Option<i64>, D::Error>
where
    D: Deserializer<'de>,
{
    let val: Option<serde_json::Value> = Option::deserialize(deserializer)?;
    match val {
        None | Some(serde_json::Value::Null) => Ok(None),
        Some(serde_json::Value::Number(n)) => n
            .as_i64()
            .map(Some)
            .ok_or_else(|| serde::de::Error::custom("invalid acctId")),
        Some(serde_json::Value::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                Ok(None)
            } else {
                trimmed
                    .parse::<i64>()
                    .map(Some)
                    .map_err(serde::de::Error::custom)
            }
        }
        _ => Err(serde::de::Error::custom(
            "expected integer or string acctId",
        )),
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCardRequest {
    #[serde(default, deserialize_with = "deserialize_opt_acct_id")]
    pub acct_id: Option<i64>,
    #[serde(default)]
    pub embossed_name: String,
    #[serde(default)]
    pub active_status: String,
    #[serde(default)]
    pub expiration_date: String,
    /// The card as originally read, required for optimistic concurrency.
    #[serde(default)]
    pub original_card: Option<Card>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCardResponse {
    pub card: Card,
    pub message: &'static str,
}

/// `PUT /api/cards/{cardNum}` — replicates COCRDUPC `1200-EDIT-MAP-INPUTS` & `9200-WRITE-PROCESSING`.
pub async fn update_card(
    State(state): State<AppState>,
    AuthUser(_): AuthUser,
    Path(card_num_raw): Path<String>,
    Json(req): Json<UpdateCardRequest>,
) -> ApiResult<Json<UpdateCardResponse>> {
    let card_num = validate_card_num(&card_num_raw)?;

    let existing = state
        .db
        .cards()
        .find_one(doc! { "cardNum": &card_num })
        .await?
        .ok_or_else(|| {
            ApiError::not_found(
                "Did not find cards for this search condition",
                Some("CARDSID"),
            )
        })?;

    if let Some(acct_id) = req.acct_id {
        if acct_id <= 0 {
            return Err(ApiError::bad_request(
                "Account number must be a non zero 11 digit number",
                Some("ACCTSID"),
            ));
        }
        if acct_id != existing.acct_id {
            return Err(ApiError::not_found(
                "Did not find cards for this search condition",
                Some("ACCTSID"),
            ));
        }
    }

    let Some(orig) = req.original_card.as_ref() else {
        return Err(ApiError::bad_request(
            "originalCard (the record as read) is required",
            None,
        ));
    };
    if orig != &existing {
        return Err(ApiError::conflict(
            "Record changed by some one else. Please review",
            None,
        ));
    }

    // COCRDUPC 1230-EDIT-NAME
    let name = req.embossed_name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::bad_request(
            "Card name not provided",
            Some("CRDNAME"),
        ));
    }
    if !name.chars().all(|c| c.is_ascii_alphabetic() || c == ' ') {
        return Err(ApiError::bad_request(
            "Card name can only contain alphabets and spaces",
            Some("CRDNAME"),
        ));
    }

    // COCRDUPC 1240-EDIT-CARDSTATUS
    let status = req.active_status.trim().to_uppercase();
    if status != "Y" && status != "N" {
        return Err(ApiError::bad_request(
            "Card Active Status must be Y or N",
            Some("CRDSTCD"),
        ));
    }

    // COCRDUPC 1250-EDIT-EXPIRY-MON & 1260-EDIT-EXPIRY-YEAR
    let exp_date = validate_card_expiry(&req.expiration_date)?;

    let updated = Card {
        card_num: existing.card_num.clone(),
        acct_id: existing.acct_id,
        cvv_cd: existing.cvv_cd,
        embossed_name: name,
        expiration_date: exp_date,
        active_status: status,
    };

    if updated == existing {
        return Err(ApiError::bad_request(
            "No change detected with respect to values fetched.",
            None,
        ));
    }

    let res = state
        .db
        .cards()
        .replace_one(record_filter(orig)?, &updated)
        .await?;
    if res.matched_count == 0 {
        return Err(ApiError::conflict(
            "Record changed by some one else. Please review",
            None,
        ));
    }

    Ok(Json(UpdateCardResponse {
        card: updated,
        message: "Changes committed to database",
    }))
}

fn validate_card_expiry(raw: &str) -> ApiResult<String> {
    let s = raw.trim();
    let parts: Vec<&str> = s.split('-').collect();
    if parts.len() != 3 {
        return Err(ApiError::bad_request(
            "Card expiry month must be between 1 and 12",
            Some("EXPMON"),
        ));
    }
    let month: u32 = parts[1].parse().map_err(|_| {
        ApiError::bad_request("Card expiry month must be between 1 and 12", Some("EXPMON"))
    })?;
    if !(1..=12).contains(&month) {
        return Err(ApiError::bad_request(
            "Card expiry month must be between 1 and 12",
            Some("EXPMON"),
        ));
    }
    let year: i32 = parts[0]
        .parse()
        .map_err(|_| ApiError::bad_request("Invalid card expiry year", Some("EXPYEAR")))?;
    if !(1950..=2099).contains(&year) {
        return Err(ApiError::bad_request(
            "Invalid card expiry year",
            Some("EXPYEAR"),
        ));
    }
    let day: u32 = parts[2]
        .parse()
        .map_err(|_| ApiError::bad_request("Invalid card expiry year", Some("EXPYEAR")))?;
    let date = NaiveDate::from_ymd_opt(year, month, day)
        .ok_or_else(|| ApiError::bad_request("Invalid card expiry year", Some("EXPYEAR")))?;
    Ok(date.format("%Y-%m-%d").to_string())
}
