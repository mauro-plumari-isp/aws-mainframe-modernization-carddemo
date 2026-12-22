package com.carddemo.domain.copybook;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/** Sequential cursor over a fixed-width record laid out as in a COBOL copybook. */
public final class FixedWidthRecord {

    private static final DateTimeFormatter DB2_TS = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss.SSSSSS");
    private static final DateTimeFormatter DB2_TS_DASHED = DateTimeFormatter.ofPattern("yyyy-MM-dd-HH.mm.ss.SSSSSS");

    private final String line;
    private int offset;

    public FixedWidthRecord(String line, int recordLength) {
        String clean = line.replace("\r", "");
        this.line = clean.length() >= recordLength ? clean : clean + " ".repeat(recordLength - clean.length());
    }

    /** PIC X(n), trailing spaces removed. */
    public String alpha(int length) {
        return raw(length).stripTrailing();
    }

    public String raw(int length) {
        String value = line.substring(offset, offset + length);
        offset += length;
        return value;
    }

    /** PIC 9(n) unsigned integer. */
    public long number(int length) {
        String value = raw(length).trim();
        return value.isEmpty() ? 0L : Long.parseLong(value);
    }

    /** PIC S9(i)V9(scale) signed zoned decimal. */
    public BigDecimal signed(int integerDigits, int scale) {
        return ZonedDecimal.parse(raw(integerDigits + scale), scale);
    }

    /** PIC X(10) date in YYYY-MM-DD form; blanks or invalid values map to null. */
    public LocalDate date() {
        String value = alpha(10).trim();
        if (value.isEmpty()) {
            return null;
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** PIC X(26) timestamp (DB2 format); blanks map to null. */
    public LocalDateTime timestamp() {
        String value = alpha(26).trim();
        if (value.isEmpty()) {
            return null;
        }
        try {
            return LocalDateTime.parse(value, value.charAt(10) == '-' ? DB2_TS_DASHED : DB2_TS);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    public FixedWidthRecord skip(int length) {
        offset += length;
        return this;
    }
}
