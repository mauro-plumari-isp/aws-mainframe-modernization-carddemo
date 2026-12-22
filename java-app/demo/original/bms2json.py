#!/usr/bin/env python3
"""Parse the CardDemo BMS mapsets (app/bms/*.bms) into JSON consumed by terminal.html."""
import json
import re
import sys
from pathlib import Path


def statements(path):
    current = None
    for raw in path.read_text(encoding="latin-1").splitlines():
        line = raw.rstrip("\n").ljust(80)
        if line.startswith("*"):
            continue
        body, cont = line[:71], line[71] != " "
        if current is None:
            current = body.rstrip()
        else:
            current += body[15:].rstrip()
        if not cont:
            yield current
            current = None


def operands(text):
    out, depth, quote, buf = [], 0, False, ""
    for ch in text:
        if ch == "'" :
            quote = not quote
        if not quote and ch == "(":
            depth += 1
        if not quote and ch == ")":
            depth -= 1
        if ch == "," and not quote and depth == 0:
            out.append(buf)
            buf = ""
        else:
            buf += ch
    if buf:
        out.append(buf)
    result = {}
    for op in out:
        if "=" in op:
            k, v = op.split("=", 1)
            result[k.strip()] = v.strip()
    return result


def parse(path):
    maps = {}
    current = None
    for stmt in statements(path):
        m = re.match(r"^(\S*)\s+(DFHMSD|DFHMDI|DFHMDF)\s+(.*)$", stmt)
        if not m:
            continue
        name, macro, rest = m.groups()
        ops = operands(rest)
        if macro == "DFHMDI":
            current = {"name": name, "fields": []}
            maps[name] = current
        elif macro == "DFHMDF" and current is not None:
            row, col = [int(x) for x in ops["POS"].strip("()").split(",")]
            attrb = [a for a in ops.get("ATTRB", "").strip("()").split(",") if a]
            initial = ops.get("INITIAL", "")
            if initial.startswith("'"):
                initial = initial[1:-1].replace("''", "'")
            current["fields"].append({
                "name": name or None,
                "row": row,
                "col": col,
                "length": int(ops.get("LENGTH", "0")),
                "attrb": attrb,
                "color": ops.get("COLOR", "DEFAULT"),
                "hilight": ops.get("HILIGHT", "OFF"),
                "initial": initial,
            })
    return maps


def main():
    bms_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "../../../app/bms")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "bms-maps.json")
    maps = {}
    for f in sorted(bms_dir.glob("*.bms")):
        for name, m in parse(f).items():
            m["mapset"] = f.stem
            maps[f.stem] = m
    out.write_text(json.dumps(maps, indent=1))
    print(f"{len(maps)} maps -> {out}")


if __name__ == "__main__":
    main()
