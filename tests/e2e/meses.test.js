// Carregar menos dados ao abrir + seletor de mês específico ou "Todos os meses"
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store } = require('./lib.js');

module.exports = async function () {
  const { ok, watch, until, done } = suite('Meses / carregamento parcial');
  const db = seed();
  db.gp_items.push(
    item({ id: 'old1', ym: '2026-05', title: 'Antigo concluído', status: 'ok' }),
    item({ id: 'old2', ym: '2026-05', title: 'Antigo também', status: 'ok' }),
    item({ id: 'old3', ym: '2026-08', title: 'Antigo em aberto', status: 'pend', due_date: '2026-08-20' }),
    item({ id: 'nov1', ym: '2026-11', title: 'Novembro feito', status: 'ok' }),
    item({ id: 'dez1', ym: '2026-12', title: 'Dezembro aberto', status: 'prod' }),
    item({ id: 'c2x', client_id: 'c2', ym: '2026-04', title: 'Cliente dois antigo', status: 'ok' }),
  );
  const srv = makeServer(db);
  const b = await chromium.launch();
  const ph = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] });
  const F = ph.page; watch(F, 'iPhone');
  await F.goto(BASE + '#/cliente/c1/2026-12');
  ok('abre o mês atual', await until(async () => (await F.locator('#view').textContent()).includes('Dezembro aberto')));
  const ids = await store(F, (s) => s.state.items.map(i => i.id).sort());
  ok('ao abrir NÃO baixa meses antigos concluídos', !ids.includes('old1') && !ids.includes('c2x'));
  ok('ao abrir baixa pendências antigas em aberto', ids.includes('old3') && ids.includes('nov1'));

  // seletor de mês
  await F.click('[data-months]');
  const sheet = F.locator('.sheet-backdrop:not(.closing) .sheet');
  await until(async () => (await sheet.count()) === 1);
  const t = await sheet.textContent();
  ok('seletor lista "Todos os meses"', t.includes('Todos os meses'));
  ok('seletor lista meses antigos (sem ter baixado)', /Maio de 2026|maio/i.test(t) && /baixa ao abrir/.test(t));
  ok('seletor mostra % do mês antigo', /100% concluído/.test(t));
  await sheet.locator('[data-m="2026-05"]').click();
  ok('abre mês antigo baixando na hora', await until(async () => (await F.locator('#view').textContent()).includes('Antigo concluído'), 5000));
  ok('não baixa de novo o mesmo mês', await (async () => { const n = srv.log.length; await F.goto(BASE + '#/cliente/c1/2026-12'); await F.goto(BASE + '#/cliente/c1/2026-05'); await F.waitForTimeout(400); return !srv.log.slice(n).includes('select gp_items'); })());

  // todos os meses
  await F.click('[data-months]'); await until(async () => (await sheet.count()) === 1);
  await sheet.locator('[data-m="todos"]').click();
  ok('"Todos os meses" mostra o resumo de cada mês', await until(async () => { const v = await F.locator('#view').textContent(); return v.includes('Agosto') && v.includes('Maio') && v.includes('Dezembro'); }, 5000));
  ok('"Todos os meses" lista as pendências abertas de todos', await until(async () => { const v = await F.locator('#view').textContent(); return v.includes('Antigo em aberto') && v.includes('Dezembro aberto'); }));
  ok('"Todos os meses" não lista os concluídos como pendência', !(await F.locator('#view .item', { hasText: 'Antigo concluído' }).count()));

  // busca nos meses antigos
  await F.click('[data-search]');
  await F.fill('.sheet [data-s]', 'Cliente dois');
  ok('busca local não acha o mês não baixado', await until(async () => (await sheet.textContent()).includes('Nada encontrado')));
  await sheet.locator('[data-remote]').click();
  ok('busca nos meses antigos acha', await until(async () => (await sheet.textContent()).includes('Cliente dois antigo'), 5000));
  await F.keyboard.press('Escape');

  // falha ao baixar um mês: mostra erro com "tentar de novo" e não apaga nada
  await F.evaluate(() => { window.__FAIL = (st) => st.table === 'gp_items' && st.op === 'select' ? { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } } : null; });
  await F.goto(BASE + '#/cliente/c2/2026-04');
  ok('erro ao baixar mês aparece com botão', await until(async () => (await F.locator('#view [data-retry]').count()) === 1, 5000));
  await F.evaluate(() => { window.__FAIL = null; });
  await F.click('#view [data-retry]');
  ok('tentar de novo baixa o mês', await until(async () => (await F.locator('#view').textContent()).includes('Cliente dois antigo'), 5000));

  // novo item num mês antigo feito em outro aparelho aparece em tempo real (mês já aberto)
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 } }); watch(pc.page, 'PC');
  await pc.page.goto(BASE + '#/cliente/c1/2026-05'); await until(async () => (await pc.page.locator('#view').textContent()).includes('Antigo concluído'), 5000);
  await store(pc.page, (s) => s.addItem({ client_id: 'c1', ym: '2026-05', section: 16, kind: 'etapa', title: 'Inserido pelo PC', status: 'pend' }));
  await F.goto(BASE + '#/cliente/c1/2026-05');
  ok('outro aparelho vê item novo em mês antigo', await until(async () => (await F.locator('#view').textContent()).includes('Inserido pelo PC')));

  // banco antigo sem a função de meses: baixa tudo (app continua funcionando)
  db.__noMonths = true;
  const old = await srv.device(b, IDS.SM1, { ...devices['iPhone 13'] }); watch(old.page, 'SM');
  await old.page.goto(BASE + '#/cliente/c1/2026-05');
  ok('sem a função de meses: abre e mostra mês antigo', await until(async () => (await old.page.locator('#view').textContent()).includes('Antigo concluído'), 5000));
  db.__noMonths = false;
  await b.close();
  return done();
};
