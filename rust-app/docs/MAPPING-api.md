# COBOL / CICS → Rust API Mapping (`carddemo-api`)

| COBOL Program / Copybook | CICS Tran | Rust Module & Handler(s) | REST Endpoint(s) |
|---|---|---|---|
| `app/cbl/COSGN00C.cbl` | `CC00` | `carddemo-api/src/auth.rs` (`signon`, `signoff`, `me`) | `POST /api/auth/signon`, `POST /api/auth/signoff`, `GET /api/auth/me` |
| `app/cbl/COMEN01C.cbl` + `COMEN02Y.cpy` | `CM00` | `carddemo-api/src/routes/mod.rs` (`menu`) | `GET /api/menu` (user type `U`) |
| `app/cbl/COADM01C.cbl` + `COADM02Y.cpy` | `CA00` | `carddemo-api/src/routes/mod.rs` (`menu`) | `GET /api/menu` (user type `A`) |
| `app/cbl/COACTVWC.cbl` | `CAVW` | `carddemo-api/src/routes/accounts.rs` (`get_account`) | `GET /api/accounts/{acctId}` |
| `app/cbl/COACTUPC.cbl` + `CSLKPCDY.cpy` + `CSUTLDPY.cpy` | `CAUP` | `carddemo-api/src/routes/accounts.rs` (`update_account`), `routes/lookups.rs` | `PUT /api/accounts/{acctId}` |
| `app/cbl/COCRDLIC.cbl` | `CCLI` | `carddemo-api/src/routes/cards.rs` (`list_cards`) | `GET /api/cards` |
| `app/cbl/COCRDSLC.cbl` | `CCDL` | `carddemo-api/src/routes/cards.rs` (`get_card`) | `GET /api/cards/{cardNum}` |
| `app/cbl/COCRDUPC.cbl` | `CCUP` | `carddemo-api/src/routes/cards.rs` (`update_card`) | `PUT /api/cards/{cardNum}` |
| `app/cbl/COTRN00C.cbl` | `CT00` | `carddemo-api/src/routes/transactions.rs` (`list_transactions`) | `GET /api/transactions` |
| `app/cbl/COTRN01C.cbl` | `CT01` | `carddemo-api/src/routes/transactions.rs` (`get_transaction`) | `GET /api/transactions/{tranId}` |
| `app/cbl/COTRN02C.cbl` | `CT02` | `carddemo-api/src/routes/transactions.rs` (`add_transaction`, `insert_next_transaction`) | `POST /api/transactions` |
| `app/cbl/COBIL00C.cbl` | `CB00` | `carddemo-api/src/routes/bill_payment.rs` (`get_bill_payment`, `pay_bill`) | `GET /api/bill-payment/{acctId}`, `POST /api/bill-payment` |
| `app/cbl/COUSR00C.cbl` | `CU00` | `carddemo-api/src/routes/users.rs` (`list_users`, `get_user`) | `GET /api/users`, `GET /api/users/{userId}` |
| `app/cbl/COUSR01C.cbl` | `CU01` | `carddemo-api/src/routes/users.rs` (`add_user`) | `POST /api/users` |
| `app/cbl/COUSR02C.cbl` | `CU02` | `carddemo-api/src/routes/users.rs` (`update_user`) | `PUT /api/users/{userId}` |
| `app/cbl/COUSR03C.cbl` | `CU03` | `carddemo-api/src/routes/users.rs` (`delete_user`) | `DELETE /api/users/{userId}` |
| `app/cbl/CORPT00C.cbl` | `CR00` | `carddemo-api/src/routes/reports.rs` (`submit_report`) | `POST /api/reports` |
| JCL / Control-M job submission | — | `carddemo-api/src/routes/batch.rs` (`submit_job`, `list_jobs`, `get_job`, `get_artifact`) | `POST /api/batch/jobs`, `GET /api/batch/jobs`, `GET /api/batch/jobs/{jobId}`, `GET /api/batch/jobs/{jobId}/artifacts/{name}` |
| `TRANTYPE` / `TRANCATG` VSAM reference files | — | `carddemo-api/src/routes/mod.rs` (`list_transaction_types`, `list_transaction_categories`) | `GET /api/reference/transaction-types`, `GET /api/reference/transaction-categories` |

## Key Design Decisions

- **Monetary precision (`COMP-3` / zoned decimal → `Money`)**: All currency fields use `carddemo_core::Money` (`rust_decimal::Decimal`), serialized as 2-decimal strings in JSON and `Decimal128` in MongoDB (`Money::to_bson()`).
- **Transaction ID generation (`COTRN02C` / `COBIL00C`)**: Queries the highest `tranId` descending, increments by 1, zero-pads to 16 digits, and retries up to 16 times on MongoDB duplicate-key errors (`E11000`).
- **Bill payment atomicity (`COBIL00C`)**: Standalone MongoDB does not support multi-document transactions, so `pay_bill` performs an optimistic conditional `find_one_and_update` matching `{ acctId, currBal: original }` (setting `currBal = 0.00`), then inserts the payment transaction; if the transaction insert fails, it compensates by restoring `currBal` via `$inc`.
- **Auth & token revocation**: HS256 JWTs with `jti` claims; `POST /api/auth/signoff` records the `jti` in an in-memory revocation set so subsequent requests with the signed-off token return `401`.
