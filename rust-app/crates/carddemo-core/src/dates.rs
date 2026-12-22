//! Date/time helpers replacing CSDAT01Y, CSUTLDTC (CEEDAYS) and the
//! timestamp builders used by the online and batch programs.

use chrono::{Datelike, NaiveDate, NaiveDateTime, Timelike};

/// `YYYY-MM-DD HH:MM:SS.ffffff` — format of TRAN-ORIG-TS / TRAN-PROC-TS
/// written by the online programs (COTRN02C, COBIL00C) and found in the
/// sample data.
pub fn tran_timestamp(ts: NaiveDateTime) -> String {
    ts.format("%Y-%m-%d %H:%M:%S%.6f").to_string()
}

/// `YYYY-MM-DD-HH.MM.SS.hh0000` — DB2-FORMAT-TS built by
/// Z-GET-DB2-FORMAT-TIMESTAMP in CBTRN02C / CBACT04C (hundredths of a
/// second followed by `0000`).
pub fn db2_timestamp(ts: NaiveDateTime) -> String {
    format!(
        "{:04}-{:02}-{:02}-{:02}.{:02}.{:02}.{:02}0000",
        ts.year(),
        ts.month(),
        ts.day(),
        ts.hour(),
        ts.minute(),
        ts.second(),
        ts.nanosecond() / 10_000_000
    )
}

/// Local "now" (CICS ASKTIME / FUNCTION CURRENT-DATE equivalent).
pub fn now() -> NaiveDateTime {
    chrono::Local::now().naive_local()
}

/// `MM/DD/YY` as shown in the BMS screen headers (WS-CURDATE-MM-DD-YY).
pub fn screen_date(ts: NaiveDateTime) -> String {
    ts.format("%m/%d/%y").to_string()
}

/// `HH:MM:SS` as shown in the BMS screen headers (WS-CURTIME-HH-MM-SS).
pub fn screen_time(ts: NaiveDateTime) -> String {
    ts.format("%H:%M:%S").to_string()
}

/// Parses a `YYYY-MM-DD` date (CSUTLDTC/CEEDAYS validation with picture
/// `YYYY-MM-DD`). Returns `None` for invalid calendar dates.
pub fn parse_iso_date(s: &str) -> Option<NaiveDate> {
    let s = s.trim();
    if s.len() != 10 {
        return None;
    }
    NaiveDate::parse_from_str(s, "%Y-%m-%d").ok()
}

/// Validates a date given as separate year/month/day screen fields the way
/// COACTUPC's EDIT-DATE-CCYYMMDD paragraph does, returning the COBOL error
/// message on failure.
pub fn validate_ymd(field: &str, year: &str, month: &str, day: &str) -> Result<NaiveDate, String> {
    let (y, m, d) = (year.trim(), month.trim(), day.trim());
    if y.is_empty() && m.is_empty() && d.is_empty() {
        return Err(format!("{field} must be supplied."));
    }
    if y.len() != 4 || !y.chars().all(|c| c.is_ascii_digit()) {
        return Err(format!("{field} must be 4 digit number."));
    }
    let yn: i32 = y.parse().unwrap_or(0);
    if !(yn / 100 == 19 || yn / 100 == 20) {
        return Err(format!("{field} : Century is not valid."));
    }
    let mn: u32 = m
        .parse()
        .map_err(|_| format!("{field} : Month must be a number between 1 and 12."))?;
    if !(1..=12).contains(&mn) {
        return Err(format!(
            "{field} : Month must be a number between 1 and 12."
        ));
    }
    let dn: u32 = d
        .parse()
        .map_err(|_| format!("{field} : Day must be a number between 1 and 31."))?;
    if !(1..=31).contains(&dn) {
        return Err(format!("{field} : Day must be a number between 1 and 31."));
    }
    NaiveDate::from_ymd_opt(yn, mn, dn).ok_or_else(|| format!("{field} : Not a valid date."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timestamps() {
        let ts = NaiveDate::from_ymd_opt(2022, 6, 10)
            .unwrap()
            .and_hms_micro_opt(19, 27, 53, 123456)
            .unwrap();
        assert_eq!(tran_timestamp(ts), "2022-06-10 19:27:53.123456");
        assert_eq!(db2_timestamp(ts), "2022-06-10-19.27.53.120000");
        assert_eq!(tran_timestamp(ts).len(), 26);
        assert_eq!(db2_timestamp(ts).len(), 26);
    }

    #[test]
    fn ymd() {
        assert!(validate_ymd("Open Date", "2020", "02", "29").is_ok());
        assert!(validate_ymd("Open Date", "2021", "02", "29").is_err());
        assert!(validate_ymd("Open Date", "1820", "01", "01").is_err());
        assert!(parse_iso_date("2023-13-01").is_none());
    }
}
