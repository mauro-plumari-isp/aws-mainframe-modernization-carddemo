import { test, expect } from '@playwright/test';
import { ADMIN, USER, acct11, bearer, dec, getAll, getJson, runJob, signon } from '../helpers';

let admin: string;
let user: string;
test.beforeAll(async ({ request }) => {
  admin = await signon(request, ADMIN);
  user = await signon(request, USER);
});

test.describe.serial('batch jobs (JCL replacements)', () => {
  test('POSTTRAN (CBTRN02C) posts daily transactions and updates balances consistently', async ({ request }) => {
    const before = new Set((await getAll(request, user, '/api/transactions')).map((t: any) => t.tranId));
    const cards = await getAll(request, user, '/api/cards');
    const acctIds = [...new Set(cards.map((c: any) => c.acctId as number))];
    const balBefore = new Map<number, number>();
    for (const a of acctIds) balBefore.set(a, dec((await getJson(request, user, `/api/bill-payment/${acct11(a)}`)).currBal));

    const job = await runJob(request, admin, 'POSTTRAN');
    expect(job.status, (job.log ?? []).join('\n')).toBe('COMPLETED');
    expect([0, 4]).toContain(job.returnCode);

    const posted = (await getAll(request, user, '/api/transactions')).filter((t: any) => !before.has(t.tranId));
    expect(posted.length).toBeGreaterThan(0);
    expect(posted.length).toBeLessThanOrEqual(300);

    const acctOfCard = new Map(cards.map((c: any) => [c.cardNum as string, c.acctId as number]));
    const delta = new Map<number, number>();
    for (const t of posted) {
      const a = acctOfCard.get(t.cardNum)!;
      expect(a, `posted transaction ${t.tranId} has a known card`).toBeDefined();
      expect(t.procTs).toBeTruthy();
      delta.set(a, (delta.get(a) ?? 0) + dec(t.amt));
    }
    // CBTRN02C 2800-UPDATE-ACCOUNT-REC: ACCT-CURR-BAL += DALYTRAN-AMT for every posted record.
    for (const a of acctIds) {
      const after = dec((await getJson(request, user, `/api/bill-payment/${acct11(a)}`)).currBal);
      expect(after, `account ${a}`).toBe(balBefore.get(a)! + (delta.get(a) ?? 0));
    }
  });

  test('INTCALC (CBACT04C) + COMBTRAN add interest transactions', async ({ request }) => {
    const job = await runJob(request, admin, 'INTCALC', { runDate: '2022071800' });
    expect(job.status, (job.log ?? []).join('\n')).toBe('COMPLETED');
    const comb = await runJob(request, admin, 'COMBTRAN');
    expect(comb.status, (comb.log ?? []).join('\n')).toBe('COMPLETED');
    const all = await getAll(request, user, '/api/transactions');
    expect(all.some((t: any) => t.source === 'System' && t.desc.startsWith('Int. for a/c'))).toBeTruthy();
  });

  test('CREASTMT (CBSTM03A/B) generates text and HTML statements', async ({ request }) => {
    const job = await runJob(request, admin, 'CREASTMT');
    expect(job.status, (job.log ?? []).join('\n')).toBe('COMPLETED');
    const names = (job.artifacts ?? []).map((a) => a.name);
    expect(names.length).toBeGreaterThanOrEqual(2);
    const text = await request.get(`/api/batch/jobs/${job.jobId}/artifacts/${names.find((n) => !/html/i.test(n))}`, { headers: bearer(admin) });
    expect(text.status()).toBe(200);
    const body = await text.text();
    expect(body).toContain('START OF STATEMENT');
    expect(body).toContain('END OF STATEMENT');
    const html = await request.get(`/api/batch/jobs/${job.jobId}/artifacts/${names.find((n) => /html/i.test(n))}`, { headers: bearer(admin) });
    expect(html.status()).toBe(200);
    expect(await html.text()).toMatch(/<html/i);
  });

  test('CORPT00C custom report enqueues TRANREPT (CBTRN03C)', async ({ request }) => {
    const res = await request.post('/api/reports', {
      headers: bearer(user),
      data: { reportType: 'custom', startDate: '2022-01-01', endDate: '2022-12-31', confirm: 'Y' },
    });
    expect(res.status(), await res.text()).toBe(202);
    const body = await res.json();
    expect(body.message).toBe('Custom report submitted for printing ...');
    expect(body.job.jobName).toBe('TRANREPT');
  });
});
