package com.carddemo.domain.copybook;

import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Card;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.DailyTransaction;
import com.carddemo.domain.model.DisclosureGroup;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategory;
import com.carddemo.domain.model.TransactionCategoryBalance;
import com.carddemo.domain.model.TransactionType;
import com.carddemo.domain.model.User;

/** Decoders for the fixed-width ASCII records in app/data/ASCII, one per copybook in app/cpy. */
public final class CopybookRecords {

    public static final int ACCOUNT_LEN = 300;
    public static final int CARD_LEN = 150;
    public static final int XREF_LEN = 50;
    public static final int CUSTOMER_LEN = 500;
    public static final int TRAN_LEN = 350;
    public static final int TCATBAL_LEN = 50;
    public static final int DISCGRP_LEN = 50;
    public static final int TRANTYPE_LEN = 60;
    public static final int TRANCATG_LEN = 60;
    public static final int USRSEC_LEN = 80;

    private CopybookRecords() {
    }

    /** CVACT01Y. */
    public static Account account(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, ACCOUNT_LEN);
        return Account.builder()
                .acctId(r.number(11))
                .activeStatus(r.alpha(1))
                .currBal(r.signed(10, 2))
                .creditLimit(r.signed(10, 2))
                .cashCreditLimit(r.signed(10, 2))
                .openDate(r.date())
                .expirationDate(r.date())
                .reissueDate(r.date())
                .currCycCredit(r.signed(10, 2))
                .currCycDebit(r.signed(10, 2))
                .addrZip(r.alpha(10))
                .groupId(r.alpha(10))
                .build();
    }

    /** CVACT02Y. */
    public static Card card(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, CARD_LEN);
        return Card.builder()
                .cardNum(r.alpha(16))
                .acctId(r.number(11))
                .cvvCd((int) r.number(3))
                .embossedName(r.alpha(50))
                .expirationDate(r.date())
                .activeStatus(r.alpha(1))
                .build();
    }

    /** CVACT03Y. */
    public static CardXref cardXref(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, XREF_LEN);
        return CardXref.builder()
                .cardNum(r.alpha(16))
                .custId(r.number(9))
                .acctId(r.number(11))
                .build();
    }

    /** CVCUS01Y. */
    public static Customer customer(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, CUSTOMER_LEN);
        return Customer.builder()
                .custId(r.number(9))
                .firstName(r.alpha(25))
                .middleName(r.alpha(25))
                .lastName(r.alpha(25))
                .addrLine1(r.alpha(50))
                .addrLine2(r.alpha(50))
                .addrLine3(r.alpha(50))
                .addrStateCd(r.alpha(2))
                .addrCountryCd(r.alpha(3))
                .addrZip(r.alpha(10))
                .phoneNum1(r.alpha(15))
                .phoneNum2(r.alpha(15))
                .ssn(r.raw(9))
                .govtIssuedId(r.alpha(20))
                .dob(r.date())
                .eftAccountId(r.alpha(10))
                .priCardHolderInd(r.alpha(1))
                .ficoCreditScore((int) r.number(3))
                .build();
    }

    /** CVTRA05Y. */
    public static Transaction transaction(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, TRAN_LEN);
        return Transaction.builder()
                .tranId(r.alpha(16))
                .typeCd(r.alpha(2))
                .catCd((int) r.number(4))
                .source(r.alpha(10))
                .description(r.alpha(100))
                .amount(r.signed(9, 2))
                .merchantId(r.number(9))
                .merchantName(r.alpha(50))
                .merchantCity(r.alpha(50))
                .merchantZip(r.alpha(10))
                .cardNum(r.alpha(16))
                .origTs(r.timestamp())
                .procTs(r.timestamp())
                .build();
    }

    /** CVTRA06Y (same layout as CVTRA05Y). */
    public static DailyTransaction dailyTransaction(String line, int seq) {
        Transaction t = transaction(line);
        return DailyTransaction.builder()
                .tranId(t.getTranId())
                .typeCd(t.getTypeCd())
                .catCd(t.getCatCd())
                .source(t.getSource())
                .description(t.getDescription())
                .amount(t.getAmount())
                .merchantId(t.getMerchantId())
                .merchantName(t.getMerchantName())
                .merchantCity(t.getMerchantCity())
                .merchantZip(t.getMerchantZip())
                .cardNum(t.getCardNum())
                .origTs(t.getOrigTs())
                .procTs(t.getProcTs())
                .seq(seq)
                .status(DailyTransaction.PENDING)
                .build();
    }

    /** CVTRA01Y. */
    public static TransactionCategoryBalance categoryBalance(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, TCATBAL_LEN);
        long acctId = r.number(11);
        String typeCd = r.alpha(2);
        int catCd = (int) r.number(4);
        return TransactionCategoryBalance.builder()
                .id(TransactionCategoryBalance.key(acctId, typeCd, catCd))
                .acctId(acctId)
                .typeCd(typeCd)
                .catCd(catCd)
                .balance(r.signed(9, 2))
                .build();
    }

    /** CVTRA02Y. */
    public static DisclosureGroup disclosureGroup(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, DISCGRP_LEN);
        String groupId = r.alpha(10);
        String typeCd = r.alpha(2);
        int catCd = (int) r.number(4);
        return DisclosureGroup.builder()
                .id(DisclosureGroup.key(groupId, typeCd, catCd))
                .acctGroupId(groupId)
                .tranTypeCd(typeCd)
                .tranCatCd(catCd)
                .intRate(r.signed(4, 2))
                .build();
    }

    /** CVTRA03Y. */
    public static TransactionType transactionType(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, TRANTYPE_LEN);
        return TransactionType.builder().typeCd(r.alpha(2)).description(r.alpha(50)).build();
    }

    /** CVTRA04Y. */
    public static TransactionCategory transactionCategory(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, TRANCATG_LEN);
        String typeCd = r.alpha(2);
        int catCd = (int) r.number(4);
        return TransactionCategory.builder()
                .id(TransactionCategory.key(typeCd, catCd))
                .typeCd(typeCd)
                .catCd(catCd)
                .description(r.alpha(50))
                .build();
    }

    /** CSUSR01Y; returns the clear-text password in {@code passwordHash} for the caller to hash. */
    public static User user(String line) {
        FixedWidthRecord r = new FixedWidthRecord(line, USRSEC_LEN);
        return User.builder()
                .userId(r.alpha(8))
                .firstName(r.alpha(20))
                .lastName(r.alpha(20))
                .passwordHash(r.alpha(8))
                .userType(r.alpha(1))
                .build();
    }
}
