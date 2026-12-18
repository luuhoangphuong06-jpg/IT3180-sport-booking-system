// Chủ sân: quản lý tài khoản – tìm kiếm, khóa / mở khóa, tạo tài khoản nhân viên
(() => {
  let q = '';
  let role = '';

  function rows(users) {
    return users.map((u) => `<tr class="${u.locked ? 'locked' : ''}">
      <td><b>${esc(u.name)}</b><br><small>${esc(u.email)}</small></td>
      <td>${esc(u.phone || '')}</td>
      <td>${ROLES[u.role]}</td>
      <td class="num">${u.booking_count}</td>
      <td class="num">${u.late_cancel_count}</td>
      <td>${u.locked ? '<span class="badge st-cancelled_late">Đã khóa</span>' : '<span class="badge st-completed">Hoạt động</span>'}</td>
      <td>${u.role === 'owner' ? '' : `<button class="btn ${u.locked ? '' : 'danger ghost'} small" data-lock="${u.id}" data-locked="${u.locked}">
        ${u.locked ? 'Mở khóa' : 'Khóa'}</button>`}</td></tr>`).join('')
      || '<tr><td colspan="7" class="empty">Không tìm thấy tài khoản nào.</td></tr>';
  }

  async function loadList() {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    const users = await api('GET', '/admin/users?' + params);
    $('#user-rows').innerHTML = rows(users);
    return users;
  }

  Pages.adminUsers = {
    roles: ['owner'],
    async render() {
      view.innerHTML = `
        <h1>Người dùng</h1>
        <p class="sub">Tài khoản bị khóa sẽ không đăng nhập được và bị đăng xuất ngay.</p>
        <div class="toolbar">
          <input type="search" id="q" placeholder="Tìm tên, email, SĐT" value="${esc(q)}" aria-label="Tìm kiếm">
          <select id="role" aria-label="Lọc vai trò">
            ${[['', 'Tất cả vai trò'], ['customer', 'Khách'], ['staff', 'Nhân viên'], ['owner', 'Chủ sân']].map(([v, l]) =>
              `<option value="${v}" ${v === role ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
          <button class="btn" data-new-staff style="margin-left:auto">+ Tạo tài khoản nhân viên</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Họ tên</th><th>SĐT</th><th>Vai trò</th><th class="num">Lượt đặt</th><th class="num">Hủy muộn</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody id="user-rows"><tr><td colspan="7" class="loading">Đang tải…</td></tr></tbody>
        </table></div>`;
      await loadList();

      let timer;
      view.oninput = (e) => {
        if (e.target.id !== 'q') return;
        clearTimeout(timer);
        timer = setTimeout(() => { q = e.target.value.trim(); attempt(null, loadList); }, 300);
      };
      view.onchange = (e) => {
        if (e.target.id === 'role') { role = e.target.value; attempt(null, loadList); }
      };
      view.onclick = async (e) => {
        const lockBtn = e.target.closest('[data-lock]');
        if (lockBtn) {
          const locking = lockBtn.dataset.locked === '0';
          if (locking && !confirm('Khóa tài khoản này? Người dùng sẽ bị đăng xuất và không đăng nhập lại được.')) return;
          const r = await attempt(lockBtn, () => api('PUT', `/admin/users/${lockBtn.dataset.lock}/lock`, { locked: locking }));
          if (r) { toast(locking ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản'); loadList(); }
          return;
        }
        if (e.target.closest('[data-new-staff]')) {
          openModal(`<h2>Tạo tài khoản nhân viên</h2>
            <form>
              <label class="field">Họ tên<input name="name" required maxlength="80"></label>
              <label class="field">Email đăng nhập<input name="email" type="email" required></label>
              <label class="field">Số điện thoại<input name="phone" type="tel" required></label>
              <label class="field">Mật khẩu ban đầu<input name="password" type="text" required minlength="8"><small>Ít nhất 8 ký tự, nhân viên nên đổi sau khi đăng nhập</small></label>
              <div class="actions"><button class="btn" type="submit">Tạo tài khoản</button><button type="button" class="btn ghost" data-close>Hủy bỏ</button></div>
            </form>`, {
            async onSubmit(ev) {
              const r = await attempt(ev.target.querySelector('[type=submit]'), () => api('POST', '/admin/users', formData(ev.target)));
              if (r) { closeModal(); toast(`Đã tạo tài khoản cho ${r.name}`); loadList(); }
            },
          });
        }
      };
    },
  };
})();
