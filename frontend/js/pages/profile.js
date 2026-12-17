// Trang hồ sơ cá nhân: sửa tên, SĐT, đổi mật khẩu
Pages.profile = {
  roles: ['customer', 'staff', 'owner'],
  async render() {
    const { user } = await api('GET', '/me');
    Session.save(null, user);
    view.innerHTML = `
      <h1>Tài khoản của tôi</h1>
      <p class="sub">${esc(user.email)} · ${ROLES[user.role]}</p>
      <div class="grid">
        <form class="form-card" id="info-form">
          <h2>Thông tin cá nhân</h2>
          <label class="field">Họ tên<input name="name" value="${esc(user.name)}" required maxlength="80"></label>
          <label class="field">Số điện thoại<input name="phone" type="tel" value="${esc(user.phone)}" required></label>
          <button class="btn" type="submit">Lưu thay đổi</button>
        </form>
        <form class="form-card" id="pw-form">
          <h2>Đổi mật khẩu</h2>
          <label class="field">Mật khẩu hiện tại<input name="current_password" type="password" autocomplete="current-password" required></label>
          <label class="field">Mật khẩu mới<input name="new_password" type="password" autocomplete="new-password" required minlength="8">
            <small>Ít nhất 8 ký tự</small></label>
          <label class="field">Nhập lại mật khẩu mới<input name="confirm" type="password" autocomplete="new-password" required></label>
          <button class="btn" type="submit">Đổi mật khẩu</button>
        </form>
      </div>`;

    view.onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target;
      const btn = form.querySelector('button[type=submit]');
      const body = formData(form);
      if (form.id === 'info-form') {
        const data = await attempt(btn, () => api('PUT', '/me', body));
        if (data) { Session.save(null, data.user); renderNav(); toast('Đã lưu thông tin'); }
      } else {
        if (body.new_password !== body.confirm) return toast('Mật khẩu nhập lại không khớp', true);
        const ok = await attempt(btn, () => api('PUT', '/me/password', body));
        if (ok) { form.reset(); toast('Đã đổi mật khẩu'); }
      }
    };
  },
};
