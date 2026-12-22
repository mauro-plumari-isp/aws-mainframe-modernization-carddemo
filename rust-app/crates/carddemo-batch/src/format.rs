//! COBOL picture formatting, fixed-width record serialization, and IBM COMP/COMP-3 codecs.

use anyhow::{bail, Result};
use carddemo_core::{
    fixed::FixedWriter,
    models::{Account, Card, CardXref, Customer, DailyReject, TranCatBalance, Transaction},
    money::Money,
    zoned::{format_signed, format_unsigned},
};
use rust_decimal::Decimal;

/// Format `Money` using COBOL `PIC +ZZZ,ZZZ,ZZZ.ZZ` (`show_plus = true`)
/// or `PIC -ZZZ,ZZZ,ZZZ.ZZ` (`show_plus = false`), width 15.
pub fn pic_signed_comma_amount(m: Money, show_plus: bool) -> String {
    let mut scaled = m.0;
    scaled.rescale(2);
    let neg = scaled.is_sign_negative() && !scaled.is_zero();
    let cents = scaled.mantissa().unsigned_abs();
    if cents == 0 {
        return " ".repeat(15);
    }
    let int_part = cents / 100;
    let frac_part = cents % 100;
    let int_str = if int_part == 0 {
        String::new()
    } else {
        format_with_commas(int_part)
    };
    let sign = if neg {
        '-'
    } else if show_plus {
        '+'
    } else {
        ' '
    };
    format!("{sign}{int_str:>11}.{frac_part:02}")
}

/// Format `Money` using COBOL `PIC 9(9).99-` (13 characters, trailing sign).
pub fn pic_trailing_sign_zero_pad(m: Money) -> String {
    let mut scaled = m.0;
    scaled.rescale(2);
    let neg = scaled.is_sign_negative() && !scaled.is_zero();
    let cents = scaled.mantissa().unsigned_abs();
    let int_part = cents / 100;
    let frac_part = cents % 100;
    let sign = if neg { '-' } else { ' ' };
    format!("{int_part:09}.{frac_part:02}{sign}")
}

/// Format `Money` using COBOL `PIC Z(9).99-` (13 characters, trailing sign).
pub fn pic_trailing_sign_space_pad(m: Money) -> String {
    let mut scaled = m.0;
    scaled.rescale(2);
    let neg = scaled.is_sign_negative() && !scaled.is_zero();
    let cents = scaled.mantissa().unsigned_abs();
    let int_part = cents / 100;
    let frac_part = cents % 100;
    let sign = if neg { '-' } else { ' ' };
    let int_str = if int_part == 0 {
        String::new()
    } else {
        int_part.to_string()
    };
    format!("{int_str:>9}.{frac_part:02}{sign}")
}

fn format_with_commas(n: u128) -> String {
    let s = n.to_string();
    let bytes = s.as_bytes();
    let mut out = String::with_capacity(s.len() + s.len() / 3);
    for (i, &b) in bytes.iter().enumerate() {
        if i > 0 && (bytes.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(b as char);
    }
    out
}

/// Pad or truncate a string on the right with spaces to exact `width`.
pub fn pad_right(s: &str, width: usize) -> String {
    let mut out = String::with_capacity(width);
    for ch in s.chars().take(width) {
        out.push(ch);
    }
    while out.len() < width {
        out.push(' ');
    }
    out
}

/// Format a `Transaction` as a 350-byte `CVTRA05Y`/`CVTRA06Y` fixed-width record.
pub fn format_transaction_record(t: &Transaction) -> String {
    let mut w = FixedWriter::new();
    w.text(&t.tran_id, 16)
        .text(&t.type_cd, 2)
        .raw(&format_unsigned(i64::from(t.cat_cd), 4))
        .text(&t.source, 10)
        .text(&t.desc, 100)
        .raw(&format_signed(t.amt.0, 9, 2))
        .raw(&format_unsigned(t.merchant_id, 9))
        .text(&t.merchant_name, 50)
        .text(&t.merchant_city, 50)
        .text(&t.merchant_zip, 10)
        .text(&t.card_num, 16)
        .text(&t.orig_ts, 26)
        .text(&t.proc_ts, 26)
        .filler(20);
    w.finish()
}

/// Format an `Account` as a 300-byte `CVACT01Y` fixed-width record.
pub fn format_account_record(a: &Account) -> String {
    let mut w = FixedWriter::new();
    w.raw(&format_unsigned(a.acct_id, 11))
        .text(&a.active_status, 1)
        .raw(&format_signed(a.curr_bal.0, 10, 2))
        .raw(&format_signed(a.credit_limit.0, 10, 2))
        .raw(&format_signed(a.cash_credit_limit.0, 10, 2))
        .text(&a.open_date, 10)
        .text(&a.expiration_date, 10)
        .text(&a.reissue_date, 10)
        .raw(&format_signed(a.curr_cyc_credit.0, 10, 2))
        .raw(&format_signed(a.curr_cyc_debit.0, 10, 2))
        .text(&a.addr_zip, 10)
        .text(&a.group_id, 10)
        .filler(178);
    w.finish()
}

/// Format a `TranCatBalance` as a 50-byte `CVTRA01Y` fixed-width record.
pub fn format_tcatbal_record(b: &TranCatBalance) -> String {
    let mut w = FixedWriter::new();
    w.raw(&format_unsigned(b.acct_id, 11))
        .text(&b.type_cd, 2)
        .raw(&format_unsigned(i64::from(b.cat_cd), 4))
        .raw(&format_signed(b.balance.0, 9, 2))
        .filler(22);
    w.finish()
}

/// Format a `DailyReject` as a 430-byte `DALYREJS` fixed-width record (CBTRN02C).
pub fn format_reject_record(r: &DailyReject) -> String {
    let mut out = format_transaction_record(&r.transaction);
    out.push_str(&format!("{:04}", r.reason_code));
    out.push_str(&pad_right(&r.reason_desc, 76));
    out
}

/// Format a `Customer` as a 500-byte `CVCUS01Y` fixed-width record.
pub fn format_customer_record(c: &Customer) -> String {
    let mut w = FixedWriter::new();
    w.raw(&format_unsigned(c.cust_id, 9))
        .text(&c.first_name, 25)
        .text(&c.middle_name, 25)
        .text(&c.last_name, 25)
        .text(&c.addr_line_1, 50)
        .text(&c.addr_line_2, 50)
        .text(&c.addr_line_3, 50)
        .text(&c.addr_state_cd, 2)
        .text(&c.addr_country_cd, 3)
        .text(&c.addr_zip, 10)
        .text(&c.phone_num_1, 15)
        .text(&c.phone_num_2, 15)
        .raw(&format_unsigned(c.ssn, 9))
        .text(&c.govt_issued_id, 20)
        .text(&c.dob, 10)
        .text(&c.eft_account_id, 10)
        .text(&c.pri_card_holder_ind, 1)
        .raw(&format_unsigned(i64::from(c.fico_credit_score), 3))
        .filler(168);
    w.finish()
}

/// Format a `CardXref` as a 50-byte `CVACT03Y` fixed-width record.
pub fn format_xref_record(x: &CardXref) -> String {
    let mut w = FixedWriter::new();
    w.text(&x.card_num, 16)
        .raw(&format_unsigned(x.cust_id, 9))
        .raw(&format_unsigned(x.acct_id, 11))
        .filler(14);
    w.finish()
}

/// Format a `Card` as a 150-byte `CVACT02Y` fixed-width record.
pub fn format_card_record(c: &Card) -> String {
    let mut w = FixedWriter::new();
    w.text(&c.card_num, 16)
        .raw(&format_unsigned(c.acct_id, 11))
        .raw(&format_unsigned(i64::from(c.cvv_cd), 3))
        .text(&c.embossed_name, 50)
        .text(&c.expiration_date, 10)
        .text(&c.active_status, 1)
        .filler(59);
    w.finish()
}

/// Encode a signed integer into IBM COMP-3 (packed decimal) of `byte_len` bytes.
/// Sign nibble is `0x0C` for non-negative (`unsigned = false`), `0x0D` for negative,
/// or `0x0F` when `unsigned = true`.
pub fn encode_comp3(value: i128, byte_len: usize, unsigned: bool) -> Vec<u8> {
    let neg = value < 0;
    let abs = value.unsigned_abs();
    let total_digits = byte_len * 2 - 1;
    let digits_str = format!("{abs:0width$}", width = total_digits);
    let digit_bytes = digits_str.as_bytes();
    // Take rightmost `total_digits` digits if overflow
    let slice = &digit_bytes[digit_bytes.len().saturating_sub(total_digits)..];
    let mut out = vec![0u8; byte_len];
    let mut nibbles = Vec::with_capacity(byte_len * 2);
    for &b in slice {
        nibbles.push(b - b'0');
    }
    let sign_nibble = if unsigned {
        0x0F
    } else if neg {
        0x0D
    } else {
        0x0C
    };
    nibbles.push(sign_nibble);
    for i in 0..byte_len {
        out[i] = (nibbles[2 * i] << 4) | nibbles[2 * i + 1];
    }
    out
}

/// Decode an IBM COMP-3 (packed decimal) byte slice into a signed `i128`.
pub fn decode_comp3(bytes: &[u8]) -> Result<i128> {
    if bytes.is_empty() {
        bail!("empty COMP-3 slice");
    }
    let mut val: i128 = 0;
    for (idx, &b) in bytes.iter().enumerate() {
        let hi = (b >> 4) & 0x0F;
        let lo = b & 0x0F;
        if hi > 9 {
            bail!("invalid COMP-3 high nibble {hi:#x}");
        }
        val = val * 10 + i128::from(hi);
        if idx + 1 == bytes.len() {
            match lo {
                0x0C | 0x0F | 0x0A | 0x0E => {}
                0x0D | 0x0B => val = -val,
                _ => bail!("invalid COMP-3 sign nibble {lo:#x}"),
            }
        } else {
            if lo > 9 {
                bail!("invalid COMP-3 low nibble {lo:#x}");
            }
            val = val * 10 + i128::from(lo);
        }
    }
    Ok(val)
}

/// Encode `Money` (2 decimal places) as IBM COMP-3 of `byte_len` bytes.
pub fn encode_comp3_money(m: Money, byte_len: usize) -> Vec<u8> {
    let mut scaled = m.0;
    scaled.rescale(2);
    encode_comp3(scaled.mantissa(), byte_len, false)
}

/// Decode IBM COMP-3 bytes with 2 decimal places into `Money`.
pub fn decode_comp3_money(bytes: &[u8]) -> Result<Money> {
    let cents = decode_comp3(bytes)?;
    Ok(Money(Decimal::from_i128_with_scale(cents, 2)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn test_pic_signed_comma_amount() {
        assert_eq!(
            pic_signed_comma_amount(Money(dec!(183.80)), true),
            "+        183.80"
        );
        assert_eq!(
            pic_signed_comma_amount(Money(dec!(-183.80)), true),
            "-        183.80"
        );
        assert_eq!(
            pic_signed_comma_amount(Money(dec!(1568.06)), true),
            "+      1,568.06"
        );
        assert_eq!(
            pic_signed_comma_amount(Money(dec!(0.50)), false),
            "            .50"
        );
    }

    #[test]
    fn test_pic_trailing_sign() {
        assert_eq!(
            pic_trailing_sign_zero_pad(Money(dec!(2041.30))),
            "000002041.30 "
        );
        assert_eq!(
            pic_trailing_sign_zero_pad(Money(dec!(-2041.30))),
            "000002041.30-"
        );
        assert_eq!(
            pic_trailing_sign_space_pad(Money(dec!(183.80))),
            "      183.80 "
        );
        assert_eq!(
            pic_trailing_sign_space_pad(Money(dec!(-183.80))),
            "      183.80-"
        );
    }

    #[test]
    fn test_comp3_roundtrip() {
        let pos = encode_comp3_money(Money(dec!(12345.67)), 7);
        assert_eq!(decode_comp3_money(&pos).unwrap(), Money(dec!(12345.67)));

        let neg = encode_comp3_money(Money(dec!(-987.65)), 6);
        assert_eq!(decode_comp3_money(&neg).unwrap(), Money(dec!(-987.65)));

        let fico = encode_comp3(750, 2, true);
        assert_eq!(fico, vec![0x75, 0x0F]);
        assert_eq!(decode_comp3(&fico).unwrap(), 750);
    }
}
