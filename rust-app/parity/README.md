# COBOL Batch Parity Golden Files

This directory contains the reference ("golden") outputs produced by compiling
and running the original CardDemo batch COBOL programs (`app/cbl/`) against the
ASCII sample datasets (`app/data/ASCII/`) using **GnuCOBOL** (`cobc -std=ibm -fsign=EBCDIC`).

The integration tests in `crates/carddemo-batch/tests/cobol_parity.rs` seed MongoDB
via `carddemo-migrate`, run the Rust batch jobs in the same sequence, and compare
the resulting MongoDB state and job artifacts against these golden files.

## Pipeline & Golden Artifacts

| Step | Job / COBOL Program | Golden files in `golden/` |
| ---- | ------------------- | ------------------------- |
| 1 | `POSTTRAN` (`CBTRN02C`) | `posttran_rc.txt` (`4`), `posttran_sysout.txt`, `posttran_rejects.txt` (38 records), `posttran_transact.txt` (262 records), `posttran_acctdata.txt`, `posttran_tcatbal.txt` |
| 2 | `INTCALC` (`CBACT04C`, `PARM='2022071800'`) | `intcalc_sysout.txt`, `intcalc_systran.txt` (50 interest transactions), `intcalc_acctdata.txt` |
| 3 | `COMBTRAN` (`COMBTRAN.jcl`) | `combtran_transact.txt` (312 combined transactions sorted by `TRAN-ID`) |
| 4 | `TRANREPT` (`CBTRN03C`, `2020-01-01` to `2099-12-31`) | `tranrept_sysout.txt`, `tranrept_report.txt` (133-col formatted report) |
| 5 | `CREASTMT` (`CBSTM03A` + `CBSTM03B`) | `creastmt_sysout.txt`, `creastmt_stmt.txt` (80-col text statements), `creastmt_html.html` (100-col HTML statements) |

## Notes on GnuCOBOL Execution

* `-fsign=EBCDIC` is passed to `cobc` so GnuCOBOL decodes and encodes IBM
  zoned-decimal overpunch signs (`{ A–I` = `+0..+9`, `} J–R` = `-0..-9`) in
  `app/data/ASCII/*.txt` identically to IBM Enterprise COBOL on z/OS.

* Indexed VSAM KSDS files are loaded into GnuCOBOL's Berkeley DB indexed handler
  from `app/data/ASCII/*.txt` using small generated COBOL loader programs.
* `CEE3ABD` (the mainframe LE abend routine) is linked as a tiny stub that exits
  with return code 16.
* `CBSTM03A` lines 266–291 dereference z/OS PSA/TCB/TIOT control-block pointers
  purely to `DISPLAY` JCL/DD names; the script comments out those 26 lines in a
  throwaway copy so it runs on Linux without touching any statement-generation
  logic. `CUSTREC.cpy` is compiled with `-ftab-width=4` to match its tab
  indentation.
* `TRAN-PROC-TS` (and `TRAN-ORIG-TS` on interest transactions) uses
  `FUNCTION CURRENT-DATE`, so parity tests verify the DB2 timestamp format
  (`YYYY-MM-DD-HH.MM.SS.hh0000`) separately and compare all other fields
  byte-for-byte.

## Regenerating Golden Files

```bash
sudo apt-get install -y gnucobol
./rust-app/parity/generate_golden.sh
```
