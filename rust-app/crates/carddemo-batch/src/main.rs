//! `carddemo-batch` CLI — synchronous batch runner and asynchronous MongoDB job worker.

use anyhow::{bail, Context, Result};
use carddemo_batch::{
    parse_schedule, run_and_record_job, run_worker, ScheduleEntry, SUPPORTED_JOBS,
};
use carddemo_core::db::Db;
use clap::{Parser, Subcommand};
use serde_json::{Map, Value};
use std::process::ExitCode;
use std::time::Duration;
use tracing_subscriber::EnvFilter;

#[derive(Parser, Debug)]
#[command(
    name = "carddemo-batch",
    about = "CardDemo Batch Engine (COBOL/JCL migration)"
)]
struct Cli {
    /// MongoDB connection URI (env: MONGODB_URI)
    #[arg(long, env = "MONGODB_URI", default_value = "mongodb://localhost:27017")]
    mongo_uri: String,

    /// MongoDB database name (env: MONGODB_DB)
    #[arg(long, env = "MONGODB_DB", default_value = "carddemo")]
    mongo_db: String,

    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// Run a batch job synchronously, record it in `batch_jobs`, print SYSOUT, and exit with COBOL RETURN-CODE.
    Run {
        /// Job name (e.g. POSTTRAN, INTCALC, COMBTRAN, TRANBKP, CREASTMT, TRANREPT, CBEXPORT, CBIMPORT)
        job: String,

        /// Job parameters as key=value pairs (repeatable)
        #[arg(long = "param", value_name = "KEY=VALUE")]
        params: Vec<String>,

        /// Username recorded as submittedBy in `batch_jobs`
        #[arg(long, default_value = "cli")]
        submitted_by: String,
    },

    /// Poll `batch_jobs` for PENDING jobs, execute them, and store logs/artifacts.
    Worker {
        /// Polling interval in milliseconds
        #[arg(long, default_value_t = 1000)]
        poll_ms: u64,

        /// Optional cron schedule(s) in the form "<min> <hour> <dom> <month> <dow>=<JOB>"
        #[arg(long = "schedule", value_name = "CRON=JOB")]
        schedules: Vec<String>,
    },

    /// List all supported batch job names.
    List,
}

fn parse_params(raw: &[String]) -> Result<Value> {
    let mut map = Map::new();
    for item in raw {
        let (k, v) = item
            .split_once('=')
            .with_context(|| format!("--param must be KEY=VALUE, got '{item}'"))?;
        let val = if v == "true" {
            Value::Bool(true)
        } else if v == "false" {
            Value::Bool(false)
        } else {
            Value::String(v.to_string())
        };
        map.insert(k.trim().to_string(), val);
    }
    Ok(Value::Object(map))
}

#[tokio::main]
async fn main() -> ExitCode {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .with_writer(std::io::stderr)
        .init();

    match run().await {
        Ok(rc) => ExitCode::from(rc.clamp(0, 255) as u8),
        Err(e) => {
            eprintln!("ERROR: {e:#}");
            ExitCode::from(16)
        }
    }
}

async fn run() -> Result<i32> {
    let cli = Cli::parse();

    if matches!(cli.command, Command::List) {
        for name in SUPPORTED_JOBS {
            println!("{name}");
        }
        return Ok(0);
    }

    let db = Db::connect(&cli.mongo_uri, &cli.mongo_db).await?;
    db.ensure_indexes().await?;

    match cli.command {
        Command::Run {
            job,
            params,
            submitted_by,
        } => {
            let params_json = parse_params(&params)?;
            let record = run_and_record_job(&db, &job, params_json, &submitted_by).await?;
            for line in &record.log {
                println!("{line}");
            }
            Ok(record.return_code.unwrap_or(16))
        }
        Command::Worker { poll_ms, schedules } => {
            let mut parsed: Vec<ScheduleEntry> = Vec::with_capacity(schedules.len());
            for s in &schedules {
                parsed.push(parse_schedule(s)?);
            }
            if poll_ms == 0 {
                bail!("--poll-ms must be > 0");
            }
            run_worker(&db, Duration::from_millis(poll_ms), &parsed).await?;
            Ok(0)
        }
        Command::List => unreachable!(),
    }
}
