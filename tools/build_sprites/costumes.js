'use strict';
// Costume overlays for Joey (drawn on top of chars.joey / chars.joey_sit / portraits.joey).
// Each overlay frame is 16x16 (portrait 32x32), '.' = transparent everywhere except the costume.
// Joey's head does not move between frames, so per view we place the costume at fixed anchors;
// sit frames are the walk frames shifted up by 1 row. Dangling ends swing on walk frame 1.
const { grid, put, rect, poly, line, ell, toRows, mirror, get, enhance, volume } = require('./lib');
const chars = require('./chars');
const portraits = require('./portraits');

// pieces: list of [x, y, colour]; helper to stamp a string pattern at (ox, oy)
function pat(rows, ox, oy) {
  const out = [];
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== '.') out.push([ox + x, oy + y, r[x]]); });
  return out;
}

// Each costume: fn(view, frame, swing) -> pixel list in WALK coordinates.
// view: 'down' (front), 'up' (back), 'left' (profile, facing left)
const DEF = {
  bandana: (v, s) => {
    if (v === 'down') return [
      ...pat(['RrrwrrrrwrrR'], 1, 11),
      ...pat(['rwrrRr', '.rrwR', '..rR'], 3 + s, 12),
    ];
    if (v === 'up') return [
      ...pat(['RrrwrrrrwrrR'], 1, 11),
      ...pat(['rRr'], 5, 10),
      ...(s ? pat(['r...r', 'R...R'], 4, 12) : pat(['r.r', 'R.R'], 5, 12)),
    ];
    return [ // profile: band round the neck, triangle on the chest, knot behind
      ...pat(['...rrrrR', '.rrrwrR', 'rwrrR', '.rR'], 1, 9).map(([x, y, c]) => [x, y + 1, c]),
      ...(s ? pat(['rR', '.R'], 9, 10) : pat(['r', 'R'], 9, 10)),
    ];
  },
  sailor: (v) => { // tilted white cap with navy band
    if (v === 'left') return pat(['..kkk', '.kwwlk', 'kUUUUk', 'kwwwwlk'], 1, 0);
    return pat(['...kkk.', '..kwwlk', '.kUUUUk', 'kwwwwwl'], 3, 1);
  },
  scarf: (v, s) => {
    if (v === 'down') return [
      ...pat(['tTTwTTwTTwTt', '.TwTT...TwTt'], 0, 11).map(([x, y, c]) => [x + 1, y, c]),
      ...(s ? pat(['TwT', 'wTw', 'k.k'], 9, 13) : pat(['TwT', 'wTw', 'k.k'], 8, 13)),
    ];
    if (v === 'up') return pat(['tTTwTTwTTwTt', '.tTwTTwTTwt'], 1, 11);
    return [
      ...pat(['...TwTTt', 'TTwTTwTt', '.tTTw'], 1, 10),
      ...(s ? pat(['Tw', 'wT', 'k.k'], 4, 13) : pat(['wT', 'Tw', 'kk'], 3, 13)),
    ];
  },
  crown: (v) => { // three-pointed gold crown with a red gem
    if (v === 'left') return pat(['...k...', '.kkfkk.', 'kfkfkfk', 'kFfrfFk', 'kFFFFFk'], 1, -1);
    return pat(['...k...', '.kkfkk.', 'kfkfkfk', 'kFfrfFk', 'kFFFFFk'], 3, 0);
  },
};
// back view hides the crown gem
const BACK_FIX = { crown: (px) => px.map(([x, y, c]) => [x, y, c === 'r' ? 'f' : c]) };

function frame(id, view, f, dy, base) {
  const g = grid(16, 16);
  let px = DEF[id](view, f);
  if (view === 'up' && BACK_FIX[id]) px = BACK_FIX[id](px);
  for (const [x, y, c] of px) {
    const yy = y + dy;
    if (c === 'k') { // outline only where it does not paint over Joey's fur
      const under = base[yy] && base[yy][x];
      if (under !== undefined && under !== '.' && under !== 'k') continue;
    }
    put(g, x, yy, c);
  }
  return toRows(g);
}

// ---------- portraits (32x32, aligned to portraits.joey) ----------
const PG = () => grid(32, 32);
function outl(g, c = 'k') { // outline overlay pixels onto transparent cells
  const add = [];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (g[y][x] !== '.') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const v = get(g, x + dx, y + dy); return v !== '.' && v !== c; })) add.push([x, y]);
  }
  for (const [x, y] of add) g[y][x] = c;
}
const PORT = {
  bandana: () => {
    const g = PG();
    rect(g, 6, 24, 26, 26, 'r');
    poly(g, [[9, 26], [23, 26], [16, 32]], 'r');
    poly(g, [[16, 26], [23, 26], [16, 32]], 'R', (x, y, v) => v === 'r');
    for (let x = 6; x <= 26; x++) put(g, x, 26, get(g, x, 26) === 'r' ? 'r' : get(g, x, 26));
    for (const [x, y] of [[8, 25], [12, 24], [16, 25], [20, 24], [24, 25], [12, 28], [16, 29], [19, 28], [15, 27]]) put(g, x, y, 'w');
    outl(g);
    return toRows(g);
  },
  sailor: () => {
    const g = PG();
    poly(g, [[10, 7], [11, 2], [20, 0.5], [23, 5], [23, 7]], 'w'); // dome, tilted
    poly(g, [[17, 1], [20, 0.5], [23, 5], [23, 7], [19, 7]], 'l', (x, y, v) => v === 'w');
    poly(g, [[10, 5], [23, 3.5], [23.5, 6], [10, 7.5]], 'U');
    line(g, 21, 4, 22, 4, 'u');
    poly(g, [[7, 9.5], [8, 7], [25, 5], [26, 7.5]], 'w'); // brim
    poly(g, [[7, 9.5], [26, 7.5], [26, 8.5], [8, 10]], 'l');
    outl(g);
    return toRows(g);
  },
  scarf: () => {
    const g = PG();
    poly(g, [[4, 23], [28, 23], [27, 28], [5, 28]], 'T');
    for (let y = 23; y <= 28; y++) for (let x = 0; x < 32; x++) if (g[y][x] === 'T' && ((x + y) % 6 < 2)) g[y][x] = 'w';
    rect(g, 19, 28, 23, 31, 'T'); // hanging end
    for (const y of [29, 31]) for (let x = 19; x <= 23; x++) put(g, x, y, 'w');
    for (let x = 5; x <= 27; x++) if (g[28][x] === 'T') g[28][x] = 't';
    outl(g);
    return toRows(g);
  },
  crown: () => {
    const g = PG();
    poly(g, [[9, 8], [9, 2], [12, 5], [16, -0.5], [20, 5], [23, 2], [23, 8]], 'F');
    poly(g, [[10, 7], [10, 3.5], [12, 6], [16, 1], [16, 7]], 'f', (x, y, v) => v === 'F');
    rect(g, 9, 7, 23, 8, 'F'); line(g, 10, 7, 22, 7, 'f');
    ell(g, 16, 5, 1.6, 1.6, 'r'); put(g, 16, 4, 'p');
    put(g, 9, 2, 'w'); put(g, 23, 2, 'f'); put(g, 16, 0, 'w');
    put(g, 12, 7, 'C'); put(g, 20, 7, 'C');
    outl(g);
    return toRows(g);
  },
};

const ICON = {
  bandana: ['........', 'kkkkkkkk', 'krrwrrrk', '.krrrwk.', '.kwrrrk.', '..krRk..', '...kk...', '........'],
  sailor: ['........', '..kkkk..', '.kwwwlk.', '.kUUUUk.', 'kwwwwwlk', '.kkkkkk.', '........', '........'],
  scarf: ['........', 'kkkkkkkk', 'kTwTTwTk', 'ktTwtTwk', '.kkkkTwk', '....kwTk', '....kTwk', '....kkkk'],
  crown: ['...k....', 'k.kfk..k', 'kfkfkkfk', 'kfFrfFfk', 'kFFFFFFk', 'kkkkkkkk', '........', '........'],
};

const fromRowsSafe = (rows) => rows.map(r => r.split(''));
const costumes = {};
for (const id of Object.keys(DEF)) {
  const c = { walk: {}, sit: {} };
  for (const [set, src, dy] of [['walk', 'joey', 0], ['sit', 'joey_sit', -1]]) {
    for (const v of ['down', 'up', 'left']) {
      c[set][v] = [0, 1].map(f => frame(id, v, set === 'walk' ? f : 0, dy, chars[src][v][f]));
    }
    // right mirrors left; the 16-bit pass runs after mirroring so light still comes from the top-left
    c[set].right = c[set].left.map(mirror);
    for (const d of ['down', 'up', 'left', 'right']) c[set][d] = c[set][d].map(f => enhance(f));
  }
  c.portrait = toRows(enhance(volume(fromRowsSafe(PORT[id]())), { bands: true }));
  c.icon = enhance(ICON[id]);
  costumes[id] = c;
}
module.exports = costumes;
