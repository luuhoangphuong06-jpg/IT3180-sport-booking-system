const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');

const t = setup();

test('chỉ owner quản lý tài khoản', async () => {
  assert.strictEqual((await t.call('GET', '/admin/users', null, await t.staffToken())).status, 403);
  const list = await t.call('GET', '/admin/users', null, await t.ownerToken());
  assert.strictEqual(list.status, 200);
  assert.ok(list.data.every((u) => u.password_hash === undefined)); // không lộ mật khẩu băm
});

test('tạo tài khoản nhân viên đăng nhập được với vai trò staff', async () => {
  const owner = await t.ownerToken();
  const body = { name: 'Lễ tân 2', email: 'letan2@t.com', phone: '0944444444', password: 'letan12345' };
  const r = await t.call('POST', '/admin/users', body, owner);
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.role, 'staff');
  assert.strictEqual((await t.call('POST', '/admin/users', body, owner)).status, 409);
  assert.strictEqual((await t.call('POST', '/admin/users', { ...body, email: 'x@t.com', password: '123' }, owner)).status, 400);
  const login = await t.call('POST', '/auth/login', { email: 'letan2@t.com', password: 'letan12345' });
  assert.strictEqual(login.data.user.role, 'staff');
});

test('tìm kiếm theo tên/email/SĐT và lọc theo vai trò', async () => {
  const owner = await t.ownerToken();
  await t.newCustomer('Phuong');
  const byName = await t.call('GET', '/admin/users?q=phuong', null, owner);
  assert.strictEqual(byName.data.length, 1);
  const staffs = await t.call('GET', '/admin/users?role=staff', null, owner);
  assert.ok(staffs.data.length >= 1 && staffs.data.every((u) => u.role === 'staff'));
});

test('BR-11: khóa tài khoản -> không đăng nhập được, token cũ bị chặn; mở khóa dùng lại được', async () => {
  const owner = await t.ownerToken();
  await t.call('POST', '/auth/register', { name: 'Bi', email: 'bi@t.com', phone: '0955555555', password: 'matkhau123' });
  const token = await t.login('bi@t.com', 'matkhau123');
  const id = (await t.call('GET', '/me', null, token)).data.user.id;

  const lock = await t.call('PUT', `/admin/users/${id}/lock`, { locked: true }, owner);
  assert.strictEqual(lock.data.locked, 1);
  assert.strictEqual((await t.call('GET', '/me', null, token)).status, 401);
  assert.strictEqual((await t.call('POST', '/bookings', { court_id: 1, date: '2026-12-03', slot: 2 }, token)).status, 401);
  const login = await t.call('POST', '/auth/login', { email: 'bi@t.com', password: 'matkhau123' });
  assert.strictEqual(login.status, 403);
  assert.match(login.data.error, /bị khóa/);

  await t.call('PUT', `/admin/users/${id}/lock`, { locked: false }, owner);
  assert.strictEqual((await t.call('GET', '/me', null, token)).status, 200);
});

test('không khóa được tài khoản chủ sân', async () => {
  const owner = await t.ownerToken();
  const me = (await t.call('GET', '/me', null, owner)).data.user;
  assert.strictEqual((await t.call('PUT', `/admin/users/${me.id}/lock`, { locked: true }, owner)).status, 400);
  assert.strictEqual((await t.call('PUT', '/admin/users/999/lock', { locked: true }, owner)).status, 404);
});
