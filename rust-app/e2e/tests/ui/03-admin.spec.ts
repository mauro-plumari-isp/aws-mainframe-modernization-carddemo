import { test, expect } from '@playwright/test';
import { ADMIN, chooseOption, uiSignon } from '../helpers';

test('admin user management (COUSR00/01/02/03)', async ({ page }) => {
  const id = 'UIE2E001';
  await uiSignon(page, ADMIN);
  await expect(page).toHaveURL(/\/admin/);

  await chooseOption(page, 2);
  await expect(page).toHaveURL(/\/users\/add/);
  await page.getByTestId('FNAME').fill('Ui');
  await page.getByTestId('LNAME').fill('Tester');
  await page.getByTestId('USERID').fill(id);
  await page.getByTestId('PASSWD').fill('pw123456');
  await page.getByTestId('USRTYPE').fill('U');
  await page.getByTestId('USRTYPE').press('Enter');
  await expect(page.getByTestId('ERRMSG')).toContainText(`User ${id} has been added ...`);

  await page.goto('/users');
  await page.getByTestId('USRIDIN').fill(id);
  await page.getByTestId('USRIDIN').press('Enter');
  await expect(page.getByTestId('USRID01')).toHaveText(id);
  await page.getByTestId('PF7').click();
  await expect(page.getByTestId('ERRMSG')).toContainText('You are already at the top of the page...');

  await page.goto('/users/update');
  await page.getByTestId('USRIDIN').fill(id);
  await page.getByTestId('USRIDIN').press('Enter');
  await expect(page.getByTestId('FNAME')).toHaveValue('Ui');
  await page.getByTestId('LNAME').fill('Updated');
  await page.getByTestId('PF5').click();
  await expect(page.getByTestId('ERRMSG')).toContainText(`User ${id} has been updated ...`);

  await page.goto('/users/delete');
  await page.getByTestId('USRIDIN').fill(id);
  await page.getByTestId('USRIDIN').press('Enter');
  await expect(page.getByTestId('LNAME')).toHaveText(/Updated/);
  await page.getByTestId('PF5').click();
  await expect(page.getByTestId('ERRMSG')).toContainText(`User ${id} has been deleted ...`);
});

test('admin runs a batch job from the UI', async ({ page }) => {
  await uiSignon(page, ADMIN);
  await chooseOption(page, 5);
  await expect(page).toHaveURL(/\/batch/);
  await page.getByTestId('JOBNAME').selectOption('TRANBKP');
  await page.getByTestId('SUBMIT').click();
  await expect(page.getByTestId('JOBSTAT1')).toHaveText(/COMPLETED/, { timeout: 90_000 });
});
