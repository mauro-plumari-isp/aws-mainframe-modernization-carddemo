package com.carddemo.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;

import io.restassured.path.json.JsonPath;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AccountCardIT extends AbstractApiIT {

    @Test
    void viewsAccountWithCustomerAndCards() {
        asUser().get("/api/accounts/00000000001").then().statusCode(200)
                .body("account.acctId", equalTo(1))
                .body("account.currBal", equalTo(194.00f))
                .body("account.creditLimit", equalTo(2020.00f))
                .body("customer.ssn", equalTo("020973888"))
                .body("cards", hasSize(1));
    }

    @Test
    void accountLookupErrors() {
        asUser().get("/api/accounts/abc").then().statusCode(400)
                .body("message", equalTo("Account number must be a non zero 11 digit number"));
        asUser().get("/api/accounts/99999999999").then().statusCode(404)
                .body("message", equalTo("Did not find this account in account card xref file"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void updatesAccountWithCobolEdits() {
        JsonPath view = asUser().get("/api/accounts/1").then().statusCode(200).extract().jsonPath();
        Map<String, Object> account = new java.util.HashMap<>(view.getMap("account"));
        Map<String, Object> customer = new java.util.HashMap<>(view.getMap("customer"));
        account.replaceAll((k, v) -> v == null ? null : v.toString());
        customer.replaceAll((k, v) -> v == null ? null : v.toString());
        customer.put("addrStateCd", "NY");
        customer.put("addrZip", "10001");
        customer.put("phoneNum1", "(212)555-0101");
        customer.put("phoneNum2", "(212)555-0102");
        customer.put("ficoCreditScore", "900");

        asUser().body(Map.of("account", account, "customer", customer)).put("/api/accounts/1").then()
                .statusCode(400).body("message", equalTo("FICO Score: should be between 300 and 850"))
                .body("field", equalTo("ficoCreditScore"));

        customer.put("ficoCreditScore", "700");
        account.put("creditLimit", "abc");
        asUser().body(Map.of("account", account, "customer", customer)).put("/api/accounts/1").then()
                .statusCode(400).body("message", equalTo("Credit Limit is not valid"));

        account.put("creditLimit", "5,000.00");
        asUser().body(Map.of("account", account, "customer", customer)).put("/api/accounts/1").then()
                .statusCode(200).body("message", equalTo("Changes committed to database"))
                .body("account.creditLimit", equalTo(5000.00f))
                .body("customer.ficoCreditScore", equalTo(700));

        asUser().body(Map.of("account", account, "customer", customer)).put("/api/accounts/1").then()
                .statusCode(400).body("message", equalTo("No change detected with respect to values fetched."));
    }

    @Test
    void listsCardsSevenPerPage() {
        asUser().get("/api/cards").then().statusCode(200)
                .body("content", hasSize(7)).body("hasNext", equalTo(true)).body("hasPrev", equalTo(false));
        asUser().get("/api/cards?page=7").then().statusCode(200)
                .body("content", hasSize(1)).body("hasNext", equalTo(false)).body("hasPrev", equalTo(true));
        asUser().get("/api/cards?acctId=12x").then().statusCode(400)
                .body("message", equalTo("ACCOUNT FILTER,IF SUPPLIED MUST BE A 11 DIGIT NUMBER"));
    }

    @Test
    void viewsAndUpdatesCard() {
        String cardNum = asUser().get("/api/accounts/1").then().extract().path("cards[0]");
        asUser().get("/api/cards/" + cardNum + "?acctId=1").then().statusCode(200)
                .body("acctId", equalTo(1));
        asUser().body(Map.of("acctId", "1", "embossedName", "John 3 Doe", "activeStatus", "Y",
                        "expiryMonth", "12", "expiryYear", "2030"))
                .put("/api/cards/" + cardNum).then().statusCode(400)
                .body("message", equalTo("Card name can only contain alphabets and spaces"));
        asUser().body(Map.of("acctId", "1", "embossedName", "John Doe", "activeStatus", "Y",
                        "expiryMonth", "13", "expiryYear", "2030"))
                .put("/api/cards/" + cardNum).then().statusCode(400)
                .body("message", equalTo("Card expiry month must be between 1 and 12"));
        asUser().body(Map.of("acctId", "1", "embossedName", "John Doe", "activeStatus", "N",
                        "expiryMonth", "12", "expiryYear", "2030"))
                .put("/api/cards/" + cardNum).then().statusCode(200)
                .body("message", equalTo("Changes committed to database"))
                .body("activeStatus", equalTo("N")).body("embossedName", equalTo("John Doe"));
    }
}
