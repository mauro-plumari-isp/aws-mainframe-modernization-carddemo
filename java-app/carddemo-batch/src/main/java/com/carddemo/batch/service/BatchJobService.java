package com.carddemo.batch.service;

import com.carddemo.batch.job.creastmt.CreaStmtJobConfig;
import com.carddemo.batch.job.intcalc.IntCalcJobConfig;
import com.carddemo.batch.job.posttran.PostTranJobConfig;
import com.carddemo.batch.job.tranrept.TranReptJobConfig;
import com.carddemo.batch.model.BatchExecutionDoc;
import com.carddemo.batch.model.BatchRejectDoc;
import com.carddemo.batch.model.BatchReportDoc;
import com.carddemo.batch.model.BatchStatementDoc;
import com.carddemo.batch.repository.BatchExecutionRepository;
import com.carddemo.batch.repository.BatchRejectRepository;
import com.carddemo.batch.repository.BatchReportRepository;
import com.carddemo.batch.repository.BatchStatementRepository;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.JobExecution;
import org.springframework.batch.core.JobParameters;
import org.springframework.batch.core.JobParametersBuilder;
import org.springframework.batch.core.StepExecution;
import org.springframework.batch.core.launch.JobLauncher;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

@Service
public class BatchJobService {

    public record JobMetadata(String jobName, String description, List<String> cobolPrograms, String jcl) {
    }

    private final JobLauncher jobLauncher;
    private final Map<String, Job> jobsByName;
    private final List<JobMetadata> catalog;
    private final BatchExecutionRepository executionRepo;
    private final BatchRejectRepository rejectRepo;
    private final BatchStatementRepository statementRepo;
    private final BatchReportRepository reportRepo;

    public BatchJobService(
            JobLauncher jobLauncher,
            @Qualifier("postTranJob") Job postTranJob,
            @Qualifier("intCalcJob") Job intCalcJob,
            @Qualifier("tranReptJob") Job tranReptJob,
            @Qualifier("creaStmtJob") Job creaStmtJob,
            BatchExecutionRepository executionRepo,
            BatchRejectRepository rejectRepo,
            BatchStatementRepository statementRepo,
            BatchReportRepository reportRepo) {
        this.jobLauncher = jobLauncher;
        this.jobsByName = Map.of(
                PostTranJobConfig.JOB_NAME, postTranJob,
                IntCalcJobConfig.JOB_NAME, intCalcJob,
                TranReptJobConfig.JOB_NAME, tranReptJob,
                CreaStmtJobConfig.JOB_NAME, creaStmtJob);
        this.catalog = List.of(
                new JobMetadata(PostTranJobConfig.JOB_NAME,
                        "Verify and post daily transactions, update account and category balances, record rejects",
                        List.of("CBTRN01C", "CBTRN02C"), "POSTTRAN.jcl"),
                new JobMetadata(IntCalcJobConfig.JOB_NAME,
                        "Calculate monthly interest per category balance, generate interest transactions, reset cycle amounts",
                        List.of("CBACT04C"), "INTCALC.jcl"),
                new JobMetadata(TranReptJobConfig.JOB_NAME,
                        "Generate 133-column transaction detail report for a date range",
                        List.of("CBTRN03C"), "TRANREPT.jcl"),
                new JobMetadata(CreaStmtJobConfig.JOB_NAME,
                        "Generate plain-text and HTML account statements for all cards",
                        List.of("CBSTM03A", "CBSTM03B"), "CREASTMT.JCL"));
        this.executionRepo = executionRepo;
        this.rejectRepo = rejectRepo;
        this.statementRepo = statementRepo;
        this.reportRepo = reportRepo;
    }

    public List<JobMetadata> listJobs() {
        return catalog;
    }

    public BatchExecutionDoc launchJob(String jobName, Map<String, Object> rawParams) {
        String key = jobName == null ? "" : jobName.trim().toUpperCase(Locale.ROOT);
        Job job = jobsByName.get(key);
        if (job == null) {
            throw new UnknownJobException(jobName);
        }

        String executionId = UUID.randomUUID().toString();
        Map<String, Object> userParams = rawParams == null ? Map.of() : new LinkedHashMap<>(rawParams);

        JobParametersBuilder builder = new JobParametersBuilder()
                .addString("executionId", executionId)
                .addLong("runTimestamp", System.currentTimeMillis());
        userParams.forEach((k, v) -> {
            if (v != null && !"executionId".equals(k) && !"runTimestamp".equals(k)) {
                builder.addString(k, String.valueOf(v));
            }
        });
        JobParameters jobParameters = builder.toJobParameters();

        try {
            JobExecution exec = jobLauncher.run(job, jobParameters);
            BatchExecutionDoc doc = toExecutionDoc(executionId, key, userParams, exec);
            return executionRepo.save(doc);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to execute batch job " + key + ": " + e.getMessage(), e);
        }
    }

    public List<BatchExecutionDoc> listExecutions(String jobName) {
        if (jobName == null || jobName.isBlank()) {
            return executionRepo.findAllByOrderByStartTimeDesc();
        }
        return executionRepo.findByJobNameOrderByStartTimeDesc(jobName.trim().toUpperCase(Locale.ROOT));
    }

    public Optional<BatchExecutionDoc> getExecution(String executionId) {
        return executionRepo.findById(executionId);
    }

    public List<BatchStatementDoc> listStatements(Long acctId, String executionId) {
        if (acctId != null && executionId != null && !executionId.isBlank()) {
            return statementRepo.findByAcctIdAndExecutionIdOrderByCardNumAsc(acctId, executionId);
        }
        if (acctId != null) {
            return statementRepo.findByAcctIdOrderByGeneratedAtDesc(acctId);
        }
        if (executionId != null && !executionId.isBlank()) {
            return statementRepo.findByExecutionIdOrderByCardNumAsc(executionId);
        }
        return statementRepo.findAllByOrderByGeneratedAtDescCardNumAsc();
    }

    public List<BatchRejectDoc> listRejects(String executionId) {
        if (executionId != null && !executionId.isBlank()) {
            return rejectRepo.findByExecutionId(executionId);
        }
        return rejectRepo.findAll();
    }

    public Optional<BatchReportDoc> getReport(String executionId) {
        return reportRepo.findById(executionId);
    }

    private BatchExecutionDoc toExecutionDoc(String executionId,
                                             String jobName,
                                             Map<String, Object> userParams,
                                             JobExecution exec) {
        List<BatchExecutionDoc.StepSummary> steps = exec.getStepExecutions().stream()
                .map(this::toStepSummary)
                .toList();

        Map<String, Object> summary = new LinkedHashMap<>();
        exec.getExecutionContext().entrySet().stream()
                .filter(e -> !e.getKey().startsWith("batch.") && !e.getKey().contains("."))
                .forEach(e -> summary.put(e.getKey(), e.getValue()));

        LocalDateTime startTime = exec.getStartTime() != null ? exec.getStartTime() : LocalDateTime.now();
        LocalDateTime endTime = exec.getEndTime() != null ? exec.getEndTime() : LocalDateTime.now();

        return BatchExecutionDoc.builder()
                .executionId(executionId)
                .jobName(jobName)
                .status(exec.getStatus().name())
                .exitCode(exec.getExitStatus().getExitCode())
                .startTime(startTime)
                .endTime(endTime)
                .parameters(userParams)
                .steps(steps)
                .summary(summary)
                .build();
    }

    private BatchExecutionDoc.StepSummary toStepSummary(StepExecution se) {
        return BatchExecutionDoc.StepSummary.builder()
                .stepName(se.getStepName())
                .status(se.getStatus().name())
                .readCount(se.getReadCount())
                .writeCount(se.getWriteCount())
                .skipCount(se.getSkipCount())
                .filterCount(se.getFilterCount())
                .commitCount(se.getCommitCount())
                .build();
    }

    public static class UnknownJobException extends RuntimeException {
        public UnknownJobException(String jobName) {
            super("Unknown batch job: " + jobName);
        }
    }
}
