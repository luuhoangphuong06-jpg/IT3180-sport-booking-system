// Tiện ích giao diện dùng chung cho mọi trang.
const Pages = {}; // mỗi file trong js/pages/ đăng ký 1 trang: Pages.ten = { roles, render(params) }

const view = document.getElementById('view');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// LUÔN dùng esc() cho dữ liệu từ server trước khi chèn vào HTML (chống XSS)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TYPES = { football: 'Bóng đá mini', badminton: 'Cầu lông', tennis: 'Tennis' };
const STATUS = {
  pending_deposit: 'Chờ cọc', deposited: 'Đã cọc', completed: 'Đã thanh toán', expired: 'Quá hạn cọc',
  cancelled: 'Đã hủy', cancelled_late: 'Hủy muộn (mất cọc)', staff_cancelled: 'Sân đã hủy',
};
const ROLES = { customer: 'Khách', staff: 'Nhân viên', owner: 'Chủ sân' };
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const money = (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ';

// ---- Ngày giờ theo giờ Việt Nam (khớp với backend) ----
const VN_OFFSET = 7 * 3600 * 1000;
const nowVN = () => Date.now() + VN_OFFSET;
const todayVN = () => new Date(nowVN()).toISOString().slice(0, 10);
function addDays(d, n) {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const weekday = (d) => WEEKDAYS[new Date(d + 'T00:00:00Z').getUTCDay()];
const fmtDate = (d) => d.split('-').reverse().join('/');
const fmtDateLong = (d) => `${weekday(d)}, ${fmtDate(d)}`;
const fmtTime = (iso) => (iso ? iso.slice(11, 16) : '');
const fmtDateTime = (iso) => (iso ? `${fmtTime(iso)} ${fmtDate(iso.slice(0, 10))}` : '');
// Ca bắt đầu lúc 06:00 + 90 phút × slot
const slotStartMs = (date, slot) => Date.parse(date + 'T00:00:00Z') + (360 + slot * 90) * 60000;

const statusBadge = (s) => `<span class="badge st-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
const stars = (n) => (n ? `<span class="stars" aria-label="${n} trên 5 sao">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span>` : '');

// ---- Thông báo nhỏ góc màn hình ----
let toastTimer;
function toast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'show' + (isError ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 3500);
}

// ---- Hộp thoại ----
// openModal(html, { onClick(e), onSubmit(e) }) - phần tử có data-close sẽ đóng hộp thoại
function openModal(html, handlers = {}) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">
    <button class="modal-x" data-close aria-label="Đóng">×</button>${html}</div>`;
  m.hidden = false;
  document.body.classList.add('no-scroll');
  m.onclick = (e) => {
    if (e.target === m || e.target.closest('[data-close]')) return closeModal();
    if (handlers.onClick) handlers.onClick(e);
  };
  m.onsubmit = (e) => { e.preventDefault(); if (handlers.onSubmit) handlers.onSubmit(e); };
  const first = m.querySelector('input, select, textarea, .modal-card button:not(.modal-x)');
  if (first) first.focus();
}
function closeModal() {
  const m = $('#modal');
  m.hidden = true;
  m.innerHTML = '';
  document.body.classList.remove('no-scroll');
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

// Khóa nút trong lúc chờ API để tránh bấm 2 lần
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } finally { if (btn) btn.disabled = false; }
}
// Chạy thao tác, báo lỗi bằng toast thay vì để văng ra ngoài
async function attempt(btn, fn) {
  try { return await busy(btn, fn); } catch (e) { toast(e.message, true); return undefined; }
}

const formData = (form) => Object.fromEntries(new FormData(form).entries());

// ---- QR MÔ PHỎNG (BR-07): chỉ là hình minh họa, KHÔNG dùng để chuyển tiền ----
function mockQr(text, size = 168) {
  const N = 25;
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const finder = (x, y) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  const finderOn = (x, y) => {
    const [fx, fy] = [[0, 0], [N - 7, 0], [0, N - 7]].find(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
    const dx = x - fx; const dy = y - fy;
    return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
  };
  let cells = '';
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (finder(x, y) ? finderOn(x, y) : rand() > 0.55) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  }
  return `<figure class="qr"><svg viewBox="-2 -2 ${N + 4} ${N + 4}" width="${size}" height="${size}" role="img" aria-label="Mã QR mô phỏng">
    <rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="#fff"/><g fill="#14261b">${cells}</g></svg>
    <figcaption>QR mô phỏng – không dùng để chuyển tiền</figcaption></figure>`;
}

// Hộp thông tin cọc (dùng ở trang đặt sân và trang lượt đặt của tôi)
function depositHtml(b) {
  const p = b.payment;
  if (!p) return '';
  return `<div class="deposit">
    ${mockQr(p.content)}
    <dl class="deposit-info">
      <dt>Ngân hàng</dt><dd>${esc(p.bank)}</dd>
      <dt>Số tài khoản</dt><dd>${esc(p.account_no)}</dd>
      <dt>Chủ tài khoản</dt><dd>${esc(p.account_name)}</dd>
      <dt>Số tiền cọc</dt><dd class="strong">${money(p.amount)}</dd>
      <dt>Nội dung</dt><dd class="strong">${esc(p.content)}</dd>
      <dt>Hạn cọc</dt><dd>${esc(fmtDateTime(b.deposit_deadline))}</dd>
    </dl>
    <p class="note">Đây là trang thử nghiệm: việc chuyển khoản chỉ mang tính hình thức. Nhân viên quầy sẽ bấm
      "Đã nhận cọc". Quá hạn mà chưa cọc, lượt đặt sẽ tự hủy để nhả sân cho người khác.</p>
  </div>`;
}
