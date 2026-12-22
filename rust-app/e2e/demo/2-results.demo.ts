import { test } from '@playwright/test';
import { showTerminal } from './terminal';

const LOGS = process.env.DEMO_LOGS ?? './logs';

test('demo part 2: balances, parity and E2E results', async ({ page }) => {
  await showTerminal(page, '$ mongosh carddemo — account balances before/after POSTTRAN', `${LOGS}/02-balances.log`, { tail: 40, delayMs: 60 });
  await showTerminal(page, '$ cargo test --workspace  (unit + batch parity vs COBOL golden files)', `${LOGS}/03-cargo-test.log`, { tail: 50, delayMs: 25 });
  await showTerminal(page, '$ docker compose -f docker-compose.yml -f docker-compose.e2e.yml run --rm e2e', `${LOGS}/04-e2e.log`, { tail: 50, delayMs: 60 });
});
