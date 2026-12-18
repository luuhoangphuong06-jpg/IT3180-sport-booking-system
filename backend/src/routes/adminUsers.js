const express = require('express');
const bcrypt = require('bcryptjs');
const { HttpError } = require('../errors');
const R = require('../rules');
const V = require('../validate');

// Chủ sân: quản lý tài khoản (tạo nhân viên, khóa / mở khóa) - BR-11
module.exports = ({ db, auth, now }) => {
  const r = express.Router();
  r.use(auth.role('owner'));

  const USER_SQL = `
    SELECT u.id, u.name, u.email, u.phone, u.role, u.locked, u.created_at,
           (SELECT COUNT(*) FROM bookings b WHERE b.user_id=u.id) AS booking_count,
           (SELECT COUNT(*) FROM bookings b WHERE b.user_id=u.id AND b.status='cancelled_late') AS late_cancel_count
    FROM users u`;

  // GET /api/admin/users?q=nam&role=customer
  r.get('/', (req, res) => {
    const where = [];
    const params = [];
    if (req.query.q) {
      where.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
      const q = `%${String(req.query.q).trim()}%`;
      params.push(q, q, q);
    }
    if (req.query.role) { where.push('u.role=?'); params.push(String(req.query.role)); }
    const sql = USER_SQL + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY u.role DESC, u.id DESC LIMIT 200';
    res.json(db.prepare(sql).all(...params));
  });

  // POST /api/admin/users  { name, email, phone, password }  -> tạo tài khoản nhân viên
  r.post('/', (req, res) => {
    const name = V.readName(req.body.name);
    const email = V.readEmail(req.body.email);
    const phone = V.readPhone(req.body.phone);
    const password = V.readPassword(req.body.password);
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new HttpError(409, 'Email này đã được dùng');
    const info = db.prepare(
      "INSERT INTO users (name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,'staff',?)"
    ).run(name, email, phone, bcrypt.hashSync(password, 10), R.isoVN(now()));
    res.status(201).json(db.prepare(USER_SQL + ' WHERE u.id=?').get(info.lastInsertRowid));
  });

  // PUT /api/admin/users/7/lock  { locked: true|false }
  r.put('/:id/lock', (req, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT id, role FROM users WHERE id=?').get(id);
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản');
    if (user.role === 'owner' || id === req.user.id) throw new HttpError(400, 'Không thể khóa tài khoản chủ sân');
    db.prepare('UPDATE users SET locked=? WHERE id=?').run(req.body.locked ? 1 : 0, id);
    res.json(db.prepare(USER_SQL + ' WHERE u.id=?').get(id));
  });

  return r;
};
