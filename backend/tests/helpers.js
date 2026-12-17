// Công cụ dùng chung cho các file test API.
// Mỗi file test gọi setup() -> có DB trong bộ nhớ, đồng hồ giả và server chạy ở cổng ngẫu nhiên.
const test = require('node:test');
const bcrypt = require('bcryptjs');
const { openDb, ensureCourtTypes } = require('../src/db');
const { createApp } = require('../src/app');

// Mốc chuẩn: Thứ 4, 02/12/2026, 08:00 giờ VN
const T0 = Date.parse('2026-12-02T08:00:00Z');
const MIN = 60000;
const HOUR = 60 * MIN;

function setup() {
  const db = openDb(':memory:');
  ensureCourtTypes(db);
  // Sân cố định: 1 = bóng đá, 2 = cầu lông, 3 = tennis
  const addCourt = db.prepare('INSERT INTO courts (name,type) VALUES (?,?)');
  addCourt.run('Sân bóng 1', 'football');
  addCourt.run('Cầu lông A', 'badminton');
  addCourt.run('Tennis', 'tennis');
  const addUser = db.prepare(
    "INSERT INTO users (name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,'2026-01-01T00:00:00')");
  addUser.run('Chủ sân', 'owner@t.com', '0900000001', bcrypt.hashSync('owner12345', 4), 'owner');
  addUser.run('Lễ tân', 'staff@t.com', '0900000002', bcrypt.hashSync('staff12345', 4), 'staff');

  const clock = { now: T0 };
  const ctx = { db, clock, base: null, server: null };

  test.before(() => new Promise((ok) => {
    ctx.server = createApp(db, { now: () => clock.now }).listen(0, () => {
      ctx.base = `http://localhost:${ctx.server.address().port}/api`;
      ok();
    });
  }));
  test.after(() => ctx.server.close());

  // Gọi API: trả về { status, data }
  ctx.call = async (method, path, body, token) => {
    const res = await fetch(ctx.base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  };

  let counter = 0;
  // Đăng ký khách mới, trả về token
  ctx.newCustomer = async (name = 'Khach') => {
    counter += 1;
    const r = await ctx.call('POST', '/auth/register', {
      name, email: `${name.toLowerCase()}${counter}@t.com`, phone: `09${String(counter).padStart(8, '0')}`, password: 'matkhau123',
    });
    if (r.status !== 201) throw new Error('Không đăng ký được: ' + JSON.stringify(r.data));
    return r.data.token;
  };
  ctx.login = async (email, password) => (await ctx.call('POST', '/auth/login', { email, password })).data.token;
  ctx.ownerToken = () => ctx.login('owner@t.com', 'owner12345');
  ctx.staffToken = () => ctx.login('staff@t.com', 'staff12345');

  return ctx;
}

module.exports = { setup, T0, MIN, HOUR };
