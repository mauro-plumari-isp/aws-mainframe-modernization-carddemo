import { expect, test } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { apiAs, signon, zoned } from './helpers';

test.describe.configure({ mode: 'serial' });

/** Account 2 is untouched by the online tests, so its balance must match the GnuCOBOL POSTTRAN output. */
const FIXTURES = join(__dirname, '..', '..', 'parity', 'cobol', 'fixtures');

function cobolBalance(file: string, acctId: number): number {
  const line = readFileSync(join(FIXTURES, file), 'latin1').split(/\r?\n/)
    .find((l) => l.length > 23 && Number(l.slice(0, 11)) === acctId)!;
  return zoned(line.slice(12, 24));
}

test('POSTTRAN posts daily transactions and updates balances like CBTRN02C', async ({ page }) => {
  await signon(page, 'ADMIN001');
  await page.goto('/admin/batch');
  await page.getByTestId('batch-run-POSTTRAN').click();
  await expect(page.getByTestId('batch-exec-row-0')).toContainText('POSTTRAN');
  await expect(page.getByTestId('batch-exec-row-0')).toContainText('COMPLETED');
  await page.getByTestId('batch-tab-rejects').click();
  await expect(page.getByTestId('batch-reject-row-0')).toBeVisible();

  const api = await apiAs('USER0001');
  const account = await (await api.get('/api/accounts/00000000002')).json();
  expect(Number(account.account.currBal)).toBeCloseTo(cobolBalance('posttran_accounts.txt', 2), 2);
});

test('CREASTMT generates statements (CBSTM03A/B)', async ({ page }) => {
  await signon(page, 'ADMIN001');
  await page.goto('/admin/batch');
  await page.getByTestId('batch-run-CREASTMT').click();
  await expect(page.getByTestId('batch-exec-row-0')).toContainText('CREASTMT');
  await expect(page.getByTestId('batch-exec-row-0')).toContainText('COMPLETED');
  await page.getByTestId('batch-tab-statements').click();
  await page.getByTestId('batch-stmt-row-0').getByRole('button').first().click();
  await expect(page.getByTestId('batch-statement-text')).toContainText('START OF STATEMENT');
});
