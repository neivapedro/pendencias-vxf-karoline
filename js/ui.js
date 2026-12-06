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
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  phone: svg('<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18.5h2"/>'),
  film: svg('<rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>'),
  camera: svg('<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H8l1.5-2.5h5L16 6h2.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  sparkle: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  inbox: svg('<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>'),
  filter: svg('<path d="M3 5h18l-7 8.5V20l-4-2v-4.5z"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17.2v.01"/>'),
  mail: svg('<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>'),
  lock: svg('<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  eyeOff: svg('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>'),
  upload: svg('<path d="M7 17.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.6 1.5A3.75 3.75 0 0 1 17.5 17.5"/><path d="M12 12v8M9 15l3-3 3 3"/>'),
  cloudOff: svg('<path d="M3 3l18 18M8.5 5.6A6 6 0 0 1 18.1 10 3.75 3.75 0 0 1 20.4 16M17.5 18H7a4.5 4.5 0 0 1-1.3-8.8"/>'),
  star: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
  more: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
  select: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 12.5l2.8 2.8L16.5 9"/>'),
};
// Ícone pequeno embutido no texto
export const ico = (name, size = 14) => (ICON[name] || '').replace('<svg', `<svg width="${size}" height="${size}" class="ico"`);
// Resposta ao toque: o iPhone não deixa sites vibrarem, então o retorno é visual
// (o elemento tocado dá um "pulso"). Onde a vibração existe (Android), ela acontece também.
let lastTap = null;
document.addEventListener('pointerdown', (e) => { lastTap = e.target.closest?.('button, .item, [role="button"], .chip, .kcard, .sec-head') || null; }, true);
export const haptic = (ms = 12, el = null) => {
  try { navigator.vibrate?.(ms); } catch {}
  let t = el || lastTap;
  // a tela pode ter sido redesenhada: procura o mesmo item no lugar novo
  if (t && !document.contains(t)) t = t.dataset?.openItem ? document.querySelector(`[data-open-item="${t.dataset.openItem}"]`) : t.dataset?.kid ? document.querySelector(`[data-kid="${t.dataset.kid}"]`) : t;
  if (!t || !document.contains(t) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  t.classList.remove('tap-fb'); void t.offsetWidth; t.classList.add('tap-fb');
  setTimeout(() => t.classList.remove('tap-fb'), 400);
};
// Liga um evento a um elemento trocando o anterior (a tela é atualizada por partes, sem duplicar ações)
export function bind(el, type, fn, opts) {
  if (!el) return;
  el.__gpb ||= {};
  if (el.__gpb[type]) el.removeEventListener(type, el.__gpb[type], opts);
  el.__gpb[type] = fn;
  el.addEventListener(type, fn, opts);
}

export const logoSVG = (size = 30) => `<svg class="brand-logo" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0A46C"/><stop offset="1" stop-color="#9A5E28"/></linearGradient></defs>
  <rect width="64" height="64" rx="16" fill="#2A221D"/>
  <path d="M14 20h22M14 32h16M14 44h20" stroke="#5A4A3E" stroke-width="5" stroke-linecap="round"/>
  <circle cx="45" cy="20" r="5" fill="#3E9E68"/><circle cx="45" cy="32" r="5" fill="#E2772F"/><circle cx="45" cy="44" r="5" fill="url(#lg)"/>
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
export function itemRow(it, { showClient = false, showSection = false, select = false, selected = false } = {}) {
  const c = client(it.client_id);
  const sub = [];
  if (isInfo(it)) sub.push(infoValue(it));
  // Só a etiqueta mais urgente fica colorida; as outras ficam discretas
  const rank = (t) => /tag overdue/.test(t) ? 4 : /tag today/.test(t) ? 3 : /tag wait/.test(t) ? 2 : /tag soon/.test(t) ? 1 : 0;
  let due = dueTag(it), age = ageTag(it);
  if (rank(due) && rank(age)) { if (rank(due) >= rank(age)) age = age.replace(/class="tag \w+"/, 'class="tag mute"'); else due = due.replace(/class="tag \w+"/, 'class="tag mute"'); }
  if (due) sub.push(due);
  if (age) sub.push(age);
  if (it.record_date) sub.push(`<span class="meta-i">${ico('film', 13)}grava ${fmtDM(it.record_date)}</span>`);
  if (it.post_date) sub.push(`<span class="meta-i">${ico('phone', 13)}posta ${fmtDM(it.post_date)}</span>`);
  if (it.carried_from) sub.push(`<span class="tag carry">veio de ${ymName(it.carried_from)}</span>`);
  if (it.carried_to) sub.push(`<span class="tag">passou para ${ymName(it.carried_to)}</span>`);
  if (it.notes && !showClient) sub.push(`<span class="ellipsis" style="max-width:100%">${esc(it.notes)}</span>`);
  const nComments = itemComments(it.id).length;
  const ctx = showClient ? `<div class="ctx"><i style="background:${c?.color}"></i>${esc(c?.name || '')}${showSection ? ` · ${esc(sectionTitle(sectionDef(it.section), it.ym))}` : ''}</div>` : '';
  const star = it.focus && isOpen(it) ? `<span class="focus-star" title="Foco da semana" aria-label="Foco da semana">${ICON.star}</span>` : '';
  // Modo "Selecionar vários": tocar marca/desmarca (sem abrir, sem gestos)
  if (select) return `<div class="item sel ${selected ? 'on' : ''} ${it.status === 'ok' ? 'done' : ''}" role="checkbox" aria-checked="${selected}" tabindex="0" data-sel-item="${it.id}">
    <span class="sel-box" aria-hidden="true">${selected ? ICON.check : ''}</span>
    <div class="body">${ctx}<div class="title">${star}${esc(it.title)}</div>${sub.length ? `<div class="sub">${sub.join('')}</div>` : ''}</div>
    <div class="right">${statusDot(it, 'tabindex="-1" aria-hidden="true"').replace('<button', '<span').replace('</button>', '</span>')}</div>
  </div>`;
  return `<div class="item ${it.status === 'ok' ? 'done' : ''}" role="button" tabindex="0" data-open-item="${it.id}">
    ${statusDot(it, `data-quick-status="${it.id}"`).replace('class="st ', `class="st ${state.lastPop === it.id ? 'pop ' : ''}`)}
    <div class="body">${ctx}<div class="title">${star}${esc(it.title)}</div>${sub.length ? `<div class="sub">${sub.join('')}</div>` : ''}</div>
    <div class="right">${nComments ? `<span class="faint small row" style="gap:3px">${ICON.comment.replace('<svg', '<svg width="14" height="14"')}${nComments}</span>` : ''}${it.assignee_id ? avatar(it.assignee_id, { text: 'Responsável' }) : ''}</div>
  </div>`;
}

export const statusChip = (k, size = 18) => `<span class="st mini ${k}" style="--sc:${STATUS[k].color}">${statusIcon(k, size * 0.6)}</span>`;

// Valor do histórico: troca o emoji de status gravado no log pelo ícone do status
export const logVal = (v) => { const m = /^(🟢|🟡|🟠|🔴|🔵|⚪) (.*)$/u.exec(v || ''); if (!m) return esc(v || ''); const k = Object.keys(STATUS).find(x => STATUS[x].emoji === m[1]); return `<span class="lv">${statusChip(k, 14)}${esc(m[2])}</span>`; };

export function stackBar(counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return `<div class="stackbar">${['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'].map(k => counts[k] ? `<span style="width:${counts[k] / total * 100}%;background:${STATUS[k].color}"></span>` : '').join('')}</div>`;
}
export function legend(counts) {
  return `<div class="legend">${['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'].filter(k => counts[k]).map(k => `<span class="row" style="gap:5px">${statusChip(k, 14)}${STATUS[k].short} ${counts[k]}</span>`).join('')}</div>`;
}

export const healthLabel = { green: 'Em dia', yellow: 'Atenção', red: 'Atrasos' };
export const healthBadge = (h) => `<span class="health ${h}"><i></i>${healthLabel[h]}</span>`;

export const empty = (icon, title, text = '') => `<div class="empty"><div class="empty-ic">${ICON[icon] || ICON.inbox}</div><b>${title}</b>${text ? `<span>${text}</span>` : ''}</div>`;

/* ---------- Toast e popover ---------- */
let toastTimer;
const ERR_RE = /^(não |erro|ops|falha|preencha|informe|escreva|nenhum|este e-mail já)/i;
// toast(msg) | toast(msg, ms) | toast(msg, { type: 'ok' | 'err' | 'info', status: 'ok', ms })
export function toast(msg, opt = {}) {
  if (typeof opt === 'number') opt = { ms: opt };
  const ms = opt.ms || 2400;
  const type = opt.type || (opt.status ? 'st' : ERR_RE.test(msg) ? 'err' : 'ok');
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = `toast t-${type}`; el.setAttribute('role', 'status');
  const icon = opt.status ? statusChip(opt.status, 20) : `<span class="toast-ic">${type === 'err' ? ICON.alert : type === 'info' ? ICON.info : ICON.check}</span>`;
  el.innerHTML = `${icon}<span class="toast-t"></span>`;
  el.querySelector('.toast-t').textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms);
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
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" ${wide ? 'style="max-width:760px"' : ''}><div class="grip-zone" aria-hidden="true"><div class="grip"></div></div><div class="sheet-content"></div></div>`;
  document.body.appendChild(bd);
  document.body.style.overflow = 'hidden';
  const view = document.getElementById('view');
  if (view) view.style.transformOrigin = `50% ${window.scrollY + window.innerHeight / 2}px`;
  document.body.classList.add('sheet-open');
  dragToClose(bd);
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
  const bd = currentSheet.el; currentSheet = null;
  bd.classList.add('closing');
  setTimeout(() => bd.remove(), 200);
  setTimeout(() => { if (!currentSheet) { document.body.style.overflow = ''; document.body.classList.remove('sheet-open'); } }, 0);
}
// Puxar a folha para baixo pela alça (ou pelo topo, quando ela está no início) fecha a folha
function dragToClose(bd) {
  const sheet = bd.querySelector('.sheet');
  let y0 = null, t0 = 0, dy = 0, id = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.target.closest('.grip-zone')) return;
    if (!e.target.closest('.grip-zone') && (sheet.scrollTop > 0 || e.target.closest('input,textarea,select,button,a,[data-tip],.kboard,.chips,.import-preview'))) return;
    y0 = e.clientY; t0 = Date.now(); dy = 0; id = e.pointerId;
  });
  sheet.addEventListener('pointermove', (e) => {
    if (y0 === null || e.pointerId !== id) return;
    dy = Math.max(0, e.clientY - y0);
    if (dy > 6) { sheet.classList.add('dragging'); sheet.style.transform = `translateY(${dy}px)`; bd.style.setProperty('--dim', String(Math.max(0, 1 - dy / 400))); }
  });
  const end = () => {
    if (y0 === null) return;
    const v = dy / Math.max(1, Date.now() - t0);
    y0 = null; sheet.classList.remove('dragging');
    if (dy > 110 || (dy > 40 && v > 0.6)) { sheet.style.transform = `translateY(${dy}px)`; if (currentSheet?.el === bd) closeSheet(); }
    else { sheet.style.transform = ''; bd.style.removeProperty('--dim'); }
  };
  sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
  // No toque, impedir que a página role enquanto a folha é puxada
  sheet.addEventListener('touchmove', (e) => { if (y0 !== null && dy > 6) e.preventDefault(); }, { passive: false });
}
export const activeSheet = () => currentSheet;

export function confirmSheet(title, text, okLabel = 'Confirmar', danger = false, cancelLabel = 'Cancelar') {
  return new Promise((resolve) => {
    let done = false;
    openSheet(() => `<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="grid2" style="margin-top:16px"><button class="btn block" data-c="no">${esc(cancelLabel)}</button><button class="btn block ${danger ? 'danger' : 'primary'}" data-c="yes">${esc(okLabel)}</button></div>`, {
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
  const colors = ['#3E9E68', '#D9A21B', '#E2772F', '#3A82BE', '#C8864B', '#EC4899'];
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
  try { navigator.vibrate?.(30); } catch {}
  setTimeout(() => { box.remove(); msg.remove(); }, 3400);
}
