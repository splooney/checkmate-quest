'use strict';
// Builds /src/sprites.js from the authoring modules in this folder.
// Usage: node tools/build_sprites/build.js
const fs = require('fs');
const path = require('path');
const { PALETTE, enhance } = require('./lib');

const ui = {
  heart: [
    '.kk..kk.',
    'krrkkrrk',
    'krwrrrRk',
    'krrrrrRk',
    '.krrrRk.',
    '..krRk..',
    '...kk...',
    '........',
  ],
  coin: [
    '..kkkk..',
    '.kffffk.',
    'kfwfFFFk',
    'kffkFfFk',
    'kffkFfFk',
    'kfffFFFk',
    '.kFFFFk.',
    '..kkkk..',
  ],
  cursor: [
    '.k......',
    '.kk.....',
    '.kwk....',
    '.kwwk...',
    '.kwwlk..',
    '.kwlk...',
    '.klk....',
    '.kk.....',
  ],
  scroll: [
    '.kkkkkk.',
    'kiyyyyyk',
    '.kiiiik.',
    '.kiYYik.',
    '.kiiiik.',
    '.kiYYik.',
    'kiyyyyyk',
    '.kkkkkk.',
  ],
  owl: [
    'kk....kk',
    'kbkkkkbk',
    'kwwbbwwk',
    'kwkbbkwk',
    'kbbOObbk',
    '.kyyybk.',
    '.kybbBk.',
    '..kOOk..',
  ],
  key: [
    '........',
    '.kkk....',
    'kfffkkkk',
    'kf.ffffk',
    'kfffkfFk',
    '.kkk.kFk',
    '......k.',
    '........',
  ],
  crown: [
    '........',
    'k..kk..k',
    'kfkffkfk',
    'kfffffFk',
    'kfrfCfFk',
    'kFFFFFFk',
    'kkkkkkkk',
    '........',
  ],
  // --- Joey the cat items ---
  fish: [
    '........',
    '.kkkk.kk',
    'kccCCkCk',
    'kkcCCCCk',
    'kCCuCCCk',
    'kuuuukuk',
    '.kkkk.kk',
    '........',
  ],
  yarn: [
    '..kkkk..',
    '.krrrRk.',
    'krwrRrRk',
    'krrRrrRk',
    'kRrrRrRk',
    'krRrrRRk',
    '.kRRRRkr',
    '..kkkk.r',
  ],
  life: [
    '.k....k.',
    'krk..krk',
    'krrkkrRk',
    'krwrrrRk',
    'krrrrrRk',
    '.krrrRk.',
    '..krRk..',
    '...kk...',
  ],
  paw: [
    '..wlwl..',
    '..wlwl..',
    'wl....wl',
    'wl.ww.wl',
    '..wwwl..',
    '.wwwwwl.',
    '.wwwwll.',
    '..llll..',
  ],
};
// key: fix the hole (transparent) -- '.' inside is fine (transparent bg)

// 16-bit pass on the item icons
for (const k of Object.keys(ui)) ui[k] = enhance(ui[k]);

const SPRITES = {
  palette: PALETTE,
  tiles: require('./tiles'),
  chars: require('./chars'),
  pieces: require('./pieces'),
  portraits: require('./portraits'),
  ui,
  costumes: require('./costumes'),
};
delete SPRITES.pieces.SHAPES;

// ---------- validate ----------
const errors = [];
const keys = new Set(Object.keys(PALETTE));
if (keys.has('.')) errors.push('palette must not define "."');
for (const k of keys) if (k.length !== 1) errors.push(`palette key "${k}" not single char`);
function v(name, rows, w, h, opaque) {
  if (!Array.isArray(rows) || rows.length !== h) { errors.push(`${name}: ${rows && rows.length} rows (want ${h})`); return; }
  rows.forEach((r, y) => {
    if (typeof r !== 'string' || r.length !== w) errors.push(`${name}[${y}]: length ${r && r.length} (want ${w})`);
    for (const ch of r) {
      if (ch !== '.' && !keys.has(ch)) errors.push(`${name}[${y}]: unknown char '${ch}'`);
      if (opaque && ch === '.') { errors.push(`${name}[${y}]: transparent pixel in opaque tile`); break; }
    }
  });
}
for (const [n, t] of Object.entries(SPRITES.tiles)) v(`tiles.${n}`, t, 16, 16, true);
for (const [n, c] of Object.entries(SPRITES.chars)) for (const d of ['down', 'up', 'left', 'right']) {
  if (!c[d] || c[d].length !== 2) errors.push(`chars.${n}.${d}: need 2 frames`);
  else c[d].forEach((f, i) => v(`chars.${n}.${d}[${i}]`, f, 16, 16));
}
for (const [n, p] of Object.entries(SPRITES.pieces)) v(`pieces.${n}`, p, 16, 16);
for (const [n, p] of Object.entries(SPRITES.portraits)) v(`portraits.${n}`, p, 32, 32);
for (const [n, p] of Object.entries(SPRITES.ui)) v(`ui.${n}`, p, 8, 8);
// object tiles are keyed against grass in game: their own pixels must never use grass-only colours
const GRASS_KEYS = '12345';
for (const n of 'chest chest_open statue sign plinth trophy_gold trophy_cat shard crown_case wardrobe records'.split(' ')) {
  const t = SPRITES.tiles[n], gr = SPRITES.tiles.grass;
  if (!t) continue;
  t.forEach((r, y) => { for (let x = 0; x < 16; x++) if (r[x] !== gr[y][x] && GRASS_KEYS.includes(r[x])) errors.push(`tiles.${n}[${y}][${x}]: grass colour inside object`); });
}
for (const [n, c] of Object.entries(SPRITES.costumes)) {
  for (const set of ['walk', 'sit']) for (const d of ['down', 'up', 'left', 'right']) {
    if (!c[set] || !c[set][d] || c[set][d].length !== 2) errors.push(`costumes.${n}.${set}.${d}: need 2 frames`);
    else c[set][d].forEach((f, i) => v(`costumes.${n}.${set}.${d}[${i}]`, f, 16, 16));
  }
  v(`costumes.${n}.portrait`, c.portrait, 32, 32);
  v(`costumes.${n}.icon`, c.icon, 8, 8);
}

const REQUIRED = {
  tiles: 'grass grass2 flowers path sand water water2 tree pine rock bush fence wall wall_top floor carpet checker roof roof_blue house_wall window door castle_door bridge sign chest chest_open stairs torch pillar throne cave snow ice_tree lava dark_floor statue',
  chars: 'hero white_knight mom elder kid villager farmer knight monk sailor witch ranger frost guard merchant boss_woods boss_harbor boss_peak boss_final',
  pieces: 'wp wn wb wr wq wk bp bn bb br bq bk',
  portraits: 'hero pip white_knight elder ranger sailor frost knight witch monk boss_woods boss_harbor boss_peak boss_final pawn_grunt',
  ui: 'heart coin cursor scroll owl key crown',
};
for (const [sec, names] of Object.entries(REQUIRED)) for (const n of names.split(' ')) if (!SPRITES[sec][n]) errors.push(`missing ${sec}.${n}`);
// walkers must have distinct frames
for (const n of ['hero', 'kid', 'villager', 'knight', 'guard']) for (const d of ['down', 'up', 'left', 'right']) {
  const [a, b] = SPRITES.chars[n][d];
  if (a.join() === b.join()) errors.push(`chars.${n}.${d}: frames identical`);
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

// ---------- emit ----------
const q = (s) => `'${s}'`;
const arr = (rows, ind) => '[\n' + rows.map(r => ind + '  ' + q(r) + ',').join('\n') + '\n' + ind + ']';
let out = '';
out += '/* Checkmate Quest - original pixel-art asset pack.\n';
out += ' * Generated by tools/build_sprites/build.js - edit the authoring modules there and rebuild.\n';
out += ' * Format: palette maps single chars to hex colours; "." is transparent.\n';
out += ' * tiles/chars/pieces: 16x16, portraits: 32x32, ui: 8x8. chars: {down,up,left,right}: [frame0, frame1].\n */\n';
out += 'globalThis.SPRITES = {\n';
out += '  palette: {\n' + Object.entries(PALETTE).map(([k, c]) => `    '${k}': '${c}',`).join('\n') + '\n  },\n';
for (const sec of ['tiles', 'pieces', 'portraits', 'ui']) {
  out += `  ${sec}: {\n`;
  for (const [n, rows] of Object.entries(SPRITES[sec])) out += `    ${n}: ${arr(rows, '    ')},\n`;
  out += '  },\n';
}
out += '  chars: {\n';
for (const [n, c] of Object.entries(SPRITES.chars)) {
  out += `    ${n}: {\n`;
  for (const d of ['down', 'up', 'left', 'right']) {
    out += `      ${d}: [\n`;
    for (const f of c[d]) out += `        ${arr(f, '        ')},\n`;
    out += '      ],\n';
  }
  out += '    },\n';
}
out += '  },\n';
out += '  costumes: {\n';
for (const [n, c] of Object.entries(SPRITES.costumes)) {
  out += `    ${n}: {\n`;
  for (const set of ['walk', 'sit']) {
    out += `      ${set}: {\n`;
    for (const d of ['down', 'up', 'left', 'right']) {
      out += `        ${d}: [\n`;
      for (const f of c[set][d]) out += `          ${arr(f, '          ')},\n`;
      out += '        ],\n';
    }
    out += '      },\n';
  }
  out += `      portrait: ${arr(c.portrait, '      ')},\n`;
  out += `      icon: ${arr(c.icon, '      ')},\n`;
  out += '    },\n';
}
out += '  },\n';
out += '};\n';
out += "if (typeof module !== 'undefined') module.exports = globalThis.SPRITES;\n";
const dest = path.join(__dirname, '../../src/sprites.js');
fs.writeFileSync(dest, out);
console.log('wrote', dest, (out.length / 1024).toFixed(1) + 'KB');
