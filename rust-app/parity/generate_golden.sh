#!/usr/bin/env bash
# Regenerates COBOL golden outputs in rust-app/parity/golden/ by compiling
# and running the original CardDemo batch COBOL programs under GnuCOBOL
# against the sample datasets in app/data/ASCII/.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ASCII_DIR="${REPO_ROOT}/app/data/ASCII"
CBL_DIR="${REPO_ROOT}/app/cbl"
CPY_DIR="${REPO_ROOT}/app/cpy"
GOLDEN_DIR="${SCRIPT_DIR}/golden"

if ! command -v cobc >/dev/null 2>&1; then
  echo "ERROR: cobc (GnuCOBOL) not found. Install with: sudo apt-get install -y gnucobol" >&2
  exit 1
fi

WORK="$(mktemp -d /tmp/carddemo-parity.XXXXXX)"
trap 'rm -rf "${WORK}"' EXIT
mkdir -p "${WORK}/bin" "${WORK}/data" "${WORK}/src" "${GOLDEN_DIR}"

# Helper: convert newline-delimited ASCII file to fixed-length sequential file (no newlines)
to_fixed() {
  local in="$1" out="$2" lrecl="$3"
  python3 - "$in" "$out" "$lrecl" <<'PY'
import sys
inp, outp, lrecl = sys.argv[1], sys.argv[2], int(sys.argv[3])
with open(inp, "rb") as fi, open(outp, "wb") as fo:
    for raw in fi:
        line = raw.rstrip(b"\r\n")
        if not line.strip():
            continue
        if len(line) < lrecl:
            line = line + b" " * (lrecl - len(line))
        else:
            line = line[:lrecl]
        fo.write(line)
PY
}

# Helper: convert fixed-length sequential file (no newlines) to LF-delimited text file
from_fixed() {
  local in="$1" out="$2" lrecl="$3"
  python3 - "$in" "$out" "$lrecl" <<'PY'
import sys
inp, outp, lrecl = sys.argv[1], sys.argv[2], int(sys.argv[3])
with open(inp, "rb") as fi, open(outp, "wb") as fo:
    while True:
        chunk = fi.read(lrecl)
        if not chunk:
            break
        fo.write(chunk + b"\n")
PY
}

# Generate a small COBOL indexed-file loader & dumper program for a given layout
build_ksds_tool() {
  local name="$1" lrecl="$2" key_len="$3" alt_spec="${4:-}"
  local rest_len=$((lrecl - key_len))
  local load_src="${WORK}/src/LOAD_${name}.cbl"
  local dump_src="${WORK}/src/DUMP_${name}.cbl"

  local fd_fields=""
  local select_alt=""
  if [[ -n "$alt_spec" ]]; then
    # XREFFILE: key 1..16, cust 17..25 (9), alt acct 26..36 (11), filler 37..50 (14)
    fd_fields="           05 FD-KEY PIC X(16).
           05 FD-CUST PIC X(9).
           05 FD-ALT PIC X(11).
           05 FD-FILL PIC X(14)."
    select_alt="                  ALTERNATE RECORD KEY IS FD-ALT"
  else
    fd_fields="           05 FD-KEY PIC X(${key_len}).
           05 FD-REST PIC X(${rest_len})."
  fi

  cat > "${load_src}" <<EOF
       IDENTIFICATION DIVISION.
       PROGRAM-ID. LOAD${name}.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT IN-FILE ASSIGN TO INFILE
                  ORGANIZATION IS SEQUENTIAL
                  FILE STATUS IS WS-IN-ST.
           SELECT OUT-FILE ASSIGN TO OUTFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-KEY
${select_alt}
                  FILE STATUS IS WS-OUT-ST.
       DATA DIVISION.
       FILE SECTION.
       FD  IN-FILE.
       01  IN-REC PIC X(${lrecl}).
       FD  OUT-FILE.
       01  OUT-REC.
${fd_fields}
       WORKING-STORAGE SECTION.
       01  WS-IN-ST  PIC X(2).
       01  WS-OUT-ST PIC X(2).
       01  WS-EOF    PIC X VALUE 'N'.
       PROCEDURE DIVISION.
           OPEN INPUT IN-FILE OUTPUT OUT-FILE.
           PERFORM UNTIL WS-EOF = 'Y'
               READ IN-FILE
                   AT END MOVE 'Y' TO WS-EOF
                   NOT AT END
                       WRITE OUT-REC FROM IN-REC
                       IF WS-OUT-ST NOT = '00'
                           DISPLAY 'LOAD ${name} WRITE ERR: ' WS-OUT-ST
                           MOVE 12 TO RETURN-CODE
                           STOP RUN
                       END-IF
               END-READ
           END-PERFORM.
           CLOSE IN-FILE OUT-FILE.
           STOP RUN.
EOF

  cat > "${dump_src}" <<EOF
       IDENTIFICATION DIVISION.
       PROGRAM-ID. DUMP${name}.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT IN-FILE ASSIGN TO INFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-KEY
${select_alt}
                  FILE STATUS IS WS-IN-ST.
           SELECT OUT-FILE ASSIGN TO OUTFILE
                  ORGANIZATION IS SEQUENTIAL
                  FILE STATUS IS WS-OUT-ST.
       DATA DIVISION.
       FILE SECTION.
       FD  IN-FILE.
       01  IN-REC.
${fd_fields}
       FD  OUT-FILE.
       01  OUT-REC PIC X(${lrecl}).
       WORKING-STORAGE SECTION.
       01  WS-IN-ST  PIC X(2).
       01  WS-OUT-ST PIC X(2).
       01  WS-EOF    PIC X VALUE 'N'.
       PROCEDURE DIVISION.
           OPEN INPUT IN-FILE OUTPUT OUT-FILE.
           PERFORM UNTIL WS-EOF = 'Y'
               READ IN-FILE NEXT RECORD
                   AT END MOVE 'Y' TO WS-EOF
                   NOT AT END
                       WRITE OUT-REC FROM IN-REC
               END-READ
           END-PERFORM.
           CLOSE IN-FILE OUT-FILE.
           STOP RUN.
EOF

  cobc -x -std=ibm -fsign=EBCDIC -o "${WORK}/bin/LOAD_${name}" "${load_src}"
  cobc -x -std=ibm -fsign=EBCDIC -o "${WORK}/bin/DUMP_${name}" "${dump_src}"
}

echo "==> Building KSDS loaders/dumpers..."
build_ksds_tool XREF     50  16 "alt"
build_ksds_tool ACCT     300 11
build_ksds_tool TCATBAL  50  17
build_ksds_tool DISCGRP  50  16
build_ksds_tool CUST     500 9
build_ksds_tool TRANTYPE 60  2
build_ksds_tool TRANCATG 60  6
build_ksds_tool TRAN     350 16
build_ksds_tool TRNX     350 32

echo "==> Converting ASCII sample files to fixed sequential & loading BDB KSDS..."
to_fixed "${ASCII_DIR}/dailytran.txt" "${WORK}/data/DALYTRAN.seq" 350
to_fixed "${ASCII_DIR}/cardxref.txt"  "${WORK}/data/XREF.seq"     50
to_fixed "${ASCII_DIR}/acctdata.txt"  "${WORK}/data/ACCT.seq"     300
to_fixed "${ASCII_DIR}/tcatbal.txt"   "${WORK}/data/TCATBAL.seq"  50
to_fixed "${ASCII_DIR}/discgrp.txt"   "${WORK}/data/DISCGRP.seq"  50
to_fixed "${ASCII_DIR}/custdata.txt"  "${WORK}/data/CUST.seq"     500
to_fixed "${ASCII_DIR}/trantype.txt"  "${WORK}/data/TRANTYPE.seq" 60
to_fixed "${ASCII_DIR}/trancatg.txt"  "${WORK}/data/TRANCATG.seq" 60

# Sort sequential inputs by key before sequential KSDS load
sort_fixed() {
  local in="$1" out="$2" lrecl="$3" key_start="$4" key_len="$5"
  python3 - "$in" "$out" "$lrecl" "$key_start" "$key_len" <<'PY'
import sys
inp, outp, lrecl, ks, kl = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
recs = []
with open(inp, "rb") as fi:
    while True:
        c = fi.read(lrecl)
        if not c:
            break
        recs.append(c)
recs.sort(key=lambda r: r[ks:ks+kl])
with open(outp, "wb") as fo:
    for r in recs:
        fo.write(r)
PY
}

sort_fixed "${WORK}/data/XREF.seq"     "${WORK}/data/XREF.sorted"     50  0 16
sort_fixed "${WORK}/data/ACCT.seq"     "${WORK}/data/ACCT.sorted"     300 0 11
sort_fixed "${WORK}/data/TCATBAL.seq"  "${WORK}/data/TCATBAL.sorted"  50  0 17
sort_fixed "${WORK}/data/DISCGRP.seq"  "${WORK}/data/DISCGRP.sorted"  50  0 16
sort_fixed "${WORK}/data/CUST.seq"     "${WORK}/data/CUST.sorted"     500 0 9
sort_fixed "${WORK}/data/TRANTYPE.seq" "${WORK}/data/TRANTYPE.sorted" 60  0 2
sort_fixed "${WORK}/data/TRANCATG.seq" "${WORK}/data/TRANCATG.sorted" 60  0 6

DD_INFILE="${WORK}/data/XREF.sorted"     DD_OUTFILE="${WORK}/data/XREFFILE.ksds" "${WORK}/bin/LOAD_XREF"
DD_INFILE="${WORK}/data/ACCT.sorted"     DD_OUTFILE="${WORK}/data/ACCTFILE.ksds" "${WORK}/bin/LOAD_ACCT"
DD_INFILE="${WORK}/data/TCATBAL.sorted"  DD_OUTFILE="${WORK}/data/TCATBALF.ksds" "${WORK}/bin/LOAD_TCATBAL"
DD_INFILE="${WORK}/data/DISCGRP.sorted"  DD_OUTFILE="${WORK}/data/DISCGRP.ksds"  "${WORK}/bin/LOAD_DISCGRP"
DD_INFILE="${WORK}/data/CUST.sorted"     DD_OUTFILE="${WORK}/data/CUSTFILE.ksds" "${WORK}/bin/LOAD_CUST"
DD_INFILE="${WORK}/data/TRANTYPE.sorted" DD_OUTFILE="${WORK}/data/TRANTYPE.ksds" "${WORK}/bin/LOAD_TRANTYPE"
DD_INFILE="${WORK}/data/TRANCATG.sorted" DD_OUTFILE="${WORK}/data/TRANCATG.ksds" "${WORK}/bin/LOAD_TRANCATG"

# Stub for mainframe CEE3ABD abend handler so programs link cleanly
cat > "${WORK}/src/CEE3ABD.cbl" <<'EOF'
       IDENTIFICATION DIVISION.
       PROGRAM-ID. CEE3ABD.
       DATA DIVISION.
       LINKAGE SECTION.
       01 LK-ABCODE PIC S9(9) BINARY.
       01 LK-TIMING PIC S9(9) BINARY.
       PROCEDURE DIVISION USING LK-ABCODE LK-TIMING.
           DISPLAY 'CEE3ABD ABEND INVOKED: ' LK-ABCODE
           STOP RUN RETURNING 16.
EOF
cobc -c -std=ibm -fsign=EBCDIC -o "${WORK}/bin/CEE3ABD.o" "${WORK}/src/CEE3ABD.cbl"

echo "==> Step 1: Compiling and running CBTRN02C (POSTTRAN)..."
cobc -x -std=ibm -fsign=EBCDIC -I "${CPY_DIR}" -o "${WORK}/bin/CBTRN02C" "${CBL_DIR}/CBTRN02C.cbl" "${WORK}/bin/CEE3ABD.o"
set +e
DD_DALYTRAN="${WORK}/data/DALYTRAN.seq" \
DD_TRANFILE="${WORK}/data/TRANFILE.ksds" \
DD_XREFFILE="${WORK}/data/XREFFILE.ksds" \
DD_DALYREJS="${WORK}/data/DALYREJS.seq" \
DD_ACCTFILE="${WORK}/data/ACCTFILE.ksds" \
DD_TCATBALF="${WORK}/data/TCATBALF.ksds" \
  "${WORK}/bin/CBTRN02C" > "${GOLDEN_DIR}/posttran_sysout.txt" 2>&1
POSTTRAN_RC=$?
set -e
echo "${POSTTRAN_RC}" > "${GOLDEN_DIR}/posttran_rc.txt"
echo "    CBTRN02C exit code: ${POSTTRAN_RC}"

DD_INFILE="${WORK}/data/TRANFILE.ksds" DD_OUTFILE="${WORK}/data/posttran_transact.seq" "${WORK}/bin/DUMP_TRAN"
DD_INFILE="${WORK}/data/ACCTFILE.ksds" DD_OUTFILE="${WORK}/data/posttran_acctdata.seq" "${WORK}/bin/DUMP_ACCT"
DD_INFILE="${WORK}/data/TCATBALF.ksds" DD_OUTFILE="${WORK}/data/posttran_tcatbal.seq"  "${WORK}/bin/DUMP_TCATBAL"

from_fixed "${WORK}/data/DALYREJS.seq"          "${GOLDEN_DIR}/posttran_rejects.txt"  430
from_fixed "${WORK}/data/posttran_transact.seq" "${GOLDEN_DIR}/posttran_transact.txt" 350
from_fixed "${WORK}/data/posttran_acctdata.seq" "${GOLDEN_DIR}/posttran_acctdata.txt" 300
from_fixed "${WORK}/data/posttran_tcatbal.seq"  "${GOLDEN_DIR}/posttran_tcatbal.txt"  50

echo "==> Step 2: Compiling and running CBACT04C (INTCALC, PARM='2022071800')..."
cat > "${WORK}/src/RUN_CBACT04C.cbl" <<'EOF'
       IDENTIFICATION DIVISION.
       PROGRAM-ID. RUNCBACT04C.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01  WS-PARM.
           05  PARM-LEN  PIC S9(4) COMP VALUE 10.
           05  PARM-DATE PIC X(10) VALUE '2022071800'.
       PROCEDURE DIVISION.
           CALL 'CBACT04C' USING WS-PARM.
           STOP RUN.
EOF
cobc -c -std=ibm -fsign=EBCDIC -I "${CPY_DIR}" -o "${WORK}/bin/CBACT04C.o" "${CBL_DIR}/CBACT04C.cbl"
cobc -x -std=ibm -fsign=EBCDIC -o "${WORK}/bin/RUN_CBACT04C" "${WORK}/src/RUN_CBACT04C.cbl" "${WORK}/bin/CBACT04C.o" "${WORK}/bin/CEE3ABD.o"

DD_TCATBALF="${WORK}/data/TCATBALF.ksds" \
DD_XREFFILE="${WORK}/data/XREFFILE.ksds" \
DD_DISCGRP="${WORK}/data/DISCGRP.ksds" \
DD_ACCTFILE="${WORK}/data/ACCTFILE.ksds" \
DD_TRANSACT="${WORK}/data/SYSTRAN.seq" \
  "${WORK}/bin/RUN_CBACT04C" > "${GOLDEN_DIR}/intcalc_sysout.txt" 2>&1

DD_INFILE="${WORK}/data/ACCTFILE.ksds" DD_OUTFILE="${WORK}/data/intcalc_acctdata.seq" "${WORK}/bin/DUMP_ACCT"
from_fixed "${WORK}/data/SYSTRAN.seq"          "${GOLDEN_DIR}/intcalc_systran.txt"  350
from_fixed "${WORK}/data/intcalc_acctdata.seq" "${GOLDEN_DIR}/intcalc_acctdata.txt" 300

echo "==> Step 3: COMBTRAN (merge POSTTRAN + SYSTRAN sorted by TRAN-ID)..."
cat "${WORK}/data/posttran_transact.seq" "${WORK}/data/SYSTRAN.seq" > "${WORK}/data/combined_raw.seq"
sort_fixed "${WORK}/data/combined_raw.seq" "${WORK}/data/combined_by_tranid.seq" 350 0 16
from_fixed "${WORK}/data/combined_by_tranid.seq" "${GOLDEN_DIR}/combtran_transact.txt" 350

echo "==> Step 4: Compiling and running CBTRN03C (TRANREPT)..."
# Sort combined transactions by TRAN-CARD-NUM (offset 262, len 16) preserving order (TRANREPT.jcl STEP05R)
sort_fixed "${WORK}/data/combined_by_tranid.seq" "${WORK}/data/tranrept_input.seq" 350 262 16
# DATEPARM: 80-byte fixed record "2020-01-01 2099-12-31"
python3 -c 'open("'"${WORK}/data/DATEPARM.seq"'","wb").write(b"2020-01-01 2099-12-31".ljust(80))'

cobc -x -std=ibm -fsign=EBCDIC -I "${CPY_DIR}" -o "${WORK}/bin/CBTRN03C" "${CBL_DIR}/CBTRN03C.cbl" "${WORK}/bin/CEE3ABD.o"
DD_TRANFILE="${WORK}/data/tranrept_input.seq" \
DD_CARDXREF="${WORK}/data/XREFFILE.ksds" \
DD_TRANTYPE="${WORK}/data/TRANTYPE.ksds" \
DD_TRANCATG="${WORK}/data/TRANCATG.ksds" \
DD_DATEPARM="${WORK}/data/DATEPARM.seq" \
DD_TRANREPT="${WORK}/data/TRANREPT.seq" \
  "${WORK}/bin/CBTRN03C" > "${GOLDEN_DIR}/tranrept_sysout.txt" 2>&1

from_fixed "${WORK}/data/TRANREPT.seq" "${GOLDEN_DIR}/tranrept_report.txt" 133

echo "==> Step 5: Compiling and running CBSTM03A + CBSTM03B (CREASTMT)..."
# Re-key combined transactions per CREASTMT.JCL STEP010:
#   OUTREC FIELDS=(1:263,16,17:1,262,279:279,50) -> card_num(16) + tran_id..merchant_zip(262) + orig_ts..proc_ts(52) + filler(20)
#   Sorted by (card_num ASC, tran_id ASC)
python3 - "${WORK}/data/combined_by_tranid.seq" "${WORK}/data/TRNX.sorted" <<'PY'
import sys
recs = []
with open(sys.argv[1], "rb") as fi:
    while True:
        r = fi.read(350)
        if not r:
            break
        # 1-based COBOL offsets: card_num=263..278 (0-based 262..278),
        # tran_id..merchant_zip=1..262 (0-based 0..262),
        # orig_ts..filler=279..350 (0-based 278..350)
        rekeyed = r[262:278] + r[0:262] + r[278:350]
        assert len(rekeyed) == 350
        recs.append(rekeyed)
recs.sort(key=lambda x: x[0:32])
with open(sys.argv[2], "wb") as fo:
    for r in recs:
        fo.write(r)
PY
DD_INFILE="${WORK}/data/TRNX.sorted" DD_OUTFILE="${WORK}/data/TRNXFILE.ksds" "${WORK}/bin/LOAD_TRNX"

# Throwaway copy of CBSTM03A with z/OS PSA/TCB/TIOT pointer-chasing lines (266..291) commented out,
# since Linux has no z/OS PSA control block at address 0. No statement-generation logic is touched.
python3 - "${CBL_DIR}/CBSTM03A.CBL" "${WORK}/src/CBSTM03A_linux.cbl" <<'PY'
import sys
with open(sys.argv[1], "r") as fi, open(sys.argv[2], "w") as fo:
    for idx, line in enumerate(fi, 1):
        if 266 <= idx <= 291:
            fo.write("      *" + line[7:] if len(line) > 7 else "      *\n")
        else:
            fo.write(line)
PY

cobc -c -std=ibm -fsign=EBCDIC -I "${CPY_DIR}" -o "${WORK}/bin/CBSTM03B.o" "${CBL_DIR}/CBSTM03B.CBL"
cobc -x -std=ibm -fsign=EBCDIC -ftab-width=4 -I "${CPY_DIR}" -o "${WORK}/bin/CBSTM03A" "${WORK}/src/CBSTM03A_linux.cbl" "${WORK}/bin/CBSTM03B.o" "${WORK}/bin/CEE3ABD.o"

DD_TRNXFILE="${WORK}/data/TRNXFILE.ksds" \
DD_XREFFILE="${WORK}/data/XREFFILE.ksds" \
DD_CUSTFILE="${WORK}/data/CUSTFILE.ksds" \
DD_ACCTFILE="${WORK}/data/ACCTFILE.ksds" \
DD_STMTFILE="${WORK}/data/STMTFILE.seq" \
DD_HTMLFILE="${WORK}/data/HTMLFILE.seq" \
  "${WORK}/bin/CBSTM03A" > "${GOLDEN_DIR}/creastmt_sysout.txt" 2>&1

from_fixed "${WORK}/data/STMTFILE.seq" "${GOLDEN_DIR}/creastmt_stmt.txt"  80
from_fixed "${WORK}/data/HTMLFILE.seq" "${GOLDEN_DIR}/creastmt_html.html" 100

echo "==> Golden files written to ${GOLDEN_DIR}:"
ls -lh "${GOLDEN_DIR}"
