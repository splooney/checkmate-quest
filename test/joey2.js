// Browser test: "Tag in Joey" plays 3 moves; a rival cat battle has Joey as the player.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad';
(async () => {
  await new Promise((r) => srv.listen(8772, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1100, height: 760 } }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8772/');
  const base = { flags: { 'gift:mom': 1, 't:elder': 1 }, coins: 0, items: { owl: 1, scroll: 1, fish: 1, yarn: 1, life: 1 }, crowns: 0, diff: 'beginner', joey: 1 };
  const start = async (st) => { await p.goto('about:blank'); await p.goto('http://localhost:8772/'); await p.evaluate((st) => localStorage.setItem('cq-save', JSON.stringify(st)), st); await p.reload(); await p.waitForTimeout(300); await p.click('#tCont'); await p.waitForTimeout(600); };
  // 1) Ginger: stand at (21,14) facing right, talk
  await start({ ...base, map: 'village', x: 21, y: 14, dir: 'right' });
  await p.keyboard.press('KeyZ'); await p.waitForTimeout(300);
  for (let i = 0; i < 8 && !(await p.locator('#battle').isVisible()); i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(400); }
  await p.waitForTimeout(1800);
  console.log('cat battle me:', await p.locator('#meName').textContent(), '| opp:', await p.locator('#oppName').textContent(), '| joeyPort hidden:', await p.locator('#joeyPort').isHidden());
  // 2) Tag in Joey in this battle should be disabled; check menu
  await p.click('#cJoey'); await p.waitForTimeout(200);
  console.log('tag option disabled in cat battle:', await p.locator('#menu .it', { hasText: 'Tag in Joey' }).isDisabled());
  await p.keyboard.press('KeyX'); await p.waitForTimeout(200);
  await p.screenshot({ path: O + '/k1-catbattle.png' });
  // resign to leave
  await p.click('#cRes'); await p.waitForTimeout(200); await p.keyboard.press('KeyZ'); await p.waitForTimeout(600);
  await p.locator('#banner button').click(); await p.waitForTimeout(800);
  for (let i = 0; i < 6; i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(250); }
  console.log('joey rating after loss:', await p.evaluate(() => window.__cq.state.joeyElo), '| kit rating:', await p.evaluate(() => window.__cq.state.elo));
  // 3) Tag in Joey vs Squire Edda (field 20,13 facing left): stand at (19,13) facing right and talk
  await start({ ...base, map: 'field', x: 19, y: 13, dir: 'right' });
  await p.keyboard.press('KeyZ'); await p.waitForTimeout(300);
  for (let i = 0; i < 8 && !(await p.locator('#battle').isVisible()); i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(400); }
  await p.waitForTimeout(1800);
  if (!(await p.locator('#battle').isVisible())) { await p.screenshot({ path: O + '/k-fail.png' }); console.log('state', JSON.stringify(await p.evaluate(() => ({ s: window.__cq.state.map, x: window.__cq.state.x })))); }
  await p.click('#cJoey'); await p.waitForTimeout(200); await p.locator('#menu .it', { hasText: 'Tag in Joey' }).click();
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(500); const n = await p.evaluate(() => window.__cq.battle && window.__cq.battle.joeyAuto); if (n === 0 && !(await p.evaluate(() => window.__cq.battle.busy))) break; }
  console.log('after tag-in moves:', await p.locator('#moves').textContent());
  console.log('log:', (await p.locator('#logLines').textContent()).slice(0, 200));
  await p.screenshot({ path: O + '/k2-tagin.png' });
  console.log('errors:', errs.join('; ') || 'none');
  await b.close(); srv.close();
})();
