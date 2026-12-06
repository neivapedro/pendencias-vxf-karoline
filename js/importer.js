// Importa o texto de pendências do WhatsApp e transforma em itens das seções.
import { esc, norm, ymLabel, ymName } from './util.js';
import { STATUS, STATUS_ORDER, sectionTitle, sectionNum } from './model.js';
import { client, template, clientSections, sectionDef, monthItems, createMonth, importItems } from './store.js';
import { ICON, openSheet, closeSheet, toast } from './ui.js';

// Palavras-chave → seção
const SECTION_KEYS = [
  [/pendencias? com o cliente/, 13],
  [/planejamento/, 1],
  [/captacao/, 2],
  [/roteiro/, 3],
  [/canva.*stor|stories.*canva/, 5],
  [/canva/, 4],
  [/(gravar|a gravar)/, 6],
  [/edicao|em edicao/, 7],
  [/aprovacao.*video|videos? em aprovacao/, 8],
  [/postage|legenda|capas? de reels/, 9],
  [/stories|story/, 10],
  [/incluir|demandas? extras?/, 11],
  [/trafego|criativo|anuncio/, 12],
  [/metrica|relatorio de/, 14],
  [/reuni|alinhamento/, 15],
  [/outras pendencias|outras/, 16],
];

const EMOJI_STATUS = [['✅', 'ok'], ['🟢', 'ok'], ['🟡', 'prod'], ['🟠', 'aprov'], ['🔴', 'pend'], ['🔵', 'cli'], ['⚪', 'nao']];
const WORD_STATUS = [
  [/aguardando (material|informac|retorno|foto|resposta)|aguardando .*cliente|do cliente\)?$/, 'cli'],
  [/aguardando aprovac|em aprovac|aprovacao da gerencia/, 'aprov'],
  [/em criacao|em producao|em andamento|editando|em edicao/, 'prod'],
  [/entregue|concluid|feito|ok$|postado/, 'ok'],
  [/pendente|marcar|falta/, 'pend'],
  [/nao iniciad/, 'nao'],
];

function detectSection(line) {
  const n = norm(line);
  const num = n.match(/^\s*(\d{1,2})\s*\|/);
  if (num && Number(num[1]) >= 1 && Number(num[1]) <= 16) return Number(num[1]);
  for (const [re, s] of SECTION_KEYS) if (re.test(n)) return s;
  return null;
}
function detectStatus(line) {
  for (const [e, s] of EMOJI_STATUS) if (line.includes(e)) return s;
  const n = norm(line);
  for (const [re, s] of WORD_STATUS) if (re.test(n)) return s;
  return null;
}
const isHeader = (raw) => {
  const s = raw.replace(/[^\p{L}\p{N}\s|—-]/gu, '').trim();
  if (!s || /^[-*•]/.test(raw.trim())) return false;
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (letters.length < 3) return false;
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length / letters.length;
  return upper > 0.75 || /^\d{1,2}\s*\|/.test(s);
};

export function parseWhatsapp(text, ym) {
  const year = ym.slice(0, 4);
  const lines = text.split(/\r?\n/).map(l => l.replace(/⁠|​/g, '').trim()).filter(Boolean);
  const rows = [];
  let current = 16, sub = '';
  for (const raw of lines) {
    if (/^-{3,}|^━+|^legenda/i.test(raw) || /^(alguma duvida|mes:|data da atualiza)/i.test(norm(raw))) continue;
    if (/^[🟢🟡🟠🔴🔵⚪]\s*\p{L}+/u.test(raw) && raw.length < 40 && !/:/.test(raw)) continue; // linha da legenda
    if (isHeader(raw)) {
      if (/^(pendencias|acompanhamento)/.test(norm(raw)) && !/com o cliente/.test(norm(raw))) continue; // título geral
      const s = detectSection(raw);
      if (s) { current = s; sub = ''; }
      sub = s ? '' : raw.replace(/[:\s]+$/, '');
      if (!s) current = current || 16;
      continue;
    }
    let body = raw.replace(/^[-*•⁠\s]+/, '').trim();
    if (!body) continue;
    // "Pendente para incluir:" / "Captação de outubro: Marcar" → títulos de grupo com dois pontos no fim
    if (/:\s*$/.test(body)) { const s = detectSection(body); if (s) { current = s; sub = ''; continue; } }
    let section = current;
    const lineSec = !/^[-*•]/.test(raw) ? detectSection(body.split(':')[0]) : null;
    if (lineSec && /:/.test(body)) section = lineSec;
    const status = detectStatus(body) || 'pend';
    // Datas dd/mm no início
    let post = null;
    const dm = body.match(/^(\d{1,2})\/(\d{1,2})(?:\s*(?:a|até)\s*\d{1,2}\/\d{1,2})?/);
    if (dm) { post = `${year}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`; }
    let title = body
      .replace(/[✅🟢🟡🟠🔴🔵⚪📚🔄]/gu, '')
      .replace(/^(\d{1,2}\/\d{1,2})(\s*[—–-]\s*\d{1,2}\/\d{1,2})?\s*[—–|-]?\s*/, '')
      .replace(/\s*\|\s*/g, ' | ').replace(/\s{2,}/g, ' ').replace(/[:\s|—-]+$/, '').trim();
    let notes = '';
    const paren = title.match(/\(([^)]+)\)\s*$/);
    if (paren) { notes = paren[1]; title = title.replace(/\s*\([^)]+\)\s*$/, ''); }
    if (sub && !notes) notes = sub;
    if (!title) continue;
    const kind = sectionDef(section)?.type === 'lista' ? 'conteudo' : 'etapa';
    rows.push({ include: true, section, status, title, notes, post_date: kind === 'conteudo' ? post : null, kind });
  }
  return rows;
}

export function openImport(clientId, ym) {
  const c = client(clientId);
  let step = 'paste', text = '', rows = [];
  const secs = clientSections(c).filter(s => s.type !== 'periodos');
  const render = () => {
    if (step === 'paste') return `<div class="sheet-head"><div class="grow"><h2>Importar do WhatsApp</h2><div class="muted small">${esc(c.name)} · ${ymLabel(ym)}</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
      <p class="muted small">Cole aqui a mensagem de pendências como vocês mandam hoje. O app separa por seção e lê os status pelos emojis (🟢🟡🟠🔴🔵⚪ ✅) e por palavras como "aguardando material do cliente" e "em criação". Você confere tudo antes de importar.</p>
      <textarea class="input" style="min-height:40vh;font-size:0.7647rem" data-text placeholder="PENDÊNCIAS ${esc(c.name.toUpperCase())}&#10;&#10;CANVA&#10;Feed: Entregue ✅&#10;…">${esc(text)}</textarea>
      <button class="btn primary block" style="margin-top:12px" data-parse>Ler mensagem</button>`;
    return `<div class="sheet-head"><div class="grow"><h2>Conferir importação</h2><div class="muted small">${rows.filter(r => r.include).length} de ${rows.length} itens serão criados em ${ymLabel(ym)}</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
      <div class="import-preview">${rows.map((r, i) => `<div class="import-row">
        <label class="check"><input type="checkbox" data-inc="${i}" ${r.include ? 'checked' : ''}><input class="input grow" data-title="${i}" value="${esc(r.title)}"></label>
        <div class="grid3"><select class="input" data-sec="${i}">${secs.map(s => `<option value="${s.n}" ${s.n === r.section ? 'selected' : ''}>${s.num} · ${esc(sectionTitle(s, ym))}</option>`).join('')}</select>
        <select class="input" data-st="${i}">${STATUS_ORDER.map(k => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${STATUS[k].emoji} ${STATUS[k].label}</option>`).join('')}</select></div>
        ${r.notes || r.post_date ? `<div class="muted small">${r.post_date ? `📲 ${r.post_date.slice(8)}/${r.post_date.slice(5, 7)} ` : ''}${esc(r.notes)}</div>` : ''}
      </div>`).join('') || '<div class="empty">Nada reconhecido no texto.</div>'}</div>
      <div class="grid2" style="margin-top:12px"><button class="btn block" data-backstep>Voltar</button><button class="btn primary block" data-go ${rows.some(r => r.include) ? '' : 'disabled'}>Importar</button></div>`;
  };
  openSheet(render, {
    onMount: (el, sheet) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelector('[data-text]')?.addEventListener('input', (e) => { text = e.target.value; });
      el.querySelector('[data-parse]')?.addEventListener('click', () => { rows = parseWhatsapp(text, ym); step = 'review'; sheet.refresh(); });
      el.querySelector('[data-backstep]')?.addEventListener('click', () => { step = 'paste'; sheet.refresh(); });
      el.querySelectorAll('[data-inc]').forEach(x => x.onchange = () => { rows[x.dataset.inc].include = x.checked; });
      el.querySelectorAll('[data-title]').forEach(x => x.oninput = () => { rows[x.dataset.title].title = x.value; });
      el.querySelectorAll('[data-sec]').forEach(x => x.onchange = () => { const r = rows[x.dataset.sec]; r.section = Number(x.value); r.kind = sectionDef(r.section)?.type === 'lista' ? 'conteudo' : 'etapa'; });
      el.querySelectorAll('[data-st]').forEach(x => x.onchange = () => { rows[x.dataset.st].status = x.value; });
      el.querySelector('[data-go]')?.addEventListener('click', async () => {
        const chosen = rows.filter(r => r.include && r.title.trim()).map(({ include, ...r }) => ({ ...r, title: r.title.trim(), notes: r.notes || null, no_due: true }));
        if (!monthItems(clientId, ym).length) await createMonth(clientId, ym);
        await importItems(chosen, clientId, ym);
        closeSheet(); toast(`${chosen.length} item(ns) importado(s)`);
      });
    },
  });
}
