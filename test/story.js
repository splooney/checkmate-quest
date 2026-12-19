// The masked rival story: three White Knight duels (forced on arrival), the unmasking after the third, Pip at the castle gate.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad/';
(async () => {
  await new Promise((r) => srv.listen(8776, r));
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => { try { localStorage.setItem('cq-board', '2d'); } catch (e) {} });
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route(/fonts\./, (r) => r.abort());
  const key = async (k) => { await p.keyboard.down(k); await p.waitForTimeout(k.startsWith('Arrow') ? 200 : 60); await p.keyboard.up(k); await p.waitForTimeout(100); };
  const start = async (save) => { await p.goto('about:blank'); await p.goto('http://localhost:8776/'); await p.evaluate((s) => localStorage.setItem('cq-save', JSON.stringify(s)), save);
    await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(500); };
  const inBattle = () => p.locator('#battle').isVisible();
  const pressUntilBattle = async () => { for (let i = 0; i < 80 && !(await inBattle()); i++) { await key('KeyZ'); await p.waitForTimeout(80); } await p.waitForTimeout(2800); };
  const pressUntilWalk = async () => { for (let i = 0; i < 120; i++) { if (i > 3 && (await p.evaluate(() => window.__cq.mode)) === 'walk') break; await key('KeyZ'); await p.waitForTimeout(80); } await p.waitForTimeout(500); };
  const res = {}; const DIRKEY = { woods: 'ArrowRight', harbor: 'ArrowUp', frost: 'ArrowLeft' };
  const base = { dir: 'down', joey: 1, diff: 'beginner', crowns: 0, flags: { 'gift:mom': 1 } };
  // each map: arriving triggers the White Knight; winning moves on
  for (const [map, x, y, id, tune] of [['woods', 1, 10, 'wk1', 'boss'], ['harbor', 14, 15, 'wk2', 'boss'], ['frost', 24, 14, 'wk3', 'boss']]) {
    await start(Object.assign({}, base, { map, x, y, flags: Object.assign({ 't:wk1': id === 'wk3' ? 1 : 0, 't:wk2': id === 'wk3' ? 1 : 0 }, base.flags) }));
    if (map !== 'woods') { await key(DIRKEY[map]); await key(DIRKEY[map]); } // the woods knight must start the duel on arrival alone
    await pressUntilBattle();
    const info = await p.evaluate(() => ({ name: window.__cq.battle && window.__cq.battle.def.name, wk: window.__cq.battle && window.__cq.battle.def.wk, music: window.__cq.music }));
    if (id === 'wk1') await p.screenshot({ path: O + 'story-wk1.png' });
    await p.evaluate(() => window.__cq._end('win'));
    await pressUntilWalk();
    const after = await p.evaluate(() => ({ flags: window.__cq.state.flags, items: window.__cq.state.items, npcs: window.__cq.npcNames }));
    res[id] = { name: info.name, music: info.music, beaten: after.flags['t:' + id], reveal: after.flags.wk_reveal || 0, scroll: after.items.scroll };
    if (id === 'wk3') await p.screenshot({ path: O + 'story-after-reveal.png' });
  }
  // the castle: Pip waits at the gate once the mask is off
  await start(Object.assign({}, base, { map: 'castle', x: 10, y: 13, crowns: 3, flags: Object.assign({ wk_reveal: 1, 't:wk1': 1, 't:wk2': 1, 't:wk3': 1 }, base.flags) }));
  await p.waitForTimeout(500); await p.screenshot({ path: O + 'story-castle.png' });
  res.castle = await p.evaluate(() => ({ pip: (window.__cq.npcNames || []).includes('Pip') }));
  console.log(JSON.stringify(res)); console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no errors');
  await b.close(); srv.close();
})();
