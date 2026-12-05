import { esc, currentYM, ymLabel, ymAdd, ymName } from '../util.js';
import { isOpen, dueState, clientHealth, monthStats, sectionTitle, sectionNum, STATUS, isInfo, isPendencia } from '../model.js';
import { state, client, template, monthItems, createMonth, waitingDays, isAdmin, updateClient } from '../store.js';
import { ICON, itemRow, healthBadge, stackBar, legend, empty, toast, openSheet, closeSheet, clientBadge } from '../ui.js';
import { quickAdd } from '../sheets.js';
import { openReport } from './relatorios.js';
import { openImport } from '../importer.js';
import { renderPainel, mountPainel } from './painel.js';
import { renderQuadro, mountQuadro } from './quadro.js';

const vs = { filter: 'all', collapsed: {}, tab: 'lista' };

export function renderCliente(id, ym) {
  const c = client(id);
  if (!c) return `<div class="container">${empty('🤷', 'Cliente não encontrado.')}</div>`;
  ym ||= currentYM();
  const items = monthItems(id, ym);
  const open = state.items.filter(i => i.client_id === id && isOpen(i));
  const h = clientHealth(open, waitingDays());

  const head = `<div class="client-head band" style="--c:${c.color}">
      <a class="icon-btn" href="#/clientes" aria-label="Voltar">${ICON.back}</a>
      ${clientBadge(c, 44)}
      <div class="grow"><h1 class="ellipsis">${esc(c.name)}</h1></div>${healthBadge(h)}
    </div>
    <div class="row wrap" style="justify-content:space-between;margin:10px 0">
      <div class="month-switch"><button data-go="${ymAdd(ym, -1)}" aria-label="Mês anterior">${ICON.chevL}</button><span class="lbl">${ymLabel(ym)}</span><button data-go="${ymAdd(ym, 1)}" aria-label="Próximo mês">${ICON.chevR}</button></div>
    </div>`;

  if (!items.length) {
    const prevYm = state.items.filter(i => i.client_id === id && i.ym < ym && !i.deleted_at).map(i => i.ym).sort().pop();
    const carry = prevYm ? state.items.filter(i => i.client_id === id && i.ym === prevYm && isOpen(i) && i.status !== 'nao').length : 0;
    return `<div class="container">${head}
      <div class="card pad" style="text-align:center;padding:32px 18px">
        <div style="font-size:34px">🗓️</div>
        <h2 style="margin:8px 0 6px">${ymLabel(ym)} ainda não começou</h2>
        <p class="muted">O mês é criado a partir do modelo das 16 seções${carry ? `, e <b>${carry} pendência(s)</b> abertas de ${ymName(prevYm)} vêm junto com o selo "veio de ${ymName(prevYm)}"` : ''}.</p>
        <button class="btn primary" data-start="${ym}">Iniciar ${ymName(ym)}</button>
      </div></div>`;
  }

  const tabs = `<div class="row" style="justify-content:space-between;margin-top:4px"><div class="tabs" role="tablist"><button role="tab" class="${vs.tab === 'lista' ? 'on' : ''}" data-tab="lista">Pendências</button><button role="tab" class="${vs.tab === 'quadro' ? 'on' : ''}" data-tab="quadro">Quadro</button><button role="tab" class="${vs.tab === 'painel' ? 'on' : ''}" data-tab="painel">📊 Painel</button></div>
    ${vs.tab === 'painel' ? `<button class="btn sm" data-pdf>${ICON.pdf} PDF</button>` : ''}</div>`;
  if (vs.tab === 'painel') return `<div class="container">${head}${tabs}${renderPainel(id, ym)}</div>`;
  if (vs.tab === 'quadro') return `<div class="container wide">${head}${tabs}${renderQuadro(id, ym)}</div>`;

  const st = monthStats(items);
  const kpis = `<div class="kpis">
    <div class="kpi accent"><div class="v">${st.pct}%</div><div class="l">Concluído (${st.done}/${st.total})</div></div>
    <div class="kpi ${st.overdue ? 'alert' : ''}"><div class="v">${st.overdue}</div><div class="l">Atrasadas</div></div>
    <div class="kpi"><div class="v">${st.by.cli}</div><div class="l">Aguardando cliente</div></div>
    <div class="kpi"><div class="v">${st.avg === null ? '–' : st.avg.toFixed(1)}</div><div class="l">Dias p/ resolver (média)</div></div>
  </div>
  <div class="card pad" style="margin-top:10px">${stackBar(st.by)}${legend(st.by)}
    ${st.carriedIn || st.carriedOut ? `<div class="small muted" style="margin-top:8px">${st.carriedIn ? `↘ ${st.carriedIn} vieram do mês anterior` : ''}${st.carriedIn && st.carriedOut ? ' · ' : ''}${st.carriedOut ? `↗ ${st.carriedOut} passaram para ${ymName(ymAdd(ym, 1))}` : ''}</div>` : ''}
  </div>`;

  const toolbar = `<div class="toolbar" style="margin-top:12px">
    <button class="btn sm primary" data-add>${ICON.plus} Pendência</button>
    <button class="btn sm" data-pdf>${ICON.pdf} PDF</button>
    <button class="btn sm" data-txt>${ICON.whats} Texto WhatsApp</button>
    <button class="btn sm" data-imp>${ICON.import} Importar</button>
    ${isAdmin() ? `<button class="btn sm" data-hide>${ICON.eye} Seções</button>` : ''}
  </div>
  <div class="chips" style="margin-top:10px">
    ${[['all', 'Tudo'], ['pend', 'Só pendências'], ['late', 'Atrasadas'], ['cli', '🔵 Com o cliente'], ['mine', 'Comigo']].map(([k, l]) => `<button class="chip ${vs.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}
  </div>`;

  const pass = (it) => {
    if (vs.filter === 'all') return true;
    if (isInfo(it)) return false;
    if (vs.filter === 'pend') return isPendencia(it);
    if (vs.filter === 'late') return dueState(it) === 'overdue';
    if (vs.filter === 'cli') return isOpen(it) && it.status === 'cli';
    if (vs.filter === 'mine') return isOpen(it) && it.assignee_id === state.me.id;
    return true;
  };

  const hidden = new Set(c.hidden_sections || []);
  const sections = template().filter(s => !hidden.has(s.n)).map(sec => {
    const own = items.filter(i => i.section === sec.n).sort((a, b) => (a.position || 0) - (b.position || 0));
    const auto = sec.type === 'cliente' ? items.filter(i => i.section !== 13 && isOpen(i) && i.status === 'cli') : [];
    const vis = own.filter(pass), visAuto = auto.filter(pass);
    if (vs.filter !== 'all' && !vis.length && !visAuto.length) return '';
    const key = `${id}:${ym}:${sec.n}`;
    const allDone = own.length && own.every(i => isInfo(i) || i.status === 'ok' || i.carried_to) && !auto.length;
    const closed = vs.collapsed[key] ?? (vs.filter === 'all' && allDone);
    const dots = own.filter(i => !isInfo(i) && i.status && !i.carried_to).slice(0, 12).map(i => `<i style="background:${STATUS[i.status].color}"></i>`).join('');
    return `<div class="card sec ${closed ? 'closed' : ''}">
      <button class="sec-head" data-toggle="${key}"><span class="sec-num">${sectionNum(sec.n)}</span><span class="sec-name">${esc(sectionTitle(sec, ym))}</span><span class="sec-dots">${dots}</span><span class="sec-chev">${ICON.chevD.replace('<svg', '<svg width="18" height="18"')}</span></button>
      <div class="sec-body">
        ${vis.map(i => itemRow(i)).join('')}
        ${!vis.length && !visAuto.length ? `<div class="item muted small">Nada nesta seção.</div>` : ''}
        ${visAuto.length ? `<div class="sec-auto">Automático: tudo que está 🔵 Aguardando cliente nas outras seções</div>${visAuto.map(i => itemRow(i, { showClient: false }).replace('<div class="title">', `<div class="faint small">${sectionNum(i.section)} · ${esc(sectionTitle(template().find(s => s.n === i.section) || sec, ym))}</div><div class="title">`)).join('')}` : ''}
        <div class="sec-foot"><button class="btn sm" data-add-sec="${sec.n}">${ICON.plus} Adicionar ${sec.type === 'lista' ? 'conteúdo' : 'item'}</button></div>
      </div>
    </div>`;
  }).join('');

  return `<div class="container">${head}${tabs}<div class="spacer"></div>${kpis}${toolbar}${sections || empty('🔎', 'Nada com este filtro.')}</div>`;
}

export function mountCliente(root, id, ym) {
  ym ||= currentYM();
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { vs.tab = b.dataset.tab; window.dispatchEvent(new Event('rerender')); });
  if (vs.tab === 'painel') mountPainel(root);
  if (vs.tab === 'quadro') mountQuadro(root);
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = `#/cliente/${id}/${b.dataset.go}`; });
  root.querySelector('[data-start]')?.addEventListener('click', async (e) => { e.currentTarget.disabled = true; await createMonth(id, ym); toast(`${ymLabel(ym)} iniciado`); });
  root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
    const sec = b.closest('.sec'); const closed = !sec.classList.contains('closed');
    sec.classList.toggle('closed', closed); vs.collapsed[b.dataset.toggle] = closed;
  });
  root.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { vs.filter = b.dataset.filter; window.dispatchEvent(new Event('rerender')); });
  root.querySelector('[data-add]')?.addEventListener('click', () => quickAdd({ clientId: id, ym }));
  root.querySelectorAll('[data-add-sec]').forEach(b => b.onclick = () => quickAdd({ clientId: id, ym, section: Number(b.dataset.addSec) }));
  root.querySelector('[data-pdf]')?.addEventListener('click', () => openReport({ clientId: id, ym, mode: 'pdf' }));
  root.querySelector('[data-txt]')?.addEventListener('click', () => openReport({ clientId: id, ym, mode: 'text' }));
  root.querySelector('[data-imp]')?.addEventListener('click', () => openImport(id, ym));
  root.querySelector('[data-hide]')?.addEventListener('click', () => hideSections(id));
}

function hideSections(id) {
  const c = client(id);
  const hidden = new Set(c.hidden_sections || []);
  openSheet(() => `<div class="sheet-head"><div class="grow"><h2>Seções de ${esc(c.name)}</h2><div class="muted small">Desligue as seções que não se aplicam a este cliente. O modelo dos outros clientes não muda.</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
    <div class="card list">${template().map(s => `<label class="list-row"><span class="sec-num">${sectionNum(s.n)}</span><span class="grow">${esc(sectionTitle(s, currentYM()))}</span><span class="switch"><input type="checkbox" data-sec="${s.n}" ${hidden.has(s.n) ? '' : 'checked'}><span></span></span></label>`).join('')}</div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-sec]').forEach(inp => inp.onchange = async () => {
        const n = Number(inp.dataset.sec);
        if (inp.checked) hidden.delete(n); else hidden.add(n);
        await updateClient(id, { hidden_sections: [...hidden].sort((a, b) => a - b) });
      });
    },
  });
}
