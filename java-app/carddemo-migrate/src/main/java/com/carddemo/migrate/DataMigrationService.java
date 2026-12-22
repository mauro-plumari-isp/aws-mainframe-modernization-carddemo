package com.carddemo.migrate;

import com.carddemo.domain.copybook.CopybookRecords;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Card;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.DailyTransaction;
import com.carddemo.domain.model.DisclosureGroup;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategory;
import com.carddemo.domain.model.TransactionCategoryBalance;
import com.carddemo.domain.model.TransactionType;
import com.carddemo.domain.model.User;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.IndexOperations;
import org.springframework.data.mongodb.core.index.IndexResolver;
import org.springframework.data.mongodb.core.index.MongoPersistentEntityIndexResolver;
import org.springframework.data.mongodb.core.mapping.MongoMappingContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Equivalent of the IDCAMS REPRO steps of ACCTFILE, CARDFILE, CUSTFILE, XREFFILE, TCATBALF, DISCGRP,
 * TRANTYPE, TRANCATG and DUSRSECJ: drops each collection and reloads it from the ASCII datasets.
 */
@Service
public class DataMigrationService {

    private static final Logger log = LoggerFactory.getLogger(DataMigrationService.class);

    private final MongoTemplate mongo;
    private final MongoMappingContext mappingContext;
    private final PasswordEncoder passwordEncoder;

    public DataMigrationService(MongoTemplate mongo, MongoMappingContext mappingContext, PasswordEncoder passwordEncoder) {
        this.mongo = mongo;
        this.mappingContext = mappingContext;
        this.passwordEncoder = passwordEncoder;
    }

    public Map<String, Integer> migrate(Path dataDir, boolean loadInitialTransactions) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        counts.put("accounts", load(Account.class, read(dataDir.resolve("acctdata.txt")), CopybookRecords::account));
        counts.put("customers", load(Customer.class, read(dataDir.resolve("custdata.txt")), CopybookRecords::customer));
        counts.put("cards", load(Card.class, read(dataDir.resolve("carddata.txt")), CopybookRecords::card));
        counts.put("card_xref", load(CardXref.class, read(dataDir.resolve("cardxref.txt")), CopybookRecords::cardXref));
        counts.put("transaction_types",
                load(TransactionType.class, read(dataDir.resolve("trantype.txt")), CopybookRecords::transactionType));
        counts.put("transaction_categories",
                load(TransactionCategory.class, read(dataDir.resolve("trancatg.txt")), CopybookRecords::transactionCategory));
        counts.put("transaction_category_balances", load(TransactionCategoryBalance.class,
                read(dataDir.resolve("tcatbal.txt")), CopybookRecords::categoryBalance));
        counts.put("disclosure_groups",
                load(DisclosureGroup.class, read(dataDir.resolve("discgrp.txt")), CopybookRecords::disclosureGroup));

        List<String> daily = read(dataDir.resolve("dailytran.txt"));
        List<DailyTransaction> dailyDocs = new ArrayList<>();
        for (int i = 0; i < daily.size(); i++) {
            dailyDocs.add(CopybookRecords.dailyTransaction(daily.get(i), i + 1));
        }
        counts.put("daily_transactions", replace(DailyTransaction.class, dailyDocs));
        counts.put("transactions", loadInitialTransactions
                ? load(Transaction.class, daily, CopybookRecords::transaction)
                : replace(Transaction.class, List.of()));
        counts.put("users", load(User.class, readUsers(dataDir), line -> {
            User u = CopybookRecords.user(line);
            u.setPasswordHash(passwordEncoder.encode(u.getPasswordHash().toUpperCase(Locale.ROOT)));
            return u;
        }));
        counts.forEach((k, v) -> log.info("Loaded {} documents into {}", v, k));
        return counts;
    }

    private <T> int load(Class<T> type, List<String> lines, Function<String, T> decoder) {
        return replace(type, lines.stream().map(decoder).toList());
    }

    private <T> int replace(Class<T> type, List<T> docs) {
        mongo.dropCollection(type);
        mongo.createCollection(type);
        IndexOperations indexOps = mongo.indexOps(type);
        IndexResolver resolver = new MongoPersistentEntityIndexResolver(mappingContext);
        resolver.resolveIndexFor(type).forEach(indexOps::ensureIndex);
        if (!docs.isEmpty()) {
            mongo.insert(docs, type);
        }
        return docs.size();
    }

    private static List<String> read(Path file) {
        try {
            return Files.readAllLines(file, StandardCharsets.US_ASCII).stream()
                    .map(l -> l.replace("\r", ""))
                    .filter(l -> !l.isBlank())
                    .toList();
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + file, e);
        }
    }

    /** USRSEC has no dataset in app/data: it is created inline by DUSRSECJ.jcl, bundled here as usrsec.txt. */
    private static List<String> readUsers(Path dataDir) {
        Path override = dataDir.resolve("usrsec.txt");
        if (Files.exists(override)) {
            return read(override);
        }
        try (InputStream in = new ClassPathResource("usrsec.txt").getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.US_ASCII).lines()
                    .filter(l -> !l.isBlank())
                    .toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
