package com.carddemo.api.billpay;

import static com.carddemo.api.cobol.CobolEdits.isBlank;
import static com.carddemo.api.cobol.CobolEdits.isNumeric;

import com.carddemo.api.transaction.TransactionIdGenerator;
import com.carddemo.api.web.ApiException;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** COBIL00C – pay the full current balance of an account. */
@RestController
@RequestMapping("/api/billpayment")
public class BillPaymentController {

    public record BillPayRequest(String acctId, String confirm) {
    }

    public record BillPayResult(String tranId, Long acctId, BigDecimal amount, BigDecimal currBal, String message) {
    }

    private final AccountRepository accounts;
    private final CardXrefRepository xrefs;
    private final TransactionRepository transactions;
    private final TransactionIdGenerator ids;

    public BillPaymentController(AccountRepository accounts, CardXrefRepository xrefs,
                                 TransactionRepository transactions, TransactionIdGenerator ids) {
        this.accounts = accounts;
        this.xrefs = xrefs;
        this.transactions = transactions;
        this.ids = ids;
    }

    private Account read(String acctId) {
        if (isBlank(acctId)) {
            throw ApiException.badRequest("Acct ID can NOT be empty...", "acctId");
        }
        if (!isNumeric(acctId.trim())) {
            throw ApiException.notFound("Account ID NOT found...", "acctId");
        }
        return accounts.findById(Long.parseLong(acctId.trim()))
                .orElseThrow(() -> ApiException.notFound("Account ID NOT found...", "acctId"));
    }

    @GetMapping("/{acctId}")
    public BillPayResult balance(@PathVariable String acctId) {
        Account account = read(acctId);
        return new BillPayResult(null, account.getAcctId(), null, account.getCurrBal(), null);
    }

    @PostMapping
    public BillPayResult pay(@RequestBody BillPayRequest r) {
        Account account = read(r.acctId());
        String confirm = r.confirm() == null ? "" : r.confirm().trim();
        if (!confirm.isEmpty() && !confirm.equalsIgnoreCase("Y") && !confirm.equalsIgnoreCase("N")) {
            throw ApiException.badRequest("Invalid value. Valid values are (Y/N)...", "confirm");
        }
        if (confirm.equalsIgnoreCase("N")) {
            return new BillPayResult(null, account.getAcctId(), null, account.getCurrBal(), "");
        }
        if (account.getCurrBal().signum() <= 0) {
            throw ApiException.badRequest("You have nothing to pay...", "acctId");
        }
        if (confirm.isEmpty()) {
            throw ApiException.badRequest("Confirm to make a bill payment...", "confirm");
        }
        CardXref xref = xrefs.findFirstByAcctId(account.getAcctId())
                .orElseThrow(() -> ApiException.notFound("Account ID NOT found...", "acctId"));
        String tranId = ids.next();
        BigDecimal amount = account.getCurrBal();
        LocalDateTime now = LocalDateTime.now().truncatedTo(ChronoUnit.SECONDS);
        transactions.insert(Transaction.builder()
                .tranId(tranId)
                .typeCd("02")
                .catCd(2)
                .source("POS TERM")
                .description("BILL PAYMENT - ONLINE")
                .amount(amount)
                .cardNum(xref.getCardNum())
                .merchantId(999999999L)
                .merchantName("BILL PAYMENT")
                .merchantCity("N/A")
                .merchantZip("N/A")
                .origTs(now)
                .procTs(now)
                .build());
        Account saved = accounts.save(account.toBuilder().currBal(account.getCurrBal().subtract(amount)).build());
        return new BillPayResult(tranId, saved.getAcctId(), amount, saved.getCurrBal(),
                "Payment successful.  Your Transaction ID is " + tranId + ".");
    }
}
