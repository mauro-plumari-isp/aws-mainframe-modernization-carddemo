# CardDemo — migrazione COBOL/CICS/JCL/VSAM → Rust + MongoDB

Migrazione dell'applicazione mainframe CardDemo (`../app/`) a un workspace Rust con MongoDB e una UI web
che sostituisce le mappe BMS 3270. Le estensioni opzionali Db2/IMS/MQ (`app/app-*`) sono escluse.

## Struttura

| Path | Sostituisce | Contenuto |
|---|---|---|
| `crates/carddemo-core` | copybook `app/cpy/*`, CSUTLDTC, CSDAT01Y | modelli serde, `Money` (COMP-3/zoned → `rust_decimal`, Decimal128 in MongoDB), codec zoned-decimal, date, indici (chiavi KSDS / AIX) |
| `crates/carddemo-migrate` | JCL IDCAMS REPRO (ACCTFILE, CARDFILE, ..., DUSRSECJ) | caricamento di `app/data/ASCII` in MongoDB |
| `crates/carddemo-api` | programmi CICS online `CO*C` | API REST axum (contratto in [`docs/API.md`](docs/API.md)) |
| `crates/carddemo-batch` | JCL batch + programmi `CB*` | job runner CLI, worker, scheduler cron |
| `frontend/` | mappe BMS `app/bms/*` | UI React + TypeScript (Vite, nginx) |
| `e2e/` | — | test Playwright API + UI, script del video demo |
| `parity/` | — | golden file generati eseguendo il COBOL originale con GnuCOBOL |

## Avvio

```bash
# stack completo: MongoDB, seed automatico, API, batch worker, frontend
docker compose up -d --build        # UI http://localhost:3000, API http://localhost:8080/api
```

Utenti seed (da `app/jcl/DUSRSECJ.jcl`): `ADMIN001`..`ADMIN005` (admin), `USER0001`..`USER0005` (utente),
password `PASSWORD`. Le password sono salvate come hash Argon2. Le porte sono pubblicate solo su
`127.0.0.1`. Impostare `JWT_SECRET` per avere token validi tra riavvii dell'API.

Sviluppo senza Docker per l'applicazione:

```bash
docker run -d --name carddemo-mongo -p 127.0.0.1:27017:27017 public.ecr.aws/docker/library/mongo:7 --replSet rs0
docker exec carddemo-mongo mongosh --quiet --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"
cargo run -p carddemo-migrate -- --drop     # default: ../app/data/ASCII e ../app/jcl/DUSRSECJ.jcl
JWT_SECRET=dev cargo run -p carddemo-api
cargo run -p carddemo-batch -- worker       # oppure: cargo run -p carddemo-batch -- run POSTTRAN
```

`carddemo-migrate --if-empty` (usato dal servizio `seed`) salta il caricamento se il seed è completo e lo
ripete se è parziale; `--drop` cancella solo le collezioni che ricarica, dopo aver validato tutti i file.

## Test

| Livello | Comando |
|---|---|
| Unit, integrazione API su MongoDB, parità batch | `MONGODB_URI="mongodb://localhost:27017/?directConnection=true" cargo test --workspace` |
| Frontend | `cd frontend && npm ci && npm run lint && npm test && npm run build` |
| E2E (stack Compose + Playwright, API + UI) | `docker compose -f docker-compose.yml -f docker-compose.e2e.yml run --rm e2e` |

La CI (`.github/workflows/rust-app.yml`) esegue tutti e tre i livelli. I test di parità confrontano byte
per byte l'output dei job Rust con quello dei programmi COBOL compilati con GnuCOBOL
(`parity/README.md`).

Video demo: `scripts/record-demo.sh` → `docs/demo.mp4` (vedi `docs/DEMO.md`).

## Mappatura COBOL → Rust

### Dati (copybook / VSAM → modelli / collezioni MongoDB)

| Copybook | File VSAM (KSDS / AIX) | Modello `carddemo-core` | Collezione | Indici |
|---|---|---|---|---|
| CVACT01Y | ACCTDATA | `Account` | `accounts` | `acctId` unico |
| CVACT02Y | CARDDATA + AIX per conto | `Card` | `cards` | `cardNum` unico, `acctId+cardNum` |
| CVACT03Y | CARDXREF + AIX per conto | `CardXref` | `card_xref` | `cardNum` unico, `acctId`, `custId` |
| CVCUS01Y / CUSTREC | CUSTDATA | `Customer` | `customers` | `custId` unico, `ssn` |
| CVTRA05Y | TRANSACT + AIX per data | `Transaction` | `transactions` | `tranId` unico, `procTs`, `cardNum+tranId` |
| CVTRA06Y | DALYTRAN (sequenziale) | `Transaction` | `daily_transactions` | `tranId` |
| CVTRA01Y | TCATBALF | `TranCatBalance` | `tran_cat_balances` | `acctId+typeCd+catCd` unico |
| CVTRA02Y | DISCGRP | `DisclosureGroup` | `disclosure_groups` | `acctGroupId+tranTypeCd+tranCatCd` unico |
| CVTRA03Y | TRANTYPE | `TransactionType` | `transaction_types` | `typeCd` unico |
| CVTRA04Y | TRANCATG | `TransactionCategory` | `transaction_categories` | `typeCd+catCd` unico |
| CSUSR01Y | USRSEC | `User` | `users` | `userId` unico |
| — (JES / Control-M) | — | `BatchJob` | `batch_jobs` | `jobId` unico, `status+submittedAt` |

Campi `PIC S9(n)V99` (COMP-3 o zoned con overpunch) → `Money` (`rust_decimal`, scala 2): stringa
`"-12.50"` in JSON, `Decimal128` in MongoDB, nessun `f64`. Date `PIC X(10)` → stringhe ISO validate come
CSUTLDTC; timestamp DB2-like `YYYY-MM-DD-HH.MM.SS.nnnnnn` conservati.

### Online (CICS → REST)

Tabella completa programma → handler → endpoint: [`docs/MAPPING-api.md`](docs/MAPPING-api.md).
Messaggi di errore, campi BMS in errore (`field`), paginazione a 7/10 righe e regole di validazione
seguono il COBOL.

### Schermate (BMS → frontend)

Ogni mappa BMS (`app/bms/*.bms`) è una pagina React; i campi conservano il nome BMS come `data-testid`
(`USERID`, `ACCTSID`, `CRDNUM1`, `TRNID01`, `ERRMSG`, ...) e i tasti funzione restano attivi
(Enter, F3, F4, F5, F7/F8 per la paginazione, F12). Dettaglio in `frontend/README.md`.

### Batch (JCL → `carddemo-batch`)

Tabella completa job → programma → modulo Rust → collezioni/artifact:
[`docs/MAPPING-batch.md`](docs/MAPPING-batch.md). Job: `POSTTRAN`, `INTCALC`, `COMBTRAN`, `CREASTMT`,
`TRANREPT`, `TRANBKP`, `CBEXPORT`, `CBIMPORT`. I job si lanciano da CLI (`run`, con RETURN-CODE COBOL
come exit code), dall'API/UI admin (coda `batch_jobs` consumata dal worker) o via cron
(`worker --schedule`).

## Differenze note rispetto al mainframe

- Password utente con hash Argon2 invece che in chiaro (USRSEC); sessione = JWT con revoca al sign-off.
- Nei dati di esempio `ACCT-GROUP-ID` è vuoto (il valore `A000000000` sta nel campo ZIP): il calcolo
  interessi usa il gruppo `DEFAULT`, come fa CBACT04C.
- Il bill payment su MongoDB standalone usa un update condizionale + compensazione invece di SYNCPOINT.
