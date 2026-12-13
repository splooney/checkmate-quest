// 3D battle board: loads, renders, and taps on the 3D view pick the right squares. Also checks the 2D fallback setting.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = path.join(root, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); });
const O = process.argv[2] || '/tmp/claude-0/s/306603855725/scratchpad/';
(async () => {
  await new Promise((r) => srv.listen(8774, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const errs = [];
  const res = {};
  for (const [vw, vh, tag] of [[390, 844, 'phone'], [1180, 760, 'wide']]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh } });
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.route(/fonts\./, (r) => r.abort());
    const start = async (map, board) => { await p.goto('about:blank'); await p.goto('http://localhost:8774/');
      await p.evaluate(([map, board]) => { localStorage.setItem('cq-save', JSON.stringify({ map, x: 5, y: 5, dir: 'down', joey: 1, diff: 'expert', flags: { 'gift:mom': 1 } })); if (board) localStorage.setItem('cq-board', board); else localStorage.removeItem('cq-board'); }, [map, board]);
      await p.reload(); await p.waitForTimeout(400); await p.click('#tCont'); await p.waitForTimeout(600); };
    const tap = async (sq) => { const [x, y] = await p.evaluate((s) => window.__cq.sq3d(s), sq); await p.mouse.click(x, y); await p.waitForTimeout(150); };
    const waitMyTurn = async () => { for (let i = 0; i < 80; i++) { const ok = await p.evaluate(() => { const B = window.__cq.battle; return B && !B.busy && !B.anim && B.game.turn() === B.pc; }); if (ok) return; await p.waitForTimeout(150); } };
    for (const [id, map] of tag === 'phone' ? [['brine', 'harbor'], ['glacia', 'frost'], ['nettle', 'woods'], ['vorlund', 'castle']] : [['thornwick', 'woods']]) {
      await start(map);
      await p.evaluate((id) => window.__cq._battle(id), id); await p.waitForTimeout(2800);
      const on = await p.evaluate(() => window.__cq.on3D);
      await p.screenshot({ path: O + `3d-${tag}-${id}-intro.png` });
      await waitMyTurn();
      const pc = await p.evaluate(() => window.__cq.battle.pc);
      const [a, c] = pc === 'w' ? ['e2', 'e4'] : ['e7', 'e5'];
      await p.evaluate(() => window.__cq._gim());
      await tap(a); const sel = await p.evaluate(() => window.__cq.battle.sel);
      await tap(c); await p.waitForTimeout(300);
      const moved = await p.evaluate((c) => !!window.__cq.battle.game.get(c), c);
      await waitMyTurn(); await p.waitForTimeout(700);
      await p.screenshot({ path: O + `3d-${tag}-${id}.png` });
      res[tag + ':' + id] = { on, sel, moved };
    }
    if (tag === 'phone') { // capture shatter + win confetti
      await start('village');
      await p.evaluate(() => window.__cq._battle('brine')); await p.waitForTimeout(2800); await waitMyTurn();
      await p.evaluate(() => { window.__cq._burst('e4'); window.__cq._end('win'); }); await p.waitForTimeout(500);
      await p.screenshot({ path: O + '3d-phone-win.png' });
      // 2D setting keeps the flat board
      await start('village', '2d');
      await p.evaluate(() => window.__cq._battle('brine')); await p.waitForTimeout(2800);
      res.flat = await p.evaluate(() => ({ on3D: window.__cq.on3D, three: !!window.THREE }));
    }
    await p.close();
  }
  console.log(JSON.stringify(res)); console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no errors');
  await b.close(); srv.close();
})();
