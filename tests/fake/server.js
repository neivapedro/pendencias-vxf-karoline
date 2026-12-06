// Supabase simulado (lado do servidor): um banco único para todos os aparelhos do teste,
// com as mesmas regras de acesso do banco real (RLS), campos obrigatórios, chave única e tempo real.
const fs = require('fs');
const path = require('path');
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

/* ---------- Filtros no formato do PostgREST (eq, in, or(...), and(...)) ---------- */
function parseOr(expr) {
  let i = 0;
  const list = () => { const out = [cond()]; while (expr[i] === ',') { i++; out.push(cond()); } return out; };
  const cond = () => {
    for (const g of ['and', 'or']) if (expr.startsWith(g + '(', i)) { i += g.length + 1; const items = list(); i++; return { group: g, items }; }
    let depth = 0, j = i;
    while (j < expr.length) { const c = expr[j]; if (c === '(') depth++; else if (c === ')') { if (!depth) break; depth--; } else if (c === ',' && !depth) break; j++; }
    const raw = expr.slice(i, j); i = j;
    const parts = raw.split('.');
    const col = parts.shift();
    let neg = false; if (parts[0] === 'not') { neg = true; parts.shift(); }
    const op = parts.shift();
    let val = parts.join('.');
    if (op === 'in') val = val.replace(/^\(|\)$/g, '').split(',');
    if (op === 'is') val = val === 'null' ? null : val === 'true';
    return { col, op, val, neg };
  };
  return { group: 'or', items: list() };
}
const cmp = (a, b) => (a == null || b == null ? null : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
function test(r, op, col, val) {
  const v = r[col];
  switch (op) {
    case 'eq': return v != null && String(v) === String(val);
    case 'neq': return v != null && String(v) !== String(val);
    case 'gt': return cmp(v, val) === 1;
    case 'gte': { const c = cmp(v, val); return c === 1 || c === 0; }
    case 'lt': return cmp(v, val) === -1;
    case 'lte': { const c = cmp(v, val); return c === -1 || c === 0; }
    case 'in': return v != null && val.map(String).includes(String(v));
    case 'is': return val === null ? v == null : v === val;
    case 'ilike': { const re = new RegExp('^' + String(val).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', 'i'); return v != null && re.test(String(v)); }
    default: throw new Error('filtro não suportado: ' + op);
  }
}
function evalTree(r, t) {
  if (t.group) return t.group === 'and' ? t.items.every(x => evalTree(r, x)) : t.items.some(x => evalTree(r, x));
  const res = test(r, t.op, t.col, t.val);
  return t.neg ? !res : res;
}
function matches(r, filters) {
  return filters.every(([op, col, val]) => {
    if (op === 'or') return evalTree(r, parseOr(val));
    if (op === 'not') return !test(r, val[0], col, val[1] === 'null' ? null : val[1]);
    return test(r, op, col, val);
  });
}

/* ---------- Banco ---------- */
const NOT_NULL = { gp_items: ['no_due', 'position', 'kind', 'title', 'ym', 'section', 'client_id', 'focus'], gp_clients: ['hidden_sections', 'archived', 'extra_sections'], gp_notifications: ['read'] };
const DEFAULTS = { gp_items: { no_due: false, position: 0, focus: false }, gp_clients: { hidden_sections: [], archived: false, extra_sections: [] }, gp_notifications: { read: false } };
const COLUMNS = {
  gp_items: ['id', 'client_id', 'ym', 'section', 'kind', 'title', 'status', 'input_type', 'value', 'due_date', 'no_due', 'record_date', 'post_date', 'period_start', 'period_end', 'assignee_id', 'notes', 'link', 'position', 'carried_from', 'carried_to', 'created_by', 'created_at', 'updated_by', 'updated_at', 'completed_at', 'status_since', 'deleted_at', 'deleted_by', 'focus'],
};

function makeServer(db, { latency = 0 } = {}) {
  const devices = []; // { page, me, offline }
  for (const t of ['gp_profiles', 'gp_clients', 'gp_items', 'gp_comments', 'gp_logs', 'gp_notifications', 'gp_settings', 'gp_allowed_emails', 'gp_client_members']) db[t] ||= [];
  const prof = (id) => db.gp_profiles.find(p => p.id === id);
  const sees = (uid, cid) => { const p = prof(uid); if (!p || p.active === false) return false; return p.is_admin || db.gp_client_members.some(m => m.client_id === cid && m.email === (p.email || '').toLowerCase()); };
  const isAdmin = (uid) => !!prof(uid)?.is_admin && prof(uid)?.active !== false;
  const visible = (uid, t, r) => {
    const p = prof(uid); if (!p) return t === 'gp_profiles' && r.id === uid;
    if (t === 'gp_clients') return sees(uid, r.id);
    if (t === 'gp_items') return sees(uid, r.client_id);
    if (t === 'gp_comments') { const it = db.gp_items.find(i => i.id === r.item_id); return !!it && sees(uid, it.client_id); }
    if (t === 'gp_logs') return isAdmin(uid) || (!!r.client_id && sees(uid, r.client_id));
    if (t === 'gp_notifications') return r.user_id === uid && (!r.client_id || sees(uid, r.client_id));
    if (t === 'gp_allowed_emails') return isAdmin(uid);
    if (t === 'gp_client_members') return sees(uid, r.client_id);
    return true;
  };
  const canInsert = (uid, t, r) => {
    if (['gp_clients', 'gp_allowed_emails', 'gp_client_members', 'gp_settings'].includes(t)) return isAdmin(uid);
    if (t === 'gp_items') return sees(uid, r.client_id);
    if (t === 'gp_comments') return r.author_id === uid && visible(uid, t, r);
    if (t === 'gp_logs') return r.user_id === uid && (!r.client_id || sees(uid, r.client_id));
    return true;
  };
  const canUpdate = (uid, t, r, patch) => {
    if (t === 'gp_items') { if (!sees(uid, r.client_id)) return false; if ('deleted_at' in patch && patch.deleted_at !== r.deleted_at && !isAdmin(uid)) return 'guard'; return true; }
    if (t === 'gp_notifications') return r.user_id === uid;
    if (t === 'gp_profiles') return r.id === uid || isAdmin(uid);
    if (t === 'gp_logs' || t === 'gp_comments') return false;
    return isAdmin(uid);
  };
  const canDelete = (uid, t) => (t === 'gp_notifications' || t === 'gp_logs') ? false : isAdmin(uid);
  const err = (message, code) => ({ data: null, error: { message, code, details: '', hint: '' } });
  const broadcast = (t, ev, row) => {
    for (const d of devices) {
      if (d.page.isClosed() || d.offline || d.mute) continue;
      if (ev !== 'DELETE' && !visible(d.me, t, row)) continue;
      d.page.evaluate(([t, ev, row]) => window.__rt && window.__rt(t, ev, row), [t, ev, row]).catch(() => {});
    }
  };
  const log = [];
  const stats = { requests: 0, byTable: {} };
  function handle(st) {
    const t = st.table, me = st.me;
    stats.requests++;
    if (st.op === 'rpc') {
      log.push('rpc ' + st.name);
      if (st.name === 'gp_entrar') return { data: clone(prof(me) || null), error: null };
      if (st.name === 'gp_months') {
        if (db.__noMonths) return err('Could not find the function public.gp_months', 'PGRST202');
        const map = new Map();
        for (const i of db.gp_items) {
          if (i.deleted_at || !visible(me, 'gp_items', i)) continue;
          const k = i.client_id + '|' + i.ym;
          const m = map.get(k) || { client_id: i.client_id, ym: i.ym, total: 0, done: 0, open_n: 0 };
          const tr = i.status && i.kind !== 'info' && !i.carried_to;
          if (tr) { m.total++; if (i.status === 'ok') m.done++; else m.open_n++; }
          map.set(k, m);
        }
        return { data: [...map.values()], error: null };
      }
      return err('função desconhecida ' + st.name, 'PGRST202');
    }
    db[t] ||= [];
    log.push(st.op + ' ' + t);
    stats.byTable[st.op + ' ' + t] = (stats.byTable[st.op + ' ' + t] || 0) + 1;
    const sel = (rows) => {
      if (st.order) { const [c, asc] = st.order; rows = rows.slice().sort((a, b) => { const x = cmp(a[c], b[c]) ?? 0; return asc ? x : -x; }); }
      if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1);
      if (st.limit != null) rows = rows.slice(0, st.limit);
      if (st.cols && st.cols !== '*') { const cols = st.cols.split(',').map(s => s.trim()); rows = rows.map(r => Object.fromEntries(cols.map(c => [c, r[c]]))); }
      return clone(rows);
    };
    if (st.op === 'select') {
      if (t === 'gp_items' && db.__failItemsSelect) return err('Falha simulada', 'XX000');
      return { data: sel(db[t].filter(r => visible(me, t, r) && matches(r, st.filters))), error: null };
    }
    if (st.op === 'insert') {
      // sem "defaultToNull: false", o PostgREST manda NULL nas colunas que faltam em alguma linha do lote
      if (st.opts.defaultToNull !== false && st.rows.length > 1) {
        const keys = new Set(st.rows.flatMap(r => Object.keys(r)));
        for (const k of keys) if ((NOT_NULL[t] || []).includes(k) && st.rows.some(r => !(k in r) || r[k] === null)) return err(`null value in column "${k}" of relation "${t}" violates not-null constraint`, '23502');
      }
      const cols = COLUMNS[t];
      if (cols) for (const r of st.rows) { const bad = Object.keys(r).find(k => !cols.includes(k)); if (bad) return err(`Could not find the '${bad}' column of '${t}' in the schema cache`, 'PGRST204'); }
      const rows = st.rows.map(r => ({ ...(DEFAULTS[t] || {}), ...clone(r) }));
      for (const r of rows) for (const k of NOT_NULL[t] || []) if (r[k] == null) return err(`null value in column "${k}" of relation "${t}" violates not-null constraint`, '23502');
      if (rows.some(r => !canInsert(me, t, r))) return err(`new row violates row-level security policy for table "${t}"`, '42501');
      if (rows.some(r => r.id && db[t].some(x => x.id === r.id)) || new Set(rows.map(r => r.id)).size !== rows.length) return err(`duplicate key value violates unique constraint "${t}_pkey"`, '23505');
      if (t === 'gp_client_members' && rows.some(r => db[t].some(x => x.client_id === r.client_id && x.email === r.email))) return err('duplicate key value violates unique constraint "gp_client_members_client_id_email_key"', '23505');
      for (const r of rows) { r.id ||= 'id-' + Math.random().toString(36).slice(2); if ('created_at' in (DEFAULTS[t] || {}) === false && !r.created_at && t !== 'gp_settings') r.created_at = new Date().toISOString(); }
      // avisos para quem não vê o cliente são descartados (gatilho do banco)
      const keep = t === 'gp_notifications' ? rows.filter(r => !r.client_id || sees(r.user_id, r.client_id)) : rows;
      db[t].push(...clone(keep));
      keep.forEach(r => broadcast(t, 'INSERT', clone(r)));
      return { data: st.returning ? sel(keep) : null, error: null };
    }
    if (st.op === 'update') {
      const cols = COLUMNS[t];
      if (cols) { const bad = Object.keys(st.patch).find(k => !cols.includes(k)); if (bad) return err(`Could not find the '${bad}' column of '${t}' in the schema cache`, 'PGRST204'); }
      const rows = db[t].filter(r => visible(me, t, r) && matches(r, st.filters));
      const allowed = [];
      for (const r of rows) { const c = canUpdate(me, t, r, st.patch); if (c === 'guard') return err('Só a administradora pode excluir', 'P0001'); if (c) allowed.push(r); }
      allowed.forEach(r => { Object.assign(r, clone(st.patch)); broadcast(t, 'UPDATE', clone(r)); });
      return { data: st.returning ? sel(allowed) : null, error: null };
    }
    if (st.op === 'delete') {
      const rows = canDelete(me, t) ? db[t].filter(r => visible(me, t, r) && matches(r, st.filters)) : [];
      db[t] = db[t].filter(r => !rows.includes(r));
      rows.forEach(r => broadcast(t, 'DELETE', { id: r.id }));
      return { data: null, error: null };
    }
    if (st.op === 'upsert') {
      if (t === 'gp_settings' && !isAdmin(me)) return err('new row violates row-level security policy for table "gp_settings"', '42501');
      for (const r of st.rows) { const i = db[t].findIndex(x => x.key === r.key); if (i >= 0) db[t][i] = { ...db[t][i], ...r }; else db[t].push({ ...r }); broadcast(t, 'UPDATE', clone(r)); }
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }
  async function device(browser, me, opts = {}, { init } = {}) {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: 'block' });
    const d = { me, offline: false, ctx };
    await ctx.exposeBinding('__srv', async (_src, json) => {
      if (latency) await new Promise(r => setTimeout(r, latency));
      return JSON.stringify(handle(JSON.parse(json)));
    });
    await ctx.addInitScript((me) => {
      window.__ME = me;
      // "sem internet" simulado: os arquivos do app continuam abrindo (como pelo cache do app instalado)
      window.__setOff = (off) => {
        sessionStorage.setItem('__off', off ? '1' : '0');
        window.__OFFLINE = off;
        Object.defineProperty(navigator, 'onLine', { get: () => !off, configurable: true });
      };
      if (sessionStorage.getItem('__off') === '1') window.__setOff(true);
    }, me);
    if (init) await ctx.addInitScript(init);
    await ctx.route('**/vendor/supabase.min.js', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8') }));
    const page = await ctx.newPage();
    d.page = page;
    devices.push(d);
    // Sem internet: o aparelho para de falar com o servidor e de receber o tempo real
    d.setOffline = async (off) => {
      d.offline = off;
      await page.evaluate((off) => { window.__setOff(off); window.dispatchEvent(new Event(off ? 'offline' : 'online')); }, off);
    };
    return d;
  }
  return { db, device, log, stats, handle };
}
module.exports = { makeServer, parseOr, matches };
