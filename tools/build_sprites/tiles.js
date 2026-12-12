'use strict';
// 16x16 tiles, 16-bit style: multi-tone ramps, light from the top-left, selective outlines.
const L = require('./lib');
const { grid, clone, stamp, putw, put, get, rect, toRows, outline, rng, enhance } = L;

const T = {};
const T16 = (c) => grid(16, 16, c);
const TAU = Math.PI * 2;
// seamless low-frequency noise in [-1, 1] (period 16)
function wnoise(x, y, seed = 0) {
  const s = seed * 1.7;
  return (Math.sin(TAU * (x + 2 * y) / 16 + s) + Math.sin(TAU * (3 * x - y) / 16 + 2.1 + s) * 0.6 + Math.sin(TAU * (x - 3 * y) / 16 + 4.2 + s * 0.5) * 0.4) / 2;
}
// ordered 2x2 dither threshold in [0,1)
const BAYER = [[0, 0.5], [0.75, 0.25]];
const dith = (x, y) => BAYER[((y % 2) + 2) % 2][((x % 2) + 2) % 2];
// pick a ramp tone from intensity v in [0,1]; light dithering between bands when dither=true
function tone(ramp, v, x, y, dither = true) {
  const n = ramp.length;
  let f = Math.max(0, Math.min(0.999, v)) * n;
  const i = Math.floor(f), fr = f - i;
  if (dither && fr > 0.82 && i + 1 < n && dith(x, y) > 0.5) return ramp[i + 1];
  return ramp[i];
}
// shade a set of overlapping ellipses as lit volumes (light from top-left), with leaf-cluster texture
function blobLayer(blobs, ramp, opts = {}) {
  const g = grid(16, 16);
  const lx = -0.62, ly = -0.78;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let hit = null;
    for (const b of blobs) {
      const nx = (x + 0.5 - b[0]) / b[2], ny = (y + 0.5 - b[1]) / (b[3] || b[2]);
      if (nx * nx + ny * ny <= 1) hit = [nx, ny, b];
    }
    if (!hit) continue;
    const [nx, ny] = hit;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    let v = 0.42 + 0.5 * (-(nx * lx + ny * ly)) * 0.9 + 0.18 * nz;
    if (opts.cluster) { // little leaf clumps: each 4x4 cell lit at top-left
      const cx = ((x + (Math.floor(y / 4) % 2) * 2) % 4), cy = y % 4;
      v += (1.5 - cx - cy) * opts.cluster;
    }
    if (opts.noise) v += wnoise(x, y, opts.seed || 0) * opts.noise;
    g[y][x] = tone(ramp, v, x, y, opts.dither !== false);
  }
  return g;
}
// outline a transparent-background layer and convert the outline to selective (material-coloured) outlines
function selOut(g) {
  outline(g, 'k');
  return enhance(g, { light: false, shade: false });
}
function over(dst, src) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (src[y][x] !== '.') dst[y][x] = src[y][x];
  return dst;
}

// ---------- grass (keys 5 1 2 3 4 are reserved for grass) ----------
function grassBase(seed = 0, density = 1) {
  const g = T16('2');
  // soft light / dark patches (dithered at the edges)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, seed);
    if (n > 0.5 || (n > 0.4 && dith(x, y) > 0.6)) g[y][x] = '3';
    else if (n < -0.62 && dith(x, y) > 0.6) g[y][x] = '1';
  }
  // blade tufts: bright tips, dark roots
  const tufts = [[2, 2], [10, 1], [6, 6], [13, 8], [1, 11], [8, 12], [12, 14]].slice(0, Math.round(7 * density));
  for (const [x, y] of tufts) {
    putw(g, x, y, '4'); putw(g, x + 2, y, '3');
    putw(g, x, y + 1, '3'); putw(g, x + 1, y + 1, '4'); putw(g, x + 2, y + 1, '3');
    putw(g, x, y + 2, '1'); putw(g, x + 1, y + 2, '5'); putw(g, x + 2, y + 2, '1');
  }
  // specks
  for (const [x, y] of [[5, 3], [14, 4], [3, 8], [10, 10], [15, 12], [5, 15]]) putw(g, x, y, '4');
  for (const [x, y] of [[8, 4], [14, 1], [4, 13]]) putw(g, x, y, '1');
  return g;
}
T.grass = grassBase(0);

T.grass2 = (() => {
  const g = grassBase(3, 0.6);
  // tall grass clumps with shaded blades
  const clump = [
    '.4...4.',
    '.3.4.3.',
    '43.3.34',
    '3313133',
    '1115111',
  ];
  stamp(g, clump, 0, 1, null, true);
  stamp(g, clump, 8, 9, null, true);
  stamp(g, ['4.4', '343', '151'], 11, 3, null, true);
  stamp(g, ['4.4', '343', '151'], 3, 11, null, true);
  return g;
})();

T.flowers = (() => {
  const g = grassBase(5, 0.5);
  // shaded 5-petal flowers: light petal top-left, shade bottom-right, gold centre, dark stem pixel
  const fl = (x, y, ramp) => {
    const [dk, md, lt] = ramp;
    putw(g, x, y - 1, lt); putw(g, x - 1, y, lt); putw(g, x + 1, y, md); putw(g, x, y + 1, dk);
    putw(g, x, y, 'f');
    putw(g, x + 1, y + 1, '5'); putw(g, x - 1, y + 1, '1');
  };
  fl(3, 3, ['R', 'r', 'A']);
  fl(11, 5, ['l', 'w', 'w']);
  fl(6, 10, ['F', 'f', 'W']);
  fl(13, 12, ['m', 'p', '(']);
  fl(1, 13, ['l', 'w', 'w']);
  fl(9, 1, ['P', 'v', 'Z']);
  return g;
})();

// ---------- path / sand / snow ----------
T.path = (() => {
  const g = T16('o');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, 7);
    if (n < -0.45 || (n < -0.3 && dith(x, y) > 0.6)) g[y][x] = 'b';
    else if (n > 0.5) g[y][x] = 'q';
  }
  const r = rng(7);
  for (let i = 0; i < 10; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'b');
  for (let i = 0; i < 6; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'q');
  // pebbles: lit top-left, shaded bottom-right, cast shadow
  const pebble = (x, y, big) => {
    putw(g, x, y, 'i'); putw(g, x + 1, y, 'y');
    putw(g, x, y + 1, 'y'); putw(g, x + 1, y + 1, 'Y');
    putw(g, x + 2, y + 1, 'n'); putw(g, x + 1, y + 2, 'n'); putw(g, x + 2, y + 2, 'b');
    if (big) { putw(g, x + 2, y, 'Y'); putw(g, x + 3, y + 1, 'n'); }
  };
  pebble(3, 4, true); pebble(11, 9); pebble(6, 13); pebble(14, 1);
  return g;
})();

T.sand = (() => {
  const g = T16('y');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, 21);
    if (n > 0.5 && dith(x, y) > 0.3) g[y][x] = 'i';
    else if (n < -0.55 && dith(x, y) > 0.4) g[y][x] = 'Y';
  }
  // wind ripples: bright crest over a soft shadow
  for (const [x, y, len] of [[1, 3, 5], [9, 6, 6], [4, 10, 6], [12, 13, 5]]) {
    for (let i = 0; i < len; i++) {
      const yy = y + (i === 0 || i === len - 1 ? 1 : 0);
      putw(g, x + i, yy, 'I'); putw(g, x + i, yy + 1, 'Y');
    }
  }
  for (const [x, y] of [[7, 1], [14, 9], [2, 14], [10, 15]]) putw(g, x, y, 'Y');
  for (const [x, y] of [[13, 2], [6, 7], [1, 8]]) putw(g, x, y, 'I');
  return g;
})();

T.snow = (() => {
  const g = T16('w');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, 33);
    if (n < -0.4 || (n < -0.28 && dith(x, y) > 0.6)) g[y][x] = '9';
  }
  // drifts: blue shadows under soft crests
  for (const [x, y, len] of [[2, 4, 6], [9, 9, 6], [1, 13, 5]]) {
    for (let i = 0; i < len; i++) {
      const yy = y + (i === 0 || i === len - 1 ? 0 : 1);
      putw(g, x + i, yy, '9'); putw(g, x + i, yy + 1, '#');
    }
    putw(g, x + 1, y + 1, 'w');
  }
  for (const [x, y] of [[13, 2], [6, 7], [12, 13]]) putw(g, x, y, 'c');
  return g;
})();

// ---------- water: depth bands, ripples and glints ----------
function water(t) {
  const g = T16('u');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x + t * 2, y, 11);
    if (n > 0.35 || (n > 0.2 && dith(x, y) > 0.6)) g[y][x] = 'C';
    else if (n < -0.45 || (n < -0.32 && dith(x, y) > 0.6)) g[y][x] = '7';
  }
  const waves = [[2, 3], [10, 5], [5, 9], [12, 12], [0, 14], [8, 0]];
  for (const [x0, y] of waves) {
    const x = x0 + t * 2;
    putw(g, x, y, '8'); putw(g, x + 1, y, 'c'); putw(g, x + 2, y, '8');
    putw(g, x - 1, y + 1, '8'); putw(g, x + 3, y + 1, 'C');
    putw(g, x, y + 1, 'u'); putw(g, x + 1, y + 1, '7'); putw(g, x + 2, y + 1, 'u');
  }
  for (const [x, y] of t ? [[13, 2], [4, 12]] : [[7, 2], [14, 10]]) putw(g, x, y, 'w');
  return g;
}
T.water = water(0);
T.water2 = (() => {
  const g = water(1);
  return g.slice(15).concat(g.slice(0, 15)); // drift down a row
})();

// ---------- nature on grass (regular tiles: may use grass colours) ----------
const FOL = ['d', 'E', 'e', 'L', 'M'];
function trunk(g, x0, y0, h) {
  for (let y = y0; y < y0 + h; y++) {
    put(g, x0 - 1, y, 'z'); put(g, x0, y, 'o'); put(g, x0 + 1, y, 'b'); put(g, x0 + 2, y, 'n'); put(g, x0 + 3, y, 'B'); put(g, x0 + 4, y, 'z');
  }
  put(g, x0 + 1, y0 + 1, 'n'); put(g, x0 + 2, y0 + 2, 'B');
}
function groundShadow(g, cx, cy, rx) {
  for (let x = Math.round(cx - rx); x <= Math.round(cx + rx); x++) {
    const v = get(g, x, cy);
    if ('1234'.includes(v)) put(g, x, cy, Math.abs(x - cx) < rx - 1 ? '5' : '1');
  }
}

T.tree = (() => {
  const g = clone(T.grass);
  groundShadow(g, 8, 15, 5.5);
  groundShadow(g, 8.5, 14, 3);
  trunk(g, 6, 11, 4);
  put(g, 5, 14, 'z'); put(g, 4, 14, 'b'); put(g, 11, 14, 'n'); put(g, 10, 14, 'z');
  const can = blobLayer([[8, 7, 7.2, 6], [4.6, 7.6, 4.2], [11.6, 7.8, 4.2], [8, 4.2, 5.4, 4], [8, 9.5, 5.8, 3]], FOL, { cluster: 0.09, noise: 0.05 });
  over(g, selOut(can));
  return g;
})();

T.pine = (() => {
  const g = clone(T.grass);
  groundShadow(g, 8, 15, 4.5);
  trunk(g, 6, 12, 3);
  const lay = grid(16, 16);
  const tiers = [[1, 4, 2], [4, 8, 4], [7, 11, 6]]; // [top, bottom, halfwidth]
  for (const [t, b, hw] of tiers) for (let y = t; y <= b; y++) {
    const w = ((y - t) / (b - t)) * hw + 0.6;
    for (let x = 0; x < 16; x++) {
      const dx = x + 0.5 - 8;
      if (Math.abs(dx) > w) continue;
      const u = (dx / w), v = (y - t) / (b - t);
      let val = 0.62 - u * 0.42 - v * 0.25 + (((x + y) % 3 === 0) ? 0.06 : 0);
      lay[y][x] = tone(['d', 'E', 'e', 'L'], val, x, y);
    }
  }
  // lower edge of each tier is in shadow
  for (const [, b] of tiers) for (let x = 0; x < 16; x++) if (lay[b][x] !== '.' && lay[b][x] !== 'L') lay[b][x] = 'd';
  over(g, selOut(lay));
  return g;
})();

T.rock = (() => {
  const g = clone(T.grass);
  groundShadow(g, 8, 13, 6);
  groundShadow(g, 8, 14, 4.5);
  const r = blobLayer([[8, 8.6, 6.4, 4.6], [6.5, 7.6, 3.8, 3.2]], ['0', 'G', 'g', 'l', 'w'], { noise: 0.04 });
  // crack and facet lines
  for (const [x, y] of [[9, 6], [9, 7], [10, 8], [10, 9], [5, 10], [6, 10]]) if (r[y][x] !== '.') r[y][x] = 'G';
  for (const [x, y] of [[8, 6], [8, 7], [9, 8]]) if (r[y][x] !== '.') r[y][x] = 'l';
  // moss on top
  for (const [x, y] of [[6, 4], [7, 4], [5, 5], [8, 4]]) if (r[y][x] !== '.') r[y][x] = y === 4 ? 'L' : 'e';
  over(g, selOut(r));
  return g;
})();

T.bush = (() => {
  const g = clone(T.grass);
  groundShadow(g, 8, 13, 6);
  groundShadow(g, 8, 14, 4);
  const b = blobLayer([[8, 9, 6.3, 4.4], [5, 8.5, 3.6], [11, 8.5, 3.6], [8, 6.6, 3.6, 3]], FOL, { cluster: 0.1, noise: 0.04 });
  over(g, selOut(b));
  for (const [x, y] of [[6, 9], [11, 10], [8, 11]]) { put(g, x, y, 'r'); put(g, x - 1, y - 1, 'A'); put(g, x + 1, y, 'R'); }
  return g;
})();

T.fence = (() => {
  const g = clone(T.grass);
  for (let x = 0; x < 16; x++) {
    put(g, x, 4, 'z'); put(g, x, 5, 'q'); put(g, x, 6, 'b'); put(g, x, 7, 'n'); put(g, x, 8, 'z');
    put(g, x, 10, 'z'); put(g, x, 11, 'o'); put(g, x, 12, 'b'); put(g, x, 13, 'z');
    if ('234'.includes(get(g, x, 14))) put(g, x, 14, '1');
    if ('234'.includes(get(g, x, 9))) put(g, x, 9, '1');
  }
  for (const x of [5, 12]) { put(g, x, 6, 'n'); put(g, x + 1, 12, 'n'); }
  const post = [
    '.zz.',
    'zqbz',
    'zobz',
    'zobz',
    'zonz',
    'zobz',
    'zobz',
    'zobz',
    'zonz',
    'zobz',
    'zobz',
    'zobz',
    'zBBz',
    '5zz5',
  ];
  stamp(g, post, 2, 1); stamp(g, post, 10, 1);
  return g;
})();

// ---------- object tiles: art drawn on grass; the game keys out pixels equal to grass ----------
function onGrass(art, opts = {}) {
  let a = grid(16, 16);
  stamp(a, art, 0, 0, opts.map || null);
  if (opts.enhance !== false) a = enhance(a, opts.enhanceOpts || {});
  const g = clone(T.grass);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = a[y][x];
    if (v === '.') continue;
    if ('12345'.includes(v)) throw new Error(`object tile uses a grass colour '${v}' at ${x},${y}`);
    g[y][x] = v;
  }
  return g;
}

T.sign = onGrass([
  '................',
  '................',
  '.kkkkkkkkkkkkkk.',
  'kqqqqqqqqqqqqqok',
  'kqooooooooooobnk',
  'koBBnBBBoBBnobnk',
  'koooooooooooobnk',
  'kobbbobbobbbobnk',
  'koooooooooooobnk',
  'knnnnnnnnnnnnnBk',
  '.kkkkkkobkkkkkk.',
  '......kobk......',
  '......kobk......',
  '......konk......',
  '......kBBk......',
  '.......kk.......',
], { enhanceOpts: { light: false } });

const CHEST = [
  '................',
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kqqqoooooooobk.',
  '.koWoooooooofnk.',
  '.kbFbbbbbbbbFnk.',
  '.kkFkkkWfkkkFkk.',
  '.kbFbbkfFkbbFnk.',
  '.koFoookkooofnk.',
  '.koFoooooooofnk.',
  '.kbFbbbbbbbbFnk.',
  '.kBNBBBBBBBBNBk.',
  '.kkkkkkkkkkkkkk.',
  '................',
  '................',
];
T.chest = onGrass(CHEST, { enhanceOpts: { light: false } });

T.chest_open = onGrass([
  '................',
  '..kkkkkkkkkkkk..',
  '.kBNBBBBBBBBNBk.',
  '.knFnnnnnnnnFBk.',
  '.kbFkkkkkkkkFnk.',
  '.kkkWkfWkfkfkkk.',
  '.kBkfWkfFkfFkBk.',
  '.kkkkkkkkkkkkkk.',
  '.kbFbbbbbbbbFnk.',
  '.koFoooooooofnk.',
  '.koFoooooooofnk.',
  '.kbFbbbbbbbbFnk.',
  '.kBNBBBBBBBBNBk.',
  '.kkkkkkkkkkkkkk.',
  '................',
  '................',
], { enhanceOpts: { light: false } });

T.statue = onGrass([
  '.......kk.k.....',
  '......klgkgk....',
  '.....kwllggGk...',
  '....kllkllgGGk..',
  '...kwllllllgGk..',
  '..kwlllllllggGk.',
  '..klggklllgggGk.',
  '..kkkk.kllggGGk.',
  '......kwllggGGk.',
  '.....kwlllggGGk.',
  '...kkkkkkkkkkkk.',
  '...kwlllllllgGk.',
  '...kggggggggg0k.',
  '...kGGGGGGGGG0k.',
  '..kkkkkkkkkkkkk.',
  '................',
]);

// ---------- stone, castle ----------
// bevelled bricks: lit top row and left column, shaded bottom/right, dark mortar, speckle texture
function bricks(r, opts = {}) { // r = [mortar, deep, face, lit, shine]
  const [mo, dk, fa, lt, sh] = r;
  const g = T16(fa);
  for (let course = 0; course < 4; course++) {
    const y0 = course * 4, off = course % 2 ? 4 : 0;
    for (let x = 0; x < 16; x++) { putw(g, x, y0 + 3, mo); putw(g, x, y0, lt); putw(g, x, y0 + 2, dk); }
    for (const jx of [off, off + 8]) {
      for (let y = y0; y < y0 + 3; y++) putw(g, jx, y, mo);
      putw(g, jx + 1, y0, sh); putw(g, jx + 1, y0 + 1, lt);
      putw(g, jx - 1, y0 + 1, dk);
    }
  }
  const rr = rng(opts.seed || 3);
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rr() * 16), y = Math.floor(rr() * 16);
    if (g[y][x] === fa) g[y][x] = rr() < 0.5 ? dk : lt;
  }
  return g;
}
T.wall = bricks(['0', 'G', 'g', 'l', 'w']);

T.wall_top = (() => {
  const g = clone(T.wall);
  // walkway behind the battlements
  for (let y = 0; y <= 6; y++) for (let x = 0; x < 16; x++) g[y][x] = (x + y) % 4 === 0 ? '0' : 'K';
  for (let x = 0; x < 16; x++) put(g, x, 6, 'G');
  let m = grid(16, 16);
  stamp(m, [
    '...kkkkkkkkkk...',
    '...kwlllllllk...',
    '...klgggggggk...',
    '...klgggggGGk...',
    '...klggggggGk...',
    '...klggggggGk...',
    '...kgGGGGGGGk...',
  ], 0, 0);
  m = enhance(m);
  over(g, m);
  for (let x = 0; x < 16; x++) { put(g, x, 7, 'k'); put(g, x, 8, 'l'); }
  return g;
})();

T.floor = (() => {
  const g = T16('o');
  const seams = [5, 13, 2, 9];
  for (let p = 0; p < 4; p++) {
    const y0 = p * 4;
    for (let x = 0; x < 16; x++) { put(g, x, y0, 'q'); put(g, x, y0 + 2, (x + p * 5) % 7 === 0 ? 'b' : 'o'); put(g, x, y0 + 3, 'n'); }
    const sx = seams[p];
    for (let y = y0; y < y0 + 3; y++) { putw(g, sx, y, 'B'); putw(g, sx + 1, y, y === y0 ? 'q' : 'o'); putw(g, sx - 1, y, 'b'); }
    putw(g, sx, y0 + 3, 'z');
    // wood grain streaks and a knot
    for (let i = 0; i < 4; i++) putw(g, sx + 3 + i, y0 + 1, i === 1 || i === 2 ? 'b' : 'o');
    putw(g, sx + 9, y0 + 2, 'b'); putw(g, sx + 10, y0 + 2, 'b');
    if (p % 2 === 0) { putw(g, sx + 6, y0 + 2, 'n'); putw(g, sx + 7, y0 + 2, 'b'); }
  }
  return g;
})();

T.carpet = (() => {
  const g = T16('r');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const a = (x + y) % 8, b = (x - y + 16) % 8;
    if (a === 0 || b === 0) g[y][x] = 'R';
    else if (a === 1 || b === 7) g[y][x] = 'A'; // lit edge of each diamond line
    else if (a === 7 || b === 1) g[y][x] = 'D';
  }
  for (const [x, y] of [[4, 0], [12, 0], [0, 4], [8, 4], [4, 8], [12, 8], [0, 12], [8, 12]]) { putw(g, x, y, 'F'); }
  for (const [x, y] of [[4, 4], [12, 12], [12, 4], [4, 12]]) {
    putw(g, x, y, 'W'); putw(g, x + 1, y, 'F'); putw(g, x - 1, y, 'f'); putw(g, x, y + 1, 'N'); putw(g, x, y - 1, 'f');
  }
  return g;
})();

T.checker = (() => {
  const g = T16('i');
  const white = (x0, y0) => {
    rect(g, x0, y0, x0 + 7, y0 + 7, 'i');
    for (let i = 0; i < 8; i++) { put(g, x0 + i, y0, 'I'); put(g, x0, y0 + i, 'I'); put(g, x0 + i, y0 + 7, 'Y'); put(g, x0 + 7, y0 + i, 'Y'); put(g, x0 + i, y0 + 6, i ? 'y' : 'I'); }
    for (const [x, y] of [[2, 3], [3, 4], [4, 4], [5, 5], [5, 2]]) put(g, x0 + x, y0 + y, 'y');
  };
  const black = (x0, y0) => {
    rect(g, x0, y0, x0 + 7, y0 + 7, '|');
    for (let i = 0; i < 8; i++) { put(g, x0 + i, y0, '['); put(g, x0, y0 + i, '['); put(g, x0 + i, y0 + 7, 'k'); put(g, x0 + 7, y0 + i, 'k'); put(g, x0 + i, y0 + 6, i ? ';' : '['); }
    for (const [x, y] of [[2, 2], [3, 3], [4, 3], [5, 4]]) put(g, x0 + x, y0 + y, ';');
    put(g, x0 + 1, y0 + 1, ']');
  };
  white(0, 0); black(8, 0); black(0, 8); white(8, 8);
  return g;
})();

// roof shingles: each course casts a shadow on the one below; rounded tile ends; lit upper-left
function roofTiles(r) { // [outline/shadow, dark, main, light, shine]
  const [sh, dk, mn, lt, hi] = r;
  const g = T16(mn);
  for (let course = 0; course < 4; course++) {
    const y0 = course * 4, off = course % 2 ? 4 : 0;
    for (let x = 0; x < 16; x++) { putw(g, x, y0, sh); putw(g, x, y0 + 1, lt); putw(g, x, y0 + 3, dk); }
    for (const sx of [off, off + 8]) {
      for (let y = y0 + 1; y <= y0 + 3; y++) putw(g, sx, y, sh);
      putw(g, sx + 1, y0 + 3, sh); putw(g, sx + 7, y0 + 3, dk);
      putw(g, sx + 1, y0 + 1, hi); putw(g, sx + 2, y0 + 1, hi); putw(g, sx + 1, y0 + 2, lt);
      putw(g, sx - 1, y0 + 2, dk);
    }
  }
  return g;
}
T.roof = roofTiles(['D', 'R', 'r', 'A', '(']);
T.roof_blue = roofTiles(['U', '7', 'u', 'C', '8']);

T.house_wall = (() => {
  const g = T16('i');
  const r = rng(5);
  for (let i = 0; i < 10; i++) { const x = Math.floor(r() * 13) + 3, y = 4 + Math.floor(r() * 11); putw(g, x, y, 'y'); if (r() < 0.4) putw(g, x + 1, y, 'I'); }
  // timber beam along the top and the left post
  for (let x = 0; x < 16; x++) { put(g, x, 0, 'o'); put(g, x, 1, 'n'); put(g, x, 2, 'B'); put(g, x, 3, 'y'); }
  for (let y = 0; y < 16; y++) { put(g, 0, y, 'o'); put(g, 1, y, 'n'); put(g, 2, y, y > 2 ? 'B' : g[y][2]); if (y > 3) put(g, 3, y, 'y'); }
  put(g, 0, 0, 'q'); put(g, 1, 0, 'q');
  for (const y of [6, 11]) put(g, 1, y, 'b');
  for (let x = 0; x < 16; x++) put(g, x, 15, x < 2 ? 'n' : 'Y');
  return g;
})();

T.window = (() => {
  const g = clone(T.house_wall);
  let m = grid(16, 16);
  stamp(m, [
    'kkkkkkkkkk',
    'kqoooooonk',
    'kocc8BccBk',
    'koc87B78Bk',
    'ko87uB7uBk',
    'kooooooonk',
    'koc87B78Bk',
    'ko87uB7uBk',
    'knnnnnnnBk',
    'kkkkkkkkkk',
    '.kqoooonk.',
    '..kkkkkk..',
  ], 4, 2);
  m = enhance(m, { light: false });
  over(g, m);
  stamp(g, ['A.r.e.r'], 6, 12);
  stamp(g, ['r.e.L.r'], 6, 13);
  return g;
})();

T.door = (() => {
  const g = clone(T.house_wall);
  let m = grid(16, 16);
  stamp(m, [
    '...kkkkkk...',
    '..kqoooobk..',
    '.kqbobobonk.',
    '.kobobobonk.',
    '.kobobobonk.',
    '.kobobobonk.',
    '.kobobWfnBk.',
    '.kobobobNnk.',
    '.kobobobonk.',
    '.kobobobonk.',
    '.kobobobonk.',
    '.knBnBnBnBk.',
    '.kgllllllgk.',
    'k0GGGGGGGG0k',
  ], 2, 2);
  m = enhance(m, { light: false });
  over(g, m);
  return g;
})();

T.castle_door = (() => {
  const g = clone(T.wall);
  let m = grid(16, 16);
  stamp(m, [
    '....kkkkkk....',
    '..kkwlllllkk..',
    '.kwlkkkkkkglk.',
    '.klkBnnnnBkgk.',
    'kwkBnbnbnbBkgk',
    'klknbnbnbnBkgk',
    'klkGllllllGkgk',
    'klknbnbnbnBkgk',
    'klknbnbnbnBkgk',
    'klknbFWnbnBkgk',
    'klknbnbnbnBkgk',
    'klkGllllllGkgk',
    'klknbnbnbnBkGk',
    'kkkkkkkkkkkkkk',
  ], 1, 2);
  m = enhance(m, { light: false });
  over(g, m);
  return g;
})();

T.bridge = (() => {
  const g = clone(T.water);
  for (let x = 0; x < 16; x++) {
    put(g, x, 1, 'z'); put(g, x, 2, 'b'); put(g, x, 3, 'z');
    for (let y = 4; y <= 12; y++) put(g, x, y, 'o');
    put(g, x, 4, 'q');
    put(g, x, 12, 'b'); put(g, x, 13, 'z'); put(g, x, 14, '7'); put(g, x, 15, get(g, x, 15) === 'w' ? 'u' : get(g, x, 15));
  }
  for (const sx of [3, 7, 11, 15]) for (let y = 4; y <= 12; y++) { put(g, sx, y, 'n'); }
  for (const sx of [4, 8, 12, 0]) for (let y = 5; y <= 12; y++) if (g[y][sx] === 'o') put(g, sx, y, 'q');
  for (const sx of [0, 8]) { for (let y = 0; y <= 14; y++) put(g, sx, y, y % 13 === 0 ? 'z' : y < 4 ? 'o' : 'b'); put(g, sx + 1, 1, 'z'); put(g, sx + 1, 2, 'n'); put(g, sx + 1, 3, 'z'); }
  for (const [x, y] of [[5, 7], [13, 9], [2, 10], [10, 6]]) put(g, x, y, 'b');
  return g;
})();

T.stairs = (() => {
  const g = T16('g');
  const shades = [['w', 'l', 'g'], ['l', 'g', 'G'], ['g', 'G', '0'], ['G', '0', 'K'], ['0', 'K', 'k']];
  for (let s = 0; s < 5; s++) {
    const y0 = s * 3 + 1;
    for (let x = 2; x < 14; x++) { put(g, x, y0, shades[s][0]); put(g, x, y0 + 1, shades[s][1]); put(g, x, y0 + 2, shades[s][2]); }
    put(g, 13, y0, shades[s][1]); put(g, 12, y0 + 2, shades[s][2]);
  }
  for (let y = 0; y < 16; y++) { put(g, 0, y, 'l'); put(g, 1, y, 'k'); put(g, 14, y, 'k'); put(g, 15, y, 'G'); }
  for (let x = 0; x < 16; x++) put(g, x, 0, 'k');
  return g;
})();

T.torch = (() => {
  const g = clone(T.wall);
  // warm glow on the bricks around the flame
  for (let y = 0; y < 13; y++) for (let x = 2; x < 14; x++) {
    const d = Math.hypot(x - 7.5, y - 5);
    const v = g[y][x];
    if (d < 4) { if (v === 'g') g[y][x] = 'o'; else if (v === 'l' || v === 'w') g[y][x] = 'q'; else if (v === 'G') g[y][x] = 'b'; }
    else if (d < 6.2) { if (v === 'g') g[y][x] = 'Y'; else if (v === 'l' || v === 'w') g[y][x] = 'y'; else if (v === 'G') g[y][x] = 'n'; }
  }
  stamp(g, [
    '.....+......',
    '....+/+.....',
    '...+/O/+....',
    '...+/fO-+...',
    '..+OfWfO-+..',
    '..-OfwfO-+..',
    '...-OffO+...',
    '...zzzzzz...',
    '...zqbnBz...',
    '....zbBz....',
    '...0zbnz0...',
    '...0lGnG0...',
    '....0GG0....',
    '.....00.....',
  ], 2, 0);
  return g;
})();

T.pillar = (() => {
  const g = clone(T.checker);
  let m = grid(16, 16);
  stamp(m, [
    '.kkkkkkkkkkkkkk.',
    '.kwwllllllllggk.',
    '.kllgggggggggGk.',
    '..kkkkkkkkkkkk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '...kwlglgllgGk..',
    '..kkkkkkkkkkkkk.',
    '.kwllllllllgggGk',
    '.kgggggggggGGG0k',
    '.kkkkkkkkkkkkkkk',
  ], 0, 0);
  m = enhance(m, { light: false });
  over(g, m);
  return g;
})();

T.throne = (() => {
  const g = clone(T.carpet);
  let m = grid(16, 16);
  stamp(m, [
    '.....kkkkkk.....',
    '....kWfffFFk....',
    '...kfkkkkkkFk...',
    '...kfkArrrRkFk..',
    '...kFkrrrrRkFk..',
    '...kFkrrrrRkFk..',
    '...kFkrrrRDkFk..',
    '.kkkFkrrrRDkFkk.',
    'kWfkFkkkkkkFkfFk',
    'kfFkFArrrrRFkFNk',
    'kFNkrrrrrrRRkFNk',
    'kkkkkkkkkkkkkkkk',
    '.kfffffffffffFk.',
    '.kFkkkkkkkkkkNk.',
    '.kkk........kkk.',
    '................',
  ], 0, 0);
  m = enhance(m, { light: false });
  over(g, m);
  return g;
})();

T.cave = (() => {
  const g = T16('g');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, 77);
    g[y][x] = n > 0.4 ? 'l' : n < -0.35 ? 'G' : 'g';
  }
  for (const [x, y] of [[1, 3], [12, 2], [14, 8], [2, 10]]) { putw(g, x, y, '0'); putw(g, x + 1, y, 'G'); putw(g, x + 1, y + 1, '0'); putw(g, x, y - 1, 'w'); }
  stamp(g, [
    '.....kkkkkk.....',
    '...kk0000GGkk...',
    '..k00kkkkkkGGk..',
    '.k0kkkkkkkkkkGk.',
    '.k0kkkkkkkkkkGk.',
    'k0kkkkkkkkkkkkGk',
    'k0kkkkkkkkkkkkGk',
    'k0kkkkkkkkkkkkGk',
    'k0kkkkkkkkkkkkGk',
    'k0kkkkkkkkkkkkGk',
    'kGkkkkkkkkkkkkgk',
    'GGgGggGGggGgGGgG',
  ], 0, 4);
  return g;
})();

T.ice_tree = (() => {
  const g = clone(T.snow);
  for (let x = 4; x < 12; x++) if (g[15][x] === 'w' || g[15][x] === '9') g[15][x] = '#';
  trunk(g, 6, 12, 3);
  const lay = grid(16, 16);
  const tiers = [[1, 4, 2], [4, 8, 4], [7, 11, 6]];
  for (const [t, b, hw] of tiers) for (let y = t; y <= b; y++) {
    const w = ((y - t) / (b - t)) * hw + 0.6;
    for (let x = 0; x < 16; x++) {
      const dx = x + 0.5 - 8;
      if (Math.abs(dx) > w) continue;
      const u = dx / w;
      // snow lies on the upper part of each tier, needles show below
      const snowy = (y - t) <= 1 || (y - t) < (b - t) * 0.5 && u < 0.2;
      lay[y][x] = snowy ? (u < -0.3 ? 'w' : u < 0.4 ? '9' : '#') : (u < 0 ? 't' : '=');
    }
  }
  over(g, selOut(lay));
  return g;
})();

T.lava = (() => {
  const g = T16('O');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = wnoise(x, y, 99);
    if (n > 0.4) g[y][x] = 'f'; else if (n > 0.2 && dith(x, y) > 0.5) g[y][x] = '/'; else if (n < -0.4) g[y][x] = '-';
  }
  const crust = (x, y) => stamp(g, ['.RR.', 'RBnR', 'RnzR', '.DD.'], x, y, null, true);
  crust(1, 2); crust(9, 7); crust(4, 11); crust(13, 13);
  for (const [x, y] of [[7, 1], [3, 9], [13, 4], [9, 14]]) putw(g, x, y, 'W');
  return g;
})();

T.dark_floor = (() => {
  const g = T16('x');
  for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
    const x0 = bx * 8 + (by ? 4 : 0), y0 = by * 8;
    for (let i = 0; i < 8; i++) {
      putw(g, x0 + i, y0, 'V'); putw(g, x0, y0 + i, 'V');
      putw(g, x0 + i, y0 + 1, i > 0 && i < 7 ? 'P' : g[y0 + 1][(x0 + i) % 16]);
      putw(g, x0 + i, y0 + 7, '@'); putw(g, x0 + 7, y0 + i, '@');
    }
    putw(g, x0 + 7, y0, 'P'); putw(g, x0, y0 + 7, 'P'); putw(g, x0, y0, 'v');
    putw(g, x0 + 1, y0 + 1, 'v');
  }
  for (const [x, y] of [[3, 4], [10, 12], [13, 4], [5, 11]]) putw(g, x, y, '@');
  for (const [x, y] of [[4, 4], [11, 12]]) putw(g, x, y, 'P');
  return g;
})();

// ---------- Trophy Room objects (drawn on grass; the game keys the grass out) ----------
const PLINTH = [
  '..kkkkkkkkkkkk..',
  '..kwwlllllllgk..',
  '..klggggggggGk..',
  '..kkkkkkkkkkkk..',
  '...kwlglllgGk...',
  '...klgWFFlgGk...',
  '...kwlglllgGk...',
  '..kkkkkkkkkkkk..',
  '..kwllllllllgk..',
];
function onPlinth(top) {
  const rows = top.concat(PLINTH);
  rows[15] = '..kkkkkkkkkkkk..';
  return onGrass(rows, { enhanceOpts: { light: false } });
}
const EMPTY_TOP = Array(7).fill('................');
T.plinth = onPlinth(EMPTY_TOP);
T.trophy_gold = onPlinth([
  '.......W........',
  '....kkkkkkkk....',
  '..kkkfWfffFFkkk.',
  '..kFkfWfffFNkFk.',
  '..kkkkfWfFNkkkk.',
  '......kfNk......',
  '.....kfFFNk.....',
]);
T.trophy_cat = onPlinth([
  '................',
  '....kkkkkkkkk...',
  '..kkkwlKlKlgkkk.',
  '..klkwlKKKlgklk.',
  '..kkkkwlllgkkkk.',
  '......klgk......',
  '.....kwlggk.....',
]);
T.shard = onPlinth([
  '.......k....c...',
  '..c...kck.......',
  '.....kcw8k......',
  '.....k8Cuk...c..',
  '......kuk.......',
  '....kZvvvvVk....',
  '...kvVVVVVPxk...',
]);
T.crown_case = onPlinth([
  '................',
  '...k...kk...k...',
  '..kWk.kWfk.kfk..',
  '..kfFkfrfFkfNk..',
  '..kfFFFFFFFFNk..',
  '...kArrrrrrRk...',
  '..kRrrrrrrrRDk..',
]);
T.wardrobe = onGrass([
  '...kk.....kkkk..',
  '..kobkk..kqoobk.',
  '...kobbk.kocwcnk',
  '..kAAkbk.ko8cwnk',
  '..krwrrk.kocc8nk',
  '..kRrrRk.kow88nk',
  '...kRrkbkko8c8nk',
  '....kk.bkkoc88nk',
  '......kbk.knnnBk',
  '......kbk..kbBk.',
  '......kbk..kbBk.',
  '......kbk..kbBk.',
  '......kbk..kbBk.',
  '....kkobBkkkbBk.',
  '...kqobbnBkknBk.',
  '...kkkkkkkkkkkk.',
]);
T.records = onGrass([
  '................',
  '.kkkkkkkkkkkkkk.',
  'kqqqqqqqqqqqqqnk',
  'kokIiiiiiiiiikBk',
  'kokiYYYiYYYiykBk',
  'kokiiiiiiiiiykBk',
  'kokiYYiYYYYiykBk',
  'kokiiiiiiiiAykBk',
  'kokiYYYYiiirykBk',
  'kokiyyyyyyyyykBk',
  'knnnnnnnnnnnnnBk',
  '.kkkkkkkkkkkkkk.',
  '..kbk......kbk..',
  '..kbk......kbk..',
  '..knk......knk..',
  '..kkk......kkk..',
]);

const tiles = {};
for (const k of Object.keys(T)) tiles[k] = toRows(T[k]);
module.exports = tiles;
