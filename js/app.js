// Gestão - Pendências — inicialização, rotas e casca do app.
import { CONFIG, DEMO } from './config.js';
import { esc } from './util.js';
import { state, init, onChange, emit, auth, loadRemote, unreadCount, item, client, isAdmin } from './store.js';
import { ICON, avInner, logoSVG, showPersonPop, activeSheet, closeSheet, toast, celebrate } from './ui.js';
import { fmtNice } from './util.js';
import { ymLabel } from './util.js';
import { openItem, quickStatus, quickAdd, openNotifications, openSearch } from './sheets.js';
import { renderHoje } from './views/hoje.js';
import { initSwipe } from './swipe.js';
import { renderClientes, mountClientes } from './views/clientes.js';
import { renderCliente, mountCliente } from './views/cliente.js';
import { renderCalendario, mountCalendario } from './views/calendario.js';
import { renderLog, mountLog } from './views/log.js';
import { renderRelatorios, mountRelatorios } from './views/relatorios.js';
import { renderAjustes, mountAjustes } from './views/ajustes.js';

const app = document.getElementById('app');

/* ---------- Tema ---------- */
window.applyTheme = () => {
  const pref = localStorage.getItem('gp-theme') || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && !window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1C1714' : '#FAF7F2');
};
window.applyTheme();
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', window.applyTheme);

/* ---------- Rotas ---------- */
const NAV = [
  { key: 'hoje', label: 'Hoje', icon: ICON.today },
  { key: 'clientes', label: 'Clientes', icon: ICON.clients },
  { key: 'calendario', label: 'Calendário', icon: ICON.calendar },
  { key: 'log', label: 'Log', icon: ICON.log },
  { key: 'relatorios', label: 'Relatórios', icon: ICON.report, admin: true }, // só administradores (Karoline e Pedro)
];
const route = () => {
  const parts = (location.hash.replace(/^#\/?/, '') || 'hoje').split('/');
  return { name: parts[0] || 'hoje', a: parts[1], b: parts[2] };
};
const navKey = (r) => r.name === 'cliente' ? 'clientes' : r.name === 'item' ? 'hoje' : r.name;

function renderShell() {
  const navBtns = (cls) => NAV.map(n => `<a class="nav-btn ${n.admin && !isAdmin() ? 'hidden' : ''}" ${n.admin ? 'data-admin-only' : ''} data-nav="${n.key}" href="#/${n.key}">${n.icon}<span>${n.label}</span></a>`).join('');
  app.innerHTML = `
    <div class="shell">
      <nav class="side-nav"><div class="brand">${logoSVG(32)}<div class="brand-title ellipsis" title="${esc(CONFIG.APP_NAME)}">${esc(CONFIG.APP_NAME)}</div></div>${navBtns()}
        <a class="nav-btn" data-nav="ajustes" href="#/ajustes">${ICON.settings}<span>Ajustes</span></a></nav>
      <div class="main">
        <header class="topbar"><div class="container">
          <div class="tb-title ellipsis" data-tb-title aria-hidden="true"></div>
          <div class="grow"></div>
          <button class="icon-btn" data-search aria-label="Buscar">${ICON.search}</button>
          <button class="icon-btn" data-bell aria-label="Notificações">${ICON.bell}<span class="dot hidden" data-bell-count></span></button>
          <a class="av lg" data-me href="#/ajustes" style="text-decoration:none" aria-label="Ajustes"></a>
        </div></header>
        <main id="view"></main>
      </div>
    </div>
    <nav class="bottom-nav">${navBtns()}</nav>
    <button class="fab" data-fab aria-label="Nova pendência">${ICON.plus}</button>`;
  app.querySelector('[data-search]').onclick = openSearch;
  app.querySelector('[data-bell]').onclick = openNotifications;
  app.querySelector('[data-fab]').onclick = () => {
    const r = route();
    if (r.name === 'cliente') quickAdd({ clientId: r.a, ym: r.b }); else quickAdd();
  };
}

const TITLES = { hoje: 'Hoje', clientes: 'Clientes', calendario: 'Calendário', log: 'Log', relatorios: 'Relatórios', ajustes: 'Ajustes' };
function updateChrome() {
  const r = route();
  const tt = app.querySelector('[data-tb-title]');
  if (tt) tt.textContent = r.name === 'cliente' ? (client(r.a)?.name || 'Cliente') : (TITLES[r.name] || 'Hoje');
  // Na tela do cliente já existe o botão "+ Pendência"; o botão flutuante sai para não duplicar
  app.querySelector('[data-fab]')?.classList.toggle('hidden', !!document.querySelector('#view [data-add]'));
  app.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === navKey(r)));
  // Relatórios: só administradores (se o papel mudar com o app aberto, o menu acompanha)
  app.querySelectorAll('[data-admin-only]').forEach(a => a.classList.toggle('hidden', !isAdmin()));
  const n = unreadCount();
  const dot = app.querySelector('[data-bell-count]');
  dot.textContent = n > 9 ? '9+' : n; dot.classList.toggle('hidden', !n);
  const me = app.querySelector('[data-me]');
  me.style.setProperty('--pc', state.me.color); me.classList.toggle('ph', !!state.me.photo);
  const meHtml = avInner(state.me); if (me.innerHTML !== meHtml) me.innerHTML = meHtml;
}

let lastRouteKey = '';
let pending = false;
function renderView() {
  const view = document.getElementById('view');
  if (!view) return;
  const active = document.activeElement;
  if (active && view.contains(active) && /INPUT|TEXTAREA/.test(active.tagName) && active.type !== 'checkbox') { pending = true; return; }
  // Enquanto um tópico está sendo arrastado, a tela não é redesenhada (senão ele cairia do dedo)
  if (view.querySelector('[data-secs].reordering')) { window.__renderLater = true; return; }
  pending = false;
  const r = route();
  const key = location.hash;
  const sameRoute = key === lastRouteKey;
  const scroll = window.scrollY;
  let html = '', mount = null;
  switch (r.name) {
    case 'clientes': html = renderClientes(); mount = () => mountClientes(view); break;
    case 'cliente': html = renderCliente(r.a, r.b); mount = () => mountCliente(view, r.a, r.b); break;
    case 'calendario': html = renderCalendario(); mount = () => mountCalendario(view); break;
    case 'log': html = renderLog(); mount = () => mountLog(view); break;
    case 'relatorios':
      if (!isAdmin()) { history.replaceState(null, '', '#/hoje'); html = renderHoje(); break; }
      html = renderRelatorios(); mount = () => mountRelatorios(view); break;
    case 'ajustes': html = renderAjustes(r.a); mount = () => mountAjustes(view, r.a); break;
    default: html = renderHoje();
  }
  view.classList.toggle('enter', !sameRoute);
  view.innerHTML = html;
  mount && mount();
  updateChrome();
  if (sameRoute) window.scrollTo(0, scroll); else window.scrollTo(0, 0);
  onScroll();
  lastRouteKey = key;
  if (r.name === 'item' && r.a && !activeSheet()) { history.replaceState(null, '', '#/hoje'); lastRouteKey = '#/hoje'; if (item(r.a)) openItem(r.a); }
}

document.addEventListener('focusout', () => setTimeout(() => { if (pending) renderView(); }, 50));
window.addEventListener('hashchange', () => { closeSheet(); renderView(); });
window.addEventListener('rerender', renderView);
window.addEventListener('month-complete', (e) => celebrate(`🎉 ${e.detail.client}: ${ymLabel(e.detail.ym)} 100% concluído!`));

initSwipe();

/* ---------- Rolagem: título pequeno no topo e botão flutuante ---------- */
let lastY = 0;
function onScroll() {
  const y = window.scrollY;
  app.querySelector('.topbar')?.classList.toggle('scrolled', y > 44);
  const fab = app.querySelector('[data-fab]');
  if (fab) { if (y > lastY + 6 && y > 140) fab.classList.add('away'); else if (y < lastY - 6 || y < 140) fab.classList.remove('away'); }
  lastY = y;
}
window.addEventListener('scroll', onScroll, { passive: true });

/* ---------- Botões de data: abrem o calendário do aparelho e mostram "Qui, 10 dez" ---------- */
document.addEventListener('click', (e) => {
  const inp = e.target.closest('.date-btn input');
  if (inp && !inp.disabled) { try { inp.showPicker?.(); } catch {} }
}, true);
document.addEventListener('input', (e) => {
  const inp = e.target.closest?.('.date-btn input'); if (!inp) return;
  const box = inp.closest('.date-btn'), t = box.querySelector('.db-t');
  t.textContent = !inp.value ? (t.dataset.ph || 'Escolher') : inp.type === 'month' ? ymLabel(inp.value) : fmtNice(inp.value);
  box.classList.toggle('is-empty', !inp.value);
});

/* ---------- Cliques globais ---------- */
document.addEventListener('click', (e) => {
  const av = e.target.closest('[data-pop-person]');
  if (av) { e.stopPropagation(); e.preventDefault(); showPersonPop(av); return; }
  const qs = e.target.closest('[data-quick-status]');
  if (qs) { e.stopPropagation(); quickStatus(qs.dataset.quickStatus); return; }
  const oi = e.target.closest('[data-open-item]');
  if (oi && !e.target.closest('a,input,select,textarea')) { openItem(oi.dataset.openItem); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === 'Enter' && e.target.matches?.('[data-open-item]')) openItem(e.target.dataset.openItem);
});

/* ---------- Login (Supabase) ---------- */
function loginScreen(mode = 'login', msg = '') {
  const titles = { login: 'Entre para continuar', first: 'Primeiro acesso', forgot: 'Esqueci minha senha', recovery: 'Criar nova senha' };
  const pass = (attr, label, ac) => `<label class="field"><span>${label}</span><span class="in-ico">${ICON.lock}<input class="input" type="password" ${attr} autocomplete="${ac}"><button type="button" class="eye" data-eye aria-label="Mostrar senha">${ICON.eye}</button></span></label>`;
  app.innerHTML = `<div class="login"><div class="login-card">
    ${logoSVG(84).replace('class="brand-logo"', 'class="logo"')}
    <h1>${esc(CONFIG.APP_NAME)}</h1>
    <p class="muted">${titles[mode]}</p>
    ${mode !== 'recovery' ? `<label class="field"><span>E-mail</span><span class="in-ico">${ICON.mail}<input class="input" type="email" data-email autocomplete="email" autocapitalize="off" inputmode="email"></span></label>` : ''}
    ${mode !== 'forgot' ? pass('data-pass', mode === 'login' ? 'Senha' : 'Crie uma senha (mínimo 8 caracteres)', mode === 'login' ? 'current-password' : 'new-password') : ''}
    ${mode === 'first' || mode === 'recovery' ? pass('data-pass2', 'Repita a senha', 'new-password') : ''}
    <div class="err ${msg && !msg.startsWith('✓') ? '' : 'hidden'}" data-err>${esc(msg)}</div>
    <div class="okmsg ${msg.startsWith('✓') ? '' : 'hidden'}">${esc(msg.slice(1))}</div>
    <button class="btn primary block" style="margin-top:16px" data-go>${mode === 'login' ? 'Entrar' : mode === 'first' ? 'Criar minha senha' : mode === 'forgot' ? 'Enviar link por e-mail' : 'Salvar nova senha'}</button>
    <div class="login-links">
      ${mode === 'login' ? `<a href="#" data-mode="first">Primeiro acesso</a><a href="#" data-mode="forgot">Esqueci minha senha</a>` : mode !== 'recovery' ? `<a href="#" data-mode="login">← Voltar para entrar</a>` : ''}
    </div>
    ${mode === 'login' ? `<p class="faint small" style="margin-top:16px;text-align:center">Já usa outro app nosso com este e-mail? Entre com a mesma senha.</p>` : ''}
  </div></div>`;
  app.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => {
    const inp = b.parentElement.querySelector('input'); const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password'; b.innerHTML = show ? ICON.eyeOff : ICON.eye; b.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  });
  app.querySelectorAll('[data-mode]').forEach(a => a.onclick = (e) => { e.preventDefault(); loginScreen(a.dataset.mode); });
  const go = app.querySelector('[data-go]');
  const err = (m) => { const el = app.querySelector('[data-err]'); el.textContent = m; el.classList.remove('hidden'); go.disabled = false; };
  app.querySelectorAll('input').forEach(i => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); }));
  go.onclick = async () => {
    go.disabled = true;
    const email = app.querySelector('[data-email]')?.value.trim().toLowerCase();
    const pass = app.querySelector('[data-pass]')?.value || '';
    const pass2 = app.querySelector('[data-pass2]')?.value;
    if (mode !== 'recovery' && !email) return err('Informe o e-mail.');
    if (mode === 'login') {
      const { data, error } = await auth.signIn(email, pass);
      if (error) return err(/confirm/i.test(error.message) ? 'Confirme seu e-mail pelo link que enviamos e tente de novo.' : 'E-mail ou senha incorretos.');
      return start(data.user);
    }
    if (mode === 'first' || mode === 'recovery') {
      if (pass.length < 8) return err('A senha precisa ter pelo menos 8 caracteres.');
      if (pass !== pass2) return err('As senhas não conferem.');
    }
    if (mode === 'first') {
      const { data, error } = await auth.signUp(email, pass);
      if (error) return err(/database|not allowed|liberad/i.test(error.message) ? 'Este e-mail ainda não foi liberado. Peça para a Karoline liberar seu acesso no app.' : /registered|exists/i.test(error.message) ? 'Este e-mail já tem cadastro. Use "Entrar" ou "Esqueci minha senha".' : error.message);
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return err('Este e-mail já tem conta (de outro app nosso). Toque em "Voltar para entrar" e use a mesma senha, ou "Esqueci minha senha".');
      if (data.session) return start(data.user);
      return loginScreen('login', '✓Quase lá! Enviamos um e-mail de confirmação. Toque no link e depois entre aqui com sua senha.');
    }
    if (mode === 'forgot') {
      const { error } = await auth.reset(email);
      if (error) return err(error.message);
      return loginScreen('login', '✓Se o e-mail tiver acesso, você vai receber um link para criar uma nova senha.');
    }
    if (mode === 'recovery') {
      const { data, error } = await auth.updatePassword(pass);
      if (error) return err(error.message);
      return start(data.user);
    }
  };
}

function blockedScreen(text) {
  app.innerHTML = `<div class="login"><div class="login-card">${logoSVG(84).replace('class="brand-logo"', 'class="logo"')}<h1>${esc(CONFIG.APP_NAME)}</h1><p class="muted">${esc(text)}</p><button class="btn block" data-out style="margin-top:12px">Sair</button></div></div>`;
  app.querySelector('[data-out]').onclick = async () => { await auth.signOut(); location.reload(); };
}

let started = false;
function handle(res) {
  if (!res.ok) {
    if (res.reason === 'login') return loginScreen();
    if (res.reason === 'not_allowed') return blockedScreen('Seu e-mail ainda não tem acesso. Peça para a Karoline liberar no app.');
    if (res.reason === 'inactive') return blockedScreen('Seu acesso foi removido. Fale com a Karoline.');
  }
  if (started) return;
  started = true;
  if (/access_token|type=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/hoje');
  renderShell();
  renderView();
  onChange(() => { renderView(); activeSheet()?.refresh(); });
}
async function start(user) { handle(await loadRemote(user)); }

/* ---------- Erros: nunca em silêncio ---------- */
// Se qualquer ação falhar (internet, servidor), a pessoa vê o motivo em vez de um botão "sem função".
const errMsg = (e) => {
  const m = String(e?.message || e?.error_description || e || '');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  if (/row-level security|permission denied/i.test(m)) return 'Você não tem permissão para isso.';
  return m || 'Algo deu errado. Tente de novo.';
};
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  if (!state.ready) return;
  toast('Não foi possível concluir: ' + errMsg(e.reason), { type: 'err', ms: 7000 });
  // botões que ficaram travados em "Salvando…" voltam a funcionar
  document.querySelectorAll('button[disabled][data-start], .sheet button[disabled][data-save], .sheet button[disabled][data-s]').forEach(b => { b.disabled = false; });
});

/* ---------- Início ---------- */
(async () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'open-item' && item(e.data.id)) openItem(e.data.id); });
  }
  const recovery = /type=recovery/.test(location.hash);
  try {
    const res = await init();
    if (!DEMO) {
      auth.onEvent((ev) => {
        if (ev === 'PASSWORD_RECOVERY') loginScreen('recovery');
        if (ev === 'SIGNED_OUT') location.reload();
      });
      if (recovery) return loginScreen('recovery');
    }
    handle(res);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="login"><div class="login-card"><h1>Ops</h1><p class="muted">Não foi possível abrir o app. Verifique a internet e tente de novo.</p><pre class="small faint" style="white-space:pre-wrap">${esc(e.message || e)}</pre><button class="btn primary block" onclick="location.reload()">Tentar de novo</button></div></div>`;
  }
})();
