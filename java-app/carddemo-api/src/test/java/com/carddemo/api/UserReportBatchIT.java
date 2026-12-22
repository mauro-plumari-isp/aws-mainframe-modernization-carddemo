package com.carddemo.api;

import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;

import java.util.Map;
import org.junit.jupiter.api.Test;

class UserReportBatchIT extends AbstractApiIT {

    @Test
    void userCrud() {
        asAdmin().get("/api/users").then().statusCode(200).body("content", hasSize(10));
        asAdmin().body(Map.of("userId", "", "firstName", "A", "lastName", "B", "password", "x", "userType", "U"))
                .post("/api/users").then().statusCode(400).body("message", equalTo("User ID can NOT be empty..."));
        asAdmin().body(Map.of("userId", "user0006", "firstName", "Ann", "lastName", "Lee", "password", "secret",
                        "userType", "U"))
                .post("/api/users").then().statusCode(201).body("message", equalTo("User USER0006 has been added ..."));
        asAdmin().body(Map.of("userId", "USER0006", "firstName", "Ann", "lastName", "Lee", "password", "secret",
                        "userType", "U"))
                .post("/api/users").then().statusCode(409).body("message", equalTo("User ID already exist..."));
        io.restassured.RestAssured.given().contentType("application/json")
                .body("{\"userId\":\"USER0006\",\"password\":\"SECRET\"}")
                .post("/api/auth/signon").then().statusCode(200);
        asAdmin().body(Map.of("firstName", "Ann", "lastName", "Lee", "userType", "U"))
                .put("/api/users/USER0006").then().statusCode(400).body("message", equalTo("Please modify to update ..."));
        asAdmin().body(Map.of("firstName", "Anna", "lastName", "Lee", "userType", "A"))
                .put("/api/users/USER0006").then().statusCode(200)
                .body("message", equalTo("User USER0006 has been updated ...")).body("userType", equalTo("A"));
        asAdmin().delete("/api/users/USER0006").then().statusCode(200)
                .body("message", equalTo("User USER0006 has been deleted ..."));
        asAdmin().get("/api/users/USER0006").then().statusCode(404).body("message", equalTo("User ID NOT found..."));
    }

    @Test
    void reportSubmitsTranreptJob() {
        asUser().body(Map.of("reportType", "CUSTOM", "startDate", "2022-01-01", "endDate", "2022-13-01", "confirm", "Y"))
                .post("/api/reports").then().statusCode(400).body("message", equalTo("End Date - Not a valid Month..."));
        asUser().body(Map.of("reportType", "CUSTOM", "startDate", "2022-01-01", "endDate", "2022-12-31", "confirm", "Y"))
                .post("/api/reports").then().statusCode(200)
                .body("jobName", equalTo("TRANREPT"))
                .body("request.parameters.startDate", equalTo("2022-01-01"))
                .body("request.parameters.endDate", equalTo("2022-12-31"))
                .body("message", equalTo("Custom report submitted for printing ..."));
    }

    @Test
    void batchProxyIsAdminOnlyAndForwards() {
        asUser().body("{}").post("/api/batch/jobs/POSTTRAN").then().statusCode(403);
        asAdmin().body("{\"parameters\":{}}").post("/api/batch/jobs/POSTTRAN").then().statusCode(200)
                .body("jobName", equalTo("POSTTRAN")).body("method", equalTo("POST"));
        asAdmin().get("/api/batch/jobs/executions?jobName=INTCALC").then().statusCode(200)
                .body("query", equalTo("jobName=INTCALC"));
    }
}
