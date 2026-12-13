const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise((r) => srv.listen(8765, r));
  const b = await chromium.launch(); const errs = [];
  const vp = process.argv[2] === 'phone' ? { width: 390, height: 780 } : { width: 1200, height: 800 };
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await p.goto('http://localhost:8765/');
  await p.waitForTimeout(600); const out = process.argv[3] || '/tmp/claude-0/s/306603855725/scratchpad';
  await p.screenshot({ path: out + '/s1-title.png' });
  await p.click('#tNew'); await p.waitForTimeout(500);
  await p.screenshot({ path: out + '/s1b-difficulty.png' });
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(100); await p.keyboard.press('KeyZ'); await p.waitForTimeout(800); // Beginner
  const key = async (k, n = 1, d = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.down(k); await p.waitForTimeout(d); await p.keyboard.up(k); await p.waitForTimeout(40); } };
  const busy = () => p.evaluate(() => window.__cq.mode !== 'walk');
  const drain = async () => { for (let i = 0; i < 60; i++) { if (i > 2 && !(await busy())) break; if (await p.locator('#battle').isVisible()) break; await key('KeyZ', 1, 60); await p.waitForTimeout(120); } };
  const walkTalk = async (x, y) => { await p.evaluate(([x, y]) => window.__cq.tapTile(x, y), [x, y]);
    for (let i = 0; i < 40 && !(await busy()); i++) await p.waitForTimeout(150); };
  await drain(); // mom's wake-up line
  await p.screenshot({ path: out + '/s2-home.png' });
  await walkTalk(6, 2); await p.waitForTimeout(300); await p.screenshot({ path: out + '/s3-mom.png' });
  await drain();
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('cq-save') || 'null'));
  console.log('save after mom:', st && st.items, st && st.coins);
  await p.evaluate(() => window.__cq.tapTile(4, 6));
  for (let i = 0; i < 40 && (await p.evaluate(() => window.__cq.map)) === 'home'; i++) await p.waitForTimeout(150);
  await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/s4-village.png' });
  await walkTalk(12, 1); await drain();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '/s5-battle.png' });
  const box = await p.locator('#board').boundingBox();
  const sq = (s) => { const f = s.charCodeAt(0) - 97, r = +s[1] - 1; const u = box.width / 136; return [box.x + (4 + f * 16 + 8) * u, box.y + (4 + (7 - r) * 16 + 8) * u]; };
  const mv = async (a, b2) => { await p.mouse.click(...sq(a)); await p.waitForTimeout(150); await p.mouse.click(...sq(b2)); await p.waitForTimeout(1800); };
  // scholar's mate attempt vs skill 0
  await mv('e2', 'e4'); await mv('f1', 'c4'); await mv('d1', 'h5');
  await p.screenshot({ path: out + '/s6-battle-mid.png' });
  await mv('h5', 'f7');
  for (const t of ['g1f3','b1c3','d2d4','c1g5','e1g1']) { if (await p.locator('#banner').isVisible()) break; await mv(t.slice(0,2), t.slice(2)); }
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + '/s7-battle-end.png' });
  console.log('opponent:', await p.locator('#oppName').textContent(), '| me:', await p.locator('#meName').textContent());
  console.log('moves:', await p.locator('#moves').textContent(), '| banner:', await p.locator('#banner').isVisible() && await p.locator('#banner').textContent());
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close(); srv.close();
})();
