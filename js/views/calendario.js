import { esc, today, currentYM, ymAdd, ymLabel, toDateStr, parseDate, addDays, WEEKDAYS, MONTHS, fmtDM, relDay } from '../util.js';
import { isInfo, sectionTitle, STATUS } from '../model.js';
import { state, client, activeClients, sectionDef, needMonths } from '../store.js';
import { ICON, statusDot, avatar, empty, ico, statusChip } from '../ui.js';

const vs = { ym: null, sel: null, mode: 'month', clients: new Set(), weekStart: null };

const TYPES = {
  due: { icon: 'clock', label: 'Prazo' },
  post: { icon: 'phone', label: 'Postagem' },
  rec: { icon: 'film', label: 'Gravação' },
  cap: { icon: 'camera', label: 'Captação' },
  meet: { icon: 'users', label: 'Reunião' },
};
const tIco = (k, size = 14) => ico(TYPES[k].icon, size);

function events() {
  const out = [];
  for (const it of state.items) {
    if (it.deleted_at || it.carried_to) continue;
    const c = client(it.client_id);
    if (!c || c.archived) continue;
    if (vs.clients.size && !vs.clients.has(c.id)) continue;
    if (isInfo(it)) {
      if (it.input_type === 'date' && it.value) {
        const type = /capta/i.test(it.title) ? 'cap' : /reuni/i.test(it.title) ? 'meet' : 'due';
        out.push({ date: it.value, type, it, c });
      }
      continue;
    }
    if (it.due_date && it.status !== 'ok') out.push({ date: it.due_date, type: 'due', it, c });
    if (it.post_date) out.push({ date: it.post_date, type: 'post', it, c });
    if (it.record_date) out.push({ date: it.record_date, type: 'rec', it, c });
  }
  return out;
}

const evRow = (e) => `<div class="item" role="button" data-open-item="${e.it.id}">
  <span class="ev-ico">${tIco(e.type, 18)}</span>
  <div class="body"><div class="ctx"><i style="background:${e.c.color}"></i>${esc(e.c.name)} · ${TYPES[e.type].label}</div><div class="title">${esc(e.it.title)}</div>
  <div class="sub"><span>${esc(sectionTitle(sectionDef(e.it.section), e.it.ym))}</span>${!isInfo(e.it) && STATUS[e.it.status] ? `<span class="lv">${statusChip(e.it.status, 14)}${STATUS[e.it.status].label}</span>` : ''}</div></div>
  <div class="right">${e.it.assignee_id ? avatar(e.it.assignee_id) : ''}</div></div>`;

export function renderCalendario() {
  vs.ym ||= currentYM();
  vs.sel ||= today();
  // meses ainda não baixados (navegando para trás) chegam em seguida; a tela se atualiza sozinha
  const loadSt = needMonths(activeClients().map(c => c.id), [ymAdd(vs.ym, -1), vs.ym, ymAdd(vs.ym, 1)]);
  const evs = events();
  const byDay = {};
  for (const e of evs) (byDay[e.date] ||= []).push(e);
  const t = today();

  const filters = `<div class="chips" style="margin:6px 0 10px">
    <button class="chip ${!vs.clients.size ? 'on' : ''}" data-cf="">Todos</button>
    ${activeClients().map(c => `<button class="chip ${vs.clients.has(c.id) ? 'on' : ''}" data-cf="${c.id}"><i style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}
  </div>`;

  let grid = '';
  if (vs.mode === 'month') {
    const [y, m] = vs.ym.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const ds = toDateStr(d);
      if (i >= 35 && d.getMonth() !== m - 1) break;
      const list = byDay[ds] || [];
      const dots = list.slice(0, 6).map(e => `<i style="background:${e.c.color}"></i>`).join('');
      const evsHtml = list.slice(0, 3).map(e => `<div class="cal-ev" style="--c:${e.c.color}">${tIco(e.type, 11)} ${esc(e.it.title)}</div>`).join('') + (list.length > 3 ? `<div class="more">+${list.length - 3}</div>` : '');
      cells.push(`<button class="cal-day ${d.getDay() % 6 === 0 ? 'wk' : ''} ${d.getMonth() !== m - 1 ? 'out' : ''} ${ds === t ? 'today' : ''} ${ds === vs.sel ? 'sel' : ''}" data-day="${ds}"><span class="n">${d.getDate()}</span><span class="dots">${dots}</span>${list.length > 6 ? `<span class="more">+${list.length - 6}</span>` : ''}<span class="evs">${evsHtml}</span></button>`);
    }
    grid = `<div class="card cal"><div class="cal-grid">${WEEKDAYS.map((w, i) => `<div class="cal-wd ${i % 6 === 0 ? 'wk' : ''}">${w}</div>`).join('')}${cells.join('')}</div></div>`;
  }

  let list = '';
  if (vs.mode === 'month') {
    const dayEvs = byDay[vs.sel] || [];
    const d = parseDate(vs.sel);
    list = `<div class="section-title">${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]} <span class="count">${dayEvs.length}</span></div>
      ${dayEvs.length ? `<div class="card list">${dayEvs.map(evRow).join('')}</div>` : `<div class="card pad muted small">Nada marcado neste dia.</div>`}`;
  } else {
    vs.weekStart ||= (() => { const d = parseDate(t); d.setDate(d.getDate() - d.getDay()); return toDateStr(d); })();
    list = Array.from({ length: 7 }, (_, i) => addDays(vs.weekStart, i)).map(ds => {
      const d = parseDate(ds); const de = byDay[ds] || [];
      return `<div class="section-title" ${ds === t ? 'style="color:var(--accent-text)"' : ''}>${WEEKDAYS[d.getDay()]}, ${fmtDM(ds)}${ds === t ? ' · hoje' : ''} <span class="count">${de.length}</span></div>${de.length ? `<div class="card list">${de.map(evRow).join('')}</div>` : ''}`;
    }).join('');
  }

  const title = vs.mode === 'month' ? ymLabel(vs.ym) : `Semana de ${fmtDM(vs.weekStart)} a ${fmtDM(addDays(vs.weekStart, 6))}`;
  return `<div class="container">
    <div class="page-head"><div><h1>Calendário</h1><div class="sub cal-legend">${Object.entries(TYPES).map(([k, v]) => `<span>${tIco(k, 14)}${v.label}</span>`).join('')}</div></div></div>
    ${loadSt === 'loading' ? '<div class="loading-line" role="status"><span class="spin" aria-hidden="true"></span>Carregando este mês…</div>' : loadSt === 'error' ? '<div class="banner">Sem internet: este mês ainda não foi baixado para o aparelho. Mostrando o que já está guardado.</div>' : ''}
    <div class="row wrap" style="justify-content:space-between">
      <div class="month-switch"><button data-nav="-1" aria-label="Anterior">${ICON.chevL}</button><span class="lbl">${title}</span><button data-nav="1" aria-label="Próximo">${ICON.chevR}</button></div>
      <div class="row"><button class="chip ${vs.mode === 'month' ? 'on' : ''}" data-mode="month">Mês</button><button class="chip ${vs.mode === 'week' ? 'on' : ''}" data-mode="week">Semana</button><button class="chip" data-today>Hoje</button></div>
    </div>
    ${filters}${grid}${list}
  </div>`;
}

export function mountCalendario(root) {
  const rr = () => window.dispatchEvent(new Event('rerender'));
  root.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { vs.sel = b.dataset.day; if (b.dataset.day.slice(0, 7) !== vs.ym) vs.ym = b.dataset.day.slice(0, 7); rr(); });
  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    const n = Number(b.dataset.nav);
    if (vs.mode === 'month') vs.ym = ymAdd(vs.ym, n); else vs.weekStart = addDays(vs.weekStart, 7 * n);
    rr();
  });
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { vs.mode = b.dataset.mode; rr(); });
  root.querySelector('[data-today]').onclick = () => { vs.ym = currentYM(); vs.sel = today(); vs.weekStart = null; rr(); };
  root.querySelectorAll('[data-cf]').forEach(b => b.onclick = () => {
    const id = b.dataset.cf;
    if (!id) vs.clients.clear(); else if (vs.clients.has(id)) vs.clients.delete(id); else vs.clients.add(id);
    rr();
  });
}
