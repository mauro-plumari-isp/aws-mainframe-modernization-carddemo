package com.carddemo.api.cobol;

import com.carddemo.api.web.ApiException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Field edit routines of COACTUPC (1215-1280) and CSUTLDPY (EDIT-DATE-CCYYMMDD).
 * Like the COBOL program only the first error is reported; {@link #check()} throws it.
 */
public class CobolEdits {

    private static final Pattern NUMVAL_C = Pattern.compile("^\\s*([+-]?)\\s*\\$?\\s*([0-9][0-9,]*)?(\\.[0-9]*)?\\s*([+-]|CR|DB)?\\s*$");
    private static final Pattern PHONE = Pattern.compile("^\\((.{3})\\)(.{3})-(.{4})$");

    private String message;
    private String field;

    public boolean hasError() {
        return message != null;
    }

    public void check() {
        if (message != null) {
            throw ApiException.badRequest(message, field);
        }
    }

    private boolean fail(String fieldName, String msg) {
        if (message == null) {
            message = msg;
            field = fieldName;
        }
        return false;
    }

    public static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    public static boolean isNumeric(String s) {
        return s != null && !s.isEmpty() && s.chars().allMatch(Character::isDigit);
    }

    /** 1215-EDIT-MANDATORY. */
    public boolean mandatory(String fieldName, String name, String value) {
        return isBlank(value) ? fail(fieldName, name + " must be supplied.") : true;
    }

    /** 1220-EDIT-YESNO. */
    public boolean yesNo(String fieldName, String name, String value) {
        if (isBlank(value)) {
            return fail(fieldName, name + " must be supplied.");
        }
        return "Y".equals(value) || "N".equals(value) ? true : fail(fieldName, name + " must be Y or N.");
    }

    /** 1225-EDIT-ALPHA-REQD. */
    public boolean alphaRequired(String fieldName, String name, String value) {
        if (isBlank(value)) {
            return fail(fieldName, name + " must be supplied.");
        }
        return alpha(fieldName, name, value);
    }

    /** 1235-EDIT-ALPHA-OPT. */
    public boolean alphaOptional(String fieldName, String name, String value) {
        return isBlank(value) || alpha(fieldName, name, value);
    }

    private boolean alpha(String fieldName, String name, String value) {
        return value.chars().allMatch(c -> Character.isLetter(c) || c == ' ')
                ? true : fail(fieldName, name + " can have alphabets only.");
    }

    /** 1245-EDIT-NUM-REQD. */
    public boolean numericRequired(String fieldName, String name, String value, int length) {
        if (isBlank(value)) {
            return fail(fieldName, name + " must be supplied.");
        }
        String v = value.trim();
        if (v.length() != length || !isNumeric(v)) {
            return fail(fieldName, name + " must be all numeric.");
        }
        return Long.parseLong(v) == 0 ? fail(fieldName, name + " must not be zero.") : true;
    }

    /** 1250-EDIT-SIGNED-9V2 (FUNCTION TEST-NUMVAL-C). */
    public BigDecimal signed9v2(String fieldName, String name, String value) {
        if (isBlank(value)) {
            fail(fieldName, name + " must be supplied.");
            return null;
        }
        BigDecimal parsed = numvalC(value);
        if (parsed == null || parsed.abs().compareTo(new BigDecimal("10000000000")) >= 0) {
            fail(fieldName, name + " is not valid");
            return null;
        }
        return parsed.setScale(2, java.math.RoundingMode.DOWN);
    }

    /** FUNCTION NUMVAL-C, returning null when TEST-NUMVAL-C would be non-zero. */
    public static BigDecimal numvalC(String value) {
        if (value == null) {
            return null;
        }
        Matcher m = NUMVAL_C.matcher(value);
        if (!m.matches() || (m.group(2) == null && (m.group(3) == null || m.group(3).length() < 2))) {
            return null;
        }
        if (!m.group(1).isEmpty() && m.group(4) != null) {
            return null;
        }
        String digits = (m.group(2) == null ? "0" : m.group(2).replace(",", "")) + (m.group(3) == null ? "" : m.group(3));
        BigDecimal v = new BigDecimal(digits.endsWith(".") ? digits + "0" : digits);
        String trailing = m.group(4);
        boolean negative = "-".equals(m.group(1)) || "-".equals(trailing) || "CR".equals(trailing) || "DB".equals(trailing);
        return negative ? v.negate() : v;
    }

    /** 1260-EDIT-US-PHONE-NUM on a (999)999-9999 value; a fully blank number is accepted. */
    public boolean usPhone(String fieldName, String name, String value) {
        if (isBlank(value)) {
            return true;
        }
        String a;
        String b;
        String c;
        Matcher m = PHONE.matcher(value.trim());
        if (m.matches()) {
            a = m.group(1);
            b = m.group(2);
            c = m.group(3);
        } else {
            String digits = value.replaceAll("[\\s()\\-]", "");
            if (digits.length() != 10) {
                return fail(fieldName, name + ": Area code must be A 3 digit number.");
            }
            a = digits.substring(0, 3);
            b = digits.substring(3, 6);
            c = digits.substring(6);
        }
        if (a.isBlank()) {
            return fail(fieldName, name + ": Area code must be supplied.");
        }
        if (!isNumeric(a)) {
            return fail(fieldName, name + ": Area code must be A 3 digit number.");
        }
        if (Integer.parseInt(a) == 0) {
            return fail(fieldName, name + ": Area code cannot be zero");
        }
        if (!CobolLookups.GENERAL_PURPOSE_AREA_CODES.contains(a)) {
            return fail(fieldName, name + ": Not valid North America general purpose area code");
        }
        if (b.isBlank()) {
            return fail(fieldName, name + ": Prefix code must be supplied.");
        }
        if (!isNumeric(b)) {
            return fail(fieldName, name + ": Prefix code must be A 3 digit number.");
        }
        if (Integer.parseInt(b) == 0) {
            return fail(fieldName, name + ": Prefix code cannot be zero");
        }
        if (c.isBlank()) {
            return fail(fieldName, name + ": Line number code must be supplied.");
        }
        if (!isNumeric(c)) {
            return fail(fieldName, name + ": Line number code must be A 4 digit number.");
        }
        return Integer.parseInt(c) == 0 ? fail(fieldName, name + ": Line number code cannot be zero") : true;
    }

    /** 1265-EDIT-US-SSN on a 9-digit (optionally dashed) value. */
    public boolean usSsn(String fieldName, String value) {
        String v = value == null ? "" : value.replace("-", "").trim();
        String p1 = v.length() >= 3 ? v.substring(0, 3) : v;
        String p2 = v.length() >= 5 ? v.substring(3, 5) : "";
        String p3 = v.length() >= 9 ? v.substring(5, 9) : "";
        if (!numericRequired(fieldName, "SSN: First 3 chars", p1, 3)) {
            return false;
        }
        int n1 = Integer.parseInt(p1);
        if (n1 == 666 || n1 >= 900) {
            return fail(fieldName, "SSN: First 3 chars: should not be 000, 666, or between 900 and 999");
        }
        if (!numericRequired(fieldName, "SSN 4th & 5th chars", p2, 2)) {
            return false;
        }
        return numericRequired(fieldName, "SSN Last 4 chars", p3, 4) && v.length() == 9;
    }

    /** 1270-EDIT-US-STATE-CD. */
    public boolean usState(String fieldName, String value) {
        return CobolLookups.US_STATE_CODES.contains(value) ? true : fail(fieldName, "State: is not a valid state code");
    }

    /** 1275-EDIT-FICO-SCORE. */
    public boolean fico(String fieldName, String value) {
        if (!numericRequired(fieldName, "FICO Score", value, 3)) {
            return false;
        }
        int score = Integer.parseInt(value.trim());
        return score >= 300 && score <= 850 ? true : fail(fieldName, "FICO Score: should be between 300 and 850");
    }

    /** 1280-EDIT-US-STATE-ZIP-CD. */
    public boolean usStateZip(String fieldName, String state, String zip) {
        if (state == null || zip == null || zip.trim().length() < 2) {
            return fail(fieldName, "Invalid zip code for state");
        }
        return CobolLookups.US_STATE_ZIP2_COMBOS.contains(state + zip.trim().substring(0, 2))
                ? true : fail(fieldName, "Invalid zip code for state");
    }

    /** CSUTLDPY EDIT-DATE-CCYYMMDD on a YYYY-MM-DD value. */
    public LocalDate date(String fieldName, String name, String value) {
        String[] parts = value == null ? new String[0] : value.trim().split("-", -1);
        String yyyy = parts.length > 0 ? parts[0] : "";
        String mm = parts.length > 1 ? parts[1] : "";
        String dd = parts.length > 2 ? parts[2] : "";
        if (yyyy.isBlank()) {
            fail(fieldName, name + " : Year must be supplied.");
            return null;
        }
        if (yyyy.length() != 4 || !isNumeric(yyyy)) {
            fail(fieldName, name + " must be 4 digit number.");
            return null;
        }
        if (!yyyy.startsWith("19") && !yyyy.startsWith("20")) {
            fail(fieldName, name + " : Century is not valid.");
            return null;
        }
        if (mm.isBlank()) {
            fail(fieldName, name + " : Month must be supplied.");
            return null;
        }
        if (!isNumeric(mm) || Integer.parseInt(mm) < 1 || Integer.parseInt(mm) > 12) {
            fail(fieldName, name + ": Month must be a number between 1 and 12.");
            return null;
        }
        if (dd.isBlank()) {
            fail(fieldName, name + " : Day must be supplied.");
            return null;
        }
        if (!isNumeric(dd) || Integer.parseInt(dd) < 1 || Integer.parseInt(dd) > 31) {
            fail(fieldName, name + ":day must be a number between 1 and 31.");
            return null;
        }
        int year = Integer.parseInt(yyyy);
        int month = Integer.parseInt(mm);
        int day = Integer.parseInt(dd);
        if (day == 31 && !java.util.Set.of(1, 3, 5, 7, 8, 10, 12).contains(month)) {
            fail(fieldName, name + ":Cannot have 31 days in this month.");
            return null;
        }
        if (month == 2 && day == 30) {
            fail(fieldName, name + ":Cannot have 30 days in this month.");
            return null;
        }
        if (month == 2 && day == 29 && !java.time.Year.isLeap(year)) {
            fail(fieldName, name + ":Not a leap year.Cannot have 29 days in this month.");
            return null;
        }
        return LocalDate.of(year, month, day);
    }

    /** EDIT-DATE-OF-BIRTH. */
    public boolean notInFuture(String fieldName, String name, LocalDate date) {
        return date == null || !date.isAfter(LocalDate.now()) ? true : fail(fieldName, name + ":cannot be in the future ");
    }

    /** CSUTLDTC: a strict YYYY-MM-DD calendar date, or null. */
    public static LocalDate parseIsoDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (RuntimeException e) {
            return null;
        }
    }
}
