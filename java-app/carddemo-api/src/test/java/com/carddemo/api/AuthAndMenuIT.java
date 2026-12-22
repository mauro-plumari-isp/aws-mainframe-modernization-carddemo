package com.carddemo.api;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.notNullValue;

import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

class AuthAndMenuIT extends AbstractApiIT {

    @Test
    void signonIsCaseInsensitiveAndReturnsJwt() {
        given().contentType(ContentType.JSON).body("{\"userId\":\"admin001\",\"password\":\"password\"}")
                .post("/api/auth/signon").then().statusCode(200)
                .body("token", notNullValue()).body("userType", equalTo("A")).body("userId", equalTo("ADMIN001"));
    }

    @Test
    void signonErrorsUseCobolMessages() {
        given().contentType(ContentType.JSON).body("{\"userId\":\"\",\"password\":\"x\"}")
                .post("/api/auth/signon").then().statusCode(400)
                .body("message", equalTo("Please enter User ID ...")).body("field", equalTo("userId"));
        given().contentType(ContentType.JSON).body("{\"userId\":\"USER0001\"}")
                .post("/api/auth/signon").then().statusCode(400).body("message", equalTo("Please enter Password ..."));
        given().contentType(ContentType.JSON).body("{\"userId\":\"NOBODY\",\"password\":\"PASSWORD\"}")
                .post("/api/auth/signon").then().statusCode(401).body("message", equalTo("User not found. Try again ..."));
        given().contentType(ContentType.JSON).body("{\"userId\":\"USER0001\",\"password\":\"WRONG\"}")
                .post("/api/auth/signon").then().statusCode(401).body("message", equalTo("Wrong Password. Try again ..."));
    }

    @Test
    void menusDependOnUserType() {
        asUser().get("/api/menu").then().statusCode(200)
                .body("userType", equalTo("U")).body("options.program", hasItem("COBIL00C"));
        asAdmin().get("/api/menu").then().statusCode(200)
                .body("userType", equalTo("A")).body("options.program", hasItem("COUSR01C"));
    }

    @Test
    void protectedEndpointsRequireTokenAndAdminRole() {
        given().get("/api/accounts/1").then().statusCode(401);
        asUser().get("/api/users").then().statusCode(403)
                .body("message", equalTo("No access - Admin Only option... "));
    }
}
