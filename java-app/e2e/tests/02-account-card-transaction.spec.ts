import { expect, test } from '@playwright/test';
import { errorMsg, infoMsg, signon } from './helpers';

test.describe.configure({ mode: 'serial' });

test('account view shows account and customer (COACTVWC)', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/accounts/view');
  await page.getByTestId('account-acctId').fill('00000000002');
  await page.getByTestId('account-acctId').press('Enter');
  await expect(page.getByTestId('account-activeStatus')).toHaveText('Y');
  await expect(page.getByTestId('account-custId')).toContainText('2');
  await expect(page.getByTestId('account-firstName')).not.toBeEmpty();
});

test('account update validates and saves (COACTUPC)', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/accounts/update/00000000003');
  await expect(page.getByTestId('account-ficoCreditScore')).not.toHaveValue('');
  await page.getByTestId('account-ficoCreditScore').fill('900');
  await page.getByTestId('account-ficoCreditScore').press('Enter');
  await expect(errorMsg(page)).toContainText('FICO Score should be between 300 and 850');
  await page.getByTestId('account-ficoCreditScore').fill('720');
  await page.getByTestId('account-addrStateCd').fill('NY');
  await page.getByTestId('account-addrZip').fill('10001');
  await page.getByTestId('account-phoneNum1').fill('(212)555-0101');
  await page.getByTestId('account-phoneNum2').fill('(212)555-0102');
  await page.getByTestId('account-ficoCreditScore').press('Enter');
  await expect(infoMsg(page)).toContainText('Press F5');
  await page.keyboard.press('F5');
  await expect(infoMsg(page)).toHaveText('Changes committed to database');
});

test('card list paginates 7 rows with F7/F8 (COCRDLIC)', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/cards');
  await expect(page.getByTestId('card-row-6')).toBeVisible();
  await expect(page.getByTestId('card-row-7')).toHaveCount(0);
  const first = (await page.getByTestId('card-row-0').textContent()) ?? '';
  await page.keyboard.press('F8');
  await expect(page.getByTestId('card-row-0')).not.toHaveText(first);
  await page.keyboard.press('F7');
  await expect(page.getByTestId('card-row-0')).toHaveText(first);
});

test('card update with COCRDUPC validations', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/cards');
  await page.getByTestId('cards-filter-acctId').fill('00000000004');
  await page.getByTestId('cards-filter-acctId').press('Enter');
  await page.getByTestId('card-update-0').click();
  await expect(page.getByTestId('card-embossedName')).not.toHaveValue('');
  await page.getByTestId('card-embossedName').fill('JANE 9 DOE');
  await page.getByTestId('card-embossedName').press('Enter');
  await expect(errorMsg(page)).toHaveText('Card name can only contain alphabets and spaces');
  await page.getByTestId('card-embossedName').fill('Jane Doe');
  await page.getByTestId('card-expiryYear').fill('2031');
  await page.getByTestId('card-embossedName').press('Enter');
  await expect(infoMsg(page)).toContainText('F5');
  await page.keyboard.press('F5');
  await expect(infoMsg(page)).toHaveText('Changes committed to database');
});

test('add transaction (COTRN02C)', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/transactions/add');
  const fill = async (id: string, v: string) => page.getByTestId(id).fill(v);
  await fill('tran-acctId', '00000000005');
  await fill('tran-typeCd', '01');
  await fill('tran-catCd', '0001');
  await fill('tran-source', 'POS TERM');
  await fill('tran-description', 'E2E purchase');
  await fill('tran-amount', '12,50');
  await fill('tran-origDate', '2024-03-01');
  await fill('tran-procDate', '2024-03-01');
  await fill('tran-merchantId', '123456789');
  await fill('tran-merchantName', 'E2E Store');
  await fill('tran-merchantCity', 'Seattle');
  await fill('tran-merchantZip', '98101');
  await fill('tran-confirm', 'Y');
  await page.getByTestId('tran-confirm').press('Enter');
  await expect(errorMsg(page)).toHaveText('Amount should be in format -99999999.99');
  await fill('tran-amount', '12.50');
  await fill('tran-confirm', 'Y');
  await page.getByTestId('tran-confirm').press('Enter');
  await expect(infoMsg(page)).toContainText('Transaction added successfully');
  const tranId = (await infoMsg(page).innerText()).match(/(\d{16})/)![1];
  await page.goto(`/transactions/view/${tranId}`);
  await expect(page.getByTestId('transaction-detail-description')).toHaveText('E2E purchase');
});

test('bill payment pays the full balance (COBIL00C)', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/bill-payment');
  await page.getByTestId('bill-acctId').fill('00000000001');
  await page.getByTestId('bill-acctId').press('Enter');
  await expect(page.getByTestId('bill-currBal')).toContainText('194.00');
  await page.getByTestId('bill-confirm').fill('Y');
  await page.getByTestId('bill-confirm').press('Enter');
  await expect(infoMsg(page)).toContainText('Payment successful');
  await page.getByTestId('bill-acctId').fill('00000000001');
  await page.getByTestId('bill-acctId').press('Enter');
  await expect(page.getByTestId('bill-currBal')).toContainText('0.00');
});
