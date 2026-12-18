// Lịch tổng quan cho quầy: lưới sân × ca trong 1 ngày.
// Ô trống: đặt hộ khách gọi điện. Ô đã đặt: xác nhận cọc, thu đủ, đổi ca, hủy.
(() => {
  let date = null;
  let data = null;

  const findCell = (courtId, slot) => data.courts.find((c) => c.id === courtId).cells[slot];

  function cellHtml(court, cell) {
    const b = cell.booking;
    if (b) {
      return `<button class="cell ${b.status}" data-court="${court.id}" data-slot="${cell.slot}">
        <b>${esc(b.customer_name)}</b><span>${esc(b.customer_phone || '')}</span><span>${esc(STATUS[b.status])}</span></button>`;
    }
    if (cell.past || !court.active) return `<div class="cell past" aria-label="${cell.past ? 'Đã qua' : 'Sân tạm ẩn'}"></div>`;
    return `<button class="cell free" data-court="${court.id}" data-slot="${cell.slot}">
      <span>+ Đặt hộ</span><span>${money(cell.price)}${cell.gold ? ' ★' : ''}</span></button>`;
  }

  async function load() {
    const asked = date;
    const result = await api('GET', `/staff/schedule?date=${asked}`);
    if (asked !== date) return; // đã chuyển sang ngày khác trong lúc chờ
    data = result;
    $('#grid').innerHTML = `
      <table class="schedule">
        <thead><tr><th class="court">Sân</th>${data.slots.map((s) =>
          `<th class="slot-h">${esc(s.label.replace(' - ', '–'))}</th>`).join('')}</tr></thead>
        <tbody>${data.courts.map((c) => `<tr><th class="court" scope="row">${esc(c.name)}${c.active ? '' : '<br><small>(tạm ẩn)</small>'}</th>
          ${c.cells.map((cell) => `<td>${cellHtml(c, cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`;
    const all = data.courts.flatMap((c) => c.cells.filter((x) => x.booking));
    const count = (s) => all.filter((x) => x.booking.status === s).length;
    $('#day-stats').textContent = `${all.length} lượt · ${count('pending_deposit')} chờ cọc · ${count('deposited')} đã cọc · ${count('completed')} đã thanh toán`;
  }

  function walkInModal(court, cell) {
    openModal(`
      <h2>Đặt hộ khách</h2>
      <p>${esc(court.name)} · ${fmtDateLong(date)} · ${esc(data.slots[cell.slot].label)} · <b>${money(cell.price)}</b></p>
      <form>
        <label class="field">Tên khách<input name="customer_name" required maxlength="80"></label>
        <label class="field">Số điện thoại<input name="customer_phone" type="tel" required placeholder="09xxxxxxxx"></label>
        <div class="actions"><button class="btn" type="submit">Tạo lượt đặt</button><button type="button" class="btn ghost" data-close>Hủy bỏ</button></div>
      </form>`, {
      async onSubmit(e) {
        const ok = await attempt(e.target.querySelector('[type=submit]'), () =>
          api('POST', '/staff/bookings', { court_id: court.id, date, slot: cell.slot, ...formData(e.target) }));
        if (ok) { closeModal(); toast('Đã tạo lượt đặt (chờ cọc)'); load(); }
      },
    });
  }

  function moveForm(b) {
    const today = todayVN();
    return `<form id="move-form" class="panel" style="margin-top:1rem">
      <h2 style="margin-top:0">Đổi sân / ca</h2>
      <div class="form-row">
        <label class="field">Sân<select name="court_id">${data.courts.filter((c) => c.active || c.id === b.court_id).map((c) =>
          `<option value="${c.id}" ${c.id === b.court_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="field">Ngày<input type="date" name="date" value="${b.date}" min="${today}" max="${addDays(today, 7)}"></label>
        <label class="field">Ca<select name="slot">${data.slots.map((s) =>
          `<option value="${s.slot}" ${s.slot === b.slot ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
      </div>
      <p class="hint">Giá được tính lại theo ca mới. Nếu tiền đã cọc nhiều hơn giá mới, sân hoàn lại phần thừa cho khách.</p>
      <button class="btn" type="submit">Xác nhận đổi</button>
    </form>`;
  }

  function bookingModal(b) {
    const open = ['pending_deposit', 'deposited'].includes(b.status);
    openModal(`
      <h2>Lượt đặt #${b.id} ${statusBadge(b.status)}</h2>
      <dl class="summary">
        <dt>Khách</dt><dd>${esc(b.customer_name)} · ${esc(b.customer_phone || '')}${b.user_id ? '' : ' (đặt hộ)'}</dd>
        <dt>Sân / ca</dt><dd>${esc(b.court_name)} · ${fmtDateLong(b.date)} · ${esc(b.label)}</dd>
        <dt>Giá ca</dt><dd>${money(b.price)}</dd>
        <dt>Cọc</dt><dd>${money(b.deposit)} ${b.deposit_paid ? '(đã nhận)' : `(chưa nhận, hạn ${esc(fmtDateTime(b.deposit_deadline))})`}</dd>
        <dt>Thu tại quầy</dt><dd>${money(b.counter_paid)}</dd>
        <dt>Còn phải thu</dt><dd>${money(b.remaining)}</dd>
      </dl>
      ${b.payment ? `<p class="hint">Nội dung chuyển khoản mô phỏng: <b>${esc(b.payment.content)}</b></p>` : ''}
      <div class="actions">
        ${b.status === 'pending_deposit' ? `<button class="btn" data-op="deposit">Đã nhận cọc ${money(b.deposit)}</button>` : ''}
        ${open ? `<button class="btn" data-op="complete">Thu đủ ${money(b.remaining)}</button>` : ''}
        ${open ? '<button class="btn ghost" data-op="move">Đổi sân / ca</button>' : ''}
        ${open ? '<button class="btn danger ghost" data-op="cancel">Hủy lượt</button>' : ''}
      </div>
      <div id="move-slot"></div>`, {
      async onClick(e) {
        const btn = e.target.closest('[data-op]');
        if (!btn) return;
        const op = btn.dataset.op;
        if (op === 'move') { $('#move-slot').innerHTML = moveForm(b); return; }
        if (op === 'cancel' && !confirm('Hủy lượt đặt này? Nếu khách đã cọc, sân sẽ hoàn cọc cho khách.')) return;
        const r = await attempt(btn, () => api('POST', `/staff/bookings/${b.id}/${op}`));
        if (!r) return;
        closeModal();
        toast({ deposit: 'Đã xác nhận cọc', complete: 'Đã thu đủ tiền', cancel: 'Đã hủy lượt đặt' }[op]);
        load();
      },
      async onSubmit(e) {
        const body = formData(e.target);
        const r = await attempt(e.target.querySelector('[type=submit]'), () => api('POST', `/staff/bookings/${b.id}/move`,
          { court_id: Number(body.court_id), date: body.date, slot: Number(body.slot) }));
        if (!r) return;
        closeModal();
        toast(`Đã đổi sang ${r.court_name}, ${fmtDate(r.date)}, ${r.label} – giá ${money(r.price)}`);
        if (r.date !== date) { date = r.date; $('#date').value = date; }
        // Dùng hộp thoại thay vì toast để nhân viên không bỏ lỡ việc trả tiền
        if (r.refund_due) {
          openModal(`<h2>Cần hoàn tiền cho khách</h2>
            <p>Ca mới rẻ hơn số tiền khách đã cọc. Hãy hoàn lại <b>${money(r.refund_due)}</b> cho ${esc(r.customer_name)}.</p>
            <div class="actions"><button class="btn" data-close>Đã hiểu</button></div>`);
        }
        load();
      },
    });
  }

  Pages.schedule = {
    roles: ['staff', 'owner'],
    async render() {
      date = date || todayVN();
      view.innerHTML = `
        <h1>Lịch sân</h1>
        <p class="sub" id="day-stats">&nbsp;</p>
        <div class="toolbar">
          <button class="btn ghost small" data-shift="-1" aria-label="Ngày trước">←</button>
          <input type="date" id="date" value="${date}">
          <button class="btn ghost small" data-shift="1" aria-label="Ngày sau">→</button>
          <button class="btn ghost small" data-today>Hôm nay</button>
          <button class="btn ghost small" data-reload>Tải lại</button>
        </div>
        <div class="legend">
          <span><i style="background:var(--green-50);border:1px solid #86efac"></i>Trống</span>
          <span><i style="background:var(--gold-bg)"></i>Chờ cọc</span>
          <span><i style="background:var(--blue-bg)"></i>Đã cọc</span>
          <span><i style="background:var(--green-100)"></i>Đã thanh toán</span>
          <span>★ Giờ vàng</span>
        </div>
        <div class="table-wrap" id="grid"><p class="loading" style="padding:1rem">Đang tải…</p></div>`;
      await load();

      view.onchange = (e) => {
        if (e.target.id === 'date' && e.target.value) { date = e.target.value; attempt(null, load); }
      };
      view.onclick = (e) => {
        const shift = e.target.closest('[data-shift]');
        if (shift || e.target.closest('[data-today]')) {
          date = shift ? addDays(date, Number(shift.dataset.shift)) : todayVN();
          $('#date').value = date;
          return attempt(null, load);
        }
        if (e.target.closest('[data-reload]')) return attempt(null, load);
        const cellBtn = e.target.closest('.cell[data-court]');
        if (!cellBtn) return;
        const courtId = Number(cellBtn.dataset.court);
        const cell = findCell(courtId, Number(cellBtn.dataset.slot));
        if (cell.booking) bookingModal(cell.booking);
        else walkInModal(data.courts.find((c) => c.id === courtId), cell);
      };
    },
  };
})();
