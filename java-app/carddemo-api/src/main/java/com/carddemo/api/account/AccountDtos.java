package com.carddemo.api.account;

import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Customer;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class AccountDtos {

    private AccountDtos() {
    }

    public record AccountData(Long acctId, String activeStatus, BigDecimal currBal, BigDecimal creditLimit,
                              BigDecimal cashCreditLimit, LocalDate openDate, LocalDate expirationDate,
                              LocalDate reissueDate, BigDecimal currCycCredit, BigDecimal currCycDebit,
                              String addrZip, String groupId) {
        static AccountData of(Account a) {
            return new AccountData(a.getAcctId(), a.getActiveStatus(), a.getCurrBal(), a.getCreditLimit(),
                    a.getCashCreditLimit(), a.getOpenDate(), a.getExpirationDate(), a.getReissueDate(),
                    a.getCurrCycCredit(), a.getCurrCycDebit(), a.getAddrZip(), a.getGroupId());
        }
    }

    public record CustomerData(Long custId, String firstName, String middleName, String lastName,
                               String addrLine1, String addrLine2, String addrLine3, String addrStateCd,
                               String addrCountryCd, String addrZip, String phoneNum1, String phoneNum2,
                               String ssn, String govtIssuedId, LocalDate dob, String eftAccountId,
                               String priCardHolderInd, Integer ficoCreditScore) {
        static CustomerData of(Customer c) {
            return new CustomerData(c.getCustId(), c.getFirstName(), c.getMiddleName(), c.getLastName(),
                    c.getAddrLine1(), c.getAddrLine2(), c.getAddrLine3(), c.getAddrStateCd(), c.getAddrCountryCd(),
                    c.getAddrZip(), c.getPhoneNum1(), c.getPhoneNum2(), c.getSsn(), c.getGovtIssuedId(),
                    c.getDob(), c.getEftAccountId(), c.getPriCardHolderInd(), c.getFicoCreditScore());
        }
    }

    public record AccountView(AccountData account, CustomerData customer, List<String> cards, String message) {
    }

    /** CACTUPAI input fields, kept as text so the COBOL edits can report the exact screen error. */
    public record AccountUpdate(AccountInput account, CustomerInput customer) {
    }

    public record AccountInput(String activeStatus, String currBal, String creditLimit, String cashCreditLimit,
                               String openDate, String expirationDate, String reissueDate, String currCycCredit,
                               String currCycDebit, String groupId) {
    }

    public record CustomerInput(String firstName, String middleName, String lastName, String addrLine1,
                                String addrLine2, String addrLine3, String addrStateCd, String addrCountryCd,
                                String addrZip, String phoneNum1, String phoneNum2, String ssn, String govtIssuedId,
                                String dob, String eftAccountId, String priCardHolderInd, String ficoCreditScore) {
    }
}
