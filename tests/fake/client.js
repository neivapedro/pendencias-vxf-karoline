// Supabase simulado (lado do aparelho): mesma API usada pelo app. Cada pedido vai para o
// "servidor" do teste (Node), que aplica as regras de acesso e avisa os outros aparelhos (tempo real).
// Sem internet (navigator.onLine = false) o pedido falha como no app real ("Failed to fetch").
(function () {
  const ME = window.__ME;
  const listeners = [];
  let statusCb = null;
  window.__rt = (table, eventType, row) => listeners.filter(l => l.table === table).forEach(l => l.cb({ eventType, new: row, old: { id: row.id } }));
  window.addEventListener('online', () => setTimeout(() => statusCb && statusCb('SUBSCRIBED'), 80));
  const netFail = () => ({ data: null, error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' } });
  const call = (st) => {
    if (navigator.onLine === false || window.__OFFLINE) return Promise.resolve(netFail());
    if (window.__FAIL && window.__FAIL(st)) return Promise.resolve(window.__FAIL(st));
    return window.__srv(JSON.stringify({ ...st, me: ME })).then(x => JSON.parse(x));
  };
  function q(table) {
    const st = { table, op: 'select', filters: [], order: null, range: null, limit: null, returning: false };
    const f = (op) => (col, val) => { st.filters.push([op, col, val]); return b; };
    const b = {
      select(cols) { if (st.op !== 'select') st.returning = true; st.cols = cols; return b; },
      eq: f('eq'), neq: f('neq'), gt: f('gt'), gte: f('gte'), lt: f('lt'), lte: f('lte'), in: f('in'), is: f('is'), ilike: f('ilike'),
      not(col, op, val) { st.filters.push(['not', col, [op, val]]); return b; },
      or(expr) { st.filters.push(['or', null, expr]); return b; },
      order(col, o) { st.order = [col, o?.ascending !== false]; return b; },
      range(a, z) { st.range = [a, z]; return b; },
      limit(n) { st.limit = n; return b; },
      insert(r, o) { st.op = 'insert'; st.rows = [].concat(r); st.opts = o || {}; return b; },
      update(p) { st.op = 'update'; st.patch = p; return b; },
      delete() { st.op = 'delete'; return b; },
      upsert(r, o) { st.op = 'upsert'; st.rows = [].concat(r); st.opts = o || {}; return b; },
      then(res, rej) { return call(st).then(res, rej); },
    };
    return b;
  }
  window.supabase = { createClient: () => ({
    auth: {
      getSession: async () => (navigator.onLine === false || window.__NOSESSION ? { data: { session: null } } : { data: { session: { user: { id: ME } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}), signInWithPassword: async () => ({ data: { user: { id: ME } } }), signUp: async () => ({}), updateUser: async () => ({}), resetPasswordForEmail: async () => ({}),
    },
    rpc: (name, args) => call({ table: null, op: 'rpc', name, args }),
    from: q,
    channel: () => { const ch = { on(_, flt, cb) { listeners.push({ table: flt.table, cb }); return ch; }, subscribe(cb) { statusCb = cb; setTimeout(() => cb && cb('SUBSCRIBED'), 30); return ch; } }; return ch; },
  }) };
})();
