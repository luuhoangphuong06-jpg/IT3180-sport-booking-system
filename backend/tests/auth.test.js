const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');

const t = setup();

test('đăng ký: tạo tài khoản customer và trả token', async () => {
  const r = await t.call('POST', '/auth/register',
    { name: 'Lan', email: 'Lan@T.com ', phone: '0912 345 678', password: 'matkhau123', role: 'owner' });
  assert.strictEqual(r.status, 201);
  assert.ok(r.data.token);
  assert.strictEqual(r.data.user.role, 'customer'); // không tự nâng quyền được
  assert.strictEqual(r.data.user.email, 'lan@t.com');
  assert.strictEqual(r.data.user.phone, '0912345678');
  const row = t.db.prepare('SELECT password_hash FROM users WHERE email=?').get('lan@t.com');
  assert.notStrictEqual(row.password_hash, 'matkhau123'); // BR-12: không lưu mật khẩu thô
});

test('đăng ký: dữ liệu sai và email trùng bị từ chối', async () => {
  const base = { name: 'A', email: 'a@t.com', phone: '0911111111', password: 'matkhau123' };
  assert.strictEqual((await t.call('POST', '/auth/register', { ...base, password: 'ngan' })).status, 400);
  assert.strictEqual((await t.call('POST', '/auth/register', { ...base, phone: '12345' })).status, 400);
  assert.strictEqual((await t.call('POST', '/auth/register', { ...base, email: 'khong-phai-email' })).status, 400);
  assert.strictEqual((await t.call('POST', '/auth/register', { ...base, name: '  ' })).status, 400);
  assert.strictEqual((await t.call('POST', '/auth/register', base)).status, 201);
  const dup = await t.call('POST', '/auth/register', base);
  assert.strictEqual(dup.status, 409);
  assert.match(dup.data.error, /đã được đăng ký/);
});

test('đăng nhập: sai thông tin không tiết lộ sai ở đâu', async () => {
  const a = await t.call('POST', '/auth/login', { email: 'owner@t.com', password: 'sai-mat-khau' });
  const b = await t.call('POST', '/auth/login', { email: 'khongco@t.com', password: 'owner12345' });
  assert.strictEqual(a.status, 401);
  assert.strictEqual(a.data.error, b.data.error);
  const ok = await t.call('POST', '/auth/login', { email: 'owner@t.com', password: 'owner12345' });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.data.user.role, 'owner');
});

test('hồ sơ: xem, sửa tên/SĐT, cần đăng nhập', async () => {
  assert.strictEqual((await t.call('GET', '/me')).status, 401);
  assert.strictEqual((await t.call('GET', '/me', null, 'token-gia')).status, 401);
  const token = await t.newCustomer('Minh');
  const me = await t.call('GET', '/me', null, token);
  assert.strictEqual(me.data.user.name, 'Minh');
  const upd = await t.call('PUT', '/me', { name: 'Minh Nguyễn', phone: '0988888888' }, token);
  assert.strictEqual(upd.status, 200);
  assert.strictEqual((await t.call('GET', '/me', null, token)).data.user.phone, '0988888888');
  assert.strictEqual((await t.call('PUT', '/me', { name: 'X', phone: 'abc' }, token)).status, 400);
});

test('đổi mật khẩu: phải đúng mật khẩu cũ, mật khẩu mới đủ dài', async () => {
  const r = await t.call('POST', '/auth/register', { name: 'Hung', email: 'hung@t.com', phone: '0922222222', password: 'matkhau123' });
  const token = r.data.token;
  const wrong = await t.call('PUT', '/me/password', { current_password: 'sai', new_password: 'moi123456' }, token);
  assert.strictEqual(wrong.status, 400);
  const short = await t.call('PUT', '/me/password', { current_password: 'matkhau123', new_password: 'ngan' }, token);
  assert.strictEqual(short.status, 400);
  const ok = await t.call('PUT', '/me/password', { current_password: 'matkhau123', new_password: 'moi123456' }, token);
  assert.strictEqual(ok.status, 200);
  assert.strictEqual((await t.call('POST', '/auth/login', { email: 'hung@t.com', password: 'matkhau123' })).status, 401);
  assert.strictEqual((await t.call('POST', '/auth/login', { email: 'hung@t.com', password: 'moi123456' })).status, 200);
});

test('API không tồn tại trả 404 dạng JSON', async () => {
  const r = await t.call('GET', '/khong-co');
  assert.strictEqual(r.status, 404);
  assert.ok(r.data.error);
});
