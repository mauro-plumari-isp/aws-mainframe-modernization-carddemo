# CardDemo – Java 21 / Spring Boot / MongoDB

Modernization of the AWS CardDemo mainframe application (COBOL/CICS/JCL/VSAM) to:

| Mainframe | Java stack |
|---|---|
| CICS online programs (`app/cbl/CO*.cbl`) | `carddemo-api` – Spring Boot 3 REST API, Spring Security + JWT |
| BMS mapsets (`app/bms/*.bms`) | `frontend/` – React + Vite + TypeScript, PF-key equivalents on the keyboard |
| JCL + batch COBOL (`app/jcl`, `app/cbl/CB*.cbl`) | `carddemo-batch` – Spring Batch, chunk-oriented MongoDB readers/writers |
| VSAM KSDS/AIX (`app/cpy` copybooks) | `carddemo-domain` – Spring Data MongoDB documents + indexes |
| IDCAMS REPRO of `app/data` | `carddemo-migrate` – fixed-width ASCII loader into MongoDB |

The Db2/IMS/MQ extensions under `app/app-*` are out of scope.

## Quick start

```bash
cd java-app
docker compose up -d --build --wait     # mongo, migrate (seed), batch, api, frontend
open http://localhost:3000              # React UI   (API: http://localhost:8080/api)
```

Set `JWT_SECRET` (at least 32 bytes) to keep tokens valid across API restarts; without it the API signs with a random per-process key.
Only the UI (3000) and API (8080) are published; MongoDB is bound to 127.0.0.1 and the batch service is reachable only through the admin API.

Sign on with the users of `DUSRSECJ.jcl`: `ADMIN001` / `PASSWORD` (admin) or `USER0001` / `PASSWORD` (user).
The `migrate` container drops and reloads every collection from `app/data/ASCII` on each start.
If Maven Central rate-limits your network, pass a mirror: `MAVEN_MIRROR_URL=https://maven-central.storage-download.googleapis.com/maven2/ docker compose build`.

### Local development

```bash
docker compose up -d mongo migrate
mvn -B install                                      # all modules, unit + Testcontainers tests (needs Docker)
java -jar carddemo-batch/target/carddemo-batch-*.jar --server.port=8081
java -jar carddemo-api/target/carddemo-api-*.jar
cd frontend && npm ci && npm run dev                 # http://localhost:5173, proxies /api to :8080
cd e2e && npm ci && npx playwright test              # against BASE_URL (default http://localhost:3000)
```

## Modules

| Module | Content |
|---|---|
| `carddemo-domain` | Documents `Account`, `Customer`, `Card`, `CardXref`, `Transaction`, `DailyTransaction`, `TransactionType`, `TransactionCategory`, `TransactionCategoryBalance`, `DisclosureGroup`, `User`; `BigDecimal` for zoned/COMP-3 amounts, `LocalDate`/`LocalDateTime` for dates; copybook fixed-width + overpunch decoder |
| `carddemo-migrate` | Loads `acctdata`, `custdata`, `carddata`, `cardxref`, `dailytran`, `tcatbal`, `discgrp`, `trantype`, `trancatg` and the `DUSRSECJ` users (BCrypt) |
| `carddemo-api` | REST controllers, COBOL edit routines (`CobolEdits`, `CSLKPCDY` lookups), batch proxy |
| `carddemo-batch` | Jobs `POSTTRAN`, `INTCALC`, `TRANREPT`, `CREASTMT` + GnuCOBOL parity tests |
| `frontend` | One React screen per BMS map, ENTER/F3/F4/F5/F7/F8 key handling |
| `e2e` | Playwright suite run by `.github/workflows/java-app.yml` on the compose stack |
| `demo` | Comparison video tooling (original 3270 rendering vs new UI) |

The REST contract is in [`docs/API.md`](docs/API.md).

## COBOL program → Java mapping

| COBOL / JCL | CICS tran | BMS map | Java | Endpoint / job |
|---|---|---|---|---|
| `COSGN00C` | CC00 | `COSGN00` | `AuthController` | `POST /api/auth/signon` |
| `COMEN01C` + `COMEN02Y` | CM00 | `COMEN01` | `MenuController` | `GET /api/menu` (user) |
| `COADM01C` + `COADM02Y` | CA00 | `COADM01` | `MenuController` | `GET /api/menu` (admin) |
| `COACTVWC` | CAVW | `COACTVW` | `AccountService.view` | `GET /api/accounts/{acctId}` |
| `COACTUPC` | CAUP | `COACTUP` | `AccountService.update` | `PUT /api/accounts/{acctId}` |
| `COCRDLIC` | CCLI | `COCRDLI` | `CardController.list` | `GET /api/cards?acctId&cardNum&page` (7 rows, PF7/PF8) |
| `COCRDSLC` | CCDL | `COCRDSL` | `CardController.view` | `GET /api/cards/{cardNum}` |
| `COCRDUPC` | CCUP | `COCRDUP` | `CardController.update` | `PUT /api/cards/{cardNum}` |
| `COTRN00C` | CT00 | `COTRN00` | `TransactionController.list` | `GET /api/transactions?startTranId&page` (10 rows) |
| `COTRN01C` | CT01 | `COTRN01` | `TransactionController.view` | `GET /api/transactions/{tranId}` |
| `COTRN02C` | CT02 | `COTRN02` | `TransactionController.add` | `POST /api/transactions` |
| `COBIL00C` | CB00 | `COBIL00` | `BillPaymentController` | `GET /api/billpayment/{acctId}`, `POST /api/billpayment` |
| `CORPT00C` | CR00 | `CORPT00` | `ReportController` | `POST /api/reports` → job `TRANREPT` |
| `COUSR00C` | CU00 | `COUSR00` | `UserController.list` | `GET /api/users` |
| `COUSR01C` | CU01 | `COUSR01` | `UserController.add` | `POST /api/users` |
| `COUSR02C` | CU02 | `COUSR02` | `UserController.update` | `PUT /api/users/{userId}` |
| `COUSR03C` | CU03 | `COUSR03` | `UserController.delete` | `DELETE /api/users/{userId}` |
| `CBTRN01C` + `CBTRN02C` (`POSTTRAN.jcl`) | – | – | carddemo-batch | job `POSTTRAN` |
| `CBACT04C` (`INTCALC.jcl`) | – | – | carddemo-batch | job `INTCALC` |
| `CBTRN03C` (`TRANREPT.jcl`) | – | – | carddemo-batch | job `TRANREPT` |
| `CBSTM03A` + `CBSTM03B` (`CREASTMT.JCL`) | – | – | carddemo-batch | job `CREASTMT` |
| `CBACT01C`–`03C`, `CBCUS01C` (file dumps) | – | – | MongoDB queries | – |
| `ACCTFILE`, `CARDFILE`, `CUSTFILE`, `XREFFILE`, `TCATBALF`, `DUSRSECJ` … | – | – | carddemo-migrate | `migrate` compose service |

Batch jobs are launched by admins from the UI or via `POST /api/batch/jobs/{jobName}` (see `docs/API.md`).

## Behavioural notes

- Validation messages are the literal `WS-MESSAGE` / `WS-RETURN-MSG` texts of the COBOL programs, returned as `{"message", "field"}`; `field` is the input that receives the cursor.
- Sign-on upper-cases user id and password like `COSGN00C`; passwords are stored as BCrypt hashes of the upper-cased value.
- New transaction ids follow `COTRN02C`/`COBIL00C`: highest `TRAN-ID` + 1, zero-padded to 16 digits.
- Bill payment always pays the full current balance (type `02`, category `2`, merchant `999999999`).
- Optimistic locking (`@Version`) replaces the CICS `READ UPDATE` + compare used by `COACTUPC`/`COCRDUPC` ("Record changed by some one else. Please review").
- Sample-data quirk: in `acctdata.txt` the group id (`A000000000`) sits in the `ACCT-ADDR-ZIP` slot and `ACCT-GROUP-ID` is blank, exactly as on the mainframe.

## Comparison video

`../docs/demo.mp4` shows the original and the new application side by side. See [`../docs/README.md`](../docs/README.md)
for what each side is and how it was recorded.
