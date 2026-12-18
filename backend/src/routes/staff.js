const express = require('express');
const { HttpError } = require('../errors');
const R = require('../rules');
const V = require('../validate');
const { SELECT_BOOKING, findBooking, toView } = require('../bookingView');
const { createBooking } = require('./bookings');

// Quầy nhân viên: staff và owner dùng chung
module.exports = ({ db, auth, now }) => {
  const r = express.Router();
  r.use(auth.role('staff', 'owner'));

  function load(id, allowed, message) {
    const b = findBooking(db, Number(id));
    if (!b) throw new HttpError(404, 'Không tìm thấy lượt đặt');
    if (!allowed.includes(b.status)) throw new HttpError(409, message || `Lượt đặt đang ở trạng thái "${R.STATUS_LABELS[b.status]}"`);
    return b;
  }
  const reply = (res, id) => res.json(toView(findBooking(db, id), now()));

  // GET /api/staff/schedule?date=2026-12-02  -> lưới sân × ca
  r.get('/schedule', (req, res) => {
    const date = req.query.date;
    if (!R.isValidDate(date)) throw new HttpError(400, 'Ngày không hợp lệ (dạng YYYY-MM-DD)');
    const t = now();
    const holding = R.HOLDING_STATUSES.map(() => '?').join(',');
    // Sân đang ẩn vẫn hiện nếu ngày đó còn lượt đặt, để nhân viên xử lý nốt
    const courts = db.prepare(`
      SELECT c.id, c.name, c.type, c.active, t.normal_price, t.gold_price
      FROM courts c JOIN court_types t ON t.code=c.type
      WHERE c.active=1 OR EXISTS (SELECT 1 FROM bookings b WHERE b.court_id=c.id AND b.date=? AND b.status IN (${holding}))
      ORDER BY t.normal_price DESC, c.name`).all(date, ...R.HOLDING_STATUSES);
    const bookings = db.prepare(SELECT_BOOKING + ` WHERE b.date=? AND b.status IN (${holding})`).all(date, ...R.HOLDING_STATUSES);
    const byCell = new Map(bookings.map((b) => [`${b.court_id}:${b.slot}`, toView(b, t)]));

    res.json({
      date,
      slots: R.allSlots(),
      courts: courts.map((c) => ({
        id: c.id, name: c.name, type: c.type, active: !!c.active,
        cells: R.allSlots().map(({ slot }) => ({
          slot,
          price: R.priceFor(c, date, slot),
          gold: R.isGold(date, slot),
          past: R.slotStartMs(date, slot) <= t,
          booking: byCell.get(`${c.id}:${slot}`) || null,
        })),
      })),
    });
  });

  // POST /api/staff/bookings  { court_id, date, slot, customer_name, customer_phone }  -> đặt hộ khách gọi điện
  r.post('/bookings', (req, res) => {
    const t = now();
    const id = createBooking(db, {
      courtId: V.readInt(req.body.court_id, 'Sân không hợp lệ', { min: 1 }),
      date: req.body.date,
      slot: V.readSlot(req.body.slot),
      userId: null, // BR-04 không áp dụng khi nhân viên đặt hộ
      customerName: V.readName(req.body.customer_name),
      customerPhone: V.readPhone(req.body.customer_phone),
      createdBy: req.user.id,
      now: t,
    });
    res.status(201);
    reply(res, id);
  });

  // POST /api/staff/bookings/5/deposit  -> BR-07: xác nhận đã nhận cọc
  r.post('/bookings/:id/deposit', (req, res) => {
    const b = load(req.params.id, ['pending_deposit'], 'Chỉ xác nhận cọc cho lượt đang chờ cọc');
    db.prepare("UPDATE bookings SET status='deposited', deposit_paid=deposit, deposited_at=? WHERE id=?")
      .run(R.isoVN(now()), b.id);
    reply(res, b.id);
  });

  // POST /api/staff/bookings/5/complete  -> BR-09: thu nốt tiền mặt tại quầy
  r.post('/bookings/:id/complete', (req, res) => {
    const b = load(req.params.id, ['pending_deposit', 'deposited'], 'Lượt đặt này không thể thu tiền');
    db.prepare("UPDATE bookings SET status='completed', counter_paid=?, completed_at=? WHERE id=?")
      .run(b.price - b.deposit_paid, R.isoVN(now()), b.id);
    reply(res, b.id);
  });

  // POST /api/staff/bookings/5/cancel  -> sân chủ động hủy, hoàn cọc nếu có
  r.post('/bookings/:id/cancel', (req, res) => {
    const b = load(req.params.id, R.UPCOMING_STATUSES, 'Lượt đặt này không còn hủy được');
    db.prepare("UPDATE bookings SET status='staff_cancelled', cancelled_at=? WHERE id=?").run(R.isoVN(now()), b.id);
    reply(res, b.id);
  });

  // POST /api/staff/bookings/5/move  { court_id, date, slot }  -> đổi sân/ca, tính lại giá
  // Trả thêm refund_due: tiền cọc thừa phải hoàn cho khách khi ca mới rẻ hơn số đã cọc
  r.post('/bookings/:id/move', (req, res) => {
    const t = now();
    const b = load(req.params.id, R.UPCOMING_STATUSES, 'Chỉ đổi được lượt đang chờ cọc hoặc đã cọc');
    const courtId = V.readInt(req.body.court_id, 'Sân không hợp lệ', { min: 1 });
    const slot = V.readSlot(req.body.slot);
    const date = req.body.date;
    if (courtId === b.court_id && date === b.date && slot === b.slot) throw new HttpError(400, 'Sân và ca mới trùng với hiện tại');

    const court = db.prepare(
      'SELECT c.*, t.normal_price, t.gold_price FROM courts c JOIN court_types t ON t.code=c.type WHERE c.id=?'
    ).get(courtId);
    if (!court) throw new HttpError(404, 'Không tìm thấy sân');
    if (!court.active) throw new HttpError(409, 'Sân đang tạm ngưng nhận đặt');
    R.assertBookable(date, slot, t);
    const price = R.priceFor(court, date, slot);
    const { deposit, depositPaid, refundDue } = R.depositAfterMove(b, price);
    try {
      db.prepare('UPDATE bookings SET court_id=?, date=?, slot=?, price=?, deposit=?, deposit_paid=?, deposit_deadline=? WHERE id=?')
        .run(courtId, date, slot, price, deposit, depositPaid, R.deadlineAfterMove(b, date, slot), b.id);
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new HttpError(409, 'Ca mới đã có người đặt');
      throw e;
    }
    res.json({ ...toView(findBooking(db, b.id), t), refund_due: refundDue });
  });

  return r;
};
