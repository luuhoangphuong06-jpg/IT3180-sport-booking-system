const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');

const t = setup();
// T0 = Thứ 4 02/12/2026 08:00. Sân 1 bóng đá, 2 cầu lông (120k/160k), 3 tennis
const walkIn = (token, body) => t.call('POST', '/staff/bookings',
  { customer_name: 'Anh Bình', customer_phone: '0933333333', ...body }, token);

test('chỉ staff và owner dùng được quầy', async () => {
  const customer = await t.newCustomer('Khach');
  assert.strictEqual((await t.call('GET', '/staff/schedule?date=2026-12-02')).status, 401);
  assert.strictEqual((await t.call('GET', '/staff/schedule?date=2026-12-02', null, customer)).status, 403);
  assert.strictEqual((await t.call('GET', '/staff/schedule?date=2026-12-02', null, await t.staffToken())).status, 200);
  assert.strictEqual((await t.call('GET', '/staff/schedule?date=2026-12-02', null, await t.ownerToken())).status, 200);
});

test('đặt hộ khách gọi điện: không cần tài khoản, không bị giới hạn 3 lượt', async () => {
  const staff = await t.staffToken();
  for (const slot of [2, 3, 4, 5]) {
    const r = await walkIn(staff, { court_id: 2, date: '2026-12-02', slot });
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.data.user_id, null);
    assert.strictEqual(r.data.customer_phone, '0933333333');
  }
  assert.strictEqual((await walkIn(staff, { court_id: 2, date: '2026-12-02', slot: 2 })).status, 409); // trùng
  assert.strictEqual((await walkIn(staff, { court_id: 2, date: '2026-12-03', slot: 2, customer_phone: '123' })).status, 400);
  assert.strictEqual((await walkIn(staff, { court_id: 2, date: '2026-12-02', slot: 0 })).status, 400); // đã qua
});

test('lịch tổng quan: lưới sân × 11 ca, ô có lượt đặt hiện tên khách', async () => {
  const staff = await t.staffToken();
  const r = await t.call('GET', '/staff/schedule?date=2026-12-02', null, staff);
  assert.strictEqual(r.data.courts.length, 3);
  const badminton = r.data.courts.find((c) => c.id === 2);
  assert.strictEqual(badminton.cells.length, 11);
  assert.strictEqual(badminton.cells[2].booking.customer_name, 'Anh Bình');
  assert.strictEqual(badminton.cells[0].past, true);
  assert.strictEqual(badminton.cells[6].booking, null);
  assert.strictEqual(badminton.cells[7].price, 160000);
  assert.strictEqual((await t.call('GET', '/staff/schedule?date=abc', null, staff)).status, 400);
});

test('vòng đời: chờ cọc -> đã cọc -> đã thanh toán đủ (BR-07, BR-09)', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 1, date: '2026-12-03', slot: 3 })).data; // 450k, cọc 135k
  const dep = await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff);
  assert.strictEqual(dep.status, 200);
  assert.strictEqual(dep.data.status, 'deposited');
  assert.strictEqual(dep.data.deposit_paid, 135000);
  assert.strictEqual(dep.data.remaining, 315000);
  assert.strictEqual((await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff)).status, 409);
  const done = await t.call('POST', `/staff/bookings/${b.id}/complete`, null, staff);
  assert.strictEqual(done.data.status, 'completed');
  assert.strictEqual(done.data.counter_paid, 315000);
  assert.strictEqual(done.data.remaining, 0);
  assert.strictEqual((await t.call('POST', `/staff/bookings/${b.id}/cancel`, null, staff)).status, 409);
});

test('khách trả đủ tại quầy luôn, không qua bước cọc', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 1, date: '2026-12-03', slot: 4 })).data;
  const done = await t.call('POST', `/staff/bookings/${b.id}/complete`, null, staff);
  assert.strictEqual(done.data.status, 'completed');
  assert.strictEqual(done.data.counter_paid, 450000);
});

test('nhân viên xác nhận cọc cho lượt khách tự đặt online', async () => {
  const customer = await t.newCustomer('Online');
  const b = (await t.call('POST', '/bookings', { court_id: 3, date: '2026-12-04', slot: 1 }, customer)).data;
  await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, await t.staffToken());
  const mine = (await t.call('GET', '/bookings/mine', null, customer)).data;
  assert.strictEqual(mine[0].status, 'deposited');
  assert.strictEqual(mine[0].payment, undefined);
});

test('nhân viên hủy: lượt chuyển sang staff_cancelled và nhả sân', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 3, date: '2026-12-05', slot: 1 })).data;
  await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff);
  const c = await t.call('POST', `/staff/bookings/${b.id}/cancel`, null, staff);
  assert.strictEqual(c.data.status, 'staff_cancelled');
  assert.strictEqual((await walkIn(staff, { court_id: 3, date: '2026-12-05', slot: 1 })).status, 201);
});

test('đổi ca: tính lại giá theo ca mới, giữ cọc, chặn trùng', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 2, date: '2026-12-08', slot: 2 })).data; // thứ 3, 120k, cọc 36k
  await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff);
  const moved = await t.call('POST', `/staff/bookings/${b.id}/move`, { court_id: 2, date: '2026-12-08', slot: 8 }, staff);
  assert.strictEqual(moved.status, 200);
  assert.strictEqual(moved.data.slot, 8);
  assert.strictEqual(moved.data.price, 160000); // giờ vàng
  assert.strictEqual(moved.data.deposit_paid, 36000);
  assert.strictEqual(moved.data.status, 'deposited');

  const other = (await walkIn(staff, { court_id: 2, date: '2026-12-08', slot: 9 })).data;
  assert.strictEqual((await t.call('POST', `/staff/bookings/${other.id}/move`, { court_id: 2, date: '2026-12-08', slot: 8 }, staff)).status, 409);
  assert.strictEqual((await t.call('POST', `/staff/bookings/${other.id}/move`, { court_id: 2, date: '2026-12-08', slot: 9 }, staff)).status, 400);
  assert.strictEqual((await t.call('POST', `/staff/bookings/${other.id}/move`, { court_id: 2, date: '2026-12-20', slot: 1 }, staff)).status, 400);
  // ca cũ đã được nhả
  assert.strictEqual((await walkIn(staff, { court_id: 2, date: '2026-12-08', slot: 2 })).status, 201);
});

test('đổi sang ca rẻ hơn tiền đã cọc: hoàn phần thừa, không thu âm, doanh thu đúng', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 1, date: '2026-12-09', slot: 8 })).data; // 600k, cọc 180k
  await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff);
  const moved = (await t.call('POST', `/staff/bookings/${b.id}/move`, { court_id: 2, date: '2026-12-09', slot: 1 }, staff)).data; // 120k
  assert.strictEqual(moved.refund_due, 60000);
  assert.strictEqual(moved.deposit_paid, 120000);
  assert.strictEqual(moved.remaining, 0);
  const done = (await t.call('POST', `/staff/bookings/${b.id}/complete`, null, staff)).data;
  assert.strictEqual(done.counter_paid, 0);
  const report = (await t.call('GET', '/admin/reports/revenue?from=2026-12-09&to=2026-12-09', null, await t.ownerToken())).data;
  assert.strictEqual(report.totals.total, 120000);
  assert.strictEqual(report.totals.counter, 0);
});

test('đổi ca khi chưa cọc: tiền cọc tính lại 30% theo giá mới (BR-06)', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 1, date: '2026-12-09', slot: 9 })).data; // 600k, cọc 180k
  const moved = (await t.call('POST', `/staff/bookings/${b.id}/move`, { court_id: 2, date: '2026-12-09', slot: 2 }, staff)).data;
  assert.strictEqual(moved.deposit, 36000);
  assert.strictEqual(moved.refund_due, 0);
  const dep = (await t.call('POST', `/staff/bookings/${b.id}/deposit`, null, staff)).data;
  assert.strictEqual(dep.remaining, 84000);
});

test('đổi lượt chưa cọc sang ca sát giờ: hạn cọc không muộn hơn giờ chơi (BR-06)', async () => {
  const staff = await t.staffToken();
  const b = (await walkIn(staff, { court_id: 3, date: '2026-12-09', slot: 0 })).data;
  t.db.prepare("UPDATE bookings SET deposit_deadline='2026-12-02T09:20:00' WHERE id=?").run(b.id);
  const moved = (await t.call('POST', `/staff/bookings/${b.id}/move`, { court_id: 3, date: '2026-12-02', slot: 2 }, staff)).data;
  assert.strictEqual(moved.deposit_deadline, '2026-12-02T09:00:00');
});

test('số ca sai kiểu bị từ chối', async () => {
  const staff = await t.staffToken();
  for (const slot of [true, [2], null, '', ' ', 1.5]) {
    assert.strictEqual((await walkIn(staff, { court_id: 1, date: '2026-12-07', slot })).status, 400, JSON.stringify(slot));
  }
});
