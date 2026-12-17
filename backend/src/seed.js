// Dữ liệu mẫu. Server tự gọi seedIfEmpty() khi DB còn trống; chạy tay: npm run seed
// Khi deploy hãy đặt OWNER_EMAIL / OWNER_PASSWORD để không dùng mật khẩu mặc định.
const path = require('path');
const bcrypt = require('bcryptjs');
const { openDb, ensureCourtTypes } = require('./db');
const R = require('./rules');

function seedIfEmpty(db, now = R.nowVN()) {
  ensureCourtTypes(db);
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) return false;

  const createdAt = R.isoVN(now);
  const hash = (p) => bcrypt.hashSync(p, 10);
  const addUser = db.prepare(
    'INSERT INTO users (name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,?,?)');
  addUser.run('Anh Tuấn (chủ sân)', process.env.OWNER_EMAIL || 'owner@example.com', '0901000001',
    hash(process.env.OWNER_PASSWORD || 'owner12345'), 'owner', createdAt);
  addUser.run('Chị Hoa (lễ tân)', 'staff@example.com', '0901000002', hash('staff12345'), 'staff', createdAt);
  addUser.run('Nguyễn Văn Nam', 'nam@example.com', '0912345678', hash('khach12345'), 'customer', createdAt);
  addUser.run('Trần Thị Mai', 'mai@example.com', '0987654321', hash('khach12345'), 'customer', createdAt);

  const addCourt = db.prepare('INSERT INTO courts (name,type) VALUES (?,?)');
  [['Sân bóng số 1', 'football'], ['Sân bóng số 2', 'football'],
    ['Sân cầu lông A', 'badminton'], ['Sân cầu lông B', 'badminton'],
    ['Sân tennis', 'tennis']].forEach((c) => addCourt.run(...c));

  if (process.env.SEED_DEMO !== '0') seedDemoBookings(db, now);
  return true;
}

// Lượt đặt minh họa: 21 ngày đã qua (có doanh thu, đánh giá, hủy muộn) + vài lượt sắp tới.
// Tắt bằng SEED_DEMO=0 khi deploy thật.
function seedDemoBookings(db, now) {
  const users = db.prepare("SELECT id, name, phone FROM users WHERE role='customer' ORDER BY id").all();
  const courts = db.prepare('SELECT c.id, t.normal_price, t.gold_price FROM courts c JOIN court_types t ON t.code=c.type ORDER BY c.id').all();
  const walkIns = [['Anh Bình', '0933111222'], ['Chị Lan', '0944333444'], ['Đội FC Bách Khoa', '0966555666']];
  const insert = db.prepare(`
    INSERT INTO bookings (court_id,date,slot,user_id,customer_name,customer_phone,price,deposit,deposit_paid,counter_paid,
                          status,deposit_deadline,deposited_at,completed_at,cancelled_at,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const addReview = db.prepare('INSERT INTO reviews (booking_id,user_id,court_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)');
  const comments = ['Sân đẹp, đèn sáng, sẽ quay lại!', 'Nhân viên nhiệt tình', 'Mặt sân hơi trơn khi trời mưa', 'Giá hợp lý', ''];
  const today = R.dateOf(now);
  let n = 0;

  const add = (court, date, slot, status, customerIdx) => {
    n += 1;
    const price = R.priceFor(court, date, slot);
    const deposit = R.depositFor(price);
    const user = customerIdx < users.length ? users[customerIdx] : null;
    const [name, phone] = user ? [user.name, user.phone] : walkIns[customerIdx % walkIns.length];
    const at = R.isoVN(R.slotStartMs(date, slot) - 2 * 86400000);
    const depositPaid = ['deposited', 'completed', 'cancelled_late'].includes(status) && n % 4 !== 0 ? deposit : 0;
    const counterPaid = status === 'completed' ? price - depositPaid : 0;
    const info = insert.run(court.id, date, slot, user ? user.id : null, name, phone, price, deposit, depositPaid, counterPaid,
      status, R.isoVN(R.slotStartMs(date, slot) - 2 * 86400000 + 1800000), depositPaid ? at : null,
      status === 'completed' ? R.isoVN(R.slotStartMs(date, slot)) : null,
      status.startsWith('cancelled') ? R.isoVN(R.slotStartMs(date, slot) - 3600000) : null, at);
    if (status === 'completed' && user && n % 3 === 0) {
      addReview.run(info.lastInsertRowid, user.id, court.id, [5, 4, 5, 3, 4, 5, 2][Math.floor(n / 3) % 7], comments[Math.floor(n / 3) % comments.length], R.isoVN(R.slotEndMs(date, slot)));
    }
  };

  // Quá khứ: mỗi ngày mỗi sân vài ca, đông hơn vào giờ vàng và cuối tuần
  for (let d = 21; d >= 1; d--) {
    const date = R.addDays(today, -d);
    courts.forEach((court, ci) => {
      for (let slot = 0; slot < R.SLOT_COUNT; slot++) {
        const k = (d * 7 + ci * 3 + slot * 5) % 11;
        const busy = R.isGold(date, slot) ? k < 6 : k < 3;
        if (!busy) continue;
        const status = k === 0 && slot % 2 ? 'cancelled_late' : k === 1 && slot % 3 === 0 ? 'expired' : 'completed';
        add(court, date, slot, status, (d * 3 + ci + slot) % 14); // phần lớn là khách đặt hộ qua điện thoại
      }
    });
  }
  // Sắp tới: vài lượt chờ cọc / đã cọc để lịch sân có dữ liệu
  const upcoming = [[0, 9, 'deposited', 0], [1, 8, 'pending_deposit', 3], [2, 10, 'deposited', 4], [4, 9, 'deposited', 1]];
  for (const day of [1, 2]) {
    const date = R.addDays(today, day);
    for (const [ci, slot, status, who] of upcoming) {
      if (day === 2 && who === 0) continue;
      add(courts[ci], date, slot, status, who);
    }
  }
  // Lượt chờ cọc minh họa: nới hạn cọc (tối đa đến giờ chơi) để không bị tự hủy ngay khi mở trang demo
  const setDeadline = db.prepare('UPDATE bookings SET deposit_deadline=? WHERE id=?');
  for (const b of db.prepare("SELECT id, date, slot FROM bookings WHERE status='pending_deposit'").all()) {
    setDeadline.run(R.isoVN(Math.min(now + 12 * 3600000, R.slotStartMs(b.date, b.slot))), b.id);
  }
}

module.exports = { seedIfEmpty };

if (require.main === module) {
  const db = openDb(process.env.DB_FILE || path.join(__dirname, '../data/app.db'));
  console.log(seedIfEmpty(db) ? 'Đã tạo dữ liệu mẫu.' : 'DB đã có dữ liệu, bỏ qua.');
}
