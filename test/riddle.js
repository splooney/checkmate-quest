const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const PZ = require('../src/puzzles.js');
(async () => {
  await new Promise((r) => srv.listen(8767, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ ...devices['iPhone 13'] }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8767/');
  await p.evaluate(() => localStorage.setItem('cq-save', JSON.stringify({ map: 'village', x: 10, y: 10, dir: 'up', flags: {}, coins: 0, items: { owl: 1, scroll: 1 }, crowns: 0, joey: 1 })));
  await p.reload(); await p.waitForTimeout(400); await p.tap('#tCont'); await p.waitForTimeout(600);
  const A = async () => { await p.keyboard.press('KeyZ'); await p.waitForTimeout(150); };
  await A(); await p.waitForTimeout(600); await A(); // pick Yes
  await p.waitForTimeout(2200);
  const box = await p.locator('#board').boundingBox(); const pz = PZ[0]; const flip = pz.fen.split(' ')[1] === 'b';
  const sq = (s) => { let f = s.charCodeAt(0) - 97, r = +s[1] - 1; if (flip) { f = 7 - f; r = 7 - r; } const u = box.width / 136; return [box.x + (4 + f * 16 + 8) * u, box.y + (4 + (7 - r) * 16 + 8) * u]; };
  await p.screenshot({ path: '/tmp/claude-0/s/306603855725/scratchpad/r1.png' });
  const m = pz.moves[0]; await p.mouse.click(...sq(m.slice(0, 2))); await p.waitForTimeout(150); await p.mouse.click(...sq(m.slice(2, 4))); await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/claude-0/s/306603855725/scratchpad/r2.png' });
  await p.tap('#banner button'); await p.waitForTimeout(800); await A(); await p.waitForTimeout(400);
  console.log('coins', await p.evaluate(() => JSON.parse(localStorage.getItem('cq-save')).coins), errs.join('\n') || 'no errors');
  await p.screenshot({ path: '/tmp/claude-0/s/306603855725/scratchpad/r3.png' });
  await b.close(); srv.close();
})();
