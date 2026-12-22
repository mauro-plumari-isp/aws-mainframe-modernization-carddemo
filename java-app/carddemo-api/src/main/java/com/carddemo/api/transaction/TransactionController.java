package com.carddemo.api.transaction;

import static com.carddemo.api.cobol.CobolEdits.isBlank;
import static com.carddemo.api.cobol.CobolEdits.isNumeric;

import com.carddemo.api.cobol.CobolEdits;
import com.carddemo.api.web.ApiException;
import com.carddemo.api.web.PageResponse;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategory;
import com.carddemo.domain.model.TransactionType;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.TransactionCategoryRepository;
import com.carddemo.domain.repository.TransactionRepository;
import com.carddemo.domain.repository.TransactionTypeRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** COTRN00C (list), COTRN01C (view), COTRN02C (add). */
@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    public record TransactionAdd(String acctId, String cardNum, String typeCd, String catCd, String source,
                                 String description, String amount, String origDate, String procDate,
                                 String merchantId, String merchantName, String merchantCity, String merchantZip,
                                 String confirm) {
    }

    public record AddResult(String tranId, String acctId, String cardNum, String message) {
    }

    private final TransactionRepository transactions;
    private final CardXrefRepository xrefs;
    private final TransactionTypeRepository types;
    private final TransactionCategoryRepository categories;
    private final TransactionIdGenerator ids;

    public TransactionController(TransactionRepository transactions, CardXrefRepository xrefs,
                                 TransactionTypeRepository types, TransactionCategoryRepository categories,
                                 TransactionIdGenerator ids) {
        this.transactions = transactions;
        this.xrefs = xrefs;
        this.types = types;
        this.categories = categories;
        this.ids = ids;
    }

    @GetMapping
    public PageResponse<Transaction> list(@RequestParam(required = false) String startTranId,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "10") int size) {
        if (!isBlank(startTranId) && !isNumeric(startTranId.trim())) {
            throw ApiException.badRequest("Tran ID must be Numeric ...", "startTranId");
        }
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.max(size, 1), Sort.by("tranId"));
        var result = isBlank(startTranId)
                ? transactions.findAll(pageable)
                : transactions.findByTranIdGreaterThanEqual(String.format("%016d", Long.parseLong(startTranId.trim())), pageable);
        return PageResponse.of(result, t -> t);
    }

    @GetMapping("/types")
    public List<TransactionType> types() {
        return types.findAll(Sort.by("typeCd"));
    }

    @GetMapping("/categories")
    public List<TransactionCategory> categories() {
        return categories.findAll(Sort.by("typeCd", "catCd"));
    }

    @GetMapping("/{tranId}")
    public Transaction view(@PathVariable String tranId) {
        if (isBlank(tranId)) {
            throw ApiException.badRequest("Tran ID can NOT be empty...", "tranId");
        }
        String key = isNumeric(tranId.trim()) ? String.format("%016d", Long.parseLong(tranId.trim())) : tranId;
        return transactions.findById(key)
                .orElseThrow(() -> ApiException.notFound("Transaction ID NOT found...", "tranId"));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AddResult add(@RequestBody TransactionAdd r) {
        // VALIDATE-INPUT-KEY-FIELDS
        CardXref xref;
        if (!isBlank(r.acctId())) {
            if (!isNumeric(r.acctId().trim())) {
                throw ApiException.badRequest("Account ID must be Numeric...", "acctId");
            }
            xref = xrefs.findFirstByAcctId(Long.parseLong(r.acctId().trim()))
                    .orElseThrow(() -> ApiException.notFound("Account ID NOT found...", "acctId"));
        } else if (!isBlank(r.cardNum())) {
            if (!isNumeric(r.cardNum().trim())) {
                throw ApiException.badRequest("Card Number must be Numeric...", "cardNum");
            }
            xref = xrefs.findById(String.format("%016d", Long.parseLong(r.cardNum().trim())))
                    .orElseThrow(() -> ApiException.notFound("Card Number NOT found...", "cardNum"));
        } else {
            throw ApiException.badRequest("Account or Card Number must be entered...", "acctId");
        }
        // VALIDATE-INPUT-DATA-FIELDS
        required(r.typeCd(), "Type CD can NOT be empty...", "typeCd");
        required(r.catCd(), "Category CD can NOT be empty...", "catCd");
        required(r.source(), "Source can NOT be empty...", "source");
        required(r.description(), "Description can NOT be empty...", "description");
        required(r.amount(), "Amount can NOT be empty...", "amount");
        required(r.origDate(), "Orig Date can NOT be empty...", "origDate");
        required(r.procDate(), "Proc Date can NOT be empty...", "procDate");
        required(r.merchantId(), "Merchant ID can NOT be empty...", "merchantId");
        required(r.merchantName(), "Merchant Name can NOT be empty...", "merchantName");
        required(r.merchantCity(), "Merchant City can NOT be empty...", "merchantCity");
        required(r.merchantZip(), "Merchant Zip can NOT be empty...", "merchantZip");
        if (!isNumeric(r.typeCd().trim())) {
            throw ApiException.badRequest("Type CD must be Numeric...", "typeCd");
        }
        if (!isNumeric(r.catCd().trim())) {
            throw ApiException.badRequest("Category CD must be Numeric...", "catCd");
        }
        String amt = r.amount().trim();
        if (!amt.matches("[+-]\\d{8}\\.\\d{2}")) {
            throw ApiException.badRequest("Amount should be in format -99999999.99", "amount");
        }
        if (!r.origDate().trim().matches("\\d{4}-\\d{2}-\\d{2}")) {
            throw ApiException.badRequest("Orig Date should be in format YYYY-MM-DD", "origDate");
        }
        if (!r.procDate().trim().matches("\\d{4}-\\d{2}-\\d{2}")) {
            throw ApiException.badRequest("Proc Date should be in format YYYY-MM-DD", "procDate");
        }
        BigDecimal amount = new BigDecimal(amt.startsWith("+") ? amt.substring(1) : amt);
        LocalDate orig = CobolEdits.parseIsoDate(r.origDate().trim());
        if (orig == null) {
            throw ApiException.badRequest("Orig Date - Not a valid date...", "origDate");
        }
        LocalDate proc = CobolEdits.parseIsoDate(r.procDate().trim());
        if (proc == null) {
            throw ApiException.badRequest("Proc Date - Not a valid date...", "procDate");
        }
        if (!isNumeric(r.merchantId().trim())) {
            throw ApiException.badRequest("Merchant ID must be Numeric...", "merchantId");
        }
        String confirm = r.confirm() == null ? "" : r.confirm().trim();
        if (confirm.isEmpty() || confirm.equalsIgnoreCase("N")) {
            throw ApiException.badRequest("Confirm to add this transaction...", "confirm");
        }
        if (!confirm.equalsIgnoreCase("Y")) {
            throw ApiException.badRequest("Invalid value. Valid values are (Y/N)...", "confirm");
        }
        // ADD-TRANSACTION
        String tranId = ids.next();
        transactions.insert(Transaction.builder()
                .tranId(tranId)
                .typeCd(String.format("%02d", Integer.parseInt(r.typeCd().trim())))
                .catCd(Integer.valueOf(r.catCd().trim()))
                .source(r.source().trim())
                .description(r.description().trim())
                .amount(amount)
                .cardNum(xref.getCardNum())
                .merchantId(Long.valueOf(r.merchantId().trim()))
                .merchantName(r.merchantName().trim())
                .merchantCity(r.merchantCity().trim())
                .merchantZip(r.merchantZip().trim())
                .origTs(orig.atStartOfDay())
                .procTs(proc.atStartOfDay())
                .build());
        return new AddResult(tranId, String.format("%011d", xref.getAcctId()), xref.getCardNum(),
                "Transaction added successfully.  Your Tran ID is " + tranId + ".");
    }

    private static void required(String value, String message, String field) {
        if (isBlank(value)) {
            throw ApiException.badRequest(message, field);
        }
    }
}
