// Kiểm tra dữ liệu đầu vào dùng chung (đăng ký, hồ sơ, đặt hộ, tạo nhân viên).
const { HttpError } = require('./errors');
const R = require('./rules');

function readName(v) {
  const name = String(v ?? '').trim();
  if (!name) throw new HttpError(400, 'Vui lòng nhập họ tên');
  if (name.length > 80) throw new HttpError(400, 'Họ tên quá dài (tối đa 80 ký tự)');
  return name;
}

// BR-12: 10 chữ số, bắt đầu bằng 0 (cho phép người dùng gõ dấu cách hoặc dấu chấm)
function readPhone(v) {
  const phone = String(v ?? '').replace(/[\s.]/g, '');
  if (!R.PHONE_RE.test(phone)) throw new HttpError(400, 'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0');
  return phone;
}

// BR-12
function readPassword(v) {
  const password = String(v ?? '');
  if (password.length < R.MIN_PASSWORD_LENGTH)
    throw new HttpError(400, `Mật khẩu cần ít nhất ${R.MIN_PASSWORD_LENGTH} ký tự`);
  return password;
}

function readEmail(v) {
  const email = String(v ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email không hợp lệ');
  return email;
}

// Chỉ nhận số hoặc chuỗi có nội dung: Number('') và Number(null) bằng 0, Number(true) bằng 1 nên phải chặn trước
const toNumber = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);

// Số nguyên dương từ params/body (id, giá...)
function readInt(v, message, { min = 0 } = {}) {
  const n = toNumber(v);
  if (!Number.isInteger(n) || n < min) throw new HttpError(400, message);
  return n;
}

// BR-01: số ca 0..10 (chuỗi rỗng / null không được hiểu thành ca 0)
function readSlot(v) {
  const slot = toNumber(v);
  if (!R.isValidSlot(slot)) throw new HttpError(400, 'Ca không hợp lệ');
  return slot;
}

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

module.exports = { readName, readPhone, readPassword, readEmail, readInt, readSlot, publicUser };
