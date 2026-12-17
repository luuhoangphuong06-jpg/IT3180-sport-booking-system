const { dayOfWeek } = require('./time');

// BR-05: giờ vàng = các ca bắt đầu từ 16:30 (slot >= 7) + cả ngày thứ 7, chủ nhật.
const GOLD_FROM_SLOT = 7;
// BR-06: cọc 30% giá ca, làm tròn đến 1.000đ.
const DEPOSIT_RATE = 0.3;

function isWeekend(date) {
  const d = dayOfWeek(date);
  return d === 0 || d === 6;
}

const isGold = (date, slot) => slot >= GOLD_FROM_SLOT || isWeekend(date);

// courtType: { normal_price, gold_price }
const priceFor = (courtType, date, slot) => (isGold(date, slot) ? courtType.gold_price : courtType.normal_price);

const depositFor = (price) => Math.round((price * DEPOSIT_RATE) / 1000) * 1000;

module.exports = { GOLD_FROM_SLOT, DEPOSIT_RATE, isWeekend, isGold, priceFor, depositFor };
