// Sanity check for the rating -> strength mapping: higher-rated bots should beat lower-rated ones.
// Plays short matches between neighbouring ratings (alternating colours) with think time cut to 1/5 for speed.
const { Chess, ChessEngine } = require('../src/core.js');
const { newbieMove, eloStrength } = require('../src/newbie.js');
function botMove(g, elo) {
  const st = eloStrength(elo);
  if (Math.random() < st.weak) return newbieMove(g);
  return ChessEngine.search(g.fen(), { timeMs: Math.max(40, st.timeMs / 5), skill: st.skill, history: g.history().map((m) => m.fenBefore) }).best;
}
function match(a, b, games) {
  let sa = 0;
  for (let i = 0; i < games; i++) {
    const g = new Chess(), aWhite = i % 2 === 0;
    for (let ply = 0; ply < 200 && !g.isGameOver(); ply++) {
      const elo = (g.turn() === 'w') === aWhite ? a : b; g.move(botMove(g, elo));
    }
    const st = g.status(); sa += !st.winner ? 0.5 : (st.winner === 'w') === aWhite ? 1 : 0;
  }
  return sa;
}
const pairs = [[150, 400], [400, 700], [700, 1000], [1000, 1400], [1400, 1900], [1900, 2400]];
const N = +process.argv[2] || 8;
for (const [lo, hi] of pairs) {
  const s = match(hi, lo, N);
  console.log(`${String(hi).padStart(4)} vs ${String(lo).padStart(4)}: higher scores ${s}/${N}`);
}
