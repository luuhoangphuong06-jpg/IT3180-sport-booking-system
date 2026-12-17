const express = require('express');
const { HttpError } = require('../errors');
const R = require('../rules');
const V = require('../validate');
const { SELECT_BOOKING, findBooking, toCustomerView } = require('../bookingView');

// Tạo lượt đặt (dùng chung cho khách tự đặt và nhân viên đặt hộ).
// Trả về id lượt mới. Ném HttpError nếu vi phạm luật.
function createBooking(db, { courtId, date, slot, userId, customerName, customerPhone, createdBy, now }) {
  const court = db.prepare(
    'SELECT c.*, t.normal_price, t.gold_price FROM courts c JOIN court_types t ON t.code=c.type WHERE c.id=?'
  ).get(courtId);
  if (!court) throw new HttpError(404, 'Không tìm thấy sân');
  if (!court.active) throw new HttpError(409, 'Sân đang tạm ngưng nhận đặt');
  R.assertBookable(date, slot, now); // BR-01, BR-03

  const price = R.priceFor(court, date, slot); // BR-05: chốt giá lúc đặt
  try {
    const info = db.prepare(`
      INSERT INTO bookings (court_id,date,slot,user_id,customer_name,customer_phone,price,deposit,
                            deposit_deadline,created_by,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
      courtId, date, slot, userId, customerName, customerPhone, price, R.depositFor(price), // BR-06
      R.depositDeadline(date, slot, now), createdBy, R.isoVN(now));
    return Number(info.lastInsertRowid);
  } catch (e) {
    // BR-02: unique index chặn trùng ca -> báo lỗi thân thiện thay vì lỗi 500
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new HttpError(409, 'Ca này vừa có người đặt, vui lòng chọn ca khác');
    throw e;
  }
}

function bookingRoutes({ db, auth, now }) {
  const r = express.Router();
  r.use(auth.role('customer'));

  // POST /api/bookings  { court_id, date, slot }
  r.post('/', (req, res) => {
    const t = now();
    const courtId = V.readInt(req.body.court_id, 'Sân không hợp lệ', { min: 1 });
    const slot = V.readSlot(req.body.slot);

    // BR-04: tối đa 3 lượt chưa chơi
    const upcoming = db.prepare(
      "SELECT date, slot FROM bookings WHERE user_id=? AND status IN ('pending_deposit','deposited')"
    ).all(req.user.id).filter((b) => R.slotStartMs(b.date, b.slot) > t).length;
    if (upcoming >= R.MAX_ACTIVE_BOOKINGS)
      throw new HttpError(409, `Bạn đang giữ ${upcoming} lượt chưa chơi (tối đa ${R.MAX_ACTIVE_BOOKINGS}). Hãy hủy bớt hoặc chờ đến giờ chơi`);

    const id = createBooking(db, {
      courtId, date: req.body.date, slot, userId: req.user.id,
      customerName: req.user.name, customerPhone: req.user.phone, createdBy: req.user.id, now: t,
    });
    res.status(201).json(toCustomerView(findBooking(db, id), t, req.user.id));
  });

  // GET /api/bookings/mine  -> mới nhất trước
  r.get('/mine', (req, res) => {
    const t = now();
    const rows = db.prepare(SELECT_BOOKING + ' WHERE b.user_id=? ORDER BY b.date DESC, b.slot DESC, b.id DESC LIMIT 100')
      .all(req.user.id);
    res.json(rows.map((b) => toCustomerView(b, t, req.user.id)));
  });

  // POST /api/bookings/5/cancel
  r.post('/:id/cancel', (req, res) => {
    const t = now();
    const b = findBooking(db, Number(req.params.id));
    if (!b || b.user_id !== req.user.id) throw new HttpError(404, 'Không tìm thấy lượt đặt'); // của người khác cũng báo 404
    const outcome = R.customerCancelOutcome(b, t); // BR-08
    db.prepare('UPDATE bookings SET status=?, cancelled_at=? WHERE id=?').run(outcome.status, R.isoVN(t), b.id);
    const view = toCustomerView(findBooking(db, b.id), t, req.user.id);
    res.json({ ...view, refund: outcome.refund });
  });

  return r;
}

module.exports = bookingRoutes;
module.exports.createBooking = createBooking;
