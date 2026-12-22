package com.carddemo.api.card;

import static com.carddemo.api.cobol.CobolEdits.isBlank;
import static com.carddemo.api.cobol.CobolEdits.isNumeric;

import com.carddemo.api.web.ApiException;
import com.carddemo.api.web.PageResponse;
import com.carddemo.domain.model.Card;
import com.carddemo.domain.repository.CardRepository;
import java.time.LocalDate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** COCRDLIC (list), COCRDSLC (view), COCRDUPC (update). */
@RestController
@RequestMapping("/api/cards")
public class CardController {

    static final String ACCT_FILTER = "ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER";
    static final String CARD_FILTER = "CARD ID FILTER,IF SUPPLIED MUST BE A 16 DIGIT NUMBER";
    static final String NOT_FOUND = "Did not find cards for this search condition";

    public record CardSummary(String cardNum, Long acctId, String activeStatus, String embossedName,
                              LocalDate expirationDate) {
        static CardSummary of(Card c) {
            return new CardSummary(c.getCardNum(), c.getAcctId(), c.getActiveStatus(), c.getEmbossedName(),
                    c.getExpirationDate());
        }
    }

    public record CardDetail(String cardNum, Long acctId, Integer cvvCd, String embossedName,
                             LocalDate expirationDate, String activeStatus, String message) {
        static CardDetail of(Card c, String message) {
            return new CardDetail(c.getCardNum(), c.getAcctId(), c.getCvvCd(), c.getEmbossedName(),
                    c.getExpirationDate(), c.getActiveStatus(), message);
        }
    }

    public record CardUpdate(String acctId, String embossedName, String activeStatus, String expiryMonth,
                             String expiryYear) {
    }

    private final CardRepository cards;

    public CardController(CardRepository cards) {
        this.cards = cards;
    }

    private static Long acctFilter(String acctId) {
        if (isBlank(acctId)) {
            return null;
        }
        String v = acctId.trim();
        if (v.length() > 11 || !isNumeric(v) || Long.parseLong(v) == 0) {
            throw ApiException.badRequest(ACCT_FILTER, "acctId");
        }
        return Long.parseLong(v);
    }

    private static String cardFilter(String cardNum) {
        if (isBlank(cardNum)) {
            return null;
        }
        String v = cardNum.trim();
        if (v.length() != 16 || !isNumeric(v) || Long.parseLong(v) == 0) {
            throw ApiException.badRequest(CARD_FILTER, "cardNum");
        }
        return v;
    }

    @GetMapping
    public PageResponse<CardSummary> list(@RequestParam(required = false) String acctId,
                                          @RequestParam(required = false) String cardNum,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "7") int size) {
        Long acct = acctFilter(acctId);
        String card = cardFilter(cardNum);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.max(size, 1), Sort.by("cardNum"));
        Page<Card> result;
        if (card != null) {
            result = cards.findById(card)
                    .filter(c -> acct == null || acct.equals(c.getAcctId()))
                    .map(c -> (Page<Card>) new org.springframework.data.domain.PageImpl<>(java.util.List.of(c), pageable, 1))
                    .orElse(Page.empty(pageable));
        } else if (acct != null) {
            result = cards.findByAcctId(acct, pageable);
        } else {
            result = cards.findAll(pageable);
        }
        if (result.isEmpty() && page == 0 && (acct != null || card != null)) {
            throw ApiException.notFound(NOT_FOUND, acct != null ? "acctId" : "cardNum");
        }
        return PageResponse.of(result, CardSummary::of);
    }

    private Card find(String cardNum, String acctId) {
        Long acct = acctFilter(acctId);
        String card = cardFilter(cardNum);
        if (card == null) {
            throw ApiException.badRequest("Card number not provided", "cardNum");
        }
        return cards.findById(card)
                .filter(c -> acct == null || acct.equals(c.getAcctId()))
                .orElseThrow(() -> ApiException.notFound(NOT_FOUND, "cardNum"));
    }

    @GetMapping("/{cardNum}")
    public CardDetail view(@PathVariable String cardNum, @RequestParam(required = false) String acctId) {
        return CardDetail.of(find(cardNum, acctId), null);
    }

    @PutMapping("/{cardNum}")
    public CardDetail update(@PathVariable String cardNum, @RequestBody CardUpdate req) {
        if (isBlank(req.acctId())) {
            throw ApiException.badRequest("Account number not provided", "acctId");
        }
        Card card = find(cardNum, req.acctId());
        // 1230-EDIT-NAME .. 1260-EDIT-EXPIRY-YEAR
        if (isBlank(req.embossedName())) {
            throw ApiException.badRequest("Card name not provided", "embossedName");
        }
        if (!req.embossedName().chars().allMatch(ch -> Character.isLetter(ch) || ch == ' ')) {
            throw ApiException.badRequest("Card name can only contain alphabets and spaces", "embossedName");
        }
        if (!"Y".equals(req.activeStatus()) && !"N".equals(req.activeStatus())) {
            throw ApiException.badRequest("Card Active Status must be Y or N", "activeStatus");
        }
        String mm = req.expiryMonth() == null ? "" : req.expiryMonth().trim();
        if (!isNumeric(mm) || Integer.parseInt(mm) < 1 || Integer.parseInt(mm) > 12) {
            throw ApiException.badRequest("Card expiry month must be between 1 and 12", "expiryMonth");
        }
        String yyyy = req.expiryYear() == null ? "" : req.expiryYear().trim();
        if (!isNumeric(yyyy) || Integer.parseInt(yyyy) < 1950 || Integer.parseInt(yyyy) > 2099) {
            throw ApiException.badRequest("Invalid card expiry year", "expiryYear");
        }
        int day = card.getExpirationDate() == null ? 1 : card.getExpirationDate().getDayOfMonth();
        var ym = java.time.YearMonth.of(Integer.parseInt(yyyy), Integer.parseInt(mm));
        LocalDate expiry = ym.atDay(Math.min(day, ym.lengthOfMonth()));
        String name = req.embossedName().trim().toUpperCase(java.util.Locale.ROOT);
        if (name.equalsIgnoreCase(card.getEmbossedName()) && req.activeStatus().equals(card.getActiveStatus())
                && expiry.equals(card.getExpirationDate())) {
            throw ApiException.badRequest("No change detected with respect to values fetched.", null);
        }
        Card saved = cards.save(card.toBuilder().embossedName(req.embossedName().trim())
                .activeStatus(req.activeStatus()).expirationDate(expiry).build());
        return CardDetail.of(saved, "Changes committed to database");
    }
}
