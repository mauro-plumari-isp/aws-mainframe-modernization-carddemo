import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const ADMIN = { userId: 'ADMIN001', password: 'PASSWORD' };
export const USER = { userId: 'USER0001', password: 'PASSWORD' };

export interface PageOf<T> {
  items: T[];
  page: number;
  pageSize: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export async function signon(request: APIRequestContext, cred = USER): Promise<string> {
  const res = await request.post('/api/auth/signon', { data: cred });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).token as string;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function getJson<T = any>(request: APIRequestContext, token: string, url: string): Promise<T> {
  const res = await request.get(url, { headers: bearer(token) });
  expect(res.status(), `${url}: ${await res.text()}`).toBe(200);
  return (await res.json()) as T;
}

/** Fetches every page of a paginated endpoint (follows hasNext like repeated PF8). */
export async function getAll<T = any>(request: APIRequestContext, token: string, url: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const sep = url.includes('?') ? '&' : '?';
    const p = await getJson<PageOf<T>>(request, token, `${url}${sep}page=${page}&pageSize=100`);
    out.push(...p.items);
    if (!p.hasNext) return out;
  }
}

export interface BatchJob {
  jobId: string;
  jobName: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  returnCode?: number | null;
  log?: string[];
  artifacts?: { name: string; contentType: string; content?: string }[];
}

export const jobIdOf = (job: BatchJob): string => job.jobId;
export const acct11 = (id: number | string): string => String(id).padStart(11, '0');

/** Submits a batch job (the JCL SUBMIT equivalent) and waits for the worker to finish it. */
export async function runJob(
  request: APIRequestContext,
  adminToken: string,
  jobName: string,
  params: Record<string, string> = {},
): Promise<BatchJob> {
  const res = await request.post('/api/batch/jobs', { headers: bearer(adminToken), data: { jobName, params } });
  expect(res.status(), await res.text()).toBe(202);
  return waitForJob(request, adminToken, jobIdOf(await res.json()));
}

export async function waitForJob(request: APIRequestContext, token: string, jobId: string): Promise<BatchJob> {
  let job: BatchJob | undefined;
  await expect
    .poll(
      async () => {
        job = await getJson<BatchJob>(request, token, `/api/batch/jobs/${jobId}`);
        return job.status;
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toMatch(/COMPLETED|FAILED/);
  return job!;
}

export const dec = (s: string | number): number => Math.round(Number(s) * 100);

/** Reads a BMS field rendered by the frontend: input value or text content. */
export async function field(page: Page, id: string): Promise<string> {
  const loc = page.getByTestId(id).first();
  const tag = await loc.evaluate((el) => el.tagName.toLowerCase());
  const v = ['input', 'select', 'textarea'].includes(tag) ? await loc.inputValue() : await loc.innerText();
  return v.trim();
}

export async function uiSignon(page: Page, cred = USER) {
  await page.goto('/signon');
  await page.getByTestId('USERID').fill(cred.userId);
  await page.getByTestId('PASSWD').fill(cred.password);
  await page.getByTestId('PASSWD').press('Enter');
}

export async function chooseOption(page: Page, option: number) {
  await page.getByTestId('OPTION').fill(String(option));
  await page.getByTestId('OPTION').press('Enter');
}
