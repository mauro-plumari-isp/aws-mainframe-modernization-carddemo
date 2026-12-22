package com.carddemo.batch.job.posttran;

import com.carddemo.batch.model.BatchRejectDoc;
import com.carddemo.batch.repository.BatchRejectRepository;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.DailyTransaction;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategoryBalance;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.DailyTransactionRepository;
import com.carddemo.domain.repository.TransactionCategoryBalanceRepository;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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
import org.springframework.transaction.PlatformTransactionManager;

/**
 * POSTTRAN job replicating CBTRN01C (daily transaction verification) and CBTRN02C (daily transaction posting).
 */
@Configuration
public class PostTranJobConfig {

    private static final Logger log = LoggerFactory.getLogger(PostTranJobConfig.class);

    public static final String JOB_NAME = "POSTTRAN";

    public static final int REJECT_INVALID_CARD = 100;
    public static final String REJECT_INVALID_CARD_DESC = "INVALID CARD NUMBER FOUND";
    public static final int REJECT_ACCOUNT_NOT_FOUND = 101;
    public static final String REJECT_ACCOUNT_NOT_FOUND_DESC = "ACCOUNT RECORD NOT FOUND";
    public static final int REJECT_OVERLIMIT = 102;
    public static final String REJECT_OVERLIMIT_DESC = "OVERLIMIT TRANSACTION";
    public static final int REJECT_EXPIRED_ACCOUNT = 103;
    public static final String REJECT_EXPIRED_ACCOUNT_DESC = "TRANSACTION RECEIVED AFTER ACCT EXPIRATION";

    @Value("${carddemo.batch.chunk-size:25}")
    private int chunkSize;

    @Bean
    public Job postTranJob(JobRepository jobRepository,
                           Step cbtrn01cVerifyStep,
                           Step cbtrn02cPostStep) {
        return new JobBuilder(JOB_NAME, jobRepository)
                .start(cbtrn01cVerifyStep)
                .next(cbtrn02cPostStep)
                .build();
    }

    // -------------------------------------------------------------------------
    // Step 1: CBTRN01C — verify card xref & account existence (audit pass)
    // -------------------------------------------------------------------------

    @Bean
    public Step cbtrn01cVerifyStep(JobRepository jobRepository,
                                   PlatformTransactionManager txManager,
                                   ListItemReader<DailyTransaction> cbtrn01cReader,
                                   ItemProcessor<DailyTransaction, VerificationResult> cbtrn01cProcessor,
                                   ItemWriter<VerificationResult> cbtrn01cWriter) {
        return new StepBuilder("cbtrn01cVerifyStep", jobRepository)
                .<DailyTransaction, VerificationResult>chunk(chunkSize, txManager)
                .reader(cbtrn01cReader)
                .processor(cbtrn01cProcessor)
                .writer(cbtrn01cWriter)
                .build();
    }

    @Bean
    @StepScope
    public ListItemReader<DailyTransaction> cbtrn01cReader(DailyTransactionRepository dailyRepo) {
        return new ListItemReader<>(dailyRepo.findByStatusOrderBySeq(DailyTransaction.PENDING));
    }

    @Bean
    @StepScope
    public ItemProcessor<DailyTransaction, VerificationResult> cbtrn01cProcessor(
            CardXrefRepository xrefRepo,
            AccountRepository accountRepo) {
        return item -> {
            Optional<CardXref> xref = xrefRepo.findById(item.getCardNum());
            if (xref.isEmpty()) {
                log.debug("CBTRN01C: Card {} could not be verified. Skipping tran {}", item.getCardNum(), item.getTranId());
                return new VerificationResult(item.getTranId(), false, false);
            }
            boolean acctFound = accountRepo.existsById(xref.get().getAcctId());
            if (!acctFound) {
                log.debug("CBTRN01C: Account {} not found for tran {}", xref.get().getAcctId(), item.getTranId());
            }
            return new VerificationResult(item.getTranId(), true, acctFound);
        };
    }

    @Bean
    @StepScope
    public ItemWriter<VerificationResult> cbtrn01cWriter() {
        return chunk -> {
            long ok = chunk.getItems().stream().filter(r -> r.xrefFound() && r.acctFound()).count();
            log.debug("CBTRN01C verified chunk of {} items ({} valid)", chunk.size(), ok);
        };
    }

    public record VerificationResult(String tranId, boolean xrefFound, boolean acctFound) {
    }

    // -------------------------------------------------------------------------
    // Step 2: CBTRN02C — validate, post transactions, update balances, write rejects
    // -------------------------------------------------------------------------

    @Bean
    public Step cbtrn02cPostStep(JobRepository jobRepository,
                                 PlatformTransactionManager txManager,
                                 ListItemReader<DailyTransaction> cbtrn02cReader,
                                 PostTranProcessor cbtrn02cProcessor,
                                 PostTranWriter cbtrn02cWriter) {
        return new StepBuilder("cbtrn02cPostStep", jobRepository)
                .<DailyTransaction, PostTranOutcome>chunk(chunkSize, txManager)
                .reader(cbtrn02cReader)
                .processor(cbtrn02cProcessor)
                .writer(cbtrn02cWriter)
                .listener(cbtrn02cWriter)
                .build();
    }

    @Bean
    @StepScope
    public ListItemReader<DailyTransaction> cbtrn02cReader(DailyTransactionRepository dailyRepo) {
        return new ListItemReader<>(dailyRepo.findByStatusOrderBySeq(DailyTransaction.PENDING));
    }

    @Bean
    @StepScope
    public PostTranProcessor cbtrn02cProcessor(
            @Value("#{jobParameters['executionId']}") String executionId,
            CardXrefRepository xrefRepo,
            AccountRepository accountRepo,
            TransactionCategoryBalanceRepository tcatbalRepo) {
        return new PostTranProcessor(executionId, xrefRepo, accountRepo, tcatbalRepo);
    }

    @Bean
    @StepScope
    public PostTranWriter cbtrn02cWriter(
            AccountRepository accountRepo,
            TransactionCategoryBalanceRepository tcatbalRepo,
            TransactionRepository transactionRepo,
            DailyTransactionRepository dailyRepo,
            BatchRejectRepository rejectRepo,
            PostTranProcessor processor) {
        return new PostTranWriter(accountRepo, tcatbalRepo, transactionRepo, dailyRepo, rejectRepo, processor);
    }

    public record PostTranOutcome(
            DailyTransaction dailyTransaction,
            Transaction postedTransaction,
            Account updatedAccount,
            TransactionCategoryBalance updatedCategoryBalance,
            BatchRejectDoc rejectDoc) {
        public boolean isPosted() {
            return postedTransaction != null;
        }
    }

    /**
     * Stateful step-scoped processor so multiple daily transactions for the same account
     * within a single chunk see the updated cycle credit/debit and category balance
     * exactly as sequential COBOL CBTRN02C execution does.
     */
    public static class PostTranProcessor implements ItemProcessor<DailyTransaction, PostTranOutcome> {
        private final String executionId;
        private final CardXrefRepository xrefRepo;
        private final AccountRepository accountRepo;
        private final TransactionCategoryBalanceRepository tcatbalRepo;

        private final Map<String, Optional<CardXref>> xrefCache = new HashMap<>();
        private final Map<Long, Optional<Account>> accountCache = new HashMap<>();
        private final Map<String, TransactionCategoryBalance> tcatbalCache = new HashMap<>();

        public PostTranProcessor(String executionId,
                                 CardXrefRepository xrefRepo,
                                 AccountRepository accountRepo,
                                 TransactionCategoryBalanceRepository tcatbalRepo) {
            this.executionId = executionId;
            this.xrefRepo = xrefRepo;
            this.accountRepo = accountRepo;
            this.tcatbalRepo = tcatbalRepo;
        }

        void refreshAccountInCache(Account saved) {
            accountCache.put(saved.getAcctId(), Optional.of(saved));
        }

        void refreshTcatbalInCache(TransactionCategoryBalance saved) {
            tcatbalCache.put(saved.getId(), saved);
        }

        @Override
        public PostTranOutcome process(DailyTransaction daily) {
            int failReason = 0;
            String failDesc = null;

            // 1500-A-LOOKUP-XREF
            Optional<CardXref> xrefOpt = xrefCache.computeIfAbsent(daily.getCardNum(), xrefRepo::findById);
            Account account = null;
            if (xrefOpt.isEmpty()) {
                failReason = REJECT_INVALID_CARD;
                failDesc = REJECT_INVALID_CARD_DESC;
            } else {
                // 1500-B-LOOKUP-ACCT
                long acctId = xrefOpt.get().getAcctId();
                Optional<Account> acctOpt = accountCache.computeIfAbsent(acctId, accountRepo::findById);
                if (acctOpt.isEmpty()) {
                    failReason = REJECT_ACCOUNT_NOT_FOUND;
                    failDesc = REJECT_ACCOUNT_NOT_FOUND_DESC;
                } else {
                    account = acctOpt.get();
                    BigDecimal cycCredit = nz(account.getCurrCycCredit());
                    BigDecimal cycDebit = nz(account.getCurrCycDebit());
                    BigDecimal amt = nz(daily.getAmount());

                    // CBTRN02C.cbl:403-405:
                    // COMPUTE WS-TEMP-BAL = ACCT-CURR-CYC-CREDIT - ACCT-CURR-CYC-DEBIT + DALYTRAN-AMT
                    BigDecimal tempBal = cycCredit.subtract(cycDebit).add(amt);
                    if (nz(account.getCreditLimit()).compareTo(tempBal) < 0) {
                        failReason = REJECT_OVERLIMIT;
                        failDesc = REJECT_OVERLIMIT_DESC;
                    }

                    // CBTRN02C.cbl:414-420: independent IF (overwrites 102 if also expired)
                    LocalDate origDate = daily.getOrigTs() != null ? daily.getOrigTs().toLocalDate() : null;
                    if (account.getExpirationDate() != null && origDate != null
                            && account.getExpirationDate().isBefore(origDate)) {
                        failReason = REJECT_EXPIRED_ACCOUNT;
                        failDesc = REJECT_EXPIRED_ACCOUNT_DESC;
                    }
                }
            }

            if (failReason != 0) {
                daily.setStatus(DailyTransaction.REJECTED);
                daily.setRejectReason(failReason);
                daily.setRejectReasonDesc(failDesc);
                BatchRejectDoc reject = BatchRejectDoc.builder()
                        .tranId(daily.getTranId())
                        .cardNum(daily.getCardNum())
                        .amount(daily.getAmount())
                        .reason(failReason)
                        .reasonDesc(failDesc)
                        .executionId(executionId)
                        .build();
                return new PostTranOutcome(daily, null, null, null, reject);
            }

            // 2000-POST-TRANSACTION
            LocalDateTime procTs = LocalDateTime.now().withNano(0);
            BigDecimal amt = nz(daily.getAmount());

            // 2700-UPDATE-TCATBAL
            final Long acctId = account.getAcctId();
            String tcatKey = TransactionCategoryBalance.key(acctId, daily.getTypeCd(), daily.getCatCd());
            TransactionCategoryBalance tcb = tcatbalCache.computeIfAbsent(tcatKey, k ->
                    tcatbalRepo.findById(k).orElseGet(() -> TransactionCategoryBalance.builder()
                            .id(k)
                            .acctId(acctId)
                            .typeCd(daily.getTypeCd())
                            .catCd(daily.getCatCd())
                            .balance(BigDecimal.ZERO)
                            .build()));
            tcb.setBalance(nz(tcb.getBalance()).add(amt));

            // 2800-UPDATE-ACCOUNT-REC
            account.setCurrBal(nz(account.getCurrBal()).add(amt));
            if (amt.compareTo(BigDecimal.ZERO) >= 0) {
                account.setCurrCycCredit(nz(account.getCurrCycCredit()).add(amt));
            } else {
                account.setCurrCycDebit(nz(account.getCurrCycDebit()).add(amt));
            }

            // 2900-WRITE-TRANSACTION-FILE
            Transaction posted = Transaction.builder()
                    .tranId(daily.getTranId())
                    .typeCd(daily.getTypeCd())
                    .catCd(daily.getCatCd())
                    .source(daily.getSource())
                    .description(daily.getDescription())
                    .amount(daily.getAmount())
                    .merchantId(daily.getMerchantId())
                    .merchantName(daily.getMerchantName())
                    .merchantCity(daily.getMerchantCity())
                    .merchantZip(daily.getMerchantZip())
                    .cardNum(daily.getCardNum())
                    .origTs(daily.getOrigTs())
                    .procTs(procTs)
                    .build();

            daily.setStatus(DailyTransaction.POSTED);
            daily.setProcTs(procTs);
            daily.setRejectReason(null);
            daily.setRejectReasonDesc(null);

            return new PostTranOutcome(daily, posted, account, tcb, null);
        }

        private static BigDecimal nz(BigDecimal v) {
            return v == null ? BigDecimal.ZERO : v;
        }
    }

    public static class PostTranWriter implements ItemWriter<PostTranOutcome>, StepExecutionListener {
        private final AccountRepository accountRepo;
        private final TransactionCategoryBalanceRepository tcatbalRepo;
        private final TransactionRepository transactionRepo;
        private final DailyTransactionRepository dailyRepo;
        private final BatchRejectRepository rejectRepo;
        private final PostTranProcessor processor;

        private long processedCount;
        private long postedCount;
        private long rejectedCount;

        public PostTranWriter(AccountRepository accountRepo,
                              TransactionCategoryBalanceRepository tcatbalRepo,
                              TransactionRepository transactionRepo,
                              DailyTransactionRepository dailyRepo,
                              BatchRejectRepository rejectRepo,
                              PostTranProcessor processor) {
            this.accountRepo = accountRepo;
            this.tcatbalRepo = tcatbalRepo;
            this.transactionRepo = transactionRepo;
            this.dailyRepo = dailyRepo;
            this.rejectRepo = rejectRepo;
            this.processor = processor;
        }

        @Override
        public void write(Chunk<? extends PostTranOutcome> chunk) {
            Map<Long, Account> accountsToSave = new LinkedHashMap<>();
            Map<String, TransactionCategoryBalance> tcatbalsToSave = new LinkedHashMap<>();
            List<Transaction> postedTxns = new ArrayList<>();
            List<DailyTransaction> dailyUpdates = new ArrayList<>();
            List<BatchRejectDoc> rejects = new ArrayList<>();

            for (PostTranOutcome o : chunk.getItems()) {
                processedCount++;
                dailyUpdates.add(o.dailyTransaction());
                if (o.isPosted()) {
                    postedCount++;
                    postedTxns.add(o.postedTransaction());
                    accountsToSave.put(o.updatedAccount().getAcctId(), o.updatedAccount());
                    tcatbalsToSave.put(o.updatedCategoryBalance().getId(), o.updatedCategoryBalance());
                } else {
                    rejectedCount++;
                    rejects.add(o.rejectDoc());
                }
            }

            if (!tcatbalsToSave.isEmpty()) {
                tcatbalRepo.saveAll(tcatbalsToSave.values()).forEach(processor::refreshTcatbalInCache);
            }
            if (!accountsToSave.isEmpty()) {
                accountRepo.saveAll(accountsToSave.values()).forEach(processor::refreshAccountInCache);
            }
            if (!postedTxns.isEmpty()) {
                transactionRepo.saveAll(postedTxns);
            }
            if (!rejects.isEmpty()) {
                rejectRepo.saveAll(rejects);
            }
            if (!dailyUpdates.isEmpty()) {
                dailyRepo.saveAll(dailyUpdates);
            }
        }

        @Override
        public ExitStatus afterStep(StepExecution stepExecution) {
            var jobCtx = stepExecution.getJobExecution().getExecutionContext();
            jobCtx.putLong("processedCount", processedCount);
            jobCtx.putLong("postedCount", postedCount);
            jobCtx.putLong("rejectedCount", rejectedCount);
            log.info("CBTRN02C finished: processed={}, posted={}, rejected={}",
                    processedCount, postedCount, rejectedCount);
            return stepExecution.getExitStatus();
        }
    }
}
