const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

// Thiết kế CSDL (ERD):
//   users 1-n bookings n-1 courts n-1 court_types
//   bookings 1-0..1 reviews
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','staff','owner')),
  locked        INTEGER NOT NULL DEFAULT 0,                       -- BR-11
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS court_types (
  code         TEXT PRIMARY KEY CHECK (code IN ('football','badminton','tennis')),
  name         TEXT NOT NULL,
  normal_price INTEGER NOT NULL CHECK (normal_price >= 0),       -- BR-05: giá 1 ca giờ thường
  gold_price   INTEGER NOT NULL CHECK (gold_price >= 0)          -- BR-05: giá 1 ca giờ vàng
);

CREATE TABLE IF NOT EXISTS courts (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  name   TEXT NOT NULL,
  type   TEXT NOT NULL REFERENCES court_types(code),
  active INTEGER NOT NULL DEFAULT 1                               -- 0 = tạm ẩn
);

CREATE TABLE IF NOT EXISTS bookings (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  court_id         INTEGER NOT NULL REFERENCES courts(id),
  date             TEXT NOT NULL,                                 -- 'YYYY-MM-DD'
  slot             INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 10),-- BR-01
  user_id          INTEGER REFERENCES users(id),                  -- NULL khi nhân viên đặt hộ
  customer_name    TEXT NOT NULL,
  customer_phone   TEXT,
  price            INTEGER NOT NULL,                              -- giá chốt lúc đặt
  deposit          INTEGER NOT NULL,                              -- tiền cọc phải đóng (BR-06)
  deposit_paid     INTEGER NOT NULL DEFAULT 0,                    -- tiền cọc đã nhận
  counter_paid     INTEGER NOT NULL DEFAULT 0,                    -- tiền thu tại quầy (BR-09)
  status           TEXT NOT NULL DEFAULT 'pending_deposit' CHECK (status IN
                   ('pending_deposit','deposited','completed','expired','cancelled','cancelled_late','staff_cancelled')),
  deposit_deadline TEXT NOT NULL,
  deposited_at     TEXT,
  completed_at     TEXT,
  cancelled_at     TEXT,
  created_by       INTEGER REFERENCES users(id),
  created_at       TEXT NOT NULL
);

-- BR-02: mỗi (sân, ngày, ca) chỉ có 1 lượt đang giữ sân.
-- Chốt chặn cuối cùng ở tầng DB, kể cả khi 2 người bấm cùng lúc.
CREATE UNIQUE INDEX IF NOT EXISTS ux_holding_slot
  ON bookings(court_id, date, slot) WHERE status IN ('pending_deposit','deposited','completed');
CREATE INDEX IF NOT EXISTS ix_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS ix_bookings_date ON bookings(date);

CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),    -- BR-10: mỗi lượt 1 đánh giá
  user_id    INTEGER NOT NULL REFERENCES users(id),
  court_id   INTEGER NOT NULL REFERENCES courts(id),
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
`;

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

// Dữ liệu tối thiểu để hệ thống chạy được: bảng giá 3 loại sân.
function ensureCourtTypes(db) {
  const add = db.prepare('INSERT OR IGNORE INTO court_types (code,name,normal_price,gold_price) VALUES (?,?,?,?)');
  add.run('football', 'Bóng đá mini', 450000, 600000);
  add.run('badminton', 'Cầu lông', 120000, 160000);
  add.run('tennis', 'Tennis', 250000, 330000);
}

module.exports = { openDb, ensureCourtTypes };
