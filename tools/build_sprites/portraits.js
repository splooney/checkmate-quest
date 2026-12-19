'use strict';
// 32x32 battle portraits (busts), built from shapes then outlined.
const { grid, put, get, rect, ell, poly, line, outline, toRows, stamp, enhance, volume } = require('./lib');

const W = 32;
const P = () => grid(W, W);
const notT = (x, y, v) => v !== '.';
const isC = (...cs) => (x, y, v) => cs.includes(v);

function shoulders(g, c, cs, opts = {}) {
  const top = opts.top || 23.5;
  poly(g, [[1, 32], [3, 27], [8, top], [24, top], [29, 27], [31, 32]], c);
  poly(g, [[20, top], [24, top], [29, 27], [31, 32], [22, 32]], cs, isC(c));
}
function neck(g, S, s) {
  rect(g, 13, 19, 18, 25, S);
  rect(g, 16, 19, 18, 25, s);
  rect(g, 13, 19, 18, 20, s);
}
function head(g, S, s, opts = {}) {
  const cy = opts.cy || 13, ry = opts.ry || 8.5, rx = opts.rx || 7.5;
  // ears
  ell(g, 8, cy + 1, 1.6, 2.2, S);
  ell(g, 23, cy + 1, 1.6, 2.2, s);
  ell(g, 15.5, cy, rx, ry, s);
  ell(g, 15, cy - 0.5, rx - 0.9, ry - 0.6, S);
  // jaw shading
  for (let x = 10; x <= 21; x++) if (get(g, x, Math.round(cy + ry - 1)) === S) put(g, x, Math.round(cy + ry - 1), s);
}
function face(g, o = {}) {
  const y = o.eyeY || 13;
  const pupil = o.pupil || 'U';
  const white = o.white || 'w';
  const lash = o.lash || 'k';
  // eyes: 3 wide with pupil in middle-right (looking slightly to the viewer's left)
  for (const ex of [10, 19]) {
    put(g, ex, y - 1, lash); put(g, ex + 1, y - 1, lash); put(g, ex + 2, y - 1, lash);
    put(g, ex, y, white); put(g, ex + 1, y, pupil); put(g, ex + 2, y, pupil);
    put(g, ex, y + 1, white); put(g, ex + 1, y + 1, pupil); put(g, ex + 2, y + 1, o.pupil2 || pupil);
    if (o.glint !== false) put(g, ex + 1, y, 'w');
  }
  if (o.brow) {
    const by = y - 3 + (o.browDy || 0);
    for (let i = 0; i < 4; i++) { put(g, 9 + i, by + (o.angry ? (i >> 1) : 0), o.brow); put(g, 19 + i, by + (o.angry ? (1 - (i >> 1)) : 0), o.brow); }
  }
  // nose
  const s = o.s || 's';
  put(g, 16, y + 3, s); put(g, 16, y + 4, s); put(g, 15, y + 4, s);
  // mouth
  if (o.mouth !== false) {
    const my = y + 7;
    const mc = o.mouthC || 'R';
    if (o.grin) { for (let x = 13; x <= 18; x++) put(g, x, my, mc); put(g, 12, my - 1, mc); put(g, 19, my - 1, mc); for (let x = 14; x <= 17; x++) put(g, x, my - 1, 'w'); }
    else if (o.frown) { for (let x = 14; x <= 17; x++) put(g, x, my, mc); put(g, 13, my + 1, mc); put(g, 18, my + 1, mc); }
    else { for (let x = 14; x <= 17; x++) put(g, x, my, mc); }
  }
  if (o.blush) { put(g, 10, y + 4, 'p'); put(g, 11, y + 4, 'p'); put(g, 20, y + 4, 'p'); put(g, 21, y + 4, 'p'); }
}
// darken pixels of colours `a` that touch colours `b` (inner separation lines)
function edge(g, a, b, c) {
  const hit = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    if (!a.includes(g[y][x])) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => b.includes(get(g, x + dx, y + dy)))) hit.push([x, y]);
  }
  for (const [x, y] of hit) g[y][x] = c;
}
function finish(g, extra) {
  outline(g, 'k');
  if (extra) extra(g);
  // 16-bit pass: soft two-band shading from the top-left, rim light and selective outlines
  const keep = ['w', 'j', '>'];
  return toRows(enhance(volume(g, { keep }), { bands: true, keep }));
}

const PORTRAITS = {};

// ---------- HERO (Corbin, 14: lanky, goggles on forehead, teal coat) ----------
PORTRAITS.hero = (() => {
  const g = P();
  // cape-free slim shoulders in a slightly oversized teal coat
  poly(g, [[3, 32], [5, 27], [10, 24], [22, 24], [26, 27], [28, 32]], 't');
  poly(g, [[20, 24], [22, 24], [26, 27], [28, 32], [21, 32]], '=', isC('t'));
  // satchel strap across the chest
  line(g, 7, 26, 24, 32, 'b'); line(g, 7, 27, 23, 32, 'b'); line(g, 8, 28, 20, 32, 'B', isC('b'));
  // gold front trim
  rect(g, 15, 26, 15, 31, 'F'); put(g, 16, 26, 'N');
  // chess-knight pin on the left chest
  put(g, 10, 28, 'w'); put(g, 11, 28, 'w'); put(g, 10, 29, 'w'); put(g, 11, 29, 'l'); put(g, 10, 30, 'l'); put(g, 11, 30, 'l'); put(g, 9, 29, 'g');
  neck(g, 'S', 's');
  // cream scarf tucked under the high collar
  poly(g, [[11, 22], [21, 22], [22, 25], [10, 25]], 'i');
  poly(g, [[16, 22], [21, 22], [22, 25], [16, 25]], 'y', isC('i'));
  // high collar flaps with gold edge
  poly(g, [[7, 25], [10, 19], [13, 21], [13, 26]], 't');
  poly(g, [[25, 25], [22, 19], [19, 21], [19, 26]], 't');
  line(g, 10, 19, 13, 21, 'F'); line(g, 22, 19, 19, 21, 'F');
  line(g, 7, 25, 13, 26, 'F'); line(g, 25, 25, 19, 26, 'F');
  head(g, 'S', 's', { rx: 7, ry: 8.5, cy: 13.5 });
  // hair: dark, messy, swept back
  ell(g, 15.5, 8.5, 8.6, 6, 'B', (x, y) => y <= 10);
  poly(g, [[7, 10], [5, 5], [10, 6]], 'B');
  poly(g, [[11, 5], [13, -1], [17, 4]], 'B');
  poly(g, [[16, 4], [22, 0], [23, 7]], 'B');
  poly(g, [[21, 5], [28, 6], [24, 11]], 'B');
  poly(g, [[22, 8], [27, 12], [23, 14]], 'B');
  poly(g, [[8, 8], [6, 14], [8, 14]], 'B');
  ell(g, 20, 6, 4, 4, 'z', isC('B'));
  for (const [x, y] of [[12, 2], [13, 3], [14, 3], [11, 4]]) put(g, x, y, 'n');
  // brass goggles pushed up onto the forehead, with a strap around the hair
  rect(g, 6, 8, 25, 9, 'n');
  for (const cx of [11.5, 19.5]) {
    ell(g, cx, 8.5, 3.6, 3, 'N');
    ell(g, cx, 8.5, 3, 2.4, 'F');
    ell(g, cx, 8.5, 2.1, 1.6, 'c');
    put(g, Math.floor(cx) - 1, 7, 'w'); put(g, Math.floor(cx), 7, 'w');
    put(g, Math.floor(cx) + 1, 9, 'C');
  }
  rect(g, 15, 8, 16, 9, 'F');
  // loose fringe over the forehead, under the goggles
  poly(g, [[8, 11], [24, 11], [23, 12], [21, 12], [19, 13], [17, 12], [14, 12], [12, 12], [10, 13], [8, 13]], 'B');
  face(g, { eyeY: 14, brow: 'B', browDy: -1, blush: true, glint: true });
  // eyes: bright and large; a determined little smile
  return finish(g);
})();

// ---------- WHITE KNIGHT (masked rival) ----------
PORTRAITS.white_knight = (() => {
  const g = P();
  // flowing cape, pale blue lining, behind the shoulders
  poly(g, [[0, 32], [2, 22], [8, 20], [24, 20], [30, 22], [32, 32]], 'w');
  poly(g, [[0, 32], [2, 22], [6, 21], [8, 32]], 'c');
  poly(g, [[26, 21], [30, 22], [32, 32], [24, 32]], 'c');
  poly(g, [[0, 32], [2, 22], [3, 22], [5, 32]], 'C', isC('c'));
  poly(g, [[28, 22], [30, 22], [32, 32], [29, 32]], 'C', isC('c'));
  // slim silver plate shoulders
  poly(g, [[6, 32], [7, 27], [10, 24], [22, 24], [25, 27], [26, 32]], 'w');
  poly(g, [[20, 24], [22, 24], [25, 27], [26, 32], [20, 32]], 'l', isC('w'));
  ell(g, 7, 26.5, 3.5, 2.6, 'l'); ell(g, 24.5, 26.5, 3.5, 2.6, 'g');
  put(g, 6, 25, 'w'); put(g, 7, 25, 'w');
  // gorget and breastplate ridge with blue tabard strip
  rect(g, 14, 20, 17, 25, 'l'); rect(g, 17, 20, 17, 25, 'g');
  rect(g, 15, 27, 16, 32, 'C'); rect(g, 16, 27, 16, 32, 'u');
  // chess-knight crest on the chest
  for (const [x, y] of [[15, 29], [16, 29], [14, 30], [15, 30]]) put(g, x, y, 'w');
  // smooth helm: slim egg-shape, no face at all
  ell(g, 15.5, 12.5, 7.4, 9.2, 'l', (x, y) => y < 22);
  ell(g, 15, 12, 6.6, 8.4, 'w', isC('l'));
  ell(g, 19.5, 14, 3.4, 7, 'l', isC('w'));
  ell(g, 12, 8, 2, 3, 'w');
  // silver brow rim and chin line
  rect(g, 9, 9, 22, 9, 'g'); rect(g, 12, 20, 19, 20, 'g');
  // two narrow dark eye slits
  rect(g, 10, 13, 14, 14, 'k'); rect(g, 17, 13, 21, 14, 'k');
  put(g, 11, 13, 'K'); put(g, 18, 13, 'K');
  put(g, 12, 14, 'c'); put(g, 19, 14, 'c');
  // subtle breath slits so the visor reads as a mask
  for (const y of [17, 18]) { put(g, 15, y, 'g'); put(g, 16, y, 'g'); }
  // horse-head crest and pale blue plume flowing back
  poly(g, [[13, 6], [14, 1], [17, -2], [20, 1], [19, 5]], 'g');
  poly(g, [[14, 5], [15, 1], [17, -1], [18, 1], [18, 5]], 'l');
  poly(g, [[19, 1], [25, 3], [29, 9], [28, 14], [25, 9], [20, 5]], 'c');
  poly(g, [[24, 5], [29, 9], [28, 14], [25, 9]], 'C', isC('c'));
  return finish(g);
})();

// ---------- PIP (village kid, ~10) ----------
PORTRAITS.pip = (() => {
  const g = P();
  shoulders(g, 'e', 'E', { top: 23 });
  // tunic collar and a pocket with a wooden pawn toy
  poly(g, [[12, 24.5], [20, 24.5], [16, 28]], 'S');
  rect(g, 21, 27, 26, 31, 'E');
  rect(g, 21, 27, 26, 27, 'd');
  ell(g, 23.5, 24.5, 1.5, 1.5, 'o'); rect(g, 23, 26, 24, 27, 'b'); rect(g, 22, 28, 25, 28, 'o'); put(g, 23, 24, 'q');
  neck(g, 'S', 's');
  head(g, 'S', 's', { rx: 7.2, ry: 8, cy: 14 });
  // messy sandy hair
  ell(g, 15.5, 9, 8.6, 5.5, 'o', (x, y) => y <= 11);
  poly(g, [[8, 10], [6, 5], [11, 7]], 'o');
  poly(g, [[11, 6], [12, 1], [16, 5]], 'o');
  poly(g, [[15, 5], [19, 0], [21, 6]], 'o');
  poly(g, [[20, 6], [26, 4], [24, 11]], 'o');
  poly(g, [[8, 10], [24, 10], [22, 13], [19, 11], [17, 13], [14, 11], [11, 13], [9, 12]], 'o');
  ell(g, 22, 9, 4, 5, 'b', isC('o'));
  for (const [x, y] of [[12, 3], [13, 4], [14, 5], [18, 2], [10, 7]]) put(g, x, y, 'q');
  face(g, { eyeY: 14, brow: 'b', browDy: 0, mouthC: 'R', pupil: 'n', frown: true });
  // flushed red cheeks and freckles
  for (const [x, y] of [[10, 18], [11, 18], [10, 19], [21, 18], [22, 18], [22, 19]]) put(g, x, y, 'A');
  for (const [x, y] of [[12, 17], [14, 18], [18, 18], [20, 17]]) put(g, x, y, 'b');
  return finish(g);
})();

// ---------- ELDER ----------
PORTRAITS.elder = (() => {
  const g = P();
  shoulders(g, 'v', 'V');
  neck(g, 'S', 's');
  head(g, 'S', 's');
  // bald shine + white side hair
  put(g, 12, 6, 'w'); put(g, 13, 6, 'w'); put(g, 12, 7, 'w');
  ell(g, 7.5, 12, 2.5, 5, 'l'); ell(g, 23.5, 12, 2.5, 5, 'g');
  ell(g, 7, 11, 1.5, 3, 'w');
  face(g, { brow: 'w', mouth: false, pupil: 'G' });
  // wrinkles
  put(g, 12, 9, 's'); put(g, 13, 9, 's'); put(g, 18, 9, 's'); put(g, 19, 9, 's');
  // big beard
  poly(g, [[8, 16], [11, 18], [15, 17], [16, 17], [20, 18], [23, 16], [23, 22], [20, 28], [16, 31], [15, 31], [11, 28], [8, 22]], 'w');
  poly(g, [[18, 18], [23, 16], [23, 22], [20, 28], [16, 31]], 'l', isC('w'));
  // mustache
  poly(g, [[10, 18], [15, 16.5], [16, 16.5], [21, 18], [20, 19.5], [16, 18.5], [15, 18.5], [11, 19.5]], 'w');
  put(g, 15, 20, 'R'); put(g, 16, 20, 'R');
  for (const [x, y] of [[12, 22], [14, 25], [18, 23], [16, 27], [11, 20]]) put(g, x, y, 'l');
  // staff top peeking at right
  rect(g, 27, 8, 28, 31, 'b'); rect(g, 28, 8, 28, 31, 'B');
  ell(g, 27.5, 6, 2.5, 2.5, 'c'); put(g, 27, 5, 'w');
  return finish(g);
})();

// ---------- RANGER ----------
PORTRAITS.ranger = (() => {
  const g = P();
  shoulders(g, 'E', 'd');
  // hood shape behind head
  ell(g, 15.5, 13, 11, 12, 'e', (x, y) => y < 26);
  ell(g, 23, 15, 5, 11, 'E', isC('e'));
  neck(g, 'S', 's');
  head(g, 'S', 's', { rx: 7, ry: 8.5, cy: 14 });
  // hood rim over forehead
  ell(g, 15.5, 6, 9, 5, 'e', (x, y) => y <= 9);
  poly(g, [[7, 9], [24, 9], [23, 11], [8, 11]], 'e');
  ell(g, 15.5, 6, 9, 5, 'E', (x, y, v) => v === 'e' && x > 19);
  // auburn hair strands
  poly(g, [[8, 11], [12, 11], [9, 16]], 'O'); poly(g, [[19, 11], [23, 11], [23, 16]], 'b');
  face(g, { eyeY: 14, brow: 'b', pupil: 'E' });
  // quiver strap + leaf clasp
  line(g, 9, 24, 21, 31, 'b'); line(g, 10, 24, 22, 31, 'B');
  put(g, 15, 23, 'L'); put(g, 16, 23, 'L'); put(g, 16, 22, 'L');
  // bow tip and arrows
  rect(g, 26, 18, 26, 22, 'o'); put(g, 25, 17, 'w'); put(g, 27, 17, 'w'); put(g, 26, 16, 'l');
  return finish(g);
})();

// ---------- SAILOR ----------
PORTRAITS.sailor = (() => {
  const g = P();
  shoulders(g, 'w', 'l');
  // stripes
  for (const y of [26, 29]) for (let x = 0; x < 32; x++) if (get(g, x, y) === 'w' || get(g, x, y) === 'l') put(g, x, y, 'u');
  // collar
  poly(g, [[8, 23.5], [24, 23.5], [16, 30]], 'u');
  poly(g, [[13, 23.5], [19, 23.5], [16, 28]], 'S');
  rect(g, 15, 27, 16, 28, 'r');
  neck(g, 'S', 's');
  head(g, 'S', 's');
  // hair sides
  ell(g, 15.5, 9, 8.5, 4, 'b', (x, y) => y >= 7);
  rect(g, 7, 9, 9, 14, 'b'); rect(g, 22, 9, 24, 14, 'B');
  // sailor cap
  ell(g, 15.5, 7, 9.5, 4.5, 'w', (x, y) => y <= 8);
  rect(g, 6, 7, 25, 9, 'u');
  rect(g, 6, 9, 25, 9, 'U');
  ell(g, 19, 5, 5, 2.5, 'l', isC('w'));
  put(g, 14, 3, 'w');
  face(g, { brow: 'B', grin: true, blush: true });
  // stubble
  for (const [x, y] of [[12, 19], [19, 19], [14, 21], [17, 21]]) put(g, x, y, 's');
  return finish(g);
})();

// ---------- FROST ----------
PORTRAITS.frost = (() => {
  const g = P();
  shoulders(g, 'c', 'C');
  ell(g, 15.5, 12, 11, 13, 'c', (x, y) => y < 26);
  ell(g, 23, 14, 5, 12, 'C', isC('c'));
  // pointed cowl
  poly(g, [[10, 2], [16, -2], [22, 2]], 'c');
  neck(g, 'i', 'l');
  head(g, 'i', 'l', { rx: 7, cy: 14 });
  ell(g, 15.5, 7, 9, 5, 'c', (x, y) => y <= 9);
  poly(g, [[7, 9], [24, 9], [22, 11], [9, 11]], 'c');
  ell(g, 15.5, 7, 9, 5, 'C', (x, y, v) => v === 'c' && x > 20);
  // white hair
  poly(g, [[8, 11], [13, 11], [9, 18]], 'w'); poly(g, [[18, 11], [23, 11], [23, 18]], 'l');
  edge(g, ['c', 'C'], ['i', 'l', 'w'], 'C');
  face(g, { eyeY: 14, brow: 'l', pupil: 'C', mouthC: 'u', s: 'l' });
  // ice crystal gem
  put(g, 15, 5, 'w'); put(g, 16, 5, 'w'); put(g, 15, 4, 'c'); put(g, 16, 6, 'C'); put(g, 15, 6, 'c'); put(g, 16, 4, 'w');
  // snowflake clasp
  for (const [x, y] of [[15, 25], [16, 25], [15, 24], [16, 26], [14, 25], [17, 25]]) put(g, x, y, 'w');
  return finish(g);
})();

// ---------- KNIGHT ----------
PORTRAITS.knight = (() => {
  const g = P();
  shoulders(g, 'l', 'g');
  // pauldrons
  ell(g, 5, 27, 5, 4, 'l'); ell(g, 26, 27, 5, 4, 'g');
  ell(g, 4, 26, 2, 1.5, 'w');
  // tabard
  poly(g, [[10, 24], [21, 24], [20, 32], [11, 32]], 'C');
  poly(g, [[16, 24], [21, 24], [20, 32], [16, 32]], 'u', isC('C'));
  rect(g, 15, 26, 16, 31, 'f'); rect(g, 13, 27, 18, 28, 'f');
  // helmet
  ell(g, 15.5, 13, 9.5, 11, 'l', (x, y) => y < 24);
  ell(g, 20, 14, 6, 10, 'g', isC('l'));
  ell(g, 12, 7, 3, 3, 'w', isC('l'));
  // face opening (T shaped)
  rect(g, 10, 11, 21, 15, 'S');
  rect(g, 13, 15, 18, 20, 'S');
  rect(g, 18, 11, 21, 15, 's'); rect(g, 17, 15, 18, 20, 's');
  rect(g, 9, 10, 22, 10, 'G');
  rect(g, 15, 10, 16, 16, 'g'); // nasal guard
  put(g, 15, 10, 'l');
  face(g, { eyeY: 13, pupil: 'U', mouth: false, brow: false });
  rect(g, 15, 13, 16, 16, 'g');
  for (let x = 14; x <= 17; x++) put(g, x, 19, 'R');
  // rivets
  for (const [x, y] of [[8, 16], [23, 16], [8, 19], [23, 19]]) put(g, x, y, 'G');
  // plume
  poly(g, [[15, 3], [24, -1], [28, 4], [22, 6]], 'r');
  poly(g, [[20, 3], [28, 4], [22, 6]], 'R', isC('r'));
  return finish(g);
})();

// ---------- WITCH ----------
PORTRAITS.witch = (() => {
  const g = P();
  shoulders(g, 'K', 'x');
  // long purple hair behind
  poly(g, [[6, 10], [25, 10], [27, 28], [4, 28]], 'V');
  poly(g, [[17, 10], [25, 10], [27, 28], [19, 28]], 'x', isC('V'));
  neck(g, 'S', 's');
  head(g, 'S', 's', { cy: 15, ry: 8 });
  // bangs
  poly(g, [[8, 10], [24, 10], [23, 14], [19, 12], [15, 14], [11, 12], [8, 15]], 'V');
  face(g, { eyeY: 15, pupil: 'e', brow: 'x', mouthC: 'V', grin: false });
  put(g, 18, 22, 'V'); // smirk
  // hat: brim + cone bent
  poly(g, [[0, 11], [31, 11], [27, 8], [4, 8]], 'K');
  poly(g, [[9, 8.5], [23, 8.5], [19, 2], [24, -1], [14, 1]], 'K');
  rect(g, 9, 6, 22, 8, 'V');
  rect(g, 9, 7, 22, 7, 'v');
  poly(g, [[17, 8.5], [23, 8.5], [19, 2], [24, -1]], 'x', isC('K'));
  rect(g, 4, 10, 27, 10, 'x');
  // buckle
  rect(g, 14, 6, 16, 8, 'F'); put(g, 15, 7, 'V');
  // necklace gem
  put(g, 15, 25, 'e'); put(g, 16, 25, 'E'); put(g, 15, 24, 'L');
  return finish(g);
})();

// ---------- MONK ----------
PORTRAITS.monk = (() => {
  const g = P();
  shoulders(g, 'O', 'b');
  ell(g, 15.5, 22, 12, 4, 'O', (x, y) => y > 20); // hood folds at shoulders
  ell(g, 15.5, 22, 12, 4, 'b', (x, y, v) => v === 'O' && x > 21);
  neck(g, 'S', 's');
  head(g, 'S', 's');
  // shaved head with dark ring
  ell(g, 15.5, 7, 7.5, 3.5, 's', isC('S'));
  ell(g, 14, 6, 4, 2, 'S', isC('s'));
  put(g, 12, 5, 'w'); put(g, 13, 5, 'w');
  face(g, { brow: 'B', pupil: 'B', blush: false });
  // closed, serene eyes
  for (const ex of [10, 19]) { put(g, ex, 13, 'S'); put(g, ex + 1, 13, 'B'); put(g, ex + 2, 13, 'B'); put(g, ex, 14, 'S'); put(g, ex + 1, 14, 'S'); put(g, ex + 2, 14, 'S'); put(g, ex, 12, 'S'); put(g, ex + 1, 12, 'S'); put(g, ex + 2, 12, 'S'); }
  put(g, 10, 13, 'B');
  put(g, 21, 13, 'B');
  // prayer beads
  for (let i = 0; i < 9; i++) put(g, 10 + i + (i > 4 ? 1 : 0), 26 + Math.round(Math.sin(i / 8 * Math.PI) * 3), i % 2 ? 'B' : 'n');
  return finish(g);
})();

// ---------- BOSS WOODS: Thornwick, the Bramble Bishop ----------
PORTRAITS.boss_woods = (() => {
  const g = P();
  shoulders(g, 'E', 'd', { top: 22.5 });
  // gold stole
  poly(g, [[11, 23], [14, 23], [14, 32], [11, 32]], 'F');
  poly(g, [[18, 23], [21, 23], [21, 32], [18, 32]], 'F');
  put(g, 12, 27, 'f'); put(g, 19, 27, 'f');
  // mossy hood
  ell(g, 15.5, 15, 11, 10, 'E');
  ell(g, 19, 16, 8, 9, 'd', isC('E'));
  neck(g, 'o', 'b');
  head(g, 'o', 'b', { cy: 15, ry: 7.5, rx: 7 });
  // mitre
  poly(g, [[8, 10], [10, 0], [16, -3], [22, 0], [24, 10]], 'e');
  poly(g, [[16, -3], [22, 0], [24, 10], [16, 10]], 'E', isC('e'));
  rect(g, 15, 0, 16, 9, 'F'); rect(g, 12, 3, 19, 4, 'F');
  rect(g, 8, 8, 24, 10, 'F'); rect(g, 8, 10, 24, 10, 'b');
  put(g, 15, 3, 'f'); put(g, 16, 3, 'L');
  // glowing eyes, shadowed brow
  rect(g, 9, 11, 22, 12, 'b');
  face(g, { eyeY: 14, pupil: 'L', white: 'B', pupil2: 'e', lash: 'n', brow: false, mouth: false, s: 'b', glint: false });
  // leafy / mossy beard
  poly(g, [[9, 18], [22, 18], [21, 24], [16, 30], [15, 30], [10, 24]], 'e');
  poly(g, [[16, 18], [22, 18], [21, 24], [16, 30]], 'E', isC('e'));
  for (const [x, y] of [[11, 20], [13, 23], [18, 21], [15, 26], [20, 19]]) put(g, x, y, 'L');
  rect(g, 14, 19, 17, 19, 'n');
  // thorns on hood
  for (const [x, y] of [[4, 12], [27, 13], [5, 19], [26, 20], [6, 8], [25, 7]]) { put(g, x, y, 'b'); put(g, x + (x < 16 ? -1 : 1), y - 1, 'B'); }
  // berries
  put(g, 6, 15, 'r'); put(g, 25, 16, 'r'); put(g, 7, 22, 'r');
  return finish(g);
})();

// ---------- BOSS HARBOR: Captain Brine ----------
PORTRAITS.boss_harbor = (() => {
  const g = P();
  // big coat with gold trim and epaulettes
  shoulders(g, 'R', 'n', { top: 22 });
  ell(g, 4, 24, 4.5, 2.5, 'F'); ell(g, 27, 24, 4.5, 2.5, 'F');
  for (let x = 1; x < 8; x += 2) put(g, x, 26, 'f');
  for (let x = 24; x < 31; x += 2) put(g, x, 26, 'F');
  poly(g, [[11, 23], [21, 23], [19, 32], [12, 32]], 'w');
  poly(g, [[16, 23], [21, 23], [19, 32], [16, 32]], 'l', isC('w'));
  neck(g, 'S', 's');
  head(g, 'S', 's', { rx: 8, cy: 14 });
  face(g, { eyeY: 14, brow: 'k', angry: true, pupil: 'U', mouth: false });
  // eyepatch on right eye
  rect(g, 19, 13, 22, 15, 'k'); line(g, 8, 10, 23, 13, 'k');
  // great black beard
  poly(g, [[8, 15], [11, 19], [20, 19], [23, 15], [24, 21], [20, 27], [16, 29], [15, 29], [11, 27], [7, 21]], 'K');
  poly(g, [[16, 19], [20, 19], [23, 15], [24, 21], [20, 27], [16, 29]], 'k', isC('K'));
  poly(g, [[11, 19], [15, 17.5], [16, 17.5], [20, 19], [16, 20], [15, 20]], 'K');
  rect(g, 13, 21, 18, 22, 'R'); rect(g, 14, 21, 17, 21, 'w');
  for (const [x, y] of [[10, 22], [13, 25], [12, 20]]) put(g, x, y, 'G');
  // tricorn hat
  poly(g, [[1, 9], [6, 1], [16, 4], [25, 1], [30, 9], [24, 11], [16, 9], [7, 11]], 'K');
  poly(g, [[16, 4], [25, 1], [30, 9], [24, 11], [16, 9]], 'k', isC('K'));
  line(g, 2, 9, 7, 10, 'F'); line(g, 25, 10, 29, 9, 'F'); line(g, 7, 10, 15, 8, 'F'); line(g, 16, 8, 24, 10, 'F');
  // skull emblem
  rect(g, 14, 4, 17, 6, 'w'); put(g, 15, 5, 'k'); put(g, 16, 5, 'k'); put(g, 15, 7, 'w'); put(g, 16, 7, 'l');
  // rook brooch
  rect(g, 14, 25, 17, 28, 'F'); put(g, 15, 25, 'R'); put(g, 14, 24, 'F'); put(g, 17, 24, 'F');
  return finish(g);
})();

// ---------- BOSS PEAK: Glacia, the Frozen Queen ----------
PORTRAITS.boss_peak = (() => {
  const g = P();
  // long white hair behind
  poly(g, [[5, 10], [26, 10], [29, 30], [2, 30]], 'w');
  poly(g, [[18, 10], [26, 10], [29, 30], [20, 30]], 'l', isC('w'));
  shoulders(g, 'C', 'u', { top: 24 });
  // fur/ice collar
  poly(g, [[4, 25], [10, 21], [21, 21], [27, 25], [24, 28], [16, 25], [7, 28]], 'c');
  for (const [x, y] of [[6, 26], [12, 23], [19, 23], [24, 26]]) put(g, x, y, 'w');
  neck(g, 'i', 'l');
  head(g, 'i', 'l', { cy: 14 });
  poly(g, [[8, 10], [24, 10], [23, 14], [20, 11], [16, 13], [12, 11], [8, 15]], 'w');
  ell(g, 20, 11, 4, 2, 'l', isC('w'));
  face(g, { eyeY: 15, pupil: 'C', pupil2: 'u', brow: 'l', angry: false, mouthC: 'V', s: 'l' });
  put(g, 13, 23, 'i'); put(g, 18, 22, 'V');
  // ice crown with spikes
  rect(g, 8, 7, 23, 9, 'c');
  for (const [x, h] of [[9, 4], [12, 6], [15, 8], [16, 8], [19, 6], [22, 4]]) {
    for (let i = 0; i < h; i++) put(g, x, 7 - i, i > h - 3 ? 'w' : 'c');
    put(g, x + (x < 16 ? 1 : -1), 6, 'C');
  }
  rect(g, 8, 9, 23, 9, 'C');
  rect(g, 15, 7, 16, 8, 'u'); put(g, 15, 7, 'v');
  // ice shards on shoulder
  poly(g, [[1, 30], [3, 22], [5, 30]], 'c'); poly(g, [[26, 30], [28, 21], [30, 30]], 'C');
  return finish(g);
})();

// ---------- BOSS FINAL: The Black King Vorlund ----------
PORTRAITS.boss_final = (() => {
  const g = P();
  // high red-lined cape collar
  poly(g, [[0, 32], [2, 14], [8, 20], [24, 20], [30, 14], [32, 32]], 'R');
  poly(g, [[1, 32], [3, 17], [8, 22], [24, 22], [29, 17], [31, 32]], 'x');
  shoulders(g, 'K', 'k', { top: 23 });
  ell(g, 5, 26, 5, 3.5, 'G'); ell(g, 26, 26, 5, 3.5, 'K');
  ell(g, 4, 25, 2, 1, 'g');
  // gorget
  poly(g, [[10, 22], [21, 22], [19, 28], [12, 28]], 'G');
  // helm
  ell(g, 15.5, 14, 9, 10, 'K', (x, y) => y < 25);
  ell(g, 20, 15, 6, 9, 'k', isC('K'));
  ell(g, 11, 9, 2.5, 3, 'G', isC('K'));
  // visor slit with red eyes
  rect(g, 8, 13, 23, 15, 'k');
  for (const ex of [10, 19]) { rect(g, ex, 14, ex + 2, 14, 'r'); put(g, ex + 1, 14, 'f'); put(g, ex, 13, 'R'); put(g, ex + 2, 13, 'R'); }
  // breathing holes / face plate ridge
  rect(g, 15, 16, 16, 22, 'G');
  for (const [x, y] of [[12, 18], [13, 20], [19, 18], [18, 20]]) put(g, x, y, 'k');
  // horns
  poly(g, [[6, 10], [1, 2], [3, 1], [9, 7]], 'i');
  poly(g, [[25, 10], [30, 2], [28, 1], [22, 7]], 'Y');
  // crown
  rect(g, 8, 5, 23, 7, 'F');
  for (const x of [8, 12, 15, 16, 19, 23]) { put(g, x, 4, 'F'); put(g, x, 3, 'f'); }
  put(g, 15, 2, 'f'); put(g, 16, 2, 'f'); put(g, 15, 1, 'F');
  rect(g, 8, 5, 23, 5, 'f');
  put(g, 11, 6, 'r'); put(g, 15, 6, 'V'); put(g, 16, 6, 'V'); put(g, 20, 6, 'r');
  // chest emblem: small black king cross
  rect(g, 15, 23, 16, 27, 'r'); rect(g, 14, 24, 17, 24, 'r');
  return finish(g);
})();

// ---------- PAWN GRUNT ----------
PORTRAITS.pawn_grunt = (() => {
  const g = P();
  // base
  poly(g, [[4, 32], [6, 27], [25, 27], [27, 32]], 'G');
  rect(g, 6, 27, 25, 28, 'g');
  // body cone
  poly(g, [[8, 27], [11, 18], [20, 18], [23, 27]], 'G');
  poly(g, [[17, 18], [20, 18], [23, 27], [18, 27]], 'K', isC('G'));
  // collar
  ell(g, 15.5, 18, 8, 2.2, 'K');
  ell(g, 15.5, 17.6, 7, 1.2, 'g');
  // head ball
  ell(g, 15.5, 10, 8, 7.5, 'G');
  ell(g, 18.5, 11.5, 5, 6, 'K', isC('G'));
  ell(g, 12, 6, 2.5, 1.8, 'g', isC('G'));
  put(g, 11, 5, 'l');
  // big angry eyes
  for (const ex of [10, 18]) { rect(g, ex, 9, ex + 3, 12, 'w'); rect(g, ex + (ex < 16 ? 2 : 0), 10, ex + (ex < 16 ? 3 : 1), 12, 'r'); put(g, ex + (ex < 16 ? 2 : 0), 10, 'f'); }
  for (let i = 0; i < 4; i++) { put(g, 10 + i, 8 + (i >> 1), 'k'); put(g, 21 - i, 8 + (i >> 1), 'k'); }
  // toothy grin
  rect(g, 12, 14, 19, 15, 'k');
  for (const x of [13, 15, 17]) put(g, x, 14, 'w');
  put(g, 14, 15, 'w'); put(g, 16, 15, 'w'); put(g, 18, 15, 'w');
  // little arms with tiny sword
  poly(g, [[8, 22], [4, 19], [3, 20], [8, 24]], 'G');
  poly(g, [[23, 22], [27, 20], [28, 21], [23, 24]], 'G');
  line(g, 28, 20, 28, 13, 'l'); put(g, 29, 14, 'w'); put(g, 27, 19, 'F'); put(g, 29, 19, 'F');
  return finish(g, (g2) => {
    // light rim so the dark pawn reads on dark backgrounds
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      if (g2[y][x] === 'G' && get(g2, x - 1, y) === 'k' && x < 16) g2[y][x] = 'g';
    }
  });
})();


// ---------- JOEY (big fluffy black cat) ----------
PORTRAITS.joey = (() => {
  const g = P();
  // chest / body fluff
  ell(g, 16, 34, 15.5, 10, 'K');
  // fluffy shoulders (jagged tufts)
  poly(g, [[0, 32], [0, 27], [2, 28], [2, 25], [5, 26], [6, 23], [9, 25], [9, 32]], 'K');
  poly(g, [[32, 32], [32, 27], [30, 28], [30, 25], [27, 26], [26, 23], [23, 25], [23, 32]], 'K');
  // head: broad and round
  ell(g, 16, 16.5, 13.5, 10.5, 'K');
  // big cheek ruff (jagged)
  poly(g, [[5, 11], [0, 15], [3, 16], [0, 19], [3, 20], [0, 23], [4, 23], [2, 27], [6, 25], [8, 28], [11, 24], [8, 13]], 'K');
  poly(g, [[27, 11], [32, 15], [29, 16], [32, 19], [29, 20], [32, 23], [28, 23], [30, 27], [26, 25], [24, 28], [21, 24], [24, 13]], 'K');
  // ears
  poly(g, [[4, 13], [6, 1], [14, 8]], 'K');
  poly(g, [[28, 13], [26, 1], [18, 8]], 'K');
  poly(g, [[6.5, 10], [7, 4], [11.5, 8]], 'x');
  poly(g, [[25.5, 10], [25, 4], [20.5, 8]], 'x');
  line(g, 8, 7, 9, 10, 'G'); line(g, 24, 7, 23, 10, 'G');
  // fur strokes in the cheek ruff and shoulders
  for (const [x0, y0, x1, y1] of [[2, 16, 5, 17], [2, 20, 6, 21], [4, 24, 7, 23], [29, 16, 26, 17], [29, 20, 25, 21], [27, 24, 24, 23],
    [3, 29, 5, 27], [7, 30, 8, 27], [28, 29, 26, 27], [24, 30, 23, 27]]) line(g, x0, y0, x1, y1, 'J');
  // mid-tone fur strands on forehead & cheeks
  for (const [x, y] of [[12, 9], [13, 8], [16, 8], [16, 9], [19, 8], [20, 9], [10, 11], [22, 11]]) put(g, x, y, 'J');
  // eyes: big almond, slightly lidded (smug)
  for (const ex of [8, 19]) {
    rect(g, ex, 14, ex + 4, 17, 'j');
    put(g, ex, 14, 'K'); put(g, ex + 4, 14, 'K'); put(g, ex, 17, 'K'); put(g, ex + 4, 17, 'K');
    for (let x = ex; x <= ex + 4; x++) put(g, x, 13, 'k');
    for (let x = ex + 1; x <= ex + 3; x++) put(g, x, 14, 'k'); // heavy lid
    rect(g, ex + 2, 15, ex + 2, 17, 'k'); // slit pupil
    put(g, ex + 1, 15, 'w');
    put(g, ex + 1, 18, 'J'); put(g, ex + 2, 18, 'J'); put(g, ex + 3, 18, 'J');
  }
  // nose + mouth (little smug smile)
  rect(g, 15, 19, 16, 19, 'p'); put(g, 15, 20, 'p'); put(g, 16, 20, 'p');
  put(g, 14, 19, 'p'); put(g, 17, 19, 'p');
  put(g, 15, 21, 'k'); put(g, 16, 21, 'k');
  put(g, 14, 22, 'k'); put(g, 13, 22, 'k'); put(g, 12, 21, 'k');
  put(g, 17, 22, 'k'); put(g, 18, 22, 'k'); put(g, 19, 21, 'k');
  // muzzle highlight
  put(g, 13, 20, 'J'); put(g, 18, 20, 'J');
  // chest fluff tufts
  for (const [x, y] of [[13, 27], [14, 28], [16, 27], [17, 28], [19, 27], [15, 30], [18, 30], [11, 29], [21, 29], [12, 31], [20, 31]]) put(g, x, y, 'J');
  return finish(g, (g2) => {
    // whiskers
    line(g2, 11, 20, 1, 18, 'l'); line(g2, 11, 21, 1, 22, 'l');
    line(g2, 20, 20, 30, 18, 'l'); line(g2, 20, 21, 30, 22, 'l');
    // rim light on the fur so the black cat reads on dark backgrounds
    const rim = [];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      if (g2[y][x] !== 'K') continue;
      const up = get(g2, x, y - 1), lf = get(g2, x - 1, y), rt = get(g2, x + 1, y);
      if (up === 'k' || up === '.') rim.push([x, y, 'G']);
      else if (lf === 'k' || rt === 'k') rim.push([x, y, 'J']);
    }
    for (const [x, y, c] of rim) g2[y][x] = c;
    // bright tuft tips
    for (const [x, y] of [[6, 2], [26, 2], [0, 15], [31, 15], [0, 19], [31, 19], [0, 23], [31, 23], [2, 27], [29, 27], [8, 28], [24, 28], [2, 25], [30, 25]]) if (g2[y][x] !== '.') g2[y][x] = 'g';
    // Joey's little white chest tuft (jagged fur under the chin)
    for (const [x, y, c] of [[16, 24, 'l'], [15, 25, 'w'], [16, 25, 'w'], [17, 25, 'l'], [14, 26, 'l'], [15, 26, 'w'], [16, 26, 'w'], [17, 26, 'w'],
      [15, 27, 'w'], [16, 27, 'l'], [17, 27, 'w'], [18, 27, 'l'], [14, 28, 'l'], [16, 28, 'w'], [17, 28, 'l'], [16, 29, 'l']]) g2[y][x] = c;
  });
})();

// ---------- RIVAL CATS (sleek cat busts) ----------
function catPortrait(o) {
  const g = P();
  const { A, a, H, W, E } = o;
  ell(g, 16, 34, 12, 9, A); // body
  ell(g, 22, 34, 7, 9, a, isC(A));
  if (o.fluffy) { // long-hair ruff
    poly(g, [[6, 14], [2, 19], [5, 19], [2, 23], [6, 22], [5, 26], [10, 24], [9, 15]], A);
    poly(g, [[26, 14], [30, 19], [27, 19], [30, 23], [26, 22], [27, 26], [22, 24], [23, 15]], a);
  }
  ell(g, 16, 17, 10, 8.5, A); // head
  ell(g, 21, 18, 6, 7, a, isC(A));
  ell(g, 15, 16, 8.5, 7, A, isC(a));
  poly(g, [[6, 13], [7, 2], [14, 9]], A); // ears
  poly(g, [[26, 13], [25, 2], [18, 9]], a);
  poly(g, [[7.5, 10], [8, 5], [11.5, 9]], 'p');
  poly(g, [[24.5, 10], [24, 5], [20.5, 9]], 'p');
  line(g, 8, 5, 8, 10, H);
  if (o.notch) { put(g, 24, 2, '.'); put(g, 25, 2, '.'); put(g, 24, 3, '.'); put(g, 25, 3, '.'); put(g, 23, 3, '.'); }
  if (W) { ell(g, 16, 22, 5, 3, W); ell(g, 16, 32, 6, 5.5, W); }
  if (o.stripes) for (const [x0, y0, x1, y1] of o.stripes) line(g, x0, y0, x1, y1, o.M);
  // eyes
  for (const ex of [9, 19]) {
    rect(g, ex, 15, ex + 3, 18, E);
    put(g, ex, 15, 'k'); put(g, ex + 3, 15, 'k'); put(g, ex, 18, A === a ? 'k' : (ex < 16 ? A : a)); put(g, ex + 3, 18, ex < 16 ? A : a);
    for (let x = ex; x <= ex + 3; x++) put(g, x, 14, 'k');
    if (o.lidded) for (let x = ex; x <= ex + 3; x++) put(g, x, 15, 'k');
    rect(g, ex + 2, o.lidded ? 16 : 15, ex + 2, 18, 'k');
    put(g, ex + 1, 16, 'w');
    if (o.Eh) put(g, ex + 1, 18, o.Eh);
  }
  if (o.brow) { line(g, 9, 12, 12, 13, 'k'); line(g, 22, 12, 19, 13, 'k'); }
  // nose & mouth
  rect(g, 15, 20, 16, 20, 'p'); put(g, 14, 20, 'p'); put(g, 17, 20, 'p');
  put(g, 15, 21, 'k'); put(g, 16, 21, 'k');
  if (o.grin) { // cheeky open grin with a fang
    for (let x = 12; x <= 19; x++) put(g, x, 22, 'k');
    put(g, 11, 21, 'k'); put(g, 20, 21, 'k');
    for (let x = 13; x <= 18; x++) put(g, x, 23, 'R'); put(g, 13, 23, 'w'); put(g, 18, 23, 'w');
    for (let x = 13; x <= 18; x++) put(g, x, 24, 'k');
  } else if (o.haughty) { for (let x = 14; x <= 17; x++) put(g, x, 22, 'k'); }
  else { put(g, 14, 22, 'k'); put(g, 13, 22, 'k'); put(g, 17, 22, 'k'); put(g, 18, 22, 'k'); }
  if (o.extra) o.extra(g);
  return finish(g, (g2) => {
    const wc = o.whisker || 'l';
    line(g2, 11, 21, 1, 19, wc); line(g2, 11, 22, 1, 23, wc);
    line(g2, 20, 21, 30, 19, wc); line(g2, 20, 22, 30, 23, wc);
    if (o.post) o.post(g2);
  });
}
PORTRAITS.cat_ginger = catPortrait({
  A: 'O', a: 'b', H: 'f', W: 'i', E: 'L', Eh: 'f', M: 'B', notch: true, grin: true, brow: true,
  stripes: [[14, 9, 14, 12], [16, 9, 16, 13], [18, 9, 18, 12], [7, 17, 9, 17], [7, 19, 9, 19], [22, 17, 24, 17], [22, 19, 24, 19], [6, 28, 9, 26], [24, 26, 27, 28], [5, 31, 8, 30], [24, 30, 27, 31]],
});
PORTRAITS.cat_sardine = catPortrait({
  A: 'g', a: 'G', H: 'l', W: 'w', E: 'f', Eh: 'F',
  stripes: [[15, 9, 15, 11], [17, 9, 17, 11]], M: 'G',
  extra: (g) => { // blue sailor neckerchief
    poly(g, [[8, 25], [24, 25], [16, 31]], 'C');
    poly(g, [[16, 25], [24, 25], [16, 31]], 'u', isC('C'));
    rect(g, 14, 25, 18, 27, 'u'); rect(g, 15, 26, 17, 26, 'w');
  },
});
PORTRAITS.cat_snowpaw = catPortrait({
  A: 'w', a: 'l', H: 'c', W: null, E: 'C', Eh: 'c', whisker: 'g',
  post: (g) => { for (const [x, y] of [[12, 27], [20, 27], [16, 29]]) put(g, x, y, 'c'); },
});
PORTRAITS.cat_mittens = catPortrait({
  A: 'i', a: 'y', H: 'w', W: 'w', E: 'V', Eh: 'v', fluffy: true, lidded: true, haughty: true, whisker: 'Y',
  extra: (g) => {
    // jewelled collar
    for (let x = 8; x <= 24; x++) put(g, x, 26, 'R');
    rect(g, 15, 26, 17, 28, 'F'); put(g, 16, 27, 'r');
  },
  post: (g) => { // tiny gold crown, tilted on the head
    stamp(g, ['k.k.k', 'kFkFk.', 'kfFfFk', 'kFrFFk', 'kkkkkk'].map(r => r.padEnd(6, '.')), 13, 3);
    put(g, 14, 4, 'f'); put(g, 16, 4, 'f');
  },
});

module.exports = PORTRAITS;
