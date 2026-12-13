// Opponent gimmicks: each one triggers (forced), shows in the log, and changes the board as described.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad/';
(async () => {
  await new Promise((r) => srv.listen(8772, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} }); // these tests tap the flat board
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route(/fonts\./, (r) => r.abort());
  const start = async (map, diff) => { await p.goto('about:blank'); await p.goto('http://localhost:8772/');
    await p.evaluate(([map, diff]) => localStorage.setItem('cq-save', JSON.stringify({ map, x: 5, y: 5, dir: 'down', joey: 1, diff, flags: { 'gift:mom': 1 } })), [map, diff]);
    await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(500); };
  const box = async () => p.locator('#board').boundingBox();
  const click = async (s) => { const bb = await box(); const f = s.charCodeAt(0) - 97, r = +s[1] - 1, u = bb.width / 136; await p.mouse.click(bb.x + (4 + f * 16 + 8) * u, bb.y + (4 + (7 - r) * 16 + 8) * u); await p.waitForTimeout(150); };
  const mv = async (a, c) => { await click(a); await click(c); };
  const waitMyTurn = async () => { for (let i = 0; i < 60; i++) { const ok = await p.evaluate(() => { const B = window.__cq.battle; return B && !B.busy && B.game.turn() === B.pc; }); if (ok) return; await p.waitForTimeout(150); } };
  const logText = () => p.locator('#logLines').textContent();
  const result = {};
  for (const [id, map, name] of [['brine', 'harbor', 'Cannon Shot'], ['glacia', 'frost', 'Deep Freeze'], ['nettle', 'woods', 'Witch Fog'], ['thornwick', 'woods', 'Bramble Snare'], ['mittens', 'castle', 'Royal Pounce']]) {
    await start(map, 'expert');
    await p.evaluate((id) => window.__cq._battle(id), id); await p.waitForTimeout(2600);
    const before = await p.evaluate(() => window.__cq.battle.game.fen());
    await p.evaluate(() => window.__cq._gim());
    await mv('e2', 'e4'); await waitMyTurn(); await p.waitForTimeout(400);
    const st = await p.evaluate(() => { const B = window.__cq.battle; return { locks: B.gim.locks.map((l) => l.sq + ':' + l.turns), fog: B.gim.fog, left: B.gim.left, white: B.game.board().filter((x) => x && x.color === 'w').length }; });
    const lg = await logText();
    result[id] = { fired: lg.includes(name), ...st };
    await p.screenshot({ path: O + 'g-' + id + '.png' });
    // a locked piece must have no legal targets
    if (st.locks.length) { const sq = st.locks[0].split(':')[0]; await click(sq); result[id].lockedTargets = await p.evaluate(() => window.__cq.battle.targets.length); await click(sq); }
  }
  // decree: Vorlund takes back a capture of his knight
  await start('castle', 'expert');
  await p.evaluate(() => window.__cq._battle('vorlund', 'rnbqkb1r/pppppppp/5n2/8/8/3P4/PPP1PPPP/RNBQKBNR b KQkq - 0 2', 'f6e4')); await p.waitForTimeout(2800);
  await p.evaluate(() => window.__cq._gim());
  await mv('d3', 'e4'); await waitMyTurn(); await p.waitForTimeout(400);
  result.vorlund = { fired: (await logText()).includes('Royal Decree'), knightBack: await p.evaluate(() => window.__cq.battle.game.board().filter((x) => x && x.color === 'b' && x.type === 'n').length), moves: await p.locator('#moves').textContent() };
  await p.screenshot({ path: O + 'g-vorlund.png' });
  // beginner: no gimmicks
  await start('harbor', 'beginner');
  await p.evaluate(() => window.__cq._battle('brine')); await p.waitForTimeout(2600);
  result.beginner = { left: await p.evaluate(() => window.__cq.battle.gim.left) };
  console.log(JSON.stringify(result, null, 1));
  console.log('errors:', errs.join('\n') || 'none');
  await b.close(); srv.close();
})();
