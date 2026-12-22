package com.carddemo.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;

import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class TransactionBillPayIT extends AbstractApiIT {

    @Autowired
    private TransactionRepository transactions;

    private static Map<String, String> tran() {
        Map<String, String> t = new HashMap<>();
        t.put("acctId", "1");
        t.put("typeCd", "01");
        t.put("catCd", "1");
        t.put("source", "POS TERM");
        t.put("description", "Coffee");
        t.put("amount", "-00000012.50");
        t.put("origDate", "2024-02-29");
        t.put("procDate", "2024-03-01");
        t.put("merchantId", "123456789");
        t.put("merchantName", "Cafe");
        t.put("merchantCity", "Seattle");
        t.put("merchantZip", "98101");
        t.put("confirm", "Y");
        return t;
    }

    @Test
    void addsTransactionWithNextTranId() {
        asUser().body(tran()).post("/api/transactions").then().statusCode(201)
                .body("tranId", equalTo("0000000000000001"))
                .body("message", equalTo("Transaction added successfully.  Your Tran ID is 0000000000000001."));
        asUser().body(tran()).post("/api/transactions").then().statusCode(201)
                .body("tranId", equalTo("0000000000000002"));
        asUser().get("/api/transactions/2").then().statusCode(200)
                .body("amount", equalTo(-12.5f)).body("description", equalTo("Coffee"));
        asUser().get("/api/transactions").then().statusCode(200).body("content", hasSize(2));
    }

    @Test
    void nextTranIdIgnoresInterestTranIds() {
        transactions.save(Transaction.builder().tranId("2022-07-18000050").typeCd("01").catCd(5)
                .description("Int. for a/c 00000000050").amount(new BigDecimal("18.77")).build());
        asUser().body(tran()).post("/api/transactions").then().statusCode(201)
                .body("tranId", equalTo("0000000000000001"));
    }

    @Test
    void transactionValidationMessages() {
        Map<String, String> t = tran();
        t.put("amount", "12.50");
        asUser().body(t).post("/api/transactions").then().statusCode(400)
                .body("message", equalTo("Amount should be in format -99999999.99"));
        t = tran();
        t.put("origDate", "2023-02-29");
        asUser().body(t).post("/api/transactions").then().statusCode(400)
                .body("message", equalTo("Orig Date - Not a valid date..."));
        t = tran();
        t.remove("acctId");
        asUser().body(t).post("/api/transactions").then().statusCode(400)
                .body("message", equalTo("Account or Card Number must be entered..."));
        t = tran();
        t.put("confirm", "");
        asUser().body(t).post("/api/transactions").then().statusCode(400)
                .body("message", equalTo("Confirm to add this transaction..."));
    }

    @Test
    void billPaymentPaysFullBalance() {
        asUser().get("/api/billpayment/1").then().statusCode(200).body("currBal", equalTo(194.00f));
        asUser().body(Map.of("acctId", "1")).post("/api/billpayment").then().statusCode(400)
                .body("message", equalTo("Confirm to make a bill payment..."));
        String tranId = asUser().body(Map.of("acctId", "1", "confirm", "Y")).post("/api/billpayment").then()
                .statusCode(200).body("amount", equalTo(194.00f)).body("currBal", equalTo(0.0f))
                .body("message", startsWith("Payment successful.  Your Transaction ID is ")).extract().path("tranId");
        asUser().get("/api/transactions/" + tranId).then().statusCode(200)
                .body("typeCd", equalTo("02")).body("catCd", equalTo(2))
                .body("description", equalTo("BILL PAYMENT - ONLINE")).body("merchantId", equalTo(999999999));
        asUser().get("/api/accounts/1").then().body("account.currBal", equalTo(0.0f));
        asUser().body(Map.of("acctId", "1", "confirm", "Y")).post("/api/billpayment").then().statusCode(400)
                .body("message", equalTo("You have nothing to pay..."));
    }
}
