//! Asynchronous batch worker polling `batch_jobs` plus lightweight 5-field cron scheduler.

use anyhow::{bail, Context, Result};
use carddemo_core::{
    db::Db,
    models::{BatchJob, JobStatus},
};
use chrono::{DateTime, Datelike, Timelike, Utc};
use mongodb::{
    bson::{self, doc},
    options::{FindOneAndUpdateOptions, ReturnDocument},
};
use serde_json::json;
use std::time::Duration;
use tracing::{error, info, warn};
use uuid::Uuid;

use crate::jobs;

/// A single cron-scheduled batch job (`"<min> <hour> <dom> <month> <dow>=JOB"`).
#[derive(Debug, Clone)]
pub struct ScheduleEntry {
    pub cron: CronExpr,
    pub job_name: String,
    pub params: serde_json::Value,
}

#[derive(Debug, Clone)]
pub struct CronExpr {
    minutes: Vec<u32>,
    hours: Vec<u32>,
    days_of_month: Vec<u32>,
    months: Vec<u32>,
    days_of_week: Vec<u32>,
}

impl CronExpr {
    /// Parse a standard 5-field cron expression (`min hour dom month dow`).
    /// Supports `*`, `*/step`, single values, ranges `a-b`, and comma-separated lists.
    pub fn parse(expr: &str) -> Result<Self> {
        let parts: Vec<&str> = expr.split_whitespace().collect();
        if parts.len() != 5 {
            bail!("cron expression must have 5 fields (min hour dom month dow): '{expr}'");
        }
        Ok(Self {
            minutes: parse_field(parts[0], 0, 59)?,
            hours: parse_field(parts[1], 0, 23)?,
            days_of_month: parse_field(parts[2], 1, 31)?,
            months: parse_field(parts[3], 1, 12)?,
            days_of_week: parse_field(parts[4], 0, 6)?,
        })
    }

    pub fn matches(&self, dt: DateTime<Utc>) -> bool {
        let dow = dt.weekday().num_days_from_sunday();
        self.minutes.contains(&dt.minute())
            && self.hours.contains(&dt.hour())
            && self.days_of_month.contains(&dt.day())
            && self.months.contains(&dt.month())
            && self.days_of_week.contains(&dow)
    }
}

fn parse_field(field: &str, min: u32, max: u32) -> Result<Vec<u32>> {
    let mut vals = Vec::new();
    for item in field.split(',') {
        let (range_part, step) = match item.split_once('/') {
            Some((r, s)) => (r, s.parse::<u32>().context("invalid cron step")?),
            None => (item, 1),
        };
        if step == 0 {
            bail!("cron step cannot be 0");
        }
        let (start, end) = if range_part == "*" {
            (min, max)
        } else if let Some((a, b)) = range_part.split_once('-') {
            (
                a.parse::<u32>().context("invalid cron range start")?,
                b.parse::<u32>().context("invalid cron range end")?,
            )
        } else {
            let v = range_part.parse::<u32>().context("invalid cron value")?;
            (v, v)
        };
        if start < min || end > max || start > end {
            bail!("cron value {start}-{end} out of bounds {min}..={max}");
        }
        let mut v = start;
        while v <= end {
            if !vals.contains(&v) {
                vals.push(v);
            }
            v += step;
        }
    }
    Ok(vals)
}

/// Parse a CLI schedule spec `"<5-field cron>=<JOB>"`.
pub fn parse_schedule(spec: &str) -> Result<ScheduleEntry> {
    let (cron_str, job_str) = spec
        .split_once('=')
        .with_context(|| format!("schedule must be '<cron>=<JOB>', got '{spec}'"))?;
    let cron = CronExpr::parse(cron_str.trim())?;
    let job_name = job_str.trim().to_ascii_uppercase();
    if job_name.is_empty() {
        bail!("empty job name in schedule '{spec}'");
    }
    Ok(ScheduleEntry {
        cron,
        job_name,
        params: json!({}),
    })
}

/// Atomically claim the oldest `PENDING` job (`PENDING -> RUNNING`).
pub async fn claim_next_pending_job(db: &Db) -> Result<Option<BatchJob>> {
    let now = bson::to_bson(&Utc::now())?;
    let opts = FindOneAndUpdateOptions::builder()
        .sort(doc! { "submittedAt": 1 })
        .return_document(ReturnDocument::After)
        .build();
    let job = db
        .batch_jobs()
        .find_one_and_update(
            doc! { "status": "PENDING" },
            doc! {
                "$set": {
                    "status": "RUNNING",
                    "startedAt": now,
                }
            },
        )
        .with_options(opts)
        .await?;
    Ok(job)
}

/// Execute a claimed (`RUNNING`) `BatchJob` and persist final status, return code, log, and artifacts.
pub async fn execute_claimed_job(db: &Db, job: &BatchJob) -> Result<BatchJob> {
    info!(job_id = %job.job_id, job_name = %job.job_name, "executing batch job");
    let finished_at = Utc::now();

    let (status, return_code, log, artifacts) = match jobs::dispatch(
        db,
        &job.job_name,
        &job.job_id,
        &job.params,
    )
    .await
    {
        Ok(outcome) => {
            let status = if outcome.return_code <= 4 {
                JobStatus::Completed
            } else {
                JobStatus::Failed
            };
            (status, outcome.return_code, outcome.log, outcome.artifacts)
        }
        Err(err) => {
            error!(job_id = %job.job_id, job_name = %job.job_name, error = %err, "batch job failed");
            (
                JobStatus::Failed,
                16,
                format!("ABEND: {err:#}\n"),
                Vec::new(),
            )
        }
    };

    let mut updated = job.clone();
    updated.status = status;
    updated.return_code = Some(return_code);
    updated.finished_at = Some(finished_at);
    updated.log = log.lines().map(String::from).collect();
    updated.artifacts = artifacts;

    db.batch_jobs()
        .replace_one(doc! { "jobId": &updated.job_id }, &updated)
        .await?;

    info!(
        job_id = %updated.job_id,
        job_name = %updated.job_name,
        return_code,
        "batch job finished"
    );
    Ok(updated)
}

/// Claim and execute at most one pending job. Returns `Ok(Some(job))` if a job was processed.
pub async fn process_one_pending_job(db: &Db) -> Result<Option<BatchJob>> {
    if let Some(job) = claim_next_pending_job(db).await? {
        let done = execute_claimed_job(db, &job).await?;
        Ok(Some(done))
    } else {
        Ok(None)
    }
}

/// Run the polling worker loop until `ctrl_c` is received.
pub async fn run_worker(
    db: &Db,
    poll_interval: Duration,
    schedules: &[ScheduleEntry],
) -> Result<()> {
    info!(
        poll_ms = poll_interval.as_millis() as u64,
        schedules = schedules.len(),
        "carddemo-batch worker started"
    );

    let mut last_schedule_minute: Option<(i32, u32, u32, u32, u32)> = None;

    loop {
        // Trigger any matching cron schedules once per UTC minute
        if !schedules.is_empty() {
            let now = Utc::now();
            let key = (now.year(), now.month(), now.day(), now.hour(), now.minute());
            if last_schedule_minute != Some(key) {
                last_schedule_minute = Some(key);
                for entry in schedules {
                    if entry.cron.matches(now) {
                        let job = BatchJob {
                            job_id: Uuid::new_v4().to_string(),
                            job_name: entry.job_name.clone(),
                            status: JobStatus::Pending,
                            params: entry.params.clone(),
                            submitted_by: "scheduler".to_string(),
                            submitted_at: now,
                            started_at: None,
                            finished_at: None,
                            return_code: None,
                            log: Vec::new(),
                            artifacts: Vec::new(),
                        };
                        info!(job_id = %job.job_id, job_name = %job.job_name, "enqueuing scheduled job");
                        if let Err(e) = db.batch_jobs().insert_one(&job).await {
                            warn!(error = %e, "failed to enqueue scheduled job");
                        }
                    }
                }
            }
        }

        // Drain pending jobs before sleeping
        match process_one_pending_job(db).await {
            Ok(Some(_)) => continue,
            Ok(None) => {}
            Err(e) => warn!(error = %e, "error polling batch_jobs"),
        }

        tokio::select! {
            _ = tokio::time::sleep(poll_interval) => {}
            _ = tokio::signal::ctrl_c() => {
                info!("carddemo-batch worker shutting down");
                break;
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    #[test]
    fn test_cron_parse_and_match() {
        let entry = parse_schedule("0 2 * * 1-5=POSTTRAN").unwrap();
        assert_eq!(entry.job_name, "POSTTRAN");
        // 2026-12-22 is Tuesday (dow=2)
        let dt = Utc.with_ymd_and_hms(2026, 12, 22, 2, 0, 0).unwrap();
        assert!(entry.cron.matches(dt));
        let dt_wrong_hour = Utc.with_ymd_and_hms(2026, 12, 22, 3, 0, 0).unwrap();
        assert!(!entry.cron.matches(dt_wrong_hour));
        // 2026-12-20 is Sunday (dow=0)
        let dt_sun = Utc.with_ymd_and_hms(2026, 12, 20, 2, 0, 0).unwrap();
        assert!(!entry.cron.matches(dt_sun));
    }
}
