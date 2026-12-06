import { esc, currentYM, ymLabel, ymAdd, ymName, today, fmtDM, diffDays } from '../util.js';
import { isOpen, dueState, clientHealth, monthStats, sectionTitle, sectionNum, STATUS, STATUS_ORDER, statusIcon, isInfo, isPendencia } from '../model.js';
import { state, client, template, monthItems, createMonth, waitingDays, isAdmin, updateClient, clientSections, secNum, sectionDef, addClientSection, removeClientSection, restoreClientSection, moveClientSection, needMonths, retryMonths, isMonthLoaded, clientMonthList, ensureClientAll, isClientFullyLoaded, item, updateItem, deleteItem, canSee, person, DEMO } from '../store.js';
import { ICON, itemRow, healthBadge, stackBar, legend, empty, toast, openSheet, closeSheet, clientBadge, confirmSheet, statusChip, avSpan, bind } from '../ui.js';
import { quickAdd, dateBtn } from '../sheets.js';
import { openReport } from './relatorios.js';
import { openImport } from '../importer.js';
import { renderPainel, mountPainel } from './painel.js';
import { renderQuadro, mountQuadro } from './quadro.js';

// sel: modo "Selecionar vários" (ações em lote) — guarda os ids marcados
const vs = { filter: 'all', collapsed: {}, tab: 'lista', sel: null, selKey: '' };

const loadingCard = (text) => `<div class="card pad loading-card" role="status"><span class="spin" aria-hidden="true"></span><span>${text}</span></div>`;
const errorCard = (text, attr) => `<div class="card pad" style="text-align:center"><div class="empty-ic">${ICON.cloudOff}</div><p class="muted">${text}</p><button class="btn primary" ${attr}>Tentar de novo</button></div>`;

export function renderCliente(id, ym) {
  const c = client(id);
  if (!c) return `<div class="container">${empty('clients', 'Cliente não encontrado', 'Ele pode ter sido arquivado ou excluído.')}</div>`;
  ym ||= currentYM();
  const all = ym === 'todos';
  const open = state.items.filter(i => i.client_id === id && isOpen(i));
  const h = clientHealth(open, waitingDays());
  // a seleção vale só para o mês/cliente em que começou
  if (vs.sel && vs.selKey !== `${id}|${ym}`) vs.sel = null;

  const head = `<div class="client-head band" style="--c:${c.color}">
      <div class="band-top">
        <a class="icon-btn" href="#/clientes" aria-label="Voltar">${ICON.back}</a>
        ${clientBadge(c, 44)}
        <div class="grow"><h1 class="ellipsis">${esc(c.name)}</h1></div>${healthBadge(h)}
      </div>
      <div class="month-switch in-band">${all ? `<button data-go="${currentYM()}" aria-label="Voltar para o mês atual">${ICON.chevL}</button>` : `<button data-go="${ymAdd(ym, -1)}" aria-label="Mês anterior">${ICON.chevL}</button>`}<button class="lbl" data-months aria-label="Escolher o mês">${all ? 'Todos os meses' : ymLabel(ym)}${ICON.chevD.replace('<svg', '<svg width="15" height="15"')}</button>${all ? '<span class="ms-pad"></span>' : `<button data-go="${ymAdd(ym, 1)}" aria-label="Próximo mês">${ICON.chevR}</button>`}</div>
    </div>`;

  if (all) return `<div class="container">${head}${renderAllMonths(c)}</div>`;

  // Mês ainda não baixado neste aparelho: busca agora (nunca mostra "Iniciar" para um mês que talvez já exista)
  const ls = needMonths([id], [ym]);
  if (ls === 'loading') return `<div class="container">${head}<div class="spacer"></div>${loadingCard(`Carregando ${ymLabel(ym)}…`)}</div>`;
  if (ls === 'error') return `<div class="container">${head}<div class="spacer"></div>${errorCard(`Sem internet: ${ymLabel(ym)} ainda não foi baixado para este aparelho.`, 'data-retry')}</div>`;
  const items = monthItems(id, ym);

  if (!items.length) {
    const prevYm = state.items.filter(i => i.client_id === id && i.ym < ym && !i.deleted_at).map(i => i.ym).sort().pop();
    const carry = prevYm ? state.items.filter(i => i.client_id === id && i.ym === prevYm && isOpen(i) && i.status !== 'nao').length : 0;
    return `<div class="container">${head}
      <div class="card pad" style="text-align:center;padding:32px 18px">
        <div class="empty-ic">${ICON.calendar}</div>
        <h2 style="margin:8px 0 6px">${ymLabel(ym)} ainda não começou</h2>
        <p class="muted">O mês é criado a partir do modelo das 16 seções${carry ? `, e <b>${carry} pendência(s)</b> abertas de ${ymName(prevYm)} vêm junto com o selo "veio de ${ymName(prevYm)}"` : ''}.</p>
        <button class="btn primary" data-start="${ym}">Iniciar ${ymName(ym)}</button>
      </div></div>`;
  }

  const tabs = `<div class="tabs-bar"><div class="tabs" role="tablist"><button role="tab" class="${vs.tab === 'lista' ? 'on' : ''}" data-tab="lista">Pendências</button><button role="tab" class="${vs.tab === 'quadro' ? 'on' : ''}" data-tab="quadro">Quadro</button><button role="tab" class="${vs.tab === 'painel' ? 'on' : ''}" data-tab="painel">${ICON.chart.replace('<svg', '<svg width="15" height="15"')} Painel</button></div>
    ${vs.tab === 'painel' && isAdmin() ? `<button class="btn sm" data-pdf>${ICON.pdf} PDF</button>` : ''}</div>`;
  if (vs.tab === 'painel') {
    // o Painel compara com os últimos 6 meses: baixa os que faltam (os números aparecem quando chegarem)
    needMonths([id], Array.from({ length: 6 }, (_, i) => ymAdd(ym, i - 5)));
    return `<div class="container">${head}${tabs}${renderPainel(id, ym)}</div>`;
  }
  if (vs.tab === 'quadro') return `<div class="container wide">${head}${tabs}${renderQuadro(id, ym)}</div>`;

  const st = monthStats(items);
  // Números do mês numa faixa compacta, com a distribuição logo abaixo
  const kpis = `<div class="card kstrip">
    <div class="ks-row">
      <div class="ks"><b>${st.pct}%</b><span>Concluído · ${st.done}/${st.total}</span></div>
      <div class="ks ${st.overdue ? 'alert' : ''}"><b>${st.overdue}</b><span>Atrasadas</span></div>
      <div class="ks"><b>${st.by.cli}</b><span>Com o cliente</span></div>
      <div class="ks"><b>${st.avg === null ? '–' : st.avg.toFixed(1).replace('.', ',')}</b><span>Dias p/ resolver</span></div>
    </div>
    ${stackBar(st.by)}${legend(st.by)}
    ${st.carriedIn || st.carriedOut ? `<div class="small muted" style="margin-top:8px">${st.carriedIn ? `↘ ${st.carriedIn} vieram do mês anterior` : ''}${st.carriedIn && st.carriedOut ? ' · ' : ''}${st.carriedOut ? `↗ ${st.carriedOut} passaram para ${ymName(ymAdd(ym, 1))}` : ''}</div>` : ''}
  </div>`;

  // Barra do cliente: uma ação principal visível e o resto no "…" (padrão do iPhone)
  const toolbar = vs.sel ? '' : `<div class="toolbar" style="margin-top:12px">
    <button class="btn sm primary" data-add>${ICON.plus} Pendência</button>
    <div class="grow"></div>
    <button class="btn sm icon-only" data-more aria-label="Mais ações" title="Mais ações">${ICON.more}</button>
  </div>`;
  const chips = `<div class="chips" style="margin-top:10px">
    ${[['all', 'Tudo'], ['pend', 'Só pendências'], ['late', 'Atrasadas'], ['cli', `${statusChip('cli', 14)} Com o cliente`], ['mine', 'Comigo'], ['focus', `${ICON.star.replace('<svg', '<svg width="13" height="13"')} Foco`]].map(([k, l]) => `<button class="chip ${vs.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}
  </div>`;

  const pass = (it) => {
    if (vs.filter === 'all') return true;
    if (isInfo(it)) return false;
    if (vs.filter === 'pend') return isPendencia(it);
    if (vs.filter === 'late') return dueState(it) === 'overdue';
    if (vs.filter === 'cli') return isOpen(it) && it.status === 'cli';
    if (vs.filter === 'mine') return isOpen(it) && it.assignee_id === state.me.id;
    if (vs.filter === 'focus') return isOpen(it) && !!it.focus;
    return true;
  };
  const selecting = !!vs.sel;
  const row = (i, extra) => selecting && !isInfo(i) && i.status && !i.carried_to ? itemRow(i, { ...extra, select: true, selected: vs.sel.has(i.id) }) : itemRow(i, extra);

  const sections = clientSections(c).map(sec => {
    const own = items.filter(i => i.section === sec.n).sort((a, b) => (a.position || 0) - (b.position || 0));
    const auto = sec.type === 'cliente' ? items.filter(i => i.section !== 13 && isOpen(i) && i.status === 'cli') : [];
    const vis = own.filter(pass), visAuto = selecting ? [] : auto.filter(pass);
    if (vs.filter !== 'all' && !vis.length && !visAuto.length) return '';
    const key = `${id}:${ym}:${sec.n}`;
    const allDone = own.length && own.every(i => isInfo(i) || i.status === 'ok' || i.carried_to) && !auto.length;
    const closed = vs.collapsed[key] ?? (vs.filter === 'all' && allDone);
    const dots = own.filter(i => !isInfo(i) && i.status && !i.carried_to).slice(0, 12).map(i => `<i style="background:${STATUS[i.status].color}"></i>`).join('');
    return `<div class="card sec ${closed ? 'closed' : ''}" data-key="sec-${sec.n}">
      <button class="sec-head" data-toggle="${key}" data-sec-swipe="${sec.n}"><span class="sec-num">${sec.num}</span><span class="sec-name">${esc(sectionTitle(sec, ym))}</span><span class="sec-dots">${dots}</span><span class="sec-chev">${ICON.chevD.replace('<svg', '<svg width="18" height="18"')}</span></button>
      <div class="sec-body">
        ${vis.map(i => row(i)).join('')}
        ${!vis.length && !visAuto.length ? `<div class="item muted small">Nada nesta seção.</div>` : ''}
        ${visAuto.length ? `<div class="sec-auto">Automático: tudo que está ${statusChip('cli', 13)} Aguardando cliente nas outras seções</div>${visAuto.map(i => itemRow(i, { showClient: false }).replace('<div class="title">', `<div class="faint small">${secNum(id, i.section)} · ${esc(sectionTitle(sectionDef(i.section), ym))}</div><div class="title">`)).join('')}` : ''}
        ${selecting ? '' : `<div class="sec-foot"><button class="btn sm" data-add-sec="${sec.n}">${ICON.plus} Adicionar ${sec.type === 'lista' ? 'conteúdo' : 'item'}</button></div>`}
      </div>
    </div>`;
  }).join('');

  const addTopic = isAdmin() && vs.filter === 'all' && !selecting ? `<button class="btn block add-topic" data-add-topic>${ICON.plus} Adicionar tópico</button>
    <p class="faint small" style="text-align:center;margin:8px 0 0">Para mudar a posição de um tópico, segure o dedo (ou o botão do mouse) sobre o título e arraste. Para excluir, arraste o título para a esquerda.</p>` : '';
  const selBar = selecting ? selectionBar(items.filter(i => !isInfo(i) && i.status && !i.carried_to && pass(i))) : '';
  return `<div class="container">${head}${tabs}<div class="spacer"></div>${kpis}${toolbar}${chips}${sections ? `<div data-secs data-can-reorder="${isAdmin() && vs.filter === 'all' && !selecting ? 1 : 0}">${sections}</div>` : ''}${sections ? '' : empty('filter', 'Nada com este filtro', 'Toque em "Tudo" para ver todos os tópicos.')}${addTopic}${selBar}</div>`;
}

/* ---------- Ações em lote ---------- */
function selectionBar(selectable) {
  const n = vs.sel.size;
  const allOn = selectable.length && selectable.every(i => vs.sel.has(i.id));
  return `<div class="sel-bar" role="toolbar" aria-label="Ações para os itens selecionados">
    <div class="sel-top"><b>${n ? `${n} ${n === 1 ? 'selecionado' : 'selecionados'}` : 'Toque nos itens para selecionar'}</b>
      <button class="btn sm" data-sel-all>${allOn ? 'Desmarcar todos' : 'Marcar todos'}</button>
      <button class="btn sm" data-sel-cancel>Concluir</button></div>
    <div class="sel-actions">
      <button class="btn sm" data-bulk="status" ${n ? '' : 'disabled'}>Status</button>
      <button class="btn sm" data-bulk="assignee" ${n ? '' : 'disabled'}>Responsável</button>
      <button class="btn sm" data-bulk="due" ${n ? '' : 'disabled'}>Prazo</button>
      <button class="btn sm" data-bulk="focus" ${n ? '' : 'disabled'}>${ICON.star} Foco</button>
      ${isAdmin() ? `<button class="btn sm danger" data-bulk="delete" ${n ? '' : 'disabled'}>${ICON.trash} Excluir</button>` : ''}
    </div>
  </div>`;
}

async function applyBulk(ids, patchOf, label) {
  let ok = 0, fail = 0;
  for (const id of ids) {
    const it = item(id); if (!it) continue;
    const patch = patchOf(it); if (!patch) continue;
    try { await updateItem(id, patch); ok++; } catch (e) { console.warn(e); fail++; }
  }
  if (fail) toast(`${label}: ${ok} alterado(s), ${fail} não puderam ser salvos`, { type: 'err', ms: 6000 });
  else toast(`${label} em ${ok} ${ok === 1 ? 'item' : 'itens'}`);
}

function bulkAction(kind, clientId) {
  const ids = [...vs.sel];
  if (!ids.length) return;
  const done = () => { vs.sel = null; closeSheet(); window.dispatchEvent(new Event('rerender')); };
  if (kind === 'status') {
    openSheet(() => `<div class="sheet-head"><h2 class="grow">Status de ${ids.length} ${ids.length === 1 ? 'item' : 'itens'}</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <div class="status-list">${STATUS_ORDER.map(k => `<button class="status-opt" style="--sc:${STATUS[k].color}" data-k="${k}"><span class="st ${k}" style="--sc:${STATUS[k].color}">${statusIcon(k, 12)}</span><span class="grow">${STATUS[k].label}</span></button>`).join('')}</div>`, {
      onMount: (el) => { el.querySelector('[data-close]').onclick = closeSheet; el.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => { const k = b.dataset.k; done(); await applyBulk(ids, () => ({ status: k }), `${STATUS[k].label}`); }); },
    });
  } else if (kind === 'assignee') {
    const people = state.profiles.filter(p => p.active !== false && canSee(clientId, p));
    openSheet(() => `<div class="sheet-head"><h2 class="grow">Responsável de ${ids.length} ${ids.length === 1 ? 'item' : 'itens'}</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <div class="people-pick"><button class="person-opt" data-p=""><span class="av" style="--pc:var(--faint)">–</span>Ninguém</button>${people.map(p => `<button class="person-opt" data-p="${p.id}">${avSpan(p)}${esc(p.name)}</button>`).join('')}</div>`, {
      onMount: (el) => { el.querySelector('[data-close]').onclick = closeSheet; el.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => { const v = b.dataset.p || null; done(); await applyBulk(ids, () => ({ assignee_id: v }), v ? `Responsável: ${person(v)?.name.split(' ')[0]}` : 'Sem responsável'); }); },
    });
  } else if (kind === 'due') {
    openSheet(() => `<div class="sheet-head"><h2 class="grow">Prazo de ${ids.length} ${ids.length === 1 ? 'item' : 'itens'}</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <div class="field"><span>Novo prazo</span>${dateBtn('data-d', '')}</div>
      <div class="grid2" style="margin-top:12px"><button class="btn block" data-none>Sem prazo</button><button class="btn primary block" data-ok>Aplicar</button></div>`, {
      onMount: (el) => {
        el.querySelector('[data-close]').onclick = closeSheet;
        el.querySelector('[data-none]').onclick = async () => { done(); await applyBulk(ids, () => ({ no_due: true, due_date: null }), 'Sem prazo'); };
        el.querySelector('[data-ok]').onclick = async () => { const v = el.querySelector('[data-d]').value; if (!v) return toast('Escolha a data do prazo'); done(); await applyBulk(ids, () => ({ due_date: v, no_due: false }), `Prazo ${fmtDM(v)}`); };
      },
    });
  } else if (kind === 'focus') {
    const anyOff = ids.some(id => !item(id)?.focus);
    done(); applyBulk(ids, () => ({ focus: anyOff }), anyOff ? 'Foco da semana marcado' : 'Foco da semana desmarcado');
  } else if (kind === 'delete') {
    confirmSheet(`Excluir ${ids.length} ${ids.length === 1 ? 'item' : 'itens'}?`, 'Eles vão para a lixeira e podem ser restaurados em até 30 dias.', 'Excluir', true).then(async (ok) => {
      if (!ok) return;
      vs.sel = null; window.dispatchEvent(new Event('rerender'));
      let n = 0; for (const id of ids) { try { await deleteItem(id); n++; } catch (e) { console.warn(e); } }
      toast(`${n} ${n === 1 ? 'item enviado' : 'itens enviados'} para a lixeira`);
    });
  }
}

/* ---------- Todos os meses ---------- */
function renderAllMonths(c) {
  if (!isClientFullyLoaded(c.id)) {
    ensureClientAll(c.id).catch(() => { vs.allErr = c.id; window.dispatchEvent(new Event('rerender')); });
    if (vs.allErr === c.id) return `<div class="spacer"></div>${errorCard('Sem internet: o histórico completo deste cliente ainda não foi baixado.', 'data-retry-all')}`;
    return `<div class="spacer"></div>${loadingCard('Carregando todos os meses…')}`;
  }
  const months = clientMonthList(c.id);
  if (!months.length) return `<div class="spacer"></div>${empty('calendar', 'Nenhum mês iniciado ainda', 'Use as setas para escolher um mês e iniciá-lo.')}`;
  const live = state.items.filter(i => i.client_id === c.id && !i.deleted_at);
  const st = monthStats(live);
  const open = live.filter(isOpen).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'));
  const pend = open.filter(isPendencia);
  return `<div class="spacer"></div>
    <div class="card kstrip"><div class="ks-row">
      <div class="ks"><b>${months.length}</b><span>${months.length === 1 ? 'Mês' : 'Meses'}</span></div>
      <div class="ks"><b>${st.pct}%</b><span>Concluído · ${st.done}/${st.total}</span></div>
      <div class="ks ${st.overdue ? 'alert' : ''}"><b>${st.overdue}</b><span>Atrasadas</span></div>
      <div class="ks"><b>${pend.length}</b><span>Pendências abertas</span></div>
    </div></div>
    <div class="section-title">Meses</div>
    <div class="card list">${months.map(m => `<a class="list-row month-row" href="#/cliente/${c.id}/${m.ym}">
      <span class="grow"><b>${ymLabel(m.ym)}</b><div class="rank-bar"><span style="width:${m.pct}%"></span></div><div class="muted small">${m.pct}% concluído · ${m.done}/${m.total}${m.open ? ` · ${m.open} em aberto` : ''}${m.overdue ? ` · <span style="color:var(--danger)">${m.overdue} atrasadas</span>` : ''}</div></span>
      <span class="chev">${ICON.chevR}</span></a>`).join('')}</div>
    ${pend.length ? `<div class="section-title">Pendências abertas de todos os meses <span class="count">${pend.length}</span></div>
    <div class="card list">${pend.slice(0, 150).map(i => itemRow(i).replace('<div class="title">', `<div class="faint small">${ymLabel(i.ym)} · ${secNum(c.id, i.section)} ${esc(sectionTitle(sectionDef(i.section), i.ym))}</div><div class="title">`)).join('')}</div>` : ''}`;
}

/* ---------- Escolher mês ---------- */
function pickMonth(id, cur) {
  const months = clientMonthList(id);
  openSheet(() => `<div class="sheet-head"><h2 class="grow">Escolher mês</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
    <div class="card list">
      <button class="list-row opt-row ${cur === 'todos' ? 'on' : ''}" data-m="todos"><span class="grow"><b>Todos os meses</b><div class="muted small">Resumo de cada mês e as pendências abertas de todos</div></span><span class="so-check">${cur === 'todos' ? ICON.check : ''}</span></button>
      ${months.map(m => `<button class="list-row opt-row ${cur === m.ym ? 'on' : ''}" data-m="${m.ym}"><span class="grow"><b>${ymLabel(m.ym)}</b><div class="muted small">${m.total ? `${m.pct}% concluído${m.open ? ` · ${m.open} em aberto` : ''}` : 'sem itens'}${!DEMO && !isMonthLoaded(id, m.ym) ? ' · baixa ao abrir' : ''}</div></span><span class="so-check">${cur === m.ym ? ICON.check : ''}</span></button>`).join('')}
    </div>
    <div class="field" style="margin-top:12px"><span>Outro mês</span><label class="date-btn">${ICON.calendar}<span class="db-t">Escolher no calendário</span><input type="month" class="input" data-other value=""></label></div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { closeSheet(); location.hash = `#/cliente/${id}/${b.dataset.m}`; });
      el.querySelector('[data-other]').onchange = (e) => { if (e.target.value) { closeSheet(); location.hash = `#/cliente/${id}/${e.target.value}`; } };
    },
  });
}

/* ---------- Mais ações (…) ---------- */
function moreActions(id, ym) {
  const acts = [
    isAdmin() && ['pdf', ICON.pdf, 'Relatório em PDF', 'Completo ou para o cliente'],
    isAdmin() && ['txt', ICON.whats, 'Texto para WhatsApp', 'Pronto para colar no grupo'],
    ['imp', ICON.import, 'Importar do WhatsApp', 'Cole a lista e o app separa os itens'],
    ['sel', ICON.select, 'Selecionar vários', 'Mudar status, responsável ou prazo de uma vez'],
    ['all', ICON.calendar, 'Ver todos os meses', 'Resumo de cada mês e pendências abertas'],
    isAdmin() && ['topics', ICON.eye, 'Tópicos deste cliente', 'Adicionar, excluir e trazer de volta'],
  ].filter(Boolean);
  openSheet(() => `<div class="sheet-head"><h2 class="grow">Mais ações</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
    <div class="card list">${acts.map(([k, ic, t, sub]) => `<button class="list-row opt-row" data-act="${k}"><span class="act-ic">${ic}</span><span class="grow"><b>${t}</b><div class="muted small">${sub}</div></span><span class="chev">${ICON.chevR}</span></button>`).join('')}</div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
        const k = b.dataset.act; closeSheet();
        if (k === 'pdf') setTimeout(() => openReport({ clientId: id, ym, mode: 'pdf' }), 220);
        if (k === 'txt') setTimeout(() => openReport({ clientId: id, ym, mode: 'text' }), 220);
        if (k === 'imp') setTimeout(() => openImport(id, ym), 220);
        if (k === 'sel') { startSelect(id, ym); }
        if (k === 'all') location.hash = `#/cliente/${id}/todos`;
        if (k === 'topics') setTimeout(() => manageTopics(id), 220);
      });
    },
  });
}
function startSelect(id, ym) {
  vs.sel = new Set(); vs.selKey = `${id}|${ym}`; vs.tab = 'lista';
  window.dispatchEvent(new Event('rerender'));
}

export function mountCliente(root, id, ym) {
  ym ||= currentYM();
  const rr = () => window.dispatchEvent(new Event('rerender'));
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { vs.tab = b.dataset.tab; vs.sel = null; rr(); });
  if (vs.tab === 'painel') mountPainel(root);
  if (vs.tab === 'quadro') mountQuadro(root);
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = `#/cliente/${id}/${b.dataset.go}`; });
  const months = root.querySelector('[data-months]'); if (months) months.onclick = () => pickMonth(id, ym);
  const retry = root.querySelector('[data-retry]'); if (retry) retry.onclick = () => { retryMonths([id], [ym]).catch(() => {}); rr(); };
  const retryAll = root.querySelector('[data-retry-all]'); if (retryAll) retryAll.onclick = () => { vs.allErr = null; rr(); };
  const start = root.querySelector('[data-start]');
  if (start) start.onclick = async (e) => {
    const btn = e.currentTarget; if (btn.disabled) return; btn.disabled = true; const label = btn.textContent; btn.textContent = 'Iniciando…';
    try { await createMonth(id, ym); toast(`${ymLabel(ym)} iniciado`); }
    catch (err) { console.warn(err); btn.disabled = false; btn.textContent = label; toast('Não foi possível iniciar o mês: ' + (err?.message || err), { type: 'err', ms: 7000 }); }
  };
  root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
    const sec = b.closest('.sec'); const closed = !sec.classList.contains('closed');
    sec.classList.toggle('closed', closed); vs.collapsed[b.dataset.toggle] = closed;
  });
  root.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { vs.filter = b.dataset.filter; rr(); });
  const add = root.querySelector('[data-add]'); if (add) add.onclick = () => quickAdd({ clientId: id, ym });
  root.querySelectorAll('[data-add-sec]').forEach(b => b.onclick = () => quickAdd({ clientId: id, ym, section: Number(b.dataset.addSec) }));
  root.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => openReport({ clientId: id, ym, mode: 'pdf' }));
  const more = root.querySelector('[data-more]'); if (more) more.onclick = () => moreActions(id, ym);
  const selStart = root.querySelector('[data-sel-start]'); if (selStart) selStart.onclick = () => startSelect(id, ym);
  // seleção
  root.querySelectorAll('[data-sel-item]').forEach(r => {
    r.onclick = () => { const k = r.dataset.selItem; if (vs.sel.has(k)) vs.sel.delete(k); else vs.sel.add(k); rr(); };
    r.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); r.click(); } };
  });
  const selAll = root.querySelector('[data-sel-all]');
  if (selAll) selAll.onclick = () => {
    const rows = [...root.querySelectorAll('[data-sel-item]')].map(r => r.dataset.selItem);
    const allOn = rows.length && rows.every(k => vs.sel.has(k));
    rows.forEach(k => allOn ? vs.sel.delete(k) : vs.sel.add(k)); rr();
  };
  const selCancel = root.querySelector('[data-sel-cancel]'); if (selCancel) selCancel.onclick = () => { vs.sel = null; rr(); };
  root.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => bulkAction(b.dataset.bulk, id));
  root.querySelectorAll('[data-add-topic]').forEach(b => b.onclick = () => addTopicSheet(id));
  root.querySelectorAll('[data-sec-swipe]').forEach(h => { bind(h, 'swipe-left', () => confirmRemoveTopic(id, Number(h.dataset.secSwipe))); bind(h, 'contextmenu', (e) => e.preventDefault()); });
  const secs = root.querySelector('[data-secs]');
  if (secs) bind(secs, 'reorder', async (e) => {
    const { n, before } = e.detail;
    try {
      await moveClientSection(id, n, before);
      const s = clientSections(id).find(x => x.n === n);
      if (s) toast(`${sectionTitle(s, ym)} agora é o ${s.num}`);
    } catch (err) { console.error(err); toast('Não foi possível mudar a posição: ' + (err?.message || err), { type: 'err', ms: 6000 }); }
  });
}

export function confirmRemoveTopic(id, n) {
  if (!isAdmin()) return toast('Só quem é administrador pode excluir tópicos. Peça para a Karoline liberar.', { type: 'err', ms: 4500 });
  const c = client(id), sec = clientSections(c).find(s => s.n === n); if (!sec) return;
  const qtd = state.items.filter(i => i.client_id === id && i.section === n && !i.deleted_at).length;
  confirmSheet(`Excluir o tópico "${sectionTitle(sec, currentYM())}"?`,
    `Ele sai só de ${c.name}; os outros clientes não mudam. ${qtd ? `Os ${qtd} item(ns) dele vão para a lixeira (dá para restaurar por 30 dias). ` : ''}A numeração dos tópicos é refeita sozinha.`,
    'Excluir tópico', true).then(async (ok) => {
      if (!ok) return;
      try { await removeClientSection(id, n); toast('Tópico excluído'); }
      catch (e) { console.error(e); toast('Não foi possível excluir o tópico: ' + (e?.message || e), { type: 'err', ms: 6000 }); }
    });
}

export function addTopicSheet(id) {
  const list = clientSections(id);
  openSheet(() => `<div class="sheet-head"><div class="grow"><h2>Novo tópico</h2><div class="muted small">Só para ${esc(client(id).name)}. A numeração é refeita sozinha.</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
    <label class="field"><span>Nome do tópico</span><input class="input" data-t placeholder="Ex.: YouTube, Site, Eventos…" maxlength="60"></label>
    <label class="field"><span>Posição</span><select class="input" data-after>
      <option value="0">No início (vira o 01)</option>
      ${list.map(s => `<option value="${s.n}" ${s === list[list.length - 1] ? 'selected' : ''}>Depois de ${s.num} · ${esc(sectionTitle(s, currentYM()))}</option>`).join('')}
    </select></label>
    <button class="btn primary block" data-s>Adicionar tópico</button>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      setTimeout(() => el.querySelector('[data-t]').focus(), 50);
      el.querySelector('[data-s]').onclick = async () => {
        const title = el.querySelector('[data-t]').value.trim();
        if (!title) { el.querySelector('[data-t]').focus(); return toast('Escreva o nome do tópico'); }
        let sec;
        try { sec = await addClientSection(id, { title, afterN: Number(el.querySelector('[data-after]').value) }); }
        catch (e) { console.error(e); return toast('Não foi possível adicionar: ' + (e?.message || e), { type: 'err', ms: 6000 }); }
        closeSheet(); toast(`Tópico ${clientSections(id).find(s => s.n === sec.n)?.num} · ${title} adicionado`);
      };
    },
  });
}

function manageTopics(id) {
  const c = client(id);
  openSheet(() => {
    const list = clientSections(c);
    const removed = template().filter(s => (c.hidden_sections || []).includes(s.n));
    return `<div class="sheet-head"><div class="grow"><h2>Tópicos de ${esc(c.name)}</h2><div class="muted small">Só este cliente muda. A numeração é refeita sozinha.</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
    <div class="card list">${list.map(s => `<div class="list-row"><span class="sec-num">${s.num}</span><span class="grow">${esc(sectionTitle(s, currentYM()))}${s.n > 100 ? ' <span class="tag">deste cliente</span>' : ''}</span><button class="btn sm danger" data-rm="${s.n}" aria-label="Excluir">Excluir</button></div>`).join('')}</div>
    <button class="btn block" style="margin-top:10px" data-new>${ICON.plus} Adicionar tópico</button>
    ${removed.length ? `<div class="section-title">Excluídos deste cliente</div><div class="card list">${removed.map(s => `<div class="list-row"><span class="grow muted">${esc(sectionTitle(s, currentYM()))}</span><button class="btn sm" data-back="${s.n}">Trazer de volta</button></div>`).join('')}</div>` : ''}`;
  }, {
    onMount: (el, sheet) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelector('[data-new]').onclick = () => addTopicSheet(id);
      el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => confirmRemoveTopic(id, Number(b.dataset.rm)));
      el.querySelectorAll('[data-back]').forEach(b => b.onclick = async () => { try { await restoreClientSection(id, Number(b.dataset.back)); } catch (e) { return toast('Não foi possível trazer de volta: ' + (e?.message || e), { type: 'err', ms: 6000 }); } sheet.refresh(); toast('Tópico de volta'); });
    },
  });
}
