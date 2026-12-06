// Acessibilidade e tela: contraste, letras grandes (Dynamic Type), área de toque de 44 pt,
// resposta visual ao toque e atualização parcial (sem pular a rolagem nem perder o que está sendo digitado)
const fs = require('fs'); const path = require('path');
const { chromium, devices, makeServer, BASE, IDS, seed, item, suite, store } = require('./lib.js');

function contrast(a, b) {
  const L = (hex) => { const c = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}

module.exports = async function () {
  const { ok, watch, until, done } = suite('Visual e acessibilidade');
  // ---------- Contraste (tema escuro e claro) ----------
  const css = fs.readFileSync(path.join(__dirname, '../../css/app.css'), 'utf8');
  const theme = (blk) => Object.fromEntries([...blk.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));
  const dark = theme(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))));
  const light = { ...dark, ...theme(css.slice(css.indexOf(':root[data-theme="light"]'), css.indexOf('}', css.indexOf(':root[data-theme="light"]')))) };
  for (const [nome, t] of [['escuro', dark], ['claro', light]]) for (const fg of ['text', 'muted', 'faint']) for (const bg of ['bg', 'bg-2', 'card', 'card-2']) {
    const c = contrast(t[fg], t[bg]);
    if (c < 4.5) ok(`contraste ${nome}: ${fg} sobre ${bg} = ${c.toFixed(2)} (mín. 4.5)`, false);
  }
  ok('contraste de textos ≥ 4.5:1 nos dois temas', true);

  const db = seed();
  for (let k = 0; k < 30; k++) db.gp_items.push(item({ id: 'v' + k, title: `Tarefa número ${k} com um nome comprido para testar quebra`, status: ['pend', 'prod', 'cli', 'ok'][k % 4], assignee_id: IDS.KAROL, due_date: '2026-12-1' + (k % 9), section: 16 + (k % 3) }));
  const srv = makeServer(db);
  const b = await chromium.launch();
  const ph = await srv.device(b, IDS.KAROL, { ...devices['iPhone 13'] });
  const F = ph.page; watch(F, 'iPhone');
  const routes = ['#/hoje', '#/clientes', '#/cliente/c1/2026-12', '#/calendario', '#/log', '#/relatorios', '#/ajustes'];

  // ---------- Letras grandes: nada vaza para os lados ----------
  for (const px of [17, 22, 26]) {
    const bad = [];
    for (const r of routes) {
      await F.goto(BASE + r); await F.waitForTimeout(350);
      await F.evaluate((px) => { document.documentElement.style.fontSize = px + 'px'; }, px); await F.waitForTimeout(150);
      const over = await F.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) bad.push(`${r} (+${over}px)`);
    }
    ok(`texto ${px}px: nenhuma tela vaza para os lados${bad.length ? ' — ' + bad.join(', ') : ''}`, bad.length === 0);
  }
  // o tamanho acompanha o rem (Dynamic Type): títulos crescem junto
  await F.goto(BASE + '#/hoje'); await F.waitForTimeout(300);
  const h17 = await F.evaluate(() => { document.documentElement.style.fontSize = '17px'; return parseFloat(getComputedStyle(document.querySelector('h1')).fontSize); });
  const h26 = await F.evaluate(() => { document.documentElement.style.fontSize = '26px'; return parseFloat(getComputedStyle(document.querySelector('h1')).fontSize); });
  ok('letras acompanham o tamanho do sistema', h26 > h17 * 1.4);
  const navOk = await F.evaluate(() => { const r = [...document.querySelectorAll('.bottom-nav .nav-btn span')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()); return r.length > 3 && r.every((a, i) => i === 0 || a.left >= r[i - 1].right + 2); });
  ok('letra grande: nomes da barra de baixo não se encostam', navOk);
  await F.evaluate(() => { document.documentElement.style.fontSize = ''; });

  // ---------- Área de toque de 44 pt ----------
  const small = [];
  for (const r of routes) {
    await F.goto(BASE + r); await F.waitForTimeout(350);
    const res = await F.evaluate(() => {
      const out = [];
      const sel = 'button, a.nav-btn, [role=button], .chip, .icon-btn, label.btn, a.av';
      for (const el of document.querySelectorAll(sel)) {
        const rc = el.getBoundingClientRect();
        if (!rc.width || !rc.height || rc.bottom < 0 || rc.top > innerHeight || getComputedStyle(el).visibility === 'hidden') continue;
        // botão parcialmente escondido numa faixa que rola para o lado: é só rolar para alcançá-lo inteiro
        let anc = el.parentElement, clip = null;
        while (anc && anc !== document.body) { if (getComputedStyle(anc).overflowX !== 'visible') { clip = anc.getBoundingClientRect(); break; } anc = anc.parentElement; }
        if (clip && (rc.left < clip.left - 1 || rc.right > clip.right + 1)) continue;
        const cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
        // pontos a 21px do centro (para cima/baixo/lados) precisam acertar o próprio botão
        const pts = [[cx, cy - 21], [cx, cy + 21], [cx - 21, cy], [cx + 21, cy]].filter(([x, y]) => y > 0 && y < innerHeight && x > 0 && x < innerWidth);
        const miss = pts.filter(([x, y]) => { const h = document.elementFromPoint(x, y); const t = h && h.closest(sel); return t !== el && !(t && t !== el && el.contains(t)); })
          // vizinho encostado (ex.: chips lado a lado) não conta como falha: a área é dividida
          .filter(([x, y]) => { const h = document.elementFromPoint(x, y); return !(h && h.closest(sel)); })
          // ponto coberto pela barra fixa do topo/rodapé (o item está passando por baixo dela) não conta
          .filter(([x, y]) => { const h = document.elementFromPoint(x, y); return !(h && h.closest('.topbar, .bottom-nav, .tabs-bar, .sel-bar') && !el.closest('.topbar, .bottom-nav, .tabs-bar, .sel-bar')); });
        if (miss.length) out.push((el.getAttribute('aria-label') || el.textContent || el.className).trim().replace(/\s+/g, ' ').slice(0, 30) + ` ${Math.round(rc.width)}x${Math.round(rc.height)}`);
      }
      return out;
    });
    res.forEach(x => small.push(`${r}: ${x}`));
  }
  ok(`área de toque ≥ 44 pt${small.length ? ' — ' + [...new Set(small)].slice(0, 12).join(' | ') : ''}`, small.length === 0);

  // ---------- Resposta visual ao toque ----------
  await F.goto(BASE + '#/cliente/c1/2026-12'); await F.waitForTimeout(400);
  const fb = await F.evaluate(() => new Promise((res) => {
    const el = document.querySelector('.item[data-open-item]');
    const mo = new MutationObserver(() => { if (document.querySelector('.tap-fb')) { mo.disconnect(); res(true); } });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    setTimeout(() => res(false), 1500);
    window.__tapTarget = el;
  }).catch(() => false));
  // usa o toque de verdade
  const cdp = await ph.ctx.newCDPSession(F);
  const rowId = await F.$eval('.item[data-open-item]:not(.done)', e => e.dataset.openItem);
  const fbP = F.evaluate(() => new Promise((res) => { const mo = new MutationObserver(() => { if (document.querySelector('.tap-fb')) { mo.disconnect(); res(true); } }); mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); setTimeout(() => res(false), 2000); }));
  await F.locator(`.item[data-open-item="${rowId}"]`).first().scrollIntoViewIfNeeded();
  const rb = await F.locator(`.item[data-open-item="${rowId}"]`).first().boundingBox();
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await tp('touchStart', rb.x + 30, rb.y + rb.height / 2); for (let i = 1; i <= 12; i++) { await tp('touchMove', rb.x + 30 + i * 14, rb.y + rb.height / 2 + 1); await F.waitForTimeout(16); } await tp('touchEnd');
  ok('deslizar dá resposta visual (pulso) no item', await fbP);
  ok('deslizar concluiu o item', await until(() => db.gp_items.find(i => i.id === rowId).status === 'ok'));
  void fb;

  // ---------- Atualização parcial ----------
  await F.goto(BASE + '#/cliente/c1/2026-12'); await F.waitForTimeout(500);
  await F.evaluate(() => window.scrollTo(0, 700)); await F.waitForTimeout(200);
  const before = await F.evaluate(() => { const rows = [...document.querySelectorAll('.item[data-open-item]')]; window.__keep = rows[rows.length - 1]; return { y: scrollY, id: rows[rows.length - 1].dataset.openItem }; });
  const pc = await srv.device(b, IDS.PEDRO, { viewport: { width: 1366, height: 820 } }); watch(pc.page, 'PC');
  await pc.page.goto(BASE + '#/hoje'); await pc.page.waitForTimeout(500);
  await store(pc.page, (s) => s.updateItem('v0', { title: 'Mudou no PC' }));
  ok('mudança chega por tempo real', await until(async () => (await F.locator('#view').textContent()).includes('Mudou no PC')));
  const after = await F.evaluate(() => ({ y: scrollY, same: document.contains(window.__keep) }));
  ok('rolagem não pula quando chega mudança', Math.abs(after.y - before.y) < 4);
  ok('só o que mudou é redesenhado (resto da tela é o mesmo)', after.same);
  // digitando na busca do Log enquanto chega mudança: o texto e o foco ficam
  await F.goto(BASE + '#/log'); await F.waitForTimeout(400);
  const inp = F.locator('#view input[type=search], #view input.input').first();
  if (await inp.count()) {
    await inp.click(); await inp.type('Tare');
    await store(pc.page, (s) => s.updateItem('v2', { status: 'ok' }));
    await F.waitForTimeout(700);
    ok('digitando: texto e cursor continuam após atualização', await F.evaluate(() => document.activeElement?.value === 'Tare'));
  }
  // listeners não duplicam: um toque abre UMA janela
  await F.goto(BASE + '#/cliente/c1/2026-12'); await F.waitForTimeout(300);
  for (let k = 0; k < 4; k++) { await store(pc.page, (s, k) => s.updateItem('v3', { notes: 'n' + k }), k); await F.waitForTimeout(150); }
  await F.locator('[data-more]').click(); await F.waitForTimeout(400);
  ok('depois de várias atualizações, um toque abre uma janela só', (await F.locator('.sheet-backdrop').count()) === 1);
  await b.close();
  return done();
};
