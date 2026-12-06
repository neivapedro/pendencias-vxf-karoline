import { esc, fmtTime, today, addDays, isoToDate, parseDate, WEEKDAYS, MONTHS, ymLabel } from '../util.js';
import { sectionNum } from '../model.js';
import { state, person, client, activeClients, item, secNum } from '../store.js';
import { ICON, avatar, empty, logVal, openSheet, closeSheet } from '../ui.js';

const vs = { client: '', person: '', period: '7', limit: 150 };
// Filtros em pílulas: cada uma abre uma folha com as opções
const FILTERS = {
  client: { title: 'Cliente', def: '', options: () => [['', 'Todos os clientes'], ...activeClients().map(c => [c.id, c.name])] },
  person: { title: 'Pessoa', def: '', options: () => [['', 'Todas as pessoas'], ...state.profiles.map(p => [p.id, p.name])] },
  period: { title: 'Período', def: '7', options: () => [['1', 'Hoje e ontem'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['all', 'Tudo']] },
};

export function renderLog() {
  const since = vs.period === 'all' ? '' : addDays(today(), -Number(vs.period));
  const logs = state.logs
    .filter(l => (!vs.client || l.client_id === vs.client) && (!vs.person || l.user_id === vs.person) && (!since || isoToDate(l.at) >= since))
    .sort((a, b) => b.at.localeCompare(a.at));
  const shown = logs.slice(0, vs.limit);
  let lastDay = '';
  const rows = shown.map(l => {
    const day = isoToDate(l.at);
    const sep = day !== lastDay ? (lastDay = day, `</div><div class="day-sep">${dayLabel(day)}</div><div class="card list">`) : '';
    const c = client(l.client_id);
    const p = person(l.user_id);
    const target = l.item_title ? ` <b>${esc(l.item_title)}</b>` : '';
    const where = [c?.name, l.ym ? ymLabel(l.ym) : '', l.section ? (l.client_id && client(l.client_id) ? secNum(l.client_id, l.section) : sectionNum(l.section)) : ''].filter(Boolean).join(' · ');
    const canOpen = l.item_id && item(l.item_id);
    return `${sep}<div class="log-row" ${canOpen ? `role="button" data-open-item="${l.item_id}"` : ''}>${avatar(l.user_id, { size: 'lg', text: l.action, at: l.at })}
      <div class="grow"><div class="txt"><b>${esc(p?.name || '—')}</b> ${esc(l.action)}${l.field ? ` <span class="muted">${esc(l.field)}</span>` : ''}${l.field && target ? ' em' : ''}${target}</div>
      ${l.old_value || l.new_value ? `<div class="chg">${l.old_value && l.old_value !== '—' ? `<s>${logVal(l.old_value)}</s> →` : ''} <span>${logVal(l.new_value)}</span></div>` : ''}
      <div class="when">${fmtTime(l.at)}${where ? ` · ${esc(where)}` : ''}</div></div></div>`;
  }).join('');

  return `<div class="container">
    <div class="page-head"><div><h1>Log</h1><div class="sub">Tudo o que foi feito, por quem e quando. Ninguém edita nem apaga.</div></div></div>
    <div class="chips filter-pills">${Object.entries(FILTERS).map(([k, f]) => {
      const cur = f.options().find(o => o[0] === vs[k]);
      return `<button class="chip pill ${vs[k] !== f.def ? 'on' : ''}" data-lf="${k}">${esc(cur ? cur[1] : f.options()[0][1])}${ICON.chevD.replace('<svg', '<svg width="14" height="14"')}</button>`;
    }).join('')}</div>
    ${shown.length ? `<div><div>${rows}</div></div>` : empty('log', 'Nenhum registro', 'Nada foi feito neste período. Tente ampliar o filtro.')}
    ${logs.length > shown.length ? `<button class="btn block" style="margin-top:12px" data-more>Carregar mais (${logs.length - shown.length})</button>` : ''}
  </div>`;
}

function dayLabel(ds) {
  const t = today();
  if (ds === t) return 'Hoje';
  if (ds === addDays(t, -1)) return 'Ontem';
  const d = parseDate(ds);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export function mountLog(root) {
  root.querySelectorAll('[data-lf]').forEach(b => b.onclick = () => {
    const k = b.dataset.lf, f = FILTERS[k];
    openSheet(() => `<div class="sheet-head"><h2 class="grow">${f.title}</h2></div>
      <div class="card list">${f.options().map(([v, l]) => `<button class="list-row opt-row ${vs[k] === v ? 'on' : ''}" data-v="${esc(v)}"><span class="grow">${esc(l)}</span><span class="so-check">${vs[k] === v ? ICON.check : ''}</span></button>`).join('')}</div>`, {
      onMount: (el) => el.querySelectorAll('[data-v]').forEach(o => o.onclick = () => { vs[k] = o.dataset.v; vs.limit = 150; closeSheet(); window.dispatchEvent(new Event('rerender')); }),
    });
  });
  root.querySelector('[data-more]')?.addEventListener('click', () => { vs.limit += 150; window.dispatchEvent(new Event('rerender')); });
}
