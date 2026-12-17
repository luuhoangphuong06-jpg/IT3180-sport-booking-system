const test = require('node:test');
const assert = require('node:assert');
const { setup, T0, MIN } = require('./helpers');

const t = setup();
// T0 = Thứ 4 02/12/2026 08:00. Sân 1 = bóng đá (450k thường / 600k vàng)
const book = (token, body) => t.call('POST', '/bookings', body, token);

test('xem sân và bảng giá không cần đăng nhập', async () => {
  const courts = await t.call('GET', '/courts');
  assert.strictEqual(courts.status, 200);
  assert.strictEqual(courts.data.length, 3);
  const football = await t.call('GET', '/courts?type=football');
  assert.deepStrictEqual(football.data.map((c) => c.id), [1]);
  assert.strictEqual((await t.call('GET', '/court-types')).data.length, 3);
  assert.strictEqual((await t.call('GET', '/courts/99')).status, 404);
});

test('ca trống: 11 ca, ca đã qua là past, giá giờ vàng (BR-01, BR-05)', async () => {
  const r = await t.call('GET', '/courts/1/slots?date=2026-12-02');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.slots.length, 11);
  assert.strictEqual(r.data.slots[0].status, 'past');   // 06:00
  assert.strictEqual(r.data.slots[1].status, 'past');   // 07:30 đã bắt đầu
  assert.strictEqual(r.data.slots[2].status, 'free');   // 09:00
  assert.strictEqual(r.data.slots[2].price, 450000);
  assert.strictEqual(r.data.slots[7].price, 600000);    // 16:30 giờ vàng
  assert.ok(r.data.slots[7].gold);
  const sat = await t.call('GET', '/courts/1/slots?date=2026-12-05');
  assert.ok(sat.data.slots.every((s) => s.gold && s.price === 600000)); // thứ 7 vàng cả ngày
  assert.strictEqual((await t.call('GET', '/courts/1/slots?date=2026-12-10')).status, 400); // quá 7 ngày
  assert.strictEqual((await t.call('GET', '/courts/1/slots?date=2026-12-01')).status, 400); // hôm qua
});

test('đặt ca: chờ cọc, chốt giá, cọc 30%, thông tin chuyển khoản mô phỏng', async () => {
  const token = await t.newCustomer('Nam');
  assert.strictEqual((await book(null, { court_id: 1, date: '2026-12-03', slot: 8 })).status, 401);
  const r = await book(token, { court_id: 1, date: '2026-12-03', slot: 8 });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.status, 'pending_deposit');
  assert.strictEqual(r.data.price, 600000);
  assert.strictEqual(r.data.deposit, 180000);
  assert.strictEqual(r.data.deposit_deadline, '2026-12-02T08:30:00');
  assert.strictEqual(r.data.payment.content, `DATSAN ${r.data.id}`);
  assert.strictEqual(r.data.payment.simulated, true);
  const slots = await t.call('GET', '/courts/1/slots?date=2026-12-03', null, token);
  assert.strictEqual(slots.data.slots[8].status, 'booked');
  assert.ok(slots.data.slots[8].mine);
});

test('BR-02: trùng ca bị chặn, kể cả 2 người bấm cùng lúc', async () => {
  const [a, b, c] = [await t.newCustomer('A'), await t.newCustomer('B'), await t.newCustomer('C')];
  assert.strictEqual((await book(a, { court_id: 2, date: '2026-12-04', slot: 3 })).status, 201);
  const dup = await book(b, { court_id: 2, date: '2026-12-04', slot: 3 });
  assert.strictEqual(dup.status, 409);
  const results = await Promise.all([b, c].map((tk) => book(tk, { court_id: 2, date: '2026-12-04', slot: 4 })));
  assert.deepStrictEqual(results.map((x) => x.status).sort(), [201, 409]);
});

test('BR-03: dữ liệu sai, ca đã qua, quá 7 ngày bị từ chối', async () => {
  const token = await t.newCustomer('D');
  assert.strictEqual((await book(token, { court_id: 1, date: '2026-12-02', slot: 1 })).status, 400);
  assert.strictEqual((await book(token, { court_id: 1, date: '2026-12-10', slot: 0 })).status, 400);
  assert.strictEqual((await book(token, { court_id: 1, date: '2026-12-03', slot: 11 })).status, 400);
  assert.strictEqual((await book(token, { court_id: 1, date: '2026-12-03', slot: '' })).status, 400);
  assert.strictEqual((await book(token, { court_id: 1, date: '03/12/2026', slot: 1 })).status, 400);
  assert.strictEqual((await book(token, { court_id: 99, date: '2026-12-03', slot: 1 })).status, 404);
});

test('BR-04: tối đa 3 lượt chưa chơi', async () => {
  const token = await t.newCustomer('E');
  for (const slot of [0, 1, 2]) assert.strictEqual((await book(token, { court_id: 3, date: '2026-12-06', slot })).status, 201);
  const fourth = await book(token, { court_id: 3, date: '2026-12-06', slot: 3 });
  assert.strictEqual(fourth.status, 409);
  assert.match(fourth.data.error, /tối đa 3/);
});

test('BR-06: quá 30 phút chưa cọc thì tự hủy và nhả sân', async () => {
  const a = await t.newCustomer('F');
  const b = await t.newCustomer('G');
  const r = await book(a, { court_id: 3, date: '2026-12-07', slot: 5 });
  assert.strictEqual(r.status, 201);
  t.clock.now = T0 + 31 * MIN;
  try {
    const mine = await t.call('GET', '/bookings/mine', null, a);
    assert.strictEqual(mine.data.find((x) => x.id === r.data.id).status, 'expired');
    assert.strictEqual((await book(b, { court_id: 3, date: '2026-12-07', slot: 5 })).status, 201);
  } finally {
    t.clock.now = T0;
  }
});

test('BR-08: hủy chưa cọc miễn phí; đã cọc hủy trước 24h hoàn cọc, sau 24h mất cọc', async () => {
  const token = await t.newCustomer('H');
  const p = await book(token, { court_id: 2, date: '2026-12-03', slot: 1 });
  const cancel = await t.call('POST', `/bookings/${p.data.id}/cancel`, null, token);
  assert.strictEqual(cancel.status, 200);
  assert.strictEqual(cancel.data.status, 'cancelled');
  assert.strictEqual(cancel.data.refund, false);

  // Hai lượt đã cọc: 03/12 09:00 (còn 25h) và 03/12 07:30 (còn 23,5h)
  const early = await book(token, { court_id: 2, date: '2026-12-03', slot: 2 });
  const late = await book(token, { court_id: 2, date: '2026-12-03', slot: 1 });
  t.db.prepare("UPDATE bookings SET status='deposited', deposit_paid=deposit WHERE id IN (?,?)").run(early.data.id, late.data.id);
  const mine = (await t.call('GET', '/bookings/mine', null, token)).data;
  assert.match(mine.find((x) => x.id === early.data.id).cancel_note, /hoàn cọc/);
  assert.match(mine.find((x) => x.id === late.data.id).cancel_note, /mất tiền cọc/);

  const c1 = await t.call('POST', `/bookings/${early.data.id}/cancel`, null, token);
  assert.deepStrictEqual([c1.data.status, c1.data.refund], ['cancelled', true]);
  const c2 = await t.call('POST', `/bookings/${late.data.id}/cancel`, null, token);
  assert.deepStrictEqual([c2.data.status, c2.data.refund], ['cancelled_late', false]);
  assert.strictEqual((await t.call('POST', `/bookings/${late.data.id}/cancel`, null, token)).status, 409);
});

test('không xem hoặc hủy được lượt của người khác; staff không dùng API của khách', async () => {
  const a = await t.newCustomer('I');
  const b = await t.newCustomer('J');
  const r = await book(a, { court_id: 1, date: '2026-12-08', slot: 0 });
  assert.strictEqual((await t.call('POST', `/bookings/${r.data.id}/cancel`, null, b)).status, 404);
  assert.ok(!(await t.call('GET', '/bookings/mine', null, b)).data.some((x) => x.id === r.data.id));
  assert.strictEqual((await t.call('GET', '/bookings/mine', null, await t.staffToken())).status, 403);
});
