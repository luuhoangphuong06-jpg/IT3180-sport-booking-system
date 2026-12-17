// Chi tiết một sân: chọn ngày, xem 11 ca kèm giá, đặt ca, xem đánh giá
(() => {
  let selectedDate = null;

  function confirmBooking(court, slot) {
    const deposit = Math.round((slot.price * 0.3) / 1000) * 1000;
    openModal(`
      <h2>Xác nhận đặt sân</h2>
      <dl class="summary">
        <dt>Sân</dt><dd>${esc(court.name)}</dd>
        <dt>Ngày</dt><dd>${fmtDateLong(selectedDate)}</dd>
        <dt>Ca</dt><dd>${esc(slot.label)}${slot.gold ? '<span class="gold-tag">Giờ vàng</span>' : ''}</dd>
        <dt>Giá ca</dt><dd>${money(slot.price)}</dd>
        <dt>Tiền cọc (30%)</dt><dd>${money(deposit)}</dd>
      </dl>
      <ul class="rules">
        <li>Cọc trong 30 phút sau khi đặt, quá hạn lượt đặt tự hủy.</li>
        <li>Hủy trước giờ chơi từ 24 giờ trở lên được hoàn cọc; muộn hơn sẽ mất cọc.</li>
        <li>Phần còn lại thanh toán tiền mặt tại quầy.</li>
      </ul>
      <div class="actions"><button class="btn" data-confirm>Đặt sân</button><button class="btn ghost" data-close>Để sau</button></div>`, {
      async onClick(e) {
        const btn = e.target.closest('[data-confirm]');
        if (!btn) return;
        const booking = await attempt(btn, () => api('POST', '/bookings', { court_id: court.id, date: selectedDate, slot: slot.slot }));
        if (!booking) return;
        openModal(`<h2>Đã giữ chỗ! Hãy đặt cọc</h2>
          <p>${esc(booking.court_name)} · ${fmtDateLong(booking.date)} · ${esc(booking.label)}</p>
          ${depositHtml(booking)}
          <div class="actions"><a class="btn" href="#/my">Xem lượt đặt của tôi</a><button class="btn ghost" data-close>Đóng</button></div>`);
        refreshSlots(court);
      },
    });
  }

  function slotsHtml(slots) {
    const visible = slots.filter((s) => s.status !== 'past');
    if (!visible.length) return '<p class="empty">Hôm nay đã hết ca. Hãy chọn ngày khác nhé.</p>';
    return visible.map((s) => {
      const cls = s.mine ? 'mine' : s.status;
      const state = s.mine ? 'Lượt của bạn' : s.status === 'booked' ? 'Đã có người đặt' : 'Còn trống';
      return `<button class="slot ${cls}" ${s.status === 'free' ? `data-slot="${s.slot}"` : 'disabled'}>
        <b>${esc(s.label)}</b>
        <span class="price">${money(s.price)}${s.gold ? '<span class="gold-tag">Vàng</span>' : ''}</span>
        <span class="state">${state}</span></button>`;
    }).join('');
  }

  let lastSlots = [];
  async function refreshSlots(court) {
    const asked = selectedDate;
    const data = await api('GET', `/courts/${court.id}/slots?date=${asked}`);
    if (asked !== selectedDate) return; // đã chọn ngày khác trong lúc chờ
    lastSlots = data.slots;
    $('#slots').innerHTML = slotsHtml(lastSlots);
  }

  Pages.court = {
    async render([id]) {
      const today = todayVN();
      const max = addDays(today, 7);
      if (!selectedDate || selectedDate < today || selectedDate > max) selectedDate = today;
      const [court, reviews] = await Promise.all([api('GET', `/courts/${id}`), api('GET', `/courts/${id}/reviews`)]);
      const days = Array.from({ length: 8 }, (_, i) => addDays(today, i));

      view.innerHTML = `
        <a class="back" href="#/">Danh sách sân</a>
        <h1>${esc(court.name)}</h1>
        <p class="sub">${esc(court.type_name)} · ${money(court.normal_price)}/ca, giờ vàng ${money(court.gold_price)}/ca
          ${court.review_count ? ` · ${stars(court.avg_rating)} ${court.avg_rating}` : ''}</p>
        <div class="chips date-chips" role="group" aria-label="Chọn ngày">
          ${days.map((d, i) => `<button class="chip${d === selectedDate ? ' on' : ''}" data-date="${d}" aria-pressed="${d === selectedDate}">
            ${i === 0 ? 'Hôm nay' : weekday(d)}<small>${fmtDate(d).slice(0, 5)}</small></button>`).join('')}
        </div>
        <div class="slots" id="slots"><p class="loading">Đang tải ca…</p></div>
        <p class="hint">Mỗi ca 90 phút. Nhấn vào ô còn trống để đặt.</p>
        <h2>Đánh giá (${reviews.length})</h2>
        <div class="reviews">${reviews.map((r) => `
          <div class="review">${stars(r.rating)} <span class="by">${esc(r.user_name)} · ${fmtDate(r.created_at.slice(0, 10))}</span>
            ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</div>`).join('') || '<p class="empty">Chưa có đánh giá nào.</p>'}
        </div>`;
      await refreshSlots(court);

      view.onclick = async (e) => {
        const day = e.target.closest('[data-date]');
        if (day) {
          selectedDate = day.dataset.date;
          $$('.date-chips .chip').forEach((c) => {
            const on = c.dataset.date === selectedDate;
            c.classList.toggle('on', on);
            c.setAttribute('aria-pressed', String(on));
          });
          await attempt(null, () => refreshSlots(court));
          return;
        }
        const cell = e.target.closest('[data-slot]');
        if (!cell) return;
        if (!Session.user) { toast('Hãy đăng nhập để đặt sân'); return requireLogin(); }
        if (Session.role !== 'customer') return toast('Nhân viên đặt hộ khách tại trang Lịch sân', true);
        confirmBooking(court, lastSlots.find((s) => s.slot === Number(cell.dataset.slot)));
      };
    },
  };
})();
