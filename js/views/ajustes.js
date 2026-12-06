import { esc, fmtDateTime, diffDays, today, isoToDate, ymLabel, currentYM, nowISO } from '../util.js';
import { CLIENT_COLORS, PERSON_COLORS, NOTIF_TYPES, sectionTitle, sectionNum, DEFAULT_TEMPLATE } from '../model.js';
import {
  state, isAdmin, updateProfile, addPerson, removeAllowed, addClient, updateClient, client, template, setSetting,
  restoreItem, purgeItem, exportBackup, importBackupDemo, demoSwitchUser, demoReset, auth, waitingDays, person, uniqueInitials,
  activeClients, clientsOfEmail, setPersonClients,
} from '../store.js';
import { ICON, avatar, openSheet, closeSheet, toast, confirmSheet, empty, clientBadge, imageToDataURL, cropImage } from '../ui.js';
import { bind } from '../ui.js';
import { enablePush, pushPermission, isIOS, isStandalone } from '../push.js';
import { CONFIG } from '../config.js';
import { PALETTES, getMode, getColor, setTheme, themeVars, isDark } from '../theme.js';

const row = (inner, attrs = '') => `<div class="list-row" ${attrs}>${inner}</div>`;
const link = (href, label, sub = '') => `<a class="list-row" href="${href}" style="color:inherit;text-decoration:none"><span class="grow"><b>${label}</b>${sub ? `<div class="muted small">${sub}</div>` : ''}</span><span class="chev">${ICON.chevR}</span></a>`;
const back = (title, sub = '') => `<div class="client-head"><a class="icon-btn" href="#/ajustes" aria-label="Voltar">${ICON.back}</a><div class="grow"><h1>${title}</h1>${sub ? `<div class="muted small">${sub}</div>` : ''}</div></div>`;

export function renderAjustes(sub) {
  if (sub === 'pessoas' && isAdmin()) return pessoas();
  if (sub === 'clientes' && isAdmin()) return clientes();
  if (sub === 'modelo' && isAdmin()) return modelo();
  if (sub === 'lixeira' && isAdmin()) return lixeira();
  const me = state.me;
  const mode = getMode(), color = getColor(), dark = isDark();
  return `<div class="container">
    <div class="page-head"><div><h1>Ajustes</h1></div></div>
    <div class="card pad row">${avatar(me.id, { size: 'xl' })}<div class="grow"><b style="font-size:1rem">${esc(me.name)}</b><div class="muted small">${esc(me.email || '')}</div></div><button class="btn sm" data-edit-me>Editar</button></div>

    <div class="section-title">Notificações</div>
    <div class="card list">
      ${row(`<span class="grow"><b>Avisos no celular</b><div class="muted small">${pushPermission() === 'granted' ? 'Ativados neste aparelho' : isIOS() && !isStandalone() ? 'No iPhone: adicione à Tela de Início primeiro' : 'Toque para ativar neste aparelho'}</div></span><button class="btn sm ${pushPermission() === 'granted' ? '' : 'primary'}" data-push>${pushPermission() === 'granted' ? 'Testar' : 'Ativar'}</button>`)}
      ${Object.entries(NOTIF_TYPES).map(([k, l]) => row(`<span class="grow">${k === 'waiting' ? `Aguardando cliente há ${waitingDays()}+ dias` : l}</span><label class="switch"><input type="checkbox" data-pref="${k}" ${me.prefs?.[k] === false ? '' : 'checked'}><span></span></label>`)).join('')}
    </div>

    <div class="section-title">Aparência</div>
    <div class="card pad">
      <div class="small muted" style="margin-bottom:8px">Modo</div>
      <div class="chips">${[['auto', 'Automático'], ['dark', 'Escuro'], ['light', 'Claro']].map(([k, l]) => `<button class="chip ${mode === k ? 'on' : ''}" data-theme="${k}" aria-pressed="${mode === k}">${l}</button>`).join('')}</div>
      <div class="small muted" style="margin:14px 0 2px">Cor do app <span class="faint">· só para você, em todos os seus aparelhos</span></div>
      ${PALETTES.map(g => `<div class="pal-group">${g.group}</div><div class="pal-grid">${g.items.map(p => { const v = themeVars(p.id, dark); return `<button class="pal ${color === p.id ? 'on' : ''}" data-color="${p.id}" aria-pressed="${color === p.id}" aria-label="Cor ${esc(p.name)}" style="--pa:${v.accent};--pb:${v.bg};--pc2:${v.card};--pi:${v['accent-ink']}"><span class="pal-sw"><i></i>${color === p.id ? ICON.check : ''}</span><span class="pal-n">${esc(p.name)}</span></button>`; }).join('')}</div>`).join('')}
    </div>

    ${isAdmin() ? `<div class="section-title">Administração</div>
    <div class="card list">
      ${link('#/ajustes/pessoas', 'Pessoas e acessos', 'Liberar e remover acesso ao app')}
      ${link('#/ajustes/clientes', 'Clientes', 'Cadastrar, cores e arquivar')}
      ${link('#/ajustes/modelo', 'Modelo das 16 seções', 'Etapas que nascem em todo mês novo')}
      ${row(`<span class="grow"><b>Aviso "aguardando cliente"</b><div class="muted small">A partir de quantos dias desde a inclusão</div></span><input type="number" min="1" max="60" class="input" style="width:80px" data-wait value="${waitingDays()}">`)}
      ${link('#/ajustes/lixeira', 'Lixeira', 'Itens excluídos ficam 30 dias')}
      ${row(`<span class="grow"><b>Cópia de segurança</b><div class="muted small">Baixa todos os dados em um arquivo</div></span><button class="btn sm" data-backup>Baixar</button>`)}
    </div>` : ''}

    ${state.demo ? `<div class="section-title">Modo demonstração</div>
    <div class="card list">
      ${row(`<span class="grow"><b>Entrar como</b><div class="muted small">Teste o app como cada pessoa</div></span><select class="input" style="width:auto" data-as>${state.profiles.filter(p => p.active !== false).map(p => `<option value="${p.id}" ${p.id === me.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`)}
      ${row(`<span class="grow"><b>Restaurar arquivo de cópia</b></span><label class="btn sm">Escolher<input type="file" accept=".json" hidden data-restore></label>`)}
      ${row(`<span class="grow"><b>Recomeçar com dados de exemplo</b></span><button class="btn sm danger" data-reset>Recomeçar</button>`)}
    </div>` : `<div class="spacer"></div><div class="card list">${row(`<span class="grow"><b>Trocar senha</b></span><button class="btn sm" data-pass>Trocar</button>`)}${row(`<span class="grow"><b>Sair</b></span><button class="btn sm danger" data-logout>Sair</button>`)}</div>`}
    <p class="faint small" style="text-align:center;margin-top:20px">${esc(CONFIG.APP_NAME)} · v1.0</p>
  </div>`;
}

export function mountAjustes(root, sub) {
  if (isAdmin()) {
    if (sub === 'pessoas') return mountPessoas(root);
    if (sub === 'clientes') return mountClientes(root);
    if (sub === 'modelo') return mountModelo(root);
    if (sub === 'lixeira') return mountLixeira(root);
  }
  const me = state.me;
  root.querySelector('[data-edit-me]').onclick = () => editPerson(me.id);
  root.querySelector('[data-push]').onclick = async () => { const r = await enablePush(); toast(r.msg); window.dispatchEvent(new Event('rerender')); };
  root.querySelectorAll('[data-pref]').forEach(i => i.onchange = () => updateProfile(me.id, { prefs: { ...(me.prefs || {}), [i.dataset.pref]: i.checked } }));
  // Tema: muda na hora neste aparelho e guarda no perfil (os outros aparelhos da pessoa acompanham)
  const saveTheme = (patch) => { setTheme(patch); updateProfile(me.id, { prefs: { ...(me.prefs || {}), ...(patch.mode ? { theme_mode: patch.mode } : {}), ...(patch.color ? { theme_color: patch.color } : {}) } }).catch(() => {}); window.dispatchEvent(new Event('rerender')); };
  root.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => saveTheme({ mode: b.dataset.theme }));
  root.querySelectorAll('[data-color]').forEach(b => b.onclick = () => saveTheme({ color: b.dataset.color }));
  bind(root.querySelector('[data-wait]'), 'change', (e) => { const v = Math.max(1, Number(e.target.value) || 2); setSetting('waiting_days', v, 'Dias para aviso "aguardando cliente"'); toast('Salvo'); });
  bind(root.querySelector('[data-backup]'), 'click', () => {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `gestao-pendencias-backup-${today()}.json`; a.click();
  });
  bind(root.querySelector('[data-as]'), 'change', (e) => { demoSwitchUser(e.target.value); toast(`Agora você é ${person(e.target.value).name}`); });
  bind(root.querySelector('[data-reset]'), 'click', async () => { if (await confirmSheet('Recomeçar?', 'Apaga tudo deste aparelho e volta aos dados de exemplo.', 'Recomeçar', true)) demoReset(); });
  bind(root.querySelector('[data-restore]'), 'change', async (e) => {
    try { await importBackupDemo(JSON.parse(await e.target.files[0].text())); toast('Cópia restaurada'); } catch (err) { toast(err.message || 'Arquivo inválido'); }
  });
  bind(root.querySelector('[data-logout]'), 'click', async () => { await auth.signOut(); location.reload(); });
  bind(root.querySelector('[data-pass]'), 'click', changePassword);
}

function changePassword() {
  openSheet(() => `<h2>Trocar senha</h2><label class="field"><span>Nova senha (mínimo 8 caracteres)</span><input type="password" class="input" data-p autocomplete="new-password"></label><div class="err hidden" data-e></div><button class="btn primary block" data-s>Salvar</button>`, {
    onMount: (el) => el.querySelector('[data-s]').onclick = async () => {
      const p = el.querySelector('[data-p]').value; const e = el.querySelector('[data-e]');
      if (p.length < 8) { e.textContent = 'Use pelo menos 8 caracteres.'; e.classList.remove('hidden'); return; }
      const { error } = await auth.updatePassword(p);
      if (error) { e.textContent = error.message; e.classList.remove('hidden'); return; }
      closeSheet(); toast('Senha alterada');
    },
  });
}

/* ---------- Pessoas ---------- */
function editPerson(id) {
  const p = person(id);
  let color = p.color, photo = p.photo || null;
  const prev = () => `<span class="av xxl ${photo ? 'ph' : ''}" style="--pc:${color}">${photo ? `<img src="${photo}" alt="">` : esc(p.initials)}</span>`;
  openSheet(() => `<div class="sheet-head"><h2 class="grow">${id === state.me.id ? 'Meu perfil' : esc(p.name)}</h2><button class="icon-btn" data-close>${ICON.close}</button></div>
    <div class="row" style="gap:14px;margin-bottom:14px"><div data-ph-prev>${prev()}</div>
      <div class="grow"><b>Foto</b><div class="muted small">Aparece na sua bolinha, no topo e em tudo que você fizer no app.</div>
        <div class="row" style="margin-top:8px"><label class="btn sm">${photo ? 'Trocar foto' : 'Escolher foto'}<input type="file" accept="image/*" hidden data-ph></label><button class="btn sm danger ${photo ? '' : 'hidden'}" data-ph-rm>Remover</button></div></div></div>
    <label class="field"><span>Nome completo</span><input class="input" data-n value="${esc(p.name)}"></label>
    <label class="field"><span>Iniciais (aparecem quando não há foto)</span><input class="input" data-i maxlength="2" value="${esc(p.initials)}"></label>
    <div class="field"><span>Cor</span><div class="chips">${PERSON_COLORS.map(c => `<button class="chip ${c === color ? 'on' : ''}" data-c="${c}"><i style="background:${c}"></i></button>`).join('')}</div></div>
    <button class="btn primary block" data-s>Salvar</button>`, {
    onMount: (el, sheet) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      const show = () => { el.querySelector('[data-ph-prev]').innerHTML = prev(); el.querySelector('[data-ph-rm]').classList.toggle('hidden', !photo); };
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; el.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); show(); });
      el.querySelector('[data-ph]').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        e.target.value = '';
        try { const r = await cropImage(f, { title: 'Enquadrar foto' }); if (r) { photo = r; show(); } } catch { toast('Não foi possível ler a imagem'); }
      };
      el.querySelector('[data-ph-rm]').onclick = () => { photo = null; show(); };
      el.querySelector('[data-s]').onclick = async () => {
        const name = el.querySelector('[data-n]').value.trim(); const ini = el.querySelector('[data-i]').value.trim().toUpperCase();
        if (!name) return;
        const btn = el.querySelector('[data-s]'); btn.disabled = true; btn.textContent = 'Salvando…';
        try { await updateProfile(id, { name, initials: ini || uniqueInitials(name, id), color, photo }); }
        catch (e) { btn.disabled = false; btn.textContent = 'Salvar'; toast('Não salvou: ' + (e?.message || e), 6000); return; }
        closeSheet(); toast('Salvo');
      };
    },
  });
}

/* ---------- Clientes de cada pessoa ---------- */
// Chips para escolher clientes (vários)
const clientChips = (sel, attr) => `<div class="chips wrap">${activeClients().map(c => `<button type="button" class="chip ${sel.includes(c.id) ? 'on' : ''}" ${attr}="${c.id}"><i style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}</div>`;
// Texto que aparece embaixo do nome: quais clientes a pessoa vê
function accessLine(p) {
  if (p.is_admin) return '<div class="small acc-all">Administrador · vê todos os clientes</div>';
  const names = clientsOfEmail(p.email).map(id => client(id)).filter(c => c && !c.archived).map(c => esc(c.name));
  return names.length ? `<div class="small acc-list">Vê: ${names.join(', ')}</div>` : '<div class="small acc-none">Nenhum cliente vinculado · não vê nada</div>';
}
function editAccess(email, name) {
  email = (email || '').toLowerCase();
  let sel = clientsOfEmail(email).filter(id => activeClients().some(c => c.id === id));
  openSheet(() => `<div class="sheet-head"><div class="grow"><h2>Clientes de ${esc(name)}</h2><div class="muted small">Ela só vê no app os clientes marcados aqui.</div></div><button class="icon-btn" data-close>${ICON.close}</button></div>
    ${activeClients().length ? clientChips(sel, 'data-acc') : '<p class="muted">Nenhum cliente cadastrado ainda.</p>'}
    <div class="row" style="margin:12px 0 4px;gap:8px"><button class="btn sm" data-acc-all>Marcar todos</button><button class="btn sm" data-acc-none>Desmarcar todos</button></div>
    <button class="btn primary block" style="margin-top:10px" data-s>Salvar</button>`, {
    onMount: (el, sheet) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { const id = b.dataset.acc; sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]; sheet.refresh(); });
      el.querySelector('[data-acc-all]').onclick = () => { sel = activeClients().map(c => c.id); sheet.refresh(); };
      el.querySelector('[data-acc-none]').onclick = () => { sel = []; sheet.refresh(); };
      el.querySelector('[data-s]').onclick = async () => {
        const btn = el.querySelector('[data-s]'); btn.disabled = true; btn.textContent = 'Salvando…';
        // clientes arquivados que já estavam vinculados continuam vinculados
        const archived = clientsOfEmail(email).filter(id => client(id)?.archived);
        try { await setPersonClients(email, [...sel, ...archived]); }
        catch (e) { btn.disabled = false; btn.textContent = 'Salvar'; toast('Não salvou: ' + (e?.message || e), 6000); return; }
        closeSheet(); toast('Clientes atualizados');
      };
    },
  });
}

let newSel = [];
function pessoas() {
  const pending = state.allowed_emails.filter(a => !state.profiles.some(p => (p.email || '').toLowerCase() === a.email.toLowerCase()));
  return `<div class="container">${back('Pessoas e acessos', 'Quem você liberar aqui entra com o próprio e-mail e cria a senha no primeiro acesso.')}
    <div class="card pad">
      <div class="grid2"><label class="field"><span>Nome</span><input class="input" data-pn placeholder="Ex.: Ana Souza"></label><label class="field"><span>E-mail</span><input class="input" type="email" data-pe placeholder="ana@email.com" autocapitalize="off"></label></div>
      <div class="field"><span>Clientes que ela vai ver</span>${activeClients().length ? clientChips(newSel, 'data-pc') : '<div class="muted small">Cadastre um cliente em Ajustes › Clientes.</div>'}</div>
      <button class="btn primary block" data-padd>Liberar acesso</button>
      <div class="muted small" style="margin-top:8px">Depois é só mandar o link do app para a pessoa. Ela toca em <b>Primeiro acesso</b>, digita este e-mail e cria a senha.</div>
    </div>
    <div class="section-title">Com acesso <span class="count">${state.profiles.length}</span></div>
    <div class="card list">${state.profiles.map(p => row(`${avatar(p.id, { size: 'lg' })}<span class="grow"><b>${esc(p.name)}</b>${p.id === state.me.id ? ' <span class="muted small">(você)</span>' : ''}<div class="muted small">${esc(p.email || '')}${p.active === false ? ' · <span style="color:var(--danger)">acesso removido</span>' : ''}</div>${accessLine(p)}</span>
      <div class="p-actions">${p.is_admin ? '' : `<button class="btn sm" data-pacc="${esc(p.email || '')}" data-pname="${esc(p.name)}">Clientes</button>`}<button class="btn sm" data-pedit="${p.id}">Editar</button>${p.id !== state.me.id ? `<button class="btn sm ${p.active === false ? '' : 'danger'}" data-ptoggle="${p.id}">${p.active === false ? 'Reativar' : 'Remover'}</button>` : ''}</div>`, 'data-prow')).join('')}</div>
    ${pending.length ? `<div class="section-title">Aguardando primeiro acesso <span class="count">${pending.length}</span></div>
    <div class="card list">${pending.map(a => row(`<span class="av lg" style="--pc:${a.color}">${esc(a.initials)}</span><span class="grow"><b>${esc(a.name)}</b><div class="muted small">${esc(a.email)}</div>${accessLine(a)}</span><div class="p-actions">${a.is_admin ? '' : `<button class="btn sm" data-pacc="${esc(a.email)}" data-pname="${esc(a.name)}">Clientes</button>`}<button class="btn sm danger" data-pdel="${a.id}">Cancelar</button></div>`, 'data-prow')).join('')}</div>` : ''}
    <p class="muted small" style="margin-top:14px">Administradores (Karoline e Pedro) veem todos os clientes, os Relatórios e as configurações. As demais pessoas só veem os clientes vinculados a elas em <b>Clientes</b>.</p>
  </div>`;
}
function mountPessoas(root) {
  root.querySelector('[data-padd]').onclick = async () => {
    const name = root.querySelector('[data-pn]').value.trim(), email = root.querySelector('[data-pe]').value.trim().toLowerCase();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return toast('Preencha nome e e-mail válidos');
    if ([...state.profiles, ...state.allowed_emails].some(p => (p.email || '').toLowerCase() === email)) return toast('Este e-mail já tem acesso');
    if (activeClients().length && !newSel.length && !(await confirmSheet('Nenhum cliente marcado', `${name.split(' ')[0]} vai entrar no app sem ver nenhum cliente. Você pode vincular depois em "Clientes". Continuar?`, 'Liberar mesmo assim'))) return;
    const btn = root.querySelector('[data-padd]'); btn.disabled = true;
    try {
      await addPerson({ name, email });
      if (newSel.length) await setPersonClients(email, newSel);
    } catch (e) { btn.disabled = false; return toast('Não salvou: ' + (e?.message || e), 6000); }
    newSel = [];
    toast(`Acesso liberado para ${name.split(' ')[0]}`);
  };
  root.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { const id = b.dataset.pc; newSel = newSel.includes(id) ? newSel.filter(x => x !== id) : [...newSel, id]; b.classList.toggle('on', newSel.includes(id)); });
  root.querySelectorAll('[data-pacc]').forEach(b => b.onclick = () => editAccess(b.dataset.pacc, b.dataset.pname));
  root.querySelectorAll('[data-pedit]').forEach(b => b.onclick = () => editPerson(b.dataset.pedit));
  root.querySelectorAll('[data-ptoggle]').forEach(b => b.onclick = async () => {
    const p = person(b.dataset.ptoggle);
    if (p.active !== false && !(await confirmSheet(`Remover o acesso de ${p.name}?`, 'O histórico e o Log dela continuam. Você pode reativar depois.', 'Remover', true))) return;
    await updateProfile(p.id, { active: p.active === false });
  });
  root.querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => removeAllowed(b.dataset.pdel));
}

/* ---------- Clientes ---------- */
function clientes() {
  const list = [...state.clients].sort((a, b) => (a.archived - b.archived) || a.name.localeCompare(b.name, 'pt-BR'));
  return `<div class="container">${back('Clientes', 'Uma aba por conta de Instagram')}
    <button class="btn primary block" data-cadd>${ICON.plus} Novo cliente</button>
    <div class="spacer"></div>
    <div class="card list">${list.map(c => row(`${clientBadge(c, 40)}<span class="grow"><b>${esc(c.name)}</b>${c.archived ? '<div class="muted small">Arquivado</div>' : ''}</span><button class="btn sm" data-cedit="${c.id}">Editar</button>`)).join('') || row('<span class="muted">Nenhum cliente ainda.</span>')}</div>
  </div>`;
}
function mountClientes(root) {
  root.querySelector('[data-cadd]').onclick = () => editClient(null);
  root.querySelectorAll('[data-cedit]').forEach(b => b.onclick = () => editClient(b.dataset.cedit));
}
function editClient(id) {
  const c = id ? client(id) : null;
  const used = new Set(state.clients.map(x => x.color));
  let color = c?.color || CLIENT_COLORS.find(x => !used.has(x)) || CLIENT_COLORS[0];
  let logo = c?.logo || null;
  openSheet(() => `<div class="sheet-head"><h2 class="grow">${c ? 'Editar cliente' : 'Novo cliente'}</h2><button class="icon-btn" data-close>${ICON.close}</button></div>
    <div class="row" style="gap:14px;margin:6px 0 4px">
      <div data-logo-prev>${logo ? `<img class="client-badge logo" src="${logo}" style="width:64px;height:64px;border-radius:18px">` : `<span class="client-badge" style="--c:${color};width:64px;height:64px;border-radius:18px;font-size:1.5294rem">${esc((c?.name || '?')[0])}</span>`}</div>
      <div class="grow"><b>Foto ou logo da conta</b><div class="muted small">Aparece nos cartões, no painel e no PDF</div>
        <div class="row" style="margin-top:8px"><label class="btn sm">Escolher imagem<input type="file" accept="image/*" hidden data-logo></label>${logo ? '<button class="btn sm danger" data-logo-rm>Remover</button>' : ''}</div></div>
    </div>
    <label class="field"><span>Nome da conta</span><input class="input" data-n value="${esc(c?.name || '')}" placeholder="Ex.: Bookworm"></label>
    <div class="field"><span>Cor do cliente (calendário, abas e PDF)</span><div class="chips" style="flex-wrap:wrap">${CLIENT_COLORS.map(x => `<button class="chip ${x === color ? 'on' : ''}" data-c="${x}"><i style="background:${x};width:14px;height:14px"></i></button>`).join('')}</div></div>
    ${c ? `<label class="list-row card" style="margin:12px 0"><span class="grow"><b>Arquivado</b><div class="muted small">Some das listas, mas o histórico fica guardado</div></span><span class="switch"><input type="checkbox" data-a ${c.archived ? 'checked' : ''}><span></span></span></label>` : ''}
    <button class="btn primary block" data-s>${c ? 'Salvar' : 'Cadastrar'}</button>`, {
    onMount: (el) => {
      el.querySelector('[data-close]').onclick = closeSheet;
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; el.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); });
      el.querySelector('[data-logo]').onchange = async (e) => {
        try { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const r = await cropImage(f, { round: false, title: 'Enquadrar logo' }); if (!r) return; logo = r; el.querySelector('[data-logo-prev]').innerHTML = `<img class="client-badge logo" src="${logo}" style="width:64px;height:64px;border-radius:18px">`; } catch { toast('Não foi possível ler a imagem'); }
      };
      el.querySelector('[data-logo-rm]')?.addEventListener('click', () => { logo = null; el.querySelector('[data-logo-prev]').innerHTML = ''; });
      el.querySelector('[data-s]').onclick = async () => {
        const name = el.querySelector('[data-n]').value.trim(); if (!name) return toast('Informe o nome');
        if (c) await updateClient(c.id, { name, color, logo, archived: !!el.querySelector('[data-a]')?.checked });
        else await addClient({ name, color, logo });
        closeSheet(); toast('Salvo');
      };
    },
  });
}

/* ---------- Modelo ---------- */
let draft = null;
function modelo() {
  draft ||= JSON.parse(JSON.stringify(template()));
  const ym = currentYM();
  return `<div class="container">${back('Modelo das 16 seções', 'Vale para os próximos meses criados. Os meses já iniciados não mudam. Use {mes} para o nome do mês.')}
    ${draft.map((s, si) => `<div class="card sec"><div class="sec-head"><span class="sec-num">${sectionNum(s.n)}</span><input class="input" style="padding:8px 10px" data-stitle="${si}" value="${esc(s.title)}"></div>
      <div class="sec-body">
        ${s.type === 'periodos' ? `<div class="item muted small">Semanas do mês geradas automaticamente.</div>` : ''}
        ${s.type === 'lista' ? `<div class="item muted small">Lista livre: os conteúdos são adicionados durante o mês.</div>` : ''}
        ${s.items.map((t, ii) => `<div class="item"><input class="input" style="padding:8px 10px" data-it="${si}:${ii}" value="${esc(typeof t === 'string' ? t : t.t)}">${typeof t === 'string' ? '' : `<span class="tag">${t.input === 'date' ? 'data' : t.input === 'number' ? 'número' : 'texto'}</span>`}<button class="icon-btn" data-rm="${si}:${ii}" aria-label="Remover">${ICON.trash}</button></div>`).join('')}
        ${s.type !== 'periodos' ? `<div class="sec-foot"><button class="btn sm" data-addstep="${si}">${ICON.plus} Etapa</button><button class="btn sm" data-addinfo="${si}">${ICON.plus} Campo de data</button></div>` : ''}
      </div></div>`).join('')}
    <div class="grid2" style="margin-top:14px;position:sticky;bottom:calc(var(--nav-h) + var(--safe-b) + 10px)"><button class="btn block" data-restore-def>Restaurar padrão</button><button class="btn primary block" data-save>Salvar modelo</button></div>
  </div>`;
}
function mountModelo(root) {
  const rr = () => window.dispatchEvent(new Event('rerender'));
  root.querySelectorAll('[data-stitle]').forEach(i => i.oninput = () => { draft[i.dataset.stitle].title = i.value; });
  root.querySelectorAll('[data-it]').forEach(i => i.oninput = () => { const [s, k] = i.dataset.it.split(':').map(Number); const cur = draft[s].items[k]; if (typeof cur === 'string') draft[s].items[k] = i.value; else cur.t = i.value; });
  root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const [s, k] = b.dataset.rm.split(':').map(Number); draft[s].items.splice(k, 1); rr(); });
  root.querySelectorAll('[data-addstep]').forEach(b => b.onclick = () => { draft[b.dataset.addstep].items.push('Nova etapa'); rr(); });
  root.querySelectorAll('[data-addinfo]').forEach(b => b.onclick = () => { draft[b.dataset.addinfo].items.push({ t: 'Nova data', input: 'date' }); rr(); });
  root.querySelector('[data-restore-def]').onclick = () => { draft = JSON.parse(JSON.stringify(DEFAULT_TEMPLATE)); rr(); };
  root.querySelector('[data-save]').onclick = async () => {
    draft.forEach(s => { s.items = s.items.filter(t => (typeof t === 'string' ? t : t.t).trim()); });
    await setSetting('template', draft, 'Modelo das seções'); draft = null; toast('Modelo salvo'); location.hash = '#/ajustes';
  };
}

/* ---------- Lixeira ---------- */
function lixeira() {
  const del = state.items.filter(i => i.deleted_at).sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
  return `<div class="container">${back('Lixeira', 'Itens excluídos são apagados de vez depois de 30 dias')}
    ${del.length ? `<div class="card list">${del.map(i => row(`<span class="grow"><b>${esc(i.title)}</b><div class="muted small">${esc(client(i.client_id)?.name || '')} · ${ymLabel(i.ym)} · excluído por ${esc(person(i.deleted_by)?.name || '—')} em ${fmtDateTime(i.deleted_at)} · some em ${Math.max(0, 30 - diffDays(today(), isoToDate(i.deleted_at)))} dias</div></span><button class="btn sm" data-res="${i.id}">Restaurar</button><button class="icon-btn" data-purge="${i.id}" aria-label="Excluir de vez">${ICON.trash}</button>`)).join('')}</div>` : empty('trash', 'A lixeira está vazia', 'Itens excluídos ficam aqui por 30 dias.')}
  </div>`;
}
function mountLixeira(root) {
  root.querySelectorAll('[data-res]').forEach(b => b.onclick = async () => { await restoreItem(b.dataset.res); toast('Restaurado'); });
  root.querySelectorAll('[data-purge]').forEach(b => b.onclick = async () => { if (await confirmSheet('Excluir de vez?', 'Não dá para desfazer. O registro no Log continua.', 'Excluir', true)) purgeItem(b.dataset.purge); });
}
