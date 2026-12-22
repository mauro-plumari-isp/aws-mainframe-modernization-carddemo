package com.carddemo.api.account;

import static com.carddemo.api.cobol.CobolEdits.isBlank;

import com.carddemo.api.account.AccountDtos.AccountData;
import com.carddemo.api.account.AccountDtos.AccountInput;
import com.carddemo.api.account.AccountDtos.AccountUpdate;
import com.carddemo.api.account.AccountDtos.AccountView;
import com.carddemo.api.account.AccountDtos.CustomerData;
import com.carddemo.api.account.AccountDtos.CustomerInput;
import com.carddemo.api.cobol.CobolEdits;
import com.carddemo.api.web.ApiException;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.CustomerRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;

/** COACTVWC (view) and COACTUPC (update). */
@Service
public class AccountService {

    static final String ACCT_INVALID = "Account number must be a non zero 11 digit number";

    private final AccountRepository accounts;
    private final CustomerRepository customers;
    private final CardXrefRepository xrefs;

    public AccountService(AccountRepository accounts, CustomerRepository customers, CardXrefRepository xrefs) {
        this.accounts = accounts;
        this.customers = customers;
        this.xrefs = xrefs;
    }

    /** 1210-EDIT-ACCOUNT. */
    static long parseAcctId(String raw) {
        if (isBlank(raw)) {
            throw ApiException.badRequest("Account number not provided", "acctId");
        }
        String v = raw.trim();
        if (v.length() > 11 || !CobolEdits.isNumeric(v) || Long.parseLong(v) == 0) {
            throw ApiException.badRequest(ACCT_INVALID, "acctId");
        }
        return Long.parseLong(v);
    }

    public AccountView view(String rawAcctId) {
        long acctId = parseAcctId(rawAcctId);
        List<CardXref> xref = xrefs.findByAcctId(acctId);
        if (xref.isEmpty()) {
            throw ApiException.notFound("Did not find this account in account card xref file", "acctId");
        }
        Account account = accounts.findById(acctId)
                .orElseThrow(() -> ApiException.notFound("Did not find this account in account master file", "acctId"));
        Customer customer = customers.findById(xref.get(0).getCustId())
                .orElseThrow(() -> ApiException.notFound("Did not find associated customer in master file", "acctId"));
        return new AccountView(AccountData.of(account), CustomerData.of(customer),
                xref.stream().map(CardXref::getCardNum).sorted().toList(), null);
    }

    public AccountView update(String rawAcctId, AccountUpdate request) {
        AccountView current = view(rawAcctId);
        AccountInput a = request.account();
        CustomerInput c = request.customer();
        if (a == null || c == null) {
            throw ApiException.badRequest("No input received", null);
        }
        CobolEdits e = new CobolEdits();
        // 1200-EDIT-MAP-INPUTS, in screen order; the first failing edit sets the message.
        e.yesNo("activeStatus", "Account Status", a.activeStatus());
        LocalDate openDate = e.date("openDate", "Open Date", a.openDate());
        BigDecimal creditLimit = e.signed9v2("creditLimit", "Credit Limit", a.creditLimit());
        LocalDate expirationDate = e.date("expirationDate", "Expiry Date", a.expirationDate());
        BigDecimal cashCreditLimit = e.signed9v2("cashCreditLimit", "Cash Credit Limit", a.cashCreditLimit());
        LocalDate reissueDate = e.date("reissueDate", "Reissue Date", a.reissueDate());
        BigDecimal currBal = e.signed9v2("currBal", "Current Balance", a.currBal());
        BigDecimal currCycCredit = e.signed9v2("currCycCredit", "Current Cycle Credit Limit", a.currCycCredit());
        BigDecimal currCycDebit = e.signed9v2("currCycDebit", "Current Cycle Debit Limit", a.currCycDebit());
        e.usSsn("ssn", c.ssn());
        LocalDate dob = e.date("dob", "Date of Birth", c.dob());
        e.notInFuture("dob", "Date of Birth", dob);
        e.fico("ficoCreditScore", c.ficoCreditScore());
        e.alphaRequired("firstName", "First Name", c.firstName());
        e.alphaOptional("middleName", "Middle Name", c.middleName());
        e.alphaRequired("lastName", "Last Name", c.lastName());
        e.mandatory("addrLine1", "Address Line 1", c.addrLine1());
        if (e.alphaRequired("addrStateCd", "State", c.addrStateCd())) {
            e.usState("addrStateCd", c.addrStateCd());
        }
        e.numericRequired("addrZip", "Zip", c.addrZip() == null ? null : c.addrZip().trim(), 5);
        e.alphaRequired("addrLine3", "City", c.addrLine3());
        e.alphaRequired("addrCountryCd", "Country", c.addrCountryCd());
        e.usPhone("phoneNum1", "Phone Number 1", c.phoneNum1());
        e.usPhone("phoneNum2", "Phone Number 2", c.phoneNum2());
        e.numericRequired("eftAccountId", "EFT Account Id", c.eftAccountId(), 10);
        e.yesNo("priCardHolderInd", "Primary Card Holder", c.priCardHolderInd());
        if (!e.hasError()) {
            e.usStateZip("addrZip", c.addrStateCd(), c.addrZip());
        }
        e.check();

        Account account = accounts.findById(current.account().acctId()).orElseThrow();
        Customer customer = customers.findById(current.customer().custId()).orElseThrow();
        Account newAccount = account.toBuilder()
                .activeStatus(a.activeStatus())
                .openDate(openDate).expirationDate(expirationDate).reissueDate(reissueDate)
                .creditLimit(creditLimit).cashCreditLimit(cashCreditLimit).currBal(currBal)
                .currCycCredit(currCycCredit).currCycDebit(currCycDebit)
                .groupId(a.groupId() == null ? account.getGroupId() : a.groupId().trim())
                .build();
        Customer newCustomer = customer.toBuilder()
                .firstName(c.firstName().trim()).middleName(trim(c.middleName())).lastName(c.lastName().trim())
                .addrLine1(c.addrLine1().trim()).addrLine2(trim(c.addrLine2())).addrLine3(c.addrLine3().trim())
                .addrStateCd(c.addrStateCd()).addrCountryCd(c.addrCountryCd()).addrZip(c.addrZip().trim())
                .phoneNum1(formatPhone(c.phoneNum1())).phoneNum2(formatPhone(c.phoneNum2()))
                .ssn(c.ssn().replace("-", "").trim()).govtIssuedId(trim(c.govtIssuedId())).dob(dob)
                .eftAccountId(c.eftAccountId().trim()).priCardHolderInd(c.priCardHolderInd())
                .ficoCreditScore(Integer.valueOf(c.ficoCreditScore().trim()))
                .build();

        // 1205-COMPARE-OLD-NEW
        if (sameAccount(account, newAccount) && sameCustomer(customer, newCustomer)) {
            throw ApiException.badRequest("No change detected with respect to values fetched.", null);
        }
        accounts.save(newAccount);
        customers.save(newCustomer);
        AccountView updated = view(rawAcctId);
        return new AccountView(updated.account(), updated.customer(), updated.cards(), "Changes committed to database");
    }

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }

    private static String formatPhone(String value) {
        if (isBlank(value)) {
            return "";
        }
        String digits = value.replaceAll("[^0-9]", "");
        return "(" + digits.substring(0, 3) + ")" + digits.substring(3, 6) + "-" + digits.substring(6, 10);
    }

    private static boolean sameAccount(Account x, Account y) {
        return x.toBuilder().version(null).build().equals(y.toBuilder().version(null).build())
                || (Objects.equals(x.getActiveStatus(), y.getActiveStatus())
                && cmp(x.getCurrBal(), y.getCurrBal()) && cmp(x.getCreditLimit(), y.getCreditLimit())
                && cmp(x.getCashCreditLimit(), y.getCashCreditLimit())
                && Objects.equals(x.getOpenDate(), y.getOpenDate())
                && Objects.equals(x.getExpirationDate(), y.getExpirationDate())
                && Objects.equals(x.getReissueDate(), y.getReissueDate())
                && cmp(x.getCurrCycCredit(), y.getCurrCycCredit()) && cmp(x.getCurrCycDebit(), y.getCurrCycDebit())
                && Objects.equals(x.getGroupId(), y.getGroupId()));
    }

    private static boolean sameCustomer(Customer x, Customer y) {
        return x.toBuilder().version(null).build().equals(y.toBuilder().version(null).build());
    }

    private static boolean cmp(BigDecimal x, BigDecimal y) {
        return x == null ? y == null : y != null && x.compareTo(y) == 0;
    }
}
