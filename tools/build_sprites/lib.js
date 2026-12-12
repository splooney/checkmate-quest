// Shared raster helpers for the sprite builder.
'use strict';

// 16-bit palette: 3-6 tone ramps per material, hue-shifted (cool, saturated shadows; warm highlights).
const PALETTE = {
  // neutrals / stone
  k: '#120e1c', // outline (near-black violet)
  0: '#26223a', // stone deepest
  K: '#2c2a44', // charcoal / black fur
  J: '#46446a', // cat fur mid-tone (Joey)
  G: '#585a78', // dark grey
  g: '#8e90aa', // grey
  l: '#c9cad8', // light grey
  w: '#ffffff', // white
  // ivory / sand
  X: '#4a3228', // ivory outline (warm dark brown)
  Y: '#b0946a', // warm tan
  y: '#e2cd98', // sand
  i: '#f4ead0', // ivory
  I: '#fffaee', // ivory highlight
  // skin
  '%': '#5a2830', // skin outline
  h: '#a85c4c', // skin deep shade
  s: '#d98e6a', // skin shade
  S: '#f6c6a0', // skin
  a: '#ffe4cc', // skin highlight
  // wood / brown
  z: '#2c1614', // wood outline
  B: '#5a301e', // dark brown
  n: '#7a4128', // deep brown
  b: '#a8683a', // brown
  o: '#d6a060', // light wood / dirt
  q: '#f0c888', // wood highlight
  // reds / pinks
  D: '#4c0e26', // red outline
  R: '#9a1e30', // dark red
  r: '#e23c3c', // red
  A: '#ff7e5e', // red highlight
  m: '#b8506e', // pink shade
  p: '#f49ab0', // pink
  '(': '#ffd4de', // pink highlight
  // orange / gold
  '+': '#6a2a12', // orange outline
  '-': '#c45a1c', // orange shade
  O: '#f5902a', // orange
  '/': '#ffc062', // orange highlight
  N: '#6e4410', // gold outline / deep
  F: '#d39a1c', // gold
  f: '#ffe066', // gold light / yellow
  W: '#fff8c8', // gold shine
  // foliage greens
  Q: '#0e2a2a', // foliage outline (deep teal)
  d: '#18452e', // very dark green
  E: '#2f7a36', // dark green
  e: '#5cb43e', // green
  L: '#a8e060', // light green
  M: '#e0f492', // leaf highlight
  // grass only (objects drawn on grass must never use these)
  5: '#1f5a3a',
  1: '#34823c',
  2: '#4fa043',
  3: '#72bd4e',
  4: '#a6db6a',
  // blues / water / ice
  6: '#0f1846', // blue outline
  U: '#1c2a6c', // navy
  7: '#20468f', // deep water
  u: '#2a5ab4', // deep blue
  C: '#4a9ee2', // blue
  8: '#7ccaf2', // light blue
  c: '#b2ecfa', // ice / light cyan
  9: '#dce8f8', // snow light shadow
  '#': '#a8bce2', // snow shadow
  // purples
  '@': '#1a0c2c', // purple outline
  x: '#3a2454', // dark purple
  P: '#56308a', // purple shade
  V: '#7040a8', // purple
  v: '#be8ae6', // light purple
  Z: '#ecd4fa', // lilac highlight
  // teal
  '=': '#0c3a3e', // teal outline
  t: '#1d7a76', // dark teal
  T: '#2fb4a8', // teal
  '<': '#9ae8dc', // teal highlight
  // Joey's eyes
  j: '#8fae3a', // muted olive/chartreuse cat eye
  '>': '#5f7a28', // olive eye shade
  // ebony (black chess pieces): deep navy with cool highlights
  ';': '#1c1c32',
  '|': '#2e3256',
  '[': '#45528a',
  ']': '#7e96d0',
};

// Ramps, dark -> light. Index 0 is the selective-outline colour for that material.
const RAMPS = [
  ['k', 'K', 'J', 'G'], // black fur / dark cloth (listed first: G tops out here)
  ['k', '0', 'G', 'g', 'l', 'w'], // stone / steel / white
  ['X', 'Y', 'y', 'i', 'I'], // ivory / sand
  ['%', 'h', 's', 'S', 'a'], // skin
  ['z', 'B', 'n', 'b', 'o', 'q'], // wood / leather
  ['D', 'R', 'r', 'A'], // red
  ['D', 'm', 'p', '('], // pink
  ['+', '-', 'O', '/'], // orange
  ['N', 'F', 'f', 'W'], // gold
  ['Q', 'd', 'E', 'e', 'L', 'M'], // foliage
  ['Q', '5', '1', '2', '3', '4'], // grass
  ['6', 'U', '7', 'u', 'C', '8', 'c'], // blue
  ['@', 'x', 'P', 'V', 'v', 'Z'], // purple
  ['=', 't', 'T', '<'], // teal
  ['k', '>', 'j'], // olive eye
  ['k', ';', '|', '[', ']'], // ebony
];

function grid(w, h, fill = '.') {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}
function clone(g) { return g.map(r => r.slice()); }
function fromRows(rows) { return rows.map(r => r.split('')); }
function toRows(g) { return g.map(r => r.join('')); }

function check(name, rows, w, h) {
  if (rows.length !== h) throw new Error(`${name}: expected ${h} rows, got ${rows.length}`);
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name}: row ${i} has length ${r.length} (expected ${w}): "${r}"`);
  });
}

// put pixel (clipped)
function put(g, x, y, c) {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = c;
}
// put pixel (wrapped, for seamless tiles)
function putw(g, x, y, c) {
  const h = g.length, w = g[0].length;
  g[((y % h) + h) % h][((x % w) + w) % w] = c;
}
function get(g, x, y) {
  if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) return g[y][x];
  return '.';
}

// Stamp rows onto grid; '.' is skipped. map translates characters (optional).
function stamp(g, rows, ox = 0, oy = 0, map = null, wrap = false) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      let ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      if (map) {
        if (!(ch in map)) throw new Error(`stamp: no mapping for '${ch}'`);
        ch = map[ch];
        if (ch === '.') continue;
      }
      (wrap ? putw : put)(g, x + ox, y + oy, ch);
    }
  });
}

function mirror(rows) { return rows.map(r => r.split('').reverse().join('')); }

function rect(g, x0, y0, x1, y1, c) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(g, x, y, c);
}
function ell(g, cx, cy, rx, ry, c, pred) {
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    if (dx * dx + dy * dy <= 1 && (!pred || pred(x, y, g[y][x]))) g[y][x] = c;
  }
}
function poly(g, pts, c, pred) {
  const h = g.length, w = g[0].length;
  for (let y = 0; y < h; y++) {
    const py = y + 0.5;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
        xs.push(x1 + (py - y1) * (x2 - x1) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        if (px >= xs[i] && px <= xs[i + 1] && (!pred || pred(x, y, g[y][x]))) g[y][x] = c;
      }
    }
  }
}
function line(g, x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    put(g, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
// Outline: every transparent pixel 4-adjacent to an opaque pixel becomes c.
function outline(g, c = 'k', diag = false) {
  const h = g.length, w = g[0].length;
  const out = clone(g);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (g[y][x] !== '.') continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (diag) n.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (n.some(([dx, dy]) => { const v = get(g, x + dx, y + dy); return v !== '.' && v !== c; })) out[y][x] = c;
  }
  for (let y = 0; y < h; y++) g[y] = out[y];
}
// Replace colour a by b where pred.
function recolor(g, map, pred) {
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[0].length; x++) {
    const v = g[y][x];
    if (v in map && (!pred || pred(x, y))) g[y][x] = map[v];
  }
}

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 16-bit enhancer ----------
// Adds light from the top-left and selective outlines to a sprite layer with a transparent background:
//  * fill pixels on a top/left edge (next to transparent or outline) step one tone lighter,
//    fill pixels on a bottom/right edge step one tone darker;
//  * exterior outline pixels ('k' touching transparency) take the dark outline colour of the
//    material they enclose, and a lighter one where they face the light.
// Interior 'k' pixels (eyes, mouths, seams) are kept. Pixels never move, so silhouettes stay identical.
function rampIndex(ramps) {
  const idx = {};
  for (const r of ramps) r.forEach((k, i) => { if (i > 0 && !(k in idx)) idx[k] = [r, i]; });
  return idx;
}
const RIDX = rampIndex(RAMPS);
function enhance(src, opts = {}) {
  const g = Array.isArray(src[0]) ? src.map(r => r.slice()) : src.map(r => r.split(''));
  const h = g.length, w = g[0].length;
  const ridx = opts.ramps ? rampIndex(opts.ramps.concat(RAMPS)) : RIDX;
  const keep = new Set(opts.keep || []);
  const at = (x, y) => (y >= 0 && y < h && x >= 0 && x < w ? g[y][x] : '.');
  const edge = (v) => v === '.' || v === 'k';
  const out = g.map(r => r.slice());
  const shade = opts.shade !== false, lite = opts.light !== false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = g[y][x];
    if (v === '.' || v === 'k' || keep.has(v) || !ridx[v]) continue;
    const [r, i] = ridx[v];
    const lit = edge(at(x, y - 1)) || edge(at(x - 1, y));
    const dark = edge(at(x, y + 1)) || edge(at(x + 1, y));
    if (lit && !dark && lite && i + 1 < r.length) out[y][x] = r[i + 1];
    else if (dark && !lit && shade && i > 1) out[y][x] = r[i - 1];
    else if (opts.bands && !lit && !dark && shade && i > 1 && (edge(at(x + 2, y)) || edge(at(x, y + 2)) || edge(at(x + 1, y + 1)))) out[y][x] = r[i - 1];
  }
  if (opts.selout !== false) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (g[y][x] !== 'k') continue;
      const N4 = [[0, -1], [-1, 0], [0, 1], [1, 0]];
      if (!N4.some(([dx, dy]) => at(x + dx, y + dy) === '.')) continue; // interior line: keep
      const cnt = {};
      let best = null;
      for (const [dx, dy] of N4) {
        const v = at(x + dx, y + dy);
        if (v === '.' || v === 'k' || !ridx[v]) continue;
        cnt[v] = (cnt[v] || 0) + 1;
        if (!best || cnt[v] > cnt[best]) best = v;
      }
      if (!best) continue;
      const [r, i] = ridx[best];
      const litSide = at(x, y - 1) === '.' || at(x - 1, y) === '.';
      const fromDarkSide = at(x, y + 1) === '.' || at(x + 1, y) === '.';
      let c = r[0];
      if (litSide && !fromDarkSide && i >= 3) c = r[Math.max(1, i - 3)];
      if (r[0] !== 'k' || c !== r[0]) out[y][x] = c;
    }
  }
  return Array.isArray(src[0]) ? out : out.map(r => r.join(''));
}

// Volume shading for larger shapes: each connected region of one material gets darker toward its
// bottom-right and lighter toward its top-left (dithered at the band edges).
function volume(src, opts = {}) {
  const g = Array.isArray(src[0]) ? src.map(r => r.slice()) : src.map(r => r.split(''));
  const h = g.length, w = g[0].length, ridx = RIDX, keep = new Set(opts.keep || []);
  const min = opts.min || 14, dk = opts.dark == null ? 0.3 : opts.dark, lt = opts.light == null ? -0.55 : opts.light;
  const seen = g.map(r => r.map(() => false));
  const out = g.map(r => r.slice());
  for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
    const v0 = g[y0][x0];
    if (seen[y0][x0] || v0 === '.' || v0 === 'k' || keep.has(v0) || !ridx[v0]) continue;
    const ramp = ridx[v0][0], pts = [], st = [[x0, y0]];
    seen[y0][x0] = true;
    while (st.length) {
      const [x, y] = st.pop(); pts.push([x, y]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny][nx]) continue;
        const v = g[ny][nx];
        if (v === '.' || v === 'k' || keep.has(v) || !ridx[v] || ridx[v][0] !== ramp) continue;
        seen[ny][nx] = true; st.push([nx, ny]);
      }
    }
    if (pts.length < min) continue;
    let x1 = w, x2 = 0, y1 = h, y2 = 0;
    for (const [x, y] of pts) { x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, sw = Math.max(1, (x2 - x1) / 2), sh = Math.max(1, (y2 - y1) / 2);
    for (const [x, y] of pts) {
      const [r, i] = ridx[g[y][x]];
      const u = 0.6 * (x - cx) / sw + 0.4 * (y - cy) / sh;
      const d = ((x + y) & 1) ? 0.035 : -0.035;
      if (u + d > dk && i > 1) out[y][x] = r[i - 1];
      else if (u + d < lt && i + 1 < r.length) out[y][x] = r[i + 1];
    }
  }
  return Array.isArray(src[0]) ? out : out.map(r => r.join(''));
}

module.exports = { RAMPS, enhance, volume, PALETTE, grid, clone, fromRows, toRows, check, put, putw, get, stamp, mirror, rect, ell, poly, line, outline, recolor, rng };
