package com.carddemo.batch;

import static org.assertj.core.api.Assertions.assertThat;

import com.carddemo.batch.job.posttran.PostTranJobConfig;
import com.carddemo.batch.model.BatchExecutionDoc;
import com.carddemo.batch.model.BatchRejectDoc;
import com.carddemo.batch.model.BatchStatementDoc;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.DailyTransaction;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.CustomerRepository;
import com.carddemo.domain.repository.DailyTransactionRepository;
import com.carddemo.domain.repository.TransactionCategoryBalanceRepository;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Verifies REST endpoints, error handling, and all four CBTRN02C reject codes (100/101/102/103).
 */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class BatchRestAndEdgeCasesIT {

    @Container
    static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7.0");

    @DynamicPropertySource
    static void mongoProps(DynamicPropertyRegistry registry) {
        registry.add("spring.data.mongodb.uri", MONGO::getReplicaSetUrl);
    }

    @Autowired
    TestRestTemplate rest;

    @Autowired
    AccountRepository accountRepo;

    @Autowired
    CardXrefRepository xrefRepo;

    @Autowired
    CustomerRepository customerRepo;

    @Autowired
    DailyTransactionRepository dailyRepo;

    @Autowired
    TransactionRepository tranRepo;

    @Autowired
    TransactionCategoryBalanceRepository tcatbalRepo;

    @BeforeEach
    void clean() {
        dailyRepo.deleteAll();
        tranRepo.deleteAll();
        tcatbalRepo.deleteAll();
        accountRepo.deleteAll();
        xrefRepo.deleteAll();
        customerRepo.deleteAll();
    }

    @Test
    void listsJobsAndReturns404ForUnknownJobOrExecution() {
        ResponseEntity<List<Map<String, Object>>> jobsResp = rest.exchange(
                "/batch/jobs", HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        assertThat(jobsResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jobsResp.getBody()).extracting(m -> m.get("jobName"))
                .containsExactly("POSTTRAN", "INTCALC", "TRANREPT", "CREASTMT");

        ResponseEntity<Map> unknownJob = rest.postForEntity("/batch/jobs/NOSUCHJOB", Map.of(), Map.class);
        assertThat(unknownJob.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> unknownExec = rest.getForEntity("/batch/jobs/executions/does-not-exist", Map.class);
        assertThat(unknownExec.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> unknownReport = rest.getForEntity("/batch/reports/does-not-exist", Map.class);
        assertThat(unknownReport.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void postTranEmitsAllFourCobolRejectCodes100To103() {
        // Card 1: valid account with credit limit 100.00 and future expiry (for 102 overlimit + 1 valid post)
        accountRepo.save(Account.builder()
                .acctId(1001L).activeStatus("Y")
                .currBal(BigDecimal.ZERO).creditLimit(new BigDecimal("100.00"))
                .cashCreditLimit(new BigDecimal("20.00"))
                .currCycCredit(BigDecimal.ZERO).currCycDebit(BigDecimal.ZERO)
                .expirationDate(LocalDate.of(2030, 12, 31))
                .build());
        xrefRepo.save(CardXref.builder().cardNum("4000000000000001").custId(1L).acctId(1001L).build());

        // Card 2: xref points to non-existent account 9999 -> reject 101
        xrefRepo.save(CardXref.builder().cardNum("4000000000000002").custId(2L).acctId(9999L).build());

        // Card 3: account expired in 2020 -> reject 103
        accountRepo.save(Account.builder()
                .acctId(1003L).activeStatus("Y")
                .currBal(BigDecimal.ZERO).creditLimit(new BigDecimal("5000.00"))
                .cashCreditLimit(new BigDecimal("1000.00"))
                .currCycCredit(BigDecimal.ZERO).currCycDebit(BigDecimal.ZERO)
                .expirationDate(LocalDate.of(2020, 1, 1))
                .build());
        xrefRepo.save(CardXref.builder().cardNum("4000000000000003").custId(3L).acctId(1003L).build());

        LocalDateTime ts = LocalDateTime.of(2022, 7, 15, 10, 0, 0);
        dailyRepo.saveAll(List.of(
                // Reject 100: card not in xref
                daily("T100", "9999999999999999", "10.00", ts, 1L),
                // Reject 101: account 9999 missing
                daily("T101", "4000000000000002", "10.00", ts, 2L),
                // Reject 102: overlimit (150 > 100)
                daily("T102", "4000000000000001", "150.00", ts, 3L),
                // Reject 103: expired account (2020-01-01 < 2022-07-15)
                daily("T103", "4000000000000003", "10.00", ts, 4L),
                // Valid transaction: 50 <= 100
                daily("T200", "4000000000000001", "50.00", ts, 5L)
        ));

        ResponseEntity<BatchExecutionDoc> launch = rest.postForEntity(
                "/batch/jobs/POSTTRAN", Map.of("parameters", Map.of()), BatchExecutionDoc.class);
        assertThat(launch.getStatusCode()).isEqualTo(HttpStatus.OK);
        BatchExecutionDoc exec = launch.getBody();
        assertThat(exec).isNotNull();
        assertThat(exec.getStatus()).isEqualTo("COMPLETED");

        // Verify execution is retrievable by ID and in list
        ResponseEntity<BatchExecutionDoc> fetched = rest.getForEntity(
                "/batch/jobs/executions/" + exec.getExecutionId(), BatchExecutionDoc.class);
        assertThat(fetched.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(fetched.getBody().getExecutionId()).isEqualTo(exec.getExecutionId());

        ResponseEntity<List<BatchRejectDoc>> rejResp = rest.exchange(
                "/batch/rejects?executionId=" + exec.getExecutionId(),
                HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        List<BatchRejectDoc> rejects = rejResp.getBody();
        assertThat(rejects).hasSize(4);
        assertThat(rejects).extracting(BatchRejectDoc::getTranId, BatchRejectDoc::getReason)
                .containsExactlyInAnyOrder(
                        org.assertj.core.groups.Tuple.tuple("T100", PostTranJobConfig.REJECT_INVALID_CARD),
                        org.assertj.core.groups.Tuple.tuple("T101", PostTranJobConfig.REJECT_ACCOUNT_NOT_FOUND),
                        org.assertj.core.groups.Tuple.tuple("T102", PostTranJobConfig.REJECT_OVERLIMIT),
                        org.assertj.core.groups.Tuple.tuple("T103", PostTranJobConfig.REJECT_EXPIRED_ACCOUNT));

        // Valid transaction T200 was posted and updated account 1001
        assertThat(tranRepo.findById("T200")).isPresent();
        assertThat(accountRepo.findById(1001L).orElseThrow().getCurrBal())
                .isEqualByComparingTo("50.00");

        // Also test CREASTMT filtering by acctId (remove synthetic orphan xrefs first)
        xrefRepo.deleteById("4000000000000002");
        xrefRepo.deleteById("4000000000000003");
        customerRepo.save(Customer.builder()
                .custId(1L).firstName("ALICE").middleName("M").lastName("SMITH")
                .addrLine1("1 MAIN ST").addrLine2("").addrLine3("NYC").addrStateCd("NY")
                .addrCountryCd("USA").addrZip("10001").ficoCreditScore(750).build());
        BatchExecutionDoc stmtExec = rest.postForEntity(
                "/batch/jobs/CREASTMT", Map.of(), BatchExecutionDoc.class).getBody();
        assertThat(stmtExec.getStatus()).isEqualTo("COMPLETED");

        ResponseEntity<List<BatchStatementDoc>> stmtResp = rest.exchange(
                "/batch/statements?acctId=1001", HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        assertThat(stmtResp.getBody()).hasSize(1);
        assertThat(stmtResp.getBody().get(0).getAcctId()).isEqualTo(1001L);
    }

    private static DailyTransaction daily(String tranId, String cardNum, String amount, LocalDateTime ts, long seq) {
        return DailyTransaction.builder()
                .tranId(tranId)
                .typeCd("01")
                .catCd(1)
                .source("POS TERM")
                .description("TEST TRAN")
                .amount(new BigDecimal(amount))
                .merchantId(123456L)
                .merchantName("TEST MERCHANT")
                .merchantCity("NYC")
                .merchantZip("10001")
                .cardNum(cardNum)
                .origTs(ts)
                .procTs(ts)
                .status(DailyTransaction.PENDING)
                .seq((int) seq)
                .build();
    }
}
