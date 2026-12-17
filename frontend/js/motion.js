// Hiệu ứng chuyển động dùng chung. Chỉ animate transform/opacity;
// người dùng bật "giảm chuyển động" thì nội dung hiện ngay ở trạng thái cuối.
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Số chạy từ 0 đến giá trị cuối, data-pad = số chữ số tối thiểu ("03")
function countUp(el) {
  const to = Number(el.dataset.count);
  const pad = Number(el.dataset.pad || 1);
  const start = performance.now();
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - start) / 800));
    el.textContent = String(Math.round(to * (1 - (1 - k) ** 3))).padStart(pad, '0');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Khi cuộn tới: .reveal nhận lớp "in" (CSS lo phần hiện dần), [data-count] bắt đầu đếm
let revealObserver;
function watchReveal(root) {
  if (revealObserver) revealObserver.disconnect();
  if (reducedMotion()) { $$('.reveal', root).forEach((el) => el.classList.add('in')); return; }
  $$('[data-count]', root).forEach((el) => { el.textContent = '0'.padStart(Number(el.dataset.pad || 1), '0'); });
  revealObserver = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    revealObserver.unobserve(en.target);
    if (en.target.dataset.count) countUp(en.target); else en.target.classList.add('in');
  }), { threshold: 0.15 });
  $$('.reveal, [data-count]', root).forEach((el) => revealObserver.observe(el));
}

// Lọc thẻ mượt (FLIP): thẻ bị loại mờ đi, thẻ còn lại trượt về chỗ mới, thẻ mới hiện dần
let filterSeq = 0;
async function filterCards(cards, keep) {
  const seq = ++filterSeq;
  if (reducedMotion()) { cards.forEach((c) => { c.hidden = !keep(c); }); return; }
  const opts = { duration: 350, easing: 'ease-out' };
  const leaving = cards.filter((c) => !c.hidden && !keep(c));
  await Promise.all(leaving.map((c) => c.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }],
    { duration: 200, easing: 'ease-out' }).finished.catch(() => {})));
  if (seq !== filterSeq) return; // đã bấm tab khác trong lúc chờ
  const before = new Map(cards.filter((c) => !c.hidden).map((c) => [c, c.getBoundingClientRect()]));
  cards.forEach((c) => { c.hidden = !keep(c); });
  cards.filter((c) => !c.hidden).forEach((c) => {
    const old = before.get(c);
    if (!old) { c.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], opts); return; }
    const now = c.getBoundingClientRect();
    if (old.left !== now.left || old.top !== now.top) {
      c.animate([{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)` }, { transform: 'none' }], opts);
    }
  });
}

// Parallax: mặt sân trôi chậm hơn phần chữ khi cuộn trang
let parallaxQueued = false;
window.addEventListener('scroll', () => {
  if (parallaxQueued) return;
  parallaxQueued = true;
  requestAnimationFrame(() => {
    parallaxQueued = false;
    const scene = $('.scene');
    if (!scene) return;
    const out = scrollY > scene.offsetHeight;
    scene.classList.toggle('paused', out); // ra khỏi màn hình thì ngừng chạy nền
    if (!out && !reducedMotion()) scene.style.transform = `translateY(${scrollY * 0.3}px)`;
  });
}, { passive: true });

// Gạch chân vàng của menu trượt theo mục đang rê chuột, rời chuột thì về mục hiện tại
function initNavLine(nav) {
  const move = (a) => {
    const line = $('.nav-line', nav);
    if (!line) return;
    line.style.opacity = a ? 1 : 0;
    if (a) line.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop + a.offsetHeight - 3}px) scaleX(${a.offsetWidth / 100})`;
  };
  const rest = () => move($('a[aria-current="page"]', nav));
  const follow = (e) => { const a = e.target.closest('a:not(.btn)'); if (a) move(a); };
  nav.addEventListener('mouseover', follow);
  nav.addEventListener('focusin', follow);
  nav.addEventListener('mouseleave', rest);
  nav.addEventListener('focusout', rest);
  window.addEventListener('resize', rest);
  document.fonts.ready.then(rest);
  return rest;
}
