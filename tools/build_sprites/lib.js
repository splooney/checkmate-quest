// Shared raster helpers for the sprite builder.
'use strict';

const PALETTE = {
  k: '#10101e', // outline (near-black navy)
  K: '#2c2a44', // charcoal / indigo dark
  G: '#55566e', // dark grey
  g: '#8b8ca2', // grey
  l: '#c6c7d4', // light grey
  w: '#ffffff', // white
  i: '#f4ead0', // ivory
  y: '#e2cd98', // sand / ivory shade
  Y: '#b0946a', // warm grey-tan
  S: '#f8cca4', // skin
  s: '#d9946a', // skin shade
  n: '#7a4128', // deep brown
  b: '#a8683a', // brown
  B: '#64381f', // dark brown
  o: '#d9a464', // light wood / dirt
  r: '#e23c3c', // red
  R: '#9a1e30', // dark red
  p: '#f49ab0', // pink
  O: '#f5902a', // orange
  f: '#ffe066', // gold light / yellow
  F: '#d39a1c', // gold
  L: '#a8e060', // light green
  e: '#5cb43e', // green
  E: '#2f7a36', // dark green
  d: '#18452e', // very dark green
  c: '#a4e8f8', // ice / light cyan
  C: '#4a9ee2', // blue
  u: '#2a5ab4', // deep blue
  U: '#1c2a6c', // navy
  v: '#be8ae6', // light purple
  V: '#7040a8', // purple
  x: '#3a2454', // dark purple
  J: '#46446a', // cat fur mid-tone (Joey's charcoal/indigo rim)
  T: '#2fb4a8', // teal (Joey's winter scarf)
  t: '#1d7a76', // dark teal
  j: '#8fae3a', // muted olive/chartreuse cat eye (Joey)
};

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

module.exports = { PALETTE, grid, clone, fromRows, toRows, check, put, putw, get, stamp, mirror, rect, ell, poly, line, outline, recolor, rng };
