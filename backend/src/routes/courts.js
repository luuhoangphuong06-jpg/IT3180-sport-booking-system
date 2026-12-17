const express = require('express');
const { HttpError } = require('../errors');
const R = require('../rules');

// Thông tin công khai: ai cũng xem được (không cần đăng nhập)
module.exports = ({ db, auth, now }) => {
  const r = express.Router();

  const COURT_SQL = `
    SELECT c.id, c.name, c.type, t.name AS type_name, t.normal_price, t.gold_price,
           ROUND(AVG(rv.rating), 1) AS avg_rating, COUNT(rv.id) AS review_count
    FROM courts c
    JOIN court_types t ON t.code = c.type
    LEFT JOIN reviews rv ON rv.court_id = c.id
    WHERE c.active = 1`;

  // GET /api/court-types  -> bảng giá (BR-05)
  r.get('/court-types', (_req, res) => {
    res.json(db.prepare('SELECT code,name,normal_price,gold_price FROM court_types ORDER BY normal_price DESC').all());
  });

  // GET /api/courts?type=football
  r.get('/courts', (req, res) => {
    const params = [];
    let sql = COURT_SQL;
    if (req.query.type) { sql += ' AND c.type=?'; params.push(String(req.query.type)); }
    res.json(db.prepare(sql + ' GROUP BY c.id ORDER BY t.normal_price DESC, c.name').all(...params));
  });

  function activeCourt(id) {
    const court = db.prepare(COURT_SQL + ' AND c.id=? GROUP BY c.id').get(Number(id));
    if (!court) throw new HttpError(404, 'Không tìm thấy sân');
    return court;
  }

  // GET /api/courts/1
  r.get('/courts/:id', (req, res) => res.json(activeCourt(req.params.id)));

  // GET /api/courts/1/slots?date=2026-12-02  -> 11 ca kèm giá và trạng thái
  r.get('/courts/:id/slots', auth.optional, (req, res) => {
    const court = activeCourt(req.params.id);
    const date = req.query.date;
    const t = now();
    R.assertViewableDate(date, t); // BR-03

    const holders = new Map(db.prepare(
      `SELECT slot, user_id FROM bookings WHERE court_id=? AND date=? AND status IN (${R.HOLDING_STATUSES.map(() => '?').join(',')})`
    ).all(court.id, date, ...R.HOLDING_STATUSES).map((b) => [b.slot, b.user_id]));

    const slots = R.allSlots().map(({ slot, label }) => {
      let status = 'free';
      if (R.slotStartMs(date, slot) <= t) status = 'past';
      else if (holders.has(slot)) status = 'booked';
      return {
        slot, label, status,
        price: R.priceFor(court, date, slot),
        gold: R.isGold(date, slot),
        mine: !!req.user && holders.get(slot) === req.user.id,
      };
    });
    res.json({ court, date, slots });
  });

  return r;
};
