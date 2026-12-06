// Painel (BI) de um cliente: leitura rápida do mês daquela conta.
import { esc, ymLabel, ymAdd, ymName, isoToDate, today, toDateStr, diffDays, fmtDM, MONTHS_SHORT } from '../util.js';
import { STATUS, isInfo, isOpen, isPendencia, dueState, daysOpen, monthStats, sectionTitle, sectionNum, indicators } from '../model.js';
import { state, client, template, monthItems, person, waitingDays, clientSections, needMonthLogs, sectionDef } from '../store.js';
import { empty, statusChip, avSpan } from '../ui.js';
import { bind } from '../ui.js';

const ORDER = ['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'];
// Texto dentro de um bloco colorido: branco ou quase preto conforme a luminância
const INK = { ok: '#0B1F12', prod: '#1F1A05', aprov: '#1F0F05', cli: '#FFFFFF', pend: '#FFFFFF', nao: '#1C1714' };
const AGE = [
  { label: '0–2 dias', test: (n) => n <= 2, shade: 'var(--seq-1)' },
  { label: '3–7 dias', test: (n) => n >= 3 && n <= 7, shade: 'var(--seq-2)' },
  { label: '8–14 dias', test: (n) => n >= 8 && n <= 14, shade: 'var(--seq-3)' },
  { label: '15+ dias', test: (n) => n >= 15, shade: 'var(--seq-4)' },
];

const tip = (s) => esc(s).replace(/\n/g, '&#10;');
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const tracked = (items) => items.filter(i => !isInfo(i) && i.status && !i.carried_to);

function delta(cur, prev, { goodUp = true, unit = '', digits = 0 } = {}) {
  if (prev === null || prev === undefined || cur === null || cur === undefined) return '';
  const d = +(cur - prev).toFixed(digits);
  if (d === 0) return `<span class="delta flat">= mês anterior</span>`;
  const good = goodUp ? d > 0 : d < 0;
  return `<span class="delta ${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${String(Math.abs(d)).replace('.', ',')}${unit} vs ${ymName(prevYmOf.current)}</span>`;
}
const prevYmOf = { current: '' };

function card(title, sub, body, data, cls = 'b-half') {
  return `<section class="card chart ${cls}">
    <header class="chart-h"><div><h3>${title}</h3>${sub ? `<div class="chart-sub">${sub}</div>` : ''}</div></header>
    ${body}
    ${data ? `<details class="chart-data"><summary>Ver dados</summary>${data}</details>` : ''}
  </section>`;
}
const table = (head, rows) => `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

export function renderPainel(clientId, ym) {
  const c = client(clientId);
  const all = monthItems(clientId, ym);
  const items = tracked(all);
  if (!items.length) return empty('chart', 'Sem dados neste mês ainda', 'Os gráficos aparecem quando houver itens no mês.');
  prevYmOf.current = ymAdd(ym, -1);
  const st = monthStats(all);
  const prevAll = monthItems(clientId, ymAdd(ym, -1));
  const prev = prevAll.length ? monthStats(prevAll) : null;
  const open = items.filter(isOpen);
  const pend = open.filter(isPendencia);
  const waiting = open.filter(i => i.status === 'cli');
  const maxWait = waiting.reduce((m, i) => Math.max(m, daysOpen(i)), 0);
  const isCurrent = ym === today().slice(0, 7);

  /* ---------- Hero + indicadores ---------- */
  const hero = `<section class="card chart hero-card bento-hero">
    <div class="hero-row">
      <div>
        <div class="chart-sub">Concluído em ${ymLabel(ym)}</div>
        <div class="hero">${st.pct}<span>%</span></div>
        ${delta(st.pct, prev?.pct, { unit: ' p.p.' })}
      </div>
      ${ring(st.pct)}
    </div>
    <div class="meter" role="img" aria-label="${st.done} de ${st.total} itens concluídos"><span style="width:${st.pct}%"></span></div>
    <div class="chart-sub" style="margin-top:6px">${st.done} de ${st.total} itens concluídos${st.carriedIn ? ` · ${st.carriedIn} vieram de ${ymName(ymAdd(ym, -1))}` : ''}</div>
  </section>`;

  const tiles = `<div class="tiles">
    ${tile('Atrasadas', st.overdue, delta(st.overdue, prev?.overdue, { goodUp: false }), st.overdue ? 'alert' : '')}
    ${tile('Aguardando cliente', st.by.cli, maxWait ? `<span class="delta flat">maior espera: ${maxWait} dias</span>` : '')}
    ${tile('Em andamento', st.by.prod + st.by.aprov, `<span class="delta flat">${st.by.prod} produção · ${st.by.aprov} aprovação</span>`)}
    ${tile('Dias para resolver', st.avg === null ? '–' : st.avg.toFixed(1).replace('.', ','), st.avg !== null && prev?.avg != null ? delta(+st.avg.toFixed(1), +prev.avg.toFixed(1), { goodUp: false, digits: 1 }) : '<span class="delta flat">média das concluídas</span>')}
  </div>`;

  /* ---------- Distribuição por status (barra segmentada) ---------- */
  const total = items.length;
  const seg = `<div class="seg" role="img" aria-label="Distribuição por status: ${ORDER.map(k => `${STATUS[k].label} ${st.by[k]}`).join(', ')}">
    ${ORDER.filter(k => st.by[k]).map(k => { const p = st.by[k] / total * 100; return `<span tabindex="0" style="flex:${st.by[k]};background:${STATUS[k].color};color:${INK[k]}" data-tip="${tip(`${STATUS[k].emoji} ${STATUS[k].label}\n${st.by[k]} itens · ${Math.round(p)}%`)}">${p >= 12 ? `${Math.round(p)}%` : ''}</span>`; }).join('')}
  </div>
  <div class="lgd">${ORDER.filter(k => st.by[k]).map(k => `<span class="row" style="gap:5px">${statusChip(k, 14)}${STATUS[k].label} <b>${st.by[k]}</b></span>`).join('')}</div>`;
  const statusCard = card('Status dos itens', `${total} itens acompanhados no mês`, seg, table(['Status', 'Itens', '%'], ORDER.map(k => [`${STATUS[k].emoji} ${STATUS[k].label}`, st.by[k], `${pct(st.by[k], total)}%`])));

  /* ---------- Evolução no mês (burn-up) ---------- */
  const burn = burnUp(items, ym, isCurrent);
  const burnCard = card('Evolução no mês', 'Itens concluídos acumulados, dia a dia, e o total do mês', burn.html, table(['Dia', 'Concluídos', 'Total'], burn.rows.filter((r, i) => i % 3 === 0 || i === burn.rows.length - 1).map(r => [fmtDM(r.d), r.done, r.total])), 'b-full');

  /* ---------- Andamento por seção ---------- */
  const secRows = clientSections(c).map(s => {
    const l = items.filter(i => i.section === s.n);
    const by = {}; ORDER.forEach(k => by[k] = l.filter(i => i.status === k).length);
    return { s, n: l.length, by, done: by.ok };
  }).filter(r => r.n);
  const maxN = Math.max(...secRows.map(r => r.n));
  const secHtml = `<div class="hbars sections">${secRows.map(r => `
    <div class="hbar-row">
      <div class="hbar-lbl"><span class="sec-num">${r.s.num}</span><span class="ellipsis">${esc(sectionTitle(r.s, ym))}</span></div>
      <div class="hbar-track"><div class="hbar stack" style="width:${r.n / maxN * 100}%">${ORDER.filter(k => r.by[k]).map(k => `<span tabindex="0" style="flex:${r.by[k]};background:${STATUS[k].color}" data-tip="${tip(`${sectionTitle(r.s, ym)}\n${STATUS[k].emoji} ${STATUS[k].label}: ${r.by[k]}`)}"></span>`).join('')}</div><b class="hbar-val">${r.done}/${r.n}</b></div>
    </div>`).join('')}</div>`;
  const secCard = card('Andamento por seção', 'Concluídos / total em cada seção', secHtml, table(['Seção', ...ORDER.map(k => STATUS[k].emoji), 'Total'], secRows.map(r => [`${r.s.num} ${esc(sectionTitle(r.s, ym))}`, ...ORDER.map(k => r.by[k]), r.n])), 'b-full');

  /* ---------- Pendências por responsável ---------- */
  const people = {};
  for (const i of pend) { const k = i.assignee_id || '—'; people[k] = (people[k] || 0) + 1; }
  const pRows = Object.entries(people).sort((a, b) => b[1] - a[1]);
  const pMax = Math.max(1, ...pRows.map(r => r[1]));
  const pHtml = pRows.length ? `<div class="hbars">${pRows.map(([id, n]) => { const p = person(id); return `
    <div class="hbar-row">
      <div class="hbar-lbl">${p ? `${avSpan(p)}<span class="ellipsis">${esc(p.name)}</span>` : '<span class="av" style="--pc:var(--faint)">–</span><span class="ellipsis muted">Sem responsável</span>'}</div>
      <div class="hbar-track"><div class="hbar" tabindex="0" style="width:${n / pMax * 100}%;background:var(--accent)" data-tip="${tip(`${p ? p.name : 'Sem responsável'}\n${n} pendência(s) em aberto`)}"></div><b class="hbar-val">${n}</b></div>
    </div>`; }).join('')}</div>` : `<div class="muted small">Nenhuma pendência em aberto. 🎉</div>`;
  const pCard = card('Pendências por responsável', 'Itens em aberto (sem contar os não iniciados)', pHtml, pRows.length ? table(['Responsável', 'Pendências'], pRows.map(([id, n]) => [esc(person(id)?.name || 'Sem responsável'), n])) : '');

  /* ---------- Há quanto tempo estão abertas ---------- */
  const ages = AGE.map(a => ({ ...a, n: pend.filter(i => a.test(daysOpen(i))).length }));
  const aMax = Math.max(1, ...ages.map(a => a.n));
  const aHtml = `<div class="cols">${ages.map(a => `
    <div class="col" tabindex="0" data-tip="${tip(`${a.label}\n${a.n} pendência(s)`)}"><b>${a.n}</b><div class="col-bar" style="height:${Math.max(a.n ? 6 : 0, a.n / aMax * 100)}%;background:${a.shade}"></div><span>${a.label}</span></div>`).join('')}</div>`;
  const aCard = card('Há quanto tempo estão abertas', 'Pendências em aberto por idade (desde a inclusão)', aHtml, table(['Idade', 'Pendências'], ages.map(a => [a.label, a.n])));

  /* ---------- Histórico dos últimos meses ---------- */
  const months = Array.from({ length: 6 }, (_, i) => ymAdd(ym, i - 5));
  const hist = months.map(m => { const a = monthItems(clientId, m); return { m, has: a.length > 0, s: a.length ? monthStats(a) : null }; });
  const hHtml = `<div class="cols">${hist.map(h => `
    <div class="col ${h.m === ym ? 'cur' : ''}" tabindex="0" data-tip="${tip(h.has ? `${ymLabel(h.m)}\n${h.s.pct}% concluído · ${h.s.done}/${h.s.total}\n${h.s.carriedOut} passaram p/ mês seguinte` : `${ymLabel(h.m)}\nsem dados`)}">
      <b>${h.has ? h.s.pct + '%' : '–'}</b><div class="col-bar" style="height:${h.has ? Math.max(4, h.s.pct) : 0}%"></div><span>${MONTHS_SHORT[Number(h.m.slice(5)) - 1]}</span></div>`).join('')}</div>`;
  const hCard = card('Últimos 6 meses', '% concluído em cada mês', hHtml, table(['Mês', '% concluído', 'Concluídos', 'Total', 'Passaram p/ mês seguinte'], hist.filter(h => h.has).map(h => [ymLabel(h.m), `${h.s.pct}%`, h.s.done, h.s.total, h.s.carriedOut])));

  /* ---------- Atenção agora ---------- */
  const attention = open.filter(i => dueState(i) === 'overdue' || (i.status === 'cli' && daysOpen(i) >= waitingDays()))
    .sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')).slice(0, 6);
  const attHtml = attention.length ? `<div class="att">${attention.map(i => `<button class="att-row" data-open-item="${i.id}"><i style="background:${STATUS[i.status].color}"></i><span class="grow ellipsis">${esc(i.title)}</span><span class="tag ${dueState(i) === 'overdue' ? 'overdue' : 'wait'}">${dueState(i) === 'overdue' ? `atrasado ${-diffDays(i.due_date, today())}d` : `cliente ${daysOpen(i)}d`}</span></button>`).join('')}</div>` : `<div class="muted small">Nada atrasado nem parado com o cliente. ✨</div>`;
  const attCard = card('Atenção agora', 'Atrasadas e paradas com o cliente', attHtml);

  /* ---------- Indicadores de gestão ---------- */
  const logsSt = needMonthLogs(clientId, ym);
  const ind = indicators(all, state.logs.filter(l => l.client_id === clientId));
  const indCard = card('Indicadores de gestão', logsSt === 'loading' ? 'Carregando o histórico do mês…' : 'Prazo, espera do cliente e onde o fluxo emperra', indicatorsHtml(ind, prev, ym, clientId), indicatorsData(ind, ym, clientId), 'b-full');

  return `<div class="dash bento">${hero}${tiles}${indCard}${statusCard}${attCard}${burnCard}${secCard}${pCard}${aCard}${hCard.replace('chart b-half', 'chart b-full')}</div>`;
}

const dias = (d) => d === null || d === undefined ? '–' : d < 1 ? `${Math.max(1, Math.round(d * 24))} h` : `${d.toFixed(1).replace('.', ',')} d`;
function indicatorsHtml(ind, prev, ym, clientId) {
  const slow = ind.sections.slice(0, 3);
  const sMax = Math.max(1, ...slow.map(x => x.avg));
  return `<div class="tiles ind-tiles">
      ${tile('Entregas no prazo', ind.onTime.pct === null ? '–' : `${ind.onTime.pct}%`, `<span class="delta flat">${ind.onTime.n ? `${ind.onTime.ok} de ${ind.onTime.n} concluídas com prazo` : 'nenhuma concluída com prazo'}</span>`, ind.onTime.pct !== null && ind.onTime.pct < 70 ? 'warn' : '')}
      ${tile('Espera média do cliente', dias(ind.wait.avg), `<span class="delta flat">${ind.wait.n ? `${ind.wait.n} ${ind.wait.n === 1 ? 'item esperou' : 'itens esperaram'} · maior: ${dias(ind.wait.max)}` : 'nada parado com o cliente'}</span>`)}
      ${tile('Passaram p/ o mês seguinte', ind.carriedOut, `<span class="delta flat">${prev ? `${prev.carriedOut} em ${ymName(ymAdd(ym, -1))}` : 'pendências não resolvidas no mês'}</span>`, ind.carriedOut >= 5 ? 'warn' : '')}
    </div>
    <div class="ind-sub">Tópicos mais lentos (dias da inclusão até concluir)</div>
    ${slow.length ? `<div class="hbars">${slow.map(x => `<div class="hbar-row"><div class="hbar-lbl"><span class="sec-num">${secLabel(clientId, x.n)}</span><span class="ellipsis">${esc(sectionTitle(sectionDef(x.n), ym))}</span></div><div class="hbar-track"><div class="hbar" tabindex="0" style="width:${x.avg / sMax * 100}%;background:var(--accent)" data-tip="${tip(`${sectionTitle(sectionDef(x.n), ym)}\nmédia ${dias(x.avg)} · ${x.count} concluído(s)`)}"></div><b class="hbar-val">${dias(x.avg)}</b></div></div>`).join('')}</div>` : '<div class="muted small">Ainda não há itens concluídos neste mês.</div>'}`;
}
const secLabel = (clientId, n) => clientSections(clientId).find(s => s.n === n)?.num || sectionNum(n);
function indicatorsData(ind, ym, clientId) {
  const ppl = Object.entries(ind.onTime.byPerson).map(([id, v]) => [esc(person(id)?.name || 'Sem responsável'), `${v.ok}/${v.n}`, `${Math.round(v.ok / v.n * 100)}%`]);
  return (ppl.length ? table(['Responsável', 'No prazo', '%'], ppl) : '')
    + (ind.wait.list.length ? table(['Esperou o cliente', 'Tempo'], ind.wait.list.slice(0, 10).map(w => [esc(w.it.title), dias(w.days)])) : '')
    + (ind.sections.length ? table(['Tópico', 'Média', 'Concluídos'], ind.sections.map(x => [`${secLabel(clientId, x.n)} ${esc(sectionTitle(sectionDef(x.n), ym))}`, dias(x.avg), x.count])) : '');
}

function tile(label, value, sub, cls = '') {
  return `<div class="card tile ${cls}"><div class="tile-l">${label}</div><div class="tile-v">${value}</div>${sub || ''}</div>`;
}

function ring(p) {
  const r = 30, C = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 76 76" role="img" aria-label="${p}% concluído"><circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--track)" stroke-width="8"/><circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C * p / 100} ${C}" transform="rotate(-90 38 38)"/></svg>`;
}

function burnUp(items, ym, isCurrent) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const endDay = isCurrent ? Number(today().slice(8)) : last;
  const start = `${ym}-01`;
  const rows = [];
  for (let d = 1; d <= endDay; d++) {
    const ds = toDateStr(new Date(y, m - 1, d));
    const total = items.filter(i => { const c = isoToDate(i.created_at); return (c < start ? start : c) <= ds; }).length;
    const done = items.filter(i => i.status === 'ok' && i.completed_at && isoToDate(i.completed_at) <= ds).length;
    rows.push({ d: ds, total, done });
  }
  const maxY = Math.max(1, ...rows.map(r => r.total));
  const X = (i) => (last === 1 ? 0 : i / (last - 1) * 100);
  const Y = (v) => 100 - v / maxY * 100;
  const line = rows.map((r, i) => `${X(i).toFixed(2)},${Y(r.done).toFixed(2)}`).join(' ');
  const area = `0,100 ${line} ${X(rows.length - 1).toFixed(2)},100`;
  const tot = rows.map((r, i) => `${X(i).toFixed(2)},${Y(r.total).toFixed(2)}`).join(' ');
  const lastR = rows[rows.length - 1];
  const ticks = [0, Math.round(maxY / 2), maxY];
  const html = `<div class="burn" data-burn='${JSON.stringify(rows.map(r => [r.d, r.done, r.total]))}' data-last="${last}" data-max="${maxY}">
    <div class="burn-y">${ticks.slice().reverse().map(t => `<span>${t}</span>`).join('')}</div>
    <div class="burn-plot">
      <div class="burn-grid"><i></i><i></i><i></i></div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="${tot}" fill="none" stroke="var(--muted)" stroke-width="1" vector-effect="non-scaling-stroke" opacity=".7"/>
        <polygon points="${area}" fill="var(--accent)" opacity=".12"/>
        <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      </svg>
      <span class="burn-dot" style="left:${X(rows.length - 1)}%;top:${Y(lastR.done)}%"></span>
      <span class="burn-end" style="top:${Y(lastR.done)}%;left:${X(rows.length - 1)}%">${lastR.done}</span>
      <span class="burn-ref" style="top:${Y(lastR.total)}%">total ${lastR.total}</span>
      <div class="burn-x"><span>01</span><span>${String(Math.ceil(last / 2)).padStart(2, '0')}</span><span>${last}</span></div>
      <div class="burn-cross hidden"><i></i><div class="burn-tip"></div></div>
      <div class="burn-hit" tabindex="0" aria-label="Evolução diária: use as setas"></div>
    </div>
  </div>`;
  return { html, rows };
}

/* ---------- Interação ---------- */
export function mountPainel(root) {
  const burn = root.querySelector('.burn');
  if (burn) {
    const rows = JSON.parse(burn.dataset.burn), last = Number(burn.dataset.last), max = Number(burn.dataset.max);
    const hit = burn.querySelector('.burn-hit'), cross = burn.querySelector('.burn-cross'), tipEl = burn.querySelector('.burn-tip');
    let idx = rows.length - 1;
    const show = (i) => {
      idx = Math.max(0, Math.min(rows.length - 1, i));
      const [d, done, total] = rows[idx];
      const x = last === 1 ? 0 : idx / (last - 1) * 100;
      cross.classList.remove('hidden');
      cross.style.left = x + '%';
      cross.querySelector('i').style.top = (100 - done / max * 100) + '%';
      tipEl.innerHTML = '';
      const t = document.createElement('div'); t.className = 'tt-t'; t.textContent = fmtDM(d);
      const a = document.createElement('div'); a.innerHTML = `<span class="key" style="background:var(--accent)"></span><b></b> concluídos`; a.querySelector('b').textContent = done;
      const b = document.createElement('div'); b.innerHTML = `<span class="key" style="background:var(--muted)"></span><b></b> total`; b.querySelector('b').textContent = total;
      tipEl.append(t, a, b);
      tipEl.style.transform = x > 60 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)';
    };
    const fromEvent = (e) => { const r = hit.getBoundingClientRect(); return Math.round((e.clientX - r.left) / r.width * (last - 1)); };
    bind(hit, 'pointermove', (e) => show(fromEvent(e)));
    bind(hit, 'pointerdown', (e) => show(fromEvent(e)));
    bind(hit, 'pointerleave', () => cross.classList.add('hidden'));
    bind(hit, 'focus', () => show(idx));
    bind(hit, 'blur', () => cross.classList.add('hidden'));
    bind(hit, 'keydown', (e) => { if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
  }
}
