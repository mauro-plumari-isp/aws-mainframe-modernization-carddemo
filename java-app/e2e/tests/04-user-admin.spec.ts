import { expect, test } from '@playwright/test';
import { errorMsg, infoMsg, signon } from './helpers';

test.describe.configure({ mode: 'serial' });

test('admin adds, updates and deletes a user (COUSR01C/02C/03C)', async ({ page }) => {
  await signon(page, 'ADMIN001');
  await page.goto('/admin/users/add');
  await page.getByTestId('user-firstName').fill('Erin');
  await page.getByTestId('user-lastName').fill('Tester');
  await page.getByTestId('user-userId').fill('E2EUSER1');
  await page.getByTestId('user-password').fill('PASSW0RD');
  await page.getByTestId('user-userType').fill('U');
  await page.getByTestId('user-userType').press('Enter');
  await expect(infoMsg(page)).toHaveText('User E2EUSER1 has been added ...');

  await page.getByTestId('user-firstName').fill('Erin');
  await page.getByTestId('user-lastName').fill('Tester');
  await page.getByTestId('user-userId').fill('E2EUSER1');
  await page.getByTestId('user-password').fill('PASSW0RD');
  await page.getByTestId('user-userType').fill('U');
  await page.getByTestId('user-userType').press('Enter');
  await expect(errorMsg(page)).toHaveText('User ID already exist...');

  await page.goto('/admin/users/update');
  await page.getByTestId('user-userId').fill('E2EUSER1');
  await page.getByTestId('user-userId').press('Enter');
  await expect(page.getByTestId('user-firstName')).toHaveValue('Erin');
  await page.getByTestId('user-lastName').fill('Updated');
  await page.keyboard.press('F5');
  await expect(infoMsg(page)).toHaveText('User E2EUSER1 has been updated ...');

  await page.goto('/admin/users/delete');
  await page.getByTestId('user-userId').fill('E2EUSER1');
  await page.getByTestId('user-userId').press('Enter');
  await expect(page.getByTestId('user-detail-lastName')).toHaveText('Updated');
  await page.keyboard.press('F5');
  await expect(infoMsg(page)).toHaveText('User E2EUSER1 has been deleted ...');
});

test('regular users cannot reach user admin', async ({ page }) => {
  await signon(page, 'USER0001');
  await page.goto('/admin/users');
  await expect(page).not.toHaveURL(/\/admin\/users$/);
});
