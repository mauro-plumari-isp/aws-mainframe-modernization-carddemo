import { test, expect } from '@playwright/test';
import { ADMIN, USER, bearer, getJson, signon } from '../helpers';

test.describe('COSGN00C sign-on / COMEN01C + COADM01C menus', () => {
  test('health', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.ok()).toBeTruthy();
  });

  test('regular user signs on (credentials are case-insensitive) and gets the user menu', async ({ request }) => {
    const res = await request.post('/api/auth/signon', { data: { userId: 'user0001', password: 'password' } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.userId).toBe('USER0001');
    expect(body.userType).toBe('U');
    const menu = await getJson(request, body.token, '/api/menu');
    const programs = menu.options.map((o: any) => o.program);
    expect(programs).toEqual([
      'COACTVWC', 'COACTUPC', 'COCRDLIC', 'COCRDSLC', 'COCRDUPC',
      'COTRN00C', 'COTRN01C', 'COTRN02C', 'CORPT00C', 'COBIL00C',
    ]);
  });

  test('admin signs on and gets the admin menu', async ({ request }) => {
    const token = await signon(request, ADMIN);
    const me = await getJson(request, token, '/api/auth/me');
    expect(me.userType).toBe('A');
    const menu = await getJson(request, token, '/api/menu');
    const programs = menu.options.map((o: any) => o.program);
    expect(programs.slice(0, 4)).toEqual(['COUSR00C', 'COUSR01C', 'COUSR02C', 'COUSR03C']);
  });

  test('sign-on errors reproduce COSGN00C messages', async ({ request }) => {
    const cases: [object, number, string, string][] = [
      [{ userId: '', password: 'x' }, 400, 'Please enter User ID ...', 'USERID'],
      [{ userId: 'USER0001', password: '' }, 400, 'Please enter Password ...', 'PASSWD'],
      [{ userId: 'NOSUCHUS', password: 'PASSWORD' }, 401, 'User not found. Try again ...', 'USERID'],
      [{ userId: 'USER0001', password: 'WRONGPWD' }, 401, 'Wrong Password. Try again ...', 'PASSWD'],
    ];
    for (const [data, status, error] of cases) {
      const res = await request.post('/api/auth/signon', { data });
      expect(res.status(), JSON.stringify(data)).toBe(status);
      expect((await res.json()).error).toBe(error);
    }
  });

  test('regular user cannot reach admin functions; sign-off revokes the token', async ({ request }) => {
    const token = await signon(request, USER);
    expect((await request.get('/api/users', { headers: bearer(token) })).status()).toBe(403);
    expect((await request.post('/api/batch/jobs', { headers: bearer(token), data: { jobName: 'POSTTRAN' } })).status()).toBe(403);
    expect((await request.post('/api/auth/signoff', { headers: bearer(token) })).status()).toBe(204);
    expect((await request.get('/api/menu', { headers: bearer(token) })).status()).toBe(401);
    expect((await request.get('/api/menu')).status()).toBe(401);
  });
});
