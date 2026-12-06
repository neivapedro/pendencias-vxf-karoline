// Estado do app + persistência (modo demonstração local ou Supabase) + ações com Log.
import { CONFIG, DEMO } from './config.js';
import { uid, nowISO, today, fmtDMY, addDays, diffDays, isoToDate, currentYM, ymAdd } from './util.js';
import { idbGet, idbSet } from './idb.js';
import { STATUS, DEFAULT_SETTINGS, DEFAULT_TEMPLATE, buildMonthItems, isOpen, sectionTitle, initialsOf, PERSON_COLORS, monthStats } from './model.js';
import { seedDemo } from './seed.js';

const TABLES = ['profiles', 'clients', 'items', 'comments', 'logs', 'notifications', 'settings', 'allowed_emails', 'client_members'];

export const state = {
  me: null, profiles: [], clients: [], items: [], comments: [], logs: [], notifications: [], allowed_emails: [], client_members: [],
  settings: { ...DEFAULT_SETTINGS }, demo: DEMO, ready: false, months: null, offlineSince: null,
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

// Erro de conexão (sem internet, servidor fora do ar, tempo esgotado): a alteração NÃO se perde,
// fica guardada no aparelho e é reenviada sozinha. Erro de regra do banco (permissão etc.) não é reenviado.
export function isNetErr(e) {
  if (!e) return false;
  if (navigator.onLine === false) return true;
  const code = String(e.code || '');
  if (/^(2|4|P0)/.test(code) && !/^PGRST30/.test(code)) return false;
  const m = String(e.message || e.error_description || e || '');
  if (/Failed to fetch|NetworkError|Load failed|network|fetch failed|abort|timeout|tempo esgotado|ECONN|offline|internet/i.test(m)) return true;
  if (e.status === 0 || e.status >= 500) return true;
  if (/PGRST30[0-3]|JWT expired/i.test(code + ' ' + m)) return true;
  return false;
}
const isDup = (e) => e?.code === '23505' || /duplicate key|unique constraint/i.test(e?.message || '');

// Pedido sem resposta não fica pendurado para sempre (internet fraca): desiste e tenta de novo depois
function timedFetch(input, init = {}) {
  const ms = (init.method || 'GET').toUpperCase() === 'GET' ? 45000 : 20000;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(new DOMException('Tempo esgotado (internet lenta)', 'TimeoutError')), ms);
  if (init.signal) { if (init.signal.aborted) ctl.abort(init.signal.reason); else init.signal.addEventListener('abort', () => ctl.abort(init.signal.reason), { once: true }); }
  return fetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(t));
}

const rest = {
  async fetchAll(table, filter) {
    const out = []; const size = 1000;
    for (let from = 0; ; from += size) {
      let q = sb.from(P(table)).select('*');
      if (filter) q = filter(q);
      const { data, error } = await q.order(table === 'settings' ? 'key' : 'id').range(from, from + size - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  },
  // Gravação que tolera repetição: se o registro já está no banco (reenvio da fila), conta como enviado
  async insert(table, rows) {
    for (let i = 0; i < rows.length; i += 500) {
      const part = rows.slice(i, i + 500);
      // defaultToNull: false → campo que falta em alguma linha usa o valor padrão do banco (e não "vazio")
      const { error } = await sb.from(P(table)).insert(part, { defaultToNull: false });
      if (!error) continue;
      if (!isDup(error)) throw error;
      for (const r of part) {
        const { error: e1 } = await sb.from(P(table)).insert([r], { defaultToNull: false });
        if (e1 && !isDup(e1)) throw e1;
      }
    }
  },
  // Gravação estrita (criação do mês): a cópia é recusada e o app descobre que outra pessoa criou antes
  async insertStrict(table, rows) {
    for (let i = 0; i < rows.length; i += 500) {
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
};

/* ---------------- Fila de alterações (nada se perde sem internet) ----------------
   Toda gravação passa por aqui. Com internet, vai direto. Sem internet (ou se a fila já tem algo
   esperando, para manter a ordem), a alteração é guardada no aparelho e reenviada sozinha. */
let outbox = [];
let outboxKey = null;
let flushing = null, retryTimer = null, retryDelay = 3000;
export const syncState = () => ({ pending: outbox.length, online: navigator.onLine !== false, sending: !!flushing });
const syncChanged = () => window.dispatchEvent(new Event('sync-status'));
function saveOutbox() { if (outboxKey) return idbSet(outboxKey, outbox); }
function enqueue(op) {
  outbox.push(JSON.parse(JSON.stringify({ id: uid(), at: nowISO(), tries: 0, ...op })));
  saveOutbox(); syncChanged(); scheduleFlush();
}
function scheduleFlush(ms) {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; flush(); }, ms ?? retryDelay);
  retryDelay = Math.min(retryDelay * 2, 60000);
}
async function send(op) {
  if (DEMO) throw new Error('send no modo demonstração');
  if (outbox.length || navigator.onLine === false || !sb) { enqueue(op); return 'queued'; }
  try { await execOp(op, false); return 'sent'; }
  catch (e) { if (isNetErr(e)) { enqueue(op); return 'queued'; } throw e; }
}
const same = (a, b) => (a ?? '') === (b ?? '') || (a != null && b != null && String(a) === String(b));
async function execOp(op, fromQueue) {
  if (op.t === 'insert') return rest.insert(op.table, op.rows);
  if (op.t === 'update') return fromQueue && op.table === 'items' && op.expect ? execQueuedItemUpdate(op) : rest.update(op.table, op.ids, op.patch);
  if (op.t === 'remove') return rest.remove(op.table, op.ids);
  if (op.t === 'setting') return rest.upsertSetting(op.key, op.value);
  if (op.t === 'month') {
    // Mês criado sem internet: se alguém já criou este mês no servidor, vale o do servidor (sem duplicar)
    const { data, error } = await sb.from(P('items')).select('id').eq('client_id', op.clientId).eq('ym', op.ym).is('deleted_at', null).limit(1);
    if (error) throw error;
    if (data.length) return { skipped: true };
    return rest.insert('items', op.rows);
  }
}
// Alteração feita sem internet num item: se outra pessoa mudou o MESMO campo depois, vale a dela (a mais recente)
async function execQueuedItemUpdate(op) {
  const { data, error } = await sb.from(P('items')).select('*').in('id', op.ids);
  if (error) throw error;
  const srv = data[0];
  if (!srv) return { conflicts: [] };
  const patch = { ...op.patch }; const conflicts = [];
  if (srv.updated_by && srv.updated_by !== state.me?.id && srv.updated_at && new Date(srv.updated_at) > new Date(op.at)) {
    for (const [k, old] of Object.entries(op.expect)) {
      if (!same(srv[k], old) && !same(srv[k], patch[k])) {
        conflicts.push({ itemId: srv.id, title: srv.title, field: k, who: srv.updated_by, mine: patch[k], theirs: srv[k] });
        delete patch[k];
        if (k === 'status') { delete patch.completed_at; delete patch.status_since; }
        if (k === 'no_due') delete patch.due_date;
      }
    }
    if (conflicts.length) {
      delete patch.updated_at; delete patch.updated_by;
      const it = item(srv.id); if (it) { for (const c of conflicts) it[c.field] = srv[c.field]; emit(); }
    }
  }
  if (Object.keys(patch).length) await rest.update('items', op.ids, patch);
  return { conflicts };
}
export function flush() {
  if (DEMO || !sb || !state.me || flushing || !outbox.length) return flushing || Promise.resolve(null);
  flushing = (async () => {
    let sent = 0; const failed = [], conflicts = [];
    while (outbox.length) {
      const op = outbox[0];
      try { const r = await execOp(op, true); if (r?.conflicts) conflicts.push(...r.conflicts); }
      catch (e) {
        op.tries = (op.tries || 0) + 1;
        if (isNetErr(e) && op.tries < 30) { saveOutbox(); scheduleFlush(); break; }
        console.warn('Alteração recusada pelo servidor', op, e); failed.push({ op, error: e });
      }
      outbox.shift(); sent++;
      await saveOutbox(); syncChanged();
    }
    return { sent, failed, conflicts, done: !outbox.length };
  })().finally(() => { flushing = null; syncChanged(); });
  flushing.then((r) => {
    if (!r?.done) return;
    retryDelay = 3000;
    if (r.sent) { reloadAll(); window.dispatchEvent(new CustomEvent('sync-done', { detail: r })); }
  });
  return flushing;
}
// Reaplica na tela o que ainda está na fila (os dados do servidor ainda não têm essas alterações)
function applyOp(op) {
  const arr = state[op.table];
  if (op.t === 'insert' || op.t === 'month') {
    if (!arr) return;
    for (const r of op.rows) { const i = arr.findIndex(x => x.id === r.id); if (i >= 0) arr[i] = { ...arr[i], ...r }; else arr.push({ ...r }); }
  } else if (op.t === 'update') { if (arr) for (const r of arr) if (op.ids.includes(r.id)) Object.assign(r, op.patch); }
  else if (op.t === 'remove') { if (arr) state[op.table] = arr.filter(r => !op.ids.includes(r.id)); }
  else if (op.t === 'setting') state.settings[op.key] = op.value;
}
const overlayPending = () => outbox.forEach(applyOp);
const pendingPatch = (table, row) => { for (const op of outbox) if (op.t === 'update' && op.table === table && op.ids.includes(row.id)) Object.assign(row, op.patch); };

// Ganchos da interface (perguntar à pessoa num conflito)
export const hooks = { conflict: null };

/* ---------------- Cópia local (abrir o app sem internet) ---------------- */
let snapTimer = null;
function saveSnapshot() {
  if (DEMO || !state.ready || !state.me) return;
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    const data = { v: 1, at: nowISO(), meId: state.me.id, settings: Object.entries(state.settings).map(([key, value]) => ({ key, value })), months: state.months, loaded: loadedDump() };
    for (const t of TABLES) if (t !== 'settings') data[t] = state[t];
    idbSet('snap:' + state.me.id, data);
  }, 1200);
}
async function loadSnapshot(userId) {
  const data = await idbGet('snap:' + userId);
  if (!data || data.meId !== userId) return false;
  hydrate(data);
  state.months = data.months || null;
  loadedRestore(data.loaded);
  state.offlineSince = data.at;
  return true;
}

/* ---------------- O que já foi baixado ----------------
   Ao abrir, o app baixa só o mês atual e o anterior (+ pendências abertas de meses antigos,
   lixeira, Log dos últimos 30 dias). Outros meses são buscados quando a pessoa pede. */
const LOG_DAYS = 30;
const loaded = { all: false, since: null, months: new Set(), clients: new Set(), logsSince: null, logsAll: false };
const loadedDump = () => ({ all: loaded.all, since: loaded.since, months: [...loaded.months], clients: [...loaded.clients], logsSince: loaded.logsSince, logsAll: loaded.logsAll });
function loadedRestore(d) {
  if (!d) { loaded.all = true; return; }
  Object.assign(loaded, { all: d.all, since: d.since, logsSince: d.logsSince, logsAll: d.logsAll });
  loaded.months = new Set(d.months || []); loaded.clients = new Set(d.clients || []);
}
export const isMonthLoaded = (clientId, ym) => DEMO || loaded.all || loaded.clients.has(clientId) || (!!loaded.since && ym >= loaded.since) || loaded.months.has(clientId + '|' + ym);
export const isClientFullyLoaded = (clientId) => DEMO || loaded.all || loaded.clients.has(clientId);
export const logsLoadedSince = () => (DEMO || loaded.logsAll ? null : loaded.logsSince);
const daysAgoISO = (n) => new Date(Date.now() - n * 864e5).toISOString();

function mergeRows(table, rows) {
  if (!state[table]) return;
  for (const r of rows) {
    if (!rowVisible(table, r)) continue;
    const i = state[table].findIndex(x => x.id === r.id);
    if (i >= 0) state[table][i] = { ...state[table][i], ...r }; else state[table].push(r);
    pendingPatch(table, i >= 0 ? state[table][i] : r);
  }
}
async function fetchCommentsFor(itemIds) {
  for (let i = 0; i < itemIds.length; i += 150) {
    const rows = await rest.fetchAll('comments', q => q.in('item_id', itemIds.slice(i, i + 150)));
    mergeRows('comments', rows);
  }
}

// Estado de carregamento de cada mês pedido: 'loading' | 'error'
const monthJobs = new Map();
const monthErr = new Map();
export function monthLoadState(clientId, ym) {
  if (isMonthLoaded(clientId, ym)) return 'ok';
  const k = clientId + '|' + ym;
  if (monthJobs.has(k)) return 'loading';
  return monthErr.has(k) ? 'error' : 'idle';
}
// Garante que os meses pedidos estão no aparelho (baixa os que faltam)
export function ensureMonths(clientIds, yms) {
  if (DEMO || loaded.all || !sb) return Promise.resolve();
  const pairs = [];
  for (const c of clientIds) for (const y of yms) if (!isMonthLoaded(c, y) && !monthJobs.has(c + '|' + y)) pairs.push([c, y]);
  const waiting = [];
  for (const c of clientIds) for (const y of yms) { const j = monthJobs.get(c + '|' + y); if (j) waiting.push(j); }
  if (!pairs.length) return Promise.all(waiting).then(() => {});
  const cids = [...new Set(pairs.map(p => p[0]))], ys = [...new Set(pairs.map(p => p[1]))];
  const job = (async () => {
    const rows = await rest.fetchAll('items', q => q.in('client_id', cids).in('ym', ys));
    mergeRows('items', rows);
    await fetchCommentsFor(rows.map(r => r.id));
    for (const [c, y] of pairs) { loaded.months.add(c + '|' + y); monthErr.delete(c + '|' + y); }
    emit();
  })();
  const done = job.catch((e) => { for (const [c, y] of pairs) monthErr.set(c + '|' + y, e); emit(); throw e; })
    .finally(() => { for (const [c, y] of pairs) monthJobs.delete(c + '|' + y); });
  for (const [c, y] of pairs) monthJobs.set(c + '|' + y, done);
  emit();
  return Promise.all([done, ...waiting]).then(() => {});
}
// Pede o mês e não espera (para usar dentro do desenho da tela). Devolve o estado atual.
export function needMonths(clientIds, yms) {
  const st = clientIds.flatMap(c => yms.map(y => monthLoadState(c, y)));
  if (st.includes('idle')) { ensureMonths(clientIds, yms).catch(() => {}); return 'loading'; }
  return st.includes('loading') ? 'loading' : st.includes('error') ? 'error' : 'ok';
}
export const retryMonths = (clientIds, yms) => { for (const c of clientIds) for (const y of yms) monthErr.delete(c + '|' + y); return ensureMonths(clientIds, yms); };

// Todos os meses de um cliente
const clientJobs = new Map();
export function ensureClientAll(clientId) {
  if (isClientFullyLoaded(clientId) || !sb) return Promise.resolve();
  if (clientJobs.has(clientId)) return clientJobs.get(clientId);
  const job = (async () => {
    const rows = await rest.fetchAll('items', q => q.eq('client_id', clientId));
    mergeRows('items', rows);
    await fetchCommentsFor(rows.map(r => r.id));
    loaded.clients.add(clientId);
    emit();
  })().finally(() => clientJobs.delete(clientId));
  clientJobs.set(clientId, job);
  return job;
}

// Log mais antigo (o app abre com os últimos 30 dias)
let logJob = null;
export function ensureLogs(days) {
  if (DEMO || loaded.logsAll || !sb) return Promise.resolve();
  const since = days === 'all' ? null : daysAgoISO(Number(days));
  if (since && loaded.logsSince && since >= loaded.logsSince) return Promise.resolve();
  if (logJob) return logJob;
  logJob = (async () => {
    const until = loaded.logsSince;
    const rows = await rest.fetchAll('logs', q => { if (since) q = q.gte('at', since); if (until) q = q.lt('at', until); return q; });
    mergeRows('logs', rows);
    if (since) loaded.logsSince = since; else loaded.logsAll = true;
    emit();
  })().finally(() => { logJob = null; });
  return logJob;
}

// Histórico (Log) de um cliente num mês — usado nos indicadores de gestão
const monthLogsLoaded = new Set(), monthLogJobs = new Map();
export function needMonthLogs(clientId, ym) {
  const k = clientId + '|' + ym;
  if (DEMO || !sb || loaded.logsAll || monthLogsLoaded.has(k)) return 'ok';
  // o Log dos últimos 30 dias já veio ao abrir: basta se o mês começou depois disso
  if (loaded.logsSince && `${ym}-01` >= loaded.logsSince.slice(0, 10)) return 'ok';
  if (monthLogJobs.has(k)) return 'loading';
  const job = rest.fetchAll('logs', q => q.eq('client_id', clientId).eq('ym', ym))
    .then(rows => { mergeRows('logs', rows); monthLogsLoaded.add(k); emit(); })
    .catch(e => { console.warn(e); monthLogsLoaded.add(k); })
    .finally(() => monthLogJobs.delete(k));
  monthLogJobs.set(k, job);
  return 'loading';
}
export const ensureMonthLogs = (clientId, ym) => { needMonthLogs(clientId, ym); return monthLogJobs.get(clientId + '|' + ym) || Promise.resolve(); };

// Detalhe de um item (comentários e histórico completos), mesmo de meses antigos
export async function ensureItem(id) {
  if (DEMO || !sb) return item(id);
  try {
    if (!item(id)) { const { data, error } = await sb.from(P('items')).select('*').eq('id', id); if (error) throw error; mergeRows('items', data); }
    const [cm, lg] = await Promise.all([
      sb.from(P('comments')).select('*').eq('item_id', id),
      sb.from(P('logs')).select('*').eq('item_id', id),
    ]);
    if (!cm.error) mergeRows('comments', cm.data);
    if (!lg.error) mergeRows('logs', lg.data);
    emit();
  } catch (e) { if (!isNetErr(e)) console.warn(e); }
  return item(id);
}

// Busca também nos meses que ainda não estão no aparelho
export async function searchRemote(text) {
  if (DEMO || !sb) return [];
  const t = String(text).replace(/[,()*%\\:."']/g, ' ').trim();
  if (t.length < 2) return [];
  const { data, error } = await sb.from(P('items')).select('*').is('deleted_at', null).or(`title.ilike.*${t}*,notes.ilike.*${t}*`).order('ym', { ascending: false }).limit(80);
  if (error) throw error;
  mergeRows('items', data);
  emit();
  return data.map(r => r.id);
}

// Lista de meses de cada cliente (sem baixar os itens): { client_id, ym, total, done, open_n }
async function fetchMonthList() {
  const { data, error } = await sb.rpc('gp_months');
  if (error) throw error;
  return data || [];
}

const realtime = {
  subscribed: false,
  subscribe() {
    if (this.subscribed) return;
    this.subscribed = true;
    const ch = sb.channel('gp-tempo-real');
    for (const t of TABLES) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: P(t) }, (p) => {
        const table = t;
        if (table === 'settings') { if (p.new?.key && !outbox.some(o => o.t === 'setting' && o.key === p.new.key)) state.settings[p.new.key] = p.new.value; emit(); return; }
        if (!state[table]) return;
        // Vínculo de clientes mudou: recarrega tudo (pode ter ganhado ou perdido um cliente)
        if (table === 'client_members' || (table === 'profiles' && p.new?.id === state.me?.id && p.new.is_admin !== state.me.is_admin)) { reloadAll(); return; }
        // Quem não é administrador nunca guarda nada de cliente que não vê
        if (p.eventType !== 'DELETE' && !rowVisible(table, p.new)) return;
        if (p.eventType === 'DELETE') state[table] = state[table].filter(r => r.id !== p.old.id);
        else {
          const i = state[table].findIndex(r => r.id === p.new.id);
          if (i >= 0) state[table][i] = { ...state[table][i], ...p.new }; else state[table].push(p.new);
          pendingPatch(table, state[table][i >= 0 ? i : state[table].length - 1]);
          if (table === 'profiles' && p.new.id === state.me?.id) state.me = { ...state.me, ...p.new };
          if (table === 'items' && state.months && !state.months.some(m => m.client_id === p.new.client_id && m.ym === p.new.ym)) state.months.push({ client_id: p.new.client_id, ym: p.new.ym, total: 0, done: 0, open_n: 0 });
        }
        emit();
      });
    }
    // Se a conexão de tempo real cair e voltar, busca tudo de novo e envia o que estava na fila
    let joined = false;
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { if (joined) { if (outbox.length) flush(); else reloadAll(); } joined = true; }
    });
  },
};

const queued = {
  insert: (table, rows) => send({ t: 'insert', table, rows }),
  update: (table, ids, patch) => send({ t: 'update', table, ids, patch }),
  remove: (table, ids) => send({ t: 'remove', table, ids }),
  upsertSetting: (key, value) => send({ t: 'setting', key, value }),
};
const backend = () => DEMO ? local : queued;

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
  sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gp-auth' }, global: { fetch: timedFetch } });
  let session = null;
  try { ({ data: { session } } = await sb.auth.getSession()); } catch (e) { console.warn('sessão', e); }
  if (!session) {
    // Sem internet a sessão salva não consegue ser renovada agora: abre com os dados guardados no aparelho
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('gp-auth') || 'null'); } catch {}
    const user = saved?.user || saved?.currentSession?.user;
    if (user?.id) return loadRemote(user);
    return { ok: false, reason: 'login' };
  }
  return loadRemote(session.user);
}

export async function loadRemote(user) {
  outboxKey = 'outbox:' + user.id;
  outbox = (await idbGet(outboxKey)) || [];
  syncChanged();
  // Cria o perfil de quem já tinha conta no projeto (outros apps) e foi liberado pela Karoline
  try { await sb.rpc('gp_entrar'); } catch (e) { console.warn('gp_entrar', e); }
  try { await fetchAllTables(); }
  catch (e) {
    // Sem internet: abre com a última cópia guardada neste aparelho (nada do que foi feito se perde)
    if (!isNetErr(e.cause || e) || !(await loadSnapshot(user.id))) {
      if (isNetErr(e.cause || e) && !(await idbGet('snap:' + user.id))) throw new Error('Sem internet. Abra o app uma vez com internet para ele guardar os dados neste aparelho.');
      throw e;
    }
  }
  overlayPending();
  state.me = state.profiles.find(p => p.id === user.id) || null;
  if (!state.me) return { ok: false, reason: 'not_allowed' };
  if (state.me.active === false) return { ok: false, reason: 'inactive' };
  scope();
  state.ready = true;
  realtime.subscribe();
  autoPurge();
  onChange(saveSnapshot); saveSnapshot();
  if (outbox.length) flush();
  return { ok: true };
}
async function fetchAllTables() {
  const db = {};
  const prev = ymAdd(currentYM(), -1);
  // Itens: mês anterior em diante + pendências abertas de meses antigos + lixeira
  const OPEN_OLD = 'and(deleted_at.is.null,carried_to.is.null,or(status.in.(prod,aprov,pend,cli),and(status.eq.nao,due_date.not.is.null)))';
  const FILTER = {
    items: (q) => q.or(`ym.gte.${prev},deleted_at.not.is.null,${OPEN_OLD}`),
    logs: (q) => q.gte('at', daysAgoISO(LOG_DAYS)),
    comments: (q) => q.gte('created_at', daysAgoISO(120)),
    notifications: (q) => q.gte('created_at', daysAgoISO(60)),
  };
  let months = null;
  try { months = await fetchMonthList(); }
  catch (e) { if (isNetErr(e)) { const err = new Error('Não foi possível carregar os dados. Verifique a internet e tente de novo.'); err.cause = e; throw err; } console.warn('Lista de meses indisponível: baixando tudo', e); }
  const partial = !!months;
  // Se pendências, clientes ou pessoas não carregarem, o app NÃO abre vazio (senão alguém poderia "iniciar" de novo um mês que já existe)
  const ESSENCIAIS = ['profiles', 'clients', 'items'];
  await Promise.all(TABLES.map(async (t) => {
    try { db[t] = await rest.fetchAll(t, partial ? FILTER[t] : null); }
    catch (e) {
      console.warn('Falha ao carregar', t, e);
      if (ESSENCIAIS.includes(t) || isNetErr(e)) { const err = new Error('Não foi possível carregar os dados. Verifique a internet e tente de novo.'); err.cause = e; throw err; }
      db[t] = [];
    }
  }));
  hydrate(db);
  state.months = months;
  if (partial) {
    loaded.all = false; loaded.since = prev; loaded.logsSince = daysAgoISO(LOG_DAYS);
    loaded.months.clear(); loaded.clients.clear(); loaded.logsAll = false;
  } else { loaded.all = true; loaded.logsAll = true; }
  monthErr.clear();
  state.offlineSince = null;
}
// Recarrega do servidor (ex.: a Karoline vinculou ou tirou um cliente desta pessoa)
let reloading = null;
export async function reloadAll() {
  if (DEMO || reloading || !state.ready) return reloading;
  reloading = (async () => {
    const meId = state.me?.id;
    // guarda os meses que a pessoa já tinha aberto, para não sumirem da tela
    const keepMonths = [...loaded.months], keepClients = [...loaded.clients], keepLogs = loaded.logsAll ? 'all' : null;
    try { await fetchAllTables(); } catch (e) { console.warn(e); return; }
    overlayPending();
    state.me = state.profiles.find(p => p.id === meId) || state.me;
    scope(); emit();
    try {
      const byYm = {}; for (const k of keepMonths) { const [c, y] = k.split('|'); (byYm[y] ||= []).push(c); }
      for (const [y, cs] of Object.entries(byYm)) await ensureMonths(cs, [y]);
      for (const c of keepClients) await ensureClientAll(c);
      if (keepLogs) await ensureLogs('all');
    } catch (e) { console.warn(e); }
  })().finally(() => { reloading = null; });
  return reloading;
}

// Voltou para o app (aba visível de novo, computador acordou, internet voltou): envia a fila e busca o que mudou
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!state.ready || DEMO) return;
  if (outbox.length) flush();
  else if (hiddenAt && Date.now() - hiddenAt > 20000) reloadAll();
});
window.addEventListener('online', () => { syncChanged(); if (state.ready && !DEMO) { retryDelay = 3000; if (outbox.length) flush(); else reloadAll(); } });
window.addEventListener('offline', syncChanged);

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
// Meses de um cliente (mais recente primeiro), com números: dos baixados calcula na hora; dos outros usa o resumo do servidor
export function clientMonthList(clientId) {
  const map = new Map();
  for (const m of state.months || []) if (m.client_id === clientId) map.set(m.ym, { ym: m.ym, total: m.total, done: m.done, open: m.open_n, loaded: false });
  for (const i of state.items) if (i.client_id === clientId && !i.deleted_at && !map.has(i.ym)) map.set(i.ym, { ym: i.ym });
  for (const [ym, m] of map) {
    if (!isMonthLoaded(clientId, ym)) continue;
    const st = monthStats(monthItems(clientId, ym));
    if (!st.total && !monthItems(clientId, ym).length) { map.delete(ym); continue; }
    Object.assign(m, { total: st.total, done: st.done, open: st.open, overdue: st.overdue, loaded: true });
  }
  return [...map.values()].map(m => ({ ...m, pct: m.total ? Math.round(m.done / m.total * 100) : 0 })).sort((a, b) => b.ym.localeCompare(a.ym));
}
export const itemComments = (id) => state.comments.filter(c => c.item_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
export const itemLogs = (id) => state.logs.filter(l => l.item_id === id).sort((a, b) => b.at.localeCompare(a.at));
export const myNotifications = () => state.notifications.filter(n => n.user_id === state.me?.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
export const unreadCount = () => myNotifications().filter(n => !n.read).length;

/* ---------------- Log ---------------- */
const FIELD_LABEL = { focus: 'Foco da semana', status: 'Status', title: 'Título', due_date: 'Prazo', no_due: 'Sem prazo', assignee_id: 'Responsável', notes: 'Observações', record_date: 'Gravação', post_date: 'Postagem', value: 'Valor', link: 'Link' };

export function fmtField(field, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (field === 'status') return STATUS[v] ? `${STATUS[v].emoji} ${STATUS[v].label}` : v;
  if (/_date$/.test(field)) return fmtDMY(v);
  if (field === 'assignee_id') return person(v)?.name || '—';
  if (field === 'no_due' || field === 'focus') return v ? 'sim' : 'não';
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
  let r;
  try { r = await sendItemUpdate(it, before, full, changes); }
  catch (e) { for (const k of Object.keys(full)) it[k] = before[k]; emit(); throw e; }
  if (r === 'theirs') return 'theirs';
  await writeLogs(changes.map(([f, o, n]) => ({ ...ctx(it), action: 'alterou', field: FIELD_LABEL[f] || f, old_value: fmtField(f, o), new_value: fmtField(f, n) })));
  await itemRules(before, it);
}

// Grava a alteração de um item avisando se outra pessoa mudou o MESMO campo antes (edição simultânea)
async function sendItemUpdate(it, before, full, changes) {
  if (DEMO) return local.update('items', [it.id], full);
  const expect = Object.fromEntries(changes.map(([k, o]) => [k, o]));
  const queue = () => { enqueue({ t: 'update', table: 'items', ids: [it.id], patch: full, expect }); return 'queued'; };
  if (outbox.length || navigator.onLine === false || !sb) return queue();
  try {
    let q = sb.from(P('items')).update(full).eq('id', it.id);
    if (before.updated_at) q = q.eq('updated_at', before.updated_at);
    const { data, error } = await q.select('id');
    if (error) throw error;
    if (data?.length) return 'sent';
    // Nada gravado: alguém alterou este item depois que ele apareceu aqui (ou excluiu)
    const { data: rows, error: e2 } = await sb.from(P('items')).select('*').eq('id', it.id);
    if (e2) throw e2;
    const srv = rows?.[0];
    if (!srv) throw new Error('Este item foi excluído por outra pessoa.');
    const clash = changes.filter(([k, old, nv]) => !same(srv[k], old) && !same(srv[k], nv));
    if (clash.length && srv.updated_by !== state.me.id) {
      const keepMine = hooks.conflict ? await hooks.conflict({ item: srv, clash, who: person(srv.updated_by), fmt: fmtField, label: (k) => FIELD_LABEL[k] || k }) : true;
      if (!keepMine) { Object.assign(it, srv); emit(); return 'theirs'; }
    }
    const { error: e3 } = await sb.from(P('items')).update(full).eq('id', it.id);
    if (e3) throw e3;
    // o que a outra pessoa mudou em OUTROS campos continua valendo
    for (const k of Object.keys(srv)) if (!(k in full)) it[k] = srv[k];
    emit();
    return 'sent';
  } catch (e) {
    if (isNetErr(e)) return queue();
    throw e;
  }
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
  mergeRows('items', data);
  loaded.months.add(clientId + '|' + ym);
  emit();
  return data;
}
// Garante que o último mês antes deste (de onde vêm as pendências abertas) está no aparelho
async function pullPrevMonth(clientId, ym) {
  const { data, error } = await sb.from(P('items')).select('ym').eq('client_id', clientId).lt('ym', ym).is('deleted_at', null).order('ym', { ascending: false }).limit(1);
  if (error) throw error;
  if (data?.[0]?.ym && !isMonthLoaded(clientId, data[0].ym)) await pullMonth(clientId, data[0].ym);
}
async function createMonthOnce(clientId, ym, { carry = true } = {}) {
  const c = client(clientId);
  if (monthItems(clientId, ym).length) return [];
  let online = !DEMO;
  if (!DEMO) {
    if (outbox.length) await flush();
    online = navigator.onLine !== false && !outbox.length && !!sb;
  }
  if (online) {
    try {
      // O servidor já tem este mês? (a tela pode estar desatualizada ou outra pessoa acabou de criar)
      if ((await pullMonth(clientId, ym)).some(i => !i.deleted_at)) return [];
      await pullPrevMonth(clientId, ym);
    } catch (e) { if (!isNetErr(e)) throw e; online = false; }
  }
  const prevYm = state.items.filter(i => i.client_id === clientId && i.ym < ym && !i.deleted_at).map(i => i.ym).sort().pop();
  const carryFrom = carry && prevYm ? state.items.filter(i => i.client_id === clientId && i.ym === prevYm && isOpen(i) && i.status !== 'nao') : [];
  // Os ids são fixos (cliente + mês + tópico + posição): se dois toques/aparelhos criarem o mesmo mês,
  // as duas tentativas geram os MESMOS ids e o banco aceita só uma (chave primária).
  // "gen" só muda se o mês já existiu e foi todo para a lixeira (para não colidir com os itens da lixeira).
  const gen = state.items.filter(i => i.client_id === clientId && i.ym === ym).length;
  let items = null, queuedMonth = false;
  for (let tries = 0; tries < 3 && !items; tries++) {
    const built = buildMonthItems({ client: c, ym, template: clientSections(c), userId: state.me.id, carryFrom, salt: gen || tries ? `${gen}.${tries}` : '' });
    if (DEMO || !built.length) { items = built; break; }
    if (!online) { items = built; queuedMonth = true; break; }
    try { await rest.insertStrict('items', built); items = built; }
    catch (e) {
      // sem internet no meio do caminho: o mês fica guardado e é enviado depois (sem duplicar)
      if (isNetErr(e)) { items = built; queuedMonth = true; break; }
      if (!isDup(e)) throw e;
      // Outra tentativa criou este mês ao mesmo tempo: só carrega o que ela criou
      if ((await pullMonth(clientId, ym)).some(i => !i.deleted_at)) return [];
    }
  }
  if (!items) throw new Error('Não foi possível iniciar o mês. Tente de novo.');
  for (const it of items) { const i = state.items.findIndex(x => x.id === it.id); if (i >= 0) state.items[i] = it; else state.items.push(it); }
  if (!DEMO) loaded.months.add(clientId + '|' + ym);
  if (state.months && !state.months.some(m => m.client_id === clientId && m.ym === ym)) state.months.push({ client_id: clientId, ym, total: 0, done: 0, open_n: 0 });
  const carriedIds = carryFrom.map(i => i.id);
  state.items.forEach(i => { if (carriedIds.includes(i.id)) i.carried_to = ym; });
  emit();
  if (DEMO) await backend().insert('items', items);
  if (queuedMonth) enqueue({ t: 'month', table: 'items', clientId, ym, rows: items });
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
    await backend().insert('allowed_emails', [row]);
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
  await backend().remove('allowed_emails', [id]);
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
