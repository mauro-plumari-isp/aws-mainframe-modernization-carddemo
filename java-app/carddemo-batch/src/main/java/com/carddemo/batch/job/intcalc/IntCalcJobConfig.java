package com.carddemo.batch.job.intcalc;

import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.DisclosureGroup;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategoryBalance;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.DisclosureGroupRepository;
import com.carddemo.domain.repository.TransactionCategoryBalanceRepository;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.ExitStatus;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.Step;
import org.springframework.batch.core.StepExecution;
import org.springframework.batch.core.StepExecutionListener;
import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.item.Chunk;
import org.springframework.batch.item.ItemProcessor;
import org.springframework.batch.item.ItemWriter;
import org.springframework.batch.item.support.ListItemReader;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * INTCALC job replicating CBACT04C (monthly interest calculation and cycle reset)
 * plus COMBTRAN (persisting generated interest transactions into the transactions collection).
 */
@Configuration
public class IntCalcJobConfig {

    private static final Logger log = LoggerFactory.getLogger(IntCalcJobConfig.class);

    public static final String JOB_NAME = "INTCALC";
    private static final BigDecimal TWELVE_HUNDRED = BigDecimal.valueOf(1200);

    @Value("${carddemo.batch.chunk-size:25}")
    private int chunkSize;

    @Bean
    public Job intCalcJob(JobRepository jobRepository, Step cbact04cIntCalcStep) {
        return new JobBuilder(JOB_NAME, jobRepository)
                .start(cbact04cIntCalcStep)
                .build();
    }

    @Bean
    public Step cbact04cIntCalcStep(JobRepository jobRepository,
                                    PlatformTransactionManager txManager,
                                    ListItemReader<AccountBalances> cbact04cReader,
                                    ItemProcessor<AccountBalances, IntCalcResult> cbact04cProcessor,
                                    IntCalcWriter cbact04cWriter) {
        return new StepBuilder("cbact04cIntCalcStep", jobRepository)
                .<AccountBalances, IntCalcResult>chunk(chunkSize, txManager)
                .reader(cbact04cReader)
                .processor(cbact04cProcessor)
                .writer(cbact04cWriter)
                .listener(cbact04cWriter)
                .build();
    }

    public record AccountBalances(long acctId, List<TransactionCategoryBalance> balances) {
    }

    public record IntCalcResult(Account updatedAccount, List<Transaction> interestTransactions, BigDecimal totalInterest) {
    }

    /**
     * Reads all TCATBALF records sorted by KSDS key (_id = acct(11)+type(2)+cat(4))
     * and groups them by acctId in ascending order, matching CBACT04C control-break processing.
     */
    @Bean
    @StepScope
    public ListItemReader<AccountBalances> cbact04cReader(TransactionCategoryBalanceRepository tcatbalRepo) {
        List<TransactionCategoryBalance> all = tcatbalRepo.findAll(Sort.by(Sort.Direction.ASC, "_id"));
        Map<Long, List<TransactionCategoryBalance>> grouped = new LinkedHashMap<>();
        for (TransactionCategoryBalance tcb : all) {
            grouped.computeIfAbsent(tcb.getAcctId(), k -> new ArrayList<>()).add(tcb);
        }
        List<AccountBalances> items = grouped.entrySet().stream()
                .map(e -> new AccountBalances(e.getKey(), e.getValue()))
                .toList();
        return new ListItemReader<>(items);
    }

    @Bean
    @StepScope
    public ItemProcessor<AccountBalances, IntCalcResult> cbact04cProcessor(
            @Value("#{jobParameters['parmDate']}") String parmDateParam,
            AccountRepository accountRepo,
            CardXrefRepository xrefRepo,
            DisclosureGroupRepository discGrpRepo) {
        String rawDate = (parmDateParam == null || parmDateParam.isBlank())
                ? LocalDate.now().toString()
                : parmDateParam.trim();
        String parmDate = rawDate.length() >= 10 ? rawDate.substring(0, 10) : String.format("%-10s", rawDate);
        AtomicInteger tranIdSuffix = new AtomicInteger(0);

        return item -> {
            Account account = accountRepo.findById(item.acctId())
                    .orElseThrow(() -> new IllegalStateException("Account not found: " + item.acctId()));
            CardXref xref = xrefRepo.findFirstByAcctId(item.acctId())
                    .orElseThrow(() -> new IllegalStateException("CardXref not found for account: " + item.acctId()));

            BigDecimal totalInt = BigDecimal.ZERO;
            List<Transaction> interestTxns = new ArrayList<>();
            LocalDateTime now = LocalDateTime.now().withNano(0);

            for (TransactionCategoryBalance tcb : item.balances()) {
                String groupId = account.getGroupId() == null ? "" : account.getGroupId();
                BigDecimal intRate = lookupInterestRate(discGrpRepo, groupId, tcb.getTypeCd(), tcb.getCatCd());
                if (intRate.compareTo(BigDecimal.ZERO) != 0) {
                    // CBACT04C.cbl:464-465: COMPUTE WS-MONTHLY-INT = (TRAN-CAT-BAL * DIS-INT-RATE) / 1200
                    // COBOL COMPUTE without ROUNDED truncates toward zero to PIC S9(09)V99.
                    BigDecimal monthlyInt = tcb.getBalance()
                            .multiply(intRate)
                            .divide(TWELVE_HUNDRED, 2, RoundingMode.DOWN);
                    totalInt = totalInt.add(monthlyInt);

                    int suffix = tranIdSuffix.incrementAndGet();
                    String tranId = parmDate + String.format("%06d", suffix);
                    String desc = String.format("Int. for a/c %011d", account.getAcctId());

                    interestTxns.add(Transaction.builder()
                            .tranId(tranId)
                            .typeCd("01")
                            .catCd(5)
                            .source("System")
                            .description(desc)
                            .amount(monthlyInt)
                            .merchantId(0L)
                            .merchantName("")
                            .merchantCity("")
                            .merchantZip("")
                            .cardNum(xref.getCardNum())
                            .origTs(now)
                            .procTs(now)
                            .build());
                }
            }

            // 1050-UPDATE-ACCOUNT: add total interest and reset cycle credit/debit to 0
            BigDecimal currBal = account.getCurrBal() == null ? BigDecimal.ZERO : account.getCurrBal();
            account.setCurrBal(currBal.add(totalInt));
            account.setCurrCycCredit(BigDecimal.ZERO.setScale(2, RoundingMode.DOWN));
            account.setCurrCycDebit(BigDecimal.ZERO.setScale(2, RoundingMode.DOWN));

            return new IntCalcResult(account, interestTxns, totalInt);
        };
    }

    private static BigDecimal lookupInterestRate(DisclosureGroupRepository repo,
                                                 String groupId,
                                                 String typeCd,
                                                 int catCd) {
        String primaryKey = DisclosureGroup.key(groupId, typeCd, catCd);
        Optional<DisclosureGroup> grp = repo.findById(primaryKey);
        if (grp.isEmpty()) {
            String defaultKey = DisclosureGroup.key(DisclosureGroup.DEFAULT_GROUP, typeCd, catCd);
            grp = repo.findById(defaultKey);
        }
        return grp.map(DisclosureGroup::getIntRate).orElse(BigDecimal.ZERO);
    }

    @Bean
    @StepScope
    public IntCalcWriter cbact04cWriter(
            @Value("#{jobParameters['parmDate']}") String parmDateParam,
            AccountRepository accountRepo,
            TransactionRepository transactionRepo) {
        String parmDate = (parmDateParam == null || parmDateParam.isBlank())
                ? LocalDate.now().toString()
                : parmDateParam.trim();
        return new IntCalcWriter(parmDate, accountRepo, transactionRepo);
    }

    public static class IntCalcWriter implements ItemWriter<IntCalcResult>, StepExecutionListener {
        private final String parmDate;
        private final AccountRepository accountRepo;
        private final TransactionRepository transactionRepo;

        private long accountsUpdated;
        private long interestTransactionsCreated;
        private BigDecimal totalInterest = BigDecimal.ZERO;

        public IntCalcWriter(String parmDate,
                             AccountRepository accountRepo,
                             TransactionRepository transactionRepo) {
            this.parmDate = parmDate;
            this.accountRepo = accountRepo;
            this.transactionRepo = transactionRepo;
        }

        @Override
        public void write(Chunk<? extends IntCalcResult> chunk) {
            List<Account> accounts = new ArrayList<>();
            List<Transaction> txns = new ArrayList<>();
            for (IntCalcResult r : chunk.getItems()) {
                accounts.add(r.updatedAccount());
                txns.addAll(r.interestTransactions());
                accountsUpdated++;
                interestTransactionsCreated += r.interestTransactions().size();
                totalInterest = totalInterest.add(r.totalInterest());
            }
            if (!accounts.isEmpty()) {
                accountRepo.saveAll(accounts);
            }
            if (!txns.isEmpty()) {
                transactionRepo.saveAll(txns);
            }
        }

        @Override
        public ExitStatus afterStep(StepExecution stepExecution) {
            var jobCtx = stepExecution.getJobExecution().getExecutionContext();
            jobCtx.putString("parmDate", parmDate);
            jobCtx.putLong("accountsUpdated", accountsUpdated);
            jobCtx.putLong("interestTransactionsCreated", interestTransactionsCreated);
            jobCtx.putString("totalInterest", totalInterest.setScale(2, RoundingMode.DOWN).toPlainString());
            log.info("CBACT04C finished (parmDate={}): accountsUpdated={}, interestTxns={}, totalInterest={}",
                    parmDate, accountsUpdated, interestTransactionsCreated, totalInterest);
            return stepExecution.getExitStatus();
        }
    }
}
