import { test, expect } from '@playwright/test';
import { caption, showTerminal } from './terminal';

const LOGS = process.env.DEMO_LOGS ?? './logs';

test('demo part 1: stack, login, account → card → transaction, batch', async ({ page }) => {
  await showTerminal(page, '$ docker compose up -d --build && docker compose ps', `${LOGS}/01-stack.log`, { tail: 45 });

  await page.goto('/signon');
  await caption(page, 'COSGN00 — sign-on (user USER0001)');
  await page.getByTestId('USERID').pressSequentially('USER0001');
  await page.getByTestId('PASSWD').pressSequentially('PASSWORD');
  await page.getByTestId('PASSWD').press('Enter');
  await expect(page).toHaveURL(/\/menu/);
  await caption(page, 'COMEN01 — main menu (options from COMEN02Y)', 2500);

  await page.getByTestId('OPTION').pressSequentially('3');
  await page.getByTestId('OPTION').press('Enter');
  await expect(page.getByTestId('CRDNUM1')).not.toBeEmpty();
  await caption(page, 'COCRDLI — card list, 7 rows per page', 2000);
  await page.keyboard.press('F8');
  await caption(page, 'PF8 — next page', 1500);
  await page.keyboard.press('F7');
  await caption(page, 'PF7 — previous page', 1500);
  const acct = (await page.getByTestId('ACCTNO1').first().innerText()).trim();
  const card = (await page.getByTestId('CRDNUM1').first().innerText()).trim();

  await page.goto('/accounts/view');
  await page.getByTestId('ACCTSID').pressSequentially(acct);
  await page.getByTestId('ACCTSID').press('Enter');
  await expect(page.getByTestId('ACSTTUS')).toHaveText(/[YN]/);
  await caption(page, `COACTVW — account ${acct}: balance, limits, customer`, 3500);

  await page.goto('/cards/view');
  await page.getByTestId('ACCTSID').pressSequentially(acct);
  await page.getByTestId('CARDSID').pressSequentially(card);
  await page.getByTestId('CARDSID').press('Enter');
  await caption(page, `COCRDSL — card ${card}`, 3000);

  await page.goto('/transactions/add');
  await caption(page, 'COTRN02 — add a transaction (validated like COTRN02C)', 1500);
  const fill: [string, string][] = [
    ['CARDNIN', card], ['TTYPCD', '01'], ['TCATCD', '0001'], ['TRNSRC', 'POS TERM'], ['TDESC', 'DEMO PURCHASE'],
    ['TRNAMT', '-00000042.00'], ['TORIGDT', '2024-01-15'], ['TPROCDT', '2024-01-15'], ['MID', '123456789'],
    ['MNAME', 'DEMO SHOP'], ['MCITY', 'MILANO'], ['MZIP', '20121'], ['CONFIRM', 'Y'],
  ];
  for (const [id, v] of fill) await page.getByTestId(id).pressSequentially(v, { delay: 15 });
  await page.getByTestId('CONFIRM').press('Enter');
  await expect(page.getByTestId('ERRMSG')).toContainText('Transaction added successfully.');
  await caption(page, 'Transaction written with the next TRAN-ID', 3000);

  await page.goto('/signon');
  await page.getByTestId('USERID').pressSequentially('ADMIN001');
  await page.getByTestId('PASSWD').pressSequentially('PASSWORD');
  await page.getByTestId('PASSWD').press('Enter');
  await expect(page).toHaveURL(/\/admin/);
  await caption(page, 'COADM01 — admin menu', 2000);
  await page.goto('/batch');
  await page.getByTestId('JOBNAME').selectOption('POSTTRAN');
  await caption(page, 'Submit POSTTRAN (CBTRN02C daily transaction posting)', 1500);
  await page.getByTestId('SUBMIT').click();
  await expect(page.getByTestId('JOBSTAT1')).toHaveText(/COMPLETED/, { timeout: 120_000 });
  await caption(page, 'POSTTRAN completed — balances updated', 2500);
  await page.getByTestId('JOBSTAT1').click();
  await caption(page, 'Job SYSOUT / return code', 3000);

  await page.goto('/batch');
  await page.getByTestId('JOBNAME').selectOption('CREASTMT');
  await page.getByTestId('SUBMIT').click();
  await expect(page.getByTestId('JOBSTAT1')).toHaveText(/COMPLETED/, { timeout: 120_000 });
  await caption(page, 'CREASTMT (CBSTM03A/B) — statements generated', 2500);

});
