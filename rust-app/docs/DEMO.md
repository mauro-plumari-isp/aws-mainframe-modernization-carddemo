# Video demo (`docs/demo.mp4`)

Registrato in modo automatico da `scripts/record-demo.sh` (Playwright + ffmpeg), su uno stack
Compose separato (`COMPOSE_PROJECT_NAME=carddemo-demo`) che non tocca i dati dello stack normale.

## Contenuto

| # | Sezione | Cosa si vede |
|---|---|---|
| 1 | Avvio stack | `docker compose up -d --build --wait`, `docker compose ps`, `GET /api/health`, seed automatico MongoDB |
| 2 | Signon | COSGN00 con utente `USER0001`, menu utente COMEN01 |
| 3 | Account → carta → transazione | COACTVW (view account), COCRDLI/COCRDSL (lista e dettaglio carta, PF7/PF8), COTRN02 (add transazione), COTRN00 (lista) |
| 4 | Batch | Saldi prima/dopo `POSTTRAN` (CBTRN02C) e `CREASTMT` (CBSTM03A/B) avviati da admin |
| 5 | Test | `cargo test --workspace` (unit + parità GnuCOBOL) e suite E2E Playwright (API + UI) su stack pulito |

## Rigenerare

Requisiti: Docker Compose, Node 22, ffmpeg, cargo. Fermare prima lo stack `carddemo` (stesse porte host).

```bash
cd rust-app
./scripts/record-demo.sh   # scrive docs/demo.mp4
```

Log intermedi in `e2e/demo/logs/`, clip grezze in `e2e/demo/out/`.
