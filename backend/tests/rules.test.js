const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/rules');

// Mốc chuẩn: Thứ 4, 02/12/2026, 08:00 giờ VN
const NOW = Date.parse('2026-12-02T08:00:00Z');

test('BR-01: 11 ca, nhãn và giờ bắt đầu đúng', () => {
  assert.strictEqual(R.SLOT_COUNT, 11);
  assert.strictEqual(R.slotLabel(0), '06:00 - 07:30');
  assert.strictEqual(R.slotLabel(7), '16:30 - 18:00');
  assert.strictEqual(R.slotLabel(10), '21:00 - 22:30');
  assert.ok(R.isValidSlot(0) && R.isValidSlot(10));
  assert.ok(!R.isValidSlot(11) && !R.isValidSlot(-1) && !R.isValidSlot(1.5));
});

test('ngày hợp lệ và cộng ngày qua tháng/năm', () => {
  assert.ok(R.isValidDate('2026-02-28'));
  assert.ok(!R.isValidDate('2026-02-30'));
  assert.ok(!R.isValidDate('02/12/2026'));
  assert.strictEqual(R.addDays('2026-12-30', 3), '2027-01-02');
  assert.strictEqual(R.dateOf(NOW), '2026-12-02');
});

test('BR-05: giờ vàng từ 16:30 và cả ngày cuối tuần', () => {
  const type = { normal_price: 450000, gold_price: 600000 };
  assert.strictEqual(R.priceFor(type, '2026-12-02', 6), 450000); // Thứ 4, 15:00
  assert.strictEqual(R.priceFor(type, '2026-12-02', 7), 600000); // Thứ 4, 16:30
  assert.strictEqual(R.priceFor(type, '2026-12-05', 0), 600000); // Thứ 7, 06:00
  assert.strictEqual(R.priceFor(type, '2026-12-06', 0), 600000); // Chủ nhật
});

test('BR-06: cọc 30% làm tròn 1.000đ, hạn cọc 30 phút nhưng không quá giờ chơi', () => {
  assert.strictEqual(R.depositFor(450000), 135000);
  assert.strictEqual(R.depositFor(125000), 38000); // 37.500 -> 38.000
  assert.strictEqual(R.depositDeadline('2026-12-03', 0, NOW), '2026-12-02T08:30:00');
  // Ca 09:00 hôm nay, đặt lúc 08:50 -> hạn là 09:00
  assert.strictEqual(R.depositDeadline('2026-12-02', 2, NOW + 50 * 60000), '2026-12-02T09:00:00');
});

test('BR-03: chỉ đặt ca chưa bắt đầu và trong 7 ngày', () => {
  assert.throws(() => R.assertBookable('2026-12-02', 1, NOW), /đã bắt đầu/); // 07:30 đã qua
  assert.doesNotThrow(() => R.assertBookable('2026-12-02', 2, NOW));
  assert.doesNotThrow(() => R.assertBookable('2026-12-09', 10, NOW));
  assert.throws(() => R.assertBookable('2026-12-10', 0, NOW), /7 ngày/);
});

test('BR-08: hủy trước 24h hoàn cọc, muộn hơn mất cọc', () => {
  const b = (status, date, slot) => ({ status, date, slot });
  // Ca 09:00 ngày 03/12 (slot 2): còn 25 giờ
  assert.deepStrictEqual(R.customerCancelOutcome(b('deposited', '2026-12-03', 2), NOW), { status: 'cancelled', refund: true });
  // Ngày 03/12 07:30 còn 23,5 giờ
  assert.deepStrictEqual(R.customerCancelOutcome(b('deposited', '2026-12-03', 1), NOW), { status: 'cancelled_late', refund: false });
  // Đúng 24 giờ vẫn được hoàn
  assert.strictEqual(R.customerCancelOutcome(b('deposited', '2026-12-03', 1), NOW - 30 * 60000).refund, true);
  // Chưa cọc thì hủy tự do
  assert.strictEqual(R.customerCancelOutcome(b('pending_deposit', '2026-12-02', 2), NOW).status, 'cancelled');
  assert.throws(() => R.customerCancelOutcome(b('completed', '2026-12-03', 2), NOW), /không còn hủy/);
  assert.throws(() => R.customerCancelOutcome(b('deposited', '2026-12-02', 0), NOW), /đã bắt đầu/);
});

test('BR-10: chỉ đánh giá lượt đã thanh toán, của mình, sau khi ca kết thúc', () => {
  const b = { user_id: 5, status: 'completed', date: '2026-12-02', slot: 0 }; // kết thúc 07:30
  assert.ok(R.canReview(b, 5, NOW, false));
  assert.ok(!R.canReview(b, 6, NOW, false));
  assert.ok(!R.canReview(b, 5, NOW, true));
  assert.ok(!R.canReview({ ...b, status: 'deposited' }, 5, NOW, false));
  assert.ok(!R.canReview({ ...b, slot: 1 }, 5, NOW, false)); // 07:30-09:00 chưa xong
});
