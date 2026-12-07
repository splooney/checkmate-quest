const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'dist');
const types = { html: 'text/html', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(root, u);
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise((r) => srv.listen(8770, r));
  const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = [], ext = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (q) => { if (!q.url().startsWith('http://localhost')) ext.push(q.url()); });
  await p.goto('http://localhost:8770/');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800);
  const info = await p.evaluate(async () => ({ sw: !!navigator.serviceWorker.controller || (await navigator.serviceWorker.getRegistration()) != null,
    font: document.fonts.check("12px 'Press Start 2P'"), cached: (await (await caches.open('cq-v2')).keys()).length,
    manifest: await (await fetch('manifest.webmanifest')).json().then((m) => m.name) }));
  console.log('online:', JSON.stringify(info));
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(800);
  await p.click('#tNew'); await p.waitForTimeout(1000);
  console.log('offline reload ok:', await p.locator('#area').textContent(), '| font:', await p.evaluate(() => document.fonts.check("12px 'Press Start 2P'")));
  await p.screenshot({ path: '/tmp/claude-0/s/306603855725/scratchpad/pwa.png' });
  console.log('external requests:', ext.length ? ext : 'none', '| errors:', errs.join(';') || 'none');
  await b.close(); srv.close();
})();
