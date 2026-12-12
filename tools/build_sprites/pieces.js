'use strict';
// Chess pieces: semantic letters  O outline, A main, B shade, C highlight, D deep shade, E specular
const { stamp, grid, toRows, enhance } = require('./lib');

const SHAPES = {
  p: [
    '................',
    '................',
    '......OOOO......',
    '.....OECAAO.....',
    '....OECAAABO....',
    '....OCAAAABO....',
    '....OCAAABBO....',
    '.....OABBDO.....',
    '....OCCAAABO....',
    '.....OCAABO.....',
    '.....OCAABO.....',
    '....OCAAABBO....',
    '...OECAAAABBO...',
    '..OECAAAAAABBO..',
    '..ODBBBBBBBBDO..',
    '..OOOOOOOOOOOO..',
  ],
  r: [
    '................',
    '..OOO.OOOO.OOO..',
    '..OEO.OECO.OBO..',
    '..OCOOOCAOOOBO..',
    '..OECCCAAAAABO..',
    '..OCAAAAAAABDO..',
    '...OOOOOOOOOO...',
    '....OECAAABO....',
    '....OCAADABO....',
    '....OCAAAABO....',
    '....OCDAABBO....',
    '....OCAAABDO....',
    '...OOOOOOOOOO...',
    '..OECAAAAAABBO..',
    '..ODBBBBBBBBDO..',
    '..OOOOOOOOOOOO..',
  ],
  n: [
    '................',
    '.......OO.O.....',
    '......OECOAO....',
    '.....OECAAAAO...',
    '....OECAAAAABO..',
    '...OCAODAAAABO..',
    '..OECAAAAAAABBO.',
    '.OECAAAAAAAAABO.',
    '.OCAAABOOAAAABO.',
    '.ODBBO.OCAAAABO.',
    '..OOO..OCAAAABO.',
    '......OECAAAABO.',
    '.....OECAAAAABO.',
    '..OECAAAAAAABBO.',
    '..ODBBBBBBBBBDO.',
    '..OOOOOOOOOOOOO.',
  ],
  b: [
    '.......OO.......',
    '......OECO......',
    '.......OO.......',
    '......OECO......',
    '.....OECAAO.....',
    '....OECAODBO....',
    '....OCAODABO....',
    '....OCAAAABO....',
    '.....OCABBO.....',
    '....OOOOOOOO....',
    '.....OCAABO.....',
    '.....OCAABO.....',
    '....OECAAABO....',
    '..OECAAAAAABBO..',
    '..ODBBBBBBBBDO..',
    '..OOOOOOOOOOOO..',
  ],
  q: [
    '................',
    '...O...OO...O...',
    '..OEO.OECO.OBO..',
    '..OCO..OO..OBO..',
    '..OCAO.OO.OABO..',
    '..OECAOAAOAABO..',
    '...OCAAAAAABO...',
    '...OOOOOOOOOO...',
    '....OECAAABO....',
    '....OCAAAABO....',
    '.....OCABO......',
    '....OECAAABO....',
    '...OOOOOOOOOO...',
    '..OECAAAAAABBO..',
    '..ODBBBBBBBBDO..',
    '..OOOOOOOOOOOO..',
  ],
  k: [
    '.......OO.......',
    '......OEBO......',
    '....OOOCBOOO....',
    '....OECCBBBO....',
    '....OOOCBOOO....',
    '......OCBO......',
    '...OOOOOOOOOO...',
    '..OECCAAAAABBO..',
    '..OCAAAAAAABDO..',
    '...OCAAAAABDO...',
    '...OOOOOOOOOO...',
    '....OECAAABO....',
    '....OCAAAABO....',
    '...OOOOOOOOOO...',
    '..ODBBBBBBBBDO..',
    '..OOOOOOOOOOOO..',
  ],
};

// ivory with warm shading vs ebony (deep navy) with cool highlights
const WHITE = { O: 'X', A: 'i', B: 'y', C: 'I', D: 'Y', E: 'w' };
const BLACK = { O: 'k', A: '|', B: ';', C: '[', D: ';', E: ']' };
// sculpting: extra lit/shaded tones from the top-left; outline stays dark for contrast on both square colours
const SCULPT = { selout: false, shade: false };

const pieces = {};
for (const t of Object.keys(SHAPES)) {
  for (const [side, map] of [['w', WHITE], ['b', BLACK]]) {
    const g = grid(16, 16);
    stamp(g, SHAPES[t], 0, 0, map);
    // enhance() treats 'k' as the outline; white pieces use a warm brown outline instead
    const o = map.O;
    for (const r of g) for (let x = 0; x < 16; x++) if (r[x] === o) r[x] = 'k';
    const e = enhance(g, SCULPT);
    for (const r of e) for (let x = 0; x < 16; x++) if (r[x] === 'k') r[x] = o;
    pieces[side + t] = toRows(e);
  }
}
module.exports = pieces;
module.exports.SHAPES = SHAPES;
