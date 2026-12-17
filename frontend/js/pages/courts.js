// Trang chủ: giới thiệu, danh sách sân (lọc theo loại), bảng giá giờ thường / giờ vàng, quy trình
(() => {
  // Thông tin của sân. Mục nào để trống thì không hiện trên trang.
  const SITE = {
    address: '',
    hotline: '',
    email: '',
    ribbon: 'Giờ vàng từ 16:30', // chữ trên dải băng chéo ở góc thẻ sân
  };
  const SECTIONS = ['gioi-thieu', 'san', 'bang-gia', 'quy-trinh'];
  let filterType = '';
  let introPlayed = false; // đoạn mở màn chỉ chạy 1 lần mỗi khi tải trang

  // BR-01: mở cửa 06:00 – 22:30
  const isOpen = () => {
    const minute = Math.floor(nowVN() / 60000) % 1440;
    return minute >= 360 && minute < 1350;
  };

  // Tách tiêu đề thành từng chữ cái để hiện lần lượt, giữ nguyên từng từ khi xuống dòng
  function splitTitle(text) {
    let i = 0;
    return text.split(' ').map((word) => `<span class="word">${[...word].map((ch) =>
      `<span class="ch" style="--i:${i++}">${esc(ch)}</span>`).join('')}</span>`).join(' ');
  }

  const lamp = (pos) => `<div class="lamp lamp-${pos}"><div class="lamp-flick">
      <div class="beam"></div><div class="halo"></div></div>
      <svg class="tower" viewBox="0 0 120 400" aria-hidden="true"><path class="pole" d="M54 84h12l5 316H49z"/>
        <rect class="panel-back" x="6" y="8" width="108" height="76" rx="3"/>
        <g class="bulbs">${Array.from({ length: 12 }, (_, i) => `<circle cx="${21 + (i % 4) * 26}" cy="${22 + Math.floor(i / 4) * 24}" r="9"/>`).join('')}</g></svg></div>`;

  const sceneHtml = () => `
    <div class="scene" aria-hidden="true">
      <div class="stand"></div>
      ${lamp('far-l')}${lamp('far-r')}
      <div class="ground"><div class="plane">
        <svg viewBox="0 0 2800 470"><g>
          <rect x="560" y="14" width="1680" height="700"/><path d="M1400 14V470"/><circle cx="1400" cy="330" r="150"/>
          <path d="M560 120H800V470M2240 120H2000V470"/></g></svg></div></div>
      <div class="mist mist-a"></div><div class="mist mist-b"></div>
      <div class="roller"><i class="ball-shadow"></i><div class="ball"><img src="img/ball.svg" alt=""></div></div>
      ${lamp('near-l')}${lamp('near-r')}
      <div class="fly"><i class="fly-shadow"></i><div class="fly-body"><i class="trail"></i><i class="trail"></i><i class="trail"></i>
        <div class="ball"><img src="img/ball.svg" alt=""></div></div></div>
      <div class="vignette"></div>
    </div>`;

  function cardHtml(c, i) {
    const chosen = String(c.id) === sessionStorage.getItem('lastCourt');
    return `<a class="court-card reveal${chosen ? ' chosen' : ''}" style="--i:${i}" href="#/court/${c.id}" data-court="${c.id}" data-kind="${esc(c.type)}">
      <span class="court-pic">${courtArt(c.type)}${SITE.ribbon ? `<span class="ribbon">${esc(SITE.ribbon)}</span>` : ''}</span>
      <span class="court-info">
        <span class="type">${esc(c.type_name)}${chosen ? ' · vừa xem' : ''}</span>
        <span class="name">${esc(c.name)}</span>
        <span class="rating">${c.review_count ? `<span class="stars" aria-hidden="true">★</span> ${c.avg_rating} (${c.review_count} đánh giá)` : 'Chưa có đánh giá'}</span>
        <span class="price">Từ <b>${money(c.normal_price)}</b>/ca</span>
      </span>
      <span class="go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></span>
    </a>`;
  }

  const contact = () => [SITE.address, SITE.hotline && `Hotline: ${SITE.hotline}`, SITE.email].filter(Boolean).map(esc);

  Pages.courts = {
    // Đang ở sẵn trang chủ thì chỉ cuộn tới phần cần xem, không vẽ lại trang
    scrollTo(section) {
      if (!$('.home')) return false;
      const behavior = reducedMotion() ? 'auto' : 'smooth';
      const target = SECTIONS.includes(section) && document.getElementById(section);
      if (target) target.scrollIntoView({ behavior }); else window.scrollTo({ top: 0, behavior });
      return true;
    },

    async render([section]) {
      const [courts, types] = await Promise.all([api('GET', '/courts'), api('GET', '/court-types')]);
      const intro = !introPlayed && !section;
      introPlayed = true;
      const kinds = types.filter((t) => courts.some((c) => c.type === t.code));
      if (!kinds.some((t) => t.code === filterType)) filterType = '';
      const open = isOpen();

      view.innerHTML = `<div class="home${intro ? ' intro' : ''}">
        <section class="hero">
          ${sceneHtml()}
          <div class="inner hero-text">
            <p class="open-now${open ? ' on' : ''}">${open ? 'Đang mở cửa' : 'Đang đóng cửa'} · 06:00 – 22:30 hằng ngày</p>
            <h1 aria-label="Đặt sân & ra sân"><span aria-hidden="true">${splitTitle('ĐẶT SÂN & RA SÂN')}</span></h1>
            <p class="hero-sub">Bóng đá mini, cầu lông, tennis. Xem ca trống và giữ chỗ online, khỏi gọi điện.</p>
            <a class="btn btn-shine" href="#/san">Đặt sân ngay</a>
          </div>
          <ol class="inner steps">
            <li><b>1</b><div><h2>Chọn sân</h2><p>Xem từng sân kèm giá và đánh giá của người đã chơi.</p></div></li>
            <li><b>2</b><div><h2>Đặt giờ</h2><p>Chọn ca 90 phút còn trống trong 7 ngày tới.</p></div></li>
            <li><b>3</b><div><h2>Ra sân</h2><p>Đến đúng giờ, trả phần còn lại tại quầy và bắt đầu trận đấu.</p></div></li>
          </ol>
        </section>

        <section class="about" id="gioi-thieu"><div class="inner">
          <div class="reveal">
            <h2>Chất lượng & đam mê trong từng trận đấu</h2>
            <p>Một cụm sân cho cả ba môn. Lịch trống cập nhật trực tiếp, nên ca bạn giữ được là ca của bạn, không lo trùng lịch.</p>
            <ul class="ticks"><li>Giá niêm yết rõ ràng</li><li>Giữ chỗ với 30% tiền cọc</li><li>Hủy trước 24 giờ được hoàn cọc</li></ul>
            <a class="btn dark" href="#/bang-gia">Xem bảng giá</a>
          </div>
          <div class="about-pic reveal">${courtArt('football')}
            <p class="count-box"><b data-count="${courts.length}">${courts.length}</b> sân thi đấu</p></div>
        </div></section>

        <section class="courts-band" id="san"><div class="inner">
          <div class="band-head reveal"><h2>Chọn sân phù hợp</h2>
            <div class="tabs" role="group" aria-label="Lọc loại sân">
              ${[{ code: '', name: 'Tất cả' }, ...kinds].map((t) =>
                `<button data-type="${esc(t.code)}" aria-pressed="${t.code === filterType}">${esc(t.name)}</button>`).join('')}
            </div></div>
          <div class="cards">${courts.map(cardHtml).join('') || '<p>Hiện chưa có sân nào mở đặt.</p>'}</div>
        </div></section>

        <section class="pricing" id="bang-gia"><div class="inner reveal">
          <div><h2>Bảng giá mỗi ca</h2><p>Giờ vàng là các ca bắt đầu từ 16:30 và cả ngày thứ 7, chủ nhật. Giá được chốt lúc bạn đặt.</p></div>
          <table><thead><tr><th>Loại sân</th><th class="num">Giờ thường</th><th class="num">Giờ vàng</th></tr></thead>
            <tbody>${types.map((t) => `<tr><td>${esc(t.name)}</td><td class="num">${money(t.normal_price)}</td><td class="num gold">${money(t.gold_price)}</td></tr>`).join('')}</tbody></table>
        </div></section>

        <section class="process" id="quy-trinh"><div class="inner">
          <h2 class="reveal">Quy trình đặt sân</h2>
          <ol class="reveal">
            <li><span class="num-big" data-count="1" data-pad="2">01</span><h3>Giữ chỗ online</h3><p>Đăng nhập, chọn sân và ca còn trống. Chỗ được giữ ngay khi bạn bấm đặt.</p></li>
            <li><span class="num-big" data-count="2" data-pad="2">02</span><h3>Đặt cọc 30%</h3><p>Cọc trong 30 phút để giữ sân. Quá hạn, lượt đặt tự hủy để nhường người khác.</p></li>
            <li><span class="num-big" data-count="3" data-pad="2">03</span><h3>Ra sân thi đấu</h3><p>Trả phần còn lại bằng tiền mặt tại quầy. Chơi xong, bạn có thể đánh giá sân.</p></li>
          </ol>
        </div></section>

        <footer class="foot"><div class="inner">
          <strong>Sân Xanh</strong>
          <p>${contact().join(' · ') || 'Mở cửa 06:00 – 22:30 hằng ngày'}<br><small>Trang thử nghiệm cho môn học, việc đặt cọc chỉ là hình thức.</small></p>
          <a class="btn btn-shine" href="#/san">Đặt sân ngay</a>
        </div></footer>
      </div>`;

      const grid = $('.cards');
      const cards = $$('.court-card', grid);
      const keep = (c) => !filterType || c.dataset.kind === filterType;
      cards.forEach((c) => { c.hidden = !keep(c); });
      watchReveal(view);

      view.onclick = (e) => {
        const card = e.target.closest('[data-court]');
        if (card) { sessionStorage.setItem('lastCourt', card.dataset.court); return; }
        const tab = e.target.closest('[data-type]');
        if (!tab || tab.dataset.type === filterType) return;
        filterType = tab.dataset.type;
        $$('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b === tab)));
        grid.classList.add('settled'); // đã hiện xong, không chạy lại hiệu ứng xuất hiện
        filterCards(cards, keep);
      };
      const target = section && document.getElementById(section);
      if (target) target.scrollIntoView();
    },
  };
})();
