#!/usr/bin/env bash
# Records docs/demo.mp4: stack start-up, sign-on, account → card → transaction, batch
# (POSTTRAN + CREASTMT), balances, cargo/parity tests and the E2E suite.
# Requirements: docker compose, node 22 (npx), ffmpeg, cargo. Run from anywhere.
set -euo pipefail
cd "$(dirname "$0")/.."
# Separate Compose project: the recording resets its own volumes, never the regular `carddemo` stack
# (stop that one first if it is running, the host ports are shared).
export COMPOSE_PROJECT_NAME=carddemo-demo
ROOT=$PWD
LOGS=$ROOT/e2e/demo/logs
OUT=$ROOT/e2e/demo/out
rm -rf "$LOGS" "$OUT" && mkdir -p "$LOGS" "$OUT"

balances() {
  docker compose exec -T mongo mongosh carddemo --quiet --eval '
    db.accounts.find({}, {_id:0, acctId:1, currBal:1, currCycCredit:1, currCycDebit:1})
      .sort({acctId:1}).limit(12).forEach(a => print(
        String(a.acctId).padStart(11,"0"), " bal=", a.currBal.toString().padStart(12),
        " cycCr=", a.currCycCredit.toString().padStart(10), " cycDb=", a.currCycDebit.toString().padStart(10)));
    print("transactions:", db.transactions.countDocuments(), " daily_rejects:", db.daily_rejects.countDocuments());'
}

fresh_stack() {
  docker compose down -v --remove-orphans >/dev/null 2>&1 || true
  docker compose up -d --build --wait mongo api batch-worker frontend
}

echo "== 1. stack"
{ echo '$ docker compose up -d --build --wait'; fresh_stack; echo '$ docker compose ps'; docker compose ps;
  echo '$ curl -s localhost:8080/api/health'; curl -s localhost:8080/api/health; echo; } 2>&1 | tee "$LOGS/01-stack.log"

{ echo '-- before POSTTRAN'; balances; } | tee "$LOGS/02-balances.log"

echo "== 2. UI flow"
(cd e2e && npm ci --no-audit --no-fund >/dev/null && DEMO_LOGS="$LOGS" DEMO_OUT="$OUT/part1" npx playwright test -c demo/playwright.demo.config.ts 1-stack)
{ echo; echo '-- after POSTTRAN (CBTRN02C) + CREASTMT'; balances; } | tee -a "$LOGS/02-balances.log"

echo "== 3. cargo test (unit + parity)"
{ echo '$ cargo test --workspace'; MONGODB_URI="mongodb://localhost:27017/?directConnection=true" cargo test --workspace 2>&1 | grep -E 'Running|test result|^test ' ; } | tee "$LOGS/03-cargo-test.log"

echo "== 4. E2E on a fresh stack"
fresh_stack >/dev/null 2>&1
set +e
docker compose -f docker-compose.yml -f docker-compose.e2e.yml run --rm e2e 2>&1 | grep -vE '^npm (notice|warn)' | tee "$LOGS/04-e2e.log"
set -e

echo "== 5. results"
(cd e2e && DEMO_LOGS="$LOGS" DEMO_OUT="$OUT/part2" npx playwright test -c demo/playwright.demo.config.ts 2-results)

mapfile -t parts < <(find "$OUT/part1" "$OUT/part2" -name '*.webm' | sort)
inputs=(); filter=""
for i in "${!parts[@]}"; do inputs+=(-i "${parts[$i]}"); filter+="[$i:v]"; done
filter+="concat=n=${#parts[@]}:v=1:a=0,fps=25,format=yuv420p[v]"
mkdir -p docs
ffmpeg -y -loglevel error "${inputs[@]}" -filter_complex "$filter" -map '[v]' -c:v libx264 -crf 28 -preset slow -movflags +faststart docs/demo.mp4
echo "written $(du -h docs/demo.mp4 | cut -f1) docs/demo.mp4"
