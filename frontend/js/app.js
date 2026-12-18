// Bộ điều hướng của SPA: đổi "trang" bằng #/đường-dẫn, không tải lại trình duyệt.
// Mỗi tuyến: [biểu thức khớp hash, tên trang trong Pages]
const ROUTES = [
  [/^#\/(gioi-thieu|san|bang-gia|quy-trinh)?$/, 'courts'], // trang chủ và các phần của nó
  [/^#\/court\/(\d+)$/, 'court'],
  [/^#\/login$/, 'login'],
  [/^#\/register$/, 'register'],
  [/^#\/my$/, 'myBookings'],
  [/^#\/profile$/, 'profile'],
  [/^#\/schedule$/, 'schedule'],
  [/^#\/admin\/courts$/, 'adminCourts'],
  [/^#\/admin\/users$/, 'adminUsers'],
  [/^#\/admin\/report$/, 'report'],
];

// Menu theo vai trò
const MENUS = {
  guest: [['#/', 'Trang chủ'], ['#/gioi-thieu', 'Giới thiệu'], ['#/san', 'Sân'], ['#/bang-gia', 'Bảng giá'],
    ['#/login', 'Đăng nhập'], ['#/register', 'Đăng ký']],
  customer: [['#/', 'Trang chủ'], ['#/bang-gia', 'Bảng giá'], ['#/my', 'Lượt đặt của tôi'], ['#/profile', 'Tài khoản']],
  staff: [['#/schedule', 'Lịch sân'], ['#/', 'Xem sân'], ['#/profile', 'Tài khoản']],
  owner: [['#/schedule', 'Lịch sân'], ['#/admin/report', 'Doanh thu'], ['#/admin/courts', 'Sân & giá'],
    ['#/admin/users', 'Người dùng'], ['#/profile', 'Tài khoản']],
};

const restNavLine = initNavLine($('#nav'));

function renderNav() {
  const u = Session.user;
  const hash = location.hash || '#/';
  const items = MENUS[u ? u.role : 'guest'] || MENUS.guest;
  $('#nav').innerHTML = items.map(([href, text]) =>
    `<a href="${href}"${hash === href ? ' aria-current="page"' : ''}>${text}</a>`).join('')
    + (u ? `<span class="who">${esc(u.name)} · ${ROLES[u.role]}</span><button class="link" data-act="logout">Đăng xuất</button>` : '')
    + (!u || u.role === 'customer' ? '<a class="btn btn-shine" href="#/san">Đặt sân ngay</a>' : '')
    + '<span class="nav-line" aria-hidden="true"></span>';
  restNavLine();
}

function logout() {
  Session.clear();
  toast('Đã đăng xuất');
  location.hash = '#/';
  router();
}

// Trang chủ phù hợp sau khi đăng nhập
const homeOf = (role) => (role === 'staff' || role === 'owner' ? '#/schedule' : '#/');

function requireLogin() {
  sessionStorage.setItem('next', location.hash);
  location.hash = '#/login';
}

let lastHash = null;
let renderSeq = 0; // mỗi lần điều hướng có số thứ tự; kết quả của lần render cũ bị bỏ qua

async function router() {
  const seq = ++renderSeq;
  const hash = location.hash || '#/';
  renderNav();
  closeModal();
  $('#nav').classList.remove('open');
  const match = ROUTES.map(([re, name]) => [re.exec(hash), name]).find(([m]) => m);
  if (!match) { location.hash = '#/'; return; }
  const [m, name] = match;
  const page = Pages[name];
  if (!page) { view.innerHTML = '<p class="empty">Trang này chưa được xây dựng.</p>'; return; }
  const moved = hash !== lastHash;
  lastHash = hash;
  if (moved && page.scrollTo && page.scrollTo(m[1])) return;
  document.body.dataset.page = name;
  if (moved) window.scrollTo(0, 0);
  if (page.roles) {
    if (!Session.user) return requireLogin();
    if (!page.roles.includes(Session.role)) { location.hash = homeOf(Session.role); return; }
  }
  view.innerHTML = '<p class="loading">Đang tải…</p>';
  view.onclick = null;
  view.onsubmit = null;
  view.onchange = null;
  view.oninput = null;
  view.onmousemove = null;
  try {
    await page.render(m.slice(1));
    view.focus({ preventScroll: true });
  } catch (e) {
    if (seq !== renderSeq) return; // người dùng đã chuyển trang khác trong lúc chờ
    if (e.status === 401) {
      Session.clear();
      toast(e.message || 'Phiên đăng nhập đã hết hạn', true);
      return requireLogin();
    }
    view.innerHTML = `<div class="empty-state"><p>${esc(e.message)}</p><a class="btn" href="#/">Về trang chủ</a></div>`;
  }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-act="logout"]')) logout();
  // Bấm lại đúng mục đang mở: hash không đổi nên phải tự cuộn
  const link = e.target.closest('a[href^="#/"]');
  if (link && link.getAttribute('href') === (location.hash || '#/') && document.body.dataset.page === 'courts') {
    Pages.courts.scrollTo(link.getAttribute('href').slice(2));
    $('#nav').classList.remove('open');
  }
});
$('#menu-toggle').addEventListener('click', () => {
  const open = $('#nav').classList.toggle('open');
  $('#menu-toggle').setAttribute('aria-expanded', String(open));
});
window.addEventListener('hashchange', router);
router();
