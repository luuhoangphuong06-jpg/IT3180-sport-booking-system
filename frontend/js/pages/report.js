// Báo cáo doanh thu (chủ sân): ô tổng hợp, biểu đồ cột chồng theo kỳ, bảng số liệu
(() => {
  // Thứ tự màu cố định (đã kiểm tra mù màu): cọc, thu tại quầy, cọc bị mất
  const SERIES = [
    ['deposits', 'Tiền cọc', '#257de0'],
    ['counter', 'Thu tại quầy', '#f47230'],
    ['forfeited', 'Cọc bị mất', '#00b894'],
  ];
  let state = null;

  const periodLabel = (p, group) => {
    if (group === 'month') return `Th${p.slice(5, 7)}/${p.slice(0, 4)}`;
    if (group === 'week') return `Tuần ${fmtDate(p).slice(0, 5)}`;
    return fmtDate(p).slice(0, 5);
  };
  const short = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr` : `${Math.round(n / 1000)}k`);

  function chartHtml(periods, group) {
    if (!periods.length) return '<p class="empty">Không có doanh thu trong khoảng này.</p>';
    const max = Math.max(...periods.map((p) => p.total), 1);
    const step = Math.pow(10, Math.floor(Math.log10(max)));
    const top = Math.ceil(max / step) * step;
    // Biểu đồ giãn theo chiều rộng khung; nhiều kỳ quá thì cuộn ngang
    const H = 220; const padL = 52; const padB = 28;
    const avail = Math.max(320, ($('#report') ? $('#report').clientWidth : 800) - 40);
    const slotW = Math.max(22, (avail - padL - 10) / periods.length);
    const gap = Math.min(24, Math.max(6, slotW * 0.3));
    const bw = Math.min(64, slotW - gap);
    const W = Math.max(avail, padL + periods.length * slotW + 10);
    const labelEvery = Math.max(1, Math.ceil(68 / slotW)); // nhãn trục X không chồng nhau
    const y = (v) => 8 + (H - 8) * (1 - v / top);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
    let bars = '';
    periods.forEach((p, i) => {
      const x = padL + i * slotW + (slotW - bw) / 2;
      let base = 0;
      const segs = SERIES.filter(([k]) => p[k] > 0);
      segs.forEach(([k, , color], j) => {
        const y0 = y(base); const y1 = y(base + p[k]);
        const isTop = j === segs.length - 1;
        const h = Math.max(isTop ? 4 : 1, y0 - y1 - (j > 0 ? 2 : 0)); // khe 2px giữa các phần
        bars += isTop
          ? `<path d="M${x},${y0 - (j > 0 ? 2 : 0)} v${-(h - 4)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${h - 4} z" fill="${color}"/>`
          : `<rect x="${x}" y="${y0 - h - (j > 0 ? 2 : 0)}" width="${bw}" height="${h}" fill="${color}"/>`;
        base += p[k];
      });
      bars += `<rect class="hit" data-i="${i}" x="${padL + i * slotW}" y="0" width="${slotW}" height="${H}" fill="transparent"/>`;
      if (i % labelEvery === 0)
        bars += `<text x="${x + bw / 2}" y="${H + 18}" text-anchor="middle">${esc(periodLabel(p.period, group))}</text>`;
    });
    return `
      <div class="key">${SERIES.map(([, name, c]) => `<span><i style="background:${c}"></i>${name}</span>`).join('')}</div>
      <div style="position:relative">
        <svg width="${W}" height="${H + padB}" role="img" aria-label="Biểu đồ doanh thu theo kỳ">
          ${ticks.map((v) => `<line x1="${padL - 4}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e7ece8"/>
            <text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${v ? short(v) : '0'}</text>`).join('')}
          ${bars}
        </svg>
        <div id="tip" class="panel" style="position:absolute;display:none;pointer-events:none;padding:.5rem .7rem;font-size:.85rem;white-space:nowrap"></div>
      </div>`;
  }

  async function load() {
    const { from, to, group } = state;
    const r = await api('GET', `/admin/reports/revenue?from=${from}&to=${to}&group=${group}`);
    state.data = r;
    const t = r.totals;
    $('#report').innerHTML = `
      <div class="tiles">
        <div class="tile main"><div class="label">Tổng doanh thu</div><div class="value">${money(t.total)}</div></div>
        <div class="tile"><div class="label">Tiền cọc</div><div class="value">${money(t.deposits)}</div></div>
        <div class="tile"><div class="label">Thu tại quầy</div><div class="value">${money(t.counter)}</div></div>
        <div class="tile"><div class="label">Cọc bị mất (hủy muộn)</div><div class="value">${money(t.forfeited)}</div></div>
        <div class="tile"><div class="label">Số lượt có thu</div><div class="value">${t.bookings}</div></div>
      </div>
      <div class="chart">${chartHtml(r.periods, group)}</div>
      <h2>Chi tiết theo kỳ</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Kỳ</th><th class="num">Lượt</th><th class="num">Tiền cọc</th><th class="num">Thu tại quầy</th><th class="num">Cọc bị mất</th><th class="num">Tổng</th></tr></thead>
        <tbody>${r.periods.map((p) => `<tr><td>${esc(periodLabel(p.period, group))}</td><td class="num">${p.bookings}</td>
          <td class="num">${money(p.deposits)}</td><td class="num">${money(p.counter)}</td><td class="num">${money(p.forfeited)}</td>
          <td class="num"><b>${money(p.total)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Không có dữ liệu</td></tr>'}</tbody>
      </table></div>
      <h2>Theo sân</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Sân</th><th class="num">Lượt</th><th class="num">Doanh thu</th></tr></thead>
        <tbody>${r.by_court.map((c) => `<tr><td>${esc(c.court_name)}</td><td class="num">${c.bookings}</td><td class="num">${money(c.total)}</td></tr>`).join('')
          || '<tr><td colspan="3" class="empty">Không có dữ liệu</td></tr>'}</tbody>
      </table></div>`;
  }

  Pages.report = {
    roles: ['owner'],
    async render() {
      const today = todayVN();
      state = state || { from: today.slice(0, 8) + '01', to: today, group: 'day' };
      view.innerHTML = `
        <h1>Doanh thu</h1>
        <p class="sub">Tính theo ngày chơi. Lượt đã hủy và được hoàn cọc không tính vào doanh thu.</p>
        <form class="toolbar" id="filter">
          <label class="field">Từ ngày<input type="date" name="from" value="${state.from}" required></label>
          <label class="field">Đến ngày<input type="date" name="to" value="${state.to}" required></label>
          <label class="field">Nhóm theo<select name="group">
            ${[['day', 'Ngày'], ['week', 'Tuần'], ['month', 'Tháng']].map(([v, l]) => `<option value="${v}" ${v === state.group ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
          <div class="chips" style="margin:0">
            <button type="button" class="chip" data-range="7">7 ngày</button>
            <button type="button" class="chip" data-range="30">30 ngày</button>
            <button type="button" class="chip" data-range="month">Tháng này</button>
          </div>
        </form>
        <div id="report"><p class="loading">Đang tải…</p></div>`;
      await load();

      const apply = () => attempt(null, load);
      view.onchange = (e) => {
        const f = e.target.form;
        if (!f || f.id !== 'filter') return;
        Object.assign(state, formData(f));
        apply();
      };
      view.onsubmit = (e) => e.preventDefault();
      view.onclick = (e) => {
        const btn = e.target.closest('[data-range]');
        if (!btn) return;
        const v = btn.dataset.range;
        state.to = todayVN();
        state.from = v === 'month' ? state.to.slice(0, 8) + '01' : addDays(state.to, -(Number(v) - 1));
        $('#filter [name=from]').value = state.from;
        $('#filter [name=to]').value = state.to;
        apply();
      };
      // Tooltip khi rê chuột / chạm vào cột
      view.onmousemove = (e) => {
        const tip = $('#tip');
        if (!tip) return;
        const hit = e.target.closest('.hit');
        if (!hit) { tip.style.display = 'none'; return; }
        const p = state.data.periods[Number(hit.dataset.i)];
        tip.innerHTML = `<b>${esc(periodLabel(p.period, state.group))}</b><br>${SERIES.map(([k, name, c]) =>
          `<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${c};margin-right:4px"></i>${name}: ${money(p[k])}`).join('<br>')}<br><b>Tổng: ${money(p.total)}</b>`;
        const box = tip.parentElement.getBoundingClientRect();
        tip.style.display = 'block';
        tip.style.left = `${Math.min(e.clientX - box.left + 12, box.width - tip.offsetWidth)}px`;
        tip.style.top = `${e.clientY - box.top - 10}px`;
      };
    },
  };
})();
