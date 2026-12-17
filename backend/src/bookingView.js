// Đọc lượt đặt kèm tên sân và chuyển thành dữ liệu trả cho frontend (dùng chung cho khách và quầy).
const R = require('./rules');

// BR-07: thông tin chuyển khoản MÔ PHỎNG (web thử nghiệm, không có giao dịch thật)
const DEPOSIT_ACCOUNT = {
  bank: process.env.DEMO_BANK_NAME || 'Ngân hàng Mô phỏng',
  account_no: process.env.DEMO_ACCOUNT_NO || '0000 1234 5678',
  account_name: process.env.DEMO_ACCOUNT_NAME || 'CUM SAN THE THAO DEMO',
};

const SELECT_BOOKING = `
  SELECT b.*, c.name AS court_name, c.type AS court_type, rv.rating AS review_rating
  FROM bookings b
  JOIN courts c ON c.id = b.court_id
  LEFT JOIN reviews rv ON rv.booking_id = b.id`;

function findBooking(db, id) {
  return db.prepare(SELECT_BOOKING + ' WHERE b.id=?').get(id);
}

function toView(b, now) {
  const view = {
    id: b.id,
    court_id: b.court_id,
    court_name: b.court_name,
    court_type: b.court_type,
    date: b.date,
    slot: b.slot,
    label: R.slotLabel(b.slot),
    customer_name: b.customer_name,
    customer_phone: b.customer_phone,
    user_id: b.user_id,
    price: b.price,
    deposit: b.deposit,
    deposit_paid: b.deposit_paid,
    counter_paid: b.counter_paid,
    remaining: b.price - b.deposit_paid - b.counter_paid,
    status: b.status,
    status_label: R.STATUS_LABELS[b.status],
    deposit_deadline: b.deposit_deadline,
    created_at: b.created_at,
    review_rating: b.review_rating ?? null,
  };
  if (b.status === 'pending_deposit') {
    view.payment = { ...DEPOSIT_ACCOUNT, amount: b.deposit, content: `DATSAN ${b.id}`, simulated: true };
  }
  return view;
}

// Thêm các cờ dành cho khách: có được hủy / đánh giá không
function toCustomerView(b, now, userId) {
  const view = toView(b, now);
  view.cancel_note = R.cancelNote(b, now);
  view.can_cancel = view.cancel_note !== null;
  view.can_review = R.canReview(b, userId, now, b.review_rating != null);
  return view;
}

module.exports = { DEPOSIT_ACCOUNT, SELECT_BOOKING, findBooking, toView, toCustomerView };
