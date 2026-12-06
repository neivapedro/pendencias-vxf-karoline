// Gestos nas linhas de item (toque): deslizar para a direita conclui, para a esquerda abre o status.
import { item, updateItem } from './store.js';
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
      // Segurar o dedo ~0,6 s sobre o título também abre a exclusão
      const me = g;
      me.hold = setTimeout(() => {
        if (g !== me || me.mode) return;
        g = null; haptic(20);
        // o "clique" que vem quando o dedo sai não pode fechar a confirmação que acabou de abrir
        suppressAll = true; setTimeout(() => (suppressAll = false), 700);
        head.dispatchEvent(new CustomEvent('swipe-left'));
      }, 600);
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
