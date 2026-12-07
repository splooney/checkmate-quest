'use strict';
// Chess pieces: semantic letters  O outline, A main, B shade, C highlight, D detail/deep shade
const { stamp, grid, toRows } = require('./lib');

const SHAPES = {
  p: [
    '................',
    '................',
    '................',
    '......OOOO......',
    '.....OCAAAO.....',
    '.....OCAABO.....',
    '.....OAABBO.....',
    '......OBBO......',
    '.....OOOOOO.....',
    '......OCBO......',
    '......OCABO.....',
    '.....OCAABBO....',
    '....OCAAAABBO...',
    '...OOOOOOOOOOO..',
    '...OCAAAAAABBO..',
    '...OOOOOOOOOOO..',
  ],
  r: [
    '................',
    '..OOO.OOOO.OOO..',
    '..OCO.OCAO.OBO..',
    '..OCOOOCAOOOBO..',
    '..OCAAAAAAAABO..',
    '..OOOOOOOOOOOO..',
    '...OCAAAAAABO...',
    '....OCAAAABO....',
    '....OCDAAABO....',
    '....OCAAADBO....',
    '....OCDAAABO....',
    '....OCAAAABO....',
    '...OOOOOOOOOO...',
    '..OCAAAAAAAABO..',
    '..OCAAAAAAABBO..',
    '..OOOOOOOOOOOO..',
  ],
  n: [
    '................',
    '.......O.O......',
    '......OCOAO.....',
    '.....OCAAAAO....',
    '....OCAAAAABO...',
    '...OCAOAAAABBO..',
    '..OCAAAAAAABBO..',
    '.OCAAAAAAAAABBO.',
    '.OAAAAOOAAAAABO.',
    '.OBDBO.OCAAAABO.',
    '..OOO..OCAAAABO.',
    '......OCAAAAABO.',
    '.....OCAAAAAABO.',
    '...OOOOOOOOOOOO.',
    '...OCAAAAAAAABO.',
    '...OOOOOOOOOOOO.',
  ],
  b: [
    '.......OO.......',
    '......OCAO......',
    '.......OO.......',
    '......OCAO......',
    '.....OCAAOO.....',
    '....OCAAODBO....',
    '....OCAODABO....',
    '....OCAAAABO....',
    '.....OCAABO.....',
    '....OOOOOOOO....',
    '.....OCAABO.....',
    '.....OCAABO.....',
    '....OCAAAABO....',
    '...OOOOOOOOOO...',
    '..OCAAAAAAAABO..',
    '..OOOOOOOOOOOO..',
  ],
  q: [
    '................',
    '...O...OO...O...',
    '..OCO.OCBO.OBO..',
    '..OCO..OO..OBO..',
    '..OCAO.OO.OABO..',
    '..OCAAOAAOAABO..',
    '...OCAAAAAABO...',
    '...OOOOOOOOOO...',
    '....OCAAAABO....',
    '....OCAAAABO....',
    '.....OCAABO.....',
    '....OOOOOOOO....',
    '....OCAAAABO....',
    '...OOOOOOOOOO...',
    '..OCAAAAAAAABO..',
    '..OOOOOOOOOOOO..',
  ],
  k: [
    '.......OO.......',
    '......OCBO......',
    '....OOOCBOOO....',
    '....OCCCBBBO....',
    '....OOOCBOOO....',
    '......OCBO......',
    '...OOOOOOOOOO...',
    '..OCAAAAAAAABO..',
    '..OCAAAAAAABBO..',
    '...OCAAAAAABO...',
    '...OOOOOOOOOO...',
    '....OCAAAABO....',
    '....OCAAAABO....',
    '...OOOOOOOOOO...',
    '..OCAAAAAAABBO..',
    '..OOOOOOOOOOOO..',
  ],
};

const WHITE = { O: 'k', A: 'i', B: 'Y', C: 'w', D: 'y' };
const BLACK = { O: 'k', A: 'K', B: 'x', C: 'g', D: 'x' };

const pieces = {};
for (const t of Object.keys(SHAPES)) {
  for (const [side, map] of [['w', WHITE], ['b', BLACK]]) {
    const g = grid(16, 16);
    stamp(g, SHAPES[t], 0, 0, map);
    pieces[side + t] = toRows(g);
  }
}
module.exports = pieces;
module.exports.SHAPES = SHAPES;
