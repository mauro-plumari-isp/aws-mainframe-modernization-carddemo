//! COBOL numeric DISPLAY (zoned decimal) encoding as found in the ASCII
//! sample files (`app/data/ASCII`).
//!
//! A signed field `PIC S9(n)V99` carries its sign in the last byte
//! ("overpunch"): `{ A..I` = +0..+9, `} J..R` = -0..-9.

use rust_decimal::Decimal;
use thiserror::Error;

#[derive(Debug, Error, PartialEq)]
pub enum ZonedError {
    #[error("invalid zoned decimal digit {0:?} in {1:?}")]
    InvalidDigit(char, String),
    #[error("empty numeric field")]
    Empty,
}

fn overpunch_decode(c: char) -> Option<(u8, bool)> {
    match c {
        '0'..='9' => Some((c as u8 - b'0', false)),
        '{' => Some((0, false)),
        'A'..='I' => Some((c as u8 - b'A' + 1, false)),
        '}' => Some((0, true)),
        'J'..='R' => Some((c as u8 - b'J' + 1, true)),
        _ => None,
    }
}

fn overpunch_encode(d: u8, negative: bool) -> char {
    match (d, negative) {
        (0, false) => '{',
        (0, true) => '}',
        (n, false) => (b'A' + n - 1) as char,
        (n, true) => (b'J' + n - 1) as char,
    }
}

/// Parses a signed zoned decimal with `scale` implied decimal places
/// (the `V99` in `PIC S9(10)V99`).
pub fn parse_signed(field: &str, scale: u32) -> Result<Decimal, ZonedError> {
    let f = field.trim_end();
    if f.is_empty() {
        return Err(ZonedError::Empty);
    }
    let mut negative = false;
    let mut mantissa: i128 = 0;
    let n = f.chars().count();
    for (i, c) in f.chars().enumerate() {
        let (d, neg) = if i == n - 1 {
            overpunch_decode(c)
        } else {
            c.to_digit(10).map(|d| (d as u8, false))
        }
        .ok_or_else(|| ZonedError::InvalidDigit(c, field.to_string()))?;
        negative |= neg;
        mantissa = mantissa * 10 + d as i128;
    }
    let mut v = Decimal::from_i128_with_scale(mantissa, scale);
    if negative {
        v.set_sign_negative(true);
    }
    Ok(v)
}

/// Parses an unsigned `PIC 9(n)` field.
pub fn parse_unsigned(field: &str) -> Result<i64, ZonedError> {
    let f = field.trim();
    if f.is_empty() {
        return Ok(0);
    }
    f.chars().try_fold(0i64, |acc, c| {
        c.to_digit(10)
            .map(|d| acc * 10 + d as i64)
            .ok_or_else(|| ZonedError::InvalidDigit(c, field.to_string()))
    })
}

/// Formats a value as `PIC S9(int_digits)V9(scale)` zoned decimal.
/// Excess high-order digits are truncated as a COBOL MOVE would do.
pub fn format_signed(value: Decimal, int_digits: usize, scale: u32) -> String {
    let width = int_digits + scale as usize;
    let mut v = value;
    v.rescale(scale);
    let negative = v.is_sign_negative() && !v.is_zero();
    let digits = v.mantissa().unsigned_abs().to_string();
    let digits = if digits.len() > width {
        digits[digits.len() - width..].to_string()
    } else {
        format!("{digits:0>width$}")
    };
    let mut out: String = digits[..width - 1].to_string();
    let last = digits.as_bytes()[width - 1] - b'0';
    out.push(overpunch_encode(last, negative));
    out
}

pub fn format_unsigned(value: i64, digits: usize) -> String {
    let s = value.unsigned_abs().to_string();
    if s.len() > digits {
        s[s.len() - digits..].to_string()
    } else {
        format!("{s:0>digits$}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_decimal_macros::dec;

    #[test]
    fn parse_samples() {
        assert_eq!(parse_signed("00000001940{", 2).unwrap(), dec!(194.00));
        assert_eq!(parse_signed("00000020200{", 2).unwrap(), dec!(2020.00));
        assert_eq!(parse_signed("0000005047G", 2).unwrap(), dec!(504.77));
        assert_eq!(parse_signed("0000009190}", 2).unwrap(), dec!(-919.00));
        assert_eq!(parse_signed("0000000012J", 2).unwrap(), dec!(-1.21));
        assert_eq!(parse_signed("00150{", 2).unwrap(), dec!(15.00));
    }

    #[test]
    fn format_roundtrip() {
        for v in [
            dec!(19.40),
            dec!(-91.90),
            dec!(0),
            dec!(-0.11),
            dec!(123456789.99),
        ] {
            let s = format_signed(v, 9, 2);
            assert_eq!(s.len(), 11);
            assert_eq!(parse_signed(&s, 2).unwrap(), v.round_dp(2));
        }
        assert_eq!(format_signed(dec!(-91.90), 9, 2), "0000000919}");
        assert_eq!(format_unsigned(42, 11), "00000000042");
    }
}
