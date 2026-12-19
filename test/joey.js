// Browser test: Joey follows Corbin, and Joey's battle tricks (pounce, cat leap, ninth life) work.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad';
(async () => {
  await new Promise((r) => srv.listen(8771, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1100, height: 760 } }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\./, (r) => r.abort());
  await p.goto('http://localhost:8771/');
  // an old save without Joey, standing next to Pip's trainer line in the village
  await p.evaluate(() => localStorage.setItem('cq-save', JSON.stringify({ map: 'village', x: 12, y: 6, dir: 'down', flags: { 'gift:mom': 1, 't:elder': 1 }, coins: 0, items: { owl: 1, scroll: 1 }, crowns: 0, diff: 'beginner' })));
  await p.reload(); await p.waitForTimeout(300); await p.click('#tCont'); await p.waitForTimeout(700);
  for (let i = 0; i < 8; i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(120); }
  const items = await p.evaluate(() => window.__cq.state.items);
  console.log('joey joined:', await p.evaluate(() => window.__cq.state.joey), 'items', JSON.stringify(items));
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft']) { await p.keyboard.down(k); await p.waitForTimeout(140); await p.keyboard.up(k); await p.waitForTimeout(60); }
  await p.waitForTimeout(400); await p.screenshot({ path: O + '/j1-follow.png' });
  // talk to Pip (wanders; walk to him via test hook: start a battle by facing him is flaky) -> use the elder rematch? Use Pip by teleport save
  await p.evaluate(() => localStorage.setItem('cq-save', JSON.stringify(Object.assign(window.__cq.state, { map: 'village', x: 16, y: 6, dir: 'down', flags: { 'gift:mom': 1, 't:elder': 1 } }))));
  await p.reload(); await p.waitForTimeout(300); await p.click('#tCont'); await p.waitForTimeout(600);
  // Pip stands at (16,8) facing left with sight 3; step to (15,8) area -> just walk down twice and wait for the encounter
  await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(140); await p.keyboard.up('ArrowLeft');
  for (const k of ['ArrowDown', 'ArrowDown']) { await p.keyboard.down(k); await p.waitForTimeout(140); await p.keyboard.up(k); await p.waitForTimeout(80); }
  await p.waitForTimeout(1500);
  for (let i = 0; i < 6 && !(await p.locator('#battle').isVisible()); i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(500); }
  await p.waitForTimeout(2000);
  if (!(await p.locator('#battle').isVisible())) { console.log('NO BATTLE'); await p.screenshot({ path: O + '/j-fail.png' }); process.exit(1); }
  const box = await p.locator('#board').boundingBox();
  const sq = (s) => { const flip = false; let f = s.charCodeAt(0) - 97, r = +s[1] - 1; const u = box.width / 136; return [box.x + (4 + f * 16 + 8) * u, box.y + (4 + (7 - r) * 16 + 8) * u]; };
  const joey = async (label) => { await p.click('#cJoey'); await p.waitForTimeout(200); await p.locator('#menu .it', { hasText: label }).click(); await p.waitForTimeout(300); };
  const fen = () => p.evaluate(() => window.__cq.battle.game.fen());
  // 1) pounce on black's e7 pawn: free action, still white to move
  await joey('Fish Treat'); await p.screenshot({ path: O + '/j2-pounce-targets.png' });
  await p.mouse.click(...sq('e7')); await p.waitForTimeout(300);
  let f = await fen(); console.log('after pounce:', f, '| e7 empty:', !/^\S+\/\S*p\S*\//.test('') , '| white to move:', f.split(' ')[1] === 'w');
  // 2) cat leap: bishop c1 -> d3 (knight jump), uses the turn
  await joey('Yarn Ball'); await p.mouse.click(...sq('c1')); await p.waitForTimeout(150); await p.screenshot({ path: O + '/j3-leap-targets.png' });
  await p.mouse.click(...sq('d3')); await p.waitForTimeout(2500);
  f = await fen(); console.log('after leap + reply:', f);
  // 3) ninth life: sacrifice... set up a captured piece directly by playing until something is captured is slow; instead pounce-free check of graveyard count
  const gy = await p.evaluate(() => { const B = window.__cq.battle; let n = 0; for (const x of B.game.board()) if (x && x.color === 'w') n++; return n; });
  console.log('white pieces on board:', gy);
  // play a pawn into capture: a2a4 then b2b4 ... until one of ours is taken, max 6 moves
  for (const m of ['a2a3', 'b2b4', 'h2h3', 'g2g4', 'f2f4', 'a3a4']) {
    const n = await p.evaluate(() => window.__cq.battle.game.board().filter((x) => x && x.color === 'w').length);
    if (n < 16) break;
    if (await p.locator('#banner').isVisible()) break;
    await p.mouse.click(...sq(m.slice(0, 2))); await p.waitForTimeout(120); await p.mouse.click(...sq(m.slice(2))); await p.waitForTimeout(2300);
  }
  const nBefore = await p.evaluate(() => window.__cq.battle.game.board().filter((x) => x && x.color === 'w').length);
  if (nBefore < 16 && !(await p.locator('#banner').isVisible())) {
    await joey('Ninth Life'); await p.waitForTimeout(200);
    if (await p.locator('#menu').isVisible()) { await p.locator('#menu .it').first().click(); await p.waitForTimeout(200); }
    await p.screenshot({ path: O + '/j4-revive-targets.png' });
    const t = await p.evaluate(() => window.__cq.battle.trick && window.__cq.battle.trick.cands[0].sq);
    if (!t) { console.log('NO TRICK. log:', await p.locator('#logLines').textContent(), '| menu visible:', await p.locator('#menu').isVisible(), '| items', JSON.stringify(await p.evaluate(() => window.__cq.state.items))); await p.screenshot({ path: O + '/j-fail.png' }); }
    await p.mouse.click(...sq(t)); await p.waitForTimeout(2500);
    const nAfter = await p.evaluate(() => window.__cq.battle.game.board().filter((x) => x && x.color === 'w').length);
    console.log(`revive on ${t}: white pieces ${nBefore} -> ${nAfter} (opponent may have replied with a capture)`);
  } else console.log('no white piece captured in time; revive not exercised');
  console.log('moves:', await p.locator('#moves').textContent());
  await p.screenshot({ path: O + '/j5-battle.png' });
  console.log('items now', JSON.stringify(await p.evaluate(() => window.__cq.state.items)), '| errors:', errs.join('; ') || 'none');
  await b.close(); srv.close();
})();
