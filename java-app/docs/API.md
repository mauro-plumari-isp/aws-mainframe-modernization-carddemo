# CardDemo Java – API contract

Shared contract between `carddemo-api` (port 8080), `carddemo-batch` (port 8081, internal) and `frontend/`.

Conventions
- JSON, camelCase. Amounts are JSON numbers with 2 decimals (BigDecimal). Dates `YYYY-MM-DD`, timestamps `YYYY-MM-DDTHH:mm:ss[.SSSSSS]`.
- Auth: `Authorization: Bearer <jwt>` on everything except `POST /api/auth/signon`. JWT claims: `sub`=userId, `userType` (`A`|`U`).
- Errors: HTTP 4xx with `{"message": "<COBOL WS-MESSAGE text>", "field": "<input field name or null>"}`.
  Messages are taken verbatim from the COBOL programs (e.g. `"Wrong Password. Try again ..."`).
- Paged lists (PF7/PF8 equivalent): query `page` (0-based), `size`; optional start key (`startTranId`, `startUserId`, `cardNum`).
  Response: `{"content": [...], "page": 0, "size": 10, "hasPrev": false, "hasNext": true}`.
- Successful updates return the updated resource plus `"message"` where the COBOL program shows one.

## Auth / menu (COSGN00C, COMEN01C, COADM01C)
| Method | Path | Body / query | Response |
|---|---|---|---|
| POST | `/api/auth/signon` | `{userId, password}` (case-insensitive, upper-cased like COSGN00C) | `{token, userId, userType, firstName, lastName}`; 400 `Please enter User ID ...` / `Please enter Password ...`; 401 `User not found. Try again ...` / `Wrong Password. Try again ...` |
| GET | `/api/menu` | – | `{userType, options:[{num, name, program, path, adminOnly}]}` from COMEN02Y (user) / COADM02Y (admin) |

## Accounts (COACTVWC, COACTUPC)
| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/accounts/{acctId}` | – | `AccountView` |
| PUT | `/api/accounts/{acctId}` | `AccountView` (without `cards`) | updated `AccountView` + `message: "Changes committed to database"` |

`AccountView = {account: {acctId, activeStatus, currBal, creditLimit, cashCreditLimit, openDate, expirationDate, reissueDate, currCycCredit, currCycDebit, addrZip, groupId}, customer: {custId, firstName, middleName, lastName, addrLine1, addrLine2, addrLine3, addrStateCd, addrCountryCd, addrZip, phoneNum1, phoneNum2, ssn, govtIssuedId, dob, eftAccountId, priCardHolderInd, ficoCreditScore}, cards: ["<cardNum>", ...]}`

Phone numbers are `(999)999-9999`, SSN is 9 digits (`123456789`, shown as `123-45-6789`). Validation (400 + field) follows COACTUPC: status Y/N, amounts signed 9V2, dates valid, names alphabetic, US state code, zip numeric 5, phone area/prefix/line, SSN part1 not 000/666/900-999, FICO 300-850, primary holder Y/N.

## Cards (COCRDLIC, COCRDSLC, COCRDUPC)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/cards` | `acctId?`, `cardNum?` (start key), `page`, `size` (default 7) | page of `{cardNum, acctId, activeStatus, embossedName, expirationDate}` |
| GET | `/api/cards/{cardNum}` | `acctId?` | `{cardNum, acctId, cvvCd, embossedName, expirationDate, activeStatus}` |
| PUT | `/api/cards/{cardNum}` | `{acctId, embossedName, activeStatus, expiryMonth, expiryYear}` | updated card + `message: "Changes committed to database"`; 400 e.g. `Card name can only contain alphabets and spaces`, `Card Active Status must be Y or N`, `Card expiry month must be between 1 and 12`, `Invalid card expiry year` |

## Transactions (COTRN00C, COTRN01C, COTRN02C)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/transactions` | `startTranId?`, `page`, `size` (default 10) | page of `Transaction` |
| GET | `/api/transactions/{tranId}` | – | `Transaction` |
| POST | `/api/transactions` | `{acctId?, cardNum?, typeCd, catCd, source, description, amount:"-99999999.99", origDate, procDate, merchantId, merchantName, merchantCity, merchantZip, confirm:"Y"}` | 201 `{tranId, message: "Transaction added successfully.  Your Tran ID is <id>."}` |
| GET | `/api/transactions/types` | – | `[{typeCd, description}]` |
| GET | `/api/transactions/categories` | – | `[{typeCd, catCd, description}]` |

`Transaction = {tranId, typeCd, catCd, source, description, amount, merchantId, merchantName, merchantCity, merchantZip, cardNum, origTs, procTs}`

## Bill payment (COBIL00C)
| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/billpayment/{acctId}` | – | `{acctId, currBal}` |
| POST | `/api/billpayment` | `{acctId, confirm:"Y"}` | `{tranId, acctId, amount, currBal, message: "Payment successful.  Your Transaction ID is <id>."}`; 400 `You have nothing to pay...`, `Confirm to make a bill payment...` |

## Users – admin only (COUSR00C-03C)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/users` | `startUserId?`, `page`, `size` (default 10) | page of `{userId, firstName, lastName, userType}` |
| GET | `/api/users/{userId}` | – | user (no password) |
| POST | `/api/users` | `{userId, firstName, lastName, password, userType}` | 201 + `message: "User <id> has been added ..."` |
| PUT | `/api/users/{userId}` | `{firstName, lastName, password?, userType}` | 200 + `message: "User <id> has been updated ..."` |
| DELETE | `/api/users/{userId}` | – | 200 + `message: "User <id> has been deleted ..."` |

## Reports (CORPT00C → TRANREPT)
| Method | Path | Body / query | Response |
|---|---|---|---|
| POST | `/api/reports` | `{reportType: "MONTHLY"\|"YEARLY"\|"CUSTOM", startDate?, endDate?, confirm:"Y"}` | `JobExecution` of TRANREPT (report text in `summary.reportText`) |
| GET | `/api/reports` | – | list of past TRANREPT `JobExecution`s |

## Batch – admin only (proxied by the API to carddemo-batch)
`carddemo-api` forwards `/api/batch/**` unchanged (after JWT + admin check) to `${CARDDEMO_BATCH_URL}/batch/**`.
carddemo-batch itself serves `/batch/**` without authentication on the internal network.

| Method | Path (batch service) | Body / query | Response |
|---|---|---|---|
| POST | `/batch/jobs/{jobName}` | `{"parameters": {..}}` | `JobExecution` (synchronous: returns when the job completes) |
| GET | `/batch/jobs` | – | `[{jobName, description, cobolPrograms, jcl}]` |
| GET | `/batch/jobs/executions` | `jobName?` | `[JobExecution]` newest first |
| GET | `/batch/jobs/executions/{executionId}` | – | `JobExecution` |
| GET | `/batch/statements` | `acctId?`, `executionId?` | `[{acctId, cardNum, custId, executionId, generatedAt, text, html}]` |
| GET | `/batch/rejects` | `executionId?` | `[{tranId, cardNum, amount, reason, reasonDesc, executionId}]` |
| GET | `/batch/reports/{executionId}` | – | `{executionId, startDate, endDate, text}` |

Jobs: `POSTTRAN` (CBTRN01C+CBTRN02C), `INTCALC` (CBACT04C, param `parmDate` = `YYYY-MM-DD`), `TRANREPT` (CBTRN03C, params `startDate`, `endDate`), `CREASTMT` (CBSTM03A/CBSTM03B).

`JobExecution = {executionId, jobName, status, exitCode, startTime, endTime, parameters:{..}, steps:[{stepName, status, readCount, writeCount, skipCount, filterCount, commitCount}], summary:{..}}`
