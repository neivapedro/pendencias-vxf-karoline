// Componentes visuais reutilizáveis.
import { esc, fmtDM, fmtDateTime, relDay, ymName } from './util.js';
import { STATUS, STATUS_INK, statusIcon, dueState, daysOpen, isOpen, isInfo, sectionTitle } from './model.js';
import { state, person, client, sectionDef, waitingDays, itemComments } from './store.js';

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICON = {
  today: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  clients: svg('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'),
  calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  log: svg('<path d="M4 6h16M4 12h10M4 18h13"/>'),
  report: svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 17v-3M13 17v-5M16 17v-2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  chevL: svg('<path d="m15 18-6-6 6-6"/>'),
  chevR: svg('<path d="m9 18 6-6-6-6"/>'),
  chevD: svg('<path d="m6 9 6 6 6-6"/>'),
  back: svg('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  pdf: svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>'),
  whats: svg('<path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z"/>'),
  copy: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  import: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
  next: svg('<path d="M5 12h14M13 5l7 7-7 7"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>'),
  link: svg('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
  comment: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  send: svg('<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>'),
};

export const logoSVG = (size = 30) => `<svg class="brand-logo" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0A46C"/><stop offset="1" stop-color="#9A5E28"/></linearGradient></defs>
  <rect width="64" height="64" rx="16" fill="#2A221D"/>
  <path d="M14 20h22M14 32h16M14 44h20" stroke="#5A4A3E" stroke-width="5" stroke-linecap="round"/>
  <circle cx="45" cy="20" r="5" fill="#22C55E"/><circle cx="45" cy="32" r="5" fill="#F97316"/><circle cx="45" cy="44" r="5" fill="url(#lg)"/>
</svg>`;

/* ---------- Pessoas ---------- */
// Miolo da bolinha: foto da pessoa, ou as iniciais quando não tem foto
export const avInner = (p) => p?.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(p?.initials || p?.name?.[0] || '–');
export const avSpan = (p, cls = '') => `<span class="av ${cls} ${p?.photo ? 'ph' : ''}" style="--pc:${p?.color || 'var(--faint)'}">${avInner(p)}</span>`;

export function avatar(id, { size = '', text = '', at = '' } = {}) {
  const p = person(id);
  if (!p) return '';
  return `<button class="av ${size} ${p.photo ? 'ph' : ''}" style="--pc:${p.color}" data-pop-person="${p.id}" data-pop-text="${esc(text)}" data-pop-at="${esc(at)}" aria-label="${esc(p.name)}">${avInner(p)}</button>`;
}

/* ---------- Cliente: logo ou inicial ---------- */
export function clientBadge(c, size = 40) {
  if (!c) return '';
  const st = `--c:${c.color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;border-radius:${Math.round(size * 0.3)}px`;
  return c.logo ? `<img class="client-badge logo" src="${esc(c.logo)}" alt="" style="${st}">` : `<span class="client-badge" style="${st}">${esc(c.name[0])}</span>`;
}

// Reduz a imagem escolhida para um quadrado de 160px (fica leve para salvar junto do cliente)
export function imageToDataURL(file, size = 160) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      const ctx = cv.getContext('2d');
      const m = Math.min(img.width, img.height);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(cv.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Imagem inválida'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- Enquadrar foto (mover e dar zoom, como no WhatsApp) ---------- */
// Abre a imagem numa tela cheia; a pessoa arrasta e dá zoom. Devolve a imagem recortada (data URL) ou null se cancelar.
export function cropImage(file, { size = 256, round = true, title = 'Enquadrar foto' } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagem inválida')); };
    img.onload = () => {
      const W = img.naturalWidth, H = img.naturalHeight;
      const V = Math.min(window.innerWidth - 40, window.innerHeight - 260, 380);
      const min = Math.max(V / W, V / H), max = min * 5;
      let s = min, x = (V - W * s) / 2, y = (V - H * s) / 2;
      const ov = document.createElement('div');
      ov.className = 'crop-ov';
      ov.innerHTML = `<div class="crop-top"><b>${esc(title)}</b><span>Arraste para posicionar · use dois dedos ou a barra para o zoom</span></div>
        <div class="crop-stage ${round ? 'round' : ''}" style="width:${V}px;height:${V}px" data-stage><img src="${url}" alt="" draggable="false" data-img><i class="crop-mask"></i></div>
        <div class="crop-zoom"><span>−</span><input type="range" min="0" max="1000" value="0" data-zoom aria-label="Zoom"><span>＋</span></div>
        <div class="crop-actions"><button class="btn" data-cancel>Cancelar</button><button class="btn primary" data-ok>Usar foto</button></div>`;
      document.body.appendChild(ov);
      const im = ov.querySelector('[data-img]'), stage = ov.querySelector('[data-stage]'), zoom = ov.querySelector('[data-zoom]');
      im.style.width = W + 'px'; im.style.height = H + 'px';
      const clamp = () => { x = Math.min(0, Math.max(V - W * s, x)); y = Math.min(0, Math.max(V - H * s, y)); };
      const draw = () => { clamp(); im.style.transform = `translate(${x}px, ${y}px) scale(${s})`; zoom.value = Math.round((s - min) / (max - min) * 1000); };
      const zoomAt = (ns, cx, cy) => { ns = Math.min(max, Math.max(min, ns)); x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; draw(); };
      draw();
      // Arrastar e pinçar
      const pts = new Map(); let last = null;
      const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const pinch = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
      stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); last = pts.size === 2 ? pinch() : null; });
      stage.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId), cur = local(e); pts.set(e.pointerId, cur);
        if (pts.size === 1) { x += cur.x - prev.x; y += cur.y - prev.y; draw(); }
        else if (pts.size === 2) { const p = pinch(); if (last) { x += p.cx - last.cx; y += p.cy - last.cy; zoomAt(s * p.d / last.d, p.cx, p.cy); } last = p; }
      });
      const up = (e) => { pts.delete(e.pointerId); last = pts.size === 2 ? pinch() : null; };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
      stage.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); zoomAt(s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), p.x, p.y); }, { passive: false });
      zoom.addEventListener('input', () => zoomAt(min + (max - min) * zoom.value / 1000, V / 2, V / 2));
      const close = (val) => { ov.remove(); URL.revokeObjectURL(url); resolve(val); };
      ov.querySelector('[data-cancel]').onclick = () => close(null);
      ov.querySelector('[data-ok]').onclick = () => {
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, -x / s, -y / s, V / s, V / s, 0, 0, size, size);
        close(cv.toDataURL('image/jpeg', 0.85));
      };
    };
    img.src = url;
  });
}

/* ---------- Status ---------- */
export function statusDot(it, attrs = '') {
  if (isInfo(it)) return `<span class="st info" ${attrs}></span>`;
  const s = STATUS[it.status] || STATUS.nao;
  return `<button class="st ${s.key}" style="--sc:${s.color}" title="${s.label}" aria-label="Status: ${s.label}" ${attrs}>${statusIcon(s.key)}</button>`;
}

export function dueTag(it) {
  if (isInfo(it) || !isOpen(it)) return '';
  const d = dueState(it);
  if (d === 'none') return it.no_due ? '' : '';
  if (d === 'overdue') return `<span class="tag overdue">Atrasado · ${fmtDM(it.due_date)}</span>`;
  if (d === 'today') return `<span class="tag today">Vence hoje</span>`;
  if (d === 'soon') return `<span class="tag soon">Vence ${relDay(it.due_date)}</span>`;
  return `<span class="tag">Prazo ${fmtDM(it.due_date)}</span>`;
}

export function ageTag(it) {
  if (!isOpen(it) || it.status === 'nao') return '';
  const n = daysOpen(it);
  if (it.status === 'cli' && n >= waitingDays()) return `<span class="tag wait">Aguardando cliente há ${n} dias</span>`;
  if (n < 1) return '';
  return `<span class="faint">aberto há ${n} ${n === 1 ? 'dia' : 'dias'}</span>`;
}

export function infoValue(it) {
  if (!it.value) return '<span class="faint">não informado</span>';
  if (it.input_type === 'date') return `<span class="info-val">${fmtDM(it.value)}/${it.value.slice(0, 4)}</span>`;
  return `<span class="info-val">${esc(it.value)}</span>`;
}

/* ---------- Linha de item ---------- */
export function itemRow(it, { showClient = false, showSection = false } = {}) {
  const c = client(it.client_id);
  const sub = [];
  if (isInfo(it)) sub.push(infoValue(it));
  if (it.record_date) sub.push(`<span>🎬 grava ${fmtDM(it.record_date)}</span>`);
  if (it.post_date) sub.push(`<span>📲 posta ${fmtDM(it.post_date)}</span>`);
  const due = dueTag(it); if (due) sub.push(due);
  const age = ageTag(it); if (age) sub.push(age);
  if (it.carried_from) sub.push(`<span class="tag carry">veio de ${ymName(it.carried_from)}</span>`);
  if (it.carried_to) sub.push(`<span class="tag">passou para ${ymName(it.carried_to)}</span>`);
  if (it.notes && !showClient) sub.push(`<span class="ellipsis" style="max-width:100%">${esc(it.notes)}</span>`);
  const nComments = itemComments(it.id).length;
  const ctx = showClient ? `<div class="ctx"><i style="background:${c?.color}"></i>${esc(c?.name || '')}${showSection ? ` · ${esc(sectionTitle(sectionDef(it.section), it.ym))}` : ''}</div>` : '';
  return `<div class="item ${it.status === 'ok' ? 'done' : ''}" role="button" tabindex="0" data-open-item="${it.id}">
    ${statusDot(it, `data-quick-status="${it.id}"`).replace('class="st ', `class="st ${state.lastPop === it.id ? 'pop ' : ''}`)}
    <div class="body">${ctx}<div class="title">${esc(it.title)}</div>${sub.length ? `<div class="sub">${sub.join('')}</div>` : ''}</div>
    <div class="right">${nComments ? `<span class="faint small row" style="gap:3px">${ICON.comment.replace('<svg', '<svg width="14" height="14"')}${nComments}</span>` : ''}${it.assignee_id ? avatar(it.assignee_id, { text: 'Responsável' }) : ''}</div>
  </div>`;
}

export const statusChip = (k, size = 18) => `<span class="st mini ${k}" style="--sc:${STATUS[k].color}">${statusIcon(k, size * 0.6)}</span>`;

export function stackBar(counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return `<div class="stackbar">${['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'].map(k => counts[k] ? `<span style="width:${counts[k] / total * 100}%;background:${STATUS[k].color}"></span>` : '').join('')}</div>`;
}
export function legend(counts) {
  return `<div class="legend">${['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'].filter(k => counts[k]).map(k => `<span class="row" style="gap:5px">${statusChip(k, 14)}${STATUS[k].short} ${counts[k]}</span>`).join('')}</div>`;
}

export const healthLabel = { green: 'Em dia', yellow: 'Atenção', red: 'Atrasos' };
export const healthBadge = (h) => `<span class="health ${h}"><i></i>${healthLabel[h]}</span>`;

export const empty = (emoji, text) => `<div class="empty"><div class="big">${emoji}</div>${text}</div>`;

/* ---------- Toast e popover ---------- */
let toastTimer;
export function toast(msg, ms = 2400) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), ms);
}

export function showPersonPop(btn) {
  document.querySelector('.pop')?.remove();
  const p = person(btn.dataset.popPerson); if (!p) return;
  const el = document.createElement('div');
  el.className = 'pop';
  const text = btn.dataset.popText, at = btn.dataset.popAt;
  el.innerHTML = `${p.photo ? `<img class="pop-ph" src="${esc(p.photo)}" alt="">` : ''}<b>${esc(p.name)}</b>${text ? esc(text) : ''}${at ? `<div style="opacity:.75">${fmtDateTime(at)}</div>` : ''}`;
  document.body.appendChild(el);
  const r = btn.getBoundingClientRect();
  const w = el.offsetWidth;
  el.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  el.style.top = (r.top > 90 ? r.top - el.offsetHeight - 8 : r.bottom + 8) + 'px';
  setTimeout(() => document.addEventListener('click', () => el.remove(), { once: true }), 0);
}

/* ---------- Folha (modal) ---------- */
let currentSheet = null;
export function openSheet(render, { onMount, wide = false } = {}) {
  closeSheet();
  const bd = document.createElement('div');
  bd.className = 'sheet-backdrop';
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" ${wide ? 'style="max-width:760px"' : ''}><div class="grip"></div><div class="sheet-content"></div></div>`;
  document.body.appendChild(bd);
  document.body.style.overflow = 'hidden';
  const content = bd.querySelector('.sheet-content');
  const sheet = { el: bd, content, render, onMount, refresh() {
    const active = document.activeElement;
    if (active && content.contains(active) && /INPUT|TEXTAREA|SELECT/.test(active.tagName)) return;
    const st = bd.querySelector('.sheet').scrollTop;
    content.innerHTML = render(); onMount && onMount(content, sheet);
    bd.querySelector('.sheet').scrollTop = st;
  } };
  content.innerHTML = render();
  onMount && onMount(content, sheet);
  bd.addEventListener('click', (e) => { if (e.target === bd) closeSheet(); });
  currentSheet = sheet;
  return sheet;
}
export function closeSheet() {
  if (!currentSheet) return;
  currentSheet.el.remove(); currentSheet = null;
  document.body.style.overflow = '';
}
export const activeSheet = () => currentSheet;

export function confirmSheet(title, text, okLabel = 'Confirmar', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    openSheet(() => `<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="grid2" style="margin-top:16px"><button class="btn block" data-c="no">Cancelar</button><button class="btn block ${danger ? 'danger' : 'primary'}" data-c="yes">${esc(okLabel)}</button></div>`, {
      onMount: (el) => el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { done = true; closeSheet(); resolve(b.dataset.c === 'yes'); }),
    });
    const obs = new MutationObserver(() => { if (!document.contains(activeSheet()?.el) && !done) { done = true; resolve(false); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}

export function hl(text) {
  return esc(text).replace(/(^|\s)@([\wÀ-ú]+)/g, '$1<span class="mention">@$2</span>');
}

/* ---------- Dica dos gráficos (hover, toque e foco) ---------- */
let tipEl = null;
function showTip(el) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tt'; document.body.appendChild(tipEl); }
  const [title, ...rest] = el.dataset.tip.split('\n');
  tipEl.textContent = '';
  const t = document.createElement('div'); t.className = 'tt-t'; t.textContent = title; tipEl.appendChild(t);
  for (const line of rest) { const b = document.createElement('b'); b.textContent = line; b.style.display = 'block'; tipEl.appendChild(b); }
  tipEl.style.display = 'block';
  const r = el.getBoundingClientRect();
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  tipEl.style.top = (r.top > h + 14 ? r.top - h - 8 : r.bottom + 8) + 'px';
  el.classList.add('hov');
}
function hideTip(el) { if (tipEl) tipEl.style.display = 'none'; el?.classList?.remove('hov'); }
document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-tip]'); if (el) showTip(el); });
document.addEventListener('pointerout', (e) => { const el = e.target.closest?.('[data-tip]'); if (el) hideTip(el); });
document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip]'); if (el) showTip(el); });
document.addEventListener('focusout', (e) => { const el = e.target.closest?.('[data-tip]'); if (el) hideTip(el); });
window.addEventListener('scroll', () => tipEl && (tipEl.style.display = 'none'), { passive: true });

/* ---------- Comemoração quando o mês chega a 100% ---------- */
export function celebrate(text) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { toast(text); return; }
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#22C55E', '#EAB308', '#F97316', '#3B82F6', '#C8864B', '#EC4899'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    c.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
    c.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    c.style.animationDelay = Math.random() * .4 + 's';
    box.appendChild(c);
  }
  const msg = document.createElement('div'); msg.className = 'celebrate'; msg.textContent = text;
  document.body.append(box, msg);
  navigator.vibrate?.(30);
  setTimeout(() => { box.remove(); msg.remove(); }, 3400);
}
