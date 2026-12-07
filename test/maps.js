const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const spots = [['field',15,12],['woods',22,4],['harbor',14,8],['frost',12,6],['castle',10,10],['hinn',4,4]];
(async () => {
  await new Promise((r) => srv.listen(8766, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  for (const [m, x, y] of spots) {
    await p.goto('http://localhost:8766/');
    await p.evaluate(([m, x, y]) => localStorage.setItem('cq-save', JSON.stringify({ map: m, x, y, dir: 'down', flags: {}, coins: 100, items: { owl: 1, scroll: 1 }, crowns: 2 })), [m, x, y]);
    await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(2500);
    await p.screenshot({ path: `/tmp/claude-0/s/306603855725/scratchpad/m-${m}.png` });
  }
  console.log(errs.join('\n') || 'no errors'); await b.close(); srv.close();
})();
