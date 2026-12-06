// Regras do negócio: status, modelo das 16 seções, mês, prazos, saúde.
import { uid, stableId, nowISO, today, diffDays, parseDate, toDateStr, ymName, ymAdd, isoToDate, addDays } from './util.js';

export const STATUS = {
  ok:    { key: 'ok',    emoji: '🟢', label: 'Concluído',             short: 'Concluído',      color: '#3E9E68' },
  prod:  { key: 'prod',  emoji: '🟡', label: 'Em produção',           short: 'Produção',       color: '#D9A21B' },
  aprov: { key: 'aprov', emoji: '🟠', label: 'Aguardando aprovação',  short: 'Aprovação',      color: '#E2772F' },
  pend:  { key: 'pend',  emoji: '🔴', label: 'Pendente',              short: 'Pendente',       color: '#D24B40' },
  cli:   { key: 'cli',   emoji: '🔵', label: 'Aguardando cliente',    short: 'Cliente',        color: '#3A82BE' },
  nao:   { key: 'nao',   emoji: '⚪', label: 'Não iniciado',          short: 'Não iniciado',   color: '#A89A8B' },
};
export const STATUS_ORDER = ['ok', 'prod', 'aprov', 'pend', 'cli', 'nao'];

// Ícone de cada status (não depender só da cor) e cor do ícone sobre o fundo colorido
export const STATUS_ICON = {
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  prod: '<path d="M7 3h10M7 21h10M8 3c0 4.5 8 5 8 9s-8 4.5-8 9M16 3c0 4.5-8 5-8 9s8 4.5 8 9"/>',
  aprov: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/>',
  pend: '<path d="M12 6v8M12 18.5v.01"/>',
  cli: '<path d="M9 6v12M15 6v12"/>',
  nao: '',
};
export const STATUS_INK = { ok: '#FFFFFF', prod: '#3B2A00', aprov: '#FFFFFF', pend: '#FFFFFF', cli: '#FFFFFF', nao: '#A89A8B' };
export const statusIcon = (k, size = 14) => STATUS_ICON[k] ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${STATUS_INK[k]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STATUS_ICON[k]}</svg>` : '';

// Cores dos clientes (não se confundem com as cores de status)
export const CLIENT_COLORS = ['#C8864B', '#A855F7', '#14B8A6', '#EC4899', '#84CC16', '#06B6D4', '#F43F5E', '#8B5CF6', '#D97706', '#0EA5E9'];
// Cores das pessoas (bolinhas)
export const PERSON_COLORS = ['#C8864B', '#6366F1', '#10B981', '#E11D48', '#0891B2', '#B5850F', '#9333EA', '#059669'];

// Tipos de seção: etapas | lista | periodos | campos | cliente
// Itens do modelo: string = etapa com status; objeto {t, input} = campo de informação
export const DEFAULT_TEMPLATE = [
  { n: 1,  title: 'Planejamento de {mes}', type: 'etapas', items: ['Planejamento de feed', 'Planejamento de stories', 'Revisão da gerência', 'Aprovação do cliente', 'Ajustes solicitados'] },
  { n: 2,  title: 'Captação de conteúdo', type: 'etapas', items: ['Captação de {mes}', { t: 'Data da captação', input: 'date' }, 'Definição dos conteúdos', 'Alinhamento com os profissionais'] },
  { n: 3,  title: 'Roteiros', type: 'etapas', items: ['Roteiros de Reels', 'Roteiros de tráfego'] },
  { n: 4,  title: 'Canva — Feed', type: 'etapas', items: ['Criação das artes', 'Revisão ortográfica', 'Revisão da gerência', 'Envio ao cliente', 'Aprovação do cliente', 'Ajustes pendentes'] },
  { n: 5,  title: 'Canva — Stories', type: 'etapas', items: ['Criação das artes', 'Revisão ortográfica', 'Revisão da gerência', 'Envio ao cliente', 'Aprovação do cliente', 'Ajustes pendentes'] },
  { n: 6,  title: 'Feed — Conteúdos a gravar', type: 'lista', items: [] },
  { n: 7,  title: 'Feed — Vídeos em edição', type: 'lista', items: [] },
  { n: 8,  title: 'Feed — Vídeos em aprovação', type: 'etapas', items: ['Vídeos aguardando revisão da gerência', 'Vídeos aguardando aprovação do cliente', 'Vídeos aguardando ajustes'] },
  { n: 9,  title: 'Feed — Postagens', type: 'etapas', items: ['Legendas pendentes', 'Capas de Reels pendentes', 'Postagens atrasadas'] },
  { n: 10, title: 'Stories', type: 'periodos', items: [] },
  { n: 11, title: 'Demandas extras para incluir', type: 'lista', items: [] },
  { n: 12, title: 'Tráfego pago', type: 'etapas', items: [{ t: 'Anúncios ativos', input: 'number' }, 'Campanhas previstas para {mes}', 'Criativos pendentes', 'Criativos em edição', 'Criativos em aprovação', 'Roteiros de anúncios', 'Pendências com o gestor de tráfego'] },
  { n: 13, title: 'Pendências com o cliente', type: 'cliente', items: ['Materiais', 'Informações', 'Aprovações', 'Retornos'] },
  { n: 14, title: 'Relatório de métricas', type: 'etapas', items: ['Relatório de {mesAnterior}', 'Análise de resultados', 'Envio ao cliente', 'Reunião de apresentação'] },
  { n: 15, title: 'Reuniões e alinhamentos', type: 'campos', items: [{ t: 'Última reunião', input: 'date' }, { t: 'Próxima reunião', input: 'date' }, { t: 'Solicitações do cliente', input: 'text' }] },
  { n: 16, title: 'Outras pendências', type: 'lista', items: [] },
];

export const fillMonth = (s, ym) => s.replace('{mes}', ymName(ym)).replace('{mesAnterior}', ymName(ymAdd(ym, -1)));
export const sectionTitle = (sec, ym) => fillMonth(sec.title, ym);
export const sectionNum = (n) => String(n).padStart(2, '0');

// Períodos semanais dos Stories (segunda a domingo, cortando no mês)
export function storyPeriods(ym) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const out = [];
  let start = 1;
  for (let d = 1; d <= last; d++) {
    const wd = new Date(y, m - 1, d).getDay(); // 0 = domingo
    if (wd === 0 || d === last) {
      const s = toDateStr(new Date(y, m - 1, start)), e = toDateStr(new Date(y, m - 1, d));
      out.push({ start: s, end: e });
      start = d + 1;
    }
  }
  return out;
}

export const isInfo = (it) => it.kind === 'info';
export const isLive = (it) => !it.deleted_at;
export const isOpen = (it) => isLive(it) && !isInfo(it) && it.status && it.status !== 'ok' && !it.carried_to;
export const isPendencia = (it) => isOpen(it) && it.status !== 'nao';

export const daysOpen = (it) => Math.max(0, diffDays(today(), isoToDate(it.created_at)));

// Estado do prazo: overdue | today | soon | ok | none
export function dueState(it) {
  if (!it.due_date || !isOpen(it)) return 'none';
  const n = diffDays(it.due_date, today());
  if (n < 0) return 'overdue';
  if (n === 0) return 'today';
  if (n <= 2) return 'soon';
  return 'ok';
}

export const waitingAlert = (it, threshold) => isOpen(it) && it.status === 'cli' && daysOpen(it) >= threshold;

// Cria os itens de um mês a partir do modelo
export function buildMonthItems({ client, ym, template, userId, carryFrom = [], salt = '' }) {
  const items = [];
  const now = nowISO();
  const hidden = new Set(client.hidden_sections || []);
  // id fixo por cliente + mês + tópico + posição: criar o mesmo mês duas vezes gera os MESMOS ids (o banco recusa a cópia)
  const idOf = (...parts) => stableId([client.id, ym, salt, ...parts].join('|'));
  for (const sec of template) {
    if (hidden.has(sec.n)) continue;
    let pos = 0;
    // todos os campos preenchidos: o mês é gravado de uma vez junto com as pendências que vêm do mês anterior
    const base = { client_id: client.id, ym, section: sec.n, created_by: userId, created_at: now, updated_by: userId, updated_at: now, no_due: false, due_date: null, assignee_id: null, notes: null, link: null, record_date: null, post_date: null, period_start: null, period_end: null, input_type: null, value: null, carried_from: null, carried_to: null, completed_at: null, status_since: null, deleted_at: null, deleted_by: null };
    if (sec.type === 'periodos') {
      for (const p of storyPeriods(ym)) {
        items.push({ ...base, id: idOf(sec.n, 'periodo', p.start), kind: 'periodo', title: `${p.start.slice(8, 10)}/${p.start.slice(5, 7)} a ${p.end.slice(8, 10)}/${p.end.slice(5, 7)}`, status: 'nao', period_start: p.start, period_end: p.end, position: pos++ });
      }
      continue;
    }
    for (const t of sec.items) {
      if (typeof t === 'string') items.push({ ...base, id: idOf(sec.n, 'etapa', pos), kind: 'etapa', title: fillMonth(t, ym), status: 'nao', position: pos++ });
      else items.push({ ...base, id: idOf(sec.n, 'info', pos), kind: 'info', title: fillMonth(t.t, ym), input_type: t.input, value: '', status: null, position: pos++ });
    }
  }
  // Pendências abertas do mês anterior
  for (const old of carryFrom) {
    items.push({ ...old, id: idOf('veio', old.id), ym, carried_from: old.ym, carried_to: null, position: 1000 + (old.position || 0), updated_at: now, updated_by: userId });
  }
  return items;
}

// Saúde do cliente: red | yellow | green
export function clientHealth(items, threshold) {
  let red = false, yellow = false;
  for (const it of items) {
    if (!isOpen(it)) continue;
    const d = dueState(it);
    if (d === 'overdue') red = true;
    else if (d === 'today' || d === 'soon' || waitingAlert(it, threshold)) yellow = true;
  }
  return red ? 'red' : yellow ? 'yellow' : 'green';
}

export function countByStatus(items) {
  const c = { ok: 0, prod: 0, aprov: 0, pend: 0, cli: 0, nao: 0 };
  for (const it of items) if (isLive(it) && !isInfo(it) && it.status && !it.carried_to) c[it.status]++;
  return c;
}

export function monthStats(items) {
  const live = items.filter(it => isLive(it) && !isInfo(it) && it.status);
  const by = countByStatus(live);
  const carriedOut = live.filter(it => it.carried_to).length;
  const carriedIn = live.filter(it => it.carried_from).length;
  const done = live.filter(it => it.status === 'ok' && !it.carried_to);
  const overdue = live.filter(it => dueState(it) === 'overdue').length;
  const times = done.filter(it => it.completed_at).map(it => Math.max(0, diffDays(isoToDate(it.completed_at), isoToDate(it.created_at))));
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  const total = live.filter(it => !it.carried_to).length;
  return { total, by, done: done.length, open: total - done.length, overdue, carriedOut, carriedIn, avg, pct: total ? Math.round(done.length / total * 100) : 0 };
}

export const initialsOf = (name) => {
  const p = String(name || '?').trim().split(/\s+/);
  return ((p[0]?.[0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

export const DEFAULT_SETTINGS = {
  waiting_days: 2,
  template: DEFAULT_TEMPLATE,
};

export const NOTIF_TYPES = {
  next_step: 'Próxima etapa liberada',
  approval: 'Item foi para aprovação',
  due: 'Prazos (véspera, dia e atraso)',
  waiting: 'Aguardando cliente há X dias',
  mention: 'Menções com @',
  assigned: 'Quando me atribuem um item',
  weekly: 'Resumo da semana (segunda, 8h)',
};

export { addDays, parseDate };

// % concluído acumulado dia a dia no mês (para a minitendência dos cartões)
export function dailyPct(items, ym, todayStr) {
  const tracked = items.filter(i => !i.deleted_at && i.kind !== 'info' && i.status && !i.carried_to);
  if (!tracked.length) return [];
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const end = todayStr.slice(0, 7) === ym ? Number(todayStr.slice(8)) : last;
  const start = `${ym}-01`;
  const out = [];
  for (let d = 1; d <= end; d++) {
    const ds = `${ym}-${String(d).padStart(2, '0')}`;
    const total = tracked.filter(i => { const c = isoToDate(i.created_at); return (c < start ? start : c) <= ds; }).length;
    const done = tracked.filter(i => i.status === 'ok' && i.completed_at && isoToDate(i.completed_at) <= ds).length;
    out.push(total ? Math.round(done / total * 100) : 0);
  }
  return out;
}

/* ---------- Indicadores de gestão ----------
   Calculados com o que o banco já guarda: datas de conclusão, prazos e o histórico de status (Log). */
const DAY = 864e5;
const statusFromLog = (v) => { const m = /^(🟢|🟡|🟠|🔴|🔵|⚪)/u.exec(v || ''); return m ? Object.keys(STATUS).find(k => STATUS[k].emoji === m[1]) : null; };
export function indicators(items, logs, now = Date.now()) {
  const tracked = items.filter(i => !i.deleted_at && !isInfo(i) && i.status && !i.carried_to);
  // 1) Entregas no prazo: concluídas que tinham prazo, entregues até o dia do prazo
  const withDue = tracked.filter(i => i.status === 'ok' && i.completed_at && i.due_date);
  const onTime = withDue.filter(i => isoToDate(i.completed_at) <= i.due_date);
  const byPerson = {};
  for (const i of withDue) { const k = i.assignee_id || '-'; (byPerson[k] ||= { n: 0, ok: 0 }).n++; if (onTime.includes(i)) byPerson[k].ok++; }
  // 2) Tempo aguardando o cliente: soma dos períodos em "Aguardando cliente" (pelo histórico de status)
  const byItem = {};
  for (const l of logs) if (l.item_id && (l.field === 'Status' || l.action === 'criou')) (byItem[l.item_id] ||= []).push(l);
  const waits = [];
  for (const it of tracked) {
    const ls = (byItem[it.id] || []).slice().sort((a, b) => a.at.localeCompare(b.at));
    let total = 0, start = null, seen = false;
    for (const l of ls) {
      const st = statusFromLog(l.new_value);
      if (!st) continue;
      seen = true;
      if (st === 'cli' && start === null) start = new Date(l.at).getTime();
      else if (st !== 'cli' && start !== null) { total += new Date(l.at).getTime() - start; start = null; }
    }
    if (!seen && it.status === 'cli') start = new Date(it.status_since || it.created_at).getTime();
    if (start !== null && it.status === 'cli') total += now - start;
    if (total > 0) waits.push({ it, days: total / DAY });
  }
  // 3) Tempo médio por tópico (da inclusão até concluir) — onde o fluxo emperra
  const bySection = {};
  for (const i of tracked) {
    if (i.status !== 'ok' || !i.completed_at) continue;
    const d = Math.max(0, (new Date(i.completed_at) - new Date(i.created_at)) / DAY);
    (bySection[i.section] ||= []).push(d);
  }
  const sections = Object.entries(bySection).map(([n, l]) => ({ n: Number(n), avg: l.reduce((a, b) => a + b, 0) / l.length, count: l.length })).sort((a, b) => b.avg - a.avg);
  // 4) Pendências que passaram para o mês seguinte
  const carriedOut = items.filter(i => !i.deleted_at && i.carried_to).length;
  return {
    onTime: { n: withDue.length, ok: onTime.length, pct: withDue.length ? Math.round(onTime.length / withDue.length * 100) : null, byPerson },
    wait: { n: waits.length, avg: waits.length ? waits.reduce((a, w) => a + w.days, 0) / waits.length : null, max: waits.reduce((m, w) => Math.max(m, w.days), 0), list: waits.sort((a, b) => b.days - a.days) },
    sections,
    carriedOut,
  };
}
