// Ferramentas comuns dos testes de ponta a ponta
const { chromium, devices } = require('playwright');
const { makeServer } = require('../fake/server.js');

const BASE = process.env.GP_URL || 'http://localhost:8123/';
const T = '2026-11-01T00:00:00Z';
const IDS = {
  PEDRO: '11111111-0000-0000-0000-000000000001',
  KAROL: '11111111-0000-0000-0000-000000000002',
  SM1: '11111111-0000-0000-0000-000000000003',
};

function seed() {
  return {
    gp_profiles: [
      { id: IDS.PEDRO, email: 'pedro@x', name: 'Pedro', initials: 'P', color: '#6366F1', is_admin: true, active: true, prefs: {}, created_at: T },
      { id: IDS.KAROL, email: 'karol@x', name: 'Karoline', initials: 'K', color: '#C8864B', is_admin: true, active: true, prefs: {}, created_at: T },
      { id: IDS.SM1, email: 'sm1@x', name: 'Social Um', initials: 'S1', color: '#10B981', is_admin: false, active: true, prefs: {}, created_at: T }],
    gp_clients: [
      { id: 'c1', name: 'Balada Mix', color: '#84CC16', archived: false, hidden_sections: [], extra_sections: [], section_order: null, created_at: T },
      { id: 'c2', name: 'Outro Cliente', color: '#A855F7', archived: false, hidden_sections: [], extra_sections: [], section_order: null, created_at: T }],
    gp_items: [], gp_comments: [], gp_logs: [], gp_notifications: [], gp_settings: [], gp_allowed_emails: [],
    gp_client_members: [{ id: 'm1', client_id: 'c1', email: 'sm1@x' }],
  };
}

// Item pronto para o banco simulado
let n = 0;
function item(p) {
  n++;
  return {
    id: p.id || `it-${n}`, client_id: 'c1', ym: '2026-12', section: 16, kind: 'etapa', title: `Item ${n}`, status: 'pend', input_type: null, value: null,
    due_date: null, no_due: false, record_date: null, post_date: null, period_start: null, period_end: null, assignee_id: null, notes: null, link: null,
    position: n, carried_from: null, carried_to: null, created_by: IDS.KAROL, created_at: T, updated_by: IDS.KAROL, updated_at: T,
    completed_at: null, status_since: T, deleted_at: null, deleted_by: null, focus: false, ...p,
  };
}

function suite(name) {
  const R = []; const errs = [];
  const ok = (k, v) => { R.push([k, v === true]); console.log(v === true ? '  ok  ' : '  FALHA', k); };
  const watch = (p, who, ignore = /Falha simulada|Failed to fetch|ERR_INTERNET_DISCONNECTED|net::ERR/) => {
    p.on('pageerror', e => errs.push(`${who} pageerror ${e.message}`));
    p.on('console', x => x.type() === 'error' && !ignore.test(x.text()) && errs.push(`${who} console ${x.text()}`));
  };
  const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch {} await new Promise(r => setTimeout(r, 80)); } return false; };
  const done = () => {
    if (errs.length) R.push([`sem erros no console (${[...new Set(errs)].slice(0, 5).join(' || ')})`, false]);
    const bad = R.filter(r => !r[1]);
    console.log(`${name}: ${R.length - bad.length}/${R.length} ok${bad.length ? ' — FALHAS: ' + bad.map(b => b[0]).join(' | ') : ''}`);
    return bad.length;
  };
  return { ok, watch, until, done, errs };
}

const store = (p, fn, arg) => p.evaluate(([src, arg]) => import('./js/store.js').then(s => (0, eval)(src)(s, arg)), [fn.toString(), arg]);

module.exports = { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store, T };
