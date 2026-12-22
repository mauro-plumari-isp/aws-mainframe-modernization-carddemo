# CardDemo GnuCOBOL Batch Parity Harness

Compiles and runs the original CardDemo COBOL batch programs (`CBTRN02C`, `CBACT04C`, `CBTRN03C`, `CBSTM03A` + `CBSTM03B`) on Linux using **GnuCOBOL** against `app/data/ASCII/`, without modifying anything under `app/`.

The generated outputs in `fixtures/` serve as the reference baseline for the Java Spring Batch parity integration tests in `carddemo-batch` (`CobolParityIT`).

## Prerequisites

- GnuCOBOL (`cobc` 3.1.2+): `sudo apt-get install -y gnucobol`
- Python 3 (for fixed-width record splitting and the `SORT` steps from `TRANREPT.jcl` / `CREASTMT.JCL`)

## Running

```bash
cd java-app/parity/cobol
./run-cobol-batch.sh [OUTPUT_DIR] [PARM_DATE]
```

Defaults:
- `OUTPUT_DIR`: `java-app/parity/cobol/fixtures`
- `PARM_DATE`: `2022-07-18` (10-character JCL `PARM` passed to `CBACT04C`)

## Pipeline Executed

1. **VSAM Load** (`src/VSAMTOOL.cbl`): loads `app/data/ASCII/*.txt` (`acctdata`, `custdata`, `cardxref`, `tcatbal`, `discgrp`, `trantype`, `trancatg`) into GnuCOBOL indexed files and creates an empty `TRANFILE`. All programs are compiled with `cobc -std=ibm -fsign=EBCDIC` so IBM zoned-decimal signed overpunch characters (`{`, `A`-`I`, `}`, `J`-`R`) in `app/data/ASCII/*.txt` are decoded identically to z/OS.
2. **POSTTRAN (`CBTRN02C.cbl`, unmodified)**: posts `dailytran.txt` (300 records) -> 262 posted transactions, 38 rejected (`0102 OVERLIMIT TRANSACTION`), 100 `TCATBALF` records, 50 updated accounts.
3. **INTCALC (`CBACT04C.cbl`, unmodified, invoked via `src/RUNINTCALC.cbl`)**: computes monthly interest `(bal * rate) / 1200` (truncated to 2 decimals, falling back to `DEFAULT` disclosure group because `ACCT-GROUP-ID` is blank in `acctdata.txt`) -> 50 interest transactions (`2022-07-18000001`..`2022-07-18000050`), resets cycle credit/debit to `0.00`.
4. **TRANREPT (`CBTRN03C.cbl`, unmodified)**: combines posted + interest transactions (`COMBTRAN.jcl`), sorts by `(CARD-NUM, TRAN-ID)` (`TRANREPT.jcl` `STEP05R`), and renders the 133-column report for `2020-01-01`..`2099-12-31`.
5. **CREASTMT (`CBSTM03A.CBL` + `CBSTM03B.CBL`)**: reorders combined transactions into `TRNXFILE` (`CREASTMT.JCL` `STEP010`) and generates 80-column plain-text and 100-column HTML statements for all 50 cards.

## Minimal Runtime Adaptations (in temp build dir only; `app/` untouched)

- `-std=ibm -fsign=EBCDIC`: preserves IBM zoned-decimal signed overpunch semantics on Linux.
- `src/CEE3ABD.cbl`: stub for z/OS Language Environment abend routine `CEE3ABD`.
- `src/RUNINTCALC.cbl`: passes the JCL `EXTERNAL-PARMS` (`PARM-LENGTH`, `PARM-DATE`) to `CBACT04C`.
- `CBSTM03A.CBL` (build copy only): comments out lines 266-291 (z/OS PSA/TCB/TIOT control-block pointer traversal, which dereferences a null pointer on Linux) and expands leading tabs in a build copy of `CUSTREC.cpy` so `PIC` clauses stay within column 72.

## Generated Fixtures (`fixtures/`)

| File | Source Job | Description |
|---|---|---|
| `posttran_accounts.txt` | `POSTTRAN` | 50 accounts after posting daily transactions |
| `posttran_tcatbal.txt` | `POSTTRAN` | 100 transaction category balances |
| `posttran_transactions.txt` | `POSTTRAN` | 262 posted transactions |
| `posttran_rejects.txt` | `POSTTRAN` | 38 rejected transactions (350-byte record + 80-byte trailer) |
| `intcalc_accounts.txt` | `INTCALC` | 50 accounts after interest calculation |
| `intcalc_interest_transactions.txt` | `INTCALC` | 50 generated interest transactions |
| `tranrept_report.txt` | `TRANREPT` | 133-column transaction detail report (519 lines) |
| `creastmt_statements.txt` | `CREASTMT` | 80-column plain-text statements for all 50 cards (1,262 lines) |
| `creastmt_statements.html` | `CREASTMT` | 100-column HTML statements for all 50 cards (6,632 lines) |

## Documented Upstream COBOL EOF Bugs (Java vs COBOL Differences)

Two known EOF control-flow bugs exist in the upstream AWS CardDemo COBOL batch programs:

1. **`CBACT04C.cbl` lines 188-222 (last account skipped on update)**: `PERFORM UNTIL END-OF-FILE = 'Y'` checks `IF END-OF-FILE = 'N'` before reading; when `1000-TCATBALF-GET-NEXT` hits EOF it sets `END-OF-FILE = 'Y'` and exits the loop, so the `ELSE PERFORM 1050-UPDATE-ACCOUNT` branch is unreachable dead code. As a result, COBOL writes the interest transaction for the last account (`00000000050`, `$18.77`) but never adds `$18.77` to `ACCT-CURR-BAL` (`1945.87` instead of `1964.64`, which also flows into `CREASTMT`'s Current Balance line for account `00000000050`) or resets its cycle credit/debit to `0.00`. The Java `INTCALC` job fixes this so all 50 accounts are updated.
2. **`CBTRN03C.cbl` lines 197-204 (last transaction double-counted at EOF)**: at EOF, `TRAN-RECORD` still holds the last transaction (`$20.43`) and line 200 executes `ADD TRAN-AMT TO WS-PAGE-TOTAL WS-ACCOUNT-TOTAL` before writing `Page Total` and `Grand Total` (and omits `Account Total` + separator for the final account). As a result, COBOL's final page total (`1,664.52`) and grand total (`79,254.29`) are overstated by `$20.43`. The Java `TRANREPT` job computes exact totals (`1,644.09` and `79,233.86`) and emits the final account total.
3. **Processing timestamps (`TRAN-PROC-TS`)**: both COBOL (`FUNCTION CURRENT-DATE`) and Java (`LocalDateTime.now()`) stamp posted/interest transactions with execution wall-clock time; parity tests compare all deterministic fields and verify `procTs` is populated.
