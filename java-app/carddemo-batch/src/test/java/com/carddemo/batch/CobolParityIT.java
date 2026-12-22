package com.carddemo.batch;

import static org.assertj.core.api.Assertions.assertThat;

import com.carddemo.batch.model.BatchExecutionDoc;
import com.carddemo.batch.model.BatchRejectDoc;
import com.carddemo.batch.model.BatchReportDoc;
import com.carddemo.batch.model.BatchStatementDoc;
import com.carddemo.domain.copybook.CopybookRecords;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategoryBalance;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.TransactionCategoryBalanceRepository;
import com.carddemo.domain.repository.TransactionRepository;
import com.carddemo.migrate.DataMigrationService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * End-to-end parity test comparing Java Spring Batch jobs (POSTTRAN, INTCALC, TRANREPT, CREASTMT)
 * against expected fixtures produced by running the original COBOL programs under GnuCOBOL
 * (see java-app/parity/cobol/README.md).
 */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import({DataMigrationService.class, CobolParityIT.MigrateTestConfig.class})
class CobolParityIT {

    private static final Path ASCII_DATA_DIR = Path.of("../../app/data/ASCII");
    private static final Path FIXTURES_DIR = Path.of("../parity/cobol/fixtures");

    @Container
    static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7.0");

    @DynamicPropertySource
    static void mongoProps(DynamicPropertyRegistry registry) {
        registry.add("spring.data.mongodb.uri", MONGO::getReplicaSetUrl);
    }

    @TestConfiguration
    static class MigrateTestConfig {
        @Bean
        PasswordEncoder passwordEncoder() {
            return new BCryptPasswordEncoder();
        }
    }

    @Autowired
    TestRestTemplate rest;

    @Autowired
    DataMigrationService migrationService;

    @Autowired
    AccountRepository accountRepo;

    @Autowired
    TransactionCategoryBalanceRepository tcatbalRepo;

    @Autowired
    TransactionRepository transactionRepo;

    @Test
    void fullBatchPipelineMatchesCobolFixtures() throws Exception {
        // Seed MongoDB from app/data/ASCII (same initial state as VSAM load in run-cobol-batch.sh)
        migrationService.migrate(ASCII_DATA_DIR, false);

        // =========================================================================
        // 1. POSTTRAN (CBTRN01C + CBTRN02C)
        // =========================================================================
        BatchExecutionDoc postExec = launchJob("POSTTRAN", Map.of());
        assertThat(postExec.getJobName()).isEqualTo("POSTTRAN");
        assertThat(postExec.getStatus()).isEqualTo("COMPLETED");
        assertThat(postExec.getExitCode()).isEqualTo("COMPLETED");
        assertThat(postExec.getSteps()).extracting(BatchExecutionDoc.StepSummary::getStepName)
                .containsExactly("cbtrn01cVerifyStep", "cbtrn02cPostStep");

        // Compare all 50 accounts against posttran_accounts.txt
        Map<Long, Account> expectedPostAccounts = readLines("posttran_accounts.txt").stream()
                .map(CopybookRecords::account)
                .collect(Collectors.toMap(Account::getAcctId, Function.identity()));
        Map<Long, Account> actualPostAccounts = accountRepo.findAll().stream()
                .collect(Collectors.toMap(Account::getAcctId, Function.identity()));
        assertThat(actualPostAccounts.keySet()).isEqualTo(expectedPostAccounts.keySet());
        for (var entry : expectedPostAccounts.entrySet()) {
            Account exp = entry.getValue();
            Account act = actualPostAccounts.get(entry.getKey());
            assertThat(act.getCurrBal()).as("POSTTRAN acct %d currBal", exp.getAcctId())
                    .isEqualByComparingTo(exp.getCurrBal());
            assertThat(act.getCurrCycCredit()).as("POSTTRAN acct %d currCycCredit", exp.getAcctId())
                    .isEqualByComparingTo(exp.getCurrCycCredit());
            assertThat(act.getCurrCycDebit()).as("POSTTRAN acct %d currCycDebit", exp.getAcctId())
                    .isEqualByComparingTo(exp.getCurrCycDebit());
        }

        // Compare all 94 category balances against posttran_tcatbal.txt
        Map<String, TransactionCategoryBalance> expectedTcat = readLines("posttran_tcatbal.txt").stream()
                .map(CopybookRecords::categoryBalance)
                .collect(Collectors.toMap(TransactionCategoryBalance::getId, Function.identity()));
        Map<String, TransactionCategoryBalance> actualTcat = tcatbalRepo.findAll().stream()
                .collect(Collectors.toMap(TransactionCategoryBalance::getId, Function.identity()));
        assertThat(actualTcat.keySet()).isEqualTo(expectedTcat.keySet());
        for (var entry : expectedTcat.entrySet()) {
            assertThat(actualTcat.get(entry.getKey()).getBalance())
                    .as("POSTTRAN tcatbal %s", entry.getKey())
                    .isEqualByComparingTo(entry.getValue().getBalance());
        }

        // Compare all 257 posted transactions against posttran_transactions.txt
        Map<String, Transaction> expectedPostedTrans = readLines("posttran_transactions.txt").stream()
                .map(CopybookRecords::transaction)
                .collect(Collectors.toMap(Transaction::getTranId, Function.identity()));
        Map<String, Transaction> actualPostedTrans = transactionRepo.findAll().stream()
                .collect(Collectors.toMap(Transaction::getTranId, Function.identity()));
        assertThat(actualPostedTrans.keySet()).isEqualTo(expectedPostedTrans.keySet());
        for (var entry : expectedPostedTrans.entrySet()) {
            Transaction exp = entry.getValue();
            Transaction act = actualPostedTrans.get(entry.getKey());
            assertThat(act.getAmount()).as("POSTTRAN tran %s amount", exp.getTranId())
                    .isEqualByComparingTo(exp.getAmount());
            assertThat(act.getCardNum()).isEqualTo(exp.getCardNum());
            assertThat(act.getTypeCd()).isEqualTo(exp.getTypeCd());
            assertThat(act.getCatCd()).isEqualTo(exp.getCatCd());
            assertThat(act.getOrigTs()).isEqualTo(exp.getOrigTs());
        }

        // Compare all 43 rejects against posttran_rejects.txt
        List<String> expectedRejectLines = readLines("posttran_rejects.txt");
        ResponseEntity<List<BatchRejectDoc>> rejectResp = rest.exchange(
                "/batch/rejects?executionId=" + postExec.getExecutionId(),
                HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        assertThat(rejectResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<BatchRejectDoc> actualRejects = rejectResp.getBody();
        assertThat(actualRejects).hasSize(expectedRejectLines.size());
        Map<String, BatchRejectDoc> rejectByTranId = actualRejects.stream()
                .collect(Collectors.toMap(BatchRejectDoc::getTranId, Function.identity()));
        for (String line : expectedRejectLines) {
            String tranId = line.substring(0, 16).trim();
            int reason = Integer.parseInt(line.substring(350, 354).trim());
            String reasonDesc = line.substring(354).trim();
            BatchRejectDoc act = rejectByTranId.get(tranId);
            assertThat(act).as("reject for tranId %s", tranId).isNotNull();
            assertThat(act.getReason()).isEqualTo(reason);
            assertThat(act.getReasonDesc()).isEqualTo(reasonDesc);
        }

        // =========================================================================
        // 2. INTCALC (CBACT04C)
        // =========================================================================
        BatchExecutionDoc intExec = launchJob("INTCALC", Map.of("parmDate", "2022-07-18"));
        assertThat(intExec.getStatus()).isEqualTo("COMPLETED");

        // Compare all 50 generated interest transactions against intcalc_interest_transactions.txt
        List<Transaction> expectedIntTrans = readLines("intcalc_interest_transactions.txt").stream()
                .map(CopybookRecords::transaction)
                .toList();
        Map<String, Transaction> allTransAfterInt = transactionRepo.findAll().stream()
                .collect(Collectors.toMap(Transaction::getTranId, Function.identity()));
        assertThat(allTransAfterInt).hasSize(expectedPostedTrans.size() + expectedIntTrans.size());
        for (Transaction exp : expectedIntTrans) {
            Transaction act = allTransAfterInt.get(exp.getTranId());
            assertThat(act).as("INTCALC tran %s", exp.getTranId()).isNotNull();
            assertThat(act.getTypeCd()).isEqualTo(exp.getTypeCd());
            assertThat(act.getCatCd()).isEqualTo(exp.getCatCd());
            assertThat(act.getSource()).isEqualTo(exp.getSource());
            assertThat(act.getDescription()).isEqualTo(exp.getDescription());
            assertThat(act.getAmount()).isEqualByComparingTo(exp.getAmount());
            assertThat(act.getCardNum()).isEqualTo(exp.getCardNum());
        }

        // Compare accounts against intcalc_accounts.txt
        // Note: Account 50 is affected by CBACT04C's documented EOF control-break bug in COBOL
        // (COBOL writes its interest tran but skips updating ACCTFILE on EOF).
        Map<Long, Account> expectedIntAccounts = readLines("intcalc_accounts.txt").stream()
                .map(CopybookRecords::account)
                .collect(Collectors.toMap(Account::getAcctId, Function.identity()));
        Map<Long, Account> actualIntAccounts = accountRepo.findAll().stream()
                .collect(Collectors.toMap(Account::getAcctId, Function.identity()));
        long lastAcctId = expectedIntAccounts.keySet().stream().max(Long::compareTo).orElseThrow();
        for (var entry : expectedIntAccounts.entrySet()) {
            Account exp = entry.getValue();
            Account act = actualIntAccounts.get(entry.getKey());
            if (entry.getKey().equals(lastAcctId)) {
                BigDecimal lastAcctInt = expectedIntTrans.stream()
                        .filter(t -> t.getDescription().contains(String.format("%011d", lastAcctId)))
                        .map(Transaction::getAmount)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                assertThat(act.getCurrBal()).as("INTCALC last acct %d (COBOL EOF bug fixed)", lastAcctId)
                        .isEqualByComparingTo(exp.getCurrBal().add(lastAcctInt));
                assertThat(act.getCurrCycCredit()).isEqualByComparingTo(BigDecimal.ZERO);
                assertThat(act.getCurrCycDebit()).isEqualByComparingTo(BigDecimal.ZERO);
            } else {
                assertThat(act.getCurrBal()).as("INTCALC acct %d currBal", exp.getAcctId())
                        .isEqualByComparingTo(exp.getCurrBal());
                assertThat(act.getCurrCycCredit()).isEqualByComparingTo(BigDecimal.ZERO);
                assertThat(act.getCurrCycDebit()).isEqualByComparingTo(BigDecimal.ZERO);
            }
        }

        // =========================================================================
        // 3. TRANREPT (CBTRN03C)
        // =========================================================================
        BatchExecutionDoc reptExec = launchJob("TRANREPT", Map.of(
                "startDate", "2020-01-01",
                "endDate", "2099-12-31"));
        assertThat(reptExec.getStatus()).isEqualTo("COMPLETED");

        ResponseEntity<BatchReportDoc> reptResp = rest.getForEntity(
                "/batch/reports/" + reptExec.getExecutionId(), BatchReportDoc.class);
        assertThat(reptResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        BatchReportDoc report = reptResp.getBody();
        assertThat(report).isNotNull();
        List<String> actualReportLines = report.getText().lines().toList();
        List<String> expectedReportLines = readLines("tranrept_report.txt");

        // All lines up to the last transaction (headers, details, account totals, page totals)
        // must match COBOL character-for-character.
        // At EOF, CBTRN03C omits the final Account Total + separator and double-counts the last
        // transaction in the final Page Total and Grand Total (documented in parity/cobol/README.md).
        int prefixCount = expectedReportLines.size() - 3;
        assertThat(actualReportLines).hasSize(expectedReportLines.size() + 2);
        for (int i = 0; i < prefixCount; i++) {
            assertThat(actualReportLines.get(i))
                    .as("TRANREPT line %d", i + 1)
                    .isEqualTo(expectedReportLines.get(i));
        }
        assertThat(actualReportLines.get(prefixCount)).startsWith("Account Total");
        // Verify Java Grand Total equals the exact mathematical sum of all transactions
        BigDecimal exactGrandTotal = allTransAfterInt.values().stream()
                .map(Transaction::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        String grandTotalLine = actualReportLines.get(actualReportLines.size() - 1);
        assertThat(grandTotalLine).startsWith("Grand Total");
        assertThat(grandTotalLine).contains(String.format("%,.2f", exactGrandTotal));

        // =========================================================================
        // 4. CREASTMT (CBSTM03A + CBSTM03B)
        // =========================================================================
        BatchExecutionDoc stmtExec = launchJob("CREASTMT", Map.of());
        assertThat(stmtExec.getStatus()).isEqualTo("COMPLETED");

        ResponseEntity<List<BatchStatementDoc>> stmtResp = rest.exchange(
                "/batch/statements?executionId=" + stmtExec.getExecutionId(),
                HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        assertThat(stmtResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<BatchStatementDoc> statements = stmtResp.getBody();
        assertThat(statements).hasSize(50);

        List<BatchStatementDoc> sortedStmts = statements.stream()
                .sorted(Comparator.comparing(BatchStatementDoc::getCardNum))
                .toList();

        // Compare plain-text statements line-by-line against creastmt_statements.txt
        // (Account 50's Current Balance line differs by its 18.77 interest due to CBACT04C's EOF bug)
        List<String> actualTextLines = sortedStmts.stream()
                .flatMap(s -> s.getText().lines())
                .toList();
        List<String> expectedTextLines = readLines("creastmt_statements.txt");
        assertThat(actualTextLines).hasSize(expectedTextLines.size());
        int textDiffCount = 0;
        for (int i = 0; i < expectedTextLines.size(); i++) {
            String exp = expectedTextLines.get(i);
            String act = actualTextLines.get(i);
            if (!act.equals(exp)) {
                assertThat(exp).as("CREASTMT text line %d", i + 1).contains("Current Balance");
                assertThat(act).contains("000001964.64");
                assertThat(exp).contains("000001945.87");
                textDiffCount++;
            }
        }
        assertThat(textDiffCount).as("only Account 50 Current Balance differs").isEqualTo(1);

        // Compare HTML statements line-by-line against creastmt_statements.html
        List<String> actualHtmlLines = sortedStmts.stream()
                .flatMap(s -> s.getHtml().lines())
                .toList();
        List<String> expectedHtmlLines = readLines("creastmt_statements.html");
        assertThat(actualHtmlLines).hasSize(expectedHtmlLines.size());
        int htmlDiffCount = 0;
        for (int i = 0; i < expectedHtmlLines.size(); i++) {
            String exp = expectedHtmlLines.get(i);
            String act = actualHtmlLines.get(i);
            if (!act.equals(exp)) {
                assertThat(exp).as("CREASTMT html line %d", i + 1).contains("Current Balance");
                assertThat(act).contains("000001964.64");
                assertThat(exp).contains("000001945.87");
                htmlDiffCount++;
            }
        }
        assertThat(htmlDiffCount).as("only Account 50 Current Balance HTML line differs").isEqualTo(1);
    }

    private BatchExecutionDoc launchJob(String jobName, Map<String, Object> params) {
        ResponseEntity<BatchExecutionDoc> resp = rest.postForEntity(
                "/batch/jobs/" + jobName,
                Map.of("parameters", params),
                BatchExecutionDoc.class);
        assertThat(resp.getStatusCode()).as("POST /batch/jobs/%s", jobName).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody()).isNotNull();
        return resp.getBody();
    }

    private static List<String> readLines(String fixtureName) throws Exception {
        return Files.readAllLines(FIXTURES_DIR.resolve(fixtureName), StandardCharsets.UTF_8);
    }
}
