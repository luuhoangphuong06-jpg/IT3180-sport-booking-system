// Trang đăng nhập / đăng ký
(() => {
  const DEMO = [
    ['owner@example.com', 'owner12345', 'Chủ sân'],
    ['staff@example.com', 'staff12345', 'Nhân viên'],
    ['nam@example.com', 'khach12345', 'Khách'],
  ];

  function afterLogin(data) {
    Session.save(data.token, data.user);
    toast(`Xin chào ${data.user.name}!`);
    const next = sessionStorage.getItem('next');
    sessionStorage.removeItem('next');
    location.hash = next && next !== '#/login' && next !== '#/register' ? next : homeOf(data.user.role);
  }

  function render(mode) {
    if (Session.user) { location.hash = homeOf(Session.role); return; }
    const isLogin = mode === 'login';
    view.innerHTML = `
      <div class="form-card">
        <h1>${isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}</h1>
        <p class="sub">${isLogin ? 'Đăng nhập để đặt sân và theo dõi lượt đặt.' : 'Chỉ mất 30 giây, đặt sân không cần gọi điện.'}</p>
        <form id="auth-form" novalidate>
          ${isLogin ? '' : `
            <label class="field">Họ tên<input name="name" autocomplete="name" required maxlength="80"></label>
            <label class="field">Số điện thoại<input name="phone" type="tel" autocomplete="tel" required placeholder="09xxxxxxxx"></label>`}
          <label class="field">Email<input name="email" type="email" autocomplete="email" required></label>
          <label class="field">Mật khẩu
            <input name="password" type="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" required minlength="${isLogin ? 1 : 8}">
            ${isLogin ? '' : '<small>Ít nhất 8 ký tự</small>'}</label>
          <button class="btn" type="submit">${isLogin ? 'Đăng nhập' : 'Đăng ký'}</button>
        </form>
        <p class="hint">${isLogin ? 'Chưa có tài khoản? <a href="#/register">Đăng ký</a>' : 'Đã có tài khoản? <a href="#/login">Đăng nhập</a>'}</p>
        ${isLogin ? `<div class="demo-accounts">Tài khoản dùng thử:<br>${DEMO.map(([email, pw, label]) =>
          `<button class="btn ghost small" data-email="${email}" data-pw="${pw}">${label}</button>`).join('')}</div>` : ''}
      </div>`;

    view.onsubmit = async (e) => {
      e.preventDefault();
      const body = formData(e.target);
      const btn = e.target.querySelector('button[type=submit]');
      const data = await attempt(btn, () => api('POST', isLogin ? '/auth/login' : '/auth/register', body));
      if (data) afterLogin(data);
    };
    view.onclick = (e) => {
      const demo = e.target.closest('[data-email]');
      if (!demo) return;
      $('#auth-form [name=email]').value = demo.dataset.email;
      $('#auth-form [name=password]').value = demo.dataset.pw;
    };
  }

  Pages.login = { render: () => render('login') };
  Pages.register = { render: () => render('register') };
})();
