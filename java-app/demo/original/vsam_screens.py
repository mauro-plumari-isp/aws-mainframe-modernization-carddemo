#!/usr/bin/env python3
"""Builds BMS field values for the original-side demo straight from the VSAM sample files (app/data/ASCII),
using the copybook layouts CVACT01Y, CVACT02Y, CVACT03Y and CVCUS01Y – independent of the Java code."""
import json
import sys
from decimal import Decimal
from pathlib import Path

POS = "{ABCDEFGHI"
NEG = "}JKLMNOPQR"


def zoned(text, scale=2):
    last = text[-1]
    sign = 1
    if last in POS:
        last = str(POS.index(last))
    elif last in NEG:
        last, sign = str(NEG.index(last)), -1
    return sign * Decimal(text[:-1] + last).scaleb(-scale)


def fields(line, layout):
    out, pos = {}, 0
    for name, length in layout:
        out[name] = line[pos:pos + length]
        pos += length
    return out


ACCOUNT = [("id", 11), ("status", 1), ("bal", 12), ("limit", 12), ("cash", 12), ("open", 10), ("exp", 10),
           ("reissue", 10), ("cycCr", 12), ("cycDb", 12), ("zip", 10), ("group", 10)]
CARD = [("num", 16), ("acct", 11), ("cvv", 3), ("name", 50), ("exp", 10), ("status", 1)]
XREF = [("card", 16), ("cust", 9), ("acct", 11)]
CUSTOMER = [("id", 9), ("first", 25), ("middle", 25), ("last", 25), ("l1", 50), ("l2", 50), ("l3", 50),
            ("state", 2), ("country", 3), ("zip", 10), ("ph1", 15), ("ph2", 15), ("ssn", 9), ("govt", 20),
            ("dob", 10), ("eft", 10), ("pri", 1), ("fico", 3)]


def money(d):
    """PIC +ZZZ,ZZZ,ZZZ.99 as used by COACTVWC."""
    return ("+" if d >= 0 else "-") + f"{abs(d):,.2f}".rjust(13)


def load(data, name, layout):
    return [fields(l, layout) for l in (data / name).read_text().splitlines() if l.strip()]


def main():
    data = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[3] / "app/data/ASCII")
    acct_id = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    accounts = {int(a["id"]): a for a in load(data, "acctdata.txt", ACCOUNT)}
    cards = load(data, "carddata.txt", CARD)
    xrefs = load(data, "cardxref.txt", XREF)
    customers = {int(c["id"]): c for c in load(data, "custdata.txt", CUSTOMER)}
    a = accounts[acct_id]
    x = next(x for x in xrefs if int(x["acct"]) == acct_id)
    c = customers[int(x["cust"])]
    card = next(k for k in cards if k["num"] == x["card"])
    ssn = c["ssn"]
    out = {
        "acctId": f"{acct_id:011d}",
        "cardNum": card["num"],
        "COACTVW": {
            "ACCTSID": f"{acct_id:011d}", "ACSTTUS": a["status"], "ADTOPEN": a["open"], "AEXPDT": a["exp"],
            "AREISDT": a["reissue"], "ACRDLIM": money(zoned(a["limit"])), "ACSHLIM": money(zoned(a["cash"])),
            "ACURBAL": money(zoned(a["bal"])), "ACRCYCR": money(zoned(a["cycCr"])),
            "ACRCYDB": money(zoned(a["cycDb"])), "AADDGRP": a["group"].strip(),
            "ACSTNUM": c["id"], "ACSTSSN": f"{ssn[:3]}-{ssn[3:5]}-{ssn[5:]}", "ACSTDOB": c["dob"],
            "ACSTFCO": c["fico"], "ACSFNAM": c["first"].strip(), "ACSMNAM": c["middle"].strip(),
            "ACSLNAM": c["last"].strip(), "ACSADL1": c["l1"].strip(), "ACSADL2": c["l2"].strip(),
            "ACSCITY": c["l3"].strip(), "ACSSTTE": c["state"], "ACSZIPC": c["zip"].strip(),
            "ACSCTRY": c["country"], "ACSPHN1": c["ph1"].strip(), "ACSPHN2": c["ph2"].strip(),
            "ACSGOVT": c["govt"].strip(), "ACSEFTC": c["eft"], "ACSPFLG": c["pri"],
        },
        "COCRDSL": {
            "ACCTSID": f"{acct_id:011d}", "CARDSID": card["num"], "CRDNAME": card["name"].strip(),
            "CRDSTCD": card["status"], "EXPMON": card["exp"][5:7], "EXPYEAR": card["exp"][:4],
        },
        "COCRDLI": {},
        "COBIL00": {"ACTIDIN": f"{acct_id:011d}", "CURBAL": money(zoned(a["bal"]))},
    }
    for i, k in enumerate(sorted(cards, key=lambda k: k["num"])[:7], start=1):
        out["COCRDLI"].update({f"ACCTNO{i}": k["acct"], f"CRDNUM{i}": k["num"], f"CRDSTS{i}": k["status"]})
    out["COCRDLI"]["PAGENO"] = "1"
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
