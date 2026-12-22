#!/usr/bin/env python3
"""Compares account balances after Java POSTTRAN (via the REST API) with the GnuCOBOL CBTRN02C output."""
import json
import os
import sys
import urllib.request
from decimal import Decimal
from pathlib import Path

API = os.environ.get("API_URL", "http://localhost:8080")
FIXTURE = Path(__file__).resolve().parent.parent / "parity/cobol/fixtures/posttran_accounts.txt"
POS, NEG = "{ABCDEFGHI", "}JKLMNOPQR"


def zoned(text, scale=2):
    last, sign = text[-1], 1
    if last in POS:
        last = str(POS.index(last))
    elif last in NEG:
        last, sign = str(NEG.index(last)), -1
    return sign * Decimal(text[:-1] + last).scaleb(-scale)


def call(path, body=None, token=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json",
                                          **({"Authorization": "Bearer " + token} if token else {})})
    return json.load(urllib.request.urlopen(req))


token = call("/api/auth/signon", {"userId": "USER0001", "password": "PASSWORD"})["token"]
mismatches = 0
rows = 0
print(f"{'ACCT-ID':<12}{'COBOL CURR-BAL':>16}{'JAVA currBal':>16}{'CYC-CREDIT':>13}{'CYC-DEBIT':>13}  RESULT")
for rec in FIXTURE.read_text(encoding="latin1").splitlines():
    acct = rec[0:11]
    cobol = (zoned(rec[12:24]), zoned(rec[78:90]), zoned(rec[90:102]))
    a = call(f"/api/accounts/{acct}", token=token)["account"]
    java = (Decimal(str(a["currBal"])), Decimal(str(a["currCycCredit"])), Decimal(str(a["currCycDebit"])))
    ok = all(c == j for c, j in zip(cobol, java))
    mismatches += not ok
    rows += 1
    if rows <= 12 or not ok:
        print(f"{acct:<12}{cobol[0]:>16.2f}{java[0]:>16.2f}{java[1]:>13.2f}{java[2]:>13.2f}  {'MATCH' if ok else 'MISMATCH'}")
print("...")
print(f"{rows - mismatches}/{rows} accounts MATCH (balance, cycle credit, cycle debit) - COBOL CBTRN02C vs Java POSTTRAN")
sys.exit(1 if mismatches else 0)
