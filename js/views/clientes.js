import { esc, currentYM, ymLabel, ymAdd, ymName, today } from '../util.js';
import { STATUS, isOpen, isInfo, dueState, clientHealth, countByStatus, isPendencia, monthStats, daysOpen, dailyPct, sectionTitle, sectionNum, statusIcon } from '../model.js';
import { state, activeClients, waitingDays, isAdmin, monthItems, template, person } from '../store.js';
import { stackBar, healthBadge, empty, clientBadge, statusChip, avSpan } from '../ui.js';

const vs = { tab: 'contas' };
const ORDER = ['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'];
const tip = (s) => esc(s).replace(/\n/g, '&#10;');

function spark(values) {
  if (values.length < 2) return '';
  const w = 96, h = 30, n = values.length - 1;
  const pts = values.map((v, i) => `${(i / n * w).toFixed(1)},${(h - 3 - v / 100 * (h - 6)).toFixed(1)}`);
  const [lx, ly] = pts[pts.length - 1].split(',');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="3.5" fill="var(--accent)" stroke="var(--card)" stroke-width="2"/></svg>`;
}

export function renderClientes() {
  const clients = activeClients();
  const tabs = `<div class="tabs" role="tablist"><button role="tab" class="${vs.tab === 'contas' ? 'on' : ''}" data-ctab="contas">Contas</button><button role="tab" class="${vs.tab === 'geral' ? 'on' : ''}" data-ctab="geral">📊 Painel geral</button></div>`;
  const head = `<div class="page-head"><div><h1>Clientes</h1><div class="sub">${clients.length} contas acompanhadas</div></div>${isAdmin() ? `<a class="btn sm" href="#/ajustes/clientes">Gerenciar</a>` : ''}</div>${tabs}`;
  if (!clients.length) return `<div class="container">${head}${empty('clients', 'Nenhum cliente ainda', isAdmin() ? 'Cadastre o primeiro em Ajustes › Clientes.' : 'Nenhum cliente foi vinculado a você ainda. Assim que a Karoline ou o Pedro vincular, ele aparece aqui.')}</div>`;
  return `<div class="container">${head}${vs.tab === 'geral' ? renderGeral(clients) : renderContas(clients)}</div>`;
}

function renderContas(clients) {
  const ym = currentYM();
  const cards = clients.map(c => {
    const all = state.items.filter(i => i.client_id === c.id && !i.deleted_at);
    const open = all.filter(isOpen);
    const month = all.filter(i => i.ym === ym);
    const st = monthStats(month);
    const late = open.filter(i => dueState(i) === 'overdue').length;
    const wait = open.filter(i => i.status === 'cli').length;
    const h = clientHealth(open, waitingDays());
    return `<a class="card client-card" style="--c:${c.color}" href="#/cliente/${c.id}">
      <div class="row">${clientBadge(c, 44)}<div class="grow"><div class="name ellipsis">${esc(c.name)}</div><div class="muted small">${ymLabel(ym)}</div></div>${healthBadge(h)}</div>
      <div class="row" style="align-items:flex-end;margin:12px 0 10px">
        <div class="grow"><div class="cc-pct">${st.total ? st.pct + '%' : '–'}</div><div class="muted small">concluído no mês</div></div>
        ${spark(dailyPct(month, ym, today()))}
      </div>
      ${stackBar(countByStatus(month))}
      <div class="meta"><span><b>${open.filter(isPendencia).length}</b> pendências</span><span class="${late ? 'late' : ''}"><b>${late}</b> atrasadas</span><span><b>${wait}</b> com o cliente</span></div>
    </a>`;
  });
  return `<div class="client-grid" style="margin-top:12px">${cards.join('')}</div>`;
}

function renderGeral(clients) {
  const ym = currentYM(), prevYm = ymAdd(ym, -1);
  const rows = clients.map(c => {
    const items = monthItems(c.id, ym);
    const st = monthStats(items);
    const open = state.items.filter(i => i.client_id === c.id && isOpen(i));
    const waitLong = open.filter(i => i.status === 'cli' && daysOpen(i) >= waitingDays()).length;
    const h = clientHealth(open, waitingDays());
    const score = st.overdue * 3 + waitLong * 2 + (100 - st.pct) / 25;
    return { c, items, st, open, waitLong, h, score };
  });
  const all = rows.flatMap(r => r.items);
  const st = monthStats(all);
  const prevAll = clients.flatMap(c => monthItems(c.id, prevYm));
  const prev = prevAll.length ? monthStats(prevAll) : null;
  const attention = rows.filter(r => r.h !== 'green').length;
  const d = prev ? st.pct - prev.pct : null;

  const hero = `<section class="card chart hero-card bento-hero">
    <div class="chart-sub">Agência · concluído em ${ymLabel(ym)}</div>
    <div class="hero">${st.pct}<span>%</span></div>
    ${d === null ? '' : `<span class="delta ${d >= 0 ? 'good' : 'bad'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)} p.p. vs ${ymName(prevYm)}</span>`}
    <div class="meter"><span style="width:${st.pct}%"></span></div>
    <div class="chart-sub" style="margin-top:6px">${st.done} de ${st.total} itens em ${clients.length} contas</div>
  </section>`;
  const tiles = `<div class="tiles">
    <div class="card tile ${st.overdue ? 'alert' : ''}"><div class="tile-l">Atrasadas</div><div class="tile-v">${st.overdue}</div><span class="delta flat">em todas as contas</span></div>
    <div class="card tile"><div class="tile-l">Aguardando clientes</div><div class="tile-v">${st.by.cli}</div><span class="delta flat">${rows.reduce((a, r) => a + r.waitLong, 0)} há ${waitingDays()}+ dias</span></div>
    <div class="card tile"><div class="tile-l">Em andamento</div><div class="tile-v">${st.by.prod + st.by.aprov}</div><span class="delta flat">${st.by.aprov} aguardando aprovação</span></div>
    <div class="card tile ${attention ? 'warn' : ''}"><div class="tile-l">Contas em atenção</div><div class="tile-v">${attention}<span class="muted" style="font-size:0.9412rem">/${clients.length}</span></div><span class="delta flat">amarelo ou vermelho</span></div>
  </div>`;

  // Ranking de atenção
  const rank = [...rows].sort((a, b) => b.score - a.score);
  const rankHtml = `<div class="rank">${rank.map((r, i) => `<a class="rank-row" href="#/cliente/${r.c.id}">
      <span class="rank-n">${i + 1}</span>${clientBadge(r.c, 32)}
      <div class="grow" style="min-width:0"><div class="row" style="gap:6px"><b class="ellipsis">${esc(r.c.name)}</b>${healthBadge(r.h)}</div>
        <div class="rank-bar"><span style="width:${r.st.pct}%"></span></div>
        <div class="muted small">${r.st.pct}% concluído · <span ${r.st.overdue ? 'style="color:var(--danger)"' : ''}>${r.st.overdue} atrasadas</span> · ${r.st.by.cli} com o cliente</div></div></a>`).join('')}</div>`;

  // Mapa de calor: clientes × seções
  const secs = template();
  const heat = `<div class="heat-wrap"><table class="heat">
    <thead><tr><th></th>${secs.map(s => `<th><span tabindex="0" data-tip="${tip(`${sectionNum(s.n)} · ${sectionTitle(s, ym)}`)}">${sectionNum(s.n)}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><th><a href="#/cliente/${r.c.id}" class="row" style="gap:6px;color:inherit;text-decoration:none">${clientBadge(r.c, 22)}<span class="ellipsis">${esc(r.c.name)}</span></a></th>${secs.map(s => {
      if ((r.c.hidden_sections || []).includes(s.n)) return '<td><i class="hc hid"></i></td>';
      const l = r.items.filter(i => i.section === s.n && !isInfo(i) && i.status && !i.carried_to);
      if (!l.length) return '<td><i class="hc na"></i></td>';
      const done = l.filter(i => i.status === 'ok').length, p = Math.round(done / l.length * 100);
      const late = l.some(i => dueState(i) === 'overdue');
      const lv = p === 100 ? 4 : p >= 60 ? 3 : p >= 30 ? 2 : p > 0 ? 1 : 0;
      return `<td><i class="hc l${lv} ${late ? 'late' : ''}" tabindex="0" data-tip="${tip(`${r.c.name} · ${sectionTitle(s, ym)}\n${done}/${l.length} concluídos (${p}%)${late ? '\nTem item atrasado' : ''}`)}"></i></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="lgd" style="margin-top:10px"><span><i class="hc l0"></i>0%</span><span><i class="hc l1"></i>até 29%</span><span><i class="hc l2"></i>30–59%</span><span><i class="hc l3"></i>60–99%</span><span><i class="hc l4"></i>100%</span><span><i class="hc l1 late"></i>tem atraso</span><span><i class="hc na"></i>sem itens</span></div>`;

  // Status geral
  const total = ORDER.reduce((a, k) => a + st.by[k], 0) || 1;
  const seg = `<div class="seg">${ORDER.filter(k => st.by[k]).map(k => { const p = st.by[k] / total * 100; return `<span tabindex="0" style="flex:${st.by[k]};background:${STATUS[k].color};color:${k === 'prod' || k === 'nao' || k === 'ok' ? '#1C1714' : '#fff'}" data-tip="${tip(`${STATUS[k].label}\n${st.by[k]} itens · ${Math.round(p)}%`)}">${p >= 12 ? Math.round(p) + '%' : ''}</span>`; }).join('')}</div>
    <div class="lgd">${ORDER.filter(k => st.by[k]).map(k => `<span class="row" style="gap:5px">${statusChip(k, 14)}${STATUS[k].label} <b>${st.by[k]}</b></span>`).join('')}</div>`;

  // Carga por pessoa (todas as contas)
  const load = {};
  for (const r of rows) for (const i of r.open.filter(isPendencia)) { const k = i.assignee_id || '—'; load[k] = (load[k] || 0) + 1; }
  const lr = Object.entries(load).sort((a, b) => b[1] - a[1]); const lm = Math.max(1, ...lr.map(x => x[1]));
  const loadHtml = lr.length ? `<div class="hbars">${lr.map(([id, n]) => { const p = person(id); return `<div class="hbar-row"><div class="hbar-lbl">${p ? `${avSpan(p)}<span class="ellipsis">${esc(p.name)}</span>` : '<span class="av" style="--pc:var(--faint)">–</span><span class="muted">Sem responsável</span>'}</div><div class="hbar-track"><div class="hbar" tabindex="0" style="width:${n / lm * 100}%;background:var(--accent)" data-tip="${tip(`${p ? p.name : 'Sem responsável'}\n${n} pendência(s)`)}"></div><b class="hbar-val">${n}</b></div></div>`; }).join('')}</div>` : '<div class="muted small">Nenhuma pendência em aberto. 🎉</div>';

  const card = (t, s, b, cls = '') => `<section class="card chart ${cls}"><header class="chart-h"><div><h3>${t}</h3><div class="chart-sub">${s}</div></div></header>${b}</section>`;
  return `<div class="dash bento">
    ${hero}${tiles}
    ${card('Quem precisa de atenção', 'Ordenado por atrasos, espera do cliente e andamento', rankHtml, 'b-half')}
    ${card('Status geral', `${st.total} itens no mês, todas as contas`, seg, 'b-half')}
    ${card('Mapa de andamento', 'Cada quadrado é uma seção de um cliente. Toque para ver.', heat, 'b-full')}
    ${card('Carga por pessoa', 'Pendências em aberto em todas as contas', loadHtml, 'b-full')}
  </div>`;
}

export function mountClientes(root) {
  root.querySelectorAll('[data-ctab]').forEach(b => b.onclick = () => { vs.tab = b.dataset.ctab; window.dispatchEvent(new Event('rerender')); });
}
