const express = require('express');
const bcrypt = require('bcryptjs');
const { HttpError } = require('../errors');
const R = require('../rules');
const V = require('../validate');

module.exports = ({ db, auth, now }) => {
  const r = express.Router();

  // POST /api/auth/register  { name, email, phone, password }  -> luôn tạo tài khoản customer
  r.post('/register', (req, res) => {
    const name = V.readName(req.body.name);
    const email = V.readEmail(req.body.email);
    const phone = V.readPhone(req.body.phone);
    const password = V.readPassword(req.body.password);
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email))
      throw new HttpError(409, 'Email này đã được đăng ký');

    const info = db.prepare(
      "INSERT INTO users (name,email,phone,password_hash,role,created_at) VALUES (?,?,?,?,'customer',?)"
    ).run(name, email, phone, bcrypt.hashSync(password, 10), R.isoVN(now())); // BR-12: chỉ lưu bản băm
    const user = { id: Number(info.lastInsertRowid), name, email, phone, role: 'customer' };
    res.status(201).json({ token: auth.signToken(user), user });
  });

  // POST /api/auth/login  { email, password }
  r.post('/login', (req, res) => {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const row = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    // Không tiết lộ là sai email hay sai mật khẩu
    if (!row || !bcrypt.compareSync(String(req.body.password ?? ''), row.password_hash))
      throw new HttpError(401, 'Email hoặc mật khẩu không đúng');
    if (row.locked) throw new HttpError(403, 'Tài khoản đã bị khóa, vui lòng liên hệ chủ sân'); // BR-11
    res.json({ token: auth.signToken(row), user: V.publicUser(row) });
  });

  return r;
};
