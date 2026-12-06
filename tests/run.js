// Roda todos os testes de ponta a ponta (app servido por um servidor local simples)
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
async function main() {
  let server = null;
  if (!process.env.GP_URL) {
    server = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = path.join(ROOT, u); if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    });
    await new Promise(r => server.listen(0, r));
    process.env.GP_URL = `http://localhost:${server.address().port}/`;
  }
  const only = process.argv.slice(2);
  const files = fs.readdirSync(path.join(__dirname, 'e2e')).filter(f => f.endsWith('.test.js') && (!only.length || only.some(o => f.includes(o)))).sort();
  let fails = 0;
  for (const f of files) {
    console.log(`\n=== ${f}`);
    try { fails += await require(path.join(__dirname, 'e2e', f))(); }
    catch (e) { console.log('  ERRO no teste:', e.stack || e); fails++; }
  }
  server?.close();
  console.log(fails ? `\n${fails} falha(s)` : '\nTUDO OK');
  process.exit(fails ? 1 : 0);
}
main();
