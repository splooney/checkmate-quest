// node test/puzzles.js — verifies every puzzle with the rules + engine
const { Chess, ChessEngine } = require('../src/core.js');
const PUZZLES = require('../src/puzzles.js');
let fails = 0;
const fail = (p, msg) => { fails++; console.log(`FAIL #${p.id} ${p.title}: ${msg}`); };

// exact forced-mate solver on the internal position
const legal = p => p.legalMoves();
function canMate(p, n) { // side to move forces mate within n moves
  if (n <= 0) return false;
  for (const m of legal(p)) { p.make(m); const ok = matedWithin(p, n - 1); p.unmake(); if (ok) return true; }
  return false;
}
function matedWithin(p, n) { // side to move is mated now, or every reply allows mate within n
  const L = legal(p);
  if (!L.length) return p.inCheck();
  if (n <= 0) return false;
  for (const m of L) { p.make(m); const ok = canMate(p, n); p.unmake(); if (!ok) return false; }
  return true;
}
function mateDist(p, max) { for (let n = 1; n <= max; n++) if (canMate(p, n)) return n; return Infinity; }
const uci = (g, m) => g.moves().find(x => x.uci === m);

function scoreAll(g, depth) { // score each legal move (solver POV) with a fixed-depth search
  return g.moves().map(mv => {
    const c = g.clone(); c.move(mv.uci);
    const st = c.status();
    let s;
    if (st.reason === 'checkmate') s = 100000; else if (st.over) s = 0;
    else s = -ChessEngine.search(c.fen(), { maxDepth: depth, timeMs: 60000 }).score;
    return { uci: mv.uci, san: mv.san, s };
  }).sort((a, b) => b.s - a.s);
}

let lastRating = 0;
for (const pz of PUZZLES) {
  const g = new Chess(pz.fen);
  if (pz.rating < lastRating) fail(pz, 'ratings not ascending'); lastRating = pz.rating;
  if (pz.moves.length % 2 !== 1) fail(pz, 'moves must end with a solver move');
  const mateN = /Mate in (\d)/.exec(pz.theme);
  let N = mateN ? +mateN[1] : 0;
  const line = [];
  for (let i = 0; i < pz.moves.length; i++) {
    const mv = pz.moves[i], solver = i % 2 === 0, p = g._p;
    if (!uci(g, mv)) { fail(pz, `illegal move ${mv} at ${i}`); break; }
    if (mateN) {
      const rem = N - (i >> 1);
      if (solver) {
        const winners = g.moves().filter(x => { const c = g.clone(); c.move(x.uci); return matedWithin(c._p, rem - 1); });
        if (rem > 1 && canMate(p, rem - 1)) fail(pz, `faster mate exists at ply ${i}`);
        if (winners.length !== 1 || winners[0].uci !== mv) fail(pz, `ply ${i}: mating moves ${winners.map(x => x.san).join(',') || 'none'} (expected ${mv})`);
      } else {
        // reply must be a longest defence
        const d = g.moves().map(x => { const c = g.clone(); c.move(x.uci); return { uci: x.uci, san: x.san, d: mateDist(c._p, rem) }; });
        const maxD = Math.max(...d.map(x => x.d)), mine = d.find(x => x.uci === mv);
        if (mine.d !== maxD) fail(pz, `reply ${mv} not the most stubborn (${d.filter(x => x.d === maxD).map(x => x.san).join(',')})`);
      }
    } else {
      const sc = scoreAll(g, 6);
      if (solver) {
        if (sc[0].uci !== mv) fail(pz, `ply ${i}: best is ${sc[0].san} ${sc[0].s}, expected ${mv}`);
        else if (sc.length > 1 && sc[0].s - sc[1].s <= 200) fail(pz, `ply ${i}: margin ${sc[0].s - sc[1].s} (2nd ${sc[1].san})`);
      } else if (sc[0].s - sc.find(x => x.uci === mv).s > 30) fail(pz, `reply ${mv} is not best defence (${sc[0].san})`);
      line.push(`[${sc.slice(0, 3).map(x => x.san + ':' + x.s).join(' ')}]`);
    }
    line.push(g.move(mv).san);
  }
  if (mateN && !g.isCheckmate()) fail(pz, 'final move does not mate');
  console.log(`#${pz.id} ${pz.title} (${pz.theme}, ${pz.rating}): ${line.join(' ')}`);
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL PUZZLES VERIFIED');
process.exit(fails ? 1 : 0);
