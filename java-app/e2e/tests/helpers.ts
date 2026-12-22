import { APIRequestContext, expect, Page, request } from '@playwright/test';

export const API_URL = process.env.API_URL ?? 'http://localhost:8080';

export async function signon(page: Page, userId: string, password = 'PASSWORD') {
  await page.goto('/signon');
  await page.getByTestId('signon-userid').fill(userId);
  await page.getByTestId('signon-password').fill(password);
  await page.getByTestId('signon-password').press('Enter');
  await page.waitForFunction(
    () =>
      !location.pathname.startsWith('/signon') ||
      (document.querySelector('[data-testid=message-error]')?.textContent ?? '').trim().length > 0,
  );
}

export const errorMsg = (page: Page) => page.getByTestId('message-error');
export const infoMsg = (page: Page) => page.getByTestId('message-info');

export async function pf(page: Page, key: 'Enter' | 'F3' | 'F4' | 'F5' | 'F7' | 'F8') {
  await page.keyboard.press(key);
}

export async function apiAs(userId: string): Promise<APIRequestContext> {
  const anon = await request.newContext({ baseURL: API_URL });
  const res = await anon.post('/api/auth/signon', { data: { userId, password: 'PASSWORD' } });
  expect(res.ok()).toBeTruthy();
  const { token } = await res.json();
  await anon.dispose();
  return request.newContext({ baseURL: API_URL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

/** Decodes an IBM zoned decimal (signed overpunch) field as written by the COBOL programs. */
export function zoned(text: string, scale = 2): number {
  const pos = '{ABCDEFGHI';
  const neg = '}JKLMNOPQR';
  const last = text[text.length - 1];
  let sign = 1;
  let digit = last;
  if (pos.includes(last)) digit = String(pos.indexOf(last));
  else if (neg.includes(last)) {
    digit = String(neg.indexOf(last));
    sign = -1;
  }
  return (sign * Number(text.slice(0, -1) + digit)) / 10 ** scale;
}
