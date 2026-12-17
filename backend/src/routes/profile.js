const express = require('express');
const bcrypt = require('bcryptjs');
const { HttpError } = require('../errors');
const { readName, readPhone, readPassword, publicUser } = require('../validate');

// Hồ sơ cá nhân của người đang đăng nhập (mọi vai trò)
module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.required);

  // GET /api/me
  r.get('/', (req, res) => res.json({ user: publicUser(req.user) }));

  // PUT /api/me  { name, phone }
  r.put('/', (req, res) => {
    const name = readName(req.body.name);
    const phone = readPhone(req.body.phone);
    db.prepare('UPDATE users SET name=?, phone=? WHERE id=?').run(name, phone, req.user.id);
    res.json({ user: publicUser({ ...req.user, name, phone }) });
  });

  // PUT /api/me/password  { current_password, new_password }
  r.put('/password', (req, res) => {
    const row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
    if (!bcrypt.compareSync(String(req.body.current_password || ''), row.password_hash))
      throw new HttpError(400, 'Mật khẩu hiện tại không đúng');
    const next = readPassword(req.body.new_password);
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(next, 10), req.user.id);
    res.json({ ok: true });
  });

  return r;
};
