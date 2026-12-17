const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');

const t = setup();

test('chỉ owner quản lý sân và bảng giá; staff bị từ chối', async () => {
  const staff = await t.staffToken();
  assert.strictEqual((await t.call('GET', '/admin/courts', null, staff)).status, 403);
  assert.strictEqual((await t.call('GET', '/admin/courts')).status, 401);
  assert.strictEqual((await t.call('PUT', '/admin/court-types/football', { normal_price: 1000, gold_price: 1000 }, staff)).status, 403);
});

test('thêm, sửa, ẩn sân; sân ẩn không hiện cho khách và không nhận đặt', async () => {
  const owner = await t.ownerToken();
  const add = await t.call('POST', '/admin/courts', { name: 'Sân bóng 2', type: 'football' }, owner);
  assert.strictEqual(add.status, 201);
  assert.strictEqual((await t.call('POST', '/admin/courts', { name: '', type: 'football' }, owner)).status, 400);
  assert.strictEqual((await t.call('POST', '/admin/courts', { name: 'X', type: 'golf' }, owner)).status, 400);

  const id = add.data.id;
  const hide = await t.call('PUT', `/admin/courts/${id}`, { name: 'Sân bóng 2 (sửa)', type: 'football', active: false }, owner);
  assert.strictEqual(hide.data.active, 0);
  assert.strictEqual(hide.data.name, 'Sân bóng 2 (sửa)');
  assert.ok(!(await t.call('GET', '/courts')).data.some((c) => c.id === id));
  assert.strictEqual((await t.call('GET', `/courts/${id}/slots?date=2026-12-03`)).status, 404);
  const customer = await t.newCustomer('K');
  const r = await t.call('POST', '/bookings', { court_id: id, date: '2026-12-03', slot: 3 }, customer);
  assert.strictEqual(r.status, 409);
  assert.ok((await t.call('GET', '/admin/courts', null, owner)).data.some((c) => c.id === id));
  assert.strictEqual((await t.call('PUT', '/admin/courts/999', { name: 'A', type: 'tennis' }, owner)).status, 404);
});

test('sửa bảng giá: áp dụng cho lượt mới, lượt cũ giữ giá đã chốt (BR-05)', async () => {
  const owner = await t.ownerToken();
  const customer = await t.newCustomer('L');
  const before = (await t.call('POST', '/bookings', { court_id: 3, date: '2026-12-03', slot: 2 }, customer)).data;
  assert.strictEqual(before.price, 250000);

  const upd = await t.call('PUT', '/admin/court-types/tennis', { normal_price: 300000, gold_price: 400000 }, owner);
  assert.strictEqual(upd.status, 200);
  assert.strictEqual((await t.call('PUT', '/admin/court-types/tennis', { normal_price: -1, gold_price: 0 }, owner)).status, 400);
  assert.strictEqual((await t.call('PUT', '/admin/court-types/tennis', { normal_price: 300500, gold_price: 0 }, owner)).status, 400);
  assert.strictEqual((await t.call('PUT', '/admin/court-types/golf', { normal_price: 1000, gold_price: 1000 }, owner)).status, 404);

  const slots = (await t.call('GET', '/courts/3/slots?date=2026-12-03')).data.slots;
  assert.strictEqual(slots[3].price, 300000);
  assert.strictEqual(slots[8].price, 400000);
  const mine = (await t.call('GET', '/bookings/mine', null, customer)).data;
  assert.strictEqual(mine.find((b) => b.id === before.id).price, 250000);
});

test('bỏ trống giá bị từ chối, không biến thành 0đ', async () => {
  const owner = await t.ownerToken();
  const before = (await t.call('GET', '/court-types')).data;
  for (const v of ['', null, undefined, ' ']) {
    assert.strictEqual((await t.call('PUT', '/admin/court-types/tennis', { normal_price: v, gold_price: 330000 }, owner)).status, 400);
  }
  assert.deepStrictEqual((await t.call('GET', '/court-types')).data, before);
});

test('ẩn sân: lượt đã đặt vẫn hiện trên lịch quầy để nhân viên xử lý', async () => {
  const owner = await t.ownerToken();
  const c = (await t.call('POST', '/admin/courts', { name: 'Sân sắp ẩn', type: 'tennis' }, owner)).data;
  await t.call('POST', '/staff/bookings', { court_id: c.id, date: '2026-12-04', slot: 3, customer_name: 'Khách', customer_phone: '0911111111' }, owner);
  await t.call('PUT', `/admin/courts/${c.id}`, { name: c.name, type: c.type, active: false }, owner);
  const on = async (date) => (await t.call('GET', `/staff/schedule?date=${date}`, null, owner)).data.courts.find((x) => x.id === c.id);
  const row = await on('2026-12-04');
  assert.strictEqual(row.active, false);
  assert.ok(row.cells[3].booking);
  assert.strictEqual(await on('2026-12-05'), undefined); // ngày không có lượt thì không hiện sân ẩn
});
