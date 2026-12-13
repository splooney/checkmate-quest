// Trophy room + Joey's costumes: retroactive costume grant, wardrobe, trophy pedestals, records board.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad/';
(async () => {
  await new Promise((r) => srv.listen(8771, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 420, height: 860 } }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8771/'); await p.waitForTimeout(300);
  await p.evaluate(() => localStorage.setItem('cq-save', JSON.stringify({ map: 'home', x: 7, y: 4, dir: 'right', joey: 1, coins: 10, crowns: 1, elo: 640, joeyElo: 520,
    items: { owl: 0, scroll: 0 }, flags: { 't:elder': 1, 't:ginger': 1, 't:sardine': 1, 't:thornwick': 1, 'gift:mom': 1 }, trophies: { elder: { elo: 400, diff: 'beginner' } }, wins: 4, losses: 1 })));
  await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(600);
  const st = () => p.evaluate(() => ({ mode: window.__cq.mode, map: window.__cq.map, c: window.__cq.state.costumes, on: window.__cq.state.costume, txt: document.querySelector('#dlg').classList.contains('hide') ? '' : document.querySelector('#dlgText').textContent }));
  console.log('retro costumes:', JSON.stringify((await st()).c));
  const Z = async () => { await p.keyboard.press('KeyZ'); await p.waitForTimeout(160); };
  const texts = []; const drain = async () => { for (let i = 0; i < 30; i++) { const s = await st(); if (s.mode === 'walk' && i > 1) break; if (s.txt && texts[texts.length - 1] !== s.txt) texts.push(s.txt); await Z(); } };
  await p.evaluate(() => window.__cq.tapTile(9, 4));
  for (let i = 0; i < 40 && (await st()).map !== 'trophy'; i++) await p.waitForTimeout(150);
  await p.waitForTimeout(800); console.log('map:', (await st()).map);
  await p.screenshot({ path: O + 'tr1.png' });
  const use = async (x, y) => { await p.evaluate(([x, y]) => window.__cq.tapTile(x, y), [x, y]); for (let i = 0; i < 40 && (await st()).mode === 'walk'; i++) await p.waitForTimeout(150); };
  await use(2, 1); await drain(); await use(4, 1); await drain(); await use(7, 1); await drain(); await use(10, 1); await drain();
  await use(1, 5); await drain();
  console.log(texts.join('\n'));
  // wardrobe: pick 2nd owned costume (sailor)
  await use(10, 5); await p.waitForTimeout(300);
  console.log('wardrobe:', (await st()).txt, '|', await p.locator('#menu .it').allTextContents());
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(100); await Z(); await drain();
  console.log('wearing:', (await st()).on);
  await p.evaluate(() => window.__cq.tapTile(6, 3)); await p.waitForTimeout(2500);
  await p.screenshot({ path: O + 'tr2.png' });
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('cq-save')));
  console.log('saved costume:', sv.costume, '| errors:', errs.join('\n') || 'none');
  // win a cat battle: Lord Mittens' crown gets awarded and put on
  await p.goto('about:blank'); await p.goto('http://localhost:8771/'); await p.waitForTimeout(300);
  await p.evaluate(() => localStorage.setItem('cq-save', JSON.stringify({ map: 'castle', x: 17, y: 12, dir: 'right', joey: 1, coins: 0, crowns: 3, elo: 900, joeyElo: 800, flags: {}, costumes: ['bandana'], costume: 'bandana' })));
  await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(600);
  await use(18, 12); texts.length = 0;
  for (let i = 0; i < 20 && !(await p.locator('#battle').isVisible()); i++) { const s = await st(); if (s.txt) texts.push(s.txt); await Z(); }
  await p.waitForTimeout(1500); await p.screenshot({ path: O + 'tr3.png' });
  await p.evaluate(() => window.__cq._end('win')); await p.waitForTimeout(700); await p.click('#banner button'); await p.waitForTimeout(900);
  for (let i = 0; i < 25; i++) { const s = await st(); if (s.mode === 'walk' && i > 2) break; if (s.txt && texts[texts.length - 1] !== s.txt) texts.push(s.txt); await Z(); await p.waitForTimeout(100); }
  console.log(texts.filter((t) => /costume|wears|Crown/.test(t)).join('\n'));
  console.log('after win:', JSON.stringify(await st()), '| errors:', errs.join('\n') || 'none');
  await b.close(); srv.close();
})();
