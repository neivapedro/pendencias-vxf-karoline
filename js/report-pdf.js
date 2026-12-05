// Relatório em PDF com visual de dashboard (gerado no próprio aparelho).
import { fmtDMY, fmtDM, ymLabel, isoToDate, fmtDateTime, nowISO } from './util.js';
import { STATUS, isInfo, isOpen, dueState, monthStats, clientHealth, sectionTitle, sectionNum } from './model.js';
import { client, template, monthItems, person, state, waitingDays } from './store.js';
import { CONFIG } from './config.js';

let jsPDFLoaded = null;
export function loadJsPDF() {
  if (window.jspdf) return Promise.resolve();
  jsPDFLoaded ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = './vendor/jspdf.umd.min.js'; s.onload = res; s.onerror = () => rej(new Error('Não foi possível carregar o gerador de PDF.'));
    document.head.appendChild(s);
  });
  return jsPDFLoaded;
}

const rgb = (hex) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const clean = (s) => String(s ?? '').replace(/[—–]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
  .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}↳→↘↗]/gu, '').trim();

const C = {
  ink: rgb('#2A1F18'), muted: rgb('#7A6B5F'), faint: rgb('#B3A497'), line: rgb('#E8DFD4'), soft: rgb('#F7F1EA'),
  dark: rgb('#1C1714'), card: rgb('#2A221D'), accent: rgb('#C8864B'), cream: rgb('#F5EDE3'), red: rgb('#EF4444'),
};

export async function generatePDF({ clientIds, ym, version = 'full' }) {
  await loadJsPDF();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 14;
  const ctx = { doc, W, H, M, y: 0, version };

  if (clientIds.length > 1) {
    overviewPage(ctx, clientIds, ym);
    for (const id of clientIds) { doc.addPage(); clientPages(ctx, id, ym); }
  } else clientPages(ctx, clientIds[0], ym);

  // Rodapé em todas as páginas
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...C.faint);
    doc.text(clean(`${CONFIG.APP_NAME} · ${version === 'client' ? 'Relatório para o cliente' : 'Relatório completo'} · gerado em ${fmtDateTime(nowISO())}`), M, H - 7);
    doc.text(`${i}/${n}`, W - M, H - 7, { align: 'right' });
  }
  const names = clientIds.length > 1 ? 'Todos-os-clientes' : (client(clientIds[0])?.name || 'cliente').replace(/\s+/g, '-');
  const filename = `Pendencias-${names}-${ym}${version === 'client' ? '-cliente' : ''}.pdf`;
  return { blob: doc.output('blob'), filename };
}

/* ---------- Cabeçalho ---------- */
function header(ctx, title, subtitle, color) {
  const { doc, W, M } = ctx;
  doc.setFillColor(...C.dark); doc.rect(0, 0, W, 38, 'F');
  if (color) { doc.setFillColor(...rgb(color)); doc.rect(0, 38, W, 1.6, 'F'); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...C.accent);
  doc.text(clean(CONFIG.APP_NAME.toUpperCase() + '  ·  ACOMPANHAMENTO DE PROJETO'), M, 12);
  doc.setFontSize(22); doc.setTextColor(...C.cream);
  doc.text(clean(title), M, 25);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...C.faint);
  doc.text(clean(subtitle), M, 32);
  ctx.y = 48;
}

function ensure(ctx, h) {
  if (ctx.y + h > ctx.H - 14) { ctx.doc.addPage(); ctx.y = 16; return true; }
  return false;
}

function kpis(ctx, list) {
  const { doc, W, M } = ctx;
  const gap = 4, w = (W - 2 * M - gap * (list.length - 1)) / list.length, h = 21;
  list.forEach((k, i) => {
    const x = M + i * (w + gap);
    doc.setFillColor(...C.soft); doc.setDrawColor(...C.line); doc.roundedRect(x, ctx.y, w, h, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...(k.color ? rgb(k.color) : C.ink));
    doc.text(String(k.v), x + 4, ctx.y + 10.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(...C.muted);
    doc.text(clean(k.l), x + 4, ctx.y + 16.5);
  });
  ctx.y += h + 6;
}

function statusBar(ctx, by) {
  const { doc, W, M } = ctx;
  const keys = ['ok', 'prod', 'aprov', 'cli', 'pend', 'nao'];
  const total = keys.reduce((a, k) => a + by[k], 0) || 1;
  const w = W - 2 * M;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...C.ink);
  doc.text('Distribuição por status', M, ctx.y); ctx.y += 3;
  let x = M;
  doc.setFillColor(...C.line); doc.roundedRect(M, ctx.y, w, 5, 2.5, 2.5, 'F');
  for (const k of keys) {
    if (!by[k]) continue;
    const ww = by[k] / total * w;
    doc.setFillColor(...rgb(STATUS[k].color)); doc.rect(x, ctx.y, ww, 5, 'F'); x += ww;
  }
  ctx.y += 10;
  x = M;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8);
  for (const k of keys) {
    const label = `${STATUS[k].label} ${by[k]}`;
    doc.setFillColor(...rgb(STATUS[k].color)); doc.circle(x + 1.3, ctx.y - 1.1, 1.3, 'F');
    doc.setTextColor(...C.muted); doc.text(label, x + 4, ctx.y);
    x += doc.getTextWidth(label) + 10;
  }
  ctx.y += 8;
}

function blockTitle(ctx, text, color) {
  ensure(ctx, 16);
  const { doc, M, W } = ctx;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...(color ? rgb(color) : C.ink));
  doc.text(clean(text), M, ctx.y);
  doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, ctx.y + 2, W - M, ctx.y + 2);
  ctx.y += 7;
}

function itemLine(ctx, it, { showMeta = true, showNotes = true, prefix = '' } = {}) {
  const { doc, M, W } = ctx;
  const right = [];
  if (isInfo(it)) {
    right.push(it.input_type === 'date' && it.value ? fmtDMY(it.value) : (it.value || '-'));
  } else {
    if (it.post_date) right.push(`posta ${fmtDM(it.post_date)}`);
    if (it.record_date) right.push(`grava ${fmtDM(it.record_date)}`);
    if (showMeta && it.due_date && isOpen(it)) right.push((dueState(it) === 'overdue' ? 'ATRASADO ' : 'prazo ') + fmtDM(it.due_date));
    if (showMeta && it.assignee_id) right.push(person(it.assignee_id)?.initials || '');
  }
  const rightText = clean(right.filter(Boolean).join('  ·  '));
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  const rw = rightText ? doc.getTextWidth(rightText) + 4 : 0;
  doc.setFontSize(9.2);
  const titleLines = doc.splitTextToSize(clean(prefix + it.title + (it.carried_from ? ' (veio do mês anterior)' : '') + (it.carried_to ? ' (passou para o mês seguinte)' : '')), W - 2 * M - 8 - rw);
  const notes = showNotes && it.notes ? doc.splitTextToSize(clean(it.notes), W - 2 * M - 8) : [];
  const h = titleLines.length * 4.2 + notes.length * 3.6 + 2.4;
  ensure(ctx, h);
  if (isInfo(it)) { doc.setDrawColor(...C.faint); doc.setLineWidth(0.4); doc.circle(M + 2, ctx.y - 1.2, 1.6, 'S'); }
  else { doc.setFillColor(...rgb(STATUS[it.status]?.color || '#A8A29E')); doc.circle(M + 2, ctx.y - 1.2, 1.7, 'F'); }
  doc.setTextColor(...(it.status === 'ok' ? C.muted : C.ink)); doc.setFontSize(9.2);
  doc.text(titleLines, M + 6, ctx.y);
  if (rightText) {
    doc.setFontSize(8); doc.setTextColor(...(dueState(it) === 'overdue' && showMeta ? C.red : C.muted));
    doc.text(rightText, W - M, ctx.y, { align: 'right' });
  }
  let yy = ctx.y + titleLines.length * 4.2;
  if (notes.length) { doc.setFontSize(7.8); doc.setTextColor(...C.muted); doc.text(notes, M + 6, yy - 0.6); yy += notes.length * 3.6; }
  ctx.y = yy + 1.6;
}

/* ---------- Página de um cliente ---------- */
function clientPages(ctx, id, ym) {
  const c = client(id);
  const items = monthItems(id, ym);
  const last = items.reduce((m, i) => (i.updated_at > m ? i.updated_at : m), '');
  header(ctx, c.name, `${ymLabel(ym)}  ·  Atualizado em ${last ? fmtDMY(isoToDate(last)) : '-'}`, c.color);
  if (!items.length) { ctx.doc.setFontSize(11); ctx.doc.setTextColor(...C.muted); ctx.doc.text('Mês ainda não iniciado.', ctx.M, ctx.y); return; }
  const st = monthStats(items);
  const andamento = st.by.prod + st.by.aprov;
  kpis(ctx, [
    { v: `${st.pct}%`, l: `Concluído (${st.done} de ${st.total})`, color: '#C8864B' },
    { v: andamento, l: 'Em andamento' },
    { v: st.by.cli, l: ctx.version === 'client' ? 'Dependem de vocês' : 'Aguardando cliente', color: st.by.cli ? '#3B82F6' : null },
    ctx.version === 'client' ? { v: st.by.pend + st.by.nao, l: 'A iniciar / pendentes' } : { v: st.overdue, l: 'Atrasadas', color: st.overdue ? '#EF4444' : null },
  ]);
  statusBar(ctx, st.by);

  const hidden = new Set(c.hidden_sections || []);
  const secs = template().filter(s => !hidden.has(s.n));
  const live = items;

  if (ctx.version === 'client') {
    const nonInfo = live.filter(i => !isInfo(i) && i.status);
    const groups = [
      ['Depende de vocês', '#3B82F6', nonInfo.filter(i => i.status === 'cli')],
      ['Aguardando aprovação de vocês', '#F97316', nonInfo.filter(i => i.status === 'aprov')],
      ['Em produção', '#CA8A04', nonInfo.filter(i => i.status === 'prod')],
      ['Entregue', '#16A34A', nonInfo.filter(i => i.status === 'ok')],
      ['Próximos passos', '#7A6B5F', nonInfo.filter(i => !i.carried_to && (i.status === 'pend' || (i.status === 'nao' && i.kind === 'conteudo')))],
    ];
    for (const [title, color, list] of groups) {
      if (!list.length) continue;
      blockTitle(ctx, `${title} (${list.length})`, color);
      for (const it of list) itemLine(ctx, it, { showMeta: false, showNotes: false, prefix: `${sectionTitle(secs.find(s => s.n === it.section) || template()[0], ym)}: ` });
      ctx.y += 3;
    }
    const posts = live.filter(i => i.post_date).sort((a, b) => a.post_date.localeCompare(b.post_date));
    if (posts.length) {
      blockTitle(ctx, 'Calendário de postagens');
      for (const it of posts) itemLine(ctx, it, { showMeta: false, showNotes: false });
    }
    return;
  }

  // Versão completa: atrasadas primeiro, depois resumo por seção e todas as seções
  const overdue = live.filter(i => dueState(i) === 'overdue');
  if (overdue.length) {
    blockTitle(ctx, `Atrasadas (${overdue.length})`, '#EF4444');
    for (const it of overdue) itemLine(ctx, it, { showNotes: false, prefix: `${sectionNum(it.section)} · ` });
    ctx.y += 3;
  }
  // Resumo por seção (mini barras)
  blockTitle(ctx, 'Andamento por seção');
  const { doc, M, W } = ctx;
  const colW = (W - 2 * M - 6) / 2;
  const rows = secs.map(s => {
    const l = live.filter(i => i.section === s.n && !isInfo(i) && i.status && !i.carried_to);
    return { s, total: l.length, done: l.filter(i => i.status === 'ok').length, cli: l.filter(i => i.status === 'cli').length };
  }).filter(r => r.total);
  const startY = ctx.y;
  rows.forEach((r, i) => {
    const col = i < Math.ceil(rows.length / 2) ? 0 : 1;
    const row = col ? i - Math.ceil(rows.length / 2) : i;
    const x = M + col * (colW + 6), y = startY + row * 7.2;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(...C.ink);
    doc.text(clean(`${sectionNum(r.s.n)} ${sectionTitle(r.s, ym)}`).slice(0, 34), x, y);
    doc.setTextColor(...C.muted); doc.text(`${r.done}/${r.total}`, x + colW, y, { align: 'right' });
    doc.setFillColor(...C.line); doc.roundedRect(x, y + 1.3, colW, 1.8, 0.9, 0.9, 'F');
    if (r.done) { doc.setFillColor(...rgb('#22C55E')); doc.roundedRect(x, y + 1.3, colW * r.done / r.total, 1.8, 0.9, 0.9, 'F'); }
  });
  ctx.y = startY + Math.ceil(rows.length / 2) * 7.2 + 5;

  for (const sec of secs) {
    let list = live.filter(i => i.section === sec.n).sort((a, b) => (a.position || 0) - (b.position || 0));
    if (sec.type === 'cliente') list = list.concat(live.filter(i => i.section !== 13 && isOpen(i) && i.status === 'cli'));
    if (!list.length) continue;
    blockTitle(ctx, `${sectionNum(sec.n)} | ${sectionTitle(sec, ym).toUpperCase()}`);
    for (const it of list) itemLine(ctx, it);
    ctx.y += 2;
  }
}

/* ---------- Visão geral de todos os clientes ---------- */
function overviewPage(ctx, ids, ym) {
  const { doc, M, W } = ctx;
  header(ctx, 'Todos os clientes', `${ymLabel(ym)}  ·  ${ids.length} contas`, '#C8864B');
  let tot = { total: 0, done: 0, overdue: 0, cli: 0, open: 0 };
  const rows = ids.map(id => {
    const c = client(id); const items = monthItems(id, ym); const st = monthStats(items);
    const open = state.items.filter(i => i.client_id === id && isOpen(i));
    tot.total += st.total; tot.done += st.done; tot.overdue += st.overdue; tot.cli += st.by.cli; tot.open += st.open;
    return { c, st, h: clientHealth(open, waitingDays()) };
  });
  kpis(ctx, [
    { v: `${tot.total ? Math.round(tot.done / tot.total * 100) : 0}%`, l: `Concluído (${tot.done} de ${tot.total})`, color: '#C8864B' },
    { v: tot.open, l: 'Itens em aberto' },
    { v: tot.cli, l: 'Aguardando clientes', color: tot.cli ? '#3B82F6' : null },
    ...(ctx.version === 'client' ? [] : [{ v: tot.overdue, l: 'Atrasadas', color: tot.overdue ? '#EF4444' : null }]),
  ]);
  blockTitle(ctx, 'Resumo por cliente');
  const cols = [M, M + 62, M + 92, M + 117, M + 142, M + 162];
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...C.muted);
  ['Cliente', 'Concluído', 'Em aberto', 'Com cliente', ctx.version === 'client' ? '' : 'Atrasadas', ctx.version === 'client' ? '' : 'Situação'].forEach((t, i) => doc.text(t, cols[i], ctx.y));
  ctx.y += 5;
  const hl = { green: ['Em dia', '#16A34A'], yellow: ['Atenção', '#CA8A04'], red: ['Atrasos', '#EF4444'] };
  for (const r of rows) {
    ensure(ctx, 9);
    doc.setFillColor(...rgb(r.c.color)); doc.circle(cols[0] + 1.5, ctx.y - 1.2, 1.5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...C.ink); doc.text(clean(r.c.name), cols[0] + 5, ctx.y);
    doc.setFont('helvetica', 'normal');
    doc.text(`${r.st.pct}%`, cols[1], ctx.y); doc.text(String(r.st.open), cols[2], ctx.y); doc.text(String(r.st.by.cli), cols[3], ctx.y);
    if (ctx.version !== 'client') { doc.setTextColor(...(r.st.overdue ? C.red : C.ink)); doc.text(String(r.st.overdue), cols[4], ctx.y); }
    if (ctx.version !== 'client') { doc.setTextColor(...rgb(hl[r.h][1])); doc.setFont('helvetica', 'bold'); doc.text(hl[r.h][0], cols[5], ctx.y); }
    doc.setDrawColor(...C.line); doc.line(M, ctx.y + 3, W - M, ctx.y + 3);
    ctx.y += 8;
  }
}

/* ---------- Compartilhar ---------- */
export async function shareFile(blob, filename, title) {
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
