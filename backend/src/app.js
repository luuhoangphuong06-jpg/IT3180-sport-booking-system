const express = require('express');
const path = require('path');
const { HttpError } = require('./errors');
const makeAuth = require('./middleware/auth');
const R = require('./rules');

// BR-06: lượt chờ cọc quá hạn -> expired, nhả sân. Làm "lười" trước mỗi request, khỏi cần cron.
function expirePending(db, now) {
  db.prepare("UPDATE bookings SET status='expired' WHERE status='pending_deposit' AND deposit_deadline <= ?")
    .run(R.isoVN(now));
}

// Tách createApp khỏi server.js để test dùng được DB trong bộ nhớ và đồng hồ giả.
// options.now: hàm trả về "giờ treo tường VN" dạng ms (mặc định là giờ thật).
function createApp(db, options = {}) {
  const now = options.now || R.nowVN;
  const auth = makeAuth(db);
  const ctx = { db, auth, now };
  const app = express();
  app.use(express.json());

  app.use('/api', (_req, _res, next) => { expirePending(db, now()); next(); });
  app.use('/api/auth', require('./routes/auth')(ctx));
  app.use('/api/me', require('./routes/profile')(ctx));
  app.use('/api', require('./routes/courts')(ctx));
  app.use('/api', require('./routes/reviews')(ctx));
  app.use('/api/bookings', require('./routes/bookings')(ctx));
  app.use('/api/staff', require('./routes/staff')(ctx));
  app.use('/api/admin', require('./routes/adminCourts')(ctx));
  app.use('/api/admin/users', require('./routes/adminUsers')(ctx));
  app.use('/api/admin/reports', require('./routes/reports')(ctx));
  app.use('/api', (_req, _res) => { throw new HttpError(404, 'Không có API này'); });

  // Express phục vụ luôn frontend -> cùng một địa chỉ, không cần cấu hình CORS.
  app.use(express.static(path.join(__dirname, '../../frontend')));

  // Bộ xử lý lỗi chung: mọi lỗi ra cùng định dạng { error: "..." }.
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dữ liệu gửi lên không phải JSON hợp lệ' });
    console.error(err);
    res.status(500).json({ error: 'Lỗi hệ thống, vui lòng thử lại sau' });
  });
  return app;
}

module.exports = { createApp, expirePending };
