package com.carddemo.domain.copybook;

import static org.assertj.core.api.Assertions.assertThat;

import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.DailyTransaction;
import com.carddemo.domain.model.DisclosureGroup;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

class CopybookRecordsTest {

    private static final Path DATA = Path.of("../../app/data/ASCII");

    @Test
    void zonedDecimalOverpunch() {
        assertThat(ZonedDecimal.parse("00000001940{", 2)).isEqualByComparingTo("194.00");
        assertThat(ZonedDecimal.parse("0000005047G", 2)).isEqualByComparingTo("504.77");
        assertThat(ZonedDecimal.parse("0000009190}", 2)).isEqualByComparingTo("-919.00");
        assertThat(ZonedDecimal.parse("0000000012J", 2)).isEqualByComparingTo("-1.21");
        assertThat(ZonedDecimal.format(new BigDecimal("-919.00"), 11, 2)).isEqualTo("0000009190}");
        assertThat(ZonedDecimal.format(new BigDecimal("504.77"), 11, 2)).isEqualTo("0000005047G");
    }

    @Test
    void parsesFirstAccount() throws Exception {
        Account a = CopybookRecords.account(Files.readAllLines(DATA.resolve("acctdata.txt")).get(0));
        assertThat(a.getAcctId()).isEqualTo(1L);
        assertThat(a.getActiveStatus()).isEqualTo("Y");
        assertThat(a.getCurrBal()).isEqualByComparingTo("194.00");
        assertThat(a.getCreditLimit()).isEqualByComparingTo("2020.00");
        assertThat(a.getCashCreditLimit()).isEqualByComparingTo("1020.00");
        assertThat(a.getOpenDate()).isEqualTo(LocalDate.of(2014, 11, 20));
        assertThat(a.getExpirationDate()).isEqualTo(LocalDate.of(2025, 5, 20));
        // Sample data quirk: the group id sits in the ACCT-ADDR-ZIP slot, so ACCT-GROUP-ID is blank (INTCALC falls back to DEFAULT).
        assertThat(a.getAddrZip()).isEqualTo("A000000000");
        assertThat(a.getGroupId()).isEmpty();
    }

    @Test
    void parsesFirstCustomer() throws Exception {
        Customer c = CopybookRecords.customer(Files.readAllLines(DATA.resolve("custdata.txt")).get(0));
        assertThat(c.getCustId()).isEqualTo(1L);
        assertThat(c.getFirstName()).isEqualTo("Immanuel");
        assertThat(c.getLastName()).isEqualTo("Kessler");
        assertThat(c.getAddrStateCd()).isEqualTo("NC");
        assertThat(c.getAddrCountryCd()).isEqualTo("USA");
        assertThat(c.getSsn()).isEqualTo("020973888");
        assertThat(c.getDob()).isEqualTo(LocalDate.of(1961, 6, 8));
        assertThat(c.getFicoCreditScore()).isEqualTo(274);
    }

    @Test
    void parsesDailyTransactionAndDisclosureGroup() throws Exception {
        DailyTransaction t = CopybookRecords.dailyTransaction(Files.readAllLines(DATA.resolve("dailytran.txt")).get(1), 1);
        assertThat(t.getTranId()).isEqualTo("0000000001774260");
        assertThat(t.getTypeCd()).isEqualTo("03");
        assertThat(t.getCatCd()).isEqualTo(1);
        assertThat(t.getAmount()).isEqualByComparingTo("-919.00");
        assertThat(t.getCardNum()).isEqualTo("0927987108636232");
        assertThat(t.getOrigTs()).isEqualTo(LocalDateTime.of(2022, 6, 10, 19, 27, 53));

        DisclosureGroup g = CopybookRecords.disclosureGroup(Files.readAllLines(DATA.resolve("discgrp.txt")).get(0));
        assertThat(g.getId()).isEqualTo("A000000000010001");
        assertThat(g.getIntRate()).isEqualByComparingTo("15.00");
    }
}
