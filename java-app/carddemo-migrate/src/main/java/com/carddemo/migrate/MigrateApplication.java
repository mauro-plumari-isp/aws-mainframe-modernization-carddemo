package com.carddemo.migrate;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;

@SpringBootApplication(scanBasePackages = "com.carddemo")
@EnableMongoRepositories(basePackages = "com.carddemo.domain.repository")
public class MigrateApplication {

    public static void main(String[] args) {
        System.exit(SpringApplication.exit(SpringApplication.run(MigrateApplication.class, args)));
    }
}
