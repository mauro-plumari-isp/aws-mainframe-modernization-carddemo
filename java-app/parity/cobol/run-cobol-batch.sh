#!/usr/bin/env bash
set -euo pipefail

# Compile and run the original CardDemo COBOL batch programs under GnuCOBOL
# against app/data/ASCII without modifying anything under app/.
#
# Usage:
#   ./run-cobol-batch.sh [OUTPUT_DIR] [PARM_DATE]
#
# Defaults:
#   OUTPUT_DIR = <this-dir>/fixtures
#   PARM_DATE  = 2022-07-18

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
OUT_DIR="${1:-${SCRIPT_DIR}/fixtures}"
PARM_DATE="${2:-2022-07-18}"
DATA_DIR="${REPO_ROOT}/app/data/ASCII"
CPY_DIR="${REPO_ROOT}/app/cpy"
CBL_DIR="${REPO_ROOT}/app/cbl"

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/carddemo-cobol-parity.XXXXXX")"
trap 'rm -rf "${WORK_DIR}"' EXIT
BUILD_DIR="${WORK_DIR}/bin"
VSAM_DIR="${WORK_DIR}/vsam"
SEQ_DIR="${WORK_DIR}/seq"
mkdir -p "${BUILD_DIR}" "${VSAM_DIR}" "${SEQ_DIR}" "${OUT_DIR}"

echo "==> [1/6] Compiling COBOL helpers and original batch programs with GnuCOBOL..."
COBC_FLAGS=(-std=ibm -fsign=EBCDIC)
cobc -x "${COBC_FLAGS[@]}" -o "${BUILD_DIR}/VSAMTOOL" "${SCRIPT_DIR}/src/VSAMTOOL.cbl"
cobc -m "${COBC_FLAGS[@]}" -o "${BUILD_DIR}/CEE3ABD.so" "${SCRIPT_DIR}/src/CEE3ABD.cbl"

# Unmodified CBTRN02C (POSTTRAN)
cobc -x "${COBC_FLAGS[@]}" -I "${CPY_DIR}" -o "${BUILD_DIR}/CBTRN02C" "${CBL_DIR}/CBTRN02C.cbl"

# Unmodified CBACT04C (INTCALC) called via RUNINTCALC wrapper passing JCL PARM
cobc -m "${COBC_FLAGS[@]}" -I "${CPY_DIR}" -o "${BUILD_DIR}/CBACT04C.so" "${CBL_DIR}/CBACT04C.cbl"
cobc -x "${COBC_FLAGS[@]}" -o "${BUILD_DIR}/RUNINTCALC" "${SCRIPT_DIR}/src/RUNINTCALC.cbl"

# Unmodified CBTRN03C (TRANREPT)
cobc -x "${COBC_FLAGS[@]}" -I "${CPY_DIR}" -o "${BUILD_DIR}/CBTRN03C" "${CBL_DIR}/CBTRN03C.cbl"

# Unmodified CBSTM03B (statement file I/O subroutine)
cobc -m "${COBC_FLAGS[@]}" -I "${CPY_DIR}" -o "${BUILD_DIR}/CBSTM03B.so" "${CBL_DIR}/CBSTM03B.CBL"

# CBSTM03A: strip only the z/OS PSA/TCB/TIOT diagnostic control-block traversal
# (lines 266-291) in a temporary build copy so it can run on Linux without segfaulting,
# and expand leading tabs in a temporary copy of CUSTREC.cpy so PIC clauses stay within col 72.
mkdir -p "${WORK_DIR}/cpy"
sed 's/\t/    /g' "${CPY_DIR}/CUSTREC.cpy" > "${WORK_DIR}/cpy/CUSTREC.cpy"
python3 - "${CBL_DIR}/CBSTM03A.CBL" "${WORK_DIR}/CBSTM03A.CBL" << 'PYEOF'
import sys
src, dst = sys.argv[1], sys.argv[2]
lines = open(src, encoding="ascii").readlines()
out = []
in_tiot = False
for line in lines:
    if "SET ADDRESS OF PSA-BLOCK" in line:
        in_tiot = True
    if "OPEN OUTPUT STMT-FILE" in line:
        in_tiot = False
    if in_tiot:
        out.append("      *" + line[7:] if len(line) > 7 else "      *\n")
    else:
        out.append(line)
open(dst, "w", encoding="ascii").writelines(out)
PYEOF

cobc -x "${COBC_FLAGS[@]}" -I "${WORK_DIR}/cpy" -I "${CPY_DIR}" -o "${BUILD_DIR}/CBSTM03A" "${WORK_DIR}/CBSTM03A.CBL"

export COB_LIBRARY_PATH="${BUILD_DIR}"

echo "==> [2/6] Loading app/data/ASCII/*.txt into GnuCOBOL indexed (VSAM) files..."
load_vsam() {
  local name="$1"
  local file="$2"
  env DD_TEXTIN="${file}" "DD_${name}=${VSAM_DIR}/${name}" "${BUILD_DIR}/VSAMTOOL" "LOAD ${name}"
}

load_vsam ACCTFILE "${DATA_DIR}/acctdata.txt"
load_vsam CUSTFILE "${DATA_DIR}/custdata.txt"
load_vsam XREFFILE "${DATA_DIR}/cardxref.txt"
load_vsam TCATBALF "${DATA_DIR}/tcatbal.txt"
load_vsam DISCGRP  "${DATA_DIR}/discgrp.txt"
load_vsam TRANTYPE "${DATA_DIR}/trantype.txt"
load_vsam TRANCATG "${DATA_DIR}/trancatg.txt"
load_vsam TRANFILE "/dev/null"

# Convert dailytran.txt (LINE SEQUENTIAL) to 350-byte fixed-length SEQUENTIAL
python3 - "${DATA_DIR}/dailytran.txt" "${SEQ_DIR}/dalytran.seq" << 'PYEOF'
import sys
with open(sys.argv[1], encoding="ascii") as f, open(sys.argv[2], "wb") as out:
    for line in f:
        s = line.rstrip("\r\n")
        if s:
            out.write(s.ljust(350)[:350].encode("ascii"))
PYEOF

split_fixed() {
  local infile="$1"
  local outfile="$2"
  local reclen="$3"
  python3 - "${infile}" "${outfile}" "${reclen}" << 'PYEOF'
import sys
data = open(sys.argv[1], "rb").read()
n = int(sys.argv[3])
with open(sys.argv[2], "w", encoding="ascii", newline="\n") as out:
    for i in range(0, len(data), n):
        chunk = data[i:i+n].decode("ascii")
        if len(chunk) == n:
            out.write(chunk + "\n")
PYEOF
}

echo "==> [3/6] Running POSTTRAN (CBTRN02C)..."
set +e
DD_DALYTRAN="${SEQ_DIR}/dalytran.seq" \
DD_TRANFILE="${VSAM_DIR}/TRANFILE" \
DD_XREFFILE="${VSAM_DIR}/XREFFILE" \
DD_DALYREJS="${SEQ_DIR}/dalyrejs.seq" \
DD_ACCTFILE="${VSAM_DIR}/ACCTFILE" \
DD_TCATBALF="${VSAM_DIR}/TCATBALF" \
  "${BUILD_DIR}/CBTRN02C" > "${OUT_DIR}/posttran_stdout.txt"
POST_RC=$?
set -e
echo "    CBTRN02C exit code: ${POST_RC} (4 is expected when rejects > 0)"
if [[ ${POST_RC} -ne 0 && ${POST_RC} -ne 4 ]]; then
  cat "${OUT_DIR}/posttran_stdout.txt"
  exit ${POST_RC}
fi

DD_TEXTOUT="${OUT_DIR}/posttran_accounts.txt"     DD_ACCTFILE="${VSAM_DIR}/ACCTFILE" "${BUILD_DIR}/VSAMTOOL" "DUMP ACCTFILE"
DD_TEXTOUT="${OUT_DIR}/posttran_tcatbal.txt"      DD_TCATBALF="${VSAM_DIR}/TCATBALF" "${BUILD_DIR}/VSAMTOOL" "DUMP TCATBALF"
DD_TEXTOUT="${OUT_DIR}/posttran_transactions.txt" DD_TRANFILE="${VSAM_DIR}/TRANFILE" "${BUILD_DIR}/VSAMTOOL" "DUMP TRANFILE"
split_fixed "${SEQ_DIR}/dalyrejs.seq" "${OUT_DIR}/posttran_rejects.txt" 430

echo "==> [4/6] Running INTCALC (CBACT04C, PARM='${PARM_DATE}')..."
DD_TCATBALF="${VSAM_DIR}/TCATBALF" \
DD_XREFFILE="${VSAM_DIR}/XREFFILE" \
DD_DISCGRP="${VSAM_DIR}/DISCGRP" \
DD_ACCTFILE="${VSAM_DIR}/ACCTFILE" \
DD_TRANSACT="${SEQ_DIR}/systran.seq" \
  "${BUILD_DIR}/RUNINTCALC" "${PARM_DATE}" > "${OUT_DIR}/intcalc_stdout.txt"

DD_TEXTOUT="${OUT_DIR}/intcalc_accounts.txt" DD_ACCTFILE="${VSAM_DIR}/ACCTFILE" "${BUILD_DIR}/VSAMTOOL" "DUMP ACCTFILE"
split_fixed "${SEQ_DIR}/systran.seq" "${OUT_DIR}/intcalc_interest_transactions.txt" 350

echo "==> [5/6] Running TRANREPT (CBTRN03C, date range 2020-01-01 to 2099-12-31)..."
# Combine posted + interest transactions (COMBTRAN.jcl) and sort by CARD-NUM (TRANREPT.jcl STEP05R)
python3 - "${OUT_DIR}/posttran_transactions.txt" "${OUT_DIR}/intcalc_interest_transactions.txt" "${SEQ_DIR}/tranrept_in.seq" "${SEQ_DIR}/dateparm.seq" << 'PYEOF'
import sys
rows = []
for p in (sys.argv[1], sys.argv[2]):
    with open(p, encoding="ascii") as f:
        for line in f:
            s = line.rstrip("\r\n")
            if s:
                rows.append(s.ljust(350)[:350])
# Sort by TRAN-CARD-NUM (offset 262..278) then TRAN-ID (offset 0..16)
rows.sort(key=lambda r: (r[262:278], r[0:16]))
with open(sys.argv[3], "wb") as out:
    for r in rows:
        out.write(r.encode("ascii"))
with open(sys.argv[4], "wb") as dp:
    dp.write("2020-01-01 2099-12-31".ljust(80).encode("ascii"))
PYEOF

DD_TRANFILE="${SEQ_DIR}/tranrept_in.seq" \
DD_CARDXREF="${VSAM_DIR}/XREFFILE" \
DD_TRANTYPE="${VSAM_DIR}/TRANTYPE" \
DD_TRANCATG="${VSAM_DIR}/TRANCATG" \
DD_DATEPARM="${SEQ_DIR}/dateparm.seq" \
DD_TRANREPT="${SEQ_DIR}/tranrept.seq" \
  "${BUILD_DIR}/CBTRN03C" > "${OUT_DIR}/tranrept_stdout.txt"

split_fixed "${SEQ_DIR}/tranrept.seq" "${OUT_DIR}/tranrept_report.txt" 133

echo "==> [6/6] Running CREASTMT (CBSTM03A + CBSTM03B)..."
# Reorder combined transactions per CREASTMT.JCL STEP010:
#   OUTREC FIELDS=(1:263,16,17:1,262,279:279,50) sorted by (CARD-NUM, TRAN-ID)
python3 - "${OUT_DIR}/posttran_transactions.txt" "${OUT_DIR}/intcalc_interest_transactions.txt" "${SEQ_DIR}/trnxfile.txt" << 'PYEOF'
import sys
rows = []
for p in (sys.argv[1], sys.argv[2]):
    with open(p, encoding="ascii") as f:
        for line in f:
            s = line.rstrip("\r\n")
            if s:
                r = s.ljust(350)[:350]
                # 1-based: 263..278 (16), 1..262 (262), 279..328 (50), rest spaces to 350
                reordered = (r[262:278] + r[0:262] + r[278:328]).ljust(350)
                rows.append(reordered)
rows.sort(key=lambda r: (r[0:16], r[16:32]))
with open(sys.argv[3], "w", encoding="ascii", newline="\n") as out:
    for r in rows:
        out.write(r + "\n")
PYEOF

load_vsam TRNXFILE "${SEQ_DIR}/trnxfile.txt"

DD_TRNXFILE="${VSAM_DIR}/TRNXFILE" \
DD_XREFFILE="${VSAM_DIR}/XREFFILE" \
DD_ACCTFILE="${VSAM_DIR}/ACCTFILE" \
DD_CUSTFILE="${VSAM_DIR}/CUSTFILE" \
DD_STMTFILE="${SEQ_DIR}/stmtfile.seq" \
DD_HTMLFILE="${SEQ_DIR}/htmlfile.seq" \
  "${BUILD_DIR}/CBSTM03A" > "${OUT_DIR}/creastmt_stdout.txt"

split_fixed "${SEQ_DIR}/stmtfile.seq" "${OUT_DIR}/creastmt_statements.txt" 80
split_fixed "${SEQ_DIR}/htmlfile.seq" "${OUT_DIR}/creastmt_statements.html" 100

echo "==> Done! Fixtures written to ${OUT_DIR}:"
wc -l "${OUT_DIR}"/*.txt "${OUT_DIR}"/*.html
