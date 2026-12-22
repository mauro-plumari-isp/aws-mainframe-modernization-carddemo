import { test, expect } from '@playwright/test';
import { ADMIN, USER, chooseOption, field, uiSignon } from '../helpers';

test.describe('BMS COSGN00 / COMEN01 / COADM01', () => {
  test('wrong password shows the COSGN00C message', async ({ page }) => {
    await uiSignon(page, { userId: 'USER0001', password: 'WRONG' });
    await expect(page.getByTestId('ERRMSG')).toHaveText(/Wrong Password\. Try again \.\.\./);
    await expect(page).toHaveURL(/\/signon/);
  });

  test('regular user: sign-on, menu, invalid option, PF3 back to sign-on', async ({ page }) => {
    await uiSignon(page, USER);
    await expect(page).toHaveURL(/\/menu/);
    await expect(page.getByTestId('TRNNAME')).toHaveText(/CM00/);
    await expect(page.getByTestId('OPTN001')).toContainText('Account View');
    await expect(page.getByTestId('OPTN010')).toContainText('Bill Payment');
    await chooseOption(page, 99);
    await expect(page.getByTestId('ERRMSG')).toContainText('Please enter a valid option number...');
    await page.keyboard.press('F3');
    await expect(page).toHaveURL(/\/signon/);
  });

  test('admin: sign-on lands on the admin menu', async ({ page }) => {
    await uiSignon(page, ADMIN);
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByTestId('OPTN001')).toContainText('User List');
    expect(await field(page, 'PGMNAME')).toBe('COADM01C');
  });
});
