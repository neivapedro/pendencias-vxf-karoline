// Robô: toca em todos os botões de todas as telas (e nos botões das janelas que abrem)
// e acusa botão sem efeito ou com erro. Roda no computador e no iPhone (modo demonstração).
const { chromium, devices, BASE, suite } = require('./lib.js');

async function crawl(MODE) {
  const b = await chromium.launch();
  const ctxOpt = MODE === 'desk' ? { viewport: { width: 1366, height: 820 } } : { ...devices['iPhone 13'] };
  const m = await b.newContext({ ...ctxOpt, serviceWorkers: 'block', acceptDownloads: true });
  const p = await m.newPage();
  let errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', x => x.type() === 'error' && errs.push(x.text()));
  p.on('dialog', d => d.dismiss());
  await p.goto(BASE + '?demo#/hoje'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
  const ids = await p.evaluate(() => import('./js/store.js').then(s => ({ c: s.activeClients()[0].id })));
  const routes = ['#/hoje', '#/clientes', `#/cliente/${ids.c}`, `#/cliente/${ids.c}/2099-03`, `#/cliente/${ids.c}/todos`, '#/calendario', '#/log', '#/relatorios', '#/ajustes', '#/ajustes/pessoas', '#/ajustes/clientes', '#/ajustes/modelo', '#/ajustes/lixeira'];
  const sig = () => p.evaluate(() => { const t = document.body.innerHTML; let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h + ':' + location.hash + ':' + document.querySelectorAll('.sheet-backdrop').length; });
  const reset = async (r) => { await p.evaluate(async (r) => { const ui = await import('./js/ui.js'); ui.closeSheet?.(); document.querySelectorAll('.sheet-backdrop,.crop-ov,.toast').forEach(e => e.remove()); document.body.style.overflow = ''; document.body.classList.remove('sheet-open'); if (location.hash !== r) location.hash = r; else window.dispatchEvent(new Event('rerender')); window.scrollTo(0, 0); }, r); await p.waitForTimeout(140); };
  const SEL = 'button:visible, [role=button]:visible, a.nav-btn:visible, .client-card:visible, label.btn:visible, .chip:visible';
  // Tocar numa opção que JÁ está escolhida (aba atual, filtro ativo, cor/tema já marcados) não muda nada — é o esperado
  const isActive = (h) => h.evaluate(e => e.matches('.on, .active, [aria-selected="true"], [aria-pressed="true"], [aria-current="page"]') || !!e.querySelector('input:checked'));
  // Sem efeito visível por natureza: menção (@nome é só destaque no texto), "Marcar todos" com todos já marcados, "Ninguém" já escolhido
  const ALLOWED = /data-mention|data-acc-all|data-today|\[data-qa\]$/;
  const problems = []; let total = 0; const seen = {}; const seenIn = {};
  const label = (h) => h.evaluate(e => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + ' [' + [...e.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name).join(',') + ']');
  for (const r of routes) {
    
    await reset(r);
    const n = await p.locator(SEL).count();
    for (let i = 0; i < n; i++) {
      await reset(r);
      const loc = p.locator(SEL).nth(i);
      if (!(await loc.count())) continue;
      const name = await label(loc);
      const kind = name.replace(/^.*\[/, '[') + (name.includes('[data-') ? '' : name);
      seen[r + kind] = (seen[r + kind] || 0) + 1; if (seen[r + kind] > 1) continue;
      if (/data-reset|data-logout|data-restore/.test(name)) continue; // destrutivos/arquivos
      errs = [];
      const wasActive = await isActive(loc).catch(() => false);
      const before = await sig();
      let dl = false; const onDl = () => { dl = true; }; p.on('download', onDl);
      try { await loc.click({ timeout: 2000 }); } catch (e) { problems.push(`${r} :: ${name} :: não clicável (${e.message.split('\n')[0].slice(0, 60)})`); p.off('download', onDl); continue; }
      await p.waitForTimeout(220);
      p.off('download', onDl);
      total++;
      const after = await sig();
      // inputs de arquivo/data abrem seletor do sistema: considerado efeito
      const opensPicker = await loc.evaluate(e => !!e.querySelector?.('input[type=file],input[type=date],input[type=month]') || e.matches('label')).catch(() => false);
      if (before === after && !dl && !opensPicker && !wasActive && !ALLOWED.test(name)) { problems.push(`${r} :: ${name} :: SEM EFEITO`);  }
      if (errs.length) { problems.push(`${r} :: ${name} :: ERRO ${errs.join(' | ').slice(0, 150)}`);  }
      // 2º nível: botões dentro da janela que abriu
      if ((await p.locator('.sheet-backdrop:not(.closing)').count()) && !/data-c=|data-close/.test(name)) {
        const inner = '.sheet-backdrop:not(.closing) .sheet :is(button, [role=button], label.btn, .chip):visible';
        const k = await p.locator(inner).count();
        for (let j = 0; j < k; j++) {
          await reset(r); try { await p.locator(SEL).nth(i).click({ timeout: 2000 }); } catch { break; } await p.waitForTimeout(300);
          const il = p.locator(inner).nth(j); if (!(await il.count())) continue;
          const iname = await label(il);
          const ik = iname.replace(/^.*\[/, '[') + (iname.includes('[data-') ? '' : iname); if (seenIn[ik]) continue; seenIn[ik] = 1;
          if (/data-reset|data-logout/.test(iname)) continue;
          const iwas = await isActive(il).catch(() => false);
          errs = []; const b2 = await sig(); let dl2 = false; const od = () => { dl2 = true; }; p.on('download', od);
          try { await il.click({ timeout: 2000 }); } catch (e) { problems.push(`${r} > ${name} :: ${iname} :: não clicável`); p.off('download', od); continue; }
          await p.waitForTimeout(220); p.off('download', od); total++;
          const a2 = await sig();
          const pk = await il.evaluate(e => !!e.querySelector?.('input[type=file],input[type=date],input[type=month]') || e.matches('label')).catch(() => false);
          if (b2 === a2 && !dl2 && !pk && !iwas && !ALLOWED.test(iname)) { problems.push(`${r} > ${name} :: ${iname} :: SEM EFEITO`);  }
          if (errs.length) { problems.push(`${r} > ${name} :: ${iname} :: ERRO ${errs.join(' | ').slice(0, 150)}`);  }
        }
      }
    }
  }
  return { total, problems: [...new Set(problems)] };
}

module.exports = async function () {
  const { ok, done } = suite('Todos os botões');
  const res = await Promise.all(['desk', 'mob'].map(m => crawl(m).then(r => ({ ...r, mode: m }))));
  for (const { mode, total, problems } of res) {
    ok(`${mode === 'desk' ? 'computador' : 'iPhone'}: ${total} toques, nenhum botão sem efeito ou com erro${problems.length ? ' — ' + problems.slice(0, 15).join(' || ') : ''}`, problems.length === 0 && total > 100);
  }
  return done();
};
