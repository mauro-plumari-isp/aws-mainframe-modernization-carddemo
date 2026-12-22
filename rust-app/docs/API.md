# CardDemo REST API contract

Authoritative contract between `carddemo-api` (backend), `frontend/` and `e2e/`.
Base path: `/api`. All bodies are JSON, field names camelCase, exactly as the
`carddemo-core::models` structs serialize. Amounts (`Money`) are **strings** with
2 decimals (`"-12.50"`); requests also accept JSON numbers.

## Conventions

* **Auth**: `Authorization: Bearer <jwt>` on every endpoint except `POST /api/auth/signon`
  and `GET /api/health`. JWT is HS256 signed with `JWT_SECRET`; claims
  `{ sub: userId, userType: "A"|"U", firstName, lastName, exp, jti }`.
* **Errors**: non-2xx responses have body
  `{ "error": "<message>", "field": "<BMS field name or null>" }`.
  `error` reproduces the COBOL `WS-MESSAGE`/`ERRMSG` text where one exists
  (e.g. `"Wrong Password. Try again ..."`, `"User not found. Try again ..."`);
  `field` is the BMS field where CICS would have put the cursor (e.g. `"PASSWD"`).
  Status codes: 400 validation, 401 unauthenticated, 403 wrong user type,
  404 record not found (`NOTFND`), 409 duplicate key (`DUPKEY`/`DUPREC`),
  500 other.
* **Pagination** (replaces STARTBR/READNEXT/READPREV + PF7/PF8):
  query `page` (1-based, default 1), `pageSize` (default = rows on the BMS screen),
  plus an optional start key filter (`startTranId`, `startUserId`, ...: records with
  key `>=` value, like the "Search" field on the list screens).
  Response:
  ```json
  { "items": [...], "page": 1, "pageSize": 10, "hasPrev": false, "hasNext": true }
  ```
  When PF7 is pressed on page 1 the frontend shows `"You are already at the top of the page..."`,
  and PF8 with `hasNext=false` shows `"You are already at the bottom of the page..."`.
* Admin-only endpoints return 403 for `userType = "U"`.

## Health

`GET /api/health` → `200 { "status": "ok" }`

## Sign-on (COSGN00C) / sign-off

`POST /api/auth/signon` `{ "userId": "user0001", "password": "password" }`
User id and password are upper-cased before lookup (as COSGN00C does).
→ `200 { "token", "userId", "userType", "firstName", "lastName" }`
Errors: empty id → 400 `"Please enter User ID ..."` field `USERID`; empty password →
400 `"Please enter Password ..."` field `PASSWD`; unknown user → 401
`"User not found. Try again ..."`; bad password → 401 `"Wrong Password. Try again ..."`.

`POST /api/auth/signoff` → `204` (token `jti` stored in `revoked_tokens` until it expires, TTL index;
survives API restarts).

`GET /api/auth/me` → `200 { userId, userType, firstName, lastName }`

## Menus (COMEN01C / COADM01C, copybooks COMEN02Y / COADM02Y)

`GET /api/menu` → menu for the caller's user type:
```json
{ "title": "Main Menu", "options": [
  { "num": 1, "name": "Account View", "program": "COACTVWC", "route": "/accounts/view" }, ... ] }
```
Regular user (COMEN02Y, options 1–10; the IMS/MQ option 11 `COPAUS0C` is out of scope):
1 Account View (COACTVWC) `/accounts/view`, 2 Account Update (COACTUPC) `/accounts/update`,
3 Credit Card List (COCRDLIC) `/cards`, 4 Credit Card View (COCRDSLC) `/cards/view`,
5 Credit Card Update (COCRDUPC) `/cards/update`, 6 Transaction List (COTRN00C) `/transactions`,
7 Transaction View (COTRN01C) `/transactions/view`, 8 Transaction Add (COTRN02C) `/transactions/add`,
9 Transaction Reports (CORPT00C) `/reports`, 10 Bill Payment (COBIL00C) `/bill-payment`.
Admin (COADM02Y, options 1–4; Db2 options 5–6 out of scope):
1 User List (COUSR00C) `/users`, 2 User Add (COUSR01C) `/users/add`,
3 User Update (COUSR02C) `/users/update`, 4 User Delete (COUSR03C) `/users/delete`.
The admin menu additionally gets `5 Batch Jobs` `/batch` (replaces JCL submission; not in COBOL).

## Accounts (COACTVWC / COACTUPC)

`GET /api/accounts/{acctId}` →
```json
{ "account": Account, "customer": Customer, "cards": [Card] }
```
Account → customer resolution follows COACTVWC: CARDXREF AIX by acctId → custId → CUSTDATA.
Errors: non-numeric / zero id → 400 `"Account Filter must  be a non-zero 11 digit number"` field `ACCTSID`;
not in xref → 404 `"Did not find this account in account card xref file"`.

`PUT /api/accounts/{acctId}` body
`{ "account": Account, "customer": Customer, "originalAccount": Account, "originalCustomer": Customer }` →
`200 { "account", "customer", "message": "Changes committed to database" }`.
Validations replicate COACTUPC 1200-EDIT-MAP-INPUTS (status Y/N, dates valid, signed amounts,
SSN parts, state/zip, phone `(999)999-9999`, FICO 300–850, names alphabetic, ...);
first failing field → 400 with COACTUPC message and BMS field name. If the stored
record changed since it was read, 409 `"Record changed by some one else. Please review"`
(`originalAccount`/`originalCustomer` are the records as read and are required: missing → 400;
both writes are conditional on them and run in one MongoDB transaction).
No change → 400 `"No change detected with respect to values fetched."`.

## Cards (COCRDLIC / COCRDSLC / COCRDUPC)

`GET /api/cards?acctId=&cardNum=&page=` (pageSize 7) → page of `Card`.
Optional filters as on COCRDLIC (acct 11 digits, card 16 digits, validated with the
COBOL messages).

`GET /api/cards/{cardNum}` → `Card` (COCRDSLC; 404 `"Did not find cards for this search condition"`).

`PUT /api/cards/{cardNum}` body `{ "acctId", "embossedName", "activeStatus", "expirationDate", "originalCard": Card }`
(`originalCard` = the card as read, required; changed since → 409 `"Record changed by some one else. Please review"`)
(COCRDUPC: name alphabetic + spaces, status Y/N, expiry month 1–12, year 1950–2099)
→ `200 { "card": Card, "message": "Changes committed to database" }`.

## Transactions (COTRN00C / COTRN01C / COTRN02C)

`GET /api/transactions?startTranId=&page=` (pageSize 10) → page of `Transaction` ordered by `tranId`.

`GET /api/transactions/{tranId}` → `Transaction` (404 `"Transaction ID NOT found..."`).

`POST /api/transactions` body:
```json
{ "acctId": "00000000001" | null, "cardNum": "..." | null, "typeCd": "01", "catCd": "0001",
  "source": "POS TERM", "desc": "...", "amt": "-12.50", "origDate": "2024-01-15",
  "procDate": "2024-01-15", "merchantId": "123456789", "merchantName": "...",
  "merchantCity": "...", "merchantZip": "...", "confirm": "Y" }
```
COTRN02C rules: one of acctId/cardNum required and resolved through CARDXREF;
amount format `-99999999.99`; dates `YYYY-MM-DD` validated; `confirm` must be `Y`
(otherwise 400 `"Confirm to add this transaction..."`). New `tranId` = highest existing
tranId + 1, zero-padded to 16 → `201 { "transaction": Transaction, "message": "Transaction added successfully.  Your Tran ID is <id>." }`.
Writing goes to `transactions` only (like the online program); balances are updated by POSTTRAN.

## Bill payment (COBIL00C)

`GET /api/bill-payment/{acctId}` → `{ "acctId", "currBal" }`.
`POST /api/bill-payment` `{ "acctId", "confirm": "Y" }`:
balance ≤ 0 → 400 `"You have nothing to pay..."`; otherwise writes a transaction
(type `02`, cat `2`, source `POS TERM`, desc `BILL PAYMENT - ONLINE`, amount = current balance,
merchant 999999999 / `BILL PAYMENT` / `N/A` / `N/A`, card from CARDXREF) and sets
`currBal = currBal - amount` → `200 { "transaction", "account", "message": "Payment successful.  Your Transaction ID is <id>." }`.
Balance update and transaction write run in one MongoDB transaction (CICS SYNCPOINT), so MongoDB must
run as a replica set; the balance is only updated if unchanged since read (otherwise 409).

## Users (COUSR00C–03C) — admin only

`GET /api/users?startUserId=&page=` (pageSize 10) → page of `{ userId, firstName, lastName, userType }`.
`GET /api/users/{userId}` → user (never returns `passwordHash`).
`POST /api/users` `{ userId, firstName, lastName, password, userType }` → 201
(`"User <id> has been added ..."`; duplicate → 409 `"User ID already exist..."`).
`PUT /api/users/{userId}` `{ firstName, lastName, password, userType }` → 200
(`"User <id> has been updated ..."`; nothing changed → 400 `"Please modify to update ..."`).
`DELETE /api/users/{userId}` → 200 (`"User <id> has been deleted ..."`).
All fields mandatory with COUSR messages (`"First Name can NOT be empty..."`, ...).

## Reports (CORPT00C)

`POST /api/reports` `{ "reportType": "monthly"|"yearly"|"custom", "startDate", "endDate", "confirm": "Y" }`
→ enqueues a `TRANREPT` batch job (CBTRN03C) for the date range and returns
`202 { "job": BatchJob, "message": "<Monthly|Yearly|Custom> report submitted for printing ..." }`.
Monthly = current month, yearly = current year, custom = validated dates.

## Batch jobs (replaces JCL submission / Control-M) — admin only (except GET of own report jobs)

`POST /api/batch/jobs` `{ "jobName": "POSTTRAN", "params": {} }` → `202 BatchJob` (status `PENDING`).
`GET /api/batch/jobs?page=` → page of `BatchJob`, newest first.
`GET /api/batch/jobs/{jobId}` → `BatchJob` (with `log` and `artifacts`).
`GET /api/batch/jobs/{jobId}/artifacts/{name}` → raw artifact content with its content type.

The API only inserts the job document into `batch_jobs`; `carddemo-batch worker`
picks up `PENDING` jobs, sets `RUNNING`, executes, and stores `COMPLETED`/`FAILED`,
`returnCode`, `log` and `artifacts`.

## Reference data

`GET /api/reference/transaction-types` → `[TransactionType]`
`GET /api/reference/transaction-categories` → `[TransactionCategory]`
