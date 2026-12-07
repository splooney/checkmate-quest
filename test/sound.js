const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
(async () => {
  await new Promise((r) => srv.listen(8769, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8769/'); await p.waitForTimeout(500);
  console.log('before tap:', JSON.stringify(await p.evaluate(() => AUDIO._state && AUDIO._state())));
  await p.mouse.click(10, 10); await p.waitForTimeout(800);
  console.log('after tap:', JSON.stringify(await p.evaluate(() => AUDIO._state && AUDIO._state())));
  await p.click('#tNew'); await p.waitForTimeout(800);
  console.log('in game:', JSON.stringify(await p.evaluate(() => AUDIO._state && AUDIO._state())), errs.join(';') || 'no errors');
  await b.close(); srv.close();
})();
