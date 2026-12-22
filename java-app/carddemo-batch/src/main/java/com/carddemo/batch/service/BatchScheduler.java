package com.carddemo.batch.service;

import com.carddemo.batch.job.creastmt.CreaStmtJobConfig;
import com.carddemo.batch.job.intcalc.IntCalcJobConfig;
import com.carddemo.batch.job.posttran.PostTranJobConfig;
import com.carddemo.batch.job.tranrept.TranReptJobConfig;
import java.time.LocalDate;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Optional cron-driven scheduling for CardDemo batch jobs (disabled by default via cron="-").
 */
@Component
public class BatchScheduler {

    private static final Logger log = LoggerFactory.getLogger(BatchScheduler.class);

    private final BatchJobService jobService;

    public BatchScheduler(BatchJobService jobService) {
        this.jobService = jobService;
    }

    @Scheduled(cron = "${carddemo.batch.schedule.posttran:-}")
    public void scheduledPostTran() {
        log.info("Running scheduled POSTTRAN");
        jobService.launchJob(PostTranJobConfig.JOB_NAME, Map.of());
    }

    @Scheduled(cron = "${carddemo.batch.schedule.intcalc:-}")
    public void scheduledIntCalc() {
        log.info("Running scheduled INTCALC");
        jobService.launchJob(IntCalcJobConfig.JOB_NAME, Map.of("parmDate", LocalDate.now().toString()));
    }

    @Scheduled(cron = "${carddemo.batch.schedule.tranrept:-}")
    public void scheduledTranRept() {
        log.info("Running scheduled TRANREPT");
        LocalDate today = LocalDate.now();
        jobService.launchJob(TranReptJobConfig.JOB_NAME, Map.of(
                "startDate", today.withDayOfMonth(1).toString(),
                "endDate", today.toString()));
    }

    @Scheduled(cron = "${carddemo.batch.schedule.creastmt:-}")
    public void scheduledCreaStmt() {
        log.info("Running scheduled CREASTMT");
        jobService.launchJob(CreaStmtJobConfig.JOB_NAME, Map.of());
    }
}
