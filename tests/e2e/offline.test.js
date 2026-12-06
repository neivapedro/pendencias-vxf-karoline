// Sem internet: nada do que foi feito se perde; o aviso aparece só com algo pendente;
// o app abre offline com a cópia guardada; ao voltar a internet tudo vai para o banco e os outros veem.
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store } = require('./lib.js');

module.exports = async function () {
  const { ok, watch, until, done } = suite('Sem internet');
  const db = seed();
  db.gp_items.push(item({ id: 'a1', title: 'Reels aromaterapia', status: 'prod' }), item({ id: 'a2', title: 'Post Natal', status: 'pend' }));
  const srv = makeServer(db);
  const b = await chromium.launch();
  // a sessão salva do Supabase fica no localStorage em "gp-auth"
  const init = (me) => () => { localStorage.setItem('gp-auth', JSON.stringify({ user: { id: window.__ME } })); };
  const ph = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] }, { init: init() });
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 } }, { init: init() });
  const F = ph.page, P = pc.page; watch(F, 'iPhone'); watch(P, 'PC');
  await F.goto(BASE + '#/cliente/c1/2026-12'); await P.goto(BASE + '#/cliente/c1/2026-12');
  ok('abre online', await until(async () => (await F.locator('#view').textContent()).includes('Reels aromaterapia')));
  ok('aviso de sincronização escondido sem pendências', await F.locator('[data-sync]').isHidden());
  await F.waitForTimeout(1500); // cópia local guardada

  // --- perde a internet e mexe em várias coisas ---
  await ph.setOffline(true);
  await store(F, (s) => s.updateItem('a1', { status: 'ok' }));
  await store(F, (s) => s.addComment('a2', 'Comentário sem internet'));
  await store(F, (s) => s.addItem({ client_id: 'c1', ym: '2026-12', section: 16, kind: 'etapa', title: 'Criado offline', status: 'pend' }));
  await store(F, (s) => s.updateItem('a2', { focus: true }));
  ok('tela já mostra a mudança (offline)', await until(() => store(F, (s) => s.item('a1').status === 'ok')));
  ok('aviso "Sem internet · N alterações" aparece', await until(async () => /Sem internet · \d+ altera/.test(await F.locator('[data-sync]').textContent()) && await F.locator('[data-sync]').isVisible()));
  ok('nada chegou ao banco ainda', db.gp_items.find(i => i.id === 'a1').status === 'prod' && !db.gp_items.some(i => i.title === 'Criado offline'));

  // --- fecha e reabre o app ainda sem internet ---
  await F.reload();
  ok('reabre sem internet com a cópia guardada', await until(async () => (await F.locator('#view').textContent()).includes('Criado offline'), 6000));
  ok('fila continua guardada após reabrir', await until(async () => /\d+ altera/.test(await F.locator('[data-sync]').textContent())));
  ok('mudança offline continua na tela após reabrir', await store(F, (s) => s.item('a1').status === 'ok'));

  // --- enquanto isso o PC muda outro campo do mesmo item ---
  await store(P, (s) => s.updateItem('a1', { notes: 'nota do PC' }));

  // --- internet volta ---
  await ph.setOffline(false);
  ok('alterações enviadas ao voltar a internet', await until(() => db.gp_items.find(i => i.id === 'a1').status === 'ok' && db.gp_items.some(i => i.title === 'Criado offline') && db.gp_comments.some(c => c.body === 'Comentário sem internet') && db.gp_items.find(i => i.id === 'a2').focus === true, 8000));
  ok('campo mudado no PC foi mantido', db.gp_items.find(i => i.id === 'a1').notes === 'nota do PC');
  ok('nada duplicado', db.gp_items.filter(i => i.title === 'Criado offline').length === 1 && db.gp_comments.filter(c => c.body === 'Comentário sem internet').length === 1);
  ok('aviso some depois de enviar', await until(async () => F.locator('[data-sync]').isHidden(), 5000));
  ok('PC vê tudo que foi feito offline', await until(() => store(P, (s) => s.item('a1')?.status === 'ok' && s.state.items.some(i => i.title === 'Criado offline') && s.state.comments.some(c => c.body === 'Comentário sem internet')), 5000));
  ok('PC vê o foco', await store(P, (s) => s.item('a2').focus === true));

  // --- envio falhou no meio (servidor caiu) : tenta de novo e não perde ---
  await F.evaluate(() => { window.__OFFLINE = true; });
  await store(F, (s) => s.updateItem('a2', { status: 'ok' }));
  await F.waitForTimeout(400);
  ok('com servidor fora, a alteração fica na fila', db.gp_items.find(i => i.id === 'a2').status === 'pend');
  await F.evaluate(() => { window.__OFFLINE = false; });
  await store(F, (s) => s.flush());
  ok('reenvio automático grava', await until(() => db.gp_items.find(i => i.id === 'a2').status === 'ok', 8000));

  // --- iniciar um mês sem internet enquanto outro aparelho inicia o MESMO mês: sem duplicar ---
  await F.goto(BASE + '#/cliente/c2/2027-01');
  await until(async () => (await F.locator('[data-start]').count()) === 1);
  await ph.setOffline(true);
  await F.click('[data-start]');
  ok('mês iniciado offline aparece na tela', await until(async () => (await F.locator('.card.sec').count()) > 10, 5000));
  await P.goto(BASE + '#/cliente/c2/2027-01');
  await until(async () => (await P.locator('[data-start]').count()) === 1);
  await P.click('[data-start]');
  await until(() => db.gp_items.filter(i => i.client_id === 'c2' && i.ym === '2027-01').length > 10);
  await ph.setOffline(false);
  await F.waitForTimeout(2500);
  const jan = db.gp_items.filter(i => i.client_id === 'c2' && i.ym === '2027-01' && !i.deleted_at);
  ok('mês criado nos dois aparelhos não duplica', jan.length > 10 && jan.length === new Set(jan.map(i => [i.section, i.kind, i.title, i.position].join('|'))).size);
  ok('iPhone fica igual ao banco', await until(() => store(F, (s, n) => s.monthItems('c2', '2027-01').length === n, jan.length)));
  await b.close();
  return done();
};
