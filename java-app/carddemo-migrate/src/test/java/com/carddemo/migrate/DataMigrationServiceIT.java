package com.carddemo.migrate;

import static org.assertj.core.api.Assertions.assertThat;

import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.User;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CustomerRepository;
import com.carddemo.domain.repository.DailyTransactionRepository;
import com.carddemo.domain.repository.UserRepository;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@SpringBootTest(properties = "carddemo.migrate.run-on-startup=false")
class DataMigrationServiceIT {

    @Container
    @ServiceConnection
    static MongoDBContainer mongo = new MongoDBContainer("mongo:7.0");

    @Autowired DataMigrationService service;
    @Autowired AccountRepository accounts;
    @Autowired CustomerRepository customers;
    @Autowired UserRepository users;
    @Autowired DailyTransactionRepository daily;
    @Autowired MongoTemplate template;
    @Autowired PasswordEncoder encoder;

    @Test
    void loadsAllDatasetsWithIndexes() {
        Map<String, Integer> counts = service.migrate(Path.of("../../app/data/ASCII"), false);

        assertThat(counts).containsEntry("accounts", 50).containsEntry("customers", 50).containsEntry("cards", 50)
                .containsEntry("card_xref", 50).containsEntry("daily_transactions", 300)
                .containsEntry("transaction_category_balances", 50).containsEntry("disclosure_groups", 51)
                .containsEntry("transaction_types", 7).containsEntry("transaction_categories", 18)
                .containsEntry("users", 10).containsEntry("transactions", 0);

        Account a = accounts.findById(1L).orElseThrow();
        assertThat(a.getCurrBal()).isEqualByComparingTo("194.00");
        Customer c = customers.findBySsn("020973888").orElseThrow();
        assertThat(c.getCustId()).isEqualTo(1L);
        User admin = users.findById("ADMIN001").orElseThrow();
        assertThat(admin.isAdmin()).isTrue();
        assertThat(encoder.matches("PASSWORD", admin.getPasswordHash())).isTrue();
        assertThat(daily.countByStatus("PENDING")).isEqualTo(300);

        assertThat(template.indexOps("cards").getIndexInfo()).anyMatch(i -> i.isIndexForFields(java.util.List.of("acctId")));
        assertThat(template.indexOps("customers").getIndexInfo()).anyMatch(i -> i.isIndexForFields(java.util.List.of("ssn")));
        assertThat(template.indexOps("card_xref").getIndexInfo()).anyMatch(i -> i.isIndexForFields(java.util.List.of("acctId")));
        assertThat(template.indexOps("transactions").getIndexInfo()).anyMatch(i -> i.isIndexForFields(java.util.List.of("cardNum")));
    }
}
