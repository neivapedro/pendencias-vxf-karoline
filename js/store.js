// Estado do app + persistência (modo demonstração local ou Supabase) + ações com Log.
import { CONFIG, DEMO } from './config.js';
import { uid, nowISO, today, fmtDMY, addDays, diffDays, isoToDate } from './util.js';
import { STATUS, DEFAULT_SETTINGS, DEFAULT_TEMPLATE, buildMonthItems, isOpen, sectionTitle, initialsOf, PERSON_COLORS, monthStats } from './model.js';
import { seedDemo } from './seed.js';

const TABLES = ['profiles', 'clients', 'items', 'comments', 'logs', 'notifications', 'settings', 'allowed_emails', 'client_members'];

export const state = {
  me: null, profiles: [], clients: [], items: [], comments: [], logs: [], notifications: [], allowed_emails: [], client_members: [],
  settings: { ...DEFAULT_SETTINGS }, demo: DEMO, ready: false,
};

const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let raf = null;
export const emit = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = null; listeners.forEach(fn => fn()); }); };

/* ---------------- Backend local (modo demonstração) ---------------- */
const LS_KEY = 'radar-db-v1';
const local = {
  db: null,
  load() {
    try { this.db = JSON.parse(localStorage.getItem(LS_KEY)); } catch { this.db = null; }
    if (!this.db) { this.db = seedDemo(); this.save(); }
    for (const t of TABLES) this.db[t] ||= [];
    return this.db;
  },
  save() { localStorage.setItem(LS_KEY, JSON.stringify(this.db)); },
  async insert(table, rows) { this.db[table].push(...rows.map(r => ({ ...r }))); this.save(); },
  async update(table, ids, patch) { for (const r of this.db[table]) if (ids.includes(r.id)) Object.assign(r, patch); this.save(); },
  async remove(table, ids) { this.db[table] = this.db[table].filter(r => !ids.includes(r.id)); this.save(); },
  async upsertSetting(key, value) {
    const s = this.db.settings.find(x => x.key === key);
    if (s) s.value = value; else this.db.settings.push({ id: key, key, value });
    this.save();
  },
  reset() { localStorage.removeItem(LS_KEY); },
};

// Sincroniza abas abertas no mesmo aparelho (modo demo)
window.addEventListener('storage', (e) => {
  if (!DEMO || e.key !== LS_KEY) return;
  local.load(); hydrate(local.db); state.me = state.profiles.find(p => p.id === state.me?.id) || state.me; scope(); emit();
});

/* ---------------- Backend Supabase ---------------- */
export let sb = null;
// No Supabase as tabelas deste app têm o prefixo gp_ (projeto compartilhado com outros apps)
const P = (t) => 'gp_' + t;
const remote = {
  async fetchAll(table) {
    const out = []; const size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await sb.from(P(table)).select('*').range(from, from + size - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  },
  async insert(table, rows) {
    for (let i = 0; i < rows.length; i += 500) {
      // defaultToNull: false → campo que falta em alguma linha usa o valor padrão do banco (e não "vazio")
      const { error } = await sb.from(P(table)).insert(rows.slice(i, i + 500), { defaultToNull: false });
      if (error) throw error;
    }
  },
  async update(table, ids, patch) {
    const { error } = await sb.from(P(table)).update(patch).in('id', ids);
    if (error) throw error;
  },
  async remove(table, ids) {
    const { error } = await sb.from(P(table)).delete().in('id', ids);
    if (error) throw error;
  },
  async upsertSetting(key, value) {
    const { error } = await sb.from(P('settings')).upsert({ key, value }, { onConflict: 'key' });
    if (error) throw error;
  },
  subscribed: false,
  subscribe() {
    if (this.subscribed) return;
    this.subscribed = true;
    const ch = sb.channel('gp-tempo-real');
    for (const t of TABLES) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: P(t) }, (p) => {
        const table = t;
        if (table === 'settings') { if (p.new?.key) state.settings[p.new.key] = p.new.value; emit(); return; }
        if (!state[table]) return;
        // Vínculo de clientes mudou: recarrega tudo (pode ter ganhado ou perdido um cliente)
        if (table === 'client_members' || (table === 'profiles' && p.new?.id === state.me?.id && p.new.is_admin !== state.me.is_admin)) { reloadAll(); return; }
        // Quem não é administrador nunca guarda nada de cliente que não vê
        if (p.eventType !== 'DELETE' && !rowVisible(table, p.new)) return;
        if (p.eventType === 'DELETE') state[table] = state[table].filter(r => r.id !== p.old.id);
        else {
          const i = state[table].findIndex(r => r.id === p.new.id);
          if (i >= 0) state[table][i] = { ...state[table][i], ...p.new }; else state[table].push(p.new);
          if (table === 'profiles' && p.new.id === state.me?.id) state.me = { ...state.me, ...p.new };
        }
        emit();
      });
    }
    // Se a conexão de tempo real cair e voltar, busca tudo de novo (nada do que aconteceu no meio se perde)
    let joined = false;
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { if (joined) reloadAll(); joined = true; }
    });
  },
};

const backend = () => DEMO ? local : remote;

function hydrate(db) {
  for (const t of TABLES) if (t !== 'settings') state[t] = (db[t] || []).map(r => ({ ...r }));
  state.settings = { ...DEFAULT_SETTINGS };
  for (const s of db.settings || []) state.settings[s.key] = s.value;
  if (!Array.isArray(state.settings.template) || !state.settings.template.length) state.settings.template = DEFAULT_TEMPLATE;
}

/* ---------------- Inicialização e autenticação ---------------- */
export async function init() {
  if (DEMO) {
    local.load();
    hydrate(local.db);
    const meId = localStorage.getItem('radar-demo-me') || state.profiles.find(p => p.is_admin)?.id;
    state.me = state.profiles.find(p => p.id === meId) || state.profiles[0];
    scope();
    state.ready = true;
    autoPurge();
    return { ok: true };
  }
  sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gp-auth' } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return { ok: false, reason: 'login' };
  return loadRemote(session.user);
}

export async function loadRemote(user) {
  // Cria o perfil de quem já tinha conta no projeto (outros apps) e foi liberado pela Karoline
  try { await sb.rpc('gp_entrar'); } catch (e) { console.warn('gp_entrar', e); }
  await fetchAllTables();
  state.me = state.profiles.find(p => p.id === user.id) || null;
  if (!state.me) return { ok: false, reason: 'not_allowed' };
  if (state.me.active === false) return { ok: false, reason: 'inactive' };
  scope();
  state.ready = true;
  remote.subscribe();
  autoPurge();
  return { ok: true };
}
async function fetchAllTables() {
  const db = {};
  // Se pendências, clientes ou pessoas não carregarem, o app NÃO abre vazio (senão alguém poderia "iniciar" de novo um mês que já existe)
  const ESSENCIAIS = ['profiles', 'clients', 'items'];
  for (const t of TABLES) {
    try { db[t] = await remote.fetchAll(t); }
    catch (e) {
      console.warn('Falha ao carregar', t, e);
      if (ESSENCIAIS.includes(t)) throw new Error('Não foi possível carregar os dados. Verifique a internet e tente de novo.');
      db[t] = [];
    }
  }
  hydrate(db);
}
// Recarrega tudo do servidor (ex.: a Karoline vinculou ou tirou um cliente desta pessoa)
let reloading = null;
async function reloadAll() {
  if (DEMO || reloading) return reloading;
  reloading = (async () => {
    const meId = state.me?.id;
    try { await fetchAllTables(); } catch (e) { console.warn(e); return; }
    state.me = state.profiles.find(p => p.id === meId) || state.me;
    scope(); emit();
  })().finally(() => { reloading = null; });
  return reloading;
}

// Voltou para o app (aba visível de novo, computador acordou, internet voltou): busca o que mudou enquanto estava fora
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (state.ready && !DEMO && hiddenAt && Date.now() - hiddenAt > 20000) reloadAll();
});
window.addEventListener('online', () => { if (state.ready && !DEMO) reloadAll(); });

/* ---------------- Quem vê o quê ----------------
   Administradores (Karoline e Pedro) veem tudo. As demais pessoas só veem os clientes
   que um administrador vinculou a elas. O banco (RLS) já garante isso; aqui é uma 2ª trava. */
const emailOf = (p) => (p?.email || '').trim().toLowerCase();
export function canSee(clientId, who = state.me) {
  if (!who || who.active === false) return false;
  if (who.is_admin) return true;
  const e = emailOf(who);
  return !!e && state.client_members.some(m => m.client_id === clientId && m.email === e);
}
export const clientsOfEmail = (email) => state.client_members.filter(m => m.email === (email || '').toLowerCase()).map(m => m.client_id);
function rowVisible(table, r) {
  if (!state.me || state.me.is_admin || !r) return true;
  if (table === 'clients') return canSee(r.id);
  if (table === 'items') return canSee(r.client_id);
  if (table === 'comments') return state.items.some(i => i.id === r.item_id) || canSee(r.client_id);
  if (table === 'logs') return !!r.client_id && canSee(r.client_id);
  if (table === 'notifications') return !r.client_id || canSee(r.client_id);
  if (table === 'allowed_emails') return false;
  return true;
}
function scope() {
  if (!state.me || state.me.is_admin) return;
  const ok = new Set(state.clients.filter(c => canSee(c.id)).map(c => c.id));
  state.clients = state.clients.filter(c => ok.has(c.id));
  state.items = state.items.filter(i => ok.has(i.client_id));
  const itemIds = new Set(state.items.map(i => i.id));
  state.comments = state.comments.filter(c => itemIds.has(c.item_id));
  state.logs = state.logs.filter(l => l.client_id && ok.has(l.client_id));
  state.notifications = state.notifications.filter(n => !n.client_id || ok.has(n.client_id));
  state.client_members = state.client_members.filter(m => ok.has(m.client_id));
  state.allowed_emails = [];
}

export const auth = {
  signIn: (email, password) => sb.auth.signInWithPassword({ email, password }),
  signUp: (email, password) => sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }),
  reset: (email) => sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }),
  updatePassword: (password) => sb.auth.updateUser({ password }),
  signOut: () => sb.auth.signOut(),
  onEvent: (fn) => sb.auth.onAuthStateChange(fn),
};

export function demoSwitchUser(id) {
  localStorage.setItem('radar-demo-me', id);
  hydrate(local.db);
  state.me = state.profiles.find(p => p.id === id);
  scope();
  emit();
}
export function demoReset() { local.reset(); localStorage.removeItem('radar-demo-me'); location.reload(); }

/* ---------------- Consultas ---------------- */
export const isAdmin = () => !!state.me?.is_admin;
export const person = (id) => state.profiles.find(p => p.id === id);
export const client = (id) => state.clients.find(c => c.id === id);
export const activeClients = () => state.clients.filter(c => !c.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
export const item = (id) => state.items.find(i => i.id === id);
export const template = () => state.settings.template || DEFAULT_TEMPLATE;
export const sectionDef = (n) => template().find(s => s.n === n) || DEFAULT_TEMPLATE.find(s => s.n === n)
  || state.clients.flatMap(c => c.extra_sections || []).find(s => s.n === n) || { n, title: 'Tópico removido', type: 'lista', items: [] };

// Tópicos de um cliente, na ordem em que aparecem, já com a numeração 01, 02… recalculada.
// Modelo geral (menos os excluídos para este cliente) + tópicos próprios do cliente.
export function clientSections(cOrId) {
  const c = typeof cOrId === 'string' ? client(cOrId) : cOrId;
  const hidden = new Set(c?.hidden_sections || []);
  const all = [...template(), ...(c?.extra_sections || [])];
  const byN = new Map(all.map(s => [s.n, s]));
  const order = [];
  for (const n of c?.section_order || []) if (byN.has(n) && !order.includes(n)) order.push(n);
  // Tópicos que ainda não estão na ordem (ex.: novos no modelo) entram depois do anterior a eles
  all.forEach((s, i) => {
    if (order.includes(s.n)) return;
    const prev = all.slice(0, i).reverse().find(x => order.includes(x.n));
    order.splice(prev ? order.indexOf(prev.n) + 1 : 0, 0, s.n);
  });
  return order.filter(n => !hidden.has(n)).map((n, i) => ({ ...byN.get(n), num: String(i + 1).padStart(2, '0') }));
}
export const secNum = (clientId, n) => clientSections(clientId).find(s => s.n === n)?.num || '–';
export const waitingDays = () => Number(state.settings.waiting_days ?? 2);
export const liveItems = () => state.items.filter(i => !i.deleted_at);
export const monthItems = (clientId, ym) => state.items.filter(i => i.client_id === clientId && i.ym === ym && !i.deleted_at);
export const clientMonths = (clientId) => [...new Set(state.items.filter(i => i.client_id === clientId && !i.deleted_at).map(i => i.ym))].sort();
export const itemComments = (id) => state.comments.filter(c => c.item_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
export const itemLogs = (id) => state.logs.filter(l => l.item_id === id).sort((a, b) => b.at.localeCompare(a.at));
export const myNotifications = () => state.notifications.filter(n => n.user_id === state.me?.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
export const unreadCount = () => myNotifications().filter(n => !n.read).length;

/* ---------------- Log ---------------- */
const FIELD_LABEL = { status: 'Status', title: 'Título', due_date: 'Prazo', no_due: 'Sem prazo', assignee_id: 'Responsável', notes: 'Observações', record_date: 'Gravação', post_date: 'Postagem', value: 'Valor', link: 'Link' };

export function fmtField(field, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (field === 'status') return STATUS[v] ? `${STATUS[v].emoji} ${STATUS[v].label}` : v;
  if (/_date$/.test(field)) return fmtDMY(v);
  if (field === 'assignee_id') return person(v)?.name || '—';
  if (field === 'no_due') return v ? 'sim' : 'não';
  const s = String(v);
  return s.length > 80 ? s.slice(0, 80) + '…' : s;
}

async function writeLogs(entries) {
  const rows = entries.map(e => ({ id: uid(), at: nowISO(), user_id: state.me.id, ...e }));
  state.logs.push(...rows);
  emit();
  // o Log é secundário: se falhar, a ação principal (já salva) não é desfeita nem acusa erro
  try { await backend().insert('logs', rows); } catch (e) { console.warn('Log não gravado', e); }
}

const ctx = (it) => ({ client_id: it.client_id, item_id: it.id, ym: it.ym, section: it.section, item_title: it.title });

/* ---------------- Notificações ---------------- */
export async function notify(userIds, n) {
  const ids = [...new Set(userIds)].filter(id => id && id !== state.me.id);
  const rows = ids.filter(id => {
    const p = person(id); return p && p.active !== false && (p.prefs?.[n.kind] !== false) && (!n.client_id || canSee(n.client_id, p));
  }).map(id => ({ id: uid(), user_id: id, created_at: nowISO(), read: false, actor_id: state.me.id, ...n }));
  if (!rows.length) return;
  state.notifications.push(...rows);
  emit();
  try { await backend().insert('notifications', rows); } catch (e) { console.warn('Aviso não gravado', e); }
}
const admins = () => state.profiles.filter(p => p.is_admin && p.active !== false).map(p => p.id);

export async function markAllRead() {
  const ids = myNotifications().filter(n => !n.read).map(n => n.id);
  if (!ids.length) return;
  state.notifications.forEach(n => { if (ids.includes(n.id)) n.read = true; });
  emit();
  await backend().update('notifications', ids, { read: true });
}

/* ---------------- Itens ---------------- */
export async function addItem(data) {
  const now = nowISO();
  const sameSec = state.items.filter(i => i.client_id === data.client_id && i.ym === data.ym && i.section === data.section);
  const it = {
    id: uid(), kind: 'etapa', status: 'nao', position: sameSec.reduce((m, i) => Math.max(m, i.position || 0), 0) + 1,
    created_by: state.me.id, created_at: now, updated_by: state.me.id, updated_at: now, ...data,
  };
  if (it.status === 'ok') it.completed_at = now;
  state.items.push(it);
  emit();
  // se o servidor recusar, o item sai da tela e o erro sobe (nada "fantasma")
  try { await backend().insert('items', [it]); } catch (e) { state.items = state.items.filter(x => x !== it); emit(); throw e; }
  await writeLogs([{ ...ctx(it), action: 'criou', field: null, old_value: null, new_value: it.status ? fmtField('status', it.status) : null }]);
  if (it.assignee_id) await notifyAssigned(it);
  return it;
}

export async function updateItem(id, patch) {
  const it = item(id); if (!it) return;
  const changes = [];
  for (const [k, v] of Object.entries(patch)) {
    const old = it[k] ?? null, nv = v ?? null;
    if (old !== nv && !(old === '' && nv === null) && !(old === null && nv === '')) changes.push([k, old, nv]);
  }
  if (!changes.length) return;
  const now = nowISO();
  const full = { ...patch, updated_by: state.me.id, updated_at: now };
  if ('status' in patch) {
    if (patch.status === 'ok' && it.status !== 'ok') full.completed_at = now;
    if (patch.status !== 'ok' && it.status === 'ok') full.completed_at = null;
    full.status_since = now;
  }
  const before = { ...it };
  const pctBefore = 'status' in patch ? monthStats(monthItems(it.client_id, it.ym)).pct : null;
  if ('status' in patch) { state.lastPop = id; setTimeout(() => { if (state.lastPop === id) state.lastPop = null; }, 900); }
  Object.assign(it, full);
  emit();
  if (pctBefore !== null && pctBefore < 100 && monthStats(monthItems(it.client_id, it.ym)).pct === 100) {
    window.dispatchEvent(new CustomEvent('month-complete', { detail: { client: client(it.client_id)?.name, ym: it.ym } }));
  }
  try { await backend().update('items', [id], full); }
  catch (e) { for (const k of Object.keys(full)) it[k] = before[k]; emit(); throw e; }
  await writeLogs(changes.map(([f, o, n]) => ({ ...ctx(it), action: 'alterou', field: FIELD_LABEL[f] || f, old_value: fmtField(f, o), new_value: fmtField(f, n) })));
  await itemRules(before, it);
}

async function notifyAssigned(it) {
  const c = client(it.client_id);
  await notify([it.assignee_id], { kind: 'assigned', title: `${c?.name}: novo item para você`, body: `"${it.title}" (${sectionTitle(sectionDef(it.section), it.ym)})`, item_id: it.id, client_id: it.client_id });
}

async function itemRules(before, it) {
  const c = client(it.client_id);
  const sec = sectionTitle(sectionDef(it.section), it.ym);
  if (before.assignee_id !== it.assignee_id && it.assignee_id) await notifyAssigned(it);
  if (before.status !== it.status && it.status === 'aprov') {
    await notify(admins(), { kind: 'approval', title: `${c?.name}: item para aprovação`, body: `"${it.title}" (${sec}) foi para 🟠 Aguardando aprovação`, item_id: it.id, client_id: it.client_id });
  }
  if (before.status !== 'ok' && it.status === 'ok' && it.kind === 'etapa') {
    const next = state.items
      .filter(i => i.client_id === it.client_id && i.ym === it.ym && i.section === it.section && i.kind === 'etapa' && !i.deleted_at && i.status !== 'ok' && (i.position || 0) > (it.position || 0))
      .sort((a, b) => a.position - b.position)[0];
    if (next) {
      await notify(next.assignee_id ? [next.assignee_id] : admins(), { kind: 'next_step', title: `${c?.name}: próxima etapa liberada`, body: `"${it.title}" foi concluída. Agora: "${next.title}" (${sec})`, item_id: next.id, client_id: it.client_id });
    }
  }
}

export async function deleteItem(id) {
  if (!isAdmin()) return;
  const it = item(id); if (!it) return;
  const patch = { deleted_at: nowISO(), deleted_by: state.me.id };
  Object.assign(it, patch); emit();
  try { await backend().update('items', [id], patch); } catch (e) { Object.assign(it, { deleted_at: null, deleted_by: null }); emit(); throw e; }
  await writeLogs([{ ...ctx(it), action: 'excluiu', field: null, old_value: null, new_value: 'enviado para a lixeira' }]);
}
export async function restoreItem(id) {
  if (!isAdmin()) return;
  const it = item(id); if (!it) return;
  Object.assign(it, { deleted_at: null, deleted_by: null }); emit();
  await backend().update('items', [id], { deleted_at: null, deleted_by: null });
  const c = client(it.client_id);
  if (c && (c.hidden_sections || []).includes(it.section)) await restoreClientSection(c.id, it.section, { withItems: false });
  await writeLogs([{ ...ctx(it), action: 'restaurou', field: null, old_value: null, new_value: 'restaurado da lixeira' }]);
}
export async function purgeItem(id) {
  if (!isAdmin()) return;
  const it = item(id); if (!it) return;
  state.items = state.items.filter(i => i.id !== id); emit();
  await backend().remove('items', [id]);
  await writeLogs([{ ...ctx(it), action: 'excluiu', field: null, old_value: null, new_value: 'excluído definitivamente' }]);
}
async function autoPurge() {
  if (!isAdmin()) return;
  const limit = addDays(today(), -30);
  const old = state.items.filter(i => i.deleted_at && isoToDate(i.deleted_at) < limit).map(i => i.id);
  if (!old.length) return;
  state.items = state.items.filter(i => !old.includes(i.id));
  try { await backend().remove('items', old); } catch (e) { console.warn(e); }
}

/* ---------------- Comentários ---------------- */
export async function addComment(itemId, body) {
  const it = item(itemId); if (!it || !body.trim()) return;
  const cm = { id: uid(), item_id: itemId, client_id: it.client_id, author_id: state.me.id, body: body.trim(), created_at: nowISO() };
  state.comments.push(cm); emit();
  try { await backend().insert('comments', [cm]); } catch (e) { state.comments = state.comments.filter(x => x !== cm); emit(); throw e; }
  await writeLogs([{ ...ctx(it), action: 'comentou', field: null, old_value: null, new_value: cm.body.length > 120 ? cm.body.slice(0, 120) + '…' : cm.body }]);
  // Menções: @Nome ou @Iniciais
  const mentioned = state.profiles.filter(p => {
    const first = p.name.split(/\s+/)[0];
    return new RegExp(`@(${escapeRe(first)}|${escapeRe(p.initials || '')})\\b`, 'i').test(cm.body);
  }).map(p => p.id);
  const c = client(it.client_id);
  if (mentioned.length) await notify(mentioned, { kind: 'mention', title: `${state.me.name.split(' ')[0]} mencionou você`, body: `${c?.name} · "${it.title}": ${cm.body.slice(0, 140)}`, item_id: it.id, client_id: it.client_id });
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '\\b\\B';

/* ---------------- Mês ---------------- */
// Um mês só pode ser criado UMA vez por cliente (mesmo com toque duplo, dois aparelhos ou internet lenta)
const creating = new Map();
export function createMonth(clientId, ym, opts) {
  const key = clientId + '|' + ym;
  if (creating.has(key)) return creating.get(key);
  const job = createMonthOnce(clientId, ym, opts).finally(() => creating.delete(key));
  creating.set(key, job);
  return job;
}
// Busca no servidor as pendências de um mês e junta às que já estão na tela
async function pullMonth(clientId, ym) {
  const { data, error } = await sb.from(P('items')).select('*').eq('client_id', clientId).eq('ym', ym);
  if (error) throw error;
  for (const r of data) { const i = state.items.findIndex(x => x.id === r.id); if (i >= 0) state.items[i] = { ...state.items[i], ...r }; else state.items.push(r); }
  emit();
  return data;
}
async function createMonthOnce(clientId, ym, { carry = true } = {}) {
  const c = client(clientId);
  if (monthItems(clientId, ym).length) return [];
  // O servidor já tem este mês? (a tela pode estar desatualizada ou outra pessoa acabou de criar)
  if (!DEMO && (await pullMonth(clientId, ym)).some(i => !i.deleted_at)) return [];
  const prevYm = state.items.filter(i => i.client_id === clientId && i.ym < ym && !i.deleted_at).map(i => i.ym).sort().pop();
  const carryFrom = carry && prevYm ? state.items.filter(i => i.client_id === clientId && i.ym === prevYm && isOpen(i) && i.status !== 'nao') : [];
  // Os ids são fixos (cliente + mês + tópico + posição): se dois toques/aparelhos criarem o mesmo mês,
  // as duas tentativas geram os MESMOS ids e o banco aceita só uma (chave primária).
  // "gen" só muda se o mês já existiu e foi todo para a lixeira (para não colidir com os itens da lixeira).
  const gen = state.items.filter(i => i.client_id === clientId && i.ym === ym).length;
  let items = null;
  for (let tries = 0; tries < 3 && !items; tries++) {
    const built = buildMonthItems({ client: c, ym, template: clientSections(c), userId: state.me.id, carryFrom, salt: gen || tries ? `${gen}.${tries}` : '' });
    if (DEMO || !built.length) { items = built; break; }
    try { await backend().insert('items', built); items = built; }
    catch (e) {
      if (!(e?.code === '23505' || /duplicate|unique/i.test(e?.message || ''))) throw e;
      // Outra tentativa criou este mês ao mesmo tempo: só carrega o que ela criou
      if ((await pullMonth(clientId, ym)).some(i => !i.deleted_at)) return [];
    }
  }
  if (!items) throw new Error('Não foi possível iniciar o mês. Tente de novo.');
  for (const it of items) { const i = state.items.findIndex(x => x.id === it.id); if (i >= 0) state.items[i] = it; else state.items.push(it); }
  const carriedIds = carryFrom.map(i => i.id);
  state.items.forEach(i => { if (carriedIds.includes(i.id)) i.carried_to = ym; });
  emit();
  if (DEMO) await backend().insert('items', items);
  if (carriedIds.length) await backend().update('items', carriedIds, { carried_to: ym });
  await writeLogs([{ client_id: clientId, item_id: null, ym, section: null, item_title: null, action: 'iniciou o mês', field: null, old_value: null, new_value: carriedIds.length ? `${carriedIds.length} pendência(s) vieram do mês anterior` : 'mês criado a partir do modelo' }]);
  return items;
}

/* ---------------- Clientes ---------------- */
export async function addClient({ name, color, logo = null }) {
  if (!isAdmin()) return;
  const c = { id: uid(), name: name.trim(), color, logo, hidden_sections: [], archived: false, created_at: nowISO() };
  state.clients.push(c); emit();
  await backend().insert('clients', [c]);
  await writeLogs([{ client_id: c.id, item_id: null, ym: null, section: null, item_title: null, action: 'cadastrou o cliente', field: null, old_value: null, new_value: c.name }]);
  return c;
}
export async function updateClient(id, patch) {
  if (!isAdmin()) return;
  const c = client(id); if (!c) return;
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, c[k]]));
  Object.assign(c, patch); emit();
  // Se o servidor recusar, a tela volta ao que era e o erro sobe para quem chamou
  try { await backend().update('clients', [id], patch); } catch (e) { Object.assign(c, before); emit(); throw e; }
  await writeLogs([{ client_id: id, item_id: null, ym: null, section: null, item_title: null, action: 'alterou o cliente', field: Object.keys(patch).filter(k => k !== 'logo' || patch.logo !== c.logo).map(k => ({ name: 'nome', color: 'cor', logo: 'logo', archived: 'arquivado', hidden_sections: 'tópicos', extra_sections: 'tópicos', section_order: 'ordem dos tópicos' }[k] || k)).join(', '), old_value: null, new_value: c.name }]);
}

/* ---------------- Tópicos do cliente ---------------- */
export async function addClientSection(clientId, { title, afterN = null }) {
  if (!isAdmin()) return;
  const c = client(clientId); if (!c || !title.trim()) return;
  const used = [...template(), ...state.clients.flatMap(x => x.extra_sections || [])].map(s => s.n);
  const n = Math.max(100, ...used) + 1; // número interno único; a numeração exibida é recalculada
  const sec = { n, title: title.trim(), type: 'lista', items: [] };
  const order = clientSections(c).map(s => s.n);
  const hiddenOrder = (c.section_order || []).filter(x => !order.includes(x));
  const at = afterN === null ? order.length : afterN === 0 ? 0 : order.indexOf(afterN) + 1;
  order.splice(at, 0, n);
  await updateClient(clientId, { extra_sections: [...(c.extra_sections || []), sec], section_order: [...order, ...hiddenOrder] });
  return sec;
}
// Muda a posição de um tópico só deste cliente (beforeN = tópico que fica logo depois; null = vai para o fim)
export async function moveClientSection(clientId, n, beforeN = null) {
  if (!isAdmin()) return;
  const c = client(clientId); if (!c) return;
  const order = clientSections(c).map(s => s.n);
  if (!order.includes(n) || n === beforeN) return;
  const hiddenOrder = (c.section_order || []).filter(x => !order.includes(x));
  const rest = order.filter(x => x !== n);
  const at = beforeN === null ? rest.length : rest.indexOf(beforeN);
  rest.splice(at < 0 ? rest.length : at, 0, n);
  if (rest.join() === order.join()) return;
  await updateClient(clientId, { section_order: [...rest, ...hiddenOrder] });
}
export async function removeClientSection(clientId, n) {
  if (!isAdmin()) return;
  const c = client(clientId); if (!c) return;
  // Primeiro tira o tópico do cliente (se o servidor recusar, nada muda); depois os itens vão para a lixeira (30 dias)
  const isExtra = (c.extra_sections || []).some(s => s.n === n);
  if (isExtra) await updateClient(clientId, { extra_sections: c.extra_sections.filter(s => s.n !== n), section_order: (c.section_order || []).filter(x => x !== n) });
  else await updateClient(clientId, { hidden_sections: [...new Set([...(c.hidden_sections || []), n])].sort((a, b) => a - b) });
  for (const it of state.items.filter(i => i.client_id === clientId && i.section === n && !i.deleted_at)) await deleteItem(it.id);
}
export async function restoreClientSection(clientId, n, { withItems = true } = {}) {
  const c = client(clientId); if (!c) return;
  await updateClient(clientId, { hidden_sections: (c.hidden_sections || []).filter(x => x !== n) });
  // Os itens que foram para a lixeira junto com o tópico voltam também
  if (withItems) for (const it of state.items.filter(i => i.client_id === clientId && i.section === n && i.deleted_at)) await restoreItem(it.id);
}

/* ---------------- Pessoas ---------------- */
export async function addPerson({ name, email, is_admin = false }) {
  if (!isAdmin()) return;
  const color = PERSON_COLORS[state.profiles.length % PERSON_COLORS.length];
  const initials = uniqueInitials(name);
  if (DEMO) {
    const p = { id: uid(), name, email, initials, color, is_admin, active: true, prefs: {}, created_at: nowISO() };
    state.profiles.push(p); emit();
    await local.insert('profiles', [p]);
  } else {
    const row = { id: uid(), email: email.trim().toLowerCase(), name, initials, color, is_admin, created_at: nowISO() };
    state.allowed_emails.push(row); emit();
    await remote.insert('allowed_emails', [row]);
  }
  await writeLogs([{ client_id: null, item_id: null, ym: null, section: null, item_title: null, action: 'liberou acesso', field: null, old_value: null, new_value: `${name} (${email})` }]);
}
export function uniqueInitials(name, exceptId) {
  let ini = initialsOf(name);
  const taken = new Set([...state.profiles, ...state.allowed_emails].filter(p => p.id !== exceptId).map(p => p.initials));
  if (!taken.has(ini)) return ini;
  const first = name.trim()[0].toUpperCase();
  for (const ch of name.replace(/\s/g, '').slice(1).toUpperCase()) { if (!taken.has(first + ch)) return first + ch; }
  return ini;
}
export async function updateProfile(id, patch) {
  if (id !== state.me.id && !isAdmin()) return;
  const p = person(id); if (!p) return;
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, p[k]]));
  Object.assign(p, patch);
  if (id === state.me.id) state.me = p;
  emit();
  try { await backend().update('profiles', [id], patch); }
  catch (e) { Object.assign(p, before); emit(); throw e; }
  if ('active' in patch || 'is_admin' in patch) {
    await writeLogs([{ client_id: null, item_id: null, ym: null, section: null, item_title: null, action: 'alterou acesso', field: null, old_value: null, new_value: `${p.name}: ${patch.active === false ? 'acesso removido' : patch.active === true ? 'acesso reativado' : patch.is_admin ? 'administradora' : 'acesso padrão'}` }]);
  }
}
// Define quais clientes uma pessoa (pelo e-mail) vê. Só administradores.
export async function setPersonClients(email, clientIds) {
  if (!isAdmin()) return;
  email = (email || '').trim().toLowerCase(); if (!email) return;
  const cur = state.client_members.filter(m => m.email === email);
  const add = clientIds.filter(id => !cur.some(m => m.client_id === id)).map(client_id => ({ id: uid(), client_id, email, created_by: state.me.id, created_at: nowISO() }));
  const del = cur.filter(m => !clientIds.includes(m.client_id));
  if (!add.length && !del.length) return;
  const before = state.client_members.slice();
  state.client_members = state.client_members.filter(m => !del.includes(m)).concat(add); emit();
  try {
    if (add.length) await backend().insert('client_members', add);
    if (del.length) await backend().remove('client_members', del.map(m => m.id));
  } catch (e) { state.client_members = before; emit(); throw e; }
  const who = [...state.profiles, ...state.allowed_emails].find(p => emailOf(p) === email);
  const nomes = (ids) => ids.map(id => client(id)?.name).filter(Boolean).join(', ');
  await writeLogs([{ client_id: null, item_id: null, ym: null, section: null, item_title: null, action: 'alterou os clientes de', field: who?.name || email, old_value: nomes(cur.map(m => m.client_id)) || '—', new_value: nomes(clientIds) || '—' }]);
}

export async function removeAllowed(id) {
  if (!isAdmin()) return;
  state.allowed_emails = state.allowed_emails.filter(a => a.id !== id); emit();
  await remote.remove('allowed_emails', [id]);
}

/* ---------------- Configurações ---------------- */
export async function setSetting(key, value, label) {
  if (!isAdmin()) return;
  state.settings[key] = value; emit();
  await backend().upsertSetting(key, value);
  await writeLogs([{ client_id: null, item_id: null, ym: null, section: null, item_title: null, action: 'alterou configuração', field: label || key, old_value: null, new_value: typeof value === 'object' ? 'atualizado' : String(value) }]);
}

/* ---------------- Importação em lote ---------------- */
export async function importItems(rows, clientId, ym) {
  const now = nowISO();
  const items = rows.map((r, i) => ({
    id: uid(), client_id: clientId, ym, position: 500 + i, created_by: state.me.id, created_at: now, updated_by: state.me.id, updated_at: now,
    completed_at: r.status === 'ok' ? now : null, ...r,
  }));
  state.items.push(...items); emit();
  await backend().insert('items', items);
  await writeLogs([{ client_id: clientId, item_id: null, ym, section: null, item_title: null, action: 'importou do WhatsApp', field: null, old_value: null, new_value: `${items.length} item(ns)` }]);
}

/* ---------------- Cópia de segurança ---------------- */
export function exportBackup() {
  const data = { app: 'radar', version: 1, exported_at: nowISO() };
  for (const t of ['profiles', 'clients', 'items', 'comments', 'logs', 'allowed_emails']) data[t] = state[t];
  data.settings = Object.entries(state.settings).map(([key, value]) => ({ key, value }));
  return data;
}
export async function importBackupDemo(data) {
  if (!DEMO) throw new Error('Restauração automática disponível só no modo demonstração.');
  const db = {}; for (const t of TABLES) db[t] = data[t] || [];
  local.db = db; local.save(); hydrate(db); state.me = state.profiles.find(p => p.id === state.me?.id) || state.profiles.find(p => p.is_admin) || state.profiles[0]; scope(); emit();
}

export { DEMO, diffDays };
