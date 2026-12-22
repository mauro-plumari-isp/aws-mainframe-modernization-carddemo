package com.carddemo.domain.copybook;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Codec for COBOL signed zoned-decimal (DISPLAY) fields such as {@code PIC S9(10)V99}
 * as exported to ASCII: the sign is overpunched on the last digit
 * ({@code {,A..I} = +0..+9}, {@code },J..R} = -0..-9}).
 */
public final class ZonedDecimal {

    private static final String POSITIVE = "{ABCDEFGHI";
    private static final String NEGATIVE = "}JKLMNOPQR";

    private ZonedDecimal() {
    }

    public static BigDecimal parse(String raw, int scale) {
        String text = raw.trim();
        if (text.isEmpty()) {
            return BigDecimal.ZERO.setScale(scale);
        }
        char last = text.charAt(text.length() - 1);
        boolean negative = false;
        char digit;
        int pos = POSITIVE.indexOf(last);
        int neg = NEGATIVE.indexOf(last);
        if (pos >= 0) {
            digit = (char) ('0' + pos);
        } else if (neg >= 0) {
            digit = (char) ('0' + neg);
            negative = true;
        } else if (Character.isDigit(last)) {
            digit = last;
        } else {
            throw new IllegalArgumentException("Invalid zoned decimal: '" + raw + "'");
        }
        String digits = text.substring(0, text.length() - 1) + digit;
        if (digits.startsWith("-")) {
            negative = true;
            digits = digits.substring(1);
        } else if (digits.startsWith("+")) {
            digits = digits.substring(1);
        }
        BigDecimal value = new BigDecimal(digits).movePointLeft(scale);
        return negative ? value.negate() : value;
    }

    /** Formats a value as a fixed-width overpunched zoned decimal with {@code digits} total digits. */
    public static String format(BigDecimal value, int digits, int scale) {
        BigDecimal scaled = value.setScale(scale, RoundingMode.DOWN);
        String unscaled = scaled.unscaledValue().abs().toString();
        if (unscaled.length() > digits) {
            unscaled = unscaled.substring(unscaled.length() - digits);
        }
        String padded = "0".repeat(digits - unscaled.length()) + unscaled;
        int lastDigit = padded.charAt(digits - 1) - '0';
        char sign = scaled.signum() < 0 ? NEGATIVE.charAt(lastDigit) : POSITIVE.charAt(lastDigit);
        return padded.substring(0, digits - 1) + sign;
    }
}
