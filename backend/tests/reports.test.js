const test = require('node:test');
const assert = require('node:assert');
const { setup } = require('./helpers');

const t = setup();

// Ghi thẳng dữ liệu lượt đặt vào DB để kiểm tra phép cộng của báo cáo
function seed(court, date, slot, status, price, depositPaid, counterPaid) {
  t.db.prepare(`INSERT INTO bookings (court_id,date,slot,customer_name,price,deposit,deposit_paid,counter_paid,status,deposit_deadline,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,'2026-11-01T00:00:00','2026-11-01T00:00:00')`)
    .run(court, date, slot, 'Khách', price, Math.round(price * 0.3 / 1000) * 1000, depositPaid, counterPaid, status);
}

test.before(() => {
  seed(1, '2026-11-02', 0, 'completed', 450000, 135000, 315000);  // Thứ 2
  seed(1, '2026-11-02', 1, 'completed', 450000, 0, 450000);       // trả đủ tại quầy
  seed(2, '2026-11-03', 0, 'deposited', 120000, 36000, 0);
  seed(2, '2026-11-04', 0, 'cancelled_late', 120000, 36000, 0);   // mất cọc
  seed(2, '2026-11-05', 0, 'cancelled', 120000, 36000, 0);        // đã hoàn cọc -> không tính
  seed(3, '2026-11-05', 1, 'expired', 250000, 0, 0);              // không tính
  seed(3, '2026-11-10', 0, 'completed', 250000, 75000, 175000);   // tuần sau
  seed(3, '2026-12-01', 0, 'completed', 250000, 75000, 175000);   // tháng sau
});

test('chỉ owner xem báo cáo', async () => {
  const q = '/admin/reports/revenue?from=2026-11-01&to=2026-11-30';
  assert.strictEqual((await t.call('GET', q, null, await t.staffToken())).status, 403);
  assert.strictEqual((await t.call('GET', q, null, await t.ownerToken())).status, 200);
});

test('doanh thu theo ngày: tách cọc, thu tại quầy, cọc bị mất', async () => {
  const r = await t.call('GET', '/admin/reports/revenue?from=2026-11-01&to=2026-11-30&group=day', null, await t.ownerToken());
  const byDay = Object.fromEntries(r.data.periods.map((p) => [p.period, p]));
  assert.deepStrictEqual(byDay['2026-11-02'], { period: '2026-11-02', deposits: 135000, counter: 765000, forfeited: 0, total: 900000, bookings: 2 });
  assert.strictEqual(byDay['2026-11-03'].deposits, 36000);
  assert.strictEqual(byDay['2026-11-04'].forfeited, 36000);
  assert.strictEqual(byDay['2026-11-04'].bookings, 0);
  assert.strictEqual(byDay['2026-11-05'], undefined);
  assert.deepStrictEqual(r.data.totals, { deposits: 246000, counter: 940000, forfeited: 36000, total: 1222000, bookings: 4 });
  assert.strictEqual(r.data.by_court[0].court_name, 'Sân bóng 1');
  assert.strictEqual(r.data.by_court[0].total, 900000);
});

test('nhóm theo tuần (thứ 2 đầu tuần) và theo tháng', async () => {
  const owner = await t.ownerToken();
  const w = await t.call('GET', '/admin/reports/revenue?from=2026-11-01&to=2026-12-31&group=week', null, owner);
  assert.deepStrictEqual(w.data.periods.map((p) => p.period), ['2026-11-02', '2026-11-09', '2026-11-30']);
  const m = await t.call('GET', '/admin/reports/revenue?from=2026-11-01&to=2026-12-31&group=month', null, owner);
  assert.deepStrictEqual(m.data.periods.map((p) => [p.period, p.total]), [['2026-11', 1222000], ['2026-12', 250000]]);
});

test('tham số sai bị từ chối', async () => {
  const owner = await t.ownerToken();
  assert.strictEqual((await t.call('GET', '/admin/reports/revenue?from=2026-11-30&to=2026-11-01', null, owner)).status, 400);
  assert.strictEqual((await t.call('GET', '/admin/reports/revenue?from=abc&to=2026-11-01', null, owner)).status, 400);
  assert.strictEqual((await t.call('GET', '/admin/reports/revenue?from=2026-11-01&to=2026-11-02&group=year', null, owner)).status, 400);
  assert.strictEqual((await t.call('GET', '/admin/reports/revenue?from=2024-01-01&to=2026-11-02', null, owner)).status, 400);
});
