package com.carddemo.migrate;

import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "carddemo.migrate.run-on-startup", havingValue = "true", matchIfMissing = true)
class MigrationRunner implements CommandLineRunner {

    private final DataMigrationService service;
    private final Path dataDir;
    private final boolean loadInitialTransactions;

    MigrationRunner(DataMigrationService service,
                    @Value("${carddemo.migrate.data-dir}") String dataDir,
                    @Value("${carddemo.migrate.load-initial-transactions:false}") boolean loadInitialTransactions) {
        this.service = service;
        this.dataDir = Path.of(dataDir);
        this.loadInitialTransactions = loadInitialTransactions;
    }

    @Override
    public void run(String... args) {
        service.migrate(dataDir, loadInitialTransactions);
    }
}

@Configuration
class MigrateConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
