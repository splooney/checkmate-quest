/* Checkmate Quest: game engine (overworld, dialogs, chess battles). */
{
const $ = (s) => document.querySelector(s);
const TS = 16;
const SP = window.SPRITES || { palette: {}, tiles: {}, chars: {}, pieces: {}, portraits: {}, ui: {} };
const WD = window.WORLD;
const AU = window.AUDIO || { unlock() {}, music() {}, sfx() {}, setMuted() {}, muted: false };
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// ---------- sprites ----------
const sprCache = new Map();
function spr(rows, key) {
  if (key && sprCache.has(key)) return sprCache.get(key);
  const c = document.createElement('canvas');
  if (!rows || !rows.length) {
    c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#f0f'; x.fillRect(4, 4, 8, 8);
    if (key) sprCache.set(key, c); return c;
  }
  const h = rows.length, w = rows[0].length; c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ch = rows[j][i]; if (ch === '.' || ch === undefined) continue;
    const hex = SP.palette[ch]; if (!hex) continue;
    const n = parseInt(hex.slice(1, 7), 16), o = (j * w + i) * 4;
    img.data[o] = n >> 16; img.data[o + 1] = (n >> 8) & 255; img.data[o + 2] = n & 255; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  if (key) sprCache.set(key, c);
  return c;
}
const tileImg = (n) => spr(SP.tiles[n], 't:' + n);
// object tiles (chest, statue, sign) are drawn on grass: cut the grass out so they sit on any floor
function objImg(n) {
  const k = 'o:' + n; if (sprCache.has(k)) return sprCache.get(k);
  const src = SP.tiles[n], bg = SP.tiles.grass;
  const rows = src && bg ? src.map((r, j) => [...r].map((ch, i) => (ch === bg[j][i] ? '.' : ch)).join('')) : src;
  return spr(rows, k);
}
const pieceImg = (k) => spr(SP.pieces[k], 'p:' + k);
const pieceShadow = (k) => spr(SP.pieces[k] && SP.pieces[k].map((r) => r.replace(/[^.]/g, 'k')), 'ps:' + k);
const portImg = (n) => spr(SP.portraits[n] || SP.portraits.pawn_grunt, 'P:' + n);
const uiImg = (n) => spr(SP.ui[n], 'u:' + n);
function charImg(name, dir, f) {
  const ch = SP.chars[name] || SP.chars.villager || SP.chars.hero;
  const fr = ch && ch[dir] ? ch[dir][f] || ch[dir][0] : null;
  return spr(fr, 'c:' + name + dir + f);
}
// Joey's costume layers (drawn on top of his sprite / portrait)
function costumeImg(kind, dir, f) {
  const c = S.costume && SP.costumes && SP.costumes[S.costume]; if (!c) return null;
  if (kind === 'portrait') return c.portrait ? spr(c.portrait, 'C:' + S.costume) : null;
  const k = c[kind], fr = k && k[dir] ? k[dir][f] || k[dir][0] : null;
  return fr ? spr(fr, 'c:' + S.costume + kind + dir + f) : null;
}
async function wardrobe() {
  if (!S.joey) { await say('An empty wardrobe, sized for a very fluffy cat.'); return; }
  const ids = Object.keys(WD.COSTUMES);
  if (!S.costumes.length) { await say(["Joey's wardrobe. It is empty for now.", 'Beat the rival cats with Joey to win him costumes: ' + ids.map((k) => `${WD.COSTUMES[k].from} has the ${WD.COSTUMES[k].name}`).join(', ') + '.']); return; }
  const own = ids.filter((k) => S.costumes.includes(k));
  const items = own.map((k) => ({ label: (S.costume === k ? '> ' : '') + WD.COSTUMES[k].name, note: WD.COSTUMES[k].line }))
    .concat([{ label: (S.costume ? '' : '> ') + 'No costume', note: 'Just the floof.' }, { label: 'Close' }]);
  dlg.classList.remove('hide'); dlgText.textContent = `Joey's wardrobe: ${own.length} of ${ids.length} costumes. What should Joey wear?`; dlgMore.classList.add('hide'); dlgName.classList.add('hide');
  const r = await menu(items); dlg.classList.add('hide');
  if (r < 0 || r === items.length - 1) return;
  S.costume = r < own.length ? own[r] : null; save(); joeyHeart = frame + 90; AU.sfx('item');
  await say(S.costume ? `Joey is wearing the ${WD.COSTUMES[S.costume].name}. He looks very pleased with himself.` : 'Joey shakes out his fur. Back to plain floof.');
}
async function recordsBoard() {
  const all = Object.values(WD.MAPS).flatMap((m) => m.npcs || []).filter((n) => n.trainer), beat = all.filter((n) => S.flags['t:' + n.id]);
  const riddles = Object.values(WD.MAPS).flatMap((m) => (m.objs || []).filter((o) => o.type === 'riddle')), solved = riddles.filter((o) => S.flags['r:' + o.id]);
  const cats = all.filter((n) => n.trainer.joey);
  await say([`CORBIN'S RECORDS. Corbin's rating now: ${S.elo}. Best ever: ${Math.max(S.best.elo, S.elo)}.`, `Joey's rating now: ${S.joeyElo}. Best ever: ${Math.max(S.best.joeyElo, S.joeyElo)}.`,
    `Battles won: ${S.wins}. Lost: ${S.losses}. Opponents beaten: ${beat.length} of ${all.length}.`,
    `Crown shards: ${S.crowns} of ${WD.CROWNS_NEEDED}. Rival cats beaten: ${cats.filter((n) => S.flags['t:' + n.id]).length} of ${cats.length}.`,
    `Riddle stones solved: ${solved.length} of ${riddles.length}. Joey's costumes: ${S.costumes.length} of ${Object.keys(WD.COSTUMES).length}. Coins: ${S.coins}.`]);
}
function findDef(id) { for (const m of Object.values(WD.MAPS)) { const d = (m.npcs || []).find((n) => n.id === id); if (d) return d; } return null; }
const urlCache = new Map();
const imgURL = (c, k) => { if (!urlCache.has(k)) urlCache.set(k, c.toDataURL()); return urlCache.get(k); };

// ---------- state ----------
const fresh = () => ({ map: WD.START.map, x: WD.START.x, y: WD.START.y, dir: WD.START.dir, flags: {}, coins: 0,
  items: { owl: 0, scroll: 0, fish: 0, yarn: 0, life: 0 }, crowns: 0, elo: 400, joeyElo: 300, diff: 'intermediate', wins: 0, losses: 0, entry: { map: WD.START.map, x: WD.START.x, y: WD.START.y, dir: 'up' }, done: 0,
  costumes: [], costume: null, trophies: {}, best: { elo: 400, joeyElo: 300 } });
let S = fresh();
const SAVE_KEY = 'cq-save';
const diffOf = () => WD.DIFFICULTY.find((d) => d.key === S.diff) || WD.DIFFICULTY[1];
function effElo(base) { // opponent rating at the chosen difficulty
  if (base == null) return null;
  const d = diffOf(), [b0, b1] = WD.BASE_ELO;
  return Math.round((d.low + (base - b0) / (b1 - b0) * (d.high - d.low)) / 10) * 10;
}
async function chooseDifficulty(text) {
  dlg.classList.remove('hide'); dlgName.classList.add('hide'); dlgMore.classList.add('hide');
  dlgText.textContent = text || 'Choose a difficulty. You can change it any time from the menu.';
  const cur = WD.DIFFICULTY.findIndex((d) => d.key === S.diff);
  const r = await menu(WD.DIFFICULTY.map((d, i) => ({ label: d.name + (i === cur ? ' *' : ''), note: d.note })), { top: true, start: cur });
  dlg.classList.add('hide');
  return r < 0 ? null : WD.DIFFICULTY[r].key;
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
function loadSave() { try { const t = localStorage.getItem(SAVE_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

let mode = 'title';   // title | walk | script | battle
let map = null, npcs = [], P = null, J = null, frame = 0;

// ---------- canvas / scaling ----------
const screen = $('#screen'), cv = $('#scr'), cx = cv.getContext('2d');
let scale = 3, VWpx = 256, VHpx = 208;
function resize() {
  const w = screen.clientWidth, h = screen.clientHeight;
  let s = Math.min(w / (TS * 12), h / (TS * 9));
  s = s >= 3 ? Math.floor(s) : Math.max(1.5, Math.floor(s * 4) / 4);
  scale = s;
  VWpx = Math.ceil(w / s); VHpx = Math.ceil(h / s);
  cv.width = VWpx; cv.height = VHpx;
  cv.style.width = VWpx * s + 'px'; cv.style.height = VHpx * s + 'px';
  cv.style.left = Math.floor((w - VWpx * s) / 2) + 'px'; cv.style.top = Math.floor((h - VHpx * s) / 2) + 'px';
  const u = Math.max(1.4, Math.min(3.2, Math.min(w / 300, h / 250)));
  document.documentElement.style.setProperty('--u', u.toFixed(2) + 'px');
  cx.imageSmoothingEnabled = false;
  if (mode === 'battle') layoutBattle();
}
const ro = new ResizeObserver(resize); ro.observe(screen);

// ---------- input ----------
const held = new Set(); let pressed = new Set();
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Space: 'a', KeyJ: 'a', KeyX: 'b', Escape: 'b', KeyK: 'b', Backspace: 'b', Enter: 'start', KeyM: 'start' };
function press(k) { const was = held.has(k); held.add(k); AU.unlock(); if (pressHook) { pressHook(k); return; } if (!was) pressed.add(k); if (mode === 'title') titleHook(k); else if (mode === 'battle') battleKeys(k); }
function release(k) { held.delete(k); }
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault(); if (!e.repeat) press(k);
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) release(k); });
addEventListener('blur', () => held.clear());
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => AU.unlock(), { capture: true });

// press listeners for dialog / menus (promise-based UI)
let pressHook = null;

// ---------- dialog ----------
const dlg = $('#dlg'), dlgText = $('#dlgText'), dlgName = $('#dlgName'), dlgMore = $('#dlgMore');
let typing = null;
function fill(t) { return String(t).replace(/\{coins\}/g, S.coins); }
function say(lines, who) {
  if (!Array.isArray(lines)) lines = [lines];
  lines = lines.filter(Boolean);
  if (!lines.length) return Promise.resolve();
  return new Promise((res) => {
    let i = 0;
    dlg.classList.remove('hide');
    if (who) { dlgName.textContent = who; dlgName.classList.remove('hide'); } else dlgName.classList.add('hide');
    const show = () => {
      const t = fill(lines[i]); let n = 0; dlgText.textContent = ''; dlgMore.classList.add('hide');
      typing = { t, n, done: false };
    };
    show();
    const adv = () => {
      if (!typing) return;
      if (!typing.done) { typing.n = typing.t.length; return; }
      i++;
      if (i >= lines.length) { typing = null; pressHook = null; dlg.classList.add('hide'); res(); return; }
      AU.sfx('select'); show();
    };
    pressHook = (k) => { if (k === 'a' || k === 'b') adv(); };
  });
}
function typeTick() {
  if (!typing || typing.done) return;
  const prev = typing.n; typing.n = Math.min(typing.t.length, typing.n + 1.5);
  if (Math.floor(typing.n) !== Math.floor(prev) && frame % 3 === 0) AU.sfx('blip');
  dlgText.textContent = typing.t.slice(0, Math.floor(typing.n));
  if (typing.n >= typing.t.length) { typing.done = true; dlgMore.classList.remove('hide'); }
}
// menu: items [{label, disabled, note}] -> index or -1
const menuEl = $('#menu');
function menu(items, opt = {}) {
  return new Promise((res) => {
    let sel = opt.start >= 0 ? opt.start : items.findIndex((it) => !it.disabled); if (sel < 0) sel = 0;
    menuEl.innerHTML = '';
    const btns = items.map((it, i) => {
      const b = document.createElement('button'); b.className = 'it'; b.textContent = it.label;
      if (it.disabled) b.disabled = true;
      b.onclick = () => { if (!it.disabled) done(i); };
      b.onpointerenter = () => { if (!it.disabled) { sel = i; draw(); } };
      menuEl.appendChild(b); return b;
    });
    const note = document.createElement('div'); note.className = 'note'; menuEl.appendChild(note);
    const draw = () => { btns.forEach((b, i) => b.classList.toggle('on', i === sel)); note.textContent = items[sel] && items[sel].note || ''; note.classList.toggle('hide', !note.textContent); };
    const done = (i) => { pressHook = prevHook; menuEl.classList.add('hide'); AU.sfx(i < 0 ? 'cancel' : 'select'); res(i); };
    const prevHook = pressHook;
    menuEl.style.top = opt.top ? 'calc(var(--u)*6)' : ''; menuEl.style.bottom = opt.top ? '' : 'calc(var(--u)*64)';
    menuEl.classList.remove('hide'); draw();
    pressHook = (k) => {
      if (k === 'up' || k === 'down') {
        const d = k === 'up' ? -1 : 1;
        for (let n = 1; n <= items.length; n++) { const j = (sel + d * n + items.length * 9) % items.length; if (!items[j].disabled) { sel = j; break; } }
        AU.sfx('blip'); draw();
      } else if (k === 'a') done(sel); else if (k === 'b' || k === 'start') done(opt.noCancel ? sel : -1);
    };
  });
}
async function ask(text, who, opts = ['Yes', 'No']) {
  dlg.classList.remove('hide'); dlgText.textContent = fill(text); dlgMore.classList.add('hide');
  if (who) { dlgName.textContent = who; dlgName.classList.remove('hide'); } else dlgName.classList.add('hide');
  const r = await menu(opts.map((l) => ({ label: l })));
  dlg.classList.add('hide');
  return r < 0 ? opts.length - 1 : r;
}
const waitF = (n) => new Promise((r) => { const end = frame + n; waiters.push({ end, r }); });
let waiters = [];
const fadeEl = $('#fade');
const fade = (on, white) => new Promise((r) => { fadeEl.classList.toggle('white', !!white); fadeEl.style.opacity = on ? 1 : 0; setTimeout(r, 260); });

// ---------- map ----------
function tileAt(m, x, y) { const r = m.rows[y]; return r ? r[x] : undefined; }
function solidTile(x, y) {
  const c = tileAt(map, x, y); if (c === undefined) return true;
  const L = WD.LEGEND[c]; if (!L || L[1]) return true;
  return (map.objs || []).some((o) => o.x === x && o.y === y);
}
function npcAt(x, y, except) { return npcs.find((n) => n !== except && !n.hidden && ((n.x === x && n.y === y) || (n.moving && n.tx === x && n.ty === y))); }
function free(x, y, who) {
  if (solidTile(x, y)) return false;
  if (npcAt(x, y, who)) return false;
  if (who !== P && P && ((P.x === x && P.y === y) || (P.moving && P.tx === x && P.ty === y))) return false;
  return true;
}
const beaten = (d) => !!S.flags['t:' + d.id];
const moved = (d) => (d.trainer && beaten(d)) || (d.gate && S.flags['g:' + d.id]);
function loadMap(id, x, y, dir) {
  map = WD.MAPS[id]; S.map = id; amb = [];
  P = { x, y, px: x * TS, py: y * TS, dir: dir || 'down', moving: false, f: 0, sprite: 'hero' };
  J = S.joey ? { x, y, px: x * TS, py: y * TS, dir: dir || 'down', moving: false, f: 0, sprite: 'joey', joey: 1 } : null;
  npcs = (map.npcs || []).filter((d) => (!d.showIf || S.flags[d.showIf]) && !(d.hideIf && S.flags[d.hideIf] && !(d.backAfterEnd && S.done)) && !(S.flags.wk_reveal && d.sprite === 'white_knight')).map((d) => {
    const pos = d.after && moved(d) ? d.after : d;
    return { d, x: pos.x, y: pos.y, hx: pos.x, hy: pos.y, px: pos.x * TS, py: pos.y * TS, dir: moved(d) ? 'down' : d.dir, moving: false, f: 0, sprite: d.sprite,
      timer: 60 + Math.random() * 120 | 0, talkI: 0 };
  });
  AU.music(musicFor(map));
  showArea(map.name);
  updHud();
  // the masked rival waits at the entrance, so the duel starts on arrival without needing a first step
  if (npcs.some((n) => n.d.trainer && n.d.trainer.wk && !beaten(n.d))) setTimeout(() => { if (mode === 'walk') checkSight(); }, 900);
}
let areaT = null;
function showArea(name) {
  const a = $('#area'); a.textContent = name; a.classList.remove('hide'); a.style.opacity = 1;
  clearTimeout(areaT); areaT = setTimeout(() => { a.style.opacity = 0; setTimeout(() => a.classList.add('hide'), 600); }, 1800);
}
function setKeys() {
  const k = $('#keys');
  k.textContent = mode === 'title' ? 'Tip: tap New game to start. Your progress saves in this browser.' : mode === 'battle' ? 'Tap a piece, then the square to move it to. The Joey button opens his tricks.' : 'Tap where to walk. Tap people, signs and chests to use them. Tap to continue text. Keyboard works too.';
}
function updHud() {
  setKeys();
  const h = $('#hud'); h.classList.toggle('hide', mode === 'title'); $('#menuBtn').classList.toggle('hide', mode === 'title');
  $('#hudCrown').innerHTML = `<img alt="" src="${imgURL(uiImg('crown'), 'crown')}">${S.crowns}/${WD.CROWNS_NEEDED}`;
  $('#hudElo').textContent = `Corbin ${S.elo}` + (S.joey ? `  Joey ${S.joeyElo}` : '');
  $('#hudCoin').innerHTML = `<img alt="" src="${imgURL(uiImg('coin'), 'coin')}">${S.coins}`;
}

// ---------- movement ----------
const SPEED = 2;
function startStep(e, dir) {
  e.dir = dir; const [dx, dy] = DIRS[dir];
  const nx = e.x + dx, ny = e.y + dy;
  if (!free(nx, ny, e)) return false;
  e.moving = true; e.tx = nx; e.ty = ny; e.f ^= 1;
  if (e === P && e.f) dustAt(e);
  if (e === P && J && !J.moving && (J.x !== e.x || J.y !== e.y || true)) { // Joey trots to where Corbin just was
    if (J.x !== e.x || J.y !== e.y) { J.dir = e.x > J.x ? 'right' : e.x < J.x ? 'left' : e.y > J.y ? 'down' : 'up'; J.tx = e.x; J.ty = e.y; J.moving = true; }
  }
  return true;
}
function stepUpdate(e) {
  if (!e.moving) return false;
  const gx = e.tx * TS, gy = e.ty * TS;
  e.px += Math.sign(gx - e.px) * Math.min(SPEED, Math.abs(gx - e.px));
  e.py += Math.sign(gy - e.py) * Math.min(SPEED, Math.abs(gy - e.py));
  if (e.px === gx && e.py === gy) { e.x = e.tx; e.y = e.ty; e.moving = false; return true; }
  return false;
}
let bumpCd = 0;
function walkUpdate() {
  if (P.moving) {
    if (stepUpdate(P)) arrived();
    return;
  }
  if (pressed.has('start')) { P.path = null; openMenu(); return; }
  if (pressed.has('a')) { P.path = null; interact(); return; }
  if (P.path) { followPath(); return; }
  const dir = ['up', 'down', 'left', 'right'].find((d) => held.has(d));
  if (dir) {
    if (!startStep(P, dir)) { P.dir = dir; if (bumpCd <= 0) { AU.sfx('bump'); bumpCd = 18; } }
  }
}
function arrived() {
  if (P.path && !P.path.length && !P.goal) P.path = null;
  const w = map.warps.find((q) => q.x === P.x && q.y === P.y);
  if (w) { warp(w); return; }
  checkSight();
}
async function warp(w) {
  mode = 'script';
  const target = WD.MAPS[w.to];
  AU.sfx(w.to === 'castle' || map.rows.length < 9 || target.rows.length < 9 ? 'door' : 'stairs');
  await fade(true);
  loadMap(w.to, w.tx, w.ty, w.dir);
  if (!WD.MAPS[w.to].rows.every((r) => r.length <= 10)) S.entry = { map: w.to, x: w.tx, y: w.ty, dir: w.dir };
  S.x = P.x; S.y = P.y; S.dir = P.dir; save();
  render();
  await fade(false);
  mode = 'walk';
  checkSight();
}
function npcUpdate() {
  for (const n of npcs) {
    if (n.moving) { stepUpdate(n); continue; }
    if (mode !== 'walk' || !n.d.wander || n.scripted) continue;
    if (--n.timer > 0) continue;
    n.timer = 90 + Math.random() * 150 | 0;
    const ds = Object.keys(DIRS), dir = ds[Math.random() * 4 | 0];
    const [dx, dy] = DIRS[dir];
    if (Math.abs(n.x + dx - n.hx) > 2 || Math.abs(n.y + dy - n.hy) > 2) { n.dir = dir; continue; }
    startStep(n, dir);
  }
}


// ---------- tap to move ----------
function bfs(goals, avoidGoalSolid) {
  // shortest path from P to any tile in goals (Set of "x,y"); returns list of [x,y] steps
  const key = (x, y) => x + ',' + y, prev = new Map([[key(P.x, P.y), null]]), q = [[P.x, P.y]];
  while (q.length) {
    const [x, y] = q.shift();
    if (goals.has(key(x, y))) { const out = []; let k = key(x, y); while (k && k !== key(P.x, P.y)) { out.unshift(k.split(',').map(Number)); k = prev.get(k); } return out; }
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (prev.has(k) || !free(nx, ny, P)) continue;
      prev.set(k, key(x, y)); q.push([nx, ny]);
      if (prev.size > 4000) return null;
    }
  }
  return null;
}
function tapAt(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const wx = (clientX - r.left) / scale + lastCam[0], wy = (clientY - r.top) / scale + lastCam[1];
  const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
  if (tx === P.x && ty === P.y) { P.path = null; return; }
  if (J && tx === J.x && ty === J.y && !J.moving && Math.abs(J.x - P.x) + Math.abs(J.y - P.y) <= 1) { faceTo([J.x, J.y]); runScript(joeyChat); return; }
  const n = npcAt(tx, ty) || npcAt(tx, Math.floor((wy + 4) / TS)); // tall sprites: allow tapping their head
  const o = (map.objs || []).find((q) => q.x === tx && q.y === ty);
  const target = n ? [n.x, n.y] : o ? [o.x, o.y] : null;
  let path;
  if (target) {
    const goals = new Set(Object.values(DIRS).map(([dx, dy]) => (target[0] + dx) + ',' + (target[1] + dy)));
    if (goals.has(P.x + ',' + P.y)) { faceTo(target); interact(); return; }
    path = bfs(goals);
    P.goal = path ? target : null;
  } else {
    path = bfs(new Set([tx + ',' + ty]));
    if (!path) { // tapped a wall: walk to the nearest reachable tile beside it
      const g = new Set(); for (let d = 1; d <= 2 && !path; d++) { for (let x = tx - d; x <= tx + d; x++) for (let y = ty - d; y <= ty + d; y++) g.add(x + ',' + y); path = bfs(g); }
    }
    P.goal = null;
  }
  if (!path) { AU.sfx('bump'); P.path = null; return; }
  AU.sfx('blip');
  P.path = path; P.dest = path.length ? path[path.length - 1] : [P.x, P.y];
  if (!path.length && P.goal) { faceTo(P.goal); interact(); P.path = null; }
}
function faceTo([x, y]) { P.dir = x > P.x ? 'right' : x < P.x ? 'left' : y > P.y ? 'down' : 'up'; }
function followPath() {
  if (!P.path.length) {
    const g = P.goal; P.path = null; P.goal = null;
    if (g) { faceTo(g); interact(); }
    return;
  }
  const [nx, ny] = P.path[0];
  const dir = nx > P.x ? 'right' : nx < P.x ? 'left' : ny > P.y ? 'down' : 'up';
  if (startStep(P, dir)) { P.path.shift(); return; }
  // blocked (someone walked in the way): re-plan once
  const end = P.goal ? null : P.dest;
  if (end) { const np = bfs(new Set([end[0] + ',' + end[1]])); if (np && np.length) { P.path = np; return; } }
  else if (P.goal) { const g = P.goal, np = bfs(new Set(Object.values(DIRS).map(([dx, dy]) => (g[0] + dx) + ',' + (g[1] + dy)))); if (np) { P.path = np; return; } }
  P.path = null; P.goal = null;
}
screen.addEventListener('pointerdown', (e) => {
  AU.unlock();
  if (e.target.closest('button, #battle, #title, #menu')) return;
  if (mode === 'walk' && map) { e.preventDefault(); tapAt(e.clientX, e.clientY); return; }
  if (pressHook && !menuEl.classList.contains('hide')) return;
  if (pressHook && !dlg.classList.contains('hide')) { e.preventDefault(); pressHook('a'); }
});
$('#menuBtn').addEventListener('click', () => { if (mode === 'walk') { P.path = null; openMenu(); } });

// ---------- interaction ----------
function facing() { const [dx, dy] = DIRS[P.dir]; return [P.x + dx, P.y + dy]; }
const JOEY_LINES = ['Joey purrs like a tiny engine.', 'Joey headbutts your leg. Mrrp!', 'Joey stares at the chessboard in your bag. He has opinions.',
  'Joey rolls over to show his fluffy belly. It is a trap. Do not touch the belly.', 'Joey yawns. Even his yawn is fluffy.', 'Joey sniffs the air. Fish? Somewhere? Maybe?',
  'Joey sits on your foot so you cannot leave without him.', 'Joey slow-blinks at you. In cat, that means "I love you".'];
let joeyI = Math.random() * JOEY_LINES.length | 0;
async function joeyChat() { joeyHeart = frame + 60; AU.sfx('blip'); await say(JOEY_LINES[joeyI++ % JOEY_LINES.length], 'Joey'); }
async function interact() {
  const [fx, fy] = facing();
  if (J && J.x === fx && J.y === fy && !npcAt(fx, fy)) { await runScript(joeyChat); return; }
  const n = npcAt(fx, fy);
  if (n && !n.moving) { await runScript(() => talk(n)); return; }
  const o = (map.objs || []).find((q) => q.x === fx && q.y === fy);
  if (o) await runScript(() => useObj(o));
}
async function runScript(fn) {
  mode = 'script'; if (P) { P.path = null; P.goal = null; }
  try { await fn(); } catch (e) { console.error(e); }
  if (mode === 'script') mode = 'walk';
  pressed.clear();
}
const opp = { up: 'down', down: 'up', left: 'right', right: 'left' };
const ITEM_NAMES = { owl: ['Owl Feather', 'Owl Feathers'], scroll: ['Undo Scroll', 'Undo Scrolls'], fish: ['Fish Treat', 'Fish Treats'], yarn: ['Yarn Ball', 'Yarn Balls'], life: ['Ninth Life', 'Ninth Lives'] };
function itemText(g) {
  const p = [];
  for (const k of Object.keys(ITEM_NAMES)) if (g[k]) p.push(`${g[k]} ${ITEM_NAMES[k][g[k] > 1 ? 1 : 0]}`);
  if (g.coins) p.push(`${g.coins} coins`);
  return p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p[p.length - 1] : p.join('');
}
function give(g) { for (const k of Object.keys(ITEM_NAMES)) S.items[k] = (S.items[k] || 0) + (g[k] || 0); S.coins += g.coins || 0; updHud(); }
async function talk(n) {
  const d = n.d; n.dir = opp[P.dir];
  if (d.trainer && !beaten(d)) { await challenge(n); return; }
  if (d.scene && !S.flags['s:' + d.scene]) { S.flags['s:' + d.scene] = 1; await SCENES[d.scene](n); save(); return; }
  if (d.gate) {
    if (S.flags['g:' + d.id]) { await say(d.gate.pass, d.name); return; }
    if (S.crowns >= d.gate.need) {
      await say(d.gate.pass, d.name); S.flags['g:' + d.id] = 1;
      await npcWalkTo(n, d.after.x, d.after.y); n.dir = 'down'; save(); return;
    }
    await say(d.gate.block, d.name); return;
  }
  if (d.gift && !S.flags['gift:' + d.id]) {
    await say(d.giftText, d.name); give(d.gift); S.flags['gift:' + d.id] = 1; AU.sfx('item');
    await say(`Corbin received ${itemText(d.gift)}!`); save(); return;
  }
  if (d.heal) {
    const r = await ask('Rest a while? Your progress will be saved.', d.name);
    if (r === 0) { await fade(true); AU.sfx('heal'); await waitF(50); S.entry = { map: S.map, x: P.x, y: P.y, dir: P.dir }; S.x = P.x; S.y = P.y; S.dir = P.dir; save(); await fade(false); AU.sfx('save'); await say('Rested and saved. Good luck out there!', d.name); }
    else await say('Come back any time.', d.name);
    return;
  }
  if (d.shop) { await shop(d); return; }
  const t = (S.flags.wk_reveal && d.talk2) || d.talk || []; if (!t.length) return;
  await say(t[n.talkI++ % t.length], d.name);
}
async function shop(d) {
  await say('Welcome! Have a look.', d.name);
  for (;;) {
    const items = WD.SHOP.map((it) => ({ label: `${it.name} ${it.price}c`, note: `${it.desc} You have ${S.items[it.key]}.`, disabled: S.coins < it.price }));
    items.push({ label: 'Leave', note: `Coins: ${S.coins}` });
    dlg.classList.remove('hide'); dlgName.textContent = d.name; dlgName.classList.remove('hide'); dlgText.textContent = `You have ${S.coins} coins. What will it be?`; dlgMore.classList.add('hide');
    const r = await menu(items);
    if (r < 0 || r >= WD.SHOP.length) break;
    const it = WD.SHOP[r]; S.coins -= it.price; S.items[it.key]++; AU.sfx('coin'); updHud();
  }
  dlg.classList.add('hide'); save();
  await say('Thank you, come again!', d.name);
}
async function useObj(o) {
  if (o.type === 'sign') { await say(o.text); return; }
  if (o.type === 'trophy') {
    const d = findDef(o.of), nm = d ? d.name : '???', tr = S.trophies[o.of];
    if (!S.flags['t:' + o.of]) { await say(o.of === 'elder' ? 'An empty pedestal. A place for your first win.' : 'An empty pedestal. Something important belongs here...'); return; }
    AU.sfx('select');
    const t = d && d.trainer;
    await say([o.of === 'elder' ? `It is ${o.what}, against ${nm}.` : `It is ${o.what} ${nm}${t && t.title ? ', ' + t.title : ''}.`,
      tr ? `${t && t.joey ? 'Joey' : 'Corbin'} won it with a rating of ${tr.elo}, on ${(WD.DIFFICULTY.find((q) => q.key === tr.diff) || { name: '?' }).name} difficulty.` : 'It shines proudly.']);
    return;
  }
  if (o.type === 'records') { await recordsBoard(); return; }
  if (o.type === 'wardrobe') { await wardrobe(); return; }
  if (o.type === 'chest') {
    if (S.flags['c:' + o.id]) { await say('The chest is empty.'); return; }
    S.flags['c:' + o.id] = 1; AU.sfx('item'); give(o.give); save();
    await say(`Corbin opened the chest and found ${itemText(o.give)}!`); return;
  }
  if (o.type === 'riddle') {
    const pz = (window.PUZZLES || [])[o.puzzle];
    if (!pz) { await say('The riddle stone is cracked and silent.'); return; }
    if (S.flags['r:' + o.id]) { await say(['The riddle stone glows softly. You already solved it.', `"${pz.title}"`]); }
    const r = await ask(`A riddle stone. "${pz.theme}: ${pz.title}". Try it?`, null);
    if (r !== 0) return;
    const res = await battle({ puzzle: pz, name: 'Riddle stone', title: `${pz.theme} - rated ${pz.rating}`, portrait: 'pawn_grunt' }, 'riddle');
    if (res === 'win') {
      if (!S.flags['r:' + o.id]) { S.flags['r:' + o.id] = 1; S.coins += o.reward; AU.sfx('coin'); updHud(); save(); await say(`The stone rumbles. Corbin found ${o.reward} coins!`); }
      else await say('Solved again. The stone hums approvingly.');
    } else await say('The stone waits patiently for another try.');
  }
}
function npcWalkTo(n, x, y) {
  return new Promise((res) => {
    const go = () => {
      if (n.x === x && n.y === y) return res();
      const dir = n.x < x ? 'right' : n.x > x ? 'left' : n.y < y ? 'down' : 'up';
      const [dx, dy] = DIRS[dir]; n.dir = dir; n.moving = true; n.tx = n.x + dx; n.ty = n.y + dy; n.f ^= 1;
      const iv = () => { if (!n.moving) go(); else waiters.push({ end: frame + 1, r: iv }); };
      waiters.push({ end: frame + 1, r: iv });
    };
    go();
  });
}

// ---------- trainers ----------
let bubble = null;
function checkSight() {
  if (mode !== 'walk' && mode !== 'script') return;
  for (const n of npcs) {
    const t = n.d.trainer; if (!t || !t.sight || beaten(n.d) || n.moving) continue;
    const [dx, dy] = DIRS[n.dir];
    for (let i = 1; i <= t.sight; i++) {
      const x = n.x + dx * i, y = n.y + dy * i;
      if (P.x === x && P.y === y) { runScript(() => spotted(n, i)); return; }
      if (solidTile(x, y) || npcAt(x, y, n)) break;
    }
  }
}
// the overworld music follows the story: the meadows turn into a march once all crown shards are found,
// and after the Black King falls Pawnbrook and the meadows play the hero's theme, slow and warm
function musicFor(m) {
  if (S.done && (m.music === 'village' || m.music === 'field')) return 'ending';
  if (m.music === 'field' && S.crowns >= WD.CROWNS_NEEDED) return 'title';
  return m.music;
}
async function spotted(n, dist) {
  mode = 'script';
  AU.sfx('encounter'); bubble = { n, until: frame + 45 };
  await waitF(45); bubble = null;
  const [dx, dy] = DIRS[n.dir];
  await npcWalkTo(n, P.x - dx, P.y - dy);
  P.dir = opp[n.dir];
  await challenge(n);
}
// ---- story scenes
const SCENES = {
  async pip_gate() {
    AU.music('home');
    await say(['Corbin! You made it!', 'The throne room is straight ahead, past the guards. I will keep the gate behind you.', 'Do not stop. And Corbin... I believe in you. For real this time.'], 'Pip');
    AU.music(musicFor(map));
  }
};
// the unmasking, after the third duel with the White Knight
async function wkReveal() {
  AU.music('mystery');
  for (const [who, lines] of WD.WK.reveal) { if (who === 'Pip') AU.music('home'); await say(lines, who); }
  AU.music(musicFor(map));
  S.flags.wk_reveal = 1; give({ scroll: 1 }); AU.sfx('item');
  await say(`Corbin received ${itemText({ scroll: 1 })}!`); save();
}
// each opponent keeps one fight theme; guardians and bosses have their own
const THEME_TUNES = { village: ['battle', 'battle2'], woods: ['battle2', 'battle'], harbor: ['battle2', 'battle3'], snow: ['battle3', 'battle'], castle: ['battle3', 'battle2'] };
const BOSS_TUNES = { thornwick: 'boss_thorn', brine: 'boss_brine', glacia: 'boss_glacia' };
function tuneFor(d, t) {
  if (t.final) return 'final';
  if (t.wk) return 'boss';
  if (t.boss) return BOSS_TUNES[d.id] || 'boss';
  if (t.joey) return 'rival';
  const list = THEME_TUNES[map.theme] || THEME_TUNES.village;
  let h = 0; for (const ch of d.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}
async function challenge(n) {
  const d = n.d, t = d.trainer;
  const wk = t.wk ? t.wk - 1 : -1; // which White Knight duel this is (0..2)
  const tune = tuneFor(d, t);
  if (t.cue) AU.music(t.cue); else if (t.boss) AU.music(tune);
  let intro = t.wk ? WD.WK.intros[wk] : t.intro;
  if (t.final && S.flags.wk_reveal) intro = intro.slice(0, 2).concat(WD.WK.vorlund, intro.slice(2));
  await say(intro, t.name);
  const res = await battle(t, tune);
  // rating update, like an online chess account (K = 32)
  const rk = t.joey ? 'joeyElo' : 'elo', who = t.joey ? 'Joey' : 'Corbin';
  const before = S[rk], expect = 1 / (1 + Math.pow(10, (effElo(t.elo) - S[rk]) / 400));
  S[rk] = Math.max(100, Math.round(S[rk] + (t.joey ? 64 : 32) * ((res === 'win' ? 1 : res === 'lose' ? 0 : 0.5) - expect)));
  const dElo = S[rk] - before, eloLine = `${who}'s rating: ${before} -> ${S[rk]} (${dElo >= 0 ? '+' : ''}${dElo}).`;
  if (res === 'win') {
    S.flags['t:' + d.id] = 1; S.wins++;
    if (!S.trophies[d.id]) S.trophies[d.id] = { elo: before, diff: S.diff };
    S.best[rk] = Math.max(S.best[rk] || 0, S[rk]);
    await say(t.wk ? WD.WK.wins[wk] : t.win, t.name);
    give(Object.assign({ coins: t.reward }, t.prize || {})); AU.sfx('coin');
    await say([`${t.prize ? `Joey won ${itemText(Object.assign({ coins: t.reward }, t.prize))}!` : `Corbin won ${t.reward} coins!`}`, eloLine]);
    if (t.costume && !S.costumes.includes(t.costume)) {
      const C = WD.COSTUMES[t.costume]; S.costumes.push(t.costume); joeyHeart = frame + 120; AU.sfx('item');
      const r = await ask(`Joey won a costume: the ${C.name}! ${C.line} Put it on him now?`, null);
      if (r === 0) { S.costume = t.costume; await say(`Joey wears the ${C.name} proudly. Mrrp!`); }
      else await say('Corbin hangs it in the wardrobe in the trophy room at home.');
    }
    if (t.boss && !t.final) {
      S.crowns++; updHud(); AU.music('crown');
      await say(`Corbin received a Crown Shard! (${S.crowns} of ${WD.CROWNS_NEEDED})`);
    }
    if (t.wk) { npcs = npcs.filter((q) => q !== n); if (t.wk === 3) await wkReveal(); }
    else if (d.after) { await npcWalkTo(n, d.after.x, d.after.y); n.dir = 'down'; }
    save();
    if (t.final) await ending();
  } else if (res === 'lose') {
    S.losses++;
    await say(t.lose, t.name);
    await say(eloLine);
    const lost = Math.floor(S.coins * 0.1);
    S.coins -= lost; updHud();
    await say(`Corbin retreats to regroup${lost ? `, dropping ${lost} coins` : ''}...`);
    await fade(true);
    const e = S.entry; loadMap(e.map, e.x, e.y, e.dir); save(); render();
    await fade(false);
  } else {
    await say(['A draw! Neither side gives way.', 'Come back and try again.'], t.name);
    await say(eloLine);
    n.dir = d.dir;
  }
  AU.music(musicFor(map));
}

// ---------- start menu ----------
async function openMenu() {
  mode = 'script';
  AU.sfx('select');
  for (;;) {
    const r = await menu([
      { label: 'Status', note: `Corbin ${S.elo}, Joey ${S.joeyElo}. Crowns ${S.crowns}/${WD.CROWNS_NEEDED}. Wins ${S.wins}, losses ${S.losses}.` },
      { label: 'Items', note: `Owl x${S.items.owl}, Undo x${S.items.scroll}, Fish x${S.items.fish}, Yarn x${S.items.yarn}, Ninth Life x${S.items.life}. Coins ${S.coins}.` },
      { label: "Joey's costume", note: S.costume ? `Wearing the ${WD.COSTUMES[S.costume].name}.` : `${S.costumes.length} of ${Object.keys(WD.COSTUMES).length} costumes won.`, disabled: !S.joey },
      { label: AU.muted ? 'Sound: off' : 'Sound: on', note: 'All music and sound effects.' },
      { label: AU.musicMuted ? 'Music: off' : 'Music: on', note: 'Music only. Sound effects stay on.', disabled: !AU.setMusicMuted },
      { label: `Difficulty: ${diffOf().name}`, note: diffOf().note },
      { label: `Battle board: ${want3D() ? '3D' : '2D'}`, note: want3D() ? 'Low-poly 3D chessboard with a swooping camera.' : 'Flat board with smooth pieces.' },
      { label: 'Save', note: 'Saves in this browser.' },
      { label: 'Close' }
    ], { top: true });
    if (r === 0) await say([`Corbin's rating: ${S.elo}. Joey's rating: ${S.joeyElo}. Ratings go up when you win and down when you lose; Joey's moves twice as fast.`, `Corbin, hero of Pawnbrook. Crown shards: ${S.crowns} of ${WD.CROWNS_NEEDED}.`, `Battles won: ${S.wins}. Lost: ${S.losses}. Coins: ${S.coins}.`,
      S.crowns < 1 ? 'Next: Thornwick in Bramblewood, east of the meadows.' : S.crowns < 2 ? 'Next: Captain Brine at Brinehaven, north of the meadows.' : S.crowns < 3 ? 'Next: Glacia atop Frostpeak, west of the meadows.' : 'Next: King Vorlund, in the castle beyond Frostpeak.']);
    else if (r === 1) await say([`Owl Feather x${S.items.owl}: in battle, the owl shows you a strong move.`, `Undo Scroll x${S.items.scroll}: in battle, takes back your last move.`,
      `Joey's tricks (tap the Joey button in battle). Joey's stare: free once per battle, he stares at the best move.`,
      `Fish Treat x${S.items.fish}: Joey pounces and removes an enemy pawn, knight, bishop or rook. It does not use your turn.`,
      `Yarn Ball x${S.items.yarn}: one of your pieces leaps like a knight. Ninth Life x${S.items.life}: bring a captured piece back to your side of the board.`]);
    else if (r === 2) await wardrobe();
    else if (r === 3) { AU.setMuted(!AU.muted); continue; }
    else if (r === 4) { AU.setMusicMuted && AU.setMusicMuted(!AU.musicMuted); continue; }
    else if (r === 5) { const k = await chooseDifficulty(); if (k && k !== S.diff) { S.diff = k; save(); await say(`Difficulty set to ${diffOf().name}.`); } }
    else if (r === 6) { setBoard3D(!want3D()); continue; }
    else if (r === 7) { S.x = P.x; S.y = P.y; S.dir = P.dir; save(); AU.sfx('save'); await say('Game saved.'); }
    else break;
  }
  mode = 'walk';
}

// ---------- rendering ----------
let lastCam = [0, 0], joeyHeart = 0, amb = [];
// outdoor maps continue their border scenery past the edge instead of showing black
const EDGE_OK = new Set(['T', 'P', 'i', '~', 'o', 'b', '.', ',', '*', 'n', 's', '=']);
function edgeTile(x, y) {
  const h = map.rows.length, w = map.rows[0].length;
  const c = map.rows[Math.max(0, Math.min(h - 1, y))][Math.max(0, Math.min(w - 1, x))];
  return EDGE_OK.has(c) ? c : undefined;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function ambient(camX, camY, water, lava) {
  const th = map.theme, indoor = map.rows[0][0] === '#';
  if (!amb.seeded) { amb.seeded = 1; // start with the screen already full of snow / leaves
    const n = !indoor && th === 'snow' ? 140 : !indoor && th === 'woods' ? 10 : 0;
    for (let i = 0; i < n; i++) amb.push(th === 'snow' ? { k: 'snow', x: camX + rnd(-20, VWpx + 20), y: camY + rnd(0, VHpx), vx: rnd(-.15, .15), vy: rnd(.35, .7), life: 600, c: Math.random() < .3 ? '#cfe3ff' : '#ffffff', s: Math.random() < .4 ? 2 : 1 }
      : { k: 'leaf', x: camX + rnd(0, VWpx), y: camY + rnd(0, VHpx), vx: rnd(-.2, .2), vy: rnd(.3, .5), life: 700, c: ['#d9822b', '#e8b33c', '#6fa83a'][Math.random() * 3 | 0], s: 2, ph: rnd(0, 6) });
  }
  if (!indoor && th === 'snow' && frame % 2 === 0) amb.push({ k: 'snow', x: camX + rnd(-20, VWpx + 20), y: camY - 4, vx: rnd(-.15, .15), vy: rnd(.35, .7), life: 600, c: Math.random() < .3 ? '#cfe3ff' : '#ffffff', s: Math.random() < .4 ? 2 : 1 });
  if (!indoor && th === 'woods' && frame % 18 === 0) amb.push({ k: 'leaf', x: camX + rnd(0, VWpx), y: camY - 4, vx: rnd(-.2, .2), vy: rnd(.3, .5), life: 700, c: ['#d9822b', '#e8b33c', '#6fa83a'][Math.random() * 3 | 0], s: 2, ph: rnd(0, 6) });
  if (water.length && frame % 7 === 0) { const [x, y] = water[Math.random() * water.length | 0]; amb.push({ k: 'glint', x: x * TS + rnd(2, 13), y: y * TS + rnd(2, 13), vx: 0, vy: 0, life: 14, c: '#ffffff', s: 1 }); }
  if (lava.length && frame % 2 === 0) { const [x, y] = lava[Math.random() * lava.length | 0]; amb.push({ k: 'ember', x: x * TS + rnd(2, 14), y: y * TS + rnd(4, 12), vx: rnd(-.15, .15), vy: rnd(-.7, -.35), life: rnd(45, 90), c: Math.random() < .5 ? '#ffb13c' : '#ff5a28', s: Math.random() < .35 ? 2 : 1 }); }
  if (amb.length > 400) amb.splice(0, amb.length - 400);
  const sd = amb.seeded; amb = amb.filter((a) => (a.life -= 1) > 0 && a.y < camY + VHpx + 8); amb.seeded = sd;
  for (const a of amb) {
    a.x += a.vx + (a.k === 'leaf' ? Math.sin(frame / 14 + a.ph) * .4 : a.k === 'snow' ? Math.sin(frame / 30 + a.x) * .1 : 0); a.y += a.vy;
    if (a.k === 'dust') { a.vy *= .9; a.vx *= .9; }
    const sx = Math.round(a.x - camX), sy = Math.round(a.y - camY);
    cx.globalAlpha = a.k === 'glint' ? (a.life > 7 ? 1 : a.life / 7) : a.k === 'ember' || a.k === 'dust' ? Math.min(1, a.life / 12) : 1;
    cx.fillStyle = a.c;
    if (a.k === 'glint' && a.life > 5) { cx.fillRect(sx - 1, sy, 3, 1); cx.fillRect(sx, sy - 1, 1, 3); } else cx.fillRect(sx, sy, a.s, a.s);
  }
  cx.globalAlpha = 1;
}
// 16-bit style lighting: per-area colour grading, torch / lava light, vignette
const lightCv = document.createElement('canvas'), lx = lightCv.getContext('2d');
function lighting(camX, camY, torches, lava) {
  const th = map.theme, indoor = map.rows[0][0] === '#', W = VWpx, H = VHpx;
  const grade = { village: ['rgba(255,226,150,.16)', 'rgba(255,190,120,0)'], woods: ['rgba(190,255,150,.10)', 'rgba(10,50,30,.22)'], harbor: ['rgba(255,220,170,.14)', 'rgba(40,90,160,.10)'], snow: ['rgba(220,240,255,.18)', 'rgba(90,130,210,.16)'], castle: ['rgba(60,0,60,.10)', 'rgba(20,0,30,.30)'] }[th];
  if (grade && !(indoor && th !== 'castle')) { const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, grade[0]); g.addColorStop(1, grade[1]); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  if (th === 'woods' && !indoor) { // dappled sunlight drifting through the canopy
    cx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { const x = ((i * 97 + frame * .15) % (W + 80)) - 40, y = (i * 61) % H + Math.sin(frame / 90 + i) * 10; const g = cx.createRadialGradient(x, y, 0, x, y, 28); g.addColorStop(0, 'rgba(255,250,190,.10)'); g.addColorStop(1, 'rgba(255,250,190,0)'); cx.fillStyle = g; cx.fillRect(x - 28, y - 28, 56, 56); }
    cx.globalCompositeOperation = 'source-over';
  }
  const dark = th === 'castle' ? .42 : indoor ? .16 : 0;
  if (dark) { // darkness with light pools around torches and lava
    if (lightCv.width !== W || lightCv.height !== H) { lightCv.width = W; lightCv.height = H; }
    lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, W, H); lx.fillStyle = `rgba(8,4,24,${dark})`; lx.fillRect(0, 0, W, H);
    lx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => { const g = lx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.6, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.fillRect(x - r, y - r, r * 2, r * 2); };
    const fl = Math.sin(frame / 6) * 2 + (Math.random() < .1 ? 2 : 0);
    for (const [x, y] of torches) hole(x * TS - camX + 8, y * TS - camY + 14, 46 + fl);
    for (const [x, y] of lava) hole(x * TS - camX + 8, y * TS - camY + 8, 22);
    hole(P.px - camX + 8, P.py - camY + 8, 40);
    cx.drawImage(lightCv, 0, 0);
  }
  const v = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${indoor ? .35 : .22})`); cx.fillStyle = v; cx.fillRect(0, 0, W, H);
}
function dustAt(e) {
  if (!map || map.rows[0][0] === '#') return;
  const c = map.theme === 'snow' ? '#ffffff' : '#d8c79a';
  for (let i = 0; i < 3; i++) amb.push({ k: 'dust', x: e.px + 8 + rnd(-4, 4), y: e.py + 14 + rnd(-1, 1), vx: rnd(-.4, .4), vy: rnd(-.5, -.1), life: 14, c, s: 2 });
}
function render() {
  if (!map) return;
  const mw = map.rows[0].length * TS, mh = map.rows.length * TS;
  let camX = P.px + 8 - VWpx / 2, camY = P.py + 8 - VHpx / 2;
  camX = mw <= VWpx ? (mw - VWpx) / 2 : Math.max(0, Math.min(mw - VWpx, camX));
  camY = mh <= VHpx ? (mh - VHpx) / 2 : Math.max(0, Math.min(mh - VHpx, camY));
  camX = Math.round(camX); camY = Math.round(camY);
  cx.fillStyle = '#07050f'; cx.fillRect(0, 0, VWpx, VHpx);
  const x0 = Math.floor(camX / TS), y0 = Math.floor(camY / TS);
  const wf = (frame >> 5) & 1, water = [], lava = [], torches = [];
  for (let y = y0; y <= y0 + Math.ceil(VHpx / TS) + 1; y++) for (let x = x0; x <= x0 + Math.ceil(VWpx / TS) + 1; x++) {
    let c = tileAt(map, x, y); const inside = c !== undefined; if (!inside) { c = edgeTile(x, y); if (c === undefined) continue; }
    let n = WD.LEGEND[c] && WD.LEGEND[c][0]; if (!n) continue;
    if (c === '.' && SP.tiles.grass2 && ((x * 73856093) ^ (y * 19349663)) % 7 === 0) n = 'grass2';
    if (n === 'water') { if (inside) water.push([x, y]); if (wf) n = 'water2'; } else if (n === 'lava') lava.push([x, y]); else if (n === 'torch') torches.push([x, y]);
    cx.drawImage(tileImg(n), x * TS - camX, y * TS - camY);
  }
  cx.save(); cx.beginPath(); cx.rect(-camX, -camY, mw, mh); cx.clip(); // keep light inside the map
  for (const [x, y] of torches) { // warm flickering light
    const fl = ((frame >> 3) + x * 7 + y * 3) % 5 === 0 ? 1 : 0, gx = x * TS - camX + 8, gy = y * TS - camY + 8;
    cx.fillStyle = 'rgba(255,170,70,.07)'; for (const r of [26 - fl * 2, 19 - fl, 12]) cx.fillRect(gx - r, gy - r + 6, r * 2, r * 2);
  }
  cx.restore();
  for (const o of map.objs || []) {
    let n = o.type === 'chest' ? (S.flags['c:' + o.id] ? 'chest_open' : 'chest') : o.type === 'riddle' ? 'statue'
      : o.type === 'trophy' ? (S.flags['t:' + o.of] ? o.tile : 'plinth') : o.type === 'records' || o.type === 'wardrobe' ? o.type : 'sign';
    if (!SP.tiles[n]) n = o.type === 'trophy' ? 'statue' : 'sign';
    cx.drawImage(objImg(n), o.x * TS - camX, o.y * TS - camY);
    if (o.type === 'riddle' && !S.flags['r:' + o.id] && (frame >> 4) % 4 === 0) { cx.fillStyle = '#fff6a0'; cx.fillRect(o.x * TS - camX + 12, o.y * TS - camY + 1, 2, 2); }
  }
  if (P.path && P.dest && (frame >> 3) & 1) { const [dx, dy] = P.dest; cx.strokeStyle = '#fff'; cx.lineWidth = 1; cx.strokeRect(dx * TS - camX + 2.5, dy * TS - camY + 2.5, 11, 11); }
  lastCam = [camX, camY];
  const ents = npcs.filter((n) => !n.hidden).concat(J && (J.x !== P.x || J.y !== P.y || J.moving) ? [J] : [], [P]).sort((a, b) => a.py - b.py || (a.joey ? -1 : 1));
  for (const e of ents) {
    const walkF = e.moving ? ((e.px + e.py) >> 3) & 1 : 0;
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(e.px - camX + 3, e.py - camY + 14, 10, 2);
    if (e.joey) {
      const idle = !e.moving && SP.chars.joey_sit, f = e.moving ? walkF : ((frame >> 6) % 5 === 0 ? 1 : 0);
      cx.drawImage(charImg(idle ? 'joey_sit' : 'joey', e.dir, f), Math.round(e.px - camX), Math.round(e.py - camY) - 1);
      const ov = costumeImg(idle ? 'sit' : 'walk', e.dir, f); if (ov) cx.drawImage(ov, Math.round(e.px - camX), Math.round(e.py - camY) - 1);
      if (joeyHeart && frame < joeyHeart) { const hy = e.py - camY - 8 - ((joeyHeart - frame) >> 4); cx.drawImage(uiImg('heart'), Math.round(e.px - camX + 4), Math.round(hy)); }
      continue;
    }
    cx.drawImage(charImg(e.sprite, e.dir, walkF ? 1 : 0), Math.round(e.px - camX), Math.round(e.py - camY) - 2);
  }
  ambient(camX, camY, water, lava);
  lighting(camX, camY, torches, lava);
  if (bubble) {
    const n = bubble.n, bx = n.px - camX + 4, by = n.py - camY - 16;
    cx.fillStyle = '#000'; cx.fillRect(bx - 1, by - 1, 10, 13); cx.fillStyle = '#fff'; cx.fillRect(bx, by, 8, 11);
    cx.fillStyle = '#e8453c'; cx.fillRect(bx + 3, by + 2, 2, 5); cx.fillRect(bx + 3, by + 8, 2, 2);
  }
}

// ---------- main loop ----------
function loop() {
  frame++;
  if (bumpCd > 0) bumpCd--;
  const due = waiters.filter((w) => frame >= w.end); waiters = waiters.filter((w) => frame < w.end); due.forEach((w) => w.r());
  if (mode === 'walk') walkUpdate();
  if (mode === 'walk' || mode === 'script') { npcUpdate(); if (J && J.moving) stepUpdate(J); render(); }
  if (mode === 'battle') battleAnim();
  typeTick();
  pressed.clear();
  requestAnimationFrame(loop);
}

// =====================================================================
// BATTLE
// =====================================================================
const bEl = $('#battle'), bc = $('#board'), bx = bc.getContext('2d');
const BS = 136, SQ = 16, OFF = 4; // canvas: 4px frame + 8*16 squares
let B = null;

// engine worker
let worker = null, workerOk = true, reqId = 0; const pend = new Map();
function getWorker() {
  if (!workerOk) return null;
  if (worker) return worker;
  try {
    worker = new Worker('src/core.js');
    worker.onmessage = (e) => { const m = e.data, p = pend.get(m.id); if (!p) return; if (m.type === 'info') { p.info && p.info(m); return; } pend.delete(m.id); if (m.type === 'error') p.rej(new Error(m.message)); else p.res(m); };
    worker.onerror = () => { workerOk = false; worker = null; for (const [, p] of pend) p.fallback(); pend.clear(); };
  } catch (e) { workerOk = false; worker = null; }
  return worker;
}
function think(fen, opts, info) {
  return new Promise((res, rej) => {
    const sync = () => setTimeout(() => { try { res(ChessEngine.search(fen, Object.assign({}, opts, { timeMs: Math.min(opts.timeMs, 900) }))); } catch (e) { rej(e); } }, 30);
    const w = getWorker();
    if (!w) return sync();
    const id = ++reqId; pend.set(id, { res, rej, info, fallback: sync });
    w.postMessage({ id, cmd: 'search', fen, opts: Object.assign({}, opts, { stream: !!info }) });
  });
}
function killWorker() { if (worker) { worker.terminate(); worker = null; } for (const [, p] of pend) p.res(null); pend.clear(); }

function layoutBattle() {
  const W = screen.clientWidth, H = screen.clientHeight, pad = 10;
  const wide = W / H > 1.05;
  bEl.classList.toggle('wide', wide); bEl.classList.toggle('tall', !wide);
  let bs;
  if (wide) bs = Math.min(H - pad * 2, W * 0.6);
  else {
    const other = ['.bt-opp', '.bt-me', '.bt-cmd'].reduce((s, q) => s + bEl.querySelector(q).offsetHeight, 0) + 60 + 30;
    bs = Math.min(W - pad * 2, H - other);
  }
  const k = Math.floor(bs / BS); bs = Math.max(160, k >= 2 && k * BS > bs * 0.85 ? k * BS : Math.floor(bs));
  bEl.style.setProperty('--bs', bs + 'px');
  const px = Math.min(1600, Math.round(bs * Math.min(3, window.devicePixelRatio || 1)));
  if (bc.width !== px) { bc.width = bc.height = px; if (B) drawBoard(); }
}
function drawPort(canvas, name) { const x = canvas.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 32, 32); x.drawImage(portImg(name), 0, 0);
  const ov = name === 'joey' && costumeImg('portrait'); if (ov) x.drawImage(ov, 0, 0); }
function log(text, cls) {
  const el = $('#logLines'), d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls;
  el.appendChild(d); while (el.children.length > 3) el.firstChild.remove();
}
const sqName = (f, r) => 'abcdefgh'[f] + (r + 1);
function sqXY(sq) { let f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; if (B.flip) { f = 7 - f; r = 7 - r; } return [OFF + f * SQ, OFF + (7 - r) * SQ]; }
function xySq(px, py) {
  let f = Math.floor((px - OFF) / SQ), r = 7 - Math.floor((py - OFF) / SQ);
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  if (B.flip) { f = 7 - f; r = 7 - r; } return sqName(f, r);
}
// smooth board: drawn in 136-unit board space, scaled up to the canvas's real pixels
const PCW = (k) => window.PIECES && PIECES.img(k);
function drawPiece(k, x, y, size = SQ, shadow = true) {
  const im = PCW(k); if (!im || !im.complete) { bx.drawImage(pieceImg(k), x, y); return; }
  const K = bc.width / BS, o = (SQ - size) / 2;
  if (shadow) { bx.shadowColor = 'rgba(0,0,0,.35)'; bx.shadowBlur = .9 * K; bx.shadowOffsetY = .45 * K; }
  bx.drawImage(im, x + o - .3, y + o - .5, size + .6, size + .6);
  bx.shadowColor = 'transparent'; bx.shadowBlur = 0; bx.shadowOffsetY = 0;
}
function drawBoard() {
  if (!B) return;
  const [L, D, F] = B.theme, g = B.game, K = bc.width / BS;
  bx.setTransform(K, 0, 0, K, 0, 0);
  bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high';
  bx.fillStyle = F; bx.fillRect(0, 0, BS, BS);
  bx.fillStyle = 'rgba(0,0,0,.35)'; bx.fillRect(OFF - .6, OFF - .6, SQ * 8 + 1.2, SQ * 8 + 1.2);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const [x, y] = sqXY(sqName(f, r));
    bx.fillStyle = (f + r) % 2 ? L : D; bx.fillRect(x, y, SQ, SQ);
  }
  const hl = (sq, col) => { const [x, y] = sqXY(sq); bx.fillStyle = col; bx.fillRect(x, y, SQ, SQ); };
  if (B.last) { hl(B.last.from, 'rgba(255,235,60,.45)'); hl(B.last.to, 'rgba(255,235,60,.55)'); }
  if (B.sel) hl(B.sel, 'rgba(255,235,60,.6)');
  // coordinates inside the edge squares, in the opposite square colour
  bx.font = 'bold 3.3px system-ui, sans-serif';
  for (let i = 0; i < 8; i++) {
    const fileSq = sqName(B.flip ? 7 - i : i, B.flip ? 7 : 0), rankSq = sqName(B.flip ? 7 : 0, B.flip ? 7 - i : i);
    let [x, y] = sqXY(fileSq); bx.fillStyle = (fileSq.charCodeAt(0) - 97 + +fileSq[1] - 1) % 2 ? D : L;
    bx.textAlign = 'right'; bx.textBaseline = 'bottom'; bx.fillText(fileSq[0], x + SQ - .7, y + SQ - .4);
    [x, y] = sqXY(rankSq); bx.fillStyle = (rankSq.charCodeAt(0) - 97 + +rankSq[1] - 1) % 2 ? D : L;
    bx.textAlign = 'left'; bx.textBaseline = 'top'; bx.fillText(rankSq[1], x + .7, y + .6);
  }
  if (g.inCheck()) { const k = g.kingSquare(g.turn()), [x, y] = sqXY(k), gr = bx.createRadialGradient(x + 8, y + 8, 1, x + 8, y + 8, 11);
    gr.addColorStop(0, 'rgba(255,0,0,.95)'); gr.addColorStop(.55, 'rgba(231,0,0,.55)'); gr.addColorStop(1, 'rgba(169,0,0,0)'); bx.fillStyle = gr; bx.fillRect(x, y, SQ, SQ); }
  if (B.hint && (frame >> 4) & 1) for (const s of [B.hint.from, B.hint.to]) { const [x, y] = sqXY(s); bx.strokeStyle = '#3cf0ff'; bx.lineWidth = 1.2; bx.strokeRect(x + .6, y + .6, SQ - 1.2, SQ - 1.2); }
  if (B.drag && B.drag.moved) { const hs = xySq(B.drag.x, B.drag.y); if (hs) { const [x, y] = sqXY(hs); bx.strokeStyle = 'rgba(255,255,255,.75)'; bx.lineWidth = 1; bx.strokeRect(x + .5, y + .5, SQ - 1, SQ - 1); } }
  const board = g.board();
  for (let i = 0; i < 64; i++) {
    const p = board[i]; if (!p) continue;
    const sq = sqName(i % 8, 7 - (i >> 3));
    if (B.drag && B.drag.from === sq && B.drag.moved) continue;
    if (B.anim && B.anim.to === sq) continue;
    const [x, y] = sqXY(sq); drawPiece(p.color + p.type, x, y);
  }
  if (B.flash) { const [x, y] = sqXY(B.flash.sq); bx.fillStyle = `rgba(255,255,255,${(B.flash.n / 10 * .7).toFixed(2)})`; bx.fillRect(x, y, SQ, SQ); if (--B.flash.n <= 0) B.flash = null; }
  drawGimmicks();
  for (const m of B.targets) {
    const [x, y] = sqXY(m.to);
    bx.fillStyle = bx.strokeStyle = 'rgba(0,0,0,.16)'; bx.beginPath();
    if (m.flags.capture) { bx.lineWidth = 1.5; bx.arc(x + 8, y + 8, 7.1, 0, 7); bx.stroke(); }
    else { bx.arc(x + 8, y + 8, 2.7, 0, 7); bx.fill(); }
  }
  if (B.trick) {
    const pulse = (frame >> 3) & 1 ? '#ff5fd2' : '#ffd1f4';
    const sqs = B.trick.stage === 'pick' ? [...new Set(B.trick.cands.map((c) => c.from))] : B.trick.cands.map((c) => c.sq);
    for (const q of sqs) { const [x, y] = sqXY(q); bx.strokeStyle = pulse; bx.lineWidth = 1.3; bx.strokeRect(x + .7, y + .7, SQ - 1.4, SQ - 1.4); }
    if (B.trick.from) { const [x, y] = sqXY(B.trick.from); bx.fillStyle = 'rgba(255,95,210,.35)'; bx.fillRect(x, y, SQ, SQ); }
    if (B.trick.ghost) for (const c of B.trick.cands) { const [x, y] = sqXY(c.sq); bx.globalAlpha = .45; drawPiece(B.trick.ghost, x, y, SQ, false); bx.globalAlpha = 1; }
  }
  if (B.anim) { // pieces slide smoothly
    const a = B.anim, t = Math.min(1, (performance.now() - a.t0) / a.dur), e = 1 - Math.pow(1 - t, 3);
    const [x0, y0] = sqXY(a.from), [x1, y1] = sqXY(a.to);
    drawPiece(a.piece, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
    if (t >= 1) { B.anim = null; const land = a.land; a.done && a.done(); if (land) land(); }
  }
  if (B.parts && B.parts.length) {
    B.parts = B.parts.filter((q) => --q.life > 0);
    for (const q of B.parts) { q.x += q.vx; q.y += q.vy; q.vy += q.g; bx.globalAlpha = Math.min(1, q.life / 10); bx.fillStyle = q.c; bx.fillRect(q.x, q.y, q.s * .8, q.s * .8); }
    bx.globalAlpha = 1;
  }
  if (B.drag && B.drag.moved) drawPiece(B.drag.piece, B.drag.x - 8, B.drag.y - 9, 18.5);
}
function battleAnim() { if (B && (B.anim || B.hint || B.drag || B.trick || B.flash || (B.parts && B.parts.length) || (B.gim && (B.gim.fog > 0 || B.gim.locks.length)))) drawBoard(); }
// little pixel bursts on the board
function burst(sq, colors, n, o = {}) {
  if (!B) return; B.parts = B.parts || [];
  if (on3D()) Board3D.burst(sq, colors, n, o);
  const [x, y] = sqXY(sq);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (o.speed || 1.2) * (.5 + Math.random());
    B.parts.push({ x: x + 8, y: y + 9, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || .6), g: o.g == null ? .08 : o.g, life: (o.life || 22) + Math.random() * 10, c: colors[i % colors.length], s: Math.random() < .5 ? 2 : 1 });
  }
}
function confetti() {
  if (!B) return; B.parts = B.parts || [];
  if (on3D()) Board3D.confetti();
  const cols = ['#ffd23c', '#ff5f7a', '#5fd3ff', '#7dff6a', '#ffffff', '#c58cff'];
  for (let i = 0; i < 70; i++) B.parts.push({ x: rnd(OFF, OFF + SQ * 8), y: rnd(-30, 0), vx: rnd(-.3, .3), vy: rnd(.6, 1.4), g: .01, life: rnd(110, 170), c: cols[i % cols.length], s: 2 });
}
function shakeBoard() { if (on3D()) Board3D.shake(); bc.classList.remove('shake'); void bc.offsetWidth; bc.classList.add('shake'); }
const PIECE_COLS = { w: ['#f4ead0', '#ffffff', '#e2cd98'], b: ['#2c2a44', '#55566e', '#10101e'] };

function materialCp() { // material balance from the player's side, in centipawns
  let cp = 0; for (const p of B.game.board()) if (p) cp += (p.color === B.pc ? 100 : -100) * VAL[p.type]; return cp;
}
function hpFrom(cp) { const s = 1 / (1 + Math.exp(-cp / 380)); return [Math.min(100, 200 * s), Math.min(100, 200 * (1 - s))]; }
function setHp(me, op) {
  B.hp = [me, op];
  if (B.def && B.def.final && !B.phase2 && !B.over && op < 38) { // the Black King makes a last stand
    B.phase2 = 1; AU.music('final2'); shakeBoard();
    for (const l of WD.WK.phase2) log(l, 'o');
    if (S.flags.wk_reveal) { if (!S.flags.pip_scroll) { S.flags.pip_scroll = 1; S.items.scroll++; AU.sfx('item'); updCaps(); } log(WD.WK.phase2pip, 'g'); }
  }
  const col = (v) => v > 50 ? '#5fd068' : v > 22 ? '#f5c542' : '#e8453c';
  const a = $('#meHp'), b = $('#oppHp'); a.style.width = me + '%'; a.style.backgroundColor = col(me); b.style.width = op + '%'; b.style.backgroundColor = col(op);
  $('#meHpT').style.width = me + '%'; $('#oppHpT').style.width = op + '%';
}
function capsHTML(color) {
  // pieces of `color` that have been captured
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, cnt = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const p of B.game.board()) if (p && p.color === color && cnt[p.type] !== undefined) cnt[p.type]++;
  let h = '', mat = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) { const k = Math.max(0, start[t] - cnt[t]); mat += k * VAL[t]; for (let i = 0; i < k; i++) h += `<img alt="" src="${window.PIECES ? PIECES.url(color + t) : imgURL(pieceImg(color + t), 'pc' + color + t)}">`; }
  return [h, mat];
}
function updCaps() {
  const me = B.pc, op = me === 'w' ? 'b' : 'w';
  const [hm, mm] = capsHTML(op), [ho, mo] = capsHTML(me);
  $('#meCaps').innerHTML = hm + (mm > mo ? `<span>+${mm - mo}</span>` : '');
  $('#oppCaps').innerHTML = ho + (mo > mm ? `<span>+${mo - mm}</span>` : '');
  const mv = $('#moves'); mv.textContent = moveText(); mv.scrollLeft = mv.scrollWidth; mv.scrollTop = mv.scrollHeight;
  $('#cHint').textContent = `Owl ${S.items.owl}`; $('#cUndo').textContent = `Undo ${S.items.scroll}`;
  $('#cJoey').disabled = !!B.puzzle || B.over || (!B.trick && !(B.game.turn() === B.pc && !B.busy));
  $('#cJoey').classList.toggle('on', !!B.trick);
  $('#cRes').textContent = B.puzzle ? 'Leave' : 'Resign';
  const myTurn = B.game.turn() === B.pc && !B.busy && !B.over;
  $('#cHint').disabled = !myTurn || S.items.owl < 1;
  $('#cUndo').disabled = !myTurn || S.items.scroll < 1 || B.puzzle || B.game.history().length < (B.pc === 'w' ? 2 : 2);
  $('#cRes').disabled = B.over;
}
const pick = (a) => a[Math.random() * a.length | 0];
const fenPly = (fen) => { const f = fen.split(' '); return (Math.max(1, +f[5] || 1) - 1) * 2 + (f[1] === 'b' ? 1 : 0); };
function moveText() {
  const h = B.game.history(); let s = '';
  h.forEach((m, i) => { const ply = B.startPly + i; if (ply % 2 === 0) s += `${(ply >> 1) + 1}. `; else if (i === 0) s += `${(ply >> 1) + 1}... `; s += m.san + ' '; });
  return ((B.prevMoves ? B.prevMoves + ' ' : '') + s).trim();
}

// ---------- 3D board (src/board3d.js + three.js, loaded on demand) ----------
const want3D = () => localStorage.getItem('cq-board') === '3d';
let three = null;
function load3D() {
  if (!want3D()) return Promise.resolve(false);
  if (!three) three = new Promise((res) => {
    const add = (src) => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    (window.THREE ? Promise.resolve() : add('src/vendor/three.min.js')).then(() => window.Board3D ? null : add('src/board3d.js')).then(() => res(!!(window.Board3D && Board3D.supported())), () => res(false));
  });
  return three;
}
const on3D = () => !!(window.Board3D && Board3D.active);
function start3D() {
  const ok = want3D() && window.Board3D && Board3D.start(B, B.puzzle ? 'riddle' : map.theme);
  bc.classList.toggle('ghost', !!ok);
}
function stop3D() { if (window.Board3D) Board3D.stop(); bc.classList.remove('ghost'); }
function setBoard3D(on) { localStorage.setItem('cq-board', on ? '3d' : '2d'); if (on) load3D(); }

function battle(def, music) {
  return new Promise(async (resolve) => {
    mode = 'battle';
    const pz = def.puzzle;
    const game = new Chess(pz ? pz.fen : undefined);
    const pc = pz ? game.turn() : (def.color || 'w');
    B = { def, game, pc, flip: pc === 'b', sel: null, targets: [], last: null, hint: null, drag: null, anim: null, busy: false, over: false,
      theme: WD.THEMES[pz ? 'riddle' : map.theme] || WD.THEMES.village, puzzle: pz, pzI: 0, resolve, startPly: fenPly(game.fen()), prevMoves: '', trick: null, stareUsed: false, hp: [100, 100] };
    B.gim = gimInit(def);
    // transition: flash
    AU.sfx('encounter');
    for (let i = 0; i < 3; i++) { await fade(true, true); await fade(false); }
    AU.music(pz ? 'riddle' : music);
    $('#oppName').textContent = def.name + (def.elo != null ? ` (${effElo(def.elo)})` : '');
    $('#oppTitle').textContent = def.title || '';
    $('#meName').textContent = pz ? 'Corbin' : def.joey ? `Joey (${S.joeyElo})` : `Corbin (${S.elo})`;
    $('#meTitle').textContent = pz ? 'Puzzle solver' : def.joey ? `Joey's battle, ${pc === 'w' ? 'white' : 'black'}` : `Playing ${pc === 'w' ? 'white' : 'black'}`;
    drawPort($('#oppPort'), def.portrait); drawPort($('#mePort'), def.joey ? 'joey' : 'hero');
    const jp = $('#joeyPort'); jp.classList.toggle('hide', !S.joey || !!pz || !!def.joey); if (S.joey && SP.portraits.joey) drawPort(jp, 'joey');
    $('#logLines').innerHTML = ''; $('#banner').classList.add('hide'); $('#promo').classList.add('hide');
    bEl.classList.remove('hide', 'enter'); void bEl.offsetWidth; bEl.classList.add('enter'); setTimeout(() => bEl.classList.remove('enter'), 900); setKeys(); $('#hud').classList.add('hide'); $('#menuBtn').classList.add('hide');
    layoutBattle(); requestAnimationFrame(layoutBattle);
    setHp(100, 100); updCaps(); drawBoard();
    if (await load3D()) start3D();
    if (pz) log(`${pc === 'w' ? 'White' : 'Black'} to move. ${pz.theme}.`, 'g');
    else if (def.joey) log(`${def.name} challenges Joey! Corbin cheers from the side. You move for Joey.`, 'g');
    else log(`${def.name} wants to play! ${pc === 'w' ? 'You have white.' : `${def.name} has white.`}`, 'g');
    if (game.turn() !== pc) engineTurn();
  });
}
async function endBattle(result, reason) {
  B.over = true; B.busy = true; B.targets = []; B.sel = null; B.hint = null; updCaps(); drawBoard();
  AU.music(result === 'win' ? (B.def.boss && !B.def.final ? 'boss_victory' : 'victory') : result === 'lose' ? 'defeat' : null);
  if (result !== 'win' && result !== 'lose') AU.sfx('select');
  if (result === 'win') { setHp(B.hp[0], 0); confetti(); } else if (result === 'lose') setHp(0, B.hp[1]);
  const bn = $('#banner');
  bn.innerHTML = `<b>${result === 'win' ? (B.puzzle ? 'Solved!' : 'Victory!') : result === 'lose' ? (B.puzzle ? 'Left' : 'Defeat') : 'Draw'}</b><span></span><button class="btn">Continue</button>`;
  bn.querySelector('span').textContent = reason;
  bn.classList.remove('hide');
  await new Promise((r) => {
    const go = () => { pressHook = null; r(); };
    bn.querySelector('button').onclick = go;
    setTimeout(() => { pressHook = (k) => { if (k === 'a' || k === 'b' || k === 'start') go(); }; }, 500);
  });
  killWorker();
  await fade(true);
  stop3D(); bEl.classList.add('hide'); mode = 'script'; setKeys(); updHud(); render();
  const res = B.resolve; B = null;
  await fade(false);
  res(result);
}
function checkOver() {
  const st = B.game.status();
  if (!st.over) return false;
  if (st.winner) endBattle(st.winner === B.pc ? 'win' : 'lose', st.winner === B.pc ? `Checkmate! ${B.def.name} is defeated.` : 'Checkmate. Your king has fallen.');
  else endBattle('draw', `Draw by ${st.reason}.`);
  return true;
}
function afterMoveFx(m, byMe) {
  AU.sfx(m.flags.check ? 'check' : m.flags.castle ? 'castle' : m.promotion ? 'promote' : m.flags.capture ? 'capture' : 'move');
  B.last = m; updCaps();
  const fx = () => {
    if (!B) return;
    if (m.captured) { B.flash = { sq: m.to, n: 10 }; burst(m.to, PIECE_COLS[m.color === 'w' ? 'b' : 'w'].concat(['#ffd23c', '#ffffff']), 24, { speed: 1.5 }); }
    if (m.promotion) burst(m.to, ['#ffd23c', '#fff6a0', '#ffffff'], 18, { speed: 1, up: 1, life: 30 });
    if (m.flags.castle) burst(m.to, ['#d8c79a', '#ffffff'], 8, { speed: .6, up: 0, g: 0 });
    if (m.flags.check) shakeBoard();
  };
  if (B.anim && B.anim.to === m.to) B.anim.land = fx; else fx();
  if (B.puzzle) return;
  const t = B.def, q = t.quips || {};
  if (m.captured && VAL[m.captured] >= 3) {
    if (byMe) { if (Math.random() < .7) log(`${t.name}: ${pick(q.hurt || ['Oof!', 'Hey, I needed that!', 'Lucky shot.', 'Hmph.'])}`, 'o'); }
    else if (Math.random() < .7) log(`${t.name}: ${pick(q.good || ['Got it!', 'Thank you very much.', 'Mine now!'])}`, 'o');
  } else if (!byMe && m.flags.check && Math.random() < .6) log(`${t.name}: Check!`, 'o');
}

function legalFrom(sq) { return lockAt(sq) ? [] : B.game.movesFrom(sq); }

// ---------- opponent gimmicks ----------
// Each special opponent has one trick. Off on Beginner; used once (twice on Expert/Grandmaster), always announced.
const GIMMICKS = {
  snare: { name: 'Bramble Snare', kind: 'lock', look: 'vine', turns: 2, say: 'Thornwick snaps his fingers. Thorny vines wrap around your {p} on {sq}! It cannot move for {n} turns.' },
  freeze: { name: 'Deep Freeze', kind: 'lock', look: 'ice', turns: 3, say: 'Glacia breathes frost. Your {p} on {sq} is frozen solid for {n} turns!' },
  snowpounce: { name: 'Snow Pounce', kind: 'lock', look: 'ice', turns: 2, say: 'Snowpaw pounces out of nowhere and pins your {p} on {sq} under a pile of snow for {n} turns!' },
  cannon: { name: 'Cannon Shot', kind: 'remove', types: 'p', say: 'BOOM! Captain Brine fires a cannon. Your pawn on {sq} is blasted off the board!' },
  swipe: { name: 'Fish Swipe', kind: 'remove', types: 'p', say: 'Sardine swipes with a fishy paw. Your pawn on {sq} goes flying!' },
  pounce: { name: 'Royal Pounce', kind: 'remove', types: 'nb', say: 'Lord Mittens pounces like a Fish Treat in reverse! Your {p} on {sq} is swatted away.' },
  fog: { name: 'Witch Fog', kind: 'fog', turns: 3, say: '{name} stirs her cauldron. A thick fog rolls over the far side of the board for {n} turns!' },
  decree: { name: 'Royal Decree', kind: 'decree', say: 'King Vorlund raises his sceptre. "I DECREE that move never happened!" Your capture and his last move are taken back.' }
};
function gimInit(def) {
  const g = def.gimmick && GIMMICKS[def.gimmick];
  const lvl = WD.DIFFICULTY.findIndex((d) => d.key === S.diff);
  return { g, left: g && lvl > 0 && !def.puzzle ? (lvl >= 3 ? 2 : 1) : 0, bonus: lvl >= 3 ? 1 : 0, locks: [], fog: 0, cool: 0 };
}
function lockAt(sq) { return B && B.gim && B.gim.locks.find((l) => l.sq === sq); }
function myMovesUnlocked() { return B.game.moves().filter((m) => !lockAt(m.from)); }
function gimFill(t, o) { return t.replace(/\{(\w+)\}/g, (_, k) => o[k] != null ? o[k] : ''); }
function gimAnnounce(G, o) {
  log(`${G.name}! ${gimFill(G.say, Object.assign({ name: B.def.name }, o))}`, 'o');
  const q = B.def.quips || {}; if (q.good && Math.random() < .5) log(`${B.def.name}: ${pick(q.good)}`, 'o');
}
// called after each of the player's moves
function gimAfterMyMove(m) {
  const G = B.gim; if (!G) return;
  for (const l of G.locks) if (m && m.from === l.sq) l.turns = 0;
  G.locks = G.locks.filter((l) => --l.turns > 0);
  if (G.fog > 0) G.fog--;
}
// start of the opponent's turn: maybe use the gimmick. Returns true if the board changed.
async function gimmickTurn() {
  const G = B.gim; if (!G || !G.g || G.left <= 0 || B.puzzle) return false;
  // drop locks on pieces that were captured
  G.locks = G.locks.filter((l) => { const p = B.game.get(l.sq); return p && p.color === B.pc; });
  const ply = B.game.history().length + B.startPly, gm = G.g;
  if (gm.kind === 'decree') {
    const h = B.game.history(), last = h[h.length - 1];
    if (!last || last.color !== B.pc || !last.captured || VAL[last.captured] < 3 || h.length < 2) return false;
    if (!G.force && Math.random() > .75) return false;
    G.force = false;
    await gimPause();
    B.game.undo(); B.game.undo(); B.last = null; B.hint = null; G.left--;
    AU.sfx('encounter'); shakeBoard(); B.flash = { sq: last.to, n: 10 }; burst(last.to, ['#ffd23c', '#c58cff', '#ffffff'], 26, { speed: 1.4 });
    gimAnnounce(gm, {}); updCaps(); drawBoard(); setHp(...hpFrom(materialCp()));
    return true;
  }
  if (G.cool > 0) { G.cool--; return false; }
  if (!G.force && (ply < 8 || Math.random() > .3)) return false;
  G.force = false;
  const me = B.pc, board = B.game.board();
  if (gm.kind === 'lock') {
    const cands = [];
    board.forEach((p, i) => { const sq = idxSq(i); if (p && p.color === me && p.type !== 'k' && !lockAt(sq) && 'qrbn'.includes(p.type)) cands.push(sq); });
    if (!cands.length) return false;
    // the player must keep at least one legal move. Check from the player's side after the opponent moves: approximate with now
    const sq = pick(cands), p = B.game.get(sq), n = gm.turns + G.bonus;
    await gimPause();
    G.locks.push({ sq, turns: n + 1, look: gm.look }); G.left--; G.cool = 4;
    AU.sfx(gm.look === 'ice' ? 'heal' : 'capture'); burst(sq, gm.look === 'ice' ? ['#cfefff', '#ffffff', '#7fc8ff'] : ['#4f8a2c', '#7fbf3a', '#2f5a1c'], 20, { speed: .9, up: .3 });
    gimAnnounce(gm, { p: PNAME[p.type], sq, n }); drawBoard();
    return false; // the position is unchanged, the opponent still moves
  }
  if (gm.kind === 'remove') {
    const cands = [];
    board.forEach((p, i) => {
      if (!p || p.color !== me || !gm.types.includes(p.type)) return;
      const fen = trickFen((a) => { a[i] = null; }, false);
      if (fen) cands.push({ sq: idxSq(i), fen, p });
    });
    if (!cands.length) return false;
    const c = pick(cands);
    await gimPause();
    const seg = moveText();
    B.prevMoves = (seg ? seg + ' ' : '') + `[${B.def.name}: ${gm.name.toLowerCase()} on ${c.sq}]`;
    B.game = new Chess(c.fen); B.startPly = fenPly(c.fen); B.last = { from: c.sq, to: c.sq }; B.hint = null; G.left--; G.cool = 4;
    AU.sfx('capture'); shakeBoard(); B.flash = { sq: c.sq, n: 10 }; burst(c.sq, PIECE_COLS[me].concat(['#ff8a3c', '#ffd23c']), 26, { speed: 1.7 });
    gimAnnounce(gm, { p: PNAME[c.p.type], sq: c.sq }); updCaps(); drawBoard(); setHp(...hpFrom(materialCp()));
    return true;
  }
  if (gm.kind === 'fog') {
    await gimPause();
    const n = gm.turns + G.bonus; G.fog = n + 1; G.left--; G.cool = 6;
    AU.sfx('heal'); gimAnnounce(gm, { n }); drawBoard();
    return false;
  }
  return false;
}
const gimPause = () => new Promise((r) => setTimeout(r, 380));
function drawGimmicks() {
  const G = B.gim; if (!G) return;
  for (const l of G.locks) {
    const [x, y] = sqXY(l.sq);
    if (l.look === 'ice') { // a clear block of ice over the piece
      bx.fillStyle = 'rgba(185,232,255,.55)'; bx.fillRect(x, y, SQ, SQ);
      bx.fillStyle = 'rgba(255,255,255,.9)'; bx.fillRect(x + 1, y + 1, 6, 1); bx.fillRect(x + 1, y + 1, 1, 6); bx.fillRect(x + 3, y + 3, 2, 1); bx.fillRect(x + 12, y + 13, 3, 1); bx.fillRect(x + 14, y + 10, 1, 3);
      bx.strokeStyle = '#e8f8ff'; bx.lineWidth = 1; bx.strokeRect(x + .5, y + .5, SQ - 1, SQ - 1); bx.strokeStyle = '#5fb4f0'; bx.strokeRect(x + 1.5, y + 1.5, SQ - 3, SQ - 3);
      if ((frame >> 4) % 6 === 0) { bx.fillStyle = '#fff'; bx.fillRect(x + 10, y + 3, 1, 3); bx.fillRect(x + 9, y + 4, 3, 1); }
    } else { // thorny vines wrapped around the square and the piece
      const g1 = '#2f6a1c', g2 = '#5fae32', w = Math.round(Math.sin(frame / 25) * .6);
      bx.fillStyle = g1; bx.fillRect(x, y, SQ, 2); bx.fillRect(x, y + SQ - 2, SQ, 2); bx.fillRect(x, y, 2, SQ); bx.fillRect(x + SQ - 2, y, 2, SQ);
      for (let i = 0; i < SQ; i++) { const yy = y + 4 + Math.round(i * .55) + w, yy2 = y + 12 - Math.round(i * .5) - w; bx.fillStyle = g1; bx.fillRect(x + i, yy, 1, 2); bx.fillRect(x + i, yy2, 1, 2); }
      bx.fillStyle = g2; for (const [dx, dy] of [[1, 1], [6, 0], [13, 2], [0, 8], [14, 9], [3, 14], [10, 14], [7, 7]]) bx.fillRect(x + dx, y + dy, 2, 2);
      bx.fillStyle = '#d8e8b0'; for (const [dx, dy] of [[4, 2], [11, 6], [5, 11], [14, 13]]) bx.fillRect(x + dx, y + dy, 1, 1);
      bx.fillStyle = '#e0406a'; bx.fillRect(x + 12, y + 1, 2, 2); bx.fillRect(x + 1, y + 12, 2, 2);
    }
    const n = Math.max(1, l.turns - 1), DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111']; // tiny 3x5 counter
    bx.fillStyle = '#000'; bx.fillRect(x + 11, y - 1, 6, 8); bx.fillStyle = '#fff';
    const dg = DIG[Math.min(5, n)]; for (let k = 0; k < 15; k++) if (dg[k] === '1') bx.fillRect(x + 12 + (k % 3), y + (k / 3 | 0), 1, 1);
  }
  if (G.fog > 0) { // the opponent's side, as the player sees it
    for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) {
      const x = OFF + f * SQ, y = OFF + r * SQ, a = r < 3 ? .78 : .4;
      bx.fillStyle = `rgba(150,140,170,${a})`; bx.fillRect(x, y, SQ, SQ);
    }
    for (let i = 0; i < 9; i++) { const px = OFF + ((i * 37 + frame * .3) % (SQ * 8 + 20)) - 10, py = OFF + (i * 13) % (SQ * 4) + Math.sin(frame / 30 + i) * 3; bx.fillStyle = 'rgba(220,215,235,.35)'; bx.fillRect(Math.round(px), Math.round(py), 14, 5); bx.fillRect(Math.round(px) + 3, Math.round(py) - 2, 8, 2); }
  }
}
function select(sq) { B.sel = sq; B.targets = sq ? legalFrom(sq) : []; drawBoard(); }
function myTurn() { return B && !B.over && !B.busy && !B.anim && B.game.turn() === B.pc; }
function canvasPt(e) { if (on3D()) return Board3D.canvasPt(e); const r = bc.getBoundingClientRect(); return [(e.clientX - r.left) * BS / r.width, (e.clientY - r.top) * BS / r.height]; }
bc.addEventListener('pointerdown', (e) => {
  if (B && B.trick) { e.preventDefault(); const [x, y] = canvasPt(e), sq = xySq(x, y); trickTap(sq); return; }
  if (!myTurn()) return;
  e.preventDefault(); AU.unlock();
  const [x, y] = canvasPt(e), sq = xySq(x, y); if (!sq) return;
  if (B.sel && B.targets.some((m) => m.to === sq)) { tryMove(B.sel, sq); return; }
  const p = B.game.get(sq);
  if (p && p.color === B.pc) {
    select(sq); B.drag = { from: sq, piece: p.color + p.type, x, y, sx: x, sy: y, moved: false };
    try { bc.setPointerCapture(e.pointerId); } catch (_) {}
  } else select(null);
});
bc.addEventListener('pointermove', (e) => {
  if (!B || !B.drag) return;
  const [x, y] = canvasPt(e); B.drag.x = x; B.drag.y = y;
  if (Math.hypot(x - B.drag.sx, y - B.drag.sy) > 3) B.drag.moved = true;
  drawBoard();
});
const endDrag = (e) => {
  if (!B || !B.drag) return;
  const d = B.drag; B.drag = null;
  if (d.moved) { const [x, y] = canvasPt(e), sq = xySq(x, y); if (sq && sq !== d.from && B.targets.some((m) => m.to === sq)) { tryMove(d.from, sq, true); return; } }
  drawBoard();
};
bc.addEventListener('pointerup', endDrag); bc.addEventListener('pointercancel', endDrag);

function choosePromo(color) {
  return new Promise((res) => {
    const el = $('#promo'); el.innerHTML = '';
    for (const t of ['q', 'r', 'b', 'n']) {
      const b = document.createElement('button'); b.setAttribute('aria-label', { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]);
      b.innerHTML = `<img alt="" src="${window.PIECES ? PIECES.url(color + t) : imgURL(pieceImg(color + t), 'pc' + color + t)}">`;
      b.onclick = () => { el.classList.add('hide'); res(t); }; el.appendChild(b);
    }
    el.classList.remove('hide');
  });
}
async function tryMove(from, to, dropped) {
  const cand = B.targets.filter((m) => m.to === to);
  if (!cand.length) return;
  let promo;
  if (cand.some((m) => m.promotion)) { B.busy = true; promo = await choosePromo(B.pc); B.busy = false; }
  B.sel = null; B.targets = []; B.hint = null;
  const m = B.game.move({ from, to, promotion: promo });
  if (!m) { AU.sfx('illegal'); drawBoard(); return; }
  if (!dropped) { B.anim = { from, to, piece: m.color + (m.promotion || m.piece), t0: performance.now(), dur: 120 }; }
  afterMoveFx(m, true); gimAfterMyMove(m); drawBoard();
  if (B.puzzle) { puzzleCheck(m); return; }
  if (checkOver()) return;
  engineTurn();
}
async function engineTurn() {
  B.busy = true; updCaps();
  try { await gimmickTurn(); } catch (e) { console.error(e); }
  if (!B || B.over) return;
  if (B.game.turn() === B.pc) { B.busy = false; updCaps(); drawBoard(); return; } // decree handed the move back to the player
  const t = B.def, g = B.game, t0 = performance.now();
  const think$ = $('#oppTitle'); const keep = think$.textContent; think$.textContent = 'Thinking...';
  const st = window.eloStrength ? eloStrength(t.elo == null ? 1500 : effElo(t.elo)) : { weak: 0, skill: 20, timeMs: 800 };
  let r = null, nb = null;
  if (window.newbieMove && Math.random() < st.weak) nb = newbieMove(g);   // a beginner's move: no calculation
  else {
    try {
      r = await think(g.fen(), { timeMs: t.time || st.timeMs, skill: st.skill, history: g.history().map((m) => m.fenBefore) });
    } catch (e) { console.error(e); }
  }
  if (!B || B.over) return;
  const wait = 450 - (performance.now() - t0); if (wait > 0) await new Promise((x) => setTimeout(x, wait));
  if (!B || B.over) return;
  think$.textContent = keep;
  let m = null;
  if (nb) m = g.move({ from: nb.from, to: nb.to, promotion: nb.promotion });
  else if (r && r.best) m = g.move(r.best);
  if (!m) { const ms = g.moves(); if (!ms.length) { B.busy = false; checkOver(); return; } m = g.move(ms[Math.random() * ms.length | 0]); }
  B.anim = { from: m.from, to: m.to, piece: m.color + (m.promotion || m.piece), t0: performance.now(), dur: 180 };
  if (r) {
    let cp = r.mate != null ? (r.mate > 0 ? -3000 : 3000) : -r.score;
    // score was from engine's side before its move: positive = good for engine
    setHp(...hpFrom(cp));
  } else setHp(...hpFrom(materialCp()));
  afterMoveFx(m, false);
  B.busy = false;
  if (checkOver()) return;
  if (B.gim && B.gim.locks.length && !myMovesUnlocked().length) { B.gim.locks = []; log('The spell breaks: your pieces can move again!', 'g'); }
  updCaps(); drawBoard();
  if (B.joeyAuto > 0) joeyAutoTurn();
}
// Tag in Joey: he plays Corbin's next few moves himself, a bit stronger than the opponent
async function joeyAutoTurn() {
  if (!B || B.over) return;
  B.busy = true; updCaps();
  const g = B.game, opp = effElo(B.def.elo == null ? 1500 : B.def.elo);
  const st = eloStrength(Math.min(2600, Math.max(1600, opp + 500))); // the helper is always far stronger than the opponent
  let r = null;
  try { r = await think(g.fen(), { timeMs: Math.max(900, Math.min(1500, st.timeMs)), skill: 20, history: g.history().map((x) => x.fenBefore) }); } catch (e) {}
  if (!B || B.over) return;
  await new Promise((x) => setTimeout(x, 350));
  if (!B || B.over) return;
  let m = r && r.best ? g.move(r.best) : null;
  if (!m) { const ms = g.moves(); if (!ms.length) { B.busy = false; checkOver(); return; } m = g.move(ms[0]); }
  B.anim = { from: m.from, to: m.to, piece: m.color + (m.promotion || m.piece), t0: performance.now(), dur: 220 };
  B.joeyAuto--;
  log(`Joey plays ${m.san}! ${B.joeyAuto ? '' : 'He hops off the board and hands it back to Corbin.'}`.trim(), 'g');
  afterMoveFx(m, true);
  B.busy = false;
  if (checkOver()) return;
  engineTurn();
}
async function puzzleCheck(m) {
  const pz = B.puzzle, want = pz.moves[B.pzI];
  const ok = m.uci === want || (B.game.isCheckmate());
  if (!ok) {
    B.busy = true; log('Hmm... the stone does not approve. Try again.', 'o'); AU.sfx('illegal');
    await new Promise((x) => setTimeout(x, 650)); if (!B) return;
    B.game.undo(); B.last = null; B.busy = false; updCaps(); drawBoard(); return;
  }
  B.pzI++;
  if (B.pzI >= pz.moves.length || B.game.isCheckmate()) { log('Correct!', 'g'); endBattle('win', `${pz.title} solved.`); return; }
  log('Good move! Keep going.', 'g');
  B.busy = true; updCaps();
  await new Promise((x) => setTimeout(x, 600)); if (!B) return;
  const r = B.game.move(pz.moves[B.pzI]); B.pzI++;
  if (r) { B.anim = { from: r.from, to: r.to, piece: r.color + (r.promotion || r.piece), t0: performance.now(), dur: 180 }; afterMoveFx(r, false); }
  B.busy = false; updCaps(); drawBoard();
}
$('#cHint').onclick = async () => {
  if (!myTurn() || S.items.owl < 1) return;
  S.items.owl--; AU.sfx('item');
  if (B.puzzle) { const u = B.puzzle.moves[B.pzI]; B.hint = { from: u.slice(0, 2), to: u.slice(2, 4) }; log('The owl hoots at the glowing squares.', 'g'); updCaps(); return; }
  await bestMoveHint('owl');
};
async function bestMoveHint(who) {
  B.busy = true; updCaps(); log(who === 'owl' ? 'The owl is thinking...' : 'Joey narrows his eyes at the board...', 'g');
  let r = null; try { r = await think(B.game.fen(), { timeMs: 900, skill: 20, history: B.game.history().map((m) => m.fenBefore) }); } catch (e) {}
  if (!B || B.over) return;
  B.busy = false;
  if (r && r.best) {
    B.hint = { from: r.best.from, to: r.best.to };
    if (lockAt(r.best.from)) log(`(That piece is stuck right now. Look for another good move.)`, 'g');
    log(who === 'owl' ? `The owl suggests ${r.san}.` : `Joey stares hard at ${r.best.from}, then at ${r.best.to}. (${r.san})`, 'g');
    setHp(...hpFrom(r.mate != null ? (r.mate > 0 ? 3000 : -3000) : r.score));
  }
  updCaps(); drawBoard();
}
$('#cUndo').onclick = () => {
  if (!myTurn() || S.items.scroll < 1 || B.puzzle) return;
  const h = B.game.history(); if (h.length < 2) return;
  B.game.undo(); B.game.undo(); S.items.scroll--; AU.sfx('item');
  const h2 = B.game.history(); B.last = h2.length ? h2[h2.length - 1] : null;
  B.sel = null; B.targets = []; B.hint = null; log('The scroll turns back time by one move.', 'g'); updCaps(); drawBoard();
};
$('#cRes').onclick = async () => {
  if (!B || B.over) return;
  const prev = pressHook;
  const r = await ask(B.puzzle ? 'Leave the riddle stone?' : 'Really resign this game?', null);
  pressHook = prev;
  if (r === 0 && B && !B.over) { killWorker(); endBattle('lose', B.puzzle ? 'You step away from the stone.' : 'You resigned.'); }
};

// ---------- Joey's tricks ----------
const sqIdx = (sq) => (8 - +sq[1]) * 8 + (sq.charCodeAt(0) - 97);
const idxSq = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3));
function fenFrom(arr, turn, castling, half, full) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let row = '', e = 0;
    for (let f = 0; f < 8; f++) { const p = arr[r * 8 + f]; if (!p) { e++; continue; } if (e) { row += e; e = 0; } row += p.color === 'w' ? p.type.toUpperCase() : p.type; }
    rows.push(row + (e || ''));
  }
  const at = (sq, t, c) => { const p = arr[sqIdx(sq)]; return p && p.type === t && p.color === c; };
  let cs = '';
  if (castling.includes('K') && at('e1', 'k', 'w') && at('h1', 'r', 'w')) cs += 'K';
  if (castling.includes('Q') && at('e1', 'k', 'w') && at('a1', 'r', 'w')) cs += 'Q';
  if (castling.includes('k') && at('e8', 'k', 'b') && at('h8', 'r', 'b')) cs += 'k';
  if (castling.includes('q') && at('e8', 'k', 'b') && at('a8', 'r', 'b')) cs += 'q';
  return `${rows.join('/')} ${turn} ${cs || '-'} - ${half} ${full}`;
}
function tryFen(fen) { try { const g = new Chess(fen); return g.fen ? g : null; } catch (e) { return null; } }
// Position after a trick. passTurn: the trick counts as Corbin's move.
function trickFen(mutate, passTurn) {
  const f = B.game.fen().split(' '), arr = B.game.board().map((p) => (p ? { type: p.type, color: p.color } : null));
  mutate(arr);
  const turn = passTurn ? (f[1] === 'w' ? 'b' : 'w') : f[1];
  const full = passTurn && f[1] === 'b' ? +f[5] + 1 : +f[5];
  const fen = fenFrom(arr, turn, f[2], passTurn ? 0 : +f[4], full);
  const g = tryFen(fen);
  if (!g) return null;
  if (!g.moves().length && !g.isCheckmate()) return null; // never trick the game into a stalemate
  return fen;
}
const PNAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
function pounceCands() {
  const them = B.pc === 'w' ? 'b' : 'w', out = [];
  B.game.board().forEach((p, i) => {
    if (!p || p.color !== them || !'pnbr'.includes(p.type)) return;
    const fen = trickFen((a) => { a[i] = null; }, false);
    if (fen) out.push({ sq: idxSq(i), fen, desc: `${PNAME[p.type]} on ${idxSq(i)} swatted away` });
  });
  return out;
}
function leapCands() {
  const out = [], b = B.game.board();
  b.forEach((p, i) => {
    if (!p || p.color !== B.pc || p.type === 'k') return;
    const f0 = i % 8, r0 = i >> 3;
    for (const [df, dr] of KNIGHT) {
      const f = f0 + df, r = r0 + dr; if (f < 0 || f > 7 || r < 0 || r > 7) continue;
      const j = r * 8 + f, t = b[j];
      if (t && (t.color === B.pc || t.type === 'k')) continue;
      if (p.type === 'n') continue; // a knight already leaps; give other pieces the trick
      const promo = p.type === 'p' && (r === 0 || r === 7);
      const fen = trickFen((a) => { a[j] = promo ? { type: 'q', color: p.color } : a[i]; a[i] = null; }, true);
      if (fen) out.push({ from: idxSq(i), sq: idxSq(j), fen, piece: p.color + (promo ? 'q' : p.type), desc: `${PNAME[p.type]} leaps ${idxSq(i)}-${idxSq(j)}${t ? `, catching a ${PNAME[t.type]}` : ''}${promo ? ' and becomes a queen' : ''}` });
    }
  });
  return out;
}
function graveyard() {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, cnt = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const p of B.game.board()) if (p && p.color === B.pc && cnt[p.type] !== undefined) cnt[p.type]++;
  return ['q', 'r', 'b', 'n', 'p'].filter((t) => cnt[t] < start[t]);
}
function reviveCands(type) {
  const out = [], b = B.game.board(), back = B.pc === 'w' ? [7, 6] : [0, 1];
  for (const r of back) for (let f = 0; f < 8; f++) {
    const j = r * 8 + f; if (b[j]) continue;
    if (type === 'p' && r !== back[1]) continue;
    const fen = trickFen((a) => { a[j] = { type, color: B.pc }; }, true);
    if (fen) out.push({ sq: idxSq(j), fen, desc: `a ${PNAME[type]} returns on ${idxSq(j)}` });
  }
  return out;
}
function cancelTrick(msg) { if (!B || !B.trick) return; B.trick = null; log(msg || 'Joey loses interest and licks a paw.', 'g'); updCaps(); drawBoard(); }
async function joeyMenu() {
  if (!B || B.puzzle || B.over) return;
  if (B.trick) { cancelTrick(); return; }
  if (!myTurn()) return;
  select(null);
  const it = S.items;
  const r = await menu([
    { label: B.stareUsed ? "Joey's stare (used)" : "Joey's stare (free)", note: 'Once per battle Joey stares at the best move.', disabled: B.stareUsed },
    { label: `Fish Treat x${it.fish}`, note: 'Joey pounces: remove an enemy pawn, knight, bishop or rook. Does not use your turn.', disabled: it.fish < 1 },
    { label: `Yarn Ball x${it.yarn}`, note: 'Cat leap: one of your pieces jumps like a knight. Uses your turn.', disabled: it.yarn < 1 },
    { label: `Ninth Life x${it.life}`, note: 'Bring a captured piece back to your back two rows. Uses your turn.', disabled: it.life < 1 || !graveyard().length },
    { label: B.def.joey ? 'Tag in Joey (he is playing!)' : B.tagUsed ? 'Tag in Joey (used)' : 'Tag in Joey (free)', note: 'Once per battle Joey takes over and plays your next 3 moves himself.', disabled: !!B.def.joey || B.tagUsed },
    { label: 'Never mind' }
  ], { top: true });
  if (!B || !myTurn()) return;
  if (r === 0) { B.stareUsed = true; AU.sfx('select'); await bestMoveHint('joey'); return; }
  if (r === 4) { B.tagUsed = true; B.joeyAuto = 3; AU.sfx('encounter'); log('Joey leaps onto the board! "Mrrp. Let me handle this."', 'g'); joeyAutoTurn(); return; }
  let cands = [], stage = 'target', ghost = null, item = null, type = null;
  if (r === 1) { item = 'fish'; cands = pounceCands(); }
  else if (r === 2) { item = 'yarn'; cands = leapCands(); stage = 'pick'; }
  else if (r === 3) {
    item = 'life'; const g = graveyard();
    if (g.length === 1) type = g[0];
    else {
      const k = await menu(g.map((t) => ({ label: PNAME[t][0].toUpperCase() + PNAME[t].slice(1) })).concat([{ label: 'Never mind' }]), { top: true });
      if (k < 0 || k >= g.length || !B) return; type = g[k];
    }
    cands = reviveCands(type); ghost = B.pc + type;
  } else return;
  if (!cands.length) { log("Joey looks around, but there is nowhere for that trick right now.", 'g'); return; }
  B.trick = { item, stage, cands, all: cands, ghost, type };
  log(r === 1 ? 'Joey crouches, tail swishing. Tap an enemy piece to pounce!' : r === 2 ? 'Joey bats the yarn. Tap one of your pieces to make it leap.' : `Tap a glowing square to bring back your ${PNAME[type]}.`, 'g');
  AU.sfx('select'); updCaps(); drawBoard();
}
function trickTap(sq) {
  const t = B.trick; if (!sq) return cancelTrick();
  if (t.stage === 'pick') {
    const mine = t.all.filter((c) => c.from === sq);
    if (!mine.length) return cancelTrick();
    t.from = sq; t.stage = 'target'; t.cands = mine; AU.sfx('blip'); drawBoard(); return;
  }
  const c = t.cands.find((q) => q.sq === sq);
  if (!c) { if (t.item === 'yarn') { const mine = t.all.filter((q) => q.from === sq); if (mine.length) { t.from = sq; t.cands = mine; drawBoard(); return; } } return cancelTrick(); }
  applyTrick(t, c);
}
function applyTrick(t, c) {
  S.items[t.item]--;
  const segment = moveText();
  const g = new Chess(c.fen);
  B.prevMoves = (segment ? segment + ' ' : '') + `[Joey: ${c.desc}]`;
  B.game = g; B.startPly = fenPly(c.fen); B.trick = null; B.sel = null; B.targets = []; B.hint = null;
  if (t.item === 'fish') { B.last = { from: c.sq, to: c.sq }; AU.sfx('capture'); B.flash = { sq: c.sq, n: 10 }; burst(c.sq, ['#46446a', '#2c2a44', '#ffffff', '#8fae3a'], 20, { speed: 1.5 }); log(`Joey pounces! The ${c.desc}.`, 'g'); }
  else if (t.item === 'yarn') { B.last = { from: c.from, to: c.sq }; B.anim = { from: c.from, to: c.sq, piece: c.piece, t0: performance.now(), dur: 260 }; AU.sfx('promote'); log(`Boing! The ${c.desc}.`, 'g'); }
  else { B.last = { from: c.sq, to: c.sq }; AU.sfx('heal'); burst(c.sq, ['#ff9ad5', '#ffffff', '#ffd1f4'], 18, { speed: .8, up: 1.2, g: .02, life: 30 }); log(`Nine lives! ${c.desc[0].toUpperCase() + c.desc.slice(1)}.`, 'g'); }
  if (Math.random() < .6) { const q = B.def.quips || {}; log(`${B.def.name}: ${pick(['Hey! Is that cat allowed to do that?', 'No fair, a cat!', 'What a fluffy menace.', 'Shoo, kitty!'])}`, 'o'); }
  updCaps(); drawBoard();
  if (checkOver()) return;
  if (t.item !== 'fish') engineTurn();
}
$('#cJoey').onclick = () => joeyMenu();
// keyboard in battle: B = deselect, A = nothing
const battleKeys = (k) => { if (mode === 'battle' && B && !pressHook && k === 'b') { if (B.trick) cancelTrick(); else select(null); } };

// =====================================================================
// ENDING / TITLE / BOOT
// =====================================================================
async function ending() {
  AU.music('ending');
  await say(['The Black King topples. A deep chime rolls across Rankfall...', 'Tick. Tock. Every clock in the kingdom starts again.',
    'Bram\'s bread finishes baking. Pip tells everyone he helped. For once, it is true. Elder Rowan smiles.', 'Corbin, hero of Pawnbrook, has restored the crown of Rankfall!']);
  if (S.flags.wk_reveal) await say(WD.WK.ending);
  S.done = 1; save();
  await say([`Battles won: ${S.wins}. Battles lost: ${S.losses}. Coins: ${S.coins}.`, 'THE END. Thank you for playing Checkmate Quest!', 'You can keep exploring and rematch the riddle stones.']);
}
const tscene = $('#tscene'), tx = tscene.getContext('2d');
const tstars = $('#tstars'), sx = tstars.getContext('2d'), STARS = Array.from({ length: 70 }, () => [Math.random(), Math.random() * .8, Math.random() * 6, Math.random() < .2 ? 2 : 1]);
function drawStars() {
  const w = tstars.width = Math.ceil(tstars.clientWidth / 3) || 130, h = tstars.height = Math.ceil(tstars.clientHeight / 3) || 280;
  for (const [x, y, ph, sz] of STARS) { const a = .35 + .65 * Math.max(0, Math.sin(performance.now() / 700 + ph)); sx.fillStyle = `rgba(220,225,255,${a.toFixed(2)})`; sx.fillRect(Math.round(x * w), Math.round(y * h), sz, sz); }
}
function drawTitle() {
  if (mode !== 'title') return;
  tx.imageSmoothingEnabled = false;
  drawStars();
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) { tx.fillStyle = (x + y) % 2 ? '#5a3f74' : '#c9b8d8'; tx.fillRect(x * 16, y * 16, 16, 16); }
  const g = tx.createLinearGradient(0, 0, 0, 80); g.addColorStop(0, 'rgba(13,11,28,.85)'); g.addColorStop(.5, 'rgba(13,11,28,.1)'); g.addColorStop(1, 'rgba(13,11,28,.6)');
  tx.fillStyle = g; tx.fillRect(0, 0, 160, 80);
  const b = Math.sin(performance.now() / 300) > 0 ? 1 : 0;
  tx.drawImage(portImg('hero'), 18, 30 + b, 32, 32);
  tx.drawImage(portImg('boss_final'), 110, 30 - b, 32, 32);
  tx.drawImage(pieceImg('wk'), 56, 46); tx.drawImage(pieceImg('bk'), 88, 46);
  tx.drawImage(pieceImg('wn'), 66, 20 - b); tx.drawImage(pieceImg('bq'), 78, 20 + b);
  requestAnimationFrame(drawTitle);
}
function startGame(st, diff) {
  S = Object.assign(fresh(), st || {}); if (diff) S.diff = diff; if (!st) S.joey = 1; S.items = Object.assign({ owl: 0, scroll: 0, fish: 0, yarn: 0, life: 0 }, S.items); S.flags = S.flags || {};
  S.costumes = S.costumes || []; S.trophies = S.trophies || {}; S.best = S.best || { elo: S.elo, joeyElo: S.joeyElo };
  for (const id of ['ginger', 'sardine', 'snowpaw', 'mittens']) { const d = findDef(id), c = d && d.trainer.costume; if (c && S.flags['t:' + id] && !S.costumes.includes(c)) S.costumes.push(c); }
  $('#title').classList.add('hide'); mode = 'walk'; load3D();
  loadMap(S.map, S.x, S.y, S.dir); render(); screen.focus();
  if (!st) runScript(async () => { await waitF(20); await say(['Corbin! Corbin, wake up! Come and talk to me.'], 'Mom'); });
  else if (!S.joey) runScript(async () => {
    S.joey = 1; J = { x: P.x, y: P.y, px: P.px, py: P.py, dir: P.dir, moving: false, f: 0, sprite: 'joey', joey: 1 };
    give({ fish: 1, yarn: 1, life: 1 }); save(); joeyHeart = frame + 90; AU.sfx('item');
    await waitF(20);
    await say(['Mrrrp! A big fluffy black cat trots up and sits on your foot.', 'It is Joey! He has decided to come along on your adventure.',
      'Joey brought a Fish Treat, a Yarn Ball and a Ninth Life. Tap the Joey button in a battle to use his tricks.']);
  });
}
function showTitle() {
  mode = 'title'; setKeys(); $('#title').classList.remove('hide'); $('#hud').classList.add('hide'); $('#menuBtn').classList.add('hide');
  const sv = loadSave(); $('#tCont').disabled = !sv; (sv ? $('#tCont') : $('#tNew')).focus();
  AU.music('title'); drawTitle();
}
const sndLabel = () => { $('#tSnd').textContent = AU.muted ? 'Sound: off' : 'Sound: on'; };
$('#tSnd').onclick = () => { AU.unlock(); AU.setMuted(!AU.muted); sndLabel(); AU.sfx('select'); };
sndLabel();
$('#tCont').onclick = () => { AU.unlock(); const sv = loadSave(); if (sv) startGame(sv); };
$('#tNew').onclick = async () => {
  AU.unlock();
  if (loadSave()) {
    $('#title').classList.add('hide'); mode = 'script';
    const r = await ask('Start over? Your saved journey will be erased.', null, ['Start over', 'Keep it']);
    if (r !== 0) { showTitle(); return; }
  }
  $('#title').classList.add('hide'); mode = 'script';
  const k = await chooseDifficulty('Choose a difficulty. Opponents are rated like chess players; you can change this any time from the menu.');
  if (!k) { showTitle(); return; }
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  startGame(null, k);
};
// title keyboard
const titleHook = (k) => {
  if (mode !== 'title') return;
  if (k === 'up' || k === 'down') { const b = [...document.querySelectorAll('#title .btn:not([disabled])')]; const i = b.indexOf(document.activeElement); b[(i + (k === 'up' ? -1 : 1) + b.length) % b.length].focus(); AU.sfx('blip'); }
  if (k === 'a' || k === 'start') { const a = document.activeElement; if (a && a.closest('#title')) a.click(); }
};

// read-only peek for automated tests
window.__cq = { get npcNames() { return npcs.map((q) => q.d.name); }, get music() { return AU._state ? AU._state().wanted : null; }, get battle() { return B; }, get on3D() { return on3D(); }, sq3d: (sq) => on3D() ? Board3D.sqClient(sq) : null, get state() { return S; }, get mode() { return mode; }, get map() { return S && S.map; },
  get amb() { return amb.length; },
  _gim() { if (B && B.gim) B.gim.force = true; },
  _battle(id, fen, pre) { const d = findDef(id); runScript(() => battle(d.trainer, 'battle'));
    if (fen) setTimeout(() => { B.game = new Chess(fen); B.startPly = fenPly(fen); if (pre) B.game.move(pre); updCaps(); drawBoard(); }, 1800); },
  _end(r) { if (B && !B.over) endBattle(r, 'test'); }, _burst(sq) { burst(sq, PIECE_COLS.b.concat(['#ffd23c', '#ffffff']), 24, { speed: 1.5 }); if (B) B.flash = { sq, n: 10 }; },
  tapTile(tx, ty) { const r = cv.getBoundingClientRect(); tapAt(r.left + (tx * TS + 8 - lastCam[0]) * scale, r.top + (ty * TS + 8 - lastCam[1]) * scale); } };
// hot reload state
try { window.claude?.hot?.snapshot(() => ({ save: S, playing: mode !== 'title' })); } catch (e) {}
function boot(data) {
  resize();
  if (data && data.save && data.playing) startGame(data.save); else showTitle();
  requestAnimationFrame(loop);
}
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
}
