package com.carddemo.batch.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

/**
 * Formatting helpers reproducing exact COBOL PICTURE edit masks and fixed-width padding
 * used by CBTRN03C (CVTRA07Y) and CBSTM03A.
 */
public final class CobolFormatters {

    private static final DecimalFormatSymbols US_SYMBOLS = DecimalFormatSymbols.getInstance(Locale.US);

    private CobolFormatters() {
    }

    public static String padRight(String s, int width) {
        String val = s == null ? "" : s;
        if (val.length() >= width) {
            return val.substring(0, width);
        }
        return val + " ".repeat(width - val.length());
    }

    public static String padLeft(String s, int width) {
        String val = s == null ? "" : s;
        if (val.length() >= width) {
            return val.substring(val.length() - width);
        }
        return " ".repeat(width - val.length()) + val;
    }

    /**
     * COBOL PIC -ZZZ,ZZZ,ZZZ.ZZ (15 chars): leading '-' if negative else ' ',
     * followed by 14-char right-aligned comma-grouped magnitude (or all spaces if zero).
     */
    public static String picMinusComma(BigDecimal amount) {
        return formatCommaSigned(amount, false);
    }

    /**
     * COBOL PIC +ZZZ,ZZZ,ZZZ.ZZ (15 chars): leading '+' if >= 0 else '-',
     * followed by 14-char right-aligned comma-grouped magnitude.
     */
    public static String picPlusComma(BigDecimal amount) {
        return formatCommaSigned(amount, true);
    }

    private static String formatCommaSigned(BigDecimal amount, boolean alwaysShowPlus) {
        BigDecimal scaled = (amount == null ? BigDecimal.ZERO : amount).setScale(2, RoundingMode.DOWN);
        boolean neg = scaled.signum() < 0;
        char sign = neg ? '-' : (alwaysShowPlus ? '+' : ' ');
        BigDecimal abs = scaled.abs();
        if (abs.compareTo(BigDecimal.ZERO) == 0) {
            return sign + " ".repeat(14);
        }
        DecimalFormat df = new DecimalFormat("#,##0.00", US_SYMBOLS);
        String formatted = df.format(abs);
        // In COBOL PIC ZZZ,ZZZ,ZZZ.ZZ, values < 1.00 suppress the leading 0 before '.' (e.g. ".50")
        if (abs.compareTo(BigDecimal.ONE) < 0 && formatted.startsWith("0.")) {
            formatted = formatted.substring(1);
        }
        return sign + padLeft(formatted, 14);
    }

    /**
     * COBOL PIC 9(9).99- (13 chars): 9 zero-padded integer digits, '.', 2 decimals,
     * trailing '-' if negative else ' '.
     */
    public static String pic9v99TrailingSign(BigDecimal amount) {
        BigDecimal scaled = (amount == null ? BigDecimal.ZERO : amount).setScale(2, RoundingMode.DOWN);
        boolean neg = scaled.signum() < 0;
        BigDecimal abs = scaled.abs();
        long cents = abs.movePointRight(2).longValue();
        long whole = cents / 100;
        long frac = cents % 100;
        return String.format("%09d.%02d%c", whole, frac, neg ? '-' : ' ');
    }

    /**
     * COBOL PIC Z(9).99- (13 chars): 9 space-padded integer digits (suppressed if 0),
     * '.', 2 decimals, trailing '-' if negative else ' '.
     */
    public static String picZv99TrailingSign(BigDecimal amount) {
        BigDecimal scaled = (amount == null ? BigDecimal.ZERO : amount).setScale(2, RoundingMode.DOWN);
        boolean neg = scaled.signum() < 0;
        BigDecimal abs = scaled.abs();
        long cents = abs.movePointRight(2).longValue();
        long whole = cents / 100;
        long frac = cents % 100;
        String wholeStr = whole == 0 ? "" : Long.toString(whole);
        return padLeft(wholeStr, 9) + String.format(".%02d%c", frac, neg ? '-' : ' ');
    }

    /** COBOL STRING field DELIMITED BY ' ': returns characters up to the first space. */
    public static String upToFirstSpace(String s) {
        if (s == null) {
            return "";
        }
        int idx = s.indexOf(' ');
        return idx < 0 ? s : s.substring(0, idx);
    }

    /** COBOL STRING field DELIMITED BY '  ': returns characters up to the first double-space. */
    public static String upToDoubleSpace(String s) {
        if (s == null) {
            return "";
        }
        int idx = s.indexOf("  ");
        return idx < 0 ? s : s.substring(0, idx);
    }
}
