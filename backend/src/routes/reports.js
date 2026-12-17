const express = require('express');
const { HttpError } = require('../errors');
const R = require('../rules');

const MAX_RANGE_DAYS = 366;

// Khóa nhóm theo ngày / tuần (bắt đầu thứ 2) / tháng
function periodKey(date, group) {
  if (group === 'month') return date.slice(0, 7);
  if (group === 'week') {
    const dow = R.dayOfWeek(date); // 0 = CN
    return R.addDays(date, dow === 0 ? -6 : 1 - dow);
  }
  return date;
}

// Chủ sân: báo cáo doanh thu, tính theo NGÀY CHƠI
module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.role('owner'));

  // GET /api/admin/reports/revenue?from=2026-11-01&to=2026-11-30&group=day|week|month
  r.get('/revenue', (req, res) => {
    const { from, to } = req.query;
    const group = req.query.group || 'day';
    if (!R.isValidDate(from) || !R.isValidDate(to)) throw new HttpError(400, 'Khoảng ngày không hợp lệ');
    if (from > to) throw new HttpError(400, 'Ngày bắt đầu phải trước ngày kết thúc');
    if (to > R.addDays(from, MAX_RANGE_DAYS)) throw new HttpError(400, `Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày`);
    if (!['day', 'week', 'month'].includes(group)) throw new HttpError(400, 'Kiểu nhóm không hợp lệ');

    // Tiền cọc: lượt đã cọc/đã thanh toán; Thu tại quầy: lượt đã thanh toán; Cọc bị mất: hủy muộn
    const rows = db.prepare(`
      SELECT date, status, deposit_paid, counter_paid FROM bookings
      WHERE date BETWEEN ? AND ? AND status IN ('deposited','completed','cancelled_late')`).all(from, to);

    const empty = () => ({ deposits: 0, counter: 0, forfeited: 0, total: 0, bookings: 0 });
    const periods = new Map();
    const totals = empty();
    for (const b of rows) {
      const key = periodKey(b.date, group);
      if (!periods.has(key)) periods.set(key, empty());
      for (const p of [periods.get(key), totals]) {
        if (b.status === 'cancelled_late') {
          p.forfeited += b.deposit_paid;
        } else {
          p.deposits += b.deposit_paid;
          p.counter += b.counter_paid;
          p.bookings += 1;
        }
        p.total = p.deposits + p.counter + p.forfeited;
      }
    }
    const result = [...periods.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, v]) => ({ period, ...v }));

    const byCourt = db.prepare(`
      SELECT c.name AS court_name, SUM(CASE WHEN b.status<>'cancelled_late' THEN 1 ELSE 0 END) AS bookings,
             SUM(CASE WHEN b.status='cancelled_late' THEN b.deposit_paid ELSE b.deposit_paid + b.counter_paid END) AS total
      FROM bookings b JOIN courts c ON c.id=b.court_id
      WHERE b.date BETWEEN ? AND ? AND b.status IN ('deposited','completed','cancelled_late')
      GROUP BY c.id ORDER BY total DESC`).all(from, to);

    res.json({ from, to, group, periods: result, totals, by_court: byCourt });
  });

  return r;
};
