import { test, expect } from '@playwright/test';
import { USER, acct11, bearer, dec, getJson, signon } from '../helpers';

let token: string;
test.beforeAll(async ({ request }) => {
  token = await signon(request, USER);
});

test.describe('COTRN02C / COTRN00C / COTRN01C transactions', () => {
  test('add a transaction by card number, then list and view it', async ({ request }) => {
    const card = (await getJson(request, token, '/api/cards?page=1')).items[2];
    const data = {
      acctId: null, cardNum: card.cardNum, typeCd: '01', catCd: '0001', source: 'POS TERM',
      desc: 'E2E PURCHASE', amt: '-12.50', origDate: '2024-01-15', procDate: '2024-01-15',
      merchantId: '123456789', merchantName: 'E2E SHOP', merchantCity: 'MILANO', merchantZip: '20121',
      confirm: 'Y',
    };

    let res = await request.post('/api/transactions', { headers: bearer(token), data: { ...data, confirm: 'N' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe('Confirm to add this transaction...');

    res = await request.post('/api/transactions', { headers: bearer(token), data: { ...data, amt: '12.5x' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).field).toBe('TRNAMT');

    res = await request.post('/api/transactions', { headers: bearer(token), data: { ...data, origDate: '2024-02-30' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).field).toBe('TORIGDT');

    res = await request.post('/api/transactions', { headers: bearer(token), data });
    expect(res.status(), await res.text()).toBe(201);
    const { transaction, message } = await res.json();
    expect(transaction.tranId).toMatch(/^\d{16}$/);
    expect(message).toBe(`Transaction added successfully.  Your Tran ID is ${transaction.tranId}.`);
    expect(transaction.amt).toBe('-12.50');

    const viewed = await getJson(request, token, `/api/transactions/${transaction.tranId}`);
    expect(viewed.desc).toBe('E2E PURCHASE');
    expect(viewed.cardNum).toBe(card.cardNum);

    const list = await getJson(request, token, `/api/transactions?startTranId=${transaction.tranId}`);
    expect(list.items[0].tranId).toBe(transaction.tranId);
    expect(list.pageSize).toBe(10);

    const missing = await request.get('/api/transactions/0000000000000000', { headers: bearer(token) });
    expect(missing.status()).toBe(404);
  });
});

test.describe('COBIL00C bill payment', () => {
  test('pays the full balance and zeroes it; second payment has nothing to pay', async ({ request }) => {
    const cards = (await getJson(request, token, '/api/cards?page=1')).items as any[];
    let acctId = '';
    let before = 0;
    for (const c of cards) {
      const b = await getJson(request, token, `/api/bill-payment/${acct11(c.acctId)}`);
      if (dec(b.currBal) > 0) {
        acctId = acct11(c.acctId);
        before = dec(b.currBal);
        break;
      }
    }
    expect(acctId, 'an account with a positive balance on the first card page').not.toBe('');

    let res = await request.post('/api/bill-payment', { headers: bearer(token), data: { acctId, confirm: 'Y' } });
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    expect(dec(body.transaction.amt)).toBe(before);
    expect(body.transaction.typeCd).toBe('02');
    expect(body.transaction.desc).toBe('BILL PAYMENT - ONLINE');
    expect(body.message).toBe(`Payment successful.  Your Transaction ID is ${body.transaction.tranId}.`);
    expect(dec(body.account.currBal)).toBe(0);
    expect(dec((await getJson(request, token, `/api/bill-payment/${acctId}`)).currBal)).toBe(0);

    res = await request.post('/api/bill-payment', { headers: bearer(token), data: { acctId, confirm: 'Y' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe('You have nothing to pay...');
  });
});
