const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = '/tmp/claude-0/s/306603855725/scratchpad/';
(async () => {
  await new Promise((r) => srv.listen(8768, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ ...devices['iPhone 13'] });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8768/'); await p.waitForTimeout(400);
  await p.tap('#tNew'); await p.waitForTimeout(500); await p.locator('#menu .it', { hasText: 'Beginner' }).tap(); await p.waitForTimeout(900);
  // tile -> screen point helper (uses scale and camera from rendering)
  const tile = async (x, y) => p.evaluate(([x, y]) => { const c = document.querySelector('#scr'), r = c.getBoundingClientRect(); const s = r.width / c.width;
    // camera: map is centered when smaller than view
    return null; }, [x, y]);
  const tapScreen = async (fx, fy) => { const r = await p.locator('#scr').boundingBox(); await p.touchscreen.tap(r.x + r.width * fx, r.y + r.height * fy); };
  for (let i = 0; i < 4; i++) { await tapScreen(.5, .5); await p.waitForTimeout(250); } // advance mom's call
  await p.screenshot({ path: O + 't1.png' });
  // find mom on screen by evaluating sprite location: home map 10x7 centered; tile (6,2)
  const pt = async (tx, ty) => p.evaluate(([tx, ty]) => { const c = document.querySelector('#scr'), r = c.getBoundingClientRect(), s = r.width / c.width;
    const mw = 10 * 16, mh = 7 * 16; const camX = Math.round((mw - c.width) / 2), camY = Math.round((mh - c.height) / 2);
    return [r.left + (tx * 16 + 8 - camX) * s, r.top + (ty * 16 + 8 - camY) * s]; }, [tx, ty]);
  const [mx, my] = await pt(6, 2); await p.touchscreen.tap(mx, my); await p.waitForTimeout(1500);
  await p.screenshot({ path: O + 't2.png' });
  for (let i = 0; i < 14; i++) { await tapScreen(.5, .5); await p.waitForTimeout(200); }
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('cq-save')));
  console.log('items after tap-talk:', JSON.stringify(sv.items), sv.coins);
  const [dx, dy] = await pt(4, 6); await p.touchscreen.tap(dx, dy); await p.waitForTimeout(2600);
  await p.screenshot({ path: O + 't3.png' });
  console.log('map now:', await p.locator('#area').textContent(), errs.join('\n') || 'no errors');
  await b.close(); srv.close();
})();
