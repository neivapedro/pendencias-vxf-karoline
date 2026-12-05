// Texto no formato que a equipe já usa no WhatsApp.
import { fmtDM, ymLabel, isoToDate } from './util.js';
import { STATUS, STATUS_ORDER, isInfo, isOpen, sectionTitle, sectionNum } from './model.js';
import { client, template, monthItems, person } from './store.js';

export function whatsappText({ clientIds, ym, version = 'full' }) {
  return clientIds.map(id => oneClient(id, ym, version)).filter(Boolean).join('\n\n━━━━━━━━━━━━━━\n\n');
}

function oneClient(id, ym, version) {
  const c = client(id); if (!c) return '';
  const items = monthItems(id, ym);
  if (!items.length) return `ACOMPANHAMENTO DE PROJETO | ${c.name.toUpperCase()}\n\nMês: ${ymLabel(ym)}\nMês ainda não iniciado no app.`;
  const last = items.reduce((m, i) => (i.updated_at > m ? i.updated_at : m), '');
  const hidden = new Set(c.hidden_sections || []);
  const out = [
    `ACOMPANHAMENTO DE PROJETO | ${c.name.toUpperCase()}`,
    '',
    `Mês: ${ymLabel(ym)}`,
    `Data da atualização: ${fmtDM(isoToDate(last))}`,
    '',
    'Legenda de status:',
    ...STATUS_ORDER.map(k => `${STATUS[k].emoji} ${STATUS[k].label}`),
  ];
  for (const sec of template()) {
    if (hidden.has(sec.n)) continue;
    let list = items.filter(i => i.section === sec.n).sort((a, b) => (a.position || 0) - (b.position || 0));
    if (sec.type === 'cliente') list = list.concat(items.filter(i => i.section !== 13 && isOpen(i) && i.status === 'cli'));
    if (!list.length) continue;
    out.push('', `${sectionNum(sec.n)} | ${sectionTitle(sec, ym).toUpperCase()}`);
    for (const it of list) out.push(line(it, version));
  }
  return out.join('\n');
}

function line(it, version) {
  if (isInfo(it)) {
    const v = it.input_type === 'date' && it.value ? fmtDM(it.value) : (it.value || '—');
    return `* ${it.title}: ${v}`;
  }
  const emo = STATUS[it.status]?.emoji || '';
  const parts = [];
  if (it.kind === 'conteudo' && (it.post_date || it.record_date)) {
    const d = it.post_date ? fmtDM(it.post_date) : `grava ${fmtDM(it.record_date)}`;
    parts.push(`* ${d} | ${it.title} | ${emo}`);
  } else parts.push(`* ${it.title}: ${emo}`);
  const extra = [];
  if (it.carried_from) extra.push('veio do mês anterior');
  if (it.carried_to) extra.push('passou para o mês seguinte');
  if (version === 'full') {
    if (it.due_date && isOpen(it)) extra.push(`prazo ${fmtDM(it.due_date)}`);
    if (it.assignee_id) extra.push(person(it.assignee_id)?.name.split(' ')[0]);
  }
  let s = parts[0] + (extra.length ? ` (${extra.join(' · ')})` : '');
  if (version === 'full' && it.notes) s += `\n   ↳ ${it.notes}`;
  return s;
}
