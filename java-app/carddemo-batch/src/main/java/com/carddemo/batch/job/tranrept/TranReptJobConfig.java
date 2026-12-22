package com.carddemo.batch.job.tranrept;

import static com.carddemo.batch.util.CobolFormatters.padRight;
import static com.carddemo.batch.util.CobolFormatters.picMinusComma;
import static com.carddemo.batch.util.CobolFormatters.picPlusComma;

import com.carddemo.batch.model.BatchReportDoc;
import com.carddemo.batch.repository.BatchReportRepository;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.model.TransactionCategory;
import com.carddemo.domain.model.TransactionType;
import com.carddemo.domain.repository.CardXrefRepository;
import com.carddemo.domain.repository.TransactionCategoryRepository;
import com.carddemo.domain.repository.TransactionRepository;
import com.carddemo.domain.repository.TransactionTypeRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
 * TRANREPT job replicating TRANREPT.jcl (SORT by cardNum + date filter) and CBTRN03C (133-col report).
 */
@Configuration
public class TranReptJobConfig {

    private static final Logger log = LoggerFactory.getLogger(TranReptJobConfig.class);

    public static final String JOB_NAME = "TRANREPT";
    private static final int REPORT_WIDTH = 133;
    private static final int PAGE_SIZE = 20;
    private static final String BLANK_LINE = " ".repeat(REPORT_WIDTH);
    private static final String DASH_LINE = "-".repeat(REPORT_WIDTH);

    @Value("${carddemo.batch.chunk-size:25}")
    private int chunkSize;

    @Bean
    public Job tranReptJob(JobRepository jobRepository, Step cbtrn03cReportStep) {
        return new JobBuilder(JOB_NAME, jobRepository)
                .start(cbtrn03cReportStep)
                .build();
    }

    @Bean
    public Step cbtrn03cReportStep(JobRepository jobRepository,
                                   PlatformTransactionManager txManager,
                                   ListItemReader<Transaction> cbtrn03cReader,
                                   ItemProcessor<Transaction, EnrichedTransaction> cbtrn03cProcessor,
                                   TranReptWriter cbtrn03cWriter) {
        return new StepBuilder("cbtrn03cReportStep", jobRepository)
                .<Transaction, EnrichedTransaction>chunk(chunkSize, txManager)
                .reader(cbtrn03cReader)
                .processor(cbtrn03cProcessor)
                .writer(cbtrn03cWriter)
                .listener(cbtrn03cWriter)
                .build();
    }

    public record EnrichedTransaction(
            String tranId,
            String cardNum,
            long acctId,
            String typeCd,
            String typeDesc,
            int catCd,
            String catDesc,
            String source,
            BigDecimal amount) {
    }

    @Bean
    @StepScope
    public ListItemReader<Transaction> cbtrn03cReader(
            @Value("#{jobParameters['startDate']}") String startDateParam,
            @Value("#{jobParameters['endDate']}") String endDateParam,
            TransactionRepository transactionRepo) {
        LocalDate start = parseDate(startDateParam, LocalDate.of(2000, 1, 1));
        LocalDate end = parseDate(endDateParam, LocalDate.of(2099, 12, 31));
        LocalDateTime from = start.atStartOfDay();
        LocalDateTime to = end.atTime(LocalTime.MAX);
        List<Transaction> txns = transactionRepo.findByProcTsBetweenOrderByCardNumAscTranIdAsc(from, to);
        return new ListItemReader<>(txns);
    }

    @Bean
    @StepScope
    public ItemProcessor<Transaction, EnrichedTransaction> cbtrn03cProcessor(
            CardXrefRepository xrefRepo,
            TransactionTypeRepository typeRepo,
            TransactionCategoryRepository catRepo) {
        Map<String, Long> cardToAcct = new HashMap<>();
        Map<String, String> typeDescs = new HashMap<>();
        Map<String, String> catDescs = new HashMap<>();

        return t -> {
            long acctId = cardToAcct.computeIfAbsent(t.getCardNum(),
                    c -> xrefRepo.findById(c).map(CardXref::getAcctId).orElse(0L));
            String typeDesc = typeDescs.computeIfAbsent(t.getTypeCd(),
                    code -> typeRepo.findById(code).map(TransactionType::getDescription).orElse(""));
            int catCd = t.getCatCd() == null ? 0 : t.getCatCd();
            String catKey = TransactionCategory.key(t.getTypeCd(), catCd);
            String catDesc = catDescs.computeIfAbsent(catKey,
                    k -> catRepo.findById(k).map(TransactionCategory::getDescription).orElse(""));
            return new EnrichedTransaction(
                    t.getTranId(),
                    t.getCardNum(),
                    acctId,
                    t.getTypeCd(),
                    typeDesc,
                    catCd,
                    catDesc,
                    t.getSource(),
                    t.getAmount() == null ? BigDecimal.ZERO : t.getAmount());
        };
    }

    @Bean
    @StepScope
    public TranReptWriter cbtrn03cWriter(
            @Value("#{jobParameters['executionId']}") String executionId,
            @Value("#{jobParameters['startDate']}") String startDateParam,
            @Value("#{jobParameters['endDate']}") String endDateParam,
            BatchReportRepository reportRepo) {
        String startDate = parseDate(startDateParam, LocalDate.of(2000, 1, 1)).toString();
        String endDate = parseDate(endDateParam, LocalDate.of(2099, 12, 31)).toString();
        return new TranReptWriter(executionId, startDate, endDate, reportRepo);
    }

    private static LocalDate parseDate(String raw, LocalDate fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        return LocalDate.parse(raw.trim());
    }

    public static class TranReptWriter implements ItemWriter<EnrichedTransaction>, StepExecutionListener {
        private final String executionId;
        private final String startDate;
        private final String endDate;
        private final BatchReportRepository reportRepo;

        private final StringBuilder report = new StringBuilder();
        private boolean firstTime = true;
        private int lineCounter = 0;
        private long transactionCount = 0;
        private String currCardNum = "";
        private BigDecimal pageTotal = BigDecimal.ZERO;
        private BigDecimal accountTotal = BigDecimal.ZERO;
        private BigDecimal grandTotal = BigDecimal.ZERO;

        public TranReptWriter(String executionId,
                              String startDate,
                              String endDate,
                              BatchReportRepository reportRepo) {
            this.executionId = executionId;
            this.startDate = startDate;
            this.endDate = endDate;
            this.reportRepo = reportRepo;
        }

        @Override
        public void write(Chunk<? extends EnrichedTransaction> chunk) {
            for (EnrichedTransaction t : chunk.getItems()) {
                transactionCount++;
                if (!currCardNum.equals(t.cardNum())) {
                    if (!firstTime) {
                        writeAccountTotals();
                    }
                    currCardNum = t.cardNum();
                }

                if (firstTime) {
                    firstTime = false;
                    writeHeaders();
                }

                if (lineCounter % PAGE_SIZE == 0) {
                    writePageTotals();
                    writeHeaders();
                }

                pageTotal = pageTotal.add(t.amount());
                accountTotal = accountTotal.add(t.amount());
                writeDetail(t);
            }
        }

        @Override
        public ExitStatus afterStep(StepExecution stepExecution) {
            if (!firstTime) {
                writeAccountTotals();
                writePageTotals();
                writeGrandTotals();
            } else {
                writeHeaders();
                writeGrandTotals();
            }

            String reportText = report.toString();
            reportRepo.save(BatchReportDoc.builder()
                    .executionId(executionId)
                    .startDate(startDate)
                    .endDate(endDate)
                    .text(reportText)
                    .build());

            var jobCtx = stepExecution.getJobExecution().getExecutionContext();
            jobCtx.putString("startDate", startDate);
            jobCtx.putString("endDate", endDate);
            jobCtx.putLong("transactionCount", transactionCount);
            jobCtx.putString("grandTotal", grandTotal.setScale(2, RoundingMode.DOWN).toPlainString());
            jobCtx.putString("reportText", reportText);

            log.info("CBTRN03C finished ({}..{}): transactions={}, grandTotal={}",
                    startDate, endDate, transactionCount, grandTotal);
            return stepExecution.getExitStatus();
        }

        private void writeHeaders() {
            String nameHeader = padRight("DALYREPT", 38)
                    + padRight("Daily Transaction Report", 41)
                    + "Date Range: "
                    + padRight(startDate, 10)
                    + " to "
                    + padRight(endDate, 10);
            appendLine(padRight(nameHeader, REPORT_WIDTH));
            lineCounter++;

            appendLine(BLANK_LINE);
            lineCounter++;

            String colHeader = padRight("Transaction ID", 17)
                    + padRight("Account ID", 12)
                    + padRight("Transaction Type", 19)
                    + padRight("Tran Category", 35)
                    + padRight("Tran Source", 14)
                    + " "
                    + padRight("        Amount", 16);
            appendLine(padRight(colHeader, REPORT_WIDTH));
            lineCounter++;

            appendLine(DASH_LINE);
            lineCounter++;
        }

        private void writeDetail(EnrichedTransaction t) {
            String line = padRight(t.tranId(), 16)
                    + " "
                    + String.format("%011d", t.acctId())
                    + " "
                    + padRight(t.typeCd(), 2)
                    + "-"
                    + padRight(t.typeDesc(), 15)
                    + " "
                    + String.format("%04d", t.catCd())
                    + "-"
                    + padRight(t.catDesc(), 29)
                    + " "
                    + padRight(t.source(), 10)
                    + "    "
                    + picMinusComma(t.amount())
                    + "  ";
            appendLine(padRight(line, REPORT_WIDTH));
            lineCounter++;
        }

        private void writeAccountTotals() {
            String line = padRight("Account Total", 13)
                    + ".".repeat(84)
                    + picPlusComma(accountTotal);
            appendLine(padRight(line, REPORT_WIDTH));
            accountTotal = BigDecimal.ZERO;
            lineCounter++;

            appendLine(DASH_LINE);
            lineCounter++;
        }

        private void writePageTotals() {
            String line = padRight("Page Total", 11)
                    + ".".repeat(86)
                    + picPlusComma(pageTotal);
            appendLine(padRight(line, REPORT_WIDTH));
            grandTotal = grandTotal.add(pageTotal);
            pageTotal = BigDecimal.ZERO;
            lineCounter++;

            appendLine(DASH_LINE);
            lineCounter++;
        }

        private void writeGrandTotals() {
            String line = padRight("Grand Total", 11)
                    + ".".repeat(86)
                    + picPlusComma(grandTotal);
            appendLine(padRight(line, REPORT_WIDTH));
        }

        private void appendLine(String line) {
            report.append(line).append('\n');
        }
    }
}
