// Duas pessoas mudam o mesmo item quase ao mesmo tempo: quem salvou por último é avisado e escolhe
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store } = require('./lib.js');

module.exports = async function () {
  const { ok, watch, until, done } = suite('Edição simultânea');
  const db = seed();
  db.gp_items.push(item({ id: 'b1', title: 'Arte carrossel', status: 'prod' }), item({ id: 'b2', title: 'Legenda', status: 'prod' }), item({ id: 'b3', title: 'Vídeo', status: 'prod' }));
  const srv = makeServer(db);
  const b = await chromium.launch();
  const ph = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] });
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 } });
  const F = ph.page, P = pc.page; watch(F, 'iPhone'); watch(P, 'PC');
  await F.goto(BASE + '#/cliente/c1/2026-12'); await P.goto(BASE + '#/cliente/c1/2026-12');
  await until(async () => (await F.locator('#view').textContent()).includes('Arte carrossel'));
  await until(async () => (await P.locator('#view').textContent()).includes('Arte carrossel'));

  // iPhone fica "atrasado" (não recebe o tempo real) enquanto o PC muda o status
  ph.mute = true;
  await store(P, (s) => s.updateItem('b1', { status: 'cli' }));
  await P.waitForTimeout(50);
  // iPhone muda o MESMO campo sem ter visto a mudança do PC
  const r1 = F.evaluate(() => import('./js/store.js').then(s => s.updateItem('b1', { status: 'ok' })));
  ok('aviso de conflito aparece', await until(async () => (await F.locator('.sheet').textContent()).includes('Pedro alterou isto')));
  const txt = await F.locator('.sheet').textContent();
  ok('aviso mostra o que cada um pôs', /Aguardando cliente/.test(txt));
  await F.locator('.sheet [data-c="no"]').click(); // "Manter o de Pedro"
  ok('updateItem devolve "theirs"', (await r1) === 'theirs');
  ok('banco ficou com a versão do Pedro', db.gp_items.find(i => i.id === 'b1').status === 'cli');
  ok('iPhone passa a mostrar a versão do Pedro', await store(F, (s) => s.item('b1').status === 'cli'));

  // agora "Manter o meu"
  await store(P, (s) => s.updateItem('b2', { status: 'cli' }));
  await P.waitForTimeout(50);
  const r2 = F.evaluate(() => import('./js/store.js').then(s => s.updateItem('b2', { status: 'ok' })));
  ok('aviso de conflito (2)', await until(async () => (await F.locator('.sheet-backdrop:not(.closing) .sheet').textContent()).includes('Pedro alterou isto')));
  await F.locator('.sheet-backdrop:not(.closing) .sheet [data-c="yes"]').click();
  await r2;
  ok('banco ficou com a minha versão', await until(() => db.gp_items.find(i => i.id === 'b2').status === 'ok'));
  ok('PC vê a versão final', await until(() => store(P, (s) => s.item('b2').status === 'ok')));

  // campos DIFERENTES: sem aviso, as duas mudanças ficam
  await store(P, (s) => s.updateItem('b3', { notes: 'do PC' }));
  await P.waitForTimeout(50);
  await store(F, (s) => s.updateItem('b3', { status: 'ok' }));
  ok('campos diferentes: sem aviso', (await F.locator('.sheet-backdrop:not(.closing)').count()) === 0);
  ok('campos diferentes: as duas mudanças ficam', db.gp_items.find(i => i.id === 'b3').status === 'ok' && db.gp_items.find(i => i.id === 'b3').notes === 'do PC');
  ph.mute = false;

  // mudança feita SEM internet que chega depois da do outro: a do outro prevalece (só no campo em choque)
  await ph.setOffline(true);
  await store(F, (s) => s.updateItem('b1', { status: 'ok', notes: 'nota offline' }));
  await P.waitForTimeout(30);
  await store(P, (s) => s.updateItem('b1', { status: 'pend' }));
  await ph.setOffline(false);
  ok('fila enviada', await until(() => db.gp_items.find(i => i.id === 'b1').notes === 'nota offline', 8000));
  ok('campo em choque fica com quem salvou depois online', db.gp_items.find(i => i.id === 'b1').status === 'pend');
  ok('aviso explica o choque', await until(async () => /conflito|alterou|mantid/i.test(await F.locator('.toast').allTextContents().then(a => a.join(' '))), 4000));
  ok('iPhone fica igual ao banco', await until(() => store(F, (s) => s.item('b1').status === 'pend' && s.item('b1').notes === 'nota offline')));
  await b.close();
  return done();
};
