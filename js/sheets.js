// Folhas de ação: detalhe do item, status rápido, nova pendência, notificações, busca.
import { esc, fmtDateTime, fmtDMY, currentYM, ymLabel, ymName, norm, today } from './util.js';
import { STATUS, STATUS_ORDER, statusIcon, isInfo, isOpen, daysOpen, sectionTitle, sectionNum } from './model.js';
import {
  state, person, client, item, sectionDef, template, itemComments, itemLogs, updateItem, addItem, addComment,
  deleteItem, isAdmin, activeClients, monthItems, createMonth, myNotifications, markAllRead, waitingDays,
} from './store.js';
import { ICON, avatar, statusDot, openSheet, closeSheet, toast, confirmSheet, hl, itemRow, infoValue } from './ui.js';

const statusOptions = (cur) => `<div class="status-grid">${STATUS_ORDER.map(k => {
  const s = STATUS[k];
  return `<button class="status-opt ${cur === k ? 'on' : ''}" style="--sc:${s.color}" data-set-status="${k}"><span class="st ${k}" style="--sc:${s.color}">${statusIcon(k, 12)}</span>${s.label}</button>`;
}).join('')}</div>`;

const peoplePick = (cur, attr = 'data-set-assignee') => `<div class="people-pick">
  <button class="person-opt ${!cur ? 'on' : ''}" ${attr}=""><span class="av" style="--pc:var(--faint)">–</span>Ninguém</button>
  ${state.profiles.filter(p => p.active !== false).map(p => `<button class="person-opt ${cur === p.id ? 'on' : ''}" ${attr}="${p.id}"><span class="av" style="--pc:${p.color}">${esc(p.initials)}</span>${esc(shortName(p))}</button>`).join('')}
</div>`;
const shortName = (p) => { const f = p.name.split(' ')[0]; return state.profiles.filter(x => x.name.split(' ')[0] === f).length > 1 ? p.name : f; };

/* ---------- Status rápido ---------- */
export function quickStatus(id) {
  const it = item(id); if (!it || isInfo(it)) return openItem(id);
  openSheet(() => `<div class="sheet-head"><div class="grow"><div class="muted small">${esc(client(it.client_id)?.name)} · ${esc(sectionTitle(sectionDef(it.section), it.ym))}</div><h2>${esc(it.title)}</h2></div></div>
    ${statusOptions(it.status)}
    <button class="btn block" style="margin-top:12px" data-more>Abrir detalhes, prazo e comentários</button>`, {
    onMount: (el) => {
      el.querySelectorAll('[data-set-status]').forEach(b => b.onclick = async () => {
        closeSheet(); await updateItem(id, { status: b.dataset.setStatus }); toast(`${STATUS[b.dataset.setStatus].emoji} ${STATUS[b.dataset.setStatus].label}`);
      });
      el.querySelector('[data-more]').onclick = () => openItem(id);
    },
  });
}

/* ---------- Detalhe do item ---------- */
export function openItem(id) {
  const render = () => {
    const it = item(id);
    if (!it) return `<div class="empty">Item não encontrado.</div>`;
    const c = client(it.client_id);
    const sec = sectionDef(it.section);
    const comments = itemComments(id);
    const logs = itemLogs(id);
    const info = isInfo(it);
    const isList = it.kind === 'conteudo';
    return `
      <div class="sheet-head">
        <div class="grow">
          <div class="muted small row" style="gap:6px"><i style="width:8px;height:8px;border-radius:50%;background:${c?.color};display:inline-block"></i>${esc(c?.name)} · ${ymLabel(it.ym)} · ${sectionNum(it.section)} ${esc(sectionTitle(sec, it.ym))}</div>
        </div>
        <button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button>
      </div>
      <label class="field"><span>Título</span><input class="input" data-f="title" value="${esc(it.title)}"></label>
      ${info ? infoField(it) : `<div class="field"><span>Status</span>${statusOptions(it.status)}</div>`}
      ${it.deleted_at ? `<div class="banner">Este item está na lixeira.</div>` : ''}
      ${it.carried_from ? `<div class="banner">Pendência que veio de ${ymName(it.carried_from)}.</div>` : ''}
      ${it.carried_to ? `<div class="banner">Esta pendência passou para ${ymName(it.carried_to)}. Atualize por lá.</div>` : ''}
      ${!info ? `
      <div class="field"><span>Responsável</span>${peoplePick(it.assignee_id)}</div>
      <div class="grid2">
        <label class="field"><span>Prazo</span><input type="date" class="input" data-f="due_date" value="${it.due_date || ''}" ${it.no_due ? 'disabled' : ''}></label>
        <label class="field" style="align-self:end;padding-bottom:12px"><span class="check"><input type="checkbox" data-f="no_due" ${it.no_due ? 'checked' : ''}> Sem prazo</span></label>
      </div>` : ''}
      ${isList || it.record_date || it.post_date ? `
      <div class="grid2">
        <label class="field"><span>Data de gravação</span><input type="date" class="input" data-f="record_date" value="${it.record_date || ''}"></label>
        <label class="field"><span>Data de postagem</span><input type="date" class="input" data-f="post_date" value="${it.post_date || ''}"></label>
      </div>` : ''}
      <label class="field"><span>Observações</span><textarea class="input" data-f="notes" placeholder="Detalhes, combinados, o que falta…">${esc(it.notes || '')}</textarea></label>
      <label class="field"><span>Link (Drive, Canva, referência)</span>
        <div class="row"><input class="input" data-f="link" placeholder="https://" value="${esc(it.link || '')}">${it.link ? `<a class="icon-btn" href="${esc(it.link)}" target="_blank" rel="noopener" aria-label="Abrir link">${ICON.link}</a>` : ''}</div></label>

      <div class="card pad small muted" style="display:grid;gap:8px">
        <div class="row">${avatar(it.created_by, { text: 'criou este item', at: it.created_at })}<span>Criado por <b style="color:var(--text)">${esc(person(it.created_by)?.name || '—')}</b> em ${fmtDateTime(it.created_at)}</span></div>
        ${it.updated_by ? `<div class="row">${avatar(it.updated_by, { text: 'fez a última alteração', at: it.updated_at })}<span>Última alteração por <b style="color:var(--text)">${esc(person(it.updated_by)?.name || '—')}</b> em ${fmtDateTime(it.updated_at)}</span></div>` : ''}
        ${!info && isOpen(it) ? `<div>Aberto há <b style="color:var(--text)">${daysOpen(it)} dia(s)</b>${it.status === 'cli' && daysOpen(it) >= waitingDays() ? ' · <span class="tag wait">aguardando cliente</span>' : ''}</div>` : ''}
        ${it.completed_at && it.status === 'ok' ? `<div>Concluído em ${fmtDateTime(it.completed_at)}</div>` : ''}
      </div>

      <div class="section-title">Comentários <span class="count">${comments.length}</span></div>
      ${comments.map(cm => `<div class="comment">${avatar(cm.author_id, { size: 'lg', text: 'comentou', at: cm.created_at })}<div class="bubble"><div class="who"><b>${esc(person(cm.author_id)?.name || '—')}</b> · ${fmtDateTime(cm.created_at)}</div>${hl(cm.body)}</div></div>`).join('') || '<div class="muted small">Nenhum comentário ainda.</div>'}
      <div class="chips" style="margin-top:8px">${state.profiles.filter(p => p.active !== false && p.id !== state.me.id).map(p => `<button class="chip" data-mention="${esc(p.name.split(' ')[0])}">@${esc(p.name.split(' ')[0])}</button>`).join('')}</div>
      <div class="comment-box"><textarea class="input" data-comment placeholder="Escreva um comentário… use @ para avisar alguém"></textarea><button class="btn primary" data-send aria-label="Enviar">${ICON.send}</button></div>

      <div class="section-title">Histórico deste item <span class="count">${logs.length}</span></div>
      <div class="card list">${logs.map(l => `<div class="log-row">${avatar(l.user_id, { text: l.action, at: l.at })}<div class="grow"><div class="txt"><b>${esc(person(l.user_id)?.name || '—')}</b> ${esc(l.action)}${l.field ? ` <span class="muted">${esc(l.field)}</span>` : ''}</div>${l.old_value || l.new_value ? `<div class="chg">${l.old_value && l.old_value !== '—' ? `<s>${esc(l.old_value)}</s> →` : ''} <span>${esc(l.new_value || '')}</span></div>` : ''}<div class="when">${fmtDateTime(l.at)}</div></div></div>`).join('') || '<div class="log-row muted small">Sem registros.</div>'}</div>

      ${isAdmin() && !it.deleted_at ? `<button class="btn block danger" style="margin-top:16px" data-del>${ICON.trash} Excluir (vai para a lixeira)</button>` : ''}
    `;
  };
  openSheet(render, { onMount: (el, sheet) => mountItem(el, sheet, id) });
}

function infoField(it) {
  const type = it.input_type === 'date' ? 'date' : it.input_type === 'number' ? 'number' : 'text';
  if (type === 'text') return `<label class="field"><span>Informação</span><textarea class="input" data-f="value">${esc(it.value || '')}</textarea></label>`;
  return `<label class="field"><span>Informação</span><input type="${type}" class="input" data-f="value" value="${esc(it.value || '')}" ${type === 'number' ? 'inputmode="numeric"' : ''}></label>`;
}

function mountItem(el, sheet, id) {
  el.querySelector('[data-close]').onclick = closeSheet;
  el.querySelectorAll('[data-set-status]').forEach(b => b.onclick = async () => { await updateItem(id, { status: b.dataset.setStatus }); sheet.refresh(); });
  el.querySelectorAll('[data-set-assignee]').forEach(b => b.onclick = async () => { await updateItem(id, { assignee_id: b.dataset.setAssignee || null }); sheet.refresh(); });
  el.querySelectorAll('[data-f]').forEach(inp => {
    const f = inp.dataset.f;
    const save = async () => {
      let v = inp.type === 'checkbox' ? inp.checked : inp.value.trim();
      if (f === 'title' && !v) { inp.value = item(id).title; return; }
      if (v === '' && f !== 'value' && f !== 'notes' && f !== 'link') v = null;
      const patch = { [f]: v };
      if (f === 'no_due' && v) patch.due_date = null;
      await updateItem(id, patch);
      inp.blur(); sheet.refresh();
    };
    inp.addEventListener('change', save);
  });
  const box = el.querySelector('[data-comment]');
  el.querySelectorAll('[data-mention]').forEach(b => b.onclick = () => { box.value = (box.value ? box.value.trimEnd() + ' ' : '') + '@' + b.dataset.mention + ' '; box.focus(); });
  el.querySelector('[data-send]').onclick = async () => {
    const v = box.value.trim(); if (!v) return;
    box.value = ''; box.blur();
    await addComment(id, v); sheet.refresh();
  };
  el.querySelector('[data-del]')?.addEventListener('click', async () => {
    const ok = await confirmSheet('Excluir item?', 'Ele vai para a lixeira e pode ser restaurado em até 30 dias.', 'Excluir', true);
    if (ok) { await deleteItem(id); toast('Item enviado para a lixeira'); }
  });
}

/* ---------- Nova pendência ---------- */
export function quickAdd({ clientId, ym, section } = {}) {
  const clients = activeClients();
  if (!clients.length) { toast(isAdmin() ? 'Cadastre um cliente em Ajustes primeiro' : 'Nenhum cliente cadastrado ainda'); return; }
  const f = { client_id: clientId || clients[0].id, ym: ym || currentYM(), section: section || 16, title: '', status: 'pend', assignee_id: null, due_date: '', no_due: false, record_date: '', post_date: '' };
  const render = () => {
    const c = client(f.client_id);
    const hidden = new Set(c?.hidden_sections || []);
    const secs = template().filter(s => !hidden.has(s.n) && s.type !== 'periodos');
    const sd = sectionDef(f.section);
    const isList = sd?.type === 'lista';
    return `<div class="sheet-head"><h2 class="grow">Nova pendência</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      <div class="grid2">
        <label class="field"><span>Cliente</span><select class="input" data-q="client_id">${clients.map(x => `<option value="${x.id}" ${x.id === f.client_id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Mês</span><input type="month" class="input" data-q="ym" value="${f.ym}"></label>
      </div>
      <label class="field"><span>Seção</span><select class="input" data-q="section">${secs.map(s => `<option value="${s.n}" ${s.n === f.section ? 'selected' : ''}>${sectionNum(s.n)} · ${esc(sectionTitle(s, f.ym))}</option>`).join('')}</select></label>
      <label class="field"><span>O que precisa ser feito?</span><input class="input" data-q="title" placeholder="Ex.: Reels aromaterapia" value="${esc(f.title)}" autocomplete="off"></label>
      <div class="field"><span>Status</span>${statusOptions(f.status)}</div>
      <div class="field"><span>Responsável</span>${peoplePick(f.assignee_id, 'data-qa')}</div>
      <div class="grid2">
        <label class="field"><span>Prazo</span><input type="date" class="input" data-q="due_date" value="${f.due_date}" ${f.no_due ? 'disabled' : ''}></label>
        <label class="field" style="align-self:end;padding-bottom:12px"><span class="check"><input type="checkbox" data-q="no_due" ${f.no_due ? 'checked' : ''}> Sem prazo</span></label>
      </div>
      ${isList ? `<div class="grid2">
        <label class="field"><span>Data de gravação</span><input type="date" class="input" data-q="record_date" value="${f.record_date}"></label>
        <label class="field"><span>Data de postagem</span><input type="date" class="input" data-q="post_date" value="${f.post_date}"></label></div>` : ''}
      <div class="err hidden" data-err></div>
      <button class="btn primary block" style="margin-top:10px" data-save>Adicionar</button>`;
  };
  openSheet(render, {
    onMount: (el, sheet) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-q]').forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' || inp.type === 'checkbox' || inp.type === 'month' ? 'change' : 'input', () => {
        const k = inp.dataset.q;
        f[k] = inp.type === 'checkbox' ? inp.checked : k === 'section' ? Number(inp.value) : inp.value;
        if (k === 'no_due' && f.no_due) f.due_date = '';
        if (['client_id', 'section', 'no_due', 'ym'].includes(k)) { inp.blur(); sheet.refresh(); }
      }));
      el.querySelectorAll('[data-set-status]').forEach(b => b.onclick = () => { f.status = b.dataset.setStatus; sheet.refresh(); });
      el.querySelectorAll('[data-qa]').forEach(b => b.onclick = () => { f.assignee_id = b.dataset.qa || null; sheet.refresh(); });
      el.querySelector('[data-save]').onclick = async () => {
        const err = el.querySelector('[data-err]');
        if (!f.title.trim()) { err.textContent = 'Escreva o que precisa ser feito.'; err.classList.remove('hidden'); return; }
        if (!f.due_date && !f.no_due) { err.textContent = 'Defina um prazo ou marque "Sem prazo".'; err.classList.remove('hidden'); return; }
        if (!f.ym) f.ym = currentYM();
        if (!monthItems(f.client_id, f.ym).length) await createMonth(f.client_id, f.ym);
        const kind = sectionDef(f.section)?.type === 'lista' ? 'conteudo' : 'etapa';
        await addItem({ client_id: f.client_id, ym: f.ym, section: f.section, kind, title: f.title.trim(), status: f.status, assignee_id: f.assignee_id, due_date: f.due_date || null, no_due: !!f.no_due, record_date: f.record_date || null, post_date: f.post_date || null });
        closeSheet(); toast('Pendência adicionada');
      };
      setTimeout(() => { if (!f.title) el.querySelector('[data-q="title"]')?.focus(); }, 250);
    },
  });
}

/* ---------- Notificações ---------- */
export function openNotifications() {
  const render = () => {
    const list = myNotifications().slice(0, 80);
    return `<div class="sheet-head"><h2 class="grow">Notificações</h2><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div>
      ${list.length ? list.map(n => `<button class="notif ${n.read ? '' : 'unread'}" data-n-item="${n.item_id || ''}">${n.actor_id ? avatar(n.actor_id, { size: 'lg' }) : '<span class="av lg" style="--pc:var(--accent)">!</span>'}<div class="grow"><div class="t">${esc(n.title)}</div><div class="b">${esc(n.body || '')}</div><div class="faint small">${fmtDateTime(n.created_at)}</div></div></button>`).join('') : '<div class="empty"><div class="big">🔔</div>Nada por aqui.</div>'}`;
  };
  openSheet(render, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-n-item]').forEach(b => b.onclick = (e) => { if (e.target.closest('.av')) return; if (b.dataset.nItem && item(b.dataset.nItem)) openItem(b.dataset.nItem); });
      setTimeout(markAllRead, 1200);
    },
  });
}

/* ---------- Busca global ---------- */
export function openSearch() {
  let q = '';
  const results = () => {
    if (q.trim().length < 2) return '<div class="muted small" style="padding:10px 2px">Digite pelo menos 2 letras. Busca em títulos, observações, clientes e responsáveis.</div>';
    const nq = norm(q);
    const hits = state.items.filter(it => !it.deleted_at && (norm(it.title).includes(nq) || norm(it.notes).includes(nq) || norm(client(it.client_id)?.name).includes(nq) || norm(person(it.assignee_id)?.name).includes(nq)))
      .sort((a, b) => b.ym.localeCompare(a.ym)).slice(0, 60);
    if (!hits.length) return '<div class="empty">Nada encontrado.</div>';
    return `<div class="card list">${hits.map(it => itemRow(it, { showClient: true, showSection: true }).replace('<div class="title">', `<div class="faint small">${ymLabel(it.ym)}</div><div class="title">`)).join('')}</div>`;
  };
  openSheet(() => `<div class="sheet-head"><div class="search-input grow">${ICON.search}<input class="input" data-s placeholder="Buscar pendências…" autocomplete="off"></div><button class="icon-btn" data-close aria-label="Fechar">${ICON.close}</button></div><div data-r>${results()}</div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      const inp = el.querySelector('[data-s]');
      inp.value = q;
      inp.oninput = () => { q = inp.value; el.querySelector('[data-r]').innerHTML = results(); };
      setTimeout(() => inp.focus(), 200);
    },
  });
}
