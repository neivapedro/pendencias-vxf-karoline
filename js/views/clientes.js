import { esc, currentYM, ymLabel } from '../util.js';
import { isOpen, dueState, clientHealth, countByStatus, isPendencia } from '../model.js';
import { state, activeClients, waitingDays, isAdmin } from '../store.js';
import { stackBar, healthBadge, empty } from '../ui.js';

export function renderClientes() {
  const ym = currentYM();
  const clients = activeClients();
  const cards = clients.map(c => {
    const all = state.items.filter(i => i.client_id === c.id && !i.deleted_at);
    const open = all.filter(isOpen);
    const monthCounts = countByStatus(all.filter(i => i.ym === ym));
    const late = open.filter(i => dueState(i) === 'overdue').length;
    const wait = open.filter(i => i.status === 'cli').length;
    const h = clientHealth(open, waitingDays());
    return `<a class="card client-card" style="--c:${c.color}" href="#/cliente/${c.id}">
      <div class="row"><div class="client-badge">${esc(c.name[0])}</div><div class="grow"><div class="name ellipsis">${esc(c.name)}</div><div class="muted small">${ymLabel(ym)}</div></div>${healthBadge(h)}</div>
      <div class="meta"><span><b>${open.filter(isPendencia).length}</b> pendências</span><span class="${late ? 'late' : ''}"><b>${late}</b> atrasadas</span><span><b>${wait}</b> com o cliente</span></div>
      ${stackBar(monthCounts)}
    </a>`;
  });
  return `<div class="container">
    <div class="page-head"><div><h1>Clientes</h1><div class="sub">${clients.length} contas acompanhadas</div></div>${isAdmin() ? `<a class="btn sm" href="#/ajustes/clientes">Gerenciar</a>` : ''}</div>
    ${clients.length ? `<div class="client-grid">${cards.join('')}</div>` : empty('📇', isAdmin() ? 'Nenhum cliente ainda. Cadastre em Ajustes › Clientes.' : 'Nenhum cliente cadastrado ainda.')}
  </div>`;
}
