import { esc, currentYM, ymLabel } from '../util.js';
import { activeClients, client, monthItems, isAdmin, needMonths, ensureMonths, ensureMonthLogs } from '../store.js';
import { ymAdd } from '../util.js';
import { monthStats } from '../model.js';
import { ICON, openSheet, closeSheet, toast, clientBadge } from '../ui.js';
import { generatePDF, shareFile, loadJsPDF } from '../report-pdf.js';
import { whatsappText } from '../report-text.js';
import { monthBtn } from '../sheets.js';

const vs = { scope: 'all', ym: null, version: 'full' };

const ids = (scope) => scope === 'all' ? activeClients().map(c => c.id) : [scope];

export function renderRelatorios() {
  vs.ym ||= currentYM();
  const list = ids(vs.scope).filter(id => client(id));
  const loadSt = needMonths(list, [vs.ym]);
  const preview = list.map(id => { const c = client(id); const st = monthStats(monthItems(id, vs.ym)); return `<div class="list-row">${clientBadge(c, 30)}<span class="grow">${esc(c.name)}</span><span class="muted small">${st.total ? `${st.pct}% · ${st.open} em aberto${st.overdue ? ` · <span style="color:var(--danger)">${st.overdue} atrasadas</span>` : ''}` : 'mês não iniciado'}</span></div>`; }).join('');
  return `<div class="container">
    <div class="page-head"><div><h1>Relatórios</h1></div></div>
    <div class="card pad">
      <label class="field"><span>Clientes</span><select class="input" data-r="scope"><option value="all">Todos os clientes</option>${activeClients().map(c => `<option value="${c.id}" ${vs.scope === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="field"><span>Mês</span>${monthBtn('data-r="ym"', vs.ym)}</div>
      <div class="field"><span>Versão</span><div class="grid2">
        <button class="status-opt ${vs.version === 'full' ? 'on' : ''}" style="--sc:var(--accent)" data-v="full"><div><b>Completa</b><div class="muted small">Tudo: responsáveis, prazos, observações e atrasos</div></div></button>
        <button class="status-opt ${vs.version === 'client' ? 'on' : ''}" style="--sc:var(--accent)" data-v="client"><div><b>Para o cliente</b><div class="muted small">Visual limpo: entregue, em andamento e o que depende dele</div></div></button>
      </div></div>
      <div class="grid2" style="margin-top:14px">
        <button class="btn primary block" data-pdf>${ICON.pdf} Gerar PDF</button>
        <button class="btn block" data-txt>${ICON.whats} Texto WhatsApp</button>
      </div>
    </div>
    <div class="section-title">Incluído no relatório · ${ymLabel(vs.ym)}</div>
    ${loadSt === 'loading' ? '<div class="loading-line" role="status"><span class="spin" aria-hidden="true"></span>Carregando o mês…</div>' : loadSt === 'error' ? '<div class="banner">Sem internet: este mês ainda não foi baixado. Conecte-se para gerar o relatório.</div>' : ''}
    <div class="card list">${preview || '<div class="list-row muted">Nenhum cliente.</div>'}</div>
  </div>`;
}

export function mountRelatorios(root) {
  loadJsPDF().catch(() => {});
  const rr = () => window.dispatchEvent(new Event('rerender'));
  root.querySelectorAll('[data-r]').forEach(s => s.onchange = () => { vs[s.dataset.r] = s.value || currentYM(); s.blur(); rr(); });
  root.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { vs.version = b.dataset.v; rr(); });
  root.querySelector('[data-pdf]').onclick = (e) => runPDF(ids(vs.scope), vs.ym, vs.version, e.currentTarget);
  root.querySelector('[data-txt]').onclick = () => showText(ids(vs.scope), vs.ym, vs.version);
}

async function runPDF(clientIds, ym, version, btn) {
  if (!clientIds.length) return toast('Nenhum cliente para o relatório');
  const old = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando…'; }
  try {
    await ensureMonths(clientIds, Array.from({ length: 6 }, (_, i) => ymAdd(ym, i - 5)));
    if (version === 'full') await Promise.all(clientIds.map(id => ensureMonthLogs(id, ym)));
    const { blob, filename } = await generatePDF({ clientIds, ym, version });
    const r = await shareFile(blob, filename, 'Relatório de pendências');
    if (r === 'downloaded') toast('PDF baixado');
  } catch (e) { console.error(e); toast('Não foi possível gerar o PDF' + (/internet|fetch|load failed|network/i.test(e?.message || '') ? ': sem internet para baixar os meses.' : '')); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}

async function showText(clientIds, ym, version) {
  try { await ensureMonths(clientIds, [ym]); } catch { return toast('Sem internet: este mês ainda não foi baixado.', { type: 'err' }); }
  const text = whatsappText({ clientIds, ym, version });
  openSheet(() => `<div class="sheet-head"><h2 class="grow">Texto para WhatsApp</h2><button class="icon-btn" data-close>${ICON.close}</button></div>
    <textarea class="input" style="min-height:46vh;font-size:0.7647rem;font-family:ui-monospace,Menlo,monospace" data-t>${esc(text)}</textarea>
    <div class="grid2" style="margin-top:12px"><button class="btn block" data-copy>${ICON.copy} Copiar</button><button class="btn primary block" data-share>${ICON.share} ${isDesktop() ? 'Abrir no WhatsApp' : 'Compartilhar'}</button></div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      const t = () => el.querySelector('[data-t]').value;
      el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(t()); toast('Texto copiado'); } catch { el.querySelector('[data-t]').select(); document.execCommand('copy'); toast('Texto copiado'); } };
      el.querySelector('[data-share]').onclick = async () => {
        // celular: menu de compartilhar do aparelho; computador: abre o WhatsApp Web com o texto pronto
        if (navigator.share && !isDesktop()) { try { await navigator.share({ text: t() }); } catch {} }
        else { window.open('https://wa.me/?text=' + encodeURIComponent(t()), '_blank', 'noopener'); toast('Abrindo o WhatsApp…'); }
      };
    },
  });
}

// Atalho usado na tela do cliente
// Computador = mouse/trackpad (sem tela de toque como principal)
const isDesktop = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

export function openReport({ clientId, ym, mode }) {
  if (!isAdmin()) return; // relatórios: só administradores
  if (mode === 'pdf') loadJsPDF().catch(() => {});
  let version = 'full';
  openSheet(() => `<div class="sheet-head"><div class="grow"><h2>${mode === 'pdf' ? 'Relatório em PDF' : 'Texto para WhatsApp'}</h2><div class="muted small">${esc(client(clientId)?.name)} · ${ymLabel(ym)}</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
    <div class="grid2">
      <button class="status-opt ${version === 'full' ? 'on' : ''}" style="--sc:var(--accent)" data-v="full"><div><b>Completa</b><div class="muted small">Uso interno / Victor</div></div></button>
      <button class="status-opt" style="--sc:var(--accent)" data-v="client"><div><b>Para o cliente</b><div class="muted small">Visual limpo</div></div></button>
    </div>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
        version = b.dataset.v;
        if (mode === 'pdf') { b.textContent = 'Gerando…'; await runPDF([clientId], ym, version); closeSheet(); }
        else showText([clientId], ym, version);
      });
    },
  });
}
