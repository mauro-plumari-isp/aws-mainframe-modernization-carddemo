import { test, expect } from '@playwright/test';
import { USER, acct11, bearer, getJson, signon } from '../helpers';

let token: string;
test.beforeAll(async ({ request }) => {
  token = await signon(request, USER);
});

test.describe('COACTVWC / COACTUPC accounts', () => {
  test('view account with customer and cards', async ({ request }) => {
    const firstCard = (await getJson(request, token, '/api/cards?page=1')).items[0];
    const view = await getJson(request, token, `/api/accounts/${acct11(firstCard.acctId)}`);
    expect(view.account.acctId).toBe(firstCard.acctId);
    expect(view.customer.custId).toBeTruthy();
    expect(view.cards.map((c: any) => c.cardNum)).toContain(firstCard.cardNum);
    expect(typeof view.account.currBal).toBe('string');
    expect(view.account.currBal).toMatch(/^-?\d+\.\d{2}$/);
  });

  test('account filter validation and not-found', async ({ request }) => {
    let res = await request.get('/api/accounts/00000000000', { headers: bearer(token) });
    expect(res.status()).toBe(400);
    expect((await res.json()).field).toBe('ACCTSID');
    res = await request.get('/api/accounts/abc', { headers: bearer(token) });
    expect(res.status()).toBe(400);
    res = await request.get('/api/accounts/99999999999', { headers: bearer(token) });
    expect(res.status()).toBe(404);
    expect((await res.json()).error).toBe('Did not find this account in account card xref file');
  });

  test('update account: commit, no-change and validation error', async ({ request }) => {
    const firstCard = (await getJson(request, token, '/api/cards?page=1')).items[0];
    const id = acct11(firstCard.acctId);
    const view = await getJson(request, token, `/api/accounts/${id}`);

    const updated = { ...view.account, creditLimit: '12345.00' };
    let res = await request.put(`/api/accounts/${id}`, {
      headers: bearer(token),
      data: { account: updated, customer: view.customer, originalAccount: view.account, originalCustomer: view.customer },
    });
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).message).toBe('Changes committed to database');
    const after = await getJson(request, token, `/api/accounts/${id}`);
    expect(after.account.creditLimit).toBe('12345.00');

    res = await request.put(`/api/accounts/${id}`, {
      headers: bearer(token),
      data: { account: after.account, customer: after.customer, originalAccount: after.account, originalCustomer: after.customer },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe('No change detected with respect to values fetched.');

    res = await request.put(`/api/accounts/${id}`, {
      headers: bearer(token),
      data: {
        account: { ...after.account, activeStatus: 'X' },
        customer: after.customer,
        originalAccount: after.account,
        originalCustomer: after.customer,
      },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).field).toBe('ACSTTUS');

    // Snapshot read before the commit is stale: COACTUPC "record changed" check.
    res = await request.put(`/api/accounts/${id}`, {
      headers: bearer(token),
      data: { account: { ...after.account, creditLimit: '12000.00' }, customer: after.customer, originalAccount: view.account, originalCustomer: view.customer },
    });
    expect(res.status()).toBe(409);
    expect((await res.json()).error).toBe('Record changed by some one else. Please review');

    res = await request.put(`/api/accounts/${id}`, {
      headers: bearer(token),
      data: { account: { ...after.account, creditLimit: '12000.00' }, customer: after.customer },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe('COCRDLIC / COCRDSLC / COCRDUPC cards', () => {
  test('list is paginated 7 per page (PF7/PF8)', async ({ request }) => {
    const p1 = await getJson(request, token, '/api/cards?page=1');
    expect(p1.items).toHaveLength(7);
    expect(p1.hasPrev).toBe(false);
    expect(p1.hasNext).toBe(true);
    const p2 = await getJson(request, token, '/api/cards?page=2');
    expect(p2.hasPrev).toBe(true);
    expect(p2.items[0].cardNum > p1.items[6].cardNum).toBeTruthy();
  });

  test('view and update a card', async ({ request }) => {
    const card = (await getJson(request, token, '/api/cards?page=1')).items[1];
    const view = await getJson(request, token, `/api/cards/${card.cardNum}`);
    expect(view.cardNum).toBe(card.cardNum);

    const res = await request.put(`/api/cards/${card.cardNum}`, {
      headers: bearer(token),
      data: { acctId: view.acctId, embossedName: 'ETOE TEST HOLDER', activeStatus: 'Y', expirationDate: '2030-12-31', originalCard: view },
    });
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    expect(body.message).toBe('Changes committed to database');
    expect(body.card.embossedName).toBe('ETOE TEST HOLDER');

    const bad = await request.put(`/api/cards/${card.cardNum}`, {
      headers: bearer(token),
      data: { acctId: view.acctId, embossedName: 'BAD 123', activeStatus: 'Y', expirationDate: '2030-12-31', originalCard: body.card },
    });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).field).toBe('CRDNAME');

    const stale = await request.put(`/api/cards/${card.cardNum}`, {
      headers: bearer(token),
      data: { acctId: view.acctId, embossedName: 'ETOE OTHER HOLDER', activeStatus: 'Y', expirationDate: '2030-12-31', originalCard: view },
    });
    expect(stale.status()).toBe(409);

    const missing = await request.get('/api/cards/9999999999999999', { headers: bearer(token) });
    expect(missing.status()).toBe(404);
  });
});
