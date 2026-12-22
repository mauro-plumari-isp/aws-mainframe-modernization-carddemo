//! Multi-record branch export (`CBEXPORT`) and import (`CBIMPORT`) using `CVEXPORT.cpy` (500-byte binary records).

use anyhow::{bail, Context, Result};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use carddemo_core::{
    db::Db,
    models::{Account, BatchJob, Card, CardXref, Customer, JobArtifact, Transaction},
    money::Money,
    zoned::{format_signed, parse_signed},
};
use chrono::Utc;
use futures::TryStreamExt;
use mongodb::{bson::doc, options::ReplaceOptions};
use rust_decimal::Decimal;
use serde_json::Value;
use std::fmt::Write;
use std::fs;

use crate::{
    format::{
        decode_comp3, decode_comp3_money, encode_comp3, encode_comp3_money, format_account_record,
        format_card_record, format_customer_record, format_transaction_record, format_xref_record,
        pad_right,
    },
    jobs::JobOutcome,
};

pub const CVEXPORT_RECORD_LEN: usize = 500;
const HEADER_LEN: usize = 40;

fn put_ascii(buf: &mut [u8], offset: usize, len: usize, s: &str) {
    let padded = pad_right(s, len);
    buf[offset..offset + len].copy_from_slice(&padded.as_bytes()[..len]);
}

fn get_ascii(buf: &[u8], offset: usize, len: usize) -> String {
    String::from_utf8_lossy(&buf[offset..offset + len])
        .trim_end()
        .to_string()
}

fn put_zoned_int(buf: &mut [u8], offset: usize, len: usize, val: u64) {
    let s = format!("{val:0width$}", width = len);
    let bytes = s.as_bytes();
    let start = bytes.len().saturating_sub(len);
    buf[offset..offset + len].copy_from_slice(&bytes[start..]);
}

fn get_zoned_i64(buf: &[u8], offset: usize, len: usize) -> Result<i64> {
    let s = String::from_utf8_lossy(&buf[offset..offset + len]);
    s.trim()
        .parse::<i64>()
        .with_context(|| format!("invalid numeric field '{s}' at offset {offset}"))
}

fn write_header(buf: &mut [u8], rec_type: u8, ts: &str, seq: u32, branch: &str, region: &str) {
    buf[0] = rec_type;
    put_ascii(buf, 1, 26, ts);
    buf[27..31].copy_from_slice(&seq.to_be_bytes());
    put_ascii(buf, 31, 4, branch);
    put_ascii(buf, 35, 5, region);
}

/// Encode a `Customer` into a 500-byte `CVEXPORT` `'C'` record.
pub fn encode_customer_export(c: &Customer, ts: &str, seq: u32) -> [u8; CVEXPORT_RECORD_LEN] {
    let mut rec = [b' '; CVEXPORT_RECORD_LEN];
    write_header(&mut rec, b'C', ts, seq, "0001", "NORTH");
    let p = &mut rec[HEADER_LEN..];
    p[0..4].copy_from_slice(&(c.cust_id as u32).to_be_bytes());
    put_ascii(p, 4, 25, &c.first_name);
    put_ascii(p, 29, 25, &c.middle_name);
    put_ascii(p, 54, 25, &c.last_name);
    put_ascii(p, 79, 50, &c.addr_line_1);
    put_ascii(p, 129, 50, &c.addr_line_2);
    put_ascii(p, 179, 50, &c.addr_line_3);
    put_ascii(p, 229, 2, &c.addr_state_cd);
    put_ascii(p, 231, 3, &c.addr_country_cd);
    put_ascii(p, 234, 10, &c.addr_zip);
    put_ascii(p, 244, 15, &c.phone_num_1);
    put_ascii(p, 259, 15, &c.phone_num_2);
    put_zoned_int(p, 274, 9, c.ssn as u64);
    put_ascii(p, 283, 20, &c.govt_issued_id);
    put_ascii(p, 303, 10, &c.dob);
    put_ascii(p, 313, 10, &c.eft_account_id);
    put_ascii(p, 323, 1, &c.pri_card_holder_ind);
    p[324..326].copy_from_slice(&encode_comp3(i128::from(c.fico_credit_score), 2, true));
    rec
}

/// Decode a 500-byte `CVEXPORT` `'C'` record into a `Customer`.
pub fn decode_customer_export(rec: &[u8]) -> Result<Customer> {
    let p = &rec[HEADER_LEN..];
    let cust_id = i64::from(u32::from_be_bytes(p[0..4].try_into()?));
    let fico = decode_comp3(&p[324..326])? as i32;
    Ok(Customer {
        cust_id,
        first_name: get_ascii(p, 4, 25),
        middle_name: get_ascii(p, 29, 25),
        last_name: get_ascii(p, 54, 25),
        addr_line_1: get_ascii(p, 79, 50),
        addr_line_2: get_ascii(p, 129, 50),
        addr_line_3: get_ascii(p, 179, 50),
        addr_state_cd: get_ascii(p, 229, 2),
        addr_country_cd: get_ascii(p, 231, 3),
        addr_zip: get_ascii(p, 234, 10),
        phone_num_1: get_ascii(p, 244, 15),
        phone_num_2: get_ascii(p, 259, 15),
        ssn: get_zoned_i64(p, 274, 9)?,
        govt_issued_id: get_ascii(p, 283, 20),
        dob: get_ascii(p, 303, 10),
        eft_account_id: get_ascii(p, 313, 10),
        pri_card_holder_ind: get_ascii(p, 323, 1),
        fico_credit_score: fico,
    })
}

/// Encode an `Account` into a 500-byte `CVEXPORT` `'A'` record.
pub fn encode_account_export(a: &Account, ts: &str, seq: u32) -> [u8; CVEXPORT_RECORD_LEN] {
    let mut rec = [b' '; CVEXPORT_RECORD_LEN];
    write_header(&mut rec, b'A', ts, seq, "0001", "NORTH");
    let p = &mut rec[HEADER_LEN..];
    put_zoned_int(p, 0, 11, a.acct_id as u64);
    put_ascii(p, 11, 1, &a.active_status);
    p[12..19].copy_from_slice(&encode_comp3_money(a.curr_bal, 7));
    put_ascii(p, 19, 12, &format_signed(a.credit_limit.0, 10, 2));
    p[31..38].copy_from_slice(&encode_comp3_money(a.cash_credit_limit, 7));
    put_ascii(p, 38, 10, &a.open_date);
    put_ascii(p, 48, 10, &a.expiration_date);
    put_ascii(p, 58, 10, &a.reissue_date);
    put_ascii(p, 68, 12, &format_signed(a.curr_cyc_credit.0, 10, 2));
    let mut debit_scaled = a.curr_cyc_debit.0;
    debit_scaled.rescale(2);
    let debit_cents = debit_scaled.mantissa() as i64;
    p[80..88].copy_from_slice(&debit_cents.to_be_bytes());
    put_ascii(p, 88, 10, &a.addr_zip);
    put_ascii(p, 98, 10, &a.group_id);
    rec
}

/// Decode a 500-byte `CVEXPORT` `'A'` record into an `Account`.
pub fn decode_account_export(rec: &[u8]) -> Result<Account> {
    let p = &rec[HEADER_LEN..];
    let acct_id = get_zoned_i64(p, 0, 11)?;
    let curr_bal = decode_comp3_money(&p[12..19])?;
    let credit_limit = Money(parse_signed(std::str::from_utf8(&p[19..31])?, 2)?);
    let cash_credit_limit = decode_comp3_money(&p[31..38])?;
    let curr_cyc_credit = Money(parse_signed(std::str::from_utf8(&p[68..80])?, 2)?);
    let debit_cents = i64::from_be_bytes(p[80..88].try_into()?);
    let curr_cyc_debit = Money(Decimal::from_i128_with_scale(i128::from(debit_cents), 2));
    Ok(Account {
        acct_id,
        active_status: get_ascii(p, 11, 1),
        curr_bal,
        credit_limit,
        cash_credit_limit,
        open_date: get_ascii(p, 38, 10),
        expiration_date: get_ascii(p, 48, 10),
        reissue_date: get_ascii(p, 58, 10),
        curr_cyc_credit,
        curr_cyc_debit,
        addr_zip: get_ascii(p, 88, 10),
        group_id: get_ascii(p, 98, 10),
    })
}

/// Encode a `CardXref` into a 500-byte `CVEXPORT` `'X'` record.
pub fn encode_xref_export(x: &CardXref, ts: &str, seq: u32) -> [u8; CVEXPORT_RECORD_LEN] {
    let mut rec = [b' '; CVEXPORT_RECORD_LEN];
    write_header(&mut rec, b'X', ts, seq, "0001", "NORTH");
    let p = &mut rec[HEADER_LEN..];
    put_ascii(p, 0, 16, &x.card_num);
    put_zoned_int(p, 16, 9, x.cust_id as u64);
    p[25..33].copy_from_slice(&x.acct_id.to_be_bytes());
    rec
}

/// Decode a 500-byte `CVEXPORT` `'X'` record into a `CardXref`.
pub fn decode_xref_export(rec: &[u8]) -> Result<CardXref> {
    let p = &rec[HEADER_LEN..];
    Ok(CardXref {
        card_num: get_ascii(p, 0, 16),
        cust_id: get_zoned_i64(p, 16, 9)?,
        acct_id: i64::from_be_bytes(p[25..33].try_into()?),
    })
}

/// Encode a `Transaction` into a 500-byte `CVEXPORT` `'T'` record.
pub fn encode_transaction_export(t: &Transaction, ts: &str, seq: u32) -> [u8; CVEXPORT_RECORD_LEN] {
    let mut rec = [b' '; CVEXPORT_RECORD_LEN];
    write_header(&mut rec, b'T', ts, seq, "0001", "NORTH");
    let p = &mut rec[HEADER_LEN..];
    put_ascii(p, 0, 16, &t.tran_id);
    put_ascii(p, 16, 2, &t.type_cd);
    put_zoned_int(p, 18, 4, t.cat_cd as u64);
    put_ascii(p, 22, 10, &t.source);
    put_ascii(p, 32, 100, &t.desc);
    p[132..138].copy_from_slice(&encode_comp3_money(t.amt, 6));
    p[138..142].copy_from_slice(&(t.merchant_id as u32).to_be_bytes());
    put_ascii(p, 142, 50, &t.merchant_name);
    put_ascii(p, 192, 50, &t.merchant_city);
    put_ascii(p, 242, 10, &t.merchant_zip);
    put_ascii(p, 252, 16, &t.card_num);
    put_ascii(p, 268, 26, &t.orig_ts);
    put_ascii(p, 294, 26, &t.proc_ts);
    rec
}

/// Decode a 500-byte `CVEXPORT` `'T'` record into a `Transaction`.
pub fn decode_transaction_export(rec: &[u8]) -> Result<Transaction> {
    let p = &rec[HEADER_LEN..];
    Ok(Transaction {
        tran_id: get_ascii(p, 0, 16),
        type_cd: get_ascii(p, 16, 2),
        cat_cd: get_zoned_i64(p, 18, 4)? as i32,
        source: get_ascii(p, 22, 10),
        desc: get_ascii(p, 32, 100),
        amt: decode_comp3_money(&p[132..138])?,
        merchant_id: i64::from(u32::from_be_bytes(p[138..142].try_into()?)),
        merchant_name: get_ascii(p, 142, 50),
        merchant_city: get_ascii(p, 192, 50),
        merchant_zip: get_ascii(p, 242, 10),
        card_num: get_ascii(p, 252, 16),
        orig_ts: get_ascii(p, 268, 26),
        proc_ts: get_ascii(p, 294, 26),
    })
}

/// Encode a `Card` into a 500-byte `CVEXPORT` `'D'` record.
pub fn encode_card_export(c: &Card, ts: &str, seq: u32) -> [u8; CVEXPORT_RECORD_LEN] {
    let mut rec = [b' '; CVEXPORT_RECORD_LEN];
    write_header(&mut rec, b'D', ts, seq, "0001", "NORTH");
    let p = &mut rec[HEADER_LEN..];
    put_ascii(p, 0, 16, &c.card_num);
    p[16..24].copy_from_slice(&c.acct_id.to_be_bytes());
    p[24..26].copy_from_slice(&(c.cvv_cd as u16).to_be_bytes());
    put_ascii(p, 26, 50, &c.embossed_name);
    put_ascii(p, 76, 10, &c.expiration_date);
    put_ascii(p, 86, 1, &c.active_status);
    rec
}

/// Decode a 500-byte `CVEXPORT` `'D'` record into a `Card`.
pub fn decode_card_export(rec: &[u8]) -> Result<Card> {
    let p = &rec[HEADER_LEN..];
    Ok(Card {
        card_num: get_ascii(p, 0, 16),
        acct_id: i64::from_be_bytes(p[16..24].try_into()?),
        cvv_cd: i32::from(u16::from_be_bytes(p[24..26].try_into()?)),
        embossed_name: get_ascii(p, 26, 50),
        expiration_date: get_ascii(p, 76, 10),
        active_status: get_ascii(p, 86, 1),
    })
}

/// `CBEXPORT` — Export customers, accounts, card_xref, transactions, and cards into
/// the 500-byte `CVEXPORT.cpy` multi-record binary format.
///
/// Mirrors `app/cbl/CBEXPORT.cbl` (`2000-EXPORT-CUSTOMERS`, `3000-EXPORT-ACCOUNTS`,
/// `4000-EXPORT-XREFS`, `5000-EXPORT-TRANSACTIONS`, `5500-EXPORT-CARDS`).
///
/// Optional params:
/// - `outputPath`: write raw 500-byte binary records to this file path in addition to the `EXPFILE` artifact.
pub async fn run_cbexport(db: &Db, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "CBEXPORT: Starting Customer Data Export")?;
    let ts = Utc::now().format("%Y-%m-%d %H:%M:%S.00").to_string();
    writeln!(log, "CBEXPORT: Export Timestamp: {ts}")?;

    let mut raw: Vec<u8> = Vec::new();
    let mut seq: u32 = 0;

    // 2000-EXPORT-CUSTOMERS
    let customers: Vec<Customer> = db
        .customers()
        .find(doc! {})
        .sort(doc! { "custId": 1 })
        .await?
        .try_collect()
        .await?;
    for c in &customers {
        seq += 1;
        raw.extend_from_slice(&encode_customer_export(c, &ts, seq));
    }

    // 3000-EXPORT-ACCOUNTS
    let accounts: Vec<Account> = db
        .accounts()
        .find(doc! {})
        .sort(doc! { "acctId": 1 })
        .await?
        .try_collect()
        .await?;
    for a in &accounts {
        seq += 1;
        raw.extend_from_slice(&encode_account_export(a, &ts, seq));
    }

    // 4000-EXPORT-XREFS
    let xrefs: Vec<CardXref> = db
        .card_xref()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;
    for x in &xrefs {
        seq += 1;
        raw.extend_from_slice(&encode_xref_export(x, &ts, seq));
    }

    // 5000-EXPORT-TRANSACTIONS
    let txns: Vec<Transaction> = db
        .transactions()
        .find(doc! {})
        .sort(doc! { "tranId": 1 })
        .await?
        .try_collect()
        .await?;
    for t in &txns {
        seq += 1;
        raw.extend_from_slice(&encode_transaction_export(t, &ts, seq));
    }

    // 5500-EXPORT-CARDS
    let cards: Vec<Card> = db
        .cards()
        .find(doc! {})
        .sort(doc! { "cardNum": 1 })
        .await?
        .try_collect()
        .await?;
    for c in &cards {
        seq += 1;
        raw.extend_from_slice(&encode_card_export(c, &ts, seq));
    }

    if let Some(path) = params.get("outputPath").and_then(|v| v.as_str()) {
        let file = batch_file(path)?;
        if fs::symlink_metadata(&file).is_ok_and(|m| !m.is_file()) {
            bail!("CBEXPORT outputPath '{path}' is not a regular file");
        }
        if let Some(dir) = file.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(&file, &raw)
            .with_context(|| format!("failed to write CBEXPORT outputPath '{path}'"))?;
        writeln!(log, "CBEXPORT: Wrote {} bytes to {path}", raw.len())?;
    }

    writeln!(log, "CBEXPORT: Export completed")?;
    writeln!(log, "CBEXPORT: Customers exported: {:09}", customers.len())?;
    writeln!(log, "CBEXPORT: Accounts exported:  {:09}", accounts.len())?;
    writeln!(log, "CBEXPORT: XRefs exported:     {:09}", xrefs.len())?;
    writeln!(log, "CBEXPORT: Transactions exp.:  {:09}", txns.len())?;
    writeln!(log, "CBEXPORT: Cards exported:     {:09}", cards.len())?;
    writeln!(log, "CBEXPORT: Total records:      {:09}", seq)?;

    let artifacts = vec![JobArtifact {
        name: "EXPFILE".to_string(),
        content_type: "application/octet-stream".to_string(),
        content: BASE64.encode(&raw),
    }];

    Ok(JobOutcome::ok(log, artifacts))
}

/// `CBIMPORT` — Import 500-byte `CVEXPORT.cpy` multi-record data from a file path,
/// a previous `CBEXPORT` job artifact (`sourceJobId`), or inline base64 (`content`),
/// splitting by record type (`C`, `A`, `X`, `T`, `D`) and upserting into MongoDB.
///
/// Mirrors `app/cbl/CBIMPORT.cbl` (`2000-PROCESS-EXPORT-FILE`, `2300-PROCESS-CUSTOMER-RECORD`,
/// `2400-PROCESS-ACCOUNT-RECORD`, `2500-PROCESS-XREF-RECORD`, `2600-PROCESS-TRAN-RECORD`,
/// `2650-PROCESS-CARD-RECORD`, `2700-WRITE-ERROR`).
///
/// Params (one of):
/// - `inputPath`: path to a raw 500-byte binary CVEXPORT file on disk
/// - `sourceJobId`: `jobId` of a completed `CBEXPORT` job in `batch_jobs` (reads its `EXPFILE` artifact)
/// - `content`: base64-encoded 500-byte CVEXPORT binary stream
///
/// Optional:
/// - `dryRun`: `true` to validate and produce split artifacts without writing to MongoDB
pub async fn run_cbimport(db: &Db, params: &Value) -> Result<JobOutcome> {
    let mut log = String::new();
    writeln!(log, "CBIMPORT: Starting Customer Data Import")?;

    let raw = load_import_bytes(db, params).await?;
    if !raw.len().is_multiple_of(CVEXPORT_RECORD_LEN) {
        bail!(
            "CBIMPORT input length {} is not a multiple of {CVEXPORT_RECORD_LEN} bytes",
            raw.len()
        );
    }

    let dry_run = params
        .get("dryRun")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let upsert = ReplaceOptions::builder().upsert(true).build();
    let mut cust_out = String::new();
    let mut acct_out = String::new();
    let mut xref_out = String::new();
    let mut trnx_out = String::new();
    let mut card_out = String::new();
    let mut err_out = String::new();

    let (mut c_cnt, mut a_cnt, mut x_cnt, mut t_cnt, mut d_cnt, mut err_cnt) =
        (0usize, 0usize, 0usize, 0usize, 0usize, 0usize);

    for (idx, chunk) in raw.as_chunks::<CVEXPORT_RECORD_LEN>().0.iter().enumerate() {
        let rec_type = chunk[0] as char;
        match rec_type {
            'C' => {
                let c = decode_customer_export(chunk)?;
                writeln!(cust_out, "{}", format_customer_record(&c))?;
                if !dry_run {
                    db.customers()
                        .replace_one(doc! { "custId": c.cust_id }, &c)
                        .with_options(upsert.clone())
                        .await?;
                }
                c_cnt += 1;
            }
            'A' => {
                let a = decode_account_export(chunk)?;
                writeln!(acct_out, "{}", format_account_record(&a))?;
                if !dry_run {
                    db.accounts()
                        .replace_one(doc! { "acctId": a.acct_id }, &a)
                        .with_options(upsert.clone())
                        .await?;
                }
                a_cnt += 1;
            }
            'X' => {
                let x = decode_xref_export(chunk)?;
                writeln!(xref_out, "{}", format_xref_record(&x))?;
                if !dry_run {
                    db.card_xref()
                        .replace_one(doc! { "cardNum": &x.card_num }, &x)
                        .with_options(upsert.clone())
                        .await?;
                }
                x_cnt += 1;
            }
            'T' => {
                let t = decode_transaction_export(chunk)?;
                writeln!(trnx_out, "{}", format_transaction_record(&t))?;
                if !dry_run {
                    db.transactions()
                        .replace_one(doc! { "tranId": &t.tran_id }, &t)
                        .with_options(upsert.clone())
                        .await?;
                }
                t_cnt += 1;
            }
            'D' => {
                let d = decode_card_export(chunk)?;
                writeln!(card_out, "{}", format_card_record(&d))?;
                if !dry_run {
                    db.cards()
                        .replace_one(doc! { "cardNum": &d.card_num }, &d)
                        .with_options(upsert.clone())
                        .await?;
                }
                d_cnt += 1;
            }
            other => {
                err_cnt += 1;
                let msg = format!("UNKNOWN RECORD TYPE '{}' AT RECORD #{:09}", other, idx + 1);
                writeln!(err_out, "{}", pad_right(&msg, 132))?;
            }
        }
    }

    writeln!(log, "CBIMPORT: Import completed")?;
    writeln!(log, "CBIMPORT: Customers imported:    {:09}", c_cnt)?;
    writeln!(log, "CBIMPORT: Accounts imported:     {:09}", a_cnt)?;
    writeln!(log, "CBIMPORT: XRefs imported:        {:09}", x_cnt)?;
    writeln!(log, "CBIMPORT: Transactions imported: {:09}", t_cnt)?;
    writeln!(log, "CBIMPORT: Cards imported:        {:09}", d_cnt)?;
    writeln!(log, "CBIMPORT: Unknown/Error records: {:09}", err_cnt)?;

    let mut artifacts = Vec::new();
    for (name, content) in [
        ("CUSTOUT", cust_out),
        ("ACCTOUT", acct_out),
        ("XREFOUT", xref_out),
        ("TRNXOUT", trnx_out),
        ("CARDOUT", card_out),
        ("ERROUT", err_out),
    ] {
        if !content.is_empty() {
            artifacts.push(JobArtifact {
                name: name.to_string(),
                content_type: "text/plain".to_string(),
                content,
            });
        }
    }

    let rc = if err_cnt > 0 { 4 } else { 0 };
    Ok(JobOutcome::with_rc(rc, log, artifacts))
}

const MAX_IMPORT_BYTES: u64 = 64 * 1024 * 1024;

/// `outputPath` / `inputPath` are relative to `CARDDEMO_BATCH_DIR` (default `batch-files`).
fn batch_file(path: &str) -> Result<std::path::PathBuf> {
    use std::path::{Component, Path};
    let rel = Path::new(path);
    if path.is_empty() || !rel.components().all(|c| matches!(c, Component::Normal(_))) {
        bail!("path '{path}' must be relative to the batch file directory, without '..'");
    }
    let base = std::env::var("CARDDEMO_BATCH_DIR").unwrap_or_else(|_| "batch-files".into());
    Ok(Path::new(&base).join(rel))
}

async fn load_import_bytes(db: &Db, params: &Value) -> Result<Vec<u8>> {
    if let Some(path) = params.get("inputPath").and_then(|v| v.as_str()) {
        let file = batch_file(path)?;
        let meta = fs::symlink_metadata(&file)
            .with_context(|| format!("failed to read CBIMPORT inputPath '{path}'"))?;
        if !meta.is_file() || meta.len() > MAX_IMPORT_BYTES {
            bail!("CBIMPORT inputPath '{path}' must be a regular file of at most {MAX_IMPORT_BYTES} bytes");
        }
        return fs::read(&file)
            .with_context(|| format!("failed to read CBIMPORT inputPath '{path}'"));
    }
    if let Some(job_id) = params.get("sourceJobId").and_then(|v| v.as_str()) {
        let job: BatchJob = db
            .batch_jobs()
            .find_one(doc! { "jobId": job_id })
            .await?
            .with_context(|| format!("sourceJobId '{job_id}' not found in batch_jobs"))?;
        let artifact = job
            .artifacts
            .iter()
            .find(|a| a.name == "EXPFILE")
            .with_context(|| format!("job '{job_id}' has no EXPFILE artifact"))?;
        return BASE64
            .decode(artifact.content.trim())
            .context("invalid base64 in EXPFILE artifact");
    }
    if let Some(b64) = params.get("content").and_then(|v| v.as_str()) {
        return BASE64
            .decode(b64.trim())
            .context("invalid base64 in content param");
    }
    bail!("CBIMPORT requires one of params: inputPath, sourceJobId, or content")
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn test_cvexport_roundtrip_all_types() {
        let ts = "2026-12-22 15:00:00.00";
        let cust = Customer {
            cust_id: 123456789,
            first_name: "Alice".into(),
            middle_name: "M".into(),
            last_name: "Smith".into(),
            addr_line_1: "1 Main St".into(),
            addr_line_2: "Apt 2".into(),
            addr_line_3: "Seattle".into(),
            addr_state_cd: "WA".into(),
            addr_country_cd: "USA".into(),
            addr_zip: "98101".into(),
            phone_num_1: "(206)555-0100".into(),
            phone_num_2: String::new(),
            ssn: 123456789,
            govt_issued_id: "DL12345".into(),
            dob: "1980-05-15".into(),
            eft_account_id: "EFT001".into(),
            pri_card_holder_ind: "Y".into(),
            fico_credit_score: 742,
        };
        let buf = encode_customer_export(&cust, ts, 1);
        assert_eq!(buf.len(), 500);
        assert_eq!(decode_customer_export(&buf).unwrap(), cust);

        let acct = Account {
            acct_id: 50,
            active_status: "Y".into(),
            curr_bal: Money(dec!(2041.30)),
            credit_limit: Money(dec!(5000.00)),
            cash_credit_limit: Money(dec!(1000.00)),
            open_date: "2020-01-01".into(),
            expiration_date: "2030-01-01".into(),
            reissue_date: "2025-01-01".into(),
            curr_cyc_credit: Money(dec!(1549.30)),
            curr_cyc_debit: Money(dec!(-25.50)),
            addr_zip: "04257".into(),
            group_id: "A000000001".into(),
        };
        let buf = encode_account_export(&acct, ts, 2);
        assert_eq!(decode_account_export(&buf).unwrap(), acct);

        let xref = CardXref {
            card_num: "4000000000000050".into(),
            cust_id: 50,
            acct_id: 50,
        };
        let buf = encode_xref_export(&xref, ts, 3);
        assert_eq!(decode_xref_export(&buf).unwrap(), xref);

        let tx = Transaction {
            tran_id: "0000000058866561".into(),
            type_cd: "01".into(),
            cat_cd: 1,
            source: "POS TERM".into(),
            desc: "Purchase at Store".into(),
            amt: Money(dec!(183.80)),
            merchant_id: 987654321,
            merchant_name: "Store".into(),
            merchant_city: "Seattle".into(),
            merchant_zip: "98101".into(),
            card_num: "4000000000000050".into(),
            orig_ts: "2022-07-18-10.00.00.000000".into(),
            proc_ts: "2022-07-18-11.00.00.000000".into(),
        };
        let buf = encode_transaction_export(&tx, ts, 4);
        assert_eq!(decode_transaction_export(&buf).unwrap(), tx);

        let card = Card {
            card_num: "4000000000000050".into(),
            acct_id: 50,
            cvv_cd: 123,
            embossed_name: "ALICE SMITH".into(),
            expiration_date: "2030-01-01".into(),
            active_status: "Y".into(),
        };
        let buf = encode_card_export(&card, ts, 5);
        assert_eq!(decode_card_export(&buf).unwrap(), card);
    }
}
