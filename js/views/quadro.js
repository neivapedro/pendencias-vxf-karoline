// Quadro (Kanban) do cliente: uma coluna por status, arrastar e soltar para mudar.
import { esc, fmtDM } from '../util.js';
import { STATUS, isInfo, sectionTitle, sectionNum } from '../model.js';
import { monthItems, sectionDef, updateItem, secNum } from '../store.js';
import { avatar, dueTag, ageTag, statusChip, toast, haptic, ico } from '../ui.js';

const COLS = ['pend', 'nao', 'prod', 'aprov', 'cli', 'ok'];

export function renderQuadro(clientId, ym) {
  const items = monthItems(clientId, ym).filter(i => !isInfo(i) && i.status && !i.carried_to);
  const cols = COLS.map(k => {
    const list = items.filter(i => i.status === k).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9') || a.section - b.section);
    return `<section class="kcol" data-col="${k}" style="--sc:${STATUS[k].color}">
      <header class="kcol-h">${statusChip(k, 18)}<b>${STATUS[k].label}</b><span class="count">${list.length}</span></header>
      <div class="kcol-body">${list.map(card).join('') || '<div class="kempty">Solte aqui</div>'}</div>
    </section>`;
  }).join('');
  return `<div class="kboard-hint muted small">Arraste um cartão (no celular, segure antes) para mudar o status.</div><div class="kboard">${cols}</div>`;
}

function card(it) {
  const sub = [dueTag(it), ageTag(it), it.post_date ? `<span class="meta-i">${ico('phone', 12)}${fmtDM(it.post_date)}</span>` : '', it.carried_from ? '<span class="tag carry">mês anterior</span>' : ''].filter(Boolean).join('');
  return `<article class="kcard" data-kid="${it.id}" data-open-item="${it.id}" tabindex="0">
    <div class="kcard-sec">${secNum(it.client_id, it.section)} · ${esc(sectionTitle(sectionDef(it.section), it.ym))}</div>
    <div class="kcard-t">${esc(it.title)}</div>
    ${sub || it.assignee_id ? `<div class="kcard-f"><div class="sub">${sub}</div>${it.assignee_id ? avatar(it.assignee_id, { text: 'Responsável' }) : ''}</div>` : ''}
  </article>`;
}

export function mountQuadro(root) {
  const board = root.querySelector('.kboard'); if (!board) return;
  let drag = null, timer = null, suppressClick = false;

  const start = (e, el) => {
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.classList.add('kghost'); ghost.style.width = r.width + 'px';
    document.body.appendChild(ghost);
    el.classList.add('dragging');
    drag = { el, ghost, dx: e.clientX - r.left, dy: e.clientY - r.top, over: null };
    move(e);
    navigator.vibrate?.(15);
  };
  const move = (e) => {
    if (!drag) return;
    drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px, ${e.clientY - drag.dy}px) rotate(2deg)`;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.kcol');
    if (under !== drag.over) { drag.over?.classList.remove('over'); under?.classList.add('over'); drag.over = under; }
    const br = board.getBoundingClientRect();
    if (e.clientX > br.right - 40) board.scrollLeft += 14; else if (e.clientX < br.left + 40) board.scrollLeft -= 14;
  };
  const end = async () => {
    clearTimeout(timer); timer = null;
    if (!drag) return;
    const { el, ghost, over } = drag; drag = null;
    ghost.remove(); el.classList.remove('dragging'); over?.classList.remove('over');
    suppressClick = true; setTimeout(() => (suppressClick = false), 50);
    const to = over?.dataset.col, id = el.dataset.kid;
    if (to && to !== el.closest('.kcol').dataset.col) {
      await updateItem(id, { status: to });
      haptic(15); toast(STATUS[to].label, { status: to });
    }
  };

  board.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.kcard'); if (!el || e.target.closest('[data-pop-person]')) return;
    const x0 = e.clientX, y0 = e.clientY;
    if (e.pointerType === 'mouse') {
      const onMove = (ev) => { if (!drag && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) start(ev, el); move(ev); };
      const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); end(); };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    } else {
      // Toque: segurar 250 ms para começar a arrastar (rolar continua funcionando)
      timer = setTimeout(() => start({ clientX: x0, clientY: y0 }, el), 250);
      const cancel = (ev) => { if (!drag && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { clearTimeout(timer); timer = null; } };
      const onMove = (ev) => { cancel(ev); move(ev); };
      const onUp = () => { el.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); end(); };
      el.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    }
  });
  // Enquanto arrasta no toque, a página não rola
  board.addEventListener('touchmove', (e) => { if (drag) { e.preventDefault(); const t = e.touches[0]; move({ clientX: t.clientX, clientY: t.clientY }); } }, { passive: false });
  board.addEventListener('click', (e) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);
  board.addEventListener('contextmenu', (e) => { if (e.target.closest('.kcard')) e.preventDefault(); });
}
