# CardDemo — Rust + MongoDB migration

Migration of the CardDemo mainframe application (COBOL / CICS / BMS / JCL / VSAM, see `../app/`)
to a Rust workspace backed by MongoDB, with a web UI replacing the 3270 BMS screens.

> Work in progress — see `docs/API.md` for the REST contract shared by all workstreams.

## Layout

| Path | Replaces | Content |
|---|---|---|
| `crates/carddemo-core` | `app/cpy/*` copybooks, CSUTLDTC, CSDAT01Y | serde models, `Money` (COMP-3/zoned → `rust_decimal`, stored as Decimal128), zoned-decimal codec, date helpers, MongoDB indexes (KSDS keys / AIX) |
| `crates/carddemo-migrate` | IDCAMS REPRO load JCLs (ACCTFILE, CARDFILE, ...) | loads `app/data/ASCII` into MongoDB |
| `crates/carddemo-api` | CICS online programs `CO*C` | axum REST API |
| `crates/carddemo-batch` | batch JCL + `CB*` programs | job runner / worker |
| `frontend/` | BMS maps `app/bms/*` | web UI |
| `e2e/` | — | end-to-end tests |

## Quick start (development)

```bash
docker run -d --name carddemo-mongo -p 27017:27017 public.ecr.aws/docker/library/mongo:7
cargo run -p carddemo-migrate -- --drop     # paths default to ../app/data/ASCII and ../app/jcl/DUSRSECJ.jcl
cargo test --workspace
```

Full stack: `docker compose up -d --build` (UI on :3000, API on :8080).
