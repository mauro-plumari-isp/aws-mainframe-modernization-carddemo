//! Parsers for the fixed-width ASCII sample files in `app/data/ASCII`.
//! Each parser follows the copybook field order and widths exactly.

use anyhow::{bail, Context, Result};
use carddemo_core::fixed::FixedReader;
use carddemo_core::models::*;
use carddemo_core::zoned::{parse_signed, parse_unsigned};
use carddemo_core::Money;

fn money(r: &mut FixedReader, len: usize) -> Result<Money> {
    let raw = r.raw(len);
    Ok(Money(
        parse_signed(raw, 2).with_context(|| format!("amount field {raw:?}"))?,
    ))
}

fn num(r: &mut FixedReader, len: usize) -> Result<i64> {
    let raw = r.raw(len);
    parse_unsigned(raw).with_context(|| format!("numeric field {raw:?}"))
}

/// Strips line terminators (some files have CRLF) without touching
/// meaningful trailing spaces inside the record.
pub fn records(content: &str) -> impl Iterator<Item = &str> {
    content
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .filter(|l| !l.trim().is_empty())
}

/// acctdata.txt — CVACT01Y (300 bytes)
/// Rejects records shorter than the copybook fields read from them
/// (a truncated row would otherwise yield empty trailing fields).
fn ensure_complete(r: &FixedReader, line: &str) -> Result<()> {
    if line.len() < r.position() {
        bail!(
            "record too short: {} bytes, layout needs {}",
            line.len(),
            r.position()
        );
    }
    Ok(())
}

pub fn parse_account(line: &str) -> Result<Account> {
    let mut r = FixedReader::new(line);
    let rec = Account {
        acct_id: num(&mut r, 11)?,
        active_status: r.text(1),
        curr_bal: money(&mut r, 12)?,
        credit_limit: money(&mut r, 12)?,
        cash_credit_limit: money(&mut r, 12)?,
        open_date: r.text(10),
        expiration_date: r.text(10),
        reissue_date: r.text(10),
        curr_cyc_credit: money(&mut r, 12)?,
        curr_cyc_debit: money(&mut r, 12)?,
        addr_zip: r.text(10),
        group_id: r.text(10),
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// carddata.txt — CVACT02Y (150 bytes)
pub fn parse_card(line: &str) -> Result<Card> {
    let mut r = FixedReader::new(line);
    let rec = Card {
        card_num: r.text(16),
        acct_id: num(&mut r, 11)?,
        cvv_cd: num(&mut r, 3)? as i32,
        embossed_name: r.text(50),
        expiration_date: r.text(10),
        active_status: r.text(1),
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// cardxref.txt — CVACT03Y (50 bytes)
pub fn parse_xref(line: &str) -> Result<CardXref> {
    let mut r = FixedReader::new(line);
    let rec = CardXref {
        card_num: r.text(16),
        cust_id: num(&mut r, 9)?,
        acct_id: num(&mut r, 11)?,
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// custdata.txt — CVCUS01Y (500 bytes)
pub fn parse_customer(line: &str) -> Result<Customer> {
    let mut r = FixedReader::new(line);
    let rec = Customer {
        cust_id: num(&mut r, 9)?,
        first_name: r.text(25),
        middle_name: r.text(25),
        last_name: r.text(25),
        addr_line_1: r.text(50),
        addr_line_2: r.text(50),
        addr_line_3: r.text(50),
        addr_state_cd: r.text(2),
        addr_country_cd: r.text(3),
        addr_zip: r.text(10),
        phone_num_1: r.text(15),
        phone_num_2: r.text(15),
        ssn: num(&mut r, 9)?,
        govt_issued_id: r.text(20),
        dob: r.text(10),
        eft_account_id: r.text(10),
        pri_card_holder_ind: r.text(1),
        fico_credit_score: num(&mut r, 3)? as i32,
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// dailytran.txt — CVTRA06Y (350 bytes); same layout as CVTRA05Y.
pub fn parse_transaction(line: &str) -> Result<Transaction> {
    let mut r = FixedReader::new(line);
    let rec = Transaction {
        tran_id: r.text(16),
        type_cd: r.text(2),
        cat_cd: num(&mut r, 4)? as i32,
        source: r.text(10),
        desc: r.text(100),
        amt: money(&mut r, 11)?,
        merchant_id: num(&mut r, 9)?,
        merchant_name: r.text(50),
        merchant_city: r.text(50),
        merchant_zip: r.text(10),
        card_num: r.text(16),
        orig_ts: r.text(26),
        proc_ts: r.text(26),
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// discgrp.txt — CVTRA02Y (50 bytes)
pub fn parse_disclosure_group(line: &str) -> Result<DisclosureGroup> {
    let mut r = FixedReader::new(line);
    let rec = DisclosureGroup {
        acct_group_id: r.text(10),
        tran_type_cd: r.text(2),
        tran_cat_cd: num(&mut r, 4)? as i32,
        int_rate: money(&mut r, 6)?,
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// tcatbal.txt — CVTRA01Y (50 bytes)
pub fn parse_tran_cat_balance(line: &str) -> Result<TranCatBalance> {
    let mut r = FixedReader::new(line);
    let rec = TranCatBalance {
        acct_id: num(&mut r, 11)?,
        type_cd: r.text(2),
        cat_cd: num(&mut r, 4)? as i32,
        balance: money(&mut r, 11)?,
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// trantype.txt — CVTRA03Y (60 bytes)
pub fn parse_transaction_type(line: &str) -> Result<TransactionType> {
    let mut r = FixedReader::new(line);
    let rec = TransactionType {
        type_cd: r.text(2),
        description: r.text(50),
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// trancatg.txt — CVTRA04Y (60 bytes)
pub fn parse_transaction_category(line: &str) -> Result<TransactionCategory> {
    let mut r = FixedReader::new(line);
    let rec = TransactionCategory {
        type_cd: r.text(2),
        cat_cd: num(&mut r, 4)? as i32,
        description: r.text(50),
    };
    ensure_complete(&r, line)?;
    Ok(rec)
}

/// A USRSEC record before password hashing — CSUSR01Y (80 bytes).
pub struct RawUser {
    pub user_id: String,
    pub first_name: String,
    pub last_name: String,
    pub password: String,
    pub user_type: String,
}

pub fn parse_user(line: &str) -> Result<RawUser> {
    let mut r = FixedReader::new(line);
    let u = RawUser {
        user_id: r.text(8),
        first_name: r.text(20),
        last_name: r.text(20),
        password: r.text(8),
        user_type: r.text(1),
    };
    if u.user_id.is_empty() {
        bail!("empty user id in {line:?}");
    }
    Ok(u)
}

/// Extracts the in-stream `SYSUT1 DD *` data of DUSRSECJ.jcl, which is
/// the only ASCII source of the USRSEC dataset.
pub fn users_from_jcl(jcl: &str) -> Result<Vec<RawUser>> {
    let mut out = Vec::new();
    let mut inside = false;
    for line in records(jcl) {
        if line.starts_with("//SYSUT1") && line.contains("DD *") {
            inside = true;
            continue;
        }
        if inside {
            if line.starts_with("/*") || line.starts_with("//") {
                break;
            }
            out.push(parse_user(line)?);
        }
    }
    if out.is_empty() {
        bail!("no SYSUT1 in-stream user records found");
    }
    Ok(out)
}

pub fn parse_all<T>(content: &str, f: fn(&str) -> Result<T>) -> Result<Vec<T>> {
    records(content)
        .enumerate()
        .map(|(i, l)| f(l).with_context(|| format!("record {}", i + 1)))
        .collect()
}
