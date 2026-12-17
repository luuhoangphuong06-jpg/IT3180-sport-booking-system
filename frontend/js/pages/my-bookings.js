// Lượt đặt của tôi: xem thông tin cọc, hủy, đánh giá sau khi chơi
(() => {
  const HISTORY_PAGE = 10;
  let historyShown = HISTORY_PAGE;
  const isUpcoming = (b) => ['pending_deposit', 'deposited'].includes(b.status) && slotStartMs(b.date, b.slot) > nowVN();

  function reviewForm(b) {
    return `<form class="review-form" data-review="${b.id}">
      <span class="star-input" role="radiogroup" aria-label="Số sao">
        ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" value="${n}" id="r${b.id}-${n}" ${n === 5 ? 'checked' : ''}>
          <label for="r${b.id}-${n}" title="${n} sao">★</label>`).join('')}
      </span>
      <textarea name="comment" maxlength="500" placeholder="Nhận xét về sân (không bắt buộc)"></textarea>
      <button class="btn small" type="submit">Gửi đánh giá</button>
    </form>`;
  }

  function card(b) {
    return `<article class="booking${isUpcoming(b) || b.can_review ? '' : ' faded'}">
      <div>
        <div class="when">${fmtDateLong(b.date)} · ${esc(b.label)}</div>
        <div class="meta">${esc(b.court_name)} · ${esc(TYPES[b.court_type] || '')} · Mã ${b.id}</div>
        <div class="meta">Giá ${money(b.price)} · Cọc ${money(b.deposit)}${b.deposit_paid ? ' (đã nhận)' : ''}
          ${b.status === 'pending_deposit' ? ` · Hạn cọc <b>${esc(fmtDateTime(b.deposit_deadline))}</b>` : ''}</div>
        ${b.review_rating ? `<div class="meta">Bạn đã đánh giá ${stars(b.review_rating)}</div>` : ''}
      </div>
      <div class="side">
        ${statusBadge(b.status)}
        ${b.payment ? `<button class="btn small" data-pay="${b.id}">Thông tin cọc</button>` : ''}
        ${b.can_cancel ? `<button class="btn danger ghost small" data-cancel="${b.id}">Hủy lượt</button>` : ''}
        ${b.can_review ? `<button class="btn ghost small" data-rate="${b.id}">Đánh giá sân</button>` : ''}
      </div>
      ${b.can_review ? `<div class="extra" id="review-${b.id}"></div>` : ''}
    </article>`;
  }

  Pages.myBookings = {
    roles: ['customer'],
    async render() {
      const list = await api('GET', '/bookings/mine');
      const upcoming = list.filter(isUpcoming).sort((a, b) => slotStartMs(a.date, a.slot) - slotStartMs(b.date, b.slot));
      const history = list.filter((b) => !isUpcoming(b));
      view.innerHTML = `
        <h1>Lượt đặt của tôi</h1>
        <p class="sub">Giữ tối đa 3 lượt chưa chơi cùng lúc. <a href="#/">Đặt thêm sân</a></p>
        <h2>Sắp tới (${upcoming.length})</h2>
        <div class="booking-list">${upcoming.map(card).join('') || '<p class="empty">Bạn chưa có lượt nào sắp tới.</p>'}</div>
        <h2>Lịch sử</h2>
        <div class="booking-list">${history.slice(0, historyShown).map(card).join('') || '<p class="empty">Chưa có lịch sử.</p>'}</div>
        ${history.length > historyShown ? `<div class="actions"><button class="btn ghost" data-more>Xem thêm (${history.length - historyShown} lượt)</button></div>` : ''}`;

      view.onclick = async (e) => {
        if (e.target.closest('[data-more]')) { historyShown += HISTORY_PAGE; return router(); }
        const rate = e.target.closest('[data-rate]');
        if (rate) {
          const box = $(`#review-${rate.dataset.rate}`);
          box.innerHTML = box.innerHTML ? '' : reviewForm(list.find((x) => x.id === Number(rate.dataset.rate)));
          return;
        }
        const pay = e.target.closest('[data-pay]');
        if (pay) {
          const b = list.find((x) => x.id === Number(pay.dataset.pay));
          openModal(`<h2>Thông tin đặt cọc</h2><p>${esc(b.court_name)} · ${fmtDateLong(b.date)} · ${esc(b.label)}</p>${depositHtml(b)}`);
          return;
        }
        const cancel = e.target.closest('[data-cancel]');
        if (cancel) {
          const b = list.find((x) => x.id === Number(cancel.dataset.cancel));
          openModal(`<h2>Hủy lượt đặt?</h2>
            <p>${esc(b.court_name)} · ${fmtDateLong(b.date)} · ${esc(b.label)}</p>
            <p><b>${esc(b.cancel_note)}</b></p>
            <div class="actions"><button class="btn danger" data-yes>Hủy lượt này</button><button class="btn ghost" data-close>Giữ lại</button></div>`, {
            async onClick(ev) {
              const yes = ev.target.closest('[data-yes]');
              if (!yes) return;
              const r = await attempt(yes, () => api('POST', `/bookings/${b.id}/cancel`));
              if (!r) return;
              toast(r.status === 'cancelled_late' ? 'Đã hủy (mất tiền cọc do hủy muộn)' : r.refund ? 'Đã hủy, tiền cọc sẽ được hoàn' : 'Đã hủy lượt đặt');
              router();
            },
          });
        }
      };
      view.onsubmit = async (e) => {
        e.preventDefault();
        const form = e.target.closest('[data-review]');
        if (!form) return;
        const body = formData(form);
        const ok = await attempt(form.querySelector('button'), () =>
          api('POST', `/bookings/${form.dataset.review}/review`, { rating: Number(body.rating), comment: body.comment }));
        if (ok) { toast('Cảm ơn bạn đã đánh giá!'); router(); }
      };
    },
  };
})();
