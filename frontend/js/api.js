// Lớp giao tiếp với backend. Mọi lời gọi REST API đều đi qua hàm api().
// Trình duyệt gửi fetch('/api/...') -> Express -> SQLite -> trả JSON về.

const Session = {
  get token() { return localStorage.getItem('token'); },
  get user() {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  },
  get role() { return this.user ? this.user.role : null; },
  save(token, user) {
    if (token) localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
};

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (Session.token) headers.Authorization = 'Bearer ' + Session.token; // "thẻ" đăng nhập
  const seq = renderSeq; // số thứ tự lần điều hướng (app.js)
  // Người dùng đã sang trang khác: bỏ kết quả tải dữ liệu cũ, nếu không trang cũ sẽ vẽ đè lên trang mới
  const stale = () => method === 'GET' && seq !== renderSeq;
  const never = new Promise(() => {});
  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    if (stale()) return never;
    throw Object.assign(new Error('Không kết nối được máy chủ, kiểm tra mạng rồi thử lại'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (stale()) return never;
  if (!res.ok) throw Object.assign(new Error(data.error || 'Có lỗi xảy ra, vui lòng thử lại'), { status: res.status });
  return data;
}
