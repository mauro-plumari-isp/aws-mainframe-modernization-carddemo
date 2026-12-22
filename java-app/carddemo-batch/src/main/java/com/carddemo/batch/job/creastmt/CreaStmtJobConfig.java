package com.carddemo.batch.job.creastmt;

import static com.carddemo.batch.util.CobolFormatters.padRight;
import static com.carddemo.batch.util.CobolFormatters.pic9v99TrailingSign;
import static com.carddemo.batch.util.CobolFormatters.picZv99TrailingSign;
import static com.carddemo.batch.util.CobolFormatters.upToDoubleSpace;
import static com.carddemo.batch.util.CobolFormatters.upToFirstSpace;

import com.carddemo.batch.model.BatchStatementDoc;
import com.carddemo.batch.repository.BatchStatementRepository;
import com.carddemo.domain.model.Account;
import com.carddemo.domain.model.CardXref;
import com.carddemo.domain.model.Customer;
import com.carddemo.domain.model.Transaction;
import com.carddemo.domain.repository.AccountRepository;
import com.carddemo.domain.repository.CustomerRepository;
import com.carddemo.domain.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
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
import org.springframework.batch.item.data.MongoPagingItemReader;
import org.springframework.batch.item.data.builder.MongoPagingItemReaderBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * CREASTMT job replicating CBSTM03A and CBSTM03B: generates plain-text (80-col)
 * and HTML (100-col) account statements for every card in CARDXREF.
 */
@Configuration
public class CreaStmtJobConfig {

    private static final Logger log = LoggerFactory.getLogger(CreaStmtJobConfig.class);

    public static final String JOB_NAME = "CREASTMT";
    private static final int TEXT_WIDTH = 80;
    private static final int HTML_WIDTH = 100;

    @Value("${carddemo.batch.chunk-size:25}")
    private int chunkSize;

    @Bean
    public Job creaStmtJob(JobRepository jobRepository, Step cbstm03aStatementStep) {
        return new JobBuilder(JOB_NAME, jobRepository)
                .start(cbstm03aStatementStep)
                .build();
    }

    @Bean
    public Step cbstm03aStatementStep(JobRepository jobRepository,
                                      PlatformTransactionManager txManager,
                                      MongoPagingItemReader<CardXref> cbstm03aReader,
                                      ItemProcessor<CardXref, StatementOutput> cbstm03aProcessor,
                                      CreaStmtWriter cbstm03aWriter) {
        return new StepBuilder("cbstm03aStatementStep", jobRepository)
                .<CardXref, StatementOutput>chunk(chunkSize, txManager)
                .reader(cbstm03aReader)
                .processor(cbstm03aProcessor)
                .writer(cbstm03aWriter)
                .listener(cbstm03aWriter)
                .build();
    }

    public record StatementOutput(BatchStatementDoc document, int transactionCount) {
    }

    @Bean
    @StepScope
    public MongoPagingItemReader<CardXref> cbstm03aReader(MongoTemplate mongoTemplate) {
        return new MongoPagingItemReaderBuilder<CardXref>()
                .name("cbstm03aCardXrefReader")
                .template(mongoTemplate)
                .collection("card_xref")
                .targetType(CardXref.class)
                .jsonQuery("{}")
                .sorts(Collections.singletonMap("_id", Sort.Direction.ASC))
                .pageSize(chunkSize)
                .build();
    }

    @Bean
    @StepScope
    public ItemProcessor<CardXref, StatementOutput> cbstm03aProcessor(
            @Value("#{jobParameters['executionId']}") String executionId,
            CustomerRepository customerRepo,
            AccountRepository accountRepo,
            TransactionRepository transactionRepo) {
        return xref -> {
            Customer customer = customerRepo.findById(xref.getCustId())
                    .orElseThrow(() -> new IllegalStateException("Customer not found: " + xref.getCustId()));
            Account account = accountRepo.findById(xref.getAcctId())
                    .orElseThrow(() -> new IllegalStateException("Account not found: " + xref.getAcctId()));
            List<Transaction> txns = transactionRepo.findByCardNumOrderByTranId(xref.getCardNum());

            String stName = padRight(
                    upToFirstSpace(customer.getFirstName()) + " "
                            + upToFirstSpace(customer.getMiddleName()) + " "
                            + upToFirstSpace(customer.getLastName()) + " ",
                    75);
            String stAdd1 = padRight(customer.getAddrLine1(), 50);
            String stAdd2 = padRight(customer.getAddrLine2(), 50);
            String stAdd3 = padRight(
                    upToFirstSpace(customer.getAddrLine3()) + " "
                            + upToFirstSpace(customer.getAddrStateCd()) + " "
                            + upToFirstSpace(customer.getAddrCountryCd()) + " "
                            + upToFirstSpace(customer.getAddrZip()) + " ",
                    80);
            String stAcctId = padRight(String.format("%011d", account.getAcctId()), 20);
            String stCurrBal = pic9v99TrailingSign(account.getCurrBal());
            String stFico = padRight(String.format("%03d",
                    customer.getFicoCreditScore() == null ? 0 : customer.getFicoCreditScore()), 20);

            String text = renderTextStatement(stName, stAdd1, stAdd2, stAdd3, stAcctId, stCurrBal, stFico, txns);
            String html = renderHtmlStatement(stName, stAdd1, stAdd2, stAdd3, stAcctId, stCurrBal, stFico, txns);

            BatchStatementDoc doc = BatchStatementDoc.builder()
                    .acctId(account.getAcctId())
                    .cardNum(xref.getCardNum())
                    .custId(customer.getCustId())
                    .executionId(executionId)
                    .generatedAt(LocalDateTime.now().withNano(0))
                    .text(text)
                    .html(html)
                    .build();
            return new StatementOutput(doc, txns.size());
        };
    }

    private static String renderTextStatement(String stName, String stAdd1, String stAdd2, String stAdd3,
                                              String stAcctId, String stCurrBal, String stFico,
                                              List<Transaction> txns) {
        StringBuilder sb = new StringBuilder();
        String dashes = "-".repeat(TEXT_WIDTH);

        sb.append("*".repeat(31)).append("START OF STATEMENT").append("*".repeat(31)).append('\n');
        sb.append(padRight(stName, TEXT_WIDTH)).append('\n');
        sb.append(padRight(stAdd1, TEXT_WIDTH)).append('\n');
        sb.append(padRight(stAdd2, TEXT_WIDTH)).append('\n');
        sb.append(padRight(stAdd3, TEXT_WIDTH)).append('\n');
        sb.append(dashes).append('\n');
        sb.append(" ".repeat(33)).append(padRight("Basic Details", 14)).append(" ".repeat(33)).append('\n');
        sb.append(dashes).append('\n');
        sb.append(padRight("Account ID         :" + stAcctId, TEXT_WIDTH)).append('\n');
        sb.append(padRight("Current Balance    :" + stCurrBal, TEXT_WIDTH)).append('\n');
        sb.append(padRight("FICO Score         :" + stFico, TEXT_WIDTH)).append('\n');
        sb.append(dashes).append('\n');
        sb.append(" ".repeat(30)).append("TRANSACTION SUMMARY ").append(" ".repeat(30)).append('\n');
        sb.append(dashes).append('\n');
        sb.append(padRight("Tran ID         ", 16))
                .append(padRight("Tran Details    ", 51))
                .append("  Tran Amount").append('\n');
        sb.append(dashes).append('\n');

        BigDecimal totalAmt = BigDecimal.ZERO;
        for (Transaction t : txns) {
            BigDecimal amt = t.getAmount() == null ? BigDecimal.ZERO : t.getAmount();
            totalAmt = totalAmt.add(amt);
            sb.append(padRight(t.getTranId(), 16))
                    .append(' ')
                    .append(padRight(t.getDescription(), 49))
                    .append('$')
                    .append(picZv99TrailingSign(amt))
                    .append('\n');
        }

        sb.append(dashes).append('\n');
        sb.append("Total EXP:").append(" ".repeat(56)).append('$').append(picZv99TrailingSign(totalAmt)).append('\n');
        sb.append("*".repeat(32)).append("END OF STATEMENT").append("*".repeat(32)).append('\n');
        return sb.toString();
    }

    private static String renderHtmlStatement(String stName, String stAdd1, String stAdd2, String stAdd3,
                                              String stAcctId, String stCurrBal, String stFico,
                                              List<Transaction> txns) {
        StringBuilder sb = new StringBuilder();
        htmlLine(sb, "<!DOCTYPE html>");
        htmlLine(sb, "<html lang=\"en\">");
        htmlLine(sb, "<head>");
        htmlLine(sb, "<meta charset=\"utf-8\">");
        htmlLine(sb, "<title>HTML Table Layout</title>");
        htmlLine(sb, "</head>");
        htmlLine(sb, "<body style=\"margin:0px;\">");
        htmlLine(sb, "<table  align=\"center\" frame=\"box\" style=\"width:70%; font:12px Segoe UI,sans-serif;\">");
        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#1d1d96b3;\">");
        htmlLine(sb, "<h3>Statement for Account Number: " + stAcctId + "</h3>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");
        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#FFAF33;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Bank of XYZ</p>");
        htmlLine(sb, "<p>410 Terry Ave N</p>");
        htmlLine(sb, "<p>Seattle WA 99999</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");
        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#f2f2f2;\">");

        String l23Name = padRight(stName, 50);
        htmlLine(sb, "<p style=\"font-size:16px\">" + upToDoubleSpace(l23Name) + "  </p>");
        htmlLine(sb, "<p>" + upToDoubleSpace(stAdd1) + "  </p>");
        htmlLine(sb, "<p>" + upToDoubleSpace(stAdd2) + "  </p>");
        htmlLine(sb, "<p>" + upToDoubleSpace(stAdd3) + "  </p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");

        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#33FFD1; text-align:center;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Basic Details</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");
        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#f2f2f2;\">");
        htmlLine(sb, "<p>Account ID         : " + stAcctId + "</p>");
        htmlLine(sb, "<p>Current Balance    : " + stCurrBal + "</p>");
        htmlLine(sb, "<p>FICO Score         : " + stFico + "</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");

        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#33FFD1; text-align:center;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Transaction Summary</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");
        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td style=\"width:25%; padding:0px 5px; background-color:#33FF5E; text-align:left;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Tran ID</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "<td style=\"width:55%; padding:0px 5px; background-color:#33FF5E; text-align:left;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Tran Details</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "<td style=\"width:20%; padding:0px 5px; background-color:#33FF5E; text-align:right;\">");
        htmlLine(sb, "<p style=\"font-size:16px\">Amount</p>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");

        for (Transaction t : txns) {
            BigDecimal amt = t.getAmount() == null ? BigDecimal.ZERO : t.getAmount();
            htmlLine(sb, "<tr>");
            htmlLine(sb, "<td style=\"width:25%; padding:0px 5px; background-color:#f2f2f2; text-align:left;\">");
            htmlLine(sb, "<p>" + padRight(t.getTranId(), 16) + "</p>");
            htmlLine(sb, "</td>");
            htmlLine(sb, "<td style=\"width:55%; padding:0px 5px; background-color:#f2f2f2; text-align:left;\">");
            htmlLine(sb, "<p>" + padRight(t.getDescription(), 49) + "</p>");
            htmlLine(sb, "</td>");
            htmlLine(sb, "<td style=\"width:20%; padding:0px 5px; background-color:#f2f2f2; text-align:right;\">");
            htmlLine(sb, "<p>" + picZv99TrailingSign(amt) + "</p>");
            htmlLine(sb, "</td>");
            htmlLine(sb, "</tr>");
        }

        htmlLine(sb, "<tr>");
        htmlLine(sb, "<td colspan=\"3\" style=\"padding:0px 5px;background-color:#1d1d96b3;\">");
        htmlLine(sb, "<h3>End of Statement</h3>");
        htmlLine(sb, "</td>");
        htmlLine(sb, "</tr>");
        htmlLine(sb, "</table>");
        htmlLine(sb, "</body>");
        htmlLine(sb, "</html>");
        return sb.toString();
    }

    private static void htmlLine(StringBuilder sb, String content) {
        sb.append(padRight(content, HTML_WIDTH)).append('\n');
    }

    @Bean
    @StepScope
    public CreaStmtWriter cbstm03aWriter(BatchStatementRepository statementRepo) {
        return new CreaStmtWriter(statementRepo);
    }

    public static class CreaStmtWriter implements ItemWriter<StatementOutput>, StepExecutionListener {
        private final BatchStatementRepository statementRepo;
        private long statementsGenerated;
        private long totalTransactions;

        public CreaStmtWriter(BatchStatementRepository statementRepo) {
            this.statementRepo = statementRepo;
        }

        @Override
        public void write(Chunk<? extends StatementOutput> chunk) {
            List<BatchStatementDoc> docs = chunk.getItems().stream()
                    .map(StatementOutput::document)
                    .toList();
            for (StatementOutput o : chunk.getItems()) {
                statementsGenerated++;
                totalTransactions += o.transactionCount();
            }
            if (!docs.isEmpty()) {
                statementRepo.saveAll(docs);
            }
        }

        @Override
        public ExitStatus afterStep(StepExecution stepExecution) {
            var jobCtx = stepExecution.getJobExecution().getExecutionContext();
            jobCtx.putLong("statementsGenerated", statementsGenerated);
            jobCtx.putLong("totalTransactions", totalTransactions);
            log.info("CBSTM03A finished: statementsGenerated={}, totalTransactions={}",
                    statementsGenerated, totalTransactions);
            return stepExecution.getExitStatus();
        }
    }
}
