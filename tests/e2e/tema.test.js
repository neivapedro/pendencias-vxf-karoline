// Tema: cada pessoa escolhe modo e cor; vale em todos os aparelhos DELA e não muda o de mais ninguém
const path = require('path'); const { pathToFileURL } = require('url');
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite } = require('./lib.js');

module.exports = async function () {
  const { ok, watch, until, done } = suite('Temas');
  const { ALL_PALETTES, themeVars, contrast } = await import(pathToFileURL(path.join(__dirname, '../../js/theme.js')).href);
  // legibilidade de todas as cores, no claro e no escuro
  const bad = [];
  for (const p of ALL_PALETTES) for (const dark of [false, true]) {
    const v = themeVars(p.id, dark);
    for (const fg of ['text', 'muted', 'faint', 'accent-text']) for (const bg of ['bg', 'bg-2', 'card', 'card-2']) if (contrast(v[fg], v[bg]) < 4.5) bad.push(`${p.id}/${dark ? 'escuro' : 'claro'} ${fg} sobre ${bg}`);
    if (contrast(v['accent-ink'], v.accent) < 4.5) bad.push(`${p.id}/${dark ? 'escuro' : 'claro'} texto do botão`);
  }
  ok(`${ALL_PALETTES.length} cores × 2 modos legíveis${bad.length ? ' — ' + bad.join(', ') : ''}`, bad.length === 0 && ALL_PALETTES.length >= 15);
  ok('Laranja VXF fiel à marca (#FF6200)', themeVars('vxf', false).accent === '#FF6200');

  const db = seed(); db.gp_items.push(item({ title: 'Item tema' }));
  const srv = makeServer(db);
  const b = await chromium.launch();
  const ph = await srv.device(b, IDS.PEDRO, { ...devices['iPhone 13'] });
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 } });
  const ka = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] });
  const F = ph.page, P = pc.page, K = ka.page; watch(F, 'iPhone'); watch(P, 'PC'); watch(K, 'Karol');
  const accent = (p) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase());
  const btnBg = (p) => p.evaluate(() => { const b = document.querySelector('.btn.primary, .fab'); return b ? getComputedStyle(b).backgroundColor : ''; });
  await F.goto(BASE + '#/ajustes'); await P.goto(BASE + '#/hoje'); await K.goto(BASE + '#/hoje');
  await until(async () => (await F.locator('[data-color]').count()) > 10);
  ok('padrão é o marrom', (await accent(F)) === '#C8864B');
  ok('Ajustes mostra as cores em grupos', ['Marrons', 'Laranjas', 'Pastel', 'Intensas'].every(async g => (await F.locator('#view').textContent()).includes(g)));
  await F.click('[data-color="vxf"]');
  ok('troca na hora (iPhone)', await until(async () => (await accent(F)) === '#FF6200'));
  ok('botão principal fica laranja', await until(async () => /255, 98, 0/.test(await btnBg(F))));
  ok('amostra escolhida fica marcada', await until(async () => (await F.locator('[data-color="vxf"][aria-pressed="true"]').count()) === 1));
  ok('salvo no perfil', await until(() => db.gp_profiles.find(p => p.id === IDS.PEDRO).prefs.theme_color === 'vxf'));
  ok('PC do Pedro acompanha sozinho', await until(async () => (await accent(P)) === '#FF6200', 5000));
  ok('Karoline continua com a cor dela', (await accent(K)) === '#C8864B');
  // modo escuro → claro
  await F.click('#view button[data-theme="dark"]');
  ok('modo escuro aplicado', await until(() => F.evaluate(() => document.documentElement.dataset.theme === 'dark')));
  ok('modo escuro: fundo escuro', await until(async () => (await F.evaluate(() => getComputedStyle(document.body).backgroundColor)).match(/\d+/g).slice(0, 3).every(n => Number(n) < 40)));
  ok('PC do Pedro também fica escuro', await until(() => P.evaluate(() => document.documentElement.dataset.theme === 'dark'), 5000));
  await F.click('#view button[data-theme="light"]');
  ok('modo claro aplicado', await until(() => F.evaluate(() => document.documentElement.dataset.theme === 'light')));
  ok('modo salvo no perfil', await until(() => db.gp_profiles.find(p => p.id === IDS.PEDRO).prefs.theme_mode === 'light'));
  ok('cor mantida ao trocar o modo', db.gp_profiles.find(p => p.id === IDS.PEDRO).prefs.theme_color === 'vxf');
  // reabrir: abre direto com a cor (sem piscar a padrão)
  await F.reload({ waitUntil: 'domcontentloaded' });
  const first = await F.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase());
  ok('reabre já com a cor escolhida', first === '#FF6200');
  // aparelho novo da mesma pessoa (nada guardado) pega a cor do perfil
  const novo = await srv.device(b, IDS.PEDRO, { ...devices['iPhone 13'] }); watch(novo.page, 'novo');
  await novo.page.goto(BASE + '#/hoje');
  ok('aparelho novo do Pedro já vem laranja', await until(async () => (await accent(novo.page)) === '#FF6200', 5000));
  // percorre todas as cores: nenhuma quebra a tela
  for (const p of ALL_PALETTES) { await F.click(`[data-color="${p.id}"]`); }
  ok('todas as cores aplicam sem erro', await until(async () => (await accent(F)) === themeVars('grafite', false).accent.toUpperCase()));
  // sem internet: a cor muda na hora e vai para o perfil quando voltar
  await ph.setOffline(true);
  await F.click('[data-color="lavanda"]');
  ok('sem internet: troca na hora', await until(async () => (await accent(F)) === themeVars('lavanda', false).accent.toUpperCase()));
  await ph.setOffline(false);
  ok('volta a internet: perfil atualizado', await until(() => db.gp_profiles.find(p => p.id === IDS.PEDRO).prefs.theme_color === 'lavanda', 8000));
  ok('preferências de aviso continuam intactas', db.gp_profiles.find(p => p.id === IDS.PEDRO).prefs.weekly !== false);
  await b.close();
  return done();
};
