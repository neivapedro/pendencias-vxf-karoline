// Gestos nas linhas de item (toque): deslizar para a direita conclui, para a esquerda abre o status.
import { item, updateItem, isAdmin } from './store.js';
import { STATUS, isInfo } from './model.js';
import { toast, haptic } from './ui.js';
import { quickStatus } from './sheets.js';

const LIMIT = 80;
let g = null, suppress = false, suppressAll = false;

function reset(el) {
  el.classList.add('sw-back');
  el.style.setProperty('--sx', '0px');
  el.classList.remove('sw-r', 'sw-l', 'sw-arm');
  setTimeout(() => el.classList.remove('sw-back', 'sw-on'), 220);
}

export function initSwipe() {
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    if (e.target.closest('input,select,textarea,a') || document.querySelector('.sheet-backdrop')) return;
    const t = e.touches[0];
    const head = e.target.closest('[data-sec-swipe]');
    if (head) {
      g = { el: head, sec: true, x0: t.clientX, y0: t.clientY, dx: 0, mode: null };
      // Segurar o dedo ~0,45 s sobre o título: pega o tópico para mudar de posição
      const me = g;
      me.hold = setTimeout(() => {
        if (g !== me || me.mode) return;
        const list = head.closest('[data-secs]');
        if (!isAdmin()) { g = null; haptic(20); toast('Só administradores mudam a posição dos tópicos.', { type: 'err', ms: 3500 }); return; }
        if (!list || list.dataset.canReorder !== '1') { g = null; haptic(20); toast('Toque em "Tudo" para reorganizar os tópicos.', { ms: 3500 }); return; }
        startDrag(me, list);
      }, 450);
      return;
    }
    const el = e.target.closest('.item[data-open-item]');
    if (!el) return;
    const it = item(el.dataset.openItem);
    if (!it || isInfo(it) || !it.status || it.carried_to) return;
    g = { el, it, x0: t.clientX, y0: t.clientY, dx: 0, mode: null };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    if (g.drag) { e.preventDefault(); g.y = e.touches[0].clientY; moveDrag(); return; }
    const t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (!g.mode) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      clearTimeout(g.hold);
      g.mode = Math.abs(dx) > Math.abs(dy) * (g.sec ? 1.1 : 1.4) ? 'x' : 'y';
      if (g.mode === 'y') { g = null; return; }
      g.el.classList.add('sw-on');
    }
    e.preventDefault();
    let x = dx;
    if (g.sec) x = Math.max(Math.min(x, 16), -140); // tópico: só para a esquerda (excluir)
    else if (x > 0 && g.it.status === 'ok') x = Math.min(x, 24); // já concluído: só um "toque" de resistência
    x = Math.sign(x) * Math.min(Math.abs(x), 140);
    g.dx = x;
    g.el.style.setProperty('--sx', x + 'px');
    g.el.classList.toggle('sw-r', x > 0); g.el.classList.toggle('sw-l', x < 0);
    const arm = Math.abs(x) >= LIMIT;
    if (arm && !g.el.classList.contains('sw-arm')) navigator.vibrate?.(10);
    g.el.classList.toggle('sw-arm', arm);
  }, { passive: false });

  const end = async () => {
    if (!g) return;
    clearTimeout(g.hold);
    if (g.drag) { endDrag(); return; }
    const { el, it, dx, mode, sec } = g; g = null;
    if (mode !== 'x') return;
    suppress = true; setTimeout(() => (suppress = false), 80);
    reset(el);
    if (sec) { if (dx <= -LIMIT) el.dispatchEvent(new CustomEvent('swipe-left')); return; }
    if (dx >= LIMIT && it.status !== 'ok') {
      await updateItem(it.id, { status: 'ok' });
      haptic(18); toast(`Concluído: ${it.title}`, { status: 'ok' });
    } else if (dx <= -LIMIT) quickStatus(it.id);
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
  document.addEventListener('click', (e) => { if (suppressAll) { e.stopPropagation(); e.preventDefault(); return; } if (suppress && e.target.closest('.item,[data-sec-swipe]')) { e.stopPropagation(); e.preventDefault(); } }, true);
}

/* ---------- Arrastar tópicos para mudar de posição ---------- */
// Ao pegar um tópico, todos se recolhem (só os títulos) para caber na tela; os outros abrem espaço enquanto o dedo anda.
function startDrag(me, list) {
  const card = me.el.closest('.card.sec');
  const before = me.el.getBoundingClientRect().top;
  list.classList.add('reordering');
  // mantém o título pego embaixo do dedo depois de recolher os outros
  window.scrollBy(0, me.el.getBoundingClientRect().top - before);
  const cards = [...list.querySelectorAll(':scope > .card.sec')];
  const sy = window.scrollY;
  const pos = cards.map(c => { const r = c.getBoundingClientRect(); return { top: r.top + sy, h: r.height }; });
  const i0 = cards.indexOf(card);
  const step = cards.length > 1 ? Math.abs(pos[1].top - pos[0].top) : pos[i0].h;
  const nums = cards.map(c => c.querySelector('.sec-num'));
  Object.assign(me, { drag: true, list, card, cards, pos, i0, step, t: i0, y: me.y0, sy0: sy, nums, nums0: nums.map(x => x.textContent) });
  card.classList.add('dragging');
  haptic(25);
  const loop = () => {
    if (g !== me) return;
    // perto da borda, a tela rola sozinha
    const top = 90, bot = window.innerHeight - 130;
    const v = me.y < top ? -Math.ceil((top - me.y) / 6) : me.y > bot ? Math.ceil((me.y - bot) / 6) : 0;
    if (v) { window.scrollBy(0, v); moveDrag(); }
    me.raf = requestAnimationFrame(loop);
  };
  me.raf = requestAnimationFrame(loop);
}
function moveDrag() {
  const d = g; if (!d?.drag) return;
  const dy = (d.y + window.scrollY) - (d.y0 + d.sy0);
  d.card.style.transform = `translateY(${dy}px) scale(1.02)`;
  const mid = d.pos[d.i0].top + d.pos[d.i0].h / 2 + dy;
  const others = d.cards.map((c, k) => k).filter(k => k !== d.i0);
  const t = others.filter(k => d.pos[k].top + d.pos[k].h / 2 < mid).length;
  if (t !== d.t) { d.t = t; navigator.vibrate?.(8); }
  others.forEach((k, m) => {
    const shift = k > d.i0 && m < t ? -d.step : k < d.i0 && m >= t ? d.step : 0;
    d.cards[k].style.transform = shift ? `translateY(${shift}px)` : '';
  });
  // números ao vivo: o tópico na mão já mostra a posição em que vai ficar
  const order = others.slice(); order.splice(t, 0, d.i0);
  order.forEach((k, i) => { const el = d.nums[k]; const v = String(i + 1).padStart(2, '0'); if (el.textContent !== v) el.textContent = v; });
}
function endDrag() {
  const d = g; g = null;
  cancelAnimationFrame(d.raf);
  suppressAll = true; setTimeout(() => (suppressAll = false), 400);
  const others = d.cards.filter((c, k) => k !== d.i0);
  const n = Number(d.card.querySelector('[data-sec-swipe]').dataset.secSwipe);
  const beforeEl = others[d.t];
  const before = beforeEl ? Number(beforeEl.querySelector('[data-sec-swipe]').dataset.secSwipe) : null;
  d.cards.forEach(c => { c.style.transform = ''; });
  d.nums.forEach((el, k) => { el.textContent = d.nums0[k]; });
  d.card.classList.remove('dragging');
  d.list.classList.remove('reordering');
  if (d.t !== d.i0) { haptic(15); d.list.dispatchEvent(new CustomEvent('reorder', { detail: { n, before } })); }
  if (window.__renderLater) { window.__renderLater = false; window.dispatchEvent(new Event('rerender')); }
}
