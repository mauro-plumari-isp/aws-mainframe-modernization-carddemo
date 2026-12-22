package com.carddemo.api;

import static io.restassured.RestAssured.given;

import com.carddemo.migrate.DataMigrationService;
import com.sun.net.httpserver.HttpServer;
import io.restassured.RestAssured;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MongoDBContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(DataMigrationService.class)
public abstract class AbstractApiIT {

    // Singleton container shared by all test classes (and their cached Spring context).
    @ServiceConnection
    static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7.0");

    /** Stand-in for carddemo-batch: echoes the request as a JobExecution. */
    static final HttpServer BATCH_STUB;

    static {
        MONGO.start();
        try {
            BATCH_STUB = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        BATCH_STUB.createContext("/batch", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String path = exchange.getRequestURI().getPath();
            String json = "{\"executionId\":1,\"jobName\":\"" + path.substring(path.lastIndexOf('/') + 1)
                    + "\",\"status\":\"COMPLETED\",\"method\":\"" + exchange.getRequestMethod()
                    + "\",\"query\":\"" + exchange.getRequestURI().getQuery() + "\",\"request\":"
                    + (body.isEmpty() ? "null" : body) + "}";
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        BATCH_STUB.start();
    }

    @DynamicPropertySource
    static void batchUrl(DynamicPropertyRegistry registry) {
        registry.add("carddemo.batch.url", () -> "http://127.0.0.1:" + BATCH_STUB.getAddress().getPort());
    }

    @LocalServerPort
    int port;

    @Autowired
    DataMigrationService migration;

    @BeforeEach
    void seed() {
        RestAssured.port = port;
        migration.migrate(Path.of("../../app/data/ASCII"), false);
    }

    protected static String token(String userId) {
        return given().contentType(ContentType.JSON)
                .body("{\"userId\":\"" + userId + "\",\"password\":\"PASSWORD\"}")
                .post("/api/auth/signon").then().statusCode(200).extract().path("token");
    }

    protected static RequestSpecification asUser() {
        return given().contentType(ContentType.JSON).auth().oauth2(token("USER0001"));
    }

    protected static RequestSpecification asAdmin() {
        return given().contentType(ContentType.JSON).auth().oauth2(token("ADMIN001"));
    }
}
