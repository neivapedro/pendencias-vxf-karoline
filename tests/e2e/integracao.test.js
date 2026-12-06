// Integração: computador (mouse) + iPhone (toque) + social media no mesmo banco, em tempo real
const { chromium, devices, makeServer, BASE, IDS, seed, suite } = require('./lib.js');
const { PEDRO, KAROL, SM1 } = IDS;

module.exports = async function () {
  const { ok, watch, until, done } = suite('Integração entre aparelhos');
  const db = seed();
  const srv = makeServer(db);
  const b = await chromium.launch();
  const pc = await srv.device(b, PEDRO, { viewport: { width: 1366, height: 820 } }); watch(pc.page, 'PC');
  const ph = await srv.device(b, KAROL, { ...devices['iPhone 13'] }); watch(ph.page, 'iPhone');
  const sm = await srv.device(b, SM1, { ...devices['iPhone 13'] }); watch(sm.page, 'SM');
  const P = pc.page, F = ph.page, M = sm.page;
  const U = BASE;
  const txt = (p) => p.locator('#view').textContent();
  const dup = () => { const rows = db.gp_items.filter(i => !i.deleted_at); return rows.length === new Set(rows.map(i => [i.client_id, i.ym, i.section, i.kind, i.title, i.position, i.carried_from].join('|'))).size; };

  // 1) PC inicia Dezembro com o MOUSE
  await P.goto(U + '#/cliente/c1/2026-12'); await F.goto(U + '#/cliente/c1/2026-12'); await M.goto(U + '#/clientes');
  await P.waitForTimeout(900);
  await P.click('[data-start]'); 
  ok('PC: Iniciar Dezembro (clique do mouse) cria o mês', await until(() => db.gp_items.filter(i => i.ym === '2026-12').length > 30));
  ok('iPhone vê Dezembro na hora (tempo real)', await until(async () => (await F.locator('.card.sec').count()) > 10));
  // deixa 2 pendências abertas em Dezembro (pelo iPhone, deslizando)
  const abertos = db.gp_items.filter(i => i.ym === '2026-12' && i.kind === 'etapa').slice(0, 2).map(i => i.id);
  for (const id of abertos) await F.evaluate((id) => import('./js/store.js').then(s => s.updateItem(id, { status: 'prod' })), id);
  ok('PC vê status mudado no iPhone', await until(() => P.evaluate((ids) => import('./js/store.js').then(s => ids.every(i => s.item(i)?.status === 'prod')), abertos)));

  // 2) PC inicia JANEIRO (com pendências vindo de Dezembro) — o bug relatado
  await P.goto(U + '#/cliente/c1/2027-01'); await P.waitForTimeout(500);
  ok('PC: tela "Janeiro ainda não começou"', (await txt(P)).includes('ainda não começou'));
  await P.click('[data-start]');
  ok('PC: Iniciar Janeiro funciona (com pendências de Dezembro)', await until(() => db.gp_items.filter(i => i.ym === '2027-01').length > 30));
  ok('2 pendências vieram de Dezembro', db.gp_items.filter(i => i.ym === '2027-01' && i.carried_from === '2026-12').length === 2);
  ok('PC: tela mostra Janeiro', await until(async () => (await P.locator('.card.sec').count()) > 10));
  await F.goto(U + '#/cliente/c1/2027-01');
  ok('iPhone vê Janeiro', await until(async () => (await F.locator('.card.sec').count()) > 10));
  ok('sem duplicatas', dup());

  // 3) PC: "+ Pendência" num mês ainda não iniciado (Fevereiro) com "Sem prazo" → Adicionar
  await P.goto(U + '#/cliente/c1/2027-02'); await P.waitForTimeout(500);
  await P.click('[data-fab]'); await P.waitForTimeout(400);
  await P.fill('[data-q="title"]', 'Teste do computador');
  await P.click('[data-set-status="prod"]').catch(() => {});
  await P.locator('[data-q="no_due"]').check({ force: true }); await P.waitForTimeout(200);
  await P.click('[data-save]');
  ok('PC: Adicionar funciona (mês novo + item)', await until(() => db.gp_items.some(i => i.title === 'Teste do computador' && i.ym === '2027-02')));
  ok('PC: janela fechou e aviso apareceu', await until(async () => (await P.locator('.sheet-backdrop:not(.closing)').count()) === 0));
  await F.goto(U + '#/cliente/c1/2027-02');
  ok('iPhone vê o item criado no PC', await until(async () => (await txt(F)).includes('Teste do computador')));
  ok('Social media (vinculada) também vê', await until(() => M.evaluate(() => import('./js/store.js').then(s => s.state.items.some(i => i.title === 'Teste do computador')))));
  ok('sem duplicatas (2)', dup());

  // 4) iPhone conclui deslizando → PC vê
  const novo = db.gp_items.find(i => i.title === 'Teste do computador').id;
  const cdp = await ph.ctx.newCDPSession(F); const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const row = F.locator(`.item[data-open-item="${novo}"]`).first(); await row.scrollIntoViewIfNeeded(); const rb = await row.boundingBox();
  await tp('touchStart', rb.x + 30, rb.y + rb.height / 2); for (let i = 1; i <= 12; i++) { await tp('touchMove', rb.x + 30 + i * 14, rb.y + rb.height / 2 + 1); await F.waitForTimeout(16); } await tp('touchEnd');
  ok('iPhone: deslizar conclui (gravou)', await until(() => db.gp_items.find(i => i.id === novo).status === 'ok'));
  await P.goto(U + '#/cliente/c1/2027-02'); 
  ok('PC vê concluído', await until(() => P.evaluate((id) => import('./js/store.js').then(s => s.item(id)?.status === 'ok'), novo)));

  // 5) PC (mouse) arrasta o item para a esquerda → abre status; escolhe "Aguardando cliente"
  await P.evaluate((id) => import('./js/store.js').then(s => s.updateItem(id, { status: 'prod' })), novo);
  await P.waitForTimeout(700);
  const r2 = P.locator(`.item[data-open-item="${novo}"]`).first(); await r2.scrollIntoViewIfNeeded(); const b2 = await r2.boundingBox();
  await P.mouse.move(b2.x + 300, b2.y + b2.height / 2); await P.mouse.down(); await P.mouse.move(b2.x + 100, b2.y + b2.height / 2 + 2, { steps: 12 }); await P.mouse.up(); await P.waitForTimeout(500);
  ok('PC: arrastar à esquerda abre status', (await P.locator('.sheet-backdrop:not(.closing)').count()) === 1);
  await P.click('.sheet [data-set-status="cli"], .sheet [data-st="cli"], .sheet .status-opt.cli').catch(async () => { await P.locator('.sheet .status-opt', { hasText: 'Aguardando cliente' }).first().click(); });
  ok('PC: status gravado', await until(() => db.gp_items.find(i => i.id === novo).status === 'cli'));
  ok('iPhone vê "Aguardando cliente"', await until(() => F.evaluate((id) => import('./js/store.js').then(s => s.item(id)?.status === 'cli'), novo)));

  // 6) Comentário no iPhone → PC vê
  await F.evaluate((id) => import('./js/store.js').then(s => s.addComment(id, 'Comentário do iPhone')), novo);
  ok('PC vê comentário do iPhone', await until(() => P.evaluate(() => import('./js/store.js').then(s => s.state.comments.some(c => c.body === 'Comentário do iPhone')))));
  await P.locator(`.item[data-open-item="${novo}"]`).first().click(); await P.waitForTimeout(500);
  ok('PC: abre o item com o comentário', (await P.locator('.sheet').textContent()).includes('Comentário do iPhone'));
  await P.keyboard.press('Escape'); await P.waitForTimeout(400);

  // 7) PC reorganiza tópico com o MOUSE → iPhone vê a nova ordem
  await P.goto(U + '#/cliente/c1/2027-01'); await P.waitForTimeout(600);
  const heads = () => P.$$eval('.card.sec .sec-head .sec-name', a => a.map(x => x.textContent));
  const antes = await heads(); const alvo = antes[13];
  const h = P.locator('.card.sec .sec-head', { hasText: alvo }).first(); await h.scrollIntoViewIfNeeded(); const hb = await h.boundingBox();
  let x = hb.x + hb.width / 2, y = hb.y + hb.height / 2;
  await P.mouse.move(x, y); await P.mouse.down(); await P.waitForTimeout(600);
  const goal = await P.evaluate(() => { const t = [...document.querySelectorAll('.card.sec')][2]; const r = t.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
  for (let i = 0; i < 600; i++) {
    const st = await P.evaluate(() => { const r = document.querySelector('.card.sec.dragging').getBoundingClientRect(); return { dm: r.top + scrollY + r.height / 2, sy: scrollY }; });
    const gv = goal - st.sy; let ny;
    if (gv < 130 && st.sy > 0) ny = 30; else { const d = goal - st.dm; if (Math.abs(d) < 6 && y >= 95) break; ny = Math.max(95, y + Math.sign(d) * Math.min(Math.abs(d), 14)); if (Math.abs(d) < 6) ny = y; }
    if (ny === y) { await P.waitForTimeout(20); ny += 0.01; }
    y = ny; await P.mouse.move(x, y); await P.waitForTimeout(16);
  }
  await P.mouse.up(); await P.waitForTimeout(700);
  const depois = await heads();
  ok('PC: mouse levou o 14º para 03', depois[2] === alvo);
  ok('iPhone vê a nova ordem na hora', await until(async () => (await F.$$eval('.card.sec .sec-head .sec-name', a => a.map(x => x.textContent)))[2] === alvo));

  // 8) PC vincula "Outro Cliente" à social media → aparece no aparelho dela na hora
  ok('SM não vê Outro Cliente', !(await M.evaluate(() => import('./js/store.js').then(s => s.state.clients.map(c => c.name).join()))).includes('Outro'));
  await P.goto(U + '#/ajustes/pessoas'); await P.waitForTimeout(500);
  await P.click('[data-pacc="sm1@x"]'); await P.waitForTimeout(400);
  await P.locator('.sheet [data-acc="c2"]').click(); await P.locator('.sheet [data-s]').click();
  ok('PC: vínculo gravado', await until(() => db.gp_client_members.some(m => m.client_id === 'c2' && m.email === 'sm1@x')));
  await M.goto(U + '#/clientes');
  ok('SM vê Outro Cliente na hora', await until(async () => (await txt(M)).includes('Outro Cliente')));
  // e remove
  await P.click('[data-pacc="sm1@x"]'); await P.waitForTimeout(400);
  await P.locator('.sheet [data-acc="c2"]').click(); await P.locator('.sheet [data-s]').click();
  ok('SM perde Outro Cliente na hora', await until(async () => !(await txt(M)).includes('Outro Cliente')));

  // 9) Excluir item no PC → some no iPhone
  await P.evaluate((id) => import('./js/store.js').then(s => s.deleteItem(id)), novo);
  await F.goto(U + '#/cliente/c1/2027-02');
  ok('iPhone: item excluído no PC some', await until(async () => !(await txt(F)).includes('Teste do computador')));

  // 10) Erro do servidor aparece na tela (nunca botão "mudo")
  await P.goto(U + '#/cliente/c2/2027-03'); await P.waitForTimeout(500);
  await P.evaluate(() => { const orig = window.__srv; window.__srv = (j) => JSON.parse(j).op === 'insert' ? Promise.resolve(JSON.stringify({ data: null, error: { message: 'Falha simulada do servidor' } })) : orig(j); });
  await P.click('[data-start]'); await P.waitForTimeout(800);
  const t10 = await P.locator('.toast').textContent().catch(() => '');
  ok('erro aparece em aviso na tela', /Não foi possível|Falha simulada/.test(t10));
  ok('botão Iniciar volta a funcionar após erro', await P.locator('[data-start]').isEnabled());

  await b.close();
  return done();
};
