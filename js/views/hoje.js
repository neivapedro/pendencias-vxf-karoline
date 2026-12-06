import { esc, today, addDays, diffDays, fmtDMY, WEEKDAYS, MONTHS, parseDate } from '../util.js';
import { isOpen, dueState, waitingAlert, countByStatus, isPendencia } from '../model.js';
import { state, client, waitingDays, liveItems } from '../store.js';
import { itemRow, empty, stackBar, legend } from '../ui.js';

const block = (title, list, opts = {}) => list.length ? `<div class="section-title">${title} <span class="count">${list.length}</span></div><div class="card list">${list.map(it => itemRow(it, { showClient: true, showSection: true })).join('')}</div>` : '';

export function renderHoje() {
  const t = today();
  const d = parseDate(t);
  const open = liveItems().filter(isOpen).filter(it => client(it.client_id) && !client(it.client_id).archived);
  const byDue = (a, b) => (a.due_date || '').localeCompare(b.due_date || '');
  const overdue = open.filter(it => dueState(it) === 'overdue').sort(byDue);
  const dueToday = open.filter(it => dueState(it) === 'today');
  const soon = open.filter(it => it.due_date && diffDays(it.due_date, t) >= 1 && diffDays(it.due_date, t) <= 3).sort(byDue);
  const waiting = open.filter(it => waitingAlert(it, waitingDays()) && !overdue.includes(it) && !dueToday.includes(it));
  const shown = new Set([...overdue, ...dueToday, ...soon, ...waiting]);
  const mine = open.filter(it => it.assignee_id === state.me.id && it.status !== 'nao' && !shown.has(it)).sort(byDue);
  const pend = open.filter(isPendencia);
  const counts = countByStatus(open);
  const first = state.me.name.split(' ')[0];
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';

  return `<div class="container">
    <div class="page-head"><div><h1>${hello}, ${esc(first)}</h1><div class="sub">${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}</div></div></div>
    ${state.demo ? `<div class="banner">Modo demonstração: os dados ficam só neste aparelho. Em Ajustes você troca de pessoa para testar.</div>` : ''}
    <div class="hoje-grid">
    <aside class="hoje-side">
    <div class="kpis">
      <div class="kpi ${overdue.length ? 'alert' : ''}"><div class="v">${overdue.length}</div><div class="l">Atrasadas</div></div>
      <div class="kpi ${dueToday.length ? 'warn' : ''}"><div class="v">${dueToday.length}</div><div class="l">Vencem hoje</div></div>
      <div class="kpi"><div class="v">${open.filter(it => it.status === 'cli').length}</div><div class="l">Aguardando cliente</div></div>
      <div class="kpi"><div class="v">${pend.length}</div><div class="l">Pendências abertas</div></div>
    </div>
    ${open.length ? `<div class="card pad dist">${stackBar(counts)}${legend(counts)}</div>` : ''}
    </aside>
    <div class="hoje-main">
    ${block('Atrasadas', overdue)}
    ${block('Vencem hoje', dueToday)}
    ${block('Próximos 3 dias', soon)}
    ${block(`Aguardando cliente há ${waitingDays()}+ dias`, waiting)}
    ${block('Com você', mine)}
    ${!overdue.length && !dueToday.length && !soon.length && !waiting.length && !mine.length ? empty('sparkle', 'Tudo em dia por aqui', 'Nada atrasado, nada vencendo nos próximos dias.') : ''}
    </div>
    </div>
  </div>`;
}
