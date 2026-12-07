'use strict';
const L = require('./lib');
const { grid, clone, stamp, putw, put, rect, ell, toRows, fromRows, outline, rng } = L;

const T = {};
const T16 = (c) => grid(16, 16, c);

// ---------- grass ----------
function grassBase() {
  const g = T16('e');
  // tiny 'v' tufts (dark) and light speckles, wrapped -> seamless
  const tufts = [[2, 2], [11, 1], [6, 7], [14, 9], [3, 12], [9, 13]];
  for (const [x, y] of tufts) { putw(g, x, y, 'E'); putw(g, x + 2, y, 'E'); putw(g, x + 1, y + 1, 'E'); }
  const lights = [[5, 3], [13, 5], [1, 8], [10, 10], [7, 15], [15, 14], [4, 5]];
  for (const [x, y] of lights) putw(g, x, y, 'L');
  return g;
}
T.grass = grassBase();

T.grass2 = (() => {
  const g = grassBase();
  const tuft = [
    '..L.L..',
    'L.LeL.L',
    '.LELEL.',
    '..EEE..',
  ];
  stamp(g, tuft, 1, 2, null, true);
  stamp(g, tuft, 8, 9, null, true);
  stamp(g, ['.L.', 'LEL', '.E.'], 11, 2, null, true);
  stamp(g, ['.L.', 'LEL', '.E.'], 3, 11, null, true);
  return g;
})();

T.flowers = (() => {
  const g = grassBase();
  const fl = (x, y, petal, center) => {
    putw(g, x, y - 1, petal); putw(g, x - 1, y, petal); putw(g, x + 1, y, petal); putw(g, x, y + 1, petal);
    putw(g, x, y, center);
    putw(g, x + 1, y + 1, 'E'); putw(g, x - 1, y + 1, 'E'); putw(g, x, y + 2, 'E');
  };
  fl(3, 3, 'r', 'f');
  fl(11, 5, 'w', 'f');
  fl(6, 10, 'f', 'O');
  fl(13, 12, 'r', 'f');
  fl(1, 13, 'w', 'f');
  putw(g, 8, 2, 'p'); putw(g, 15, 1, 'f'); putw(g, 9, 14, 'p');
  return g;
})();

// ---------- path / sand / snow ----------
T.path = (() => {
  const g = T16('o');
  const r = rng(7);
  for (let i = 0; i < 14; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'b');
  for (let i = 0; i < 8; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'y');
  const pebble = (x, y) => { putw(g, x, y, 'y'); putw(g, x + 1, y, 'y'); putw(g, x, y + 1, 'b'); putw(g, x + 1, y + 1, 'b'); };
  pebble(3, 4); pebble(11, 9); pebble(6, 13); pebble(14, 1);
  putw(g, 8, 6, 'Y'); putw(g, 9, 6, 'Y'); putw(g, 1, 10, 'Y');
  return g;
})();

T.sand = (() => {
  const g = T16('y');
  const r = rng(21);
  for (let i = 0; i < 12; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'Y');
  for (let i = 0; i < 10; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'i');
  // little ripple dunes
  for (const [x, y] of [[2, 5], [9, 12], [10, 3]]) { putw(g, x, y, 'Y'); putw(g, x + 1, y, 'Y'); putw(g, x + 2, y - 1, 'i'); putw(g, x + 3, y - 1, 'i'); }
  return g;
})();

T.snow = (() => {
  const g = T16('w');
  const r = rng(33);
  for (let i = 0; i < 10; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'l');
  for (let i = 0; i < 7; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'c');
  for (const [x, y] of [[3, 3], [11, 10]]) { putw(g, x, y, 'c'); putw(g, x + 1, y, 'l'); putw(g, x + 2, y, 'c'); }
  return g;
})();

// ---------- water ----------
function water(shift) {
  const g = T16('C');
  // deeper patches
  const deep = [[0, 6], [1, 6], [2, 6], [9, 14], [10, 14], [11, 14], [12, 14], [5, 1], [6, 1], [13, 7], [14, 7]];
  for (const [x, y] of deep) putw(g, x + shift, y, 'u');
  // wave crests (highlight arcs)
  const waves = [[2, 3], [10, 5], [5, 9], [12, 12], [0, 14]];
  for (const [x, y] of waves) {
    putw(g, x + shift, y, 'c'); putw(g, x + 1 + shift, y, 'c'); putw(g, x + 2 + shift, y, 'c');
    putw(g, x - 1 + shift, y + 1, 'c'); putw(g, x + 3 + shift, y + 1, 'C');
  }
  putw(g, 7 + shift, 2, 'w'); putw(g, 14 + shift, 10, 'w');
  return g;
}
T.water = water(0);
T.water2 = (() => {
  const g = water(2);
  // shift rows a bit to add vertical motion
  return g.slice(15).concat(g.slice(0, 15));
})();

// ---------- canopy / organic objects on grass ----------
function onGrass(art, map) {
  const g = clone(T.grass);
  stamp(g, art, 0, 0, map || null);
  return g;
}

T.tree = onGrass([
  '................',
  '.....kkkkkk.....',
  '...kkLLLeeekk...',
  '..kLLLLeeeeeEk..',
  '.kLLLeeeeLeeEEk.',
  '.kLLeeeeLLeeeEk.',
  'kLLeeeeeeeeeeEEk',
  'kLeeeLeeeeeeEEEk',
  'keeeLLeeeeeEEEEk',
  'kEeeeeeeeeEEEEdk',
  '.kEEeeeeeEEEEddk',
  '.kdEEEEEEEEEddk.',
  '..kkdddEEdddkk..',
  '....kkkobkkk....',
  '....EkobbBkE....',
  '.....EkkkkE.....',
]);

T.pine = onGrass([
  '.......kk.......',
  '......kEdk......',
  '.....kEEddk.....',
  '....kEeEEddk....',
  '...kkEEEEdkkk...',
  '....kEeEEddk....',
  '...kEEeEEEddk...',
  '..kkEEEEEEddkk..',
  '...kEeEEEEEddk..',
  '..kEEeEEEEEEddk.',
  '.kEEEEEEEEEEdddk',
  '.kkkkddddddkkkk.',
  '......kBnk......',
  '.....EkBnkE.....',
  '.....EEkkEE.....',
  '................',
]);

T.rock = onGrass([
  '................',
  '................',
  '................',
  '.....kkkkk......',
  '...kklllllkk....',
  '..klllwwlllgk...',
  '..kllwllllggGk..',
  '.klllllllgggGk..',
  '.klllllgggggGGk.',
  '.kglllggggggGGk.',
  '.kgggggggggGGGk.',
  '.kGgggggggGGGKk.',
  '..kGGGGGGGGGKk..',
  '..EkkkkkkkkkkE..',
  '...EEEEEEEEEE...',
  '................',
]);

T.bush = onGrass([
  '................',
  '................',
  '................',
  '................',
  '.....kkk.kkk....',
  '...kkLLLkLLekk..',
  '..kLLLeeLLeeeEk.',
  '.kLLeeeeeeeeeEk.',
  '.kLeeerLeeeeEEk.',
  '.keeeeeeeeerEEk.',
  '.kEeeereeeeEEdk.',
  '..kEEEEEEEEEddk.',
  '...kkddddddkkk..',
  '...EEkkkkkkEE...',
  '................',
  '................',
]);

T.fence = (() => {
  const g = clone(T.grass);
  // rails across full width (seamless horizontally)
  for (let x = 0; x < 16; x++) {
    put(g, x, 4, 'k'); put(g, x, 5, 'o'); put(g, x, 6, 'b'); put(g, x, 7, 'k');
    put(g, x, 9, 'k'); put(g, x, 10, 'o'); put(g, x, 11, 'b'); put(g, x, 12, 'k');
    put(g, x, 13, 'E');
  }
  const post = (x0) => {
    const art = [
      '.kk.',
      'kobk',
      'kobk',
      'kobk',
      'kobk',
      'kybk',
      'kobk',
      'kobk',
      'kobk',
      'kybk',
      'kobk',
      'kobk',
      'kBBk',
      'Ekkk',
    ];
    stamp(g, art, x0, 1);
  };
  post(2); post(10);
  return g;
})();

T.sign = onGrass([
  '................',
  '................',
  '.kkkkkkkkkkkkkk.',
  'kyyyyyyyyyyyyyok',
  'kyoooooooooooobk',
  'koBBoBBBoBBoobBk',
  'koooooooooooobbk',
  'koBBBoBBoBBBobBk',
  'koooooooooooobbk',
  'kbbbbbbbbbbbbbBk',
  '.kkkkkkobkkkkkk.',
  '......kobk......',
  '......kobk......',
  '......kobk......',
  '.....EkBBkE.....',
  '......Ekk.......',
]);

T.chest = onGrass([
  '................',
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kbooooooooobbk.',
  '.koFoooooooFobk.',
  '.kbFbbbbbbbFbBk.',
  '.kkFkkkffkkFkkk.',
  '.kbFbbkffkbFbBk.',
  '.koFoookkooFobk.',
  '.koFoooooooFobk.',
  '.kbFbbbbbbbFbBk.',
  '.kBFBBBBBBBFBBk.',
  '.kkkkkkkkkkkkkk.',
  '..EEEEEEEEEEEE..',
  '................',
]);

T.chest_open = onGrass([
  '................',
  '..kkkkkkkkkkkk..',
  '.kBFBBBBBBBFBBk.',
  '.kbFbbbbbbbFbBk.',
  '.kbFkkkkkkkFbBk.',
  '.kkkfkfFkfkfkkk.',
  '.kBkFfkfFkfFkBk.',
  '.kkkkkkkkkkkkkk.',
  '.kbFbbbbbbbFbBk.',
  '.koFoooooooFobk.',
  '.koFoooooooFobk.',
  '.kbFbbbbbbbFbBk.',
  '.kBFBBBBBBBFBBk.',
  '.kkkkkkkkkkkkkk.',
  '..EEEEEEEEEEEE..',
  '................',
]);

T.statue = onGrass([
  '.......kk.k.....',
  '......klgkgk....',
  '.....klllggGk...',
  '....kllkllgGGk..',
  '...klllllllgGk..',
  '..kllllllllggGk.',
  '..klggkllllggGk.',
  '..kkkk.klllgGGk.',
  '......klllggGGk.',
  '.....kllllggGGk.',
  '...kkkkkkkkkkkk.',
  '...kllllllllgGk.',
  '...kgggggggggGk.',
  '...kGGGGGGGGGKk.',
  '..EkkkkkkkkkkkE.',
  '...EEEEEEEEEEE..',
]);

// ---------- stone, castle ----------
function bricks(face, hi, mortar, shade) {
  const g = T16(face);
  for (let course = 0; course < 4; course++) {
    const y0 = course * 4;
    const off = course % 2 ? 4 : 0;
    for (let x = 0; x < 16; x++) {
      putw(g, x, y0 + 3, mortar);
      putw(g, x, y0, hi);
    }
    for (const jx of [off, off + 8]) {
      for (let y = y0; y < y0 + 3; y++) putw(g, jx, y, mortar);
      putw(g, jx - 1, y0 + 1, shade); putw(g, jx - 1, y0 + 2, shade);
      putw(g, jx + 1, y0, hi);
    }
  }
  return g;
}
T.wall = (() => {
  const g = bricks('g', 'l', 'G', 'G');
  for (const [x, y] of [[3, 1], [12, 6], [6, 9], [14, 13], [10, 2]]) putw(g, x, y, 'G');
  return g;
})();

T.wall_top = (() => {
  const g = clone(T.wall);
  // walkway behind battlements
  rect(g, 0, 0, 15, 6, 'K');
  for (let x = 0; x < 16; x++) put(g, x, 6, 'G');
  stamp(g, [
    '...kkkkkkkkkk...',
    '...klllllllgk...',
    '...klgggggggk...',
    '...klgggggGGk...',
    '...klggggggGk...',
    '...klggggggGk...',
    '...kgGGGGGGGk...',
    'kkkkkkkkkkkkkkkk',
    'lllllllllllllllll'.slice(0, 16),
  ], 0, 0);
  return g;
})();

T.floor = (() => {
  const g = T16('o');
  const seams = [5, 13, 2, 9];
  for (let p = 0; p < 4; p++) {
    const y0 = p * 4;
    for (let x = 0; x < 16; x++) { put(g, x, y0, 'y'); put(g, x, y0 + 3, 'b'); }
    const sx = seams[p];
    for (let y = y0; y < y0 + 3; y++) putw(g, sx, y, 'B');
    putw(g, sx + 1, y0, 'o');
    // grain
    putw(g, sx + 4, y0 + 1, 'b'); putw(g, sx + 5, y0 + 1, 'b'); putw(g, sx + 10, y0 + 2, 'b');
  }
  return g;
})();

T.carpet = (() => {
  const g = T16('r');
  // lattice of dark red diamonds + gold motif, seamless
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const a = (x + y) % 8, b = (x - y + 16) % 8;
    if (a === 0 || b === 0) g[y][x] = 'R';
  }
  // gold dots at diamond centres
  for (const [x, y] of [[4, 0], [12, 0], [0, 4], [8, 4], [4, 8], [12, 8], [0, 12], [8, 12]]) {
    putw(g, x, y, 'F');
  }
  for (const [x, y] of [[4, 4], [12, 12], [12, 4], [4, 12]]) {
    putw(g, x, y, 'f'); putw(g, x + 1, y, 'F'); putw(g, x - 1, y, 'F'); putw(g, x, y + 1, 'F'); putw(g, x, y - 1, 'F');
  }
  return g;
})();

T.checker = (() => {
  const g = T16('i');
  const white = (x0, y0) => {
    rect(g, x0, y0, x0 + 7, y0 + 7, 'i');
    for (let i = 0; i < 8; i++) { put(g, x0 + i, y0, 'w'); put(g, x0, y0 + i, 'w'); put(g, x0 + i, y0 + 7, 'y'); put(g, x0 + 7, y0 + i, 'y'); }
    put(g, x0 + 2, y0 + 3, 'l'); put(g, x0 + 3, y0 + 4, 'l'); put(g, x0 + 4, y0 + 4, 'l'); put(g, x0 + 5, y0 + 5, 'l');
  };
  const black = (x0, y0) => {
    rect(g, x0, y0, x0 + 7, y0 + 7, 'K');
    for (let i = 0; i < 8; i++) { put(g, x0 + i, y0, 'G'); put(g, x0, y0 + i, 'G'); put(g, x0 + i, y0 + 7, 'k'); put(g, x0 + 7, y0 + i, 'k'); }
    put(g, x0 + 2, y0 + 2, 'x'); put(g, x0 + 3, y0 + 3, 'G'); put(g, x0 + 4, y0 + 3, 'x'); put(g, x0 + 5, y0 + 4, 'x');
  };
  white(0, 0); black(8, 0); black(0, 8); white(8, 8);
  return g;
})();

T.roof = (() => roofTiles('r', 'R', 'O'))();
T.roof_blue = (() => roofTiles('C', 'u', 'c'))();
function roofTiles(main, dark, hi) {
  const g = T16(main);
  for (let course = 0; course < 4; course++) {
    const y0 = course * 4, off = course % 2 ? 4 : 0;
    for (let x = 0; x < 16; x++) { putw(g, x, y0 + 3, dark); }
    for (const sx of [off, off + 8]) {
      // rounded bottom of each shingle
      putw(g, sx, y0 + 2, dark); putw(g, sx, y0 + 1, dark); putw(g, sx, y0, dark);
      putw(g, sx + 1, y0 + 2, dark); putw(g, sx + 7, y0 + 2, dark);
      putw(g, sx + 2, y0, hi); putw(g, sx + 3, y0, hi); putw(g, sx + 2, y0 + 1, hi);
    }
  }
  return g;
}

T.house_wall = (() => {
  const g = T16('i');
  const r = rng(5);
  for (let i = 0; i < 8; i++) putw(g, Math.floor(r() * 16), 3 + Math.floor(r() * 10), 'y');
  for (let x = 0; x < 16; x++) { put(g, x, 0, 'b'); put(g, x, 1, 'B'); put(g, x, 2, 'y'); }
  for (let y = 0; y < 16; y++) { put(g, 0, y, 'b'); put(g, 1, y, 'B'); put(g, 2, y, y > 1 ? 'y' : g[y][2]); }
  put(g, 0, 0, 'o'); put(g, 0, 1, 'b');
  return g;
})();

T.window = (() => {
  const g = clone(T.house_wall);
  stamp(g, [
    'kkkkkkkkkk',
    'kBBBBBBBBk',
    'kBcCCBcCBk',
    'kBCcCBCCBk',
    'kBCCuBCuBk',
    'kBBBBBBBBk',
    'kBcCCBcCBk',
    'kBCCuBCuBk',
    'kBBBBBBBBk',
    'kkkkkkkkkk',
    '.koooooook',
    '..kkkkkkk.',
  ], 4, 2);
  // fix symmetric planter
  put(g, 4, 12, 'k'); put(g, 4, 13, '.');
  g[13][4] = 'i';
  stamp(g, ['.r.e.r.r'], 5, 11);
  return g;
})();

T.door = (() => {
  const g = clone(T.house_wall);
  stamp(g, [
    '...kkkkkk...',
    '..kbbbbbBk..',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobfkBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kbobobobBk.',
    '.kBBBBBBBBk.',
    'kkkkkkkkkkkk',
  ], 2, 2);
  return g;
})();

T.castle_door = (() => {
  const g = clone(T.wall);
  stamp(g, [
    '....kkkkkk....',
    '..kkllllllkk..',
    '.kllkkkkkkllk.',
    '.klkBbbbbBklk.',
    'klkBbbBbbbBklk',
    'klkbbbBbbbBklk',
    'klkGGGGGGGGklk',
    'klkbbbBbbbBklk',
    'klkbbbBbbbBklk',
    'klkbbFBFbbBklk',
    'klkbbbBbbbBklk',
    'klkGGGGGGGGklk',
    'klkbbbBbbbBklk',
    'kkkkkkkkkkkkkk',
  ], 1, 2);
  return g;
})();

T.bridge = (() => {
  const g = T16('C');
  for (const [x, y] of [[3, 0], [4, 0], [10, 1], [11, 1], [6, 15], [7, 15], [13, 15]]) put(g, x, y, 'c');
  for (let x = 0; x < 16; x++) {
    put(g, x, 1, 'k'); put(g, x, 2, 'b'); put(g, x, 3, 'k');
    for (let y = 4; y <= 12; y++) put(g, x, y, 'o');
    put(g, x, 4, 'y');
    put(g, x, 12, 'b'); put(g, x, 13, 'k'); put(g, x, 14, 'u');
  }
  for (const sx of [3, 7, 11, 15]) for (let y = 4; y <= 12; y++) put(g, sx, y, 'B');
  for (const sx of [0, 8]) { for (let y = 0; y <= 14; y++) put(g, sx, y, y % 13 === 0 ? 'k' : 'b'); put(g, sx + 1, 1, 'k'); put(g, sx + 1, 2, 'B'); put(g, sx + 1, 3, 'k'); }
  for (const [x, y] of [[5, 7], [13, 9], [2, 10]]) put(g, x, y, 'b');
  return g;
})();

T.stairs = (() => {
  const g = T16('g');
  const shades = [['w', 'l', 'g'], ['l', 'g', 'G'], ['g', 'G', 'K'], ['G', 'K', 'k'], ['K', 'k', 'k']];
  for (let s = 0; s < 5; s++) {
    const y0 = s * 3 + 1;
    for (let x = 2; x < 14; x++) { put(g, x, y0, shades[s][0]); put(g, x, y0 + 1, shades[s][1]); put(g, x, y0 + 2, shades[s][2]); }
  }
  for (let y = 0; y < 16; y++) {
    put(g, 0, y, 'l'); put(g, 1, y, 'k'); put(g, 14, y, 'k'); put(g, 15, y, 'G');
  }
  for (let x = 0; x < 16; x++) put(g, x, 0, 'k');
  put(g, 0, 0, 'k'); put(g, 15, 0, 'k');
  return g;
})();

T.torch = (() => {
  const g = clone(T.wall);
  // warm glow on bricks around the flame
  for (let y = 0; y < 12; y++) for (let x = 3; x < 13; x++) {
    const d = Math.hypot(x - 7.5, y - 5);
    if (d < 5 && g[y][x] === 'g') g[y][x] = 'Y';
    if (d < 5 && g[y][x] === 'l') g[y][x] = 'y';
  }
  stamp(g, [
    '.....k......',
    '....kfk.....',
    '...kfOfk....',
    '...kfffOk...',
    '..kOffwfOk..',
    '..krOffOrk..',
    '...krOOrk...',
    '...kkkkkk...',
    '...kbbbBk...',
    '....kbBk....',
    '...kGkbkGk..',
    '...kgGbGGk..',
    '....kGGGk...',
    '.....kkk....',
  ], 2, 0);
  return g;
})();

T.pillar = (() => {
  const g = clone(T.checker);
  stamp(g, [
    '.kkkkkkkkkkkkkk.',
    '.kwwllllllllggk.',
    '.kllgggggggggGk.',
    '..kkkkkkkkkkkk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '...kwlgllgggGk..',
    '..kkkkkkkkkkkkk.',
    '.kwllllllllgggGk',
    '.kgggggggggGGGGk',
    '.kkkkkkkkkkkkkkk',
  ].map(r => r.slice(0, 16)), 0, 0);
  return g;
})();

T.throne = (() => {
  const g = clone(T.carpet);
  stamp(g, [
    '.....kkkkkk.....',
    '....kfFffFfk....',
    '...kfkkkkkkFk...',
    '...kFkrrrRkFk...',
    '...kFkrrrRkFk...',
    '...kFkrrrRkFk...',
    '...kFkrrrRkFk...',
    '.kkkFkrrrRkFkkk.',
    'kfFkFkkkkkkFkFFk',
    'kFFkFrrrrrRFkFFk',
    'kFFkrrrrrrRRkFFk',
    'kkkkkkkkkkkkkkkk',
    '.kFFFFFFFFFFFFk.',
    '.kFkkkkkkkkkkFk.',
    '.kkk........kkk.',
    '................',
  ], 0, 0);
  return g;
})();

T.cave = (() => {
  const g = T16('g');
  const r = rng(77);
  for (let i = 0; i < 26; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), r() < 0.5 ? 'G' : 'l');
  for (const [x, y] of [[1, 3], [12, 2], [14, 8], [2, 10]]) { putw(g, x, y, 'k'); putw(g, x + 1, y, 'G'); putw(g, x + 1, y + 1, 'k'); }
  stamp(g, [
    '.....kkkkkk.....',
    '...kkKKKKKKkk...',
    '..kKKkkkkkkKKk..',
    '.kKkkkkkkkkkkKk.',
    '.kKkkkkkkkkkkKk.',
    'kKkkkkkkkkkkkkKk',
    'kKkkkkkkkkkkkkKk',
    'kKkkkkkkkkkkkkKk',
    'kKkkkkkkkkkkkkKk',
    'kKkkkkkkkkkkkkKk',
    'kGkkkkkkkkkkkkGk',
    'GGgGggGGggGgGGgG',
  ], 0, 4);
  return g;
})();

T.ice_tree = (() => {
  const g = clone(T.snow);
  stamp(g, [
    '.......kk.......',
    '......kwwk......',
    '.....kwwlck.....',
    '....kwEEdcck....',
    '...kkwwlwcckk...',
    '....kwEEEddk....',
    '...kwwlwwlcck...',
    '..kkwEEEEEddkk..',
    '...kwwwlwwwcck..',
    '..kwEEEEEEEdddk.',
    '.kwwwwlwwwwlccck',
    '.kkkkkkkkkkkkkk.',
    '......kBnk......',
    '.....lkBnkl.....',
    '.....llkkll.....',
    '................',
  ], 0, 0);
  return g;
})();

T.lava = (() => {
  const g = T16('O');
  const r = rng(99);
  for (let i = 0; i < 20; i++) putw(g, Math.floor(r() * 16), Math.floor(r() * 16), 'r');
  // dark crust islands
  const crust = (x, y) => stamp(g, ['.RR.', 'RnnR', 'RnBR', '.RR.'], x, y, null, true);
  crust(1, 2); crust(9, 7); crust(4, 11); crust(13, 13);
  // bright veins
  for (const [x, y] of [[6, 1], [7, 2], [8, 2], [9, 3], [2, 8], [3, 8], [4, 9], [12, 3], [12, 4], [14, 10], [15, 10], [8, 14], [9, 15]]) putw(g, x, y, 'f');
  for (const [x, y] of [[7, 1], [3, 9], [13, 4], [9, 14]]) putw(g, x, y, 'w');
  return g;
})();

T.dark_floor = (() => {
  const g = T16('x');
  for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
    const x0 = bx * 8 + (by ? 4 : 0), y0 = by * 8;
    for (let i = 0; i < 8; i++) {
      putw(g, x0 + i, y0, 'V'); putw(g, x0, y0 + i, 'V');
      putw(g, x0 + i, y0 + 7, 'k'); putw(g, x0 + 7, y0 + i, 'k');
    }
    putw(g, x0 + 7, y0, 'K'); putw(g, x0, y0 + 7, 'K');
  }
  for (const [x, y] of [[3, 3], [10, 12], [13, 4], [5, 11]]) putw(g, x, y, 'K');
  for (const [x, y] of [[2, 2], [9, 11]]) putw(g, x, y, 'v');
  return g;
})();

// ---------- Trophy Room objects (drawn on grass; the game keys the grass out) ----------
const PLINTH = [
  '..kkkkkkkkkkkk..',
  '..kwllllllllgk..',
  '..kgggggggggGk..',
  '..kkkkkkkkkkkk..',
  '...kllllllgGk...',
  '...kllFFFlgGk...',
  '...kllllllgGk...',
  '..kkkkkkkkkkkk..',
  '..kkkkkkkkkkkk..',
];
PLINTH[8] = '..kllllllllgGk..'.slice(0, 16);
function onPlinth(top) {
  const rows = top.concat(PLINTH.slice(0, 8)).concat(['..kgggggggggGk..']);
  // final row: base bottom outline handled by last plinth row
  rows[15] = '..kkkkkkkkkkkk..';
  rows[14] = '..klllllllllgk..';
  return onGrass(rows);
}
const EMPTY_TOP = ['................', '................', '................', '................', '................', '................', '................'];
T.plinth = onPlinth(EMPTY_TOP);
T.trophy_gold = onPlinth([
  '.......w........',
  '....kkkkkkkk....',
  '..kkkfwfffFFkkk.',
  '..kFkfwfffFFkFk.',
  '..kkkkfwfFFkkkk.',
  '......kfFk......',
  '.....kFFFFk.....',
]);
T.trophy_cat = onPlinth([
  '................',
  '....kkkkkkkkk...',
  '..kkkwlKlKlgkkk.',
  '..klkwlKKKlgklk.',
  '..kkkkwlllgkkkk.',
  '......klgk......',
  '.....kllggk.....',
]);
T.shard = onPlinth([
  '.......k....c...',
  '..c...kck.......',
  '.....kcwCk......',
  '.....kcCuk...c..',
  '......kuk.......',
  '....kvvvvvVk....',
  '...kVVVVVVVxk...',
]);
T.crown_case = onPlinth([
  '................',
  '...k...kk...k...',
  '..kfk.kffk.kfk..',
  '..kfFkfrfFkfFk..',
  '..kFFFFFFFFFFk..',
  '...krrrrrrrRk...',
  '..kRrrrrrrrRRk..',
]);
T.wardrobe = onGrass([
  '...kk.....kkkk..',
  '..kbbkk..kbbbbk.',
  '...kbbbk.kbcwcbk',
  '..krrkbk.kbccwbk',
  '..krwrrk.kbcccbk',
  '..kRrrRk.kbwccbk',
  '...kRrkbk.kbccbk',
  '....kk.bk.kbccbk',
  '......kbk.kbbbbk',
  '......kbk..kBBk.',
  '......kbk..kbBk.',
  '......kbk..kbBk.',
  '......kbk..kbBk.',
  '....kkbbBkkkbBk.',
  '...kbbbbBBkkbBk.',
  '...kkkkkkkkkkkk.',
].map(r => r.slice(0, 16)));
T.records = onGrass([
  '................',
  '.kkkkkkkkkkkkkk.',
  'kbooooooooooobBk',
  'kokiiiiiiiiiikBk',
  'kokiYYYiYYYiikBk',
  'kokiiiiiiiiiikBk',
  'kokiYYiYYYYiikBk',
  'kokiiiiiiiirikBk',
  'kokiYYYYiiirikBk',
  'kokiiiiiiiiiikBk',
  'kbbbbbbbbbbbbbBk',
  '.kkkkkkkkkkkkkk.',
  '..kbk......kbk..',
  '..kbk......kbk..',
  '..kBk......kBk..',
  '..kkk......kkk..',
]);

const tiles = {};
for (const k of Object.keys(T)) tiles[k] = toRows(T[k]);
module.exports = tiles;
