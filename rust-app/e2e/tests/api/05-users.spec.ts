import { test, expect } from '@playwright/test';
import { ADMIN, bearer, getJson, signon } from '../helpers';

test('COUSR00C-03C user administration lifecycle', async ({ request }) => {
  const admin = await signon(request, ADMIN);
  const h = bearer(admin);
  const id = 'E2EUSR01';

  const list = await getJson(request, admin, '/api/users?page=1');
  expect(list.pageSize).toBe(10);
  expect(list.items.length).toBe(10);
  expect(list.items.every((u: any) => !('passwordHash' in u))).toBeTruthy();

  let res = await request.post('/api/users', { headers: h, data: { userId: id, firstName: '', lastName: 'Test', password: 'secret1', userType: 'U' } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe('First Name can NOT be empty...');

  res = await request.post('/api/users', { headers: h, data: { userId: id, firstName: 'E2e', lastName: 'Tester', password: 'secret1', userType: 'U' } });
  expect(res.status(), await res.text()).toBe(201);
  expect((await res.json()).message).toBe(`User ${id} has been added ...`);

  res = await request.post('/api/users', { headers: h, data: { userId: id, firstName: 'E2e', lastName: 'Tester', password: 'secret1', userType: 'U' } });
  expect(res.status()).toBe(409);
  expect((await res.json()).error).toBe('User ID already exist...');

  const newUser = await request.post('/api/auth/signon', { data: { userId: id, password: 'SECRET1' } });
  expect(newUser.status()).toBe(200);

  res = await request.put(`/api/users/${id}`, { headers: h, data: { firstName: 'E2e', lastName: 'Tester', password: 'secret1', userType: 'U' } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe('Please modify to update ...');

  res = await request.put(`/api/users/${id}`, { headers: h, data: { firstName: 'E2e', lastName: 'Admin', password: 'secret1', userType: 'A' } });
  expect(res.status(), await res.text()).toBe(200);
  const u = await getJson(request, admin, `/api/users/${id}`);
  expect(u.lastName).toBe('Admin');
  expect(u.userType).toBe('A');
  expect(u.passwordHash).toBeUndefined();

  res = await request.delete(`/api/users/${id}`, { headers: h });
  expect(res.status()).toBe(200);
  expect((await res.json()).message).toBe(`User ${id} has been deleted ...`);
  expect((await request.get(`/api/users/${id}`, { headers: h })).status()).toBe(404);
});
