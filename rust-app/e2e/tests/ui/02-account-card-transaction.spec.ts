import { test, expect } from '@playwright/test';
import { USER, chooseOption, field, uiSignon } from '../helpers';

test('account → card → transaction flow (COACTVW, COCRDLI, COCRDUP, COTRN02, COTRN00)', async ({ page }) => {
  await uiSignon(page, USER);
  await expect(page).toHaveURL(/\/menu/);

  // 3 Credit Card List: first card gives the account to look at.
  await chooseOption(page, 3);
  await expect(page).toHaveURL(/\/cards/);
  await expect(page.getByTestId('CRDNUM1')).not.toBeEmpty();
  const acctId = await field(page, 'ACCTNO1');
  const cardNum = await field(page, 'CRDNUM1');
  await page.getByTestId('PF7').click();
  await expect(page.getByTestId('ERRMSG').or(page.getByTestId('INFOMSG')).first()).toContainText('NO PREVIOUS PAGES TO DISPLAY');
  await page.getByTestId('PF8').click();
  await expect(page.getByTestId('CRDNUM1')).not.toHaveText(cardNum);
  await page.getByTestId('PF3').click();

  // 1 Account View
  await chooseOption(page, 1);
  await expect(page).toHaveURL(/\/accounts\/view/);
  await page.getByTestId('ACCTSID').fill(acctId);
  await page.getByTestId('ACCTSID').press('Enter');
  await expect(page.getByTestId('ACSTTUS')).toHaveText(/[YN]/);
  expect(await field(page, 'ACURBAL')).toMatch(/\d/);
  expect(await field(page, 'ACSFNAM')).not.toBe('');
  await page.getByTestId('PF3').click();

  // 5 Credit Card Update
  await chooseOption(page, 5);
  await expect(page).toHaveURL(/\/cards\/update/);
  await page.getByTestId('ACCTSID').fill(acctId);
  await page.getByTestId('CARDSID').fill(cardNum);
  await page.getByTestId('CARDSID').press('Enter');
  await expect(page.getByTestId('CRDNAME')).not.toHaveValue('');
  await page.getByTestId('CRDNAME').fill('BAD NAME 1');
  await page.getByTestId('CRDNAME').press('Enter');
  await expect(page.getByTestId('ERRMSG')).toContainText(/alphabets and spaces/i);
  await page.getByTestId('CRDNAME').fill('UI ETOE HOLDER');
  await page.getByTestId('CRDNAME').press('Enter');
  const save = page.getByTestId('PF5');
  if (await save.isVisible()) await save.click();
  await expect(page.getByTestId('INFOMSG').or(page.getByTestId('ERRMSG')).first()).toContainText(/Changes committed to database/);
  await page.getByTestId('PF3').click();

  // 8 Transaction Add
  await page.goto('/menu');
  await chooseOption(page, 8);
  await expect(page).toHaveURL(/\/transactions\/add/);
  await page.getByTestId('CARDNIN').fill(cardNum);
  await page.getByTestId('TTYPCD').fill('01');
  await page.getByTestId('TCATCD').fill('0001');
  await page.getByTestId('TRNSRC').fill('POS TERM');
  await page.getByTestId('TDESC').fill('UI E2E PURCHASE');
  await page.getByTestId('TRNAMT').fill('-00000042.00');
  await page.getByTestId('TORIGDT').fill('2024-01-15');
  await page.getByTestId('TPROCDT').fill('2024-01-15');
  await page.getByTestId('MID').fill('123456789');
  await page.getByTestId('MNAME').fill('UI SHOP');
  await page.getByTestId('MCITY').fill('TORINO');
  await page.getByTestId('MZIP').fill('10121');
  await page.getByTestId('CONFIRM').fill('Y');
  await page.getByTestId('CONFIRM').press('Enter');
  const msg = page.getByTestId('ERRMSG');
  await expect(msg).toContainText('Transaction added successfully.');
  const tranId = (await msg.innerText()).match(/(\d{16})/)![1];

  // 6 Transaction List, search by the new id
  await page.goto('/menu');
  await chooseOption(page, 6);
  await page.getByTestId('TRNIDIN').fill(tranId);
  await page.getByTestId('TRNIDIN').press('Enter');
  await expect(page.getByTestId('TRNID01')).toHaveText(tranId);
  await expect(page.getByTestId('TDESC01')).toContainText('UI E2E PURCHASE');
});

test('bill payment screen (COBIL00)', async ({ page, request }) => {
  await uiSignon(page, USER);
  await chooseOption(page, 10);
  await expect(page).toHaveURL(/\/bill-payment/);
  // Either outcome is valid COBOL behaviour depending on what earlier tests already paid.
  await page.getByTestId('ACTIDIN').fill('00000000005');
  await page.getByTestId('ACTIDIN').press('Enter');
  await expect(page.getByTestId('CURBAL')).not.toHaveText('');
  const bal = await field(page, 'CURBAL');
  await page.getByTestId('CONFIRM').fill('Y');
  await page.getByTestId('CONFIRM').press('Enter');
  if (Number(bal.replace(/[^0-9.-]/g, '')) > 0) {
    await expect(page.getByTestId('ERRMSG')).toContainText('Payment successful.');
  } else {
    await expect(page.getByTestId('ERRMSG')).toContainText('You have nothing to pay...');
  }
});
