import { expect, test } from '@playwright/test';
import { errorMsg, signon } from './helpers';

test('user signon shows the main menu (COSGN00C -> COMEN01C)', async ({ page }) => {
  await signon(page, 'user0001', 'password');
  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByTestId('header-tranid')).toHaveText('CM00');
  await expect(page.getByTestId('menu-option-1')).toContainText('Account View');
  await expect(page.getByTestId('menu-option-10')).toContainText('Bill Payment');
});

test('admin signon shows the admin menu (COSGN00C -> COADM01C)', async ({ page }) => {
  await signon(page, 'ADMIN001');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('header-tranid')).toHaveText('CA00');
  await expect(page.getByTestId('menu-option-1')).toContainText('User List');
});

test('signon errors use the COBOL messages', async ({ page }) => {
  await signon(page, 'USER0001', 'WRONG');
  await expect(errorMsg(page)).toHaveText('Wrong Password. Try again ...');
  await signon(page, 'NOBODY');
  await expect(errorMsg(page)).toHaveText('User not found. Try again ...');
});

test('menu option navigation and F3 back', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.getByTestId('menu-option-input').fill('3');
  await page.getByTestId('menu-option-input').press('Enter');
  await expect(page.getByTestId('header-tranid')).toHaveText('CCLI');
  await page.keyboard.press('F3');
  await expect(page).toHaveURL(/\/menu$/);
});
