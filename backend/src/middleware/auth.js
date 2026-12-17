const jwt = require('jsonwebtoken');
const { HttpError } = require('../errors');

const SECRET = process.env.JWT_SECRET || 'dev-secret-hay-doi-khi-deploy';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('Thiếu biến môi trường JWT_SECRET khi chạy production');
}

const signToken = (user) => jwt.sign({ id: user.id }, SECRET, { expiresIn: '7d' });

// Middleware = hàm chạy TRƯỚC handler của route: đọc token -> gắn req.user.
module.exports = function makeAuth(db) {
  const findUser = db.prepare('SELECT id,name,email,phone,role,locked FROM users WHERE id=?');

  function load(req) {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!m) return null;
    try {
      const { id } = jwt.verify(m[1], SECRET);
      return findUser.get(id) || null;
    } catch {
      return null;
    }
  }

  function required(req, _res, next) {
    const user = load(req);
    if (!user) throw new HttpError(401, 'Bạn cần đăng nhập');
    if (user.locked) throw new HttpError(401, 'Tài khoản đã bị khóa'); // BR-11: token cũ cũng bị chặn
    req.user = user;
    next();
  }

  return {
    signToken,
    required,
    // Không bắt buộc đăng nhập, nhưng nếu có token hợp lệ thì gắn req.user
    optional(req, _res, next) {
      const user = load(req);
      req.user = user && !user.locked ? user : null;
      next();
    },
    // Chỉ cho các vai trò được liệt kê: auth.role('staff','owner')
    role(...roles) {
      return (req, res, next) => required(req, res, () => {
        if (!roles.includes(req.user.role)) throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này');
        next();
      });
    },
  };
};
