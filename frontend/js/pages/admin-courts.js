// Chủ sân: bảng giá theo loại sân + danh sách sân (thêm, sửa, ẩn/hiện)
(() => {
  let editingId = null;

  Pages.adminCourts = {
    roles: ['owner'],
    async render() {
      const [types, courts] = await Promise.all([api('GET', '/court-types'), api('GET', '/admin/courts')]);
      const editing = courts.find((c) => c.id === editingId);
      const typeOptions = (sel) => types.map((t) => `<option value="${t.code}" ${t.code === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');

      view.innerHTML = `
        <h1>Sân &amp; bảng giá</h1>
        <p class="sub">Giá tính cho 1 ca 90 phút. Giờ vàng: các ca từ 16:30 và cả ngày thứ 7, chủ nhật.
          Đổi giá chỉ áp dụng cho lượt đặt mới.</p>
        <h2>Bảng giá</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Loại sân</th><th>Giá thường (đ)</th><th>Giá giờ vàng (đ)</th><th></th></tr></thead>
          <tbody>${types.map((t) => `<tr><td><b>${esc(t.name)}</b></td>
            <td><input type="number" min="0" step="1000" value="${t.normal_price}" data-normal="${t.code}" aria-label="Giá thường ${esc(t.name)}"></td>
            <td><input type="number" min="0" step="1000" value="${t.gold_price}" data-gold="${t.code}" aria-label="Giá giờ vàng ${esc(t.name)}"></td>
            <td><button class="btn small" data-price="${t.code}">Lưu giá</button></td></tr>`).join('')}</tbody>
        </table></div>

        <h2>Danh sách sân</h2>
        <form class="panel" id="court-form">
          <div class="form-row">
            <label class="field">Tên sân<input name="name" required maxlength="60" value="${esc(editing ? editing.name : '')}"></label>
            <label class="field">Loại sân<select name="type">${typeOptions(editing ? editing.type : 'football')}</select></label>
            <div class="actions" style="margin:0 0 .9rem">
              <button class="btn" type="submit">${editing ? 'Lưu sân' : 'Thêm sân'}</button>
              ${editing ? '<button class="btn ghost" type="button" data-stop>Bỏ qua</button>' : ''}
            </div>
          </div>
        </form>
        <div class="table-wrap" style="margin-top:1rem"><table>
          <thead><tr><th>Tên sân</th><th>Loại</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>${courts.map((c) => `<tr class="${c.active ? '' : 'locked'}"><td>${esc(c.name)}</td><td>${esc(c.type_name)}</td>
            <td>${c.active ? '<span class="badge st-completed">Đang mở</span>' : '<span class="badge">Tạm ẩn</span>'}</td>
            <td><button class="btn ghost small" data-edit="${c.id}">Sửa</button>
              <button class="btn ghost small" data-toggle="${c.id}">${c.active ? 'Ẩn sân' : 'Mở lại'}</button></td></tr>`).join('')}</tbody>
        </table></div>`;

      view.onclick = async (e) => {
        const priceBtn = e.target.closest('[data-price]');
        if (priceBtn) {
          const code = priceBtn.dataset.price;
          const body = { normal_price: $(`[data-normal="${code}"]`).value, gold_price: $(`[data-gold="${code}"]`).value };
          if (await attempt(priceBtn, () => api('PUT', `/admin/court-types/${code}`, body))) toast('Đã cập nhật bảng giá');
          return;
        }
        const edit = e.target.closest('[data-edit]');
        if (edit) { editingId = Number(edit.dataset.edit); return router(); }
        if (e.target.closest('[data-stop]')) { editingId = null; return router(); }
        const toggle = e.target.closest('[data-toggle]');
        if (toggle) {
          const c = courts.find((x) => x.id === Number(toggle.dataset.toggle));
          if (c.active && !confirm(`Ẩn "${c.name}"? Khách sẽ không thấy và không đặt được sân này. Các lượt đã đặt vẫn giữ nguyên.`)) return;
          if (await attempt(toggle, () => api('PUT', `/admin/courts/${c.id}`, { name: c.name, type: c.type, active: !c.active }))) router();
        }
      };
      view.onsubmit = async (e) => {
        e.preventDefault();
        const body = formData(e.target);
        const btn = e.target.querySelector('[type=submit]');
        const ok = await attempt(btn, () => (editing ? api('PUT', `/admin/courts/${editing.id}`, body) : api('POST', '/admin/courts', body)));
        if (!ok) return;
        toast(editing ? 'Đã lưu sân' : 'Đã thêm sân');
        editingId = null;
        router();
      };
    },
  };
})();
