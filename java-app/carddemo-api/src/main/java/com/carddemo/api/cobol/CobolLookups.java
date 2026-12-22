package com.carddemo.api.cobol;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Properties;
import java.util.Set;

/** Lookup tables of copybook CSLKPCDY (NANPA area codes, US state codes, state/zip prefixes). */
public final class CobolLookups {

    public static final Set<String> GENERAL_PURPOSE_AREA_CODES;
    public static final Set<String> US_STATE_CODES;
    public static final Set<String> US_STATE_ZIP2_COMBOS;

    static {
        Properties p = new Properties();
        try (InputStream in = CobolLookups.class.getResourceAsStream("/cslkpcdy.properties")) {
            p.load(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        GENERAL_PURPOSE_AREA_CODES = Set.of(p.getProperty("generalPurposeAreaCodes").split(","));
        US_STATE_CODES = Set.of(p.getProperty("usStateCodes").split(","));
        US_STATE_ZIP2_COMBOS = Set.of(p.getProperty("usStateZip2Combos").split(","));
    }

    private CobolLookups() {
    }
}
