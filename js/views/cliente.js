import { esc, currentYM, ymLabel, ymAdd, ymName } from '../util.js';
import { isOpen, dueState, clientHealth, monthStats, sectionTitle, sectionNum, STATUS, isInfo, isPendencia } from '../model.js';
import { state, client, template, monthItems, createMonth, waitingDays, isAdmin, updateClient, clientSections, secNum, sectionDef, addClientSection, removeClientSection, restoreClientSection, moveClientSection } from '../store.js';
import { ICON, itemRow, healthBadge, stackBar, legend, empty, toast, openSheet, closeSheet, clientBadge, confirmSheet, statusChip } from '../ui.js';
import { quickAdd } from '../sheets.js';
import { openReport } from './relatorios.js';
import { openImport } from '../importer.js';
import { renderPainel, mountPainel } from './painel.js';
import { renderQuadro, mountQuadro } from './quadro.js';

const vs = { filter: 'all', collapsed: {}, tab: 'lista' };

export function renderCliente(id, ym) {
  const c = client(id);
  if (!c) return `<div class="container">${empty('clients', 'Cliente não encontrado', 'Ele pode ter sido arquivado ou excluído.')}</div>`;
  ym ||= currentYM();
  const items = monthItems(id, ym);
  const open = state.items.filter(i => i.client_id === id && isOpen(i));
  const h = clientHealth(open, waitingDays());

  const head = `<div class="client-head band" style="--c:${c.color}">
      <div class="band-top">
        <a class="icon-btn" href="#/clientes" aria-label="Voltar">${ICON.back}</a>
        ${clientBadge(c, 44)}
        <div class="grow"><h1 class="ellipsis">${esc(c.name)}</h1></div>${healthBadge(h)}
      </div>
      <div class="month-switch in-band"><button data-go="${ymAdd(ym, -1)}" aria-label="Mês anterior">${ICON.chevL}</button><span class="lbl">${ymLabel(ym)}</span><button data-go="${ymAdd(ym, 1)}" aria-label="Próximo mês">${ICON.chevR}</button></div>
    </div>`;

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
  if (vs.tab === 'painel') return `<div class="container">${head}${tabs}${renderPainel(id, ym)}</div>`;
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

  const toolbar = `<div class="toolbar" style="margin-top:12px">
    <button class="btn sm primary" data-add>${ICON.plus} Pendência</button>
    ${isAdmin() ? `<button class="btn sm" data-pdf>${ICON.pdf} PDF</button>
    <button class="btn sm" data-txt>${ICON.whats} Texto WhatsApp</button>` : ''}
    <button class="btn sm" data-imp>${ICON.import} Importar</button>
    ${isAdmin() ? `<button class="btn sm" data-hide>${ICON.eye} Tópicos</button>` : ''}
  </div>
  <div class="chips" style="margin-top:10px">
    ${[['all', 'Tudo'], ['pend', 'Só pendências'], ['late', 'Atrasadas'], ['cli', `${statusChip('cli', 14)} Com o cliente`], ['mine', 'Comigo']].map(([k, l]) => `<button class="chip ${vs.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}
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

  const sections = clientSections(c).map(sec => {
    const own = items.filter(i => i.section === sec.n).sort((a, b) => (a.position || 0) - (b.position || 0));
    const auto = sec.type === 'cliente' ? items.filter(i => i.section !== 13 && isOpen(i) && i.status === 'cli') : [];
    const vis = own.filter(pass), visAuto = auto.filter(pass);
    if (vs.filter !== 'all' && !vis.length && !visAuto.length) return '';
    const key = `${id}:${ym}:${sec.n}`;
    const allDone = own.length && own.every(i => isInfo(i) || i.status === 'ok' || i.carried_to) && !auto.length;
    const closed = vs.collapsed[key] ?? (vs.filter === 'all' && allDone);
    const dots = own.filter(i => !isInfo(i) && i.status && !i.carried_to).slice(0, 12).map(i => `<i style="background:${STATUS[i.status].color}"></i>`).join('');
    return `<div class="card sec ${closed ? 'closed' : ''}">
      <button class="sec-head" data-toggle="${key}" data-sec-swipe="${sec.n}"><span class="sec-num">${sec.num}</span><span class="sec-name">${esc(sectionTitle(sec, ym))}</span><span class="sec-dots">${dots}</span><span class="sec-chev">${ICON.chevD.replace('<svg', '<svg width="18" height="18"')}</span></button>
      <div class="sec-body">
        ${vis.map(i => itemRow(i)).join('')}
        ${!vis.length && !visAuto.length ? `<div class="item muted small">Nada nesta seção.</div>` : ''}
        ${visAuto.length ? `<div class="sec-auto">Automático: tudo que está ${statusChip('cli', 13)} Aguardando cliente nas outras seções</div>${visAuto.map(i => itemRow(i, { showClient: false }).replace('<div class="title">', `<div class="faint small">${secNum(id, i.section)} · ${esc(sectionTitle(sectionDef(i.section), ym))}</div><div class="title">`)).join('')}` : ''}
        <div class="sec-foot"><button class="btn sm" data-add-sec="${sec.n}">${ICON.plus} Adicionar ${sec.type === 'lista' ? 'conteúdo' : 'item'}</button></div>
      </div>
    </div>`;
  }).join('');

  const addTopic = isAdmin() && vs.filter === 'all' ? `<button class="btn block add-topic" data-add-topic>${ICON.plus} Adicionar tópico</button>
    <p class="faint small" style="text-align:center;margin:8px 0 0">Para mudar a posição de um tópico, segure o dedo (ou o botão do mouse) sobre o título e arraste. Para excluir, arraste o título para a esquerda.</p>` : '';
  return `<div class="container">${head}${tabs}<div class="spacer"></div>${kpis}${toolbar}${sections ? `<div data-secs data-can-reorder="${isAdmin() && vs.filter === 'all' ? 1 : 0}">${sections}</div>` : ''}${sections ? '' : empty('filter', 'Nada com este filtro', 'Toque em "Tudo" para ver todos os tópicos.')}${addTopic}</div>`;
}

export function mountCliente(root, id, ym) {
  ym ||= currentYM();
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { vs.tab = b.dataset.tab; window.dispatchEvent(new Event('rerender')); });
  if (vs.tab === 'painel') mountPainel(root);
  if (vs.tab === 'quadro') mountQuadro(root);
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = `#/cliente/${id}/${b.dataset.go}`; });
  root.querySelector('[data-start]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; const label = btn.textContent; btn.textContent = 'Iniciando…';
    try { await createMonth(id, ym); toast(`${ymLabel(ym)} iniciado`); }
    catch (err) { console.warn(err); btn.disabled = false; btn.textContent = label; toast('Não foi possível iniciar o mês: ' + (err?.message || err), { type: 'err', ms: 7000 }); }
  });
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
  root.querySelector('[data-hide]')?.addEventListener('click', () => manageTopics(id));
  root.querySelector('[data-add-topic]')?.addEventListener('click', () => addTopicSheet(id));
  root.querySelectorAll('[data-sec-swipe]').forEach(h => h.addEventListener('swipe-left', () => confirmRemoveTopic(id, Number(h.dataset.secSwipe))));
  root.querySelectorAll('[data-sec-swipe]').forEach(h => h.addEventListener('contextmenu', (e) => e.preventDefault()));
  root.querySelector('[data-secs]')?.addEventListener('reorder', async (e) => {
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
