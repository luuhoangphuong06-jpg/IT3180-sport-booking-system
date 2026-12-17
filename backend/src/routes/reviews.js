const express = require('express');
const { HttpError } = require('../errors');
const R = require('../rules');
const { findBooking } = require('../bookingView');

// Đánh giá sân - BR-10
module.exports = ({ db, auth, now }) => {
  const r = express.Router();

  // GET /api/courts/1/reviews  -> công khai, mới nhất trước
  r.get('/courts/:id/reviews', (req, res) => {
    const rows = db.prepare(`
      SELECT rv.id, rv.rating, rv.comment, rv.created_at, u.name AS user_name
      FROM reviews rv JOIN users u ON u.id = rv.user_id
      WHERE rv.court_id=? ORDER BY rv.id DESC LIMIT 50`).all(Number(req.params.id));
    res.json(rows);
  });

  // POST /api/bookings/5/review  { rating, comment }
  r.post('/bookings/:id/review', auth.role('customer'), (req, res) => {
    const b = findBooking(db, Number(req.params.id));
    if (!b || b.user_id !== req.user.id) throw new HttpError(404, 'Không tìm thấy lượt đặt');
    if (b.review_rating != null) throw new HttpError(409, 'Bạn đã đánh giá lượt này rồi');
    if (!R.canReview(b, req.user.id, now(), false))
      throw new HttpError(400, 'Chỉ đánh giá được lượt đã thanh toán và đã chơi xong');

    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Số sao phải từ 1 đến 5');
    const comment = String(req.body.comment ?? '').trim();
    if (comment.length > R.MAX_COMMENT_LENGTH)
      throw new HttpError(400, `Nhận xét tối đa ${R.MAX_COMMENT_LENGTH} ký tự`);

    const info = db.prepare(
      'INSERT INTO reviews (booking_id,user_id,court_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)'
    ).run(b.id, req.user.id, b.court_id, rating, comment, R.isoVN(now()));
    res.status(201).json({ id: Number(info.lastInsertRowid), booking_id: b.id, rating, comment });
  });

  return r;
};
