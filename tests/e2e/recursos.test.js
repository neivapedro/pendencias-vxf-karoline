// Foco da semana, ações em lote, indicadores de gestão (Painel e PDF)
const fs = require('fs');
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store } = require('./lib.js');

module.exports = async function () {
  const { ok, watch, until, done } = suite('Foco, lote e indicadores');
  const db = seed();
  const d = (n) => new Date(Date.UTC(2026, 11, n, 15)).toISOString();
  db.gp_items.push(
    item({ id: 'f1', title: 'Roteiro reels', status: 'prod', assignee_id: IDS.KAROL, due_date: '2026-12-20' }),
    item({ id: 'f2', title: 'Fotos produto', status: 'pend', assignee_id: IDS.KAROL }),
    item({ id: 'f3', title: 'Legenda natal', status: 'pend' }),
    // concluídos: 1 no prazo, 1 atrasado (indicador "Entregas no prazo" = 50%)
    item({ id: 'k1', title: 'Entregue no prazo', status: 'ok', due_date: '2026-12-03', completed_at: d(2), created_at: d(1), section: 17 }),
    item({ id: 'k2', title: 'Entregue atrasado', status: 'ok', due_date: '2026-12-01', completed_at: d(4), created_at: d(1), section: 17 }),
    // aguardando cliente há 2 dias (pelo histórico)
    item({ id: 'w1', title: 'Aprovação do cliente', status: 'cli', status_since: d(4) }),
  );
  db.gp_logs.push({ id: 'l1', at: d(4), user_id: IDS.KAROL, client_id: 'c1', ym: '2026-12', item_id: 'w1', action: 'alterou', field: 'Status', old_value: 'Em produção', new_value: 'Aguardando cliente' });
  const srv = makeServer(db);
  const b = await chromium.launch();
  const ph = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] });
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 }, acceptDownloads: true });
  const F = ph.page, P = pc.page; watch(F, 'iPhone'); watch(P, 'PC');
  const sheet = (p) => p.locator('.sheet-backdrop:not(.closing) .sheet');

  // ---------- Foco da semana ----------
  await F.goto(BASE + '#/cliente/c1/2026-12');
  await until(async () => (await F.locator('#view').textContent()).includes('Roteiro reels'));
  await F.locator('.item[data-open-item="f3"]').first().click();
  await until(async () => (await sheet(F).count()) === 1);
  // item simples abre o resumo; os detalhes têm o botão do foco
  if (!(await sheet(F).locator('[data-focus]').count())) await sheet(F).locator('[data-more]').click();
  ok('botão "Colocar no foco da semana" existe', await until(async () => (await sheet(F).locator('[data-focus]').count()) === 1));
  await sheet(F).locator('[data-focus]').click();
  ok('foco gravado no banco', await until(() => db.gp_items.find(i => i.id === 'f3').focus === true));
  ok('botão mostra "No foco da semana"', await until(async () => (await sheet(F).locator('[data-focus]').textContent()).includes('No foco da semana')));
  await F.keyboard.press('Escape'); await F.waitForTimeout(300);
  await P.goto(BASE + '#/hoje');
  ok('outro aparelho: item aparece no topo do Hoje em "Foco da semana"', await until(async () => {
    const t = await P.locator('#view').textContent(); const i = t.indexOf('Foco da semana');
    return i >= 0 && t.indexOf('Legenda natal') > i && t.indexOf('Legenda natal') < (t.indexOf('Foco da semana') + 400);
  }));
  ok('estrela aparece na linha do item', await until(async () => (await F.locator('.item[data-open-item="f3"] .focus-star').count()) >= 1));
  await F.click('[data-filter="focus"]');
  ok('filtro "Foco" mostra só os itens em foco', await until(async () => (await F.locator('#view .item').count()) === 1));
  await F.click('[data-filter="all"]');

  // ---------- Barra do cliente: só "+ Pendência" visível, resto no "…" ----------
  const tb = await F.$$eval('#view .toolbar button', a => a.map(x => (x.getAttribute('aria-label') || x.textContent).trim()));
  ok('barra do cliente: "+ Pendência" e "…"', tb.length === 2 && /Pendência/.test(tb[0]) && /Mais ações/.test(tb[1]));
  await F.click('[data-more]');
  const mt = await sheet(F).textContent();
  ok('"…" tem PDF, WhatsApp, Importar, Selecionar, Todos os meses, Tópicos', ['Relatório em PDF', 'Texto para WhatsApp', 'Importar', 'Selecionar vários', 'Ver todos os meses', 'Tópicos'].every(x => mt.includes(x)));

  // ---------- Ações em lote ----------
  await sheet(F).locator('[data-act="sel"]').click();
  ok('modo seleção abre a barra de ações', await until(async () => (await F.locator('.sel-bar').count()) === 1));
  await F.locator('[data-sel-item="f1"]').click(); await F.locator('[data-sel-item="f2"]').click();
  ok('2 marcados', await until(async () => /2 /.test(await F.locator('.sel-bar').textContent())));
  await F.click('[data-bulk="status"]');
  await sheet(F).locator('[data-k="cli"]').click();
  ok('status em lote gravado', await until(() => ['f1', 'f2'].every(id => db.gp_items.find(i => i.id === id).status === 'cli')));
  ok('PC vê o lote', await until(() => store(P, (s) => ['f1', 'f2'].every(id => s.item(id).status === 'cli'))));
  ok('histórico registrado para cada item', await until(() => ['f1', 'f2'].every(id => db.gp_logs.some(l => l.item_id === id && l.field === 'Status'))));
  // responsável e prazo em lote
  await F.click('[data-more]'); await sheet(F).locator('[data-act="sel"]').click();
  await F.locator('[data-sel-item="f1"]').click(); await F.locator('[data-sel-item="f3"]').click();
  await F.click('[data-bulk="assignee"]'); await sheet(F).locator(`[data-p="${IDS.PEDRO}"]`).click();
  ok('responsável em lote', await until(() => ['f1', 'f3'].every(id => db.gp_items.find(i => i.id === id).assignee_id === IDS.PEDRO)));
  ok('Pedro recebe aviso de atribuição', await until(() => db.gp_notifications.some(n => n.user_id === IDS.PEDRO)));
  await F.click('[data-more]'); await sheet(F).locator('[data-act="sel"]').click();
  await F.locator('[data-sel-item="f1"]').click(); await F.locator('[data-sel-item="f2"]').click();
  await F.click('[data-bulk="due"]'); await sheet(F).locator('[data-none]').click();
  ok('"Sem prazo" em lote', await until(() => ['f1', 'f2'].every(id => db.gp_items.find(i => i.id === id).no_due === true && !db.gp_items.find(i => i.id === id).due_date)));
  await F.click('[data-more]'); await sheet(F).locator('[data-act="sel"]').click();
  await F.click('[data-sel-all]');
  ok('"Marcar todos" marca todos os visíveis', await until(async () => { const a = await F.locator('[data-sel-item]').count(); const c = await F.locator('.item.sel[aria-checked="true"]').count(); return a >= 3 && c === a; }) || console.log('   sel:', await F.locator('[data-sel-item]').count(), await F.locator('.item.sel[aria-checked="true"]').count(), await F.locator('.sel-bar').textContent()));
  await F.click('.sel-bar [data-sel-cancel]');
  ok('sair do modo seleção', await until(async () => (await F.locator('.sel-bar').count()) === 0));
  // excluir em lote (admin)
  await F.click('[data-more]'); await sheet(F).locator('[data-act="sel"]').click();
  await F.locator('[data-sel-item="f2"]').click();
  await F.click('[data-bulk="delete"]'); await sheet(F).locator('[data-c="yes"]').click();
  ok('excluir em lote manda para a lixeira', await until(() => !!db.gp_items.find(i => i.id === 'f2').deleted_at));

  // ---------- Indicadores no Painel ----------
  await P.goto(BASE + '#/cliente/c1/2026-12');
  await until(async () => (await P.locator('[data-tab="painel"]').count()) === 1);
  await P.click('[data-tab="painel"]');
  ok('Painel mostra "Indicadores de gestão"', await until(async () => (await P.locator('#view').textContent()).includes('Indicadores de gestão'), 5000));
  const pt = await P.locator('#view').textContent();
  ok('Entregas no prazo = 50%', /Entregas no prazo[\s\S]{0,80}50\s?%/.test(pt));
  ok('Espera média do cliente aparece', /Espera média do cliente/.test(pt));
  ok('Passaram p/ o mês seguinte aparece', /Passaram p\/ o mês seguinte/.test(pt));

  // ---------- PDF completo com indicadores ----------
  await P.goto(BASE + '#/relatorios');
  await until(async () => (await P.locator('[data-pdf]').count()) === 1);
  const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 20000 }), P.click('[data-pdf]')]);
  const file = await dl.path();
  const raw = fs.readFileSync(file).toString('latin1');
  ok('PDF gerado', raw.startsWith('%PDF') && raw.length > 5000);
  ok('PDF tem "Indicadores de gestão"', /Indicadores de gest/.test(raw));
  // versão para o cliente não leva indicadores internos
  await P.click('[data-v="client"]');
  const [dl2] = await Promise.all([P.waitForEvent('download', { timeout: 20000 }), P.click('[data-pdf]')]);
  const raw2 = fs.readFileSync(await dl2.path()).toString('latin1');
  ok('PDF do cliente sem indicadores internos', raw2.startsWith('%PDF') && !/Indicadores de gest/.test(raw2));
  await b.close();
  return done();
};
