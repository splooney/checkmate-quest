// node test/perft.js  — perft + rules unit tests
const { Chess, ChessEngine } = require('../src/core.js');
let fails = 0;
function eq(a, b, msg) { if (a !== b) { fails++; console.log('FAIL', msg, 'got', a, 'expected', b); } else console.log('ok  ', msg); }

const PERFT = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281, 4865609]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];
let totalNodes = 0, t0 = Date.now();
for (const [fen, exp] of PERFT) {
  const g = new Chess(fen);
  eq(g.moves().length, exp[0], 'moves() count ' + fen);
  exp.forEach((n, i) => { const c = g.perft(i + 1); totalNodes += c; eq(c, n, `perft d${i + 1} ${fen}`); });
  eq(g.fen(), new Chess(fen).fen(), 'position restored after perft');
}
const el = (Date.now() - t0) / 1000;
console.log(`perft total ${totalNodes} leaf nodes in ${el}s = ${Math.round(totalNodes / el)} nps`);

// ---- SAN
let g = new Chess('4k3/8/8/8/8/8/8/RN1K1N1R w - - 0 1'); // Nb1 & Nf1 both reach d2
const sans = g.moves().map(m => m.san);
eq(sans.includes('Nbd2'), true, 'SAN Nbd2'); eq(sans.includes('Nfd2'), true, 'SAN Nfd2');
g = new Chess('k7/8/8/8/8/4R3/8/4RK2 w - - 0 1');
eq(g.moves().some(m => m.san === 'R1e2'), true, 'SAN R1e2'); eq(g.moves().some(m => m.san === 'R3e2'), true, 'SAN R3e2');

g = new Chess('1k6/8/8/8/4Q2Q/8/8/K6Q w - - 0 1'); // queens e4,h4,h1 -> e1
eq(g.moves().some(m => m.san === 'Qh4e1'), true, 'SAN Qh4e1 (file+rank)');
eq(g.moves().some(m => m.san === 'Qee1'), true, 'SAN Qee1');
eq(g.moves().some(m => m.san === 'Q1e1'), true, 'SAN Q1e1');
g = new Chess('8/1P5k/8/8/8/8/8/K7 w - - 0 1');
let m = g.moves().filter(x => x.from === 'b7');
eq(m.length, 4, 'promotion 4 moves');
g = new Chess('3k4/1P6/8/8/8/8/8/K7 w - - 0 1');
eq(g.moves().find(x => x.uci === 'b7b8q').san, 'b8=Q+', 'promo with check');
g = new Chess('k7/2P5/2K5/8/8/8/8/8 w - - 0 1');
eq(g.moves().find(x => x.uci === 'c7c8q').san, 'c8=Q+', 'promo check');
eq(g.moves().find(x => x.uci === 'c7c8r').san, 'c8=R+', 'promo rook check');
g = new Chess('2r3k1/1P3ppp/8/8/8/8/8/6K1 w - - 0 1');
eq(g.moves().find(x => x.uci === 'b7c8q').san, 'bxc8=Q#', 'capture promo mate');
g = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
eq(g.moves().find(x => x.uci === 'e1g1').san, 'O-O', 'O-O'); eq(g.moves().find(x => x.uci === 'e1c1').san, 'O-O-O', 'O-O-O');
eq(g.move('0-0-0').flags.castle, 'q', 'move("0-0-0")');
eq(g.get('d1').type, 'r', 'rook moved on castle');
eq(g.fen(), 'r3k2r/8/8/8/8/8/8/2KR3R b kq - 1 1', 'fen after O-O-O');
g = new Chess();
['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6'].forEach(s => g.move(s));
const mate = g.move('Qxf7');
eq(mate && mate.san, 'Qxf7#', 'scholar mate SAN tolerated w/o #');
eq(g.isCheckmate(), true, 'checkmate'); eq(g.status().winner, 'w', 'winner w'); eq(g.status().reason, 'checkmate', 'reason');
eq(g.undo().san, 'Qxf7#', 'undo'); eq(g.isCheckmate(), false, 'undo restores');
eq(g.move('h5f7').san, 'Qxf7#', 'UCI move'); g.undo();
eq(g.move({ from: 'h5', to: 'f7' }).san, 'Qxf7#', 'object move'); g.undo();
eq(g.move('Qxf8'), null, 'illegal -> null');
eq(g.move('e2e5'), null, 'illegal uci -> null');
// en passant
g = new Chess(); ['e4', 'a6', 'e5', 'd5'].forEach(s => g.move(s));
const ep = g.move('exd6');
eq(ep && ep.flags.enPassant, true, 'en passant flag'); eq(ep.captured, 'p', 'ep captured'); eq(g.get('d5'), null, 'ep pawn removed');
// promotion default q via object
g = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
eq(g.move({ from: 'a7', to: 'a8' }).promotion, 'q', 'default promotion q');
g = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
eq(g.move('a8=N').promotion, 'n', 'SAN underpromotion');
g = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
eq(g.move('a7a8r').san, 'a8=R', 'UCI underpromotion');
// invalid fens
for (const bad of ['', 'foo', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1',
  'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'k7/8/8/8/8/8/8/K6R w - - 0 1' /* fine */]) {
  let threw = false; try { new Chess(bad); } catch (e) { threw = true; }
  eq(threw, bad !== 'k7/8/8/8/8/8/8/K6R w - - 0 1', 'FEN validity: ' + JSON.stringify(bad));
}
{ let threw = false; try { new Chess('k6R/8/8/8/8/8/8/K7 w - - 0 1'); } catch (e) { threw = true; } eq(threw, true, 'side not to move in check is invalid'); }
eq(new Chess().load('xx'), false, 'load returns false');
// board / get / kingSquare / attacked
g = new Chess();
eq(g.board()[0].type, 'r', 'board[0]=a8 rook'); eq(g.board()[60].type, 'k', 'board[60]=e1 king'); eq(g.board()[4].color, 'b', 'e8 black');
eq(g.kingSquare('b'), 'e8', 'kingSquare'); eq(g.attacked('f3', 'w'), true, 'attacked f3'); eq(g.attacked('e4', 'w'), false, 'not attacked e4');
eq(g.movesFrom('g1').length, 2, 'movesFrom g1');
// draws
eq(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1').isInsufficientMaterial(), true, 'KvK');
eq(new Chess('4k3/8/8/8/8/8/8/4KN2 w - - 0 1').isInsufficientMaterial(), true, 'KNvK');
eq(new Chess('4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1').isInsufficientMaterial(), true, 'KBvKB same colour');
eq(new Chess('4k1b1/8/8/8/8/8/8/2B1K3 w - - 0 1').isInsufficientMaterial(), false, 'KBvKB opposite colour');
eq(new Chess('4k3/8/8/8/8/8/8/3NKN2 w - - 0 1').isInsufficientMaterial(), false, 'KNNvK not insufficient');
eq(new Chess('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1').isInsufficientMaterial(), false, 'pawn');
g = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
eq(g.isStalemate(), true, 'stalemate'); eq(g.status().reason, 'stalemate', 'status stalemate');
g = new Chess();
['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1'].forEach(s => g.move(s));
eq(g.isThreefold(), false, 'not yet threefold'); g.move('Ng8');
eq(g.isThreefold(), true, 'threefold'); eq(g.status().reason, 'threefold repetition', 'status threefold');
g = new Chess('4k3/8/8/8/8/8/R7/4K3 w - - 99 80'); g.move('Ra3');
eq(g.isFiftyMove(), true, 'fifty-move'); eq(g.status().reason, '50-move rule', 'status 50');
eq(new Chess('4k3/8/8/8/8/8/R7/4K3 w - - 99 80').isFiftyMove(), false, 'not fifty yet');
// history fenBefore/After
g = new Chess(); g.move('e4');
eq(g.history()[0].fenBefore, Chess.START, 'fenBefore'); eq(g.history()[0].fenAfter, g.fen(), 'fenAfter');
// clone independence
const c = g.clone(); c.move('e5'); eq(g.history().length, 1, 'clone independent'); eq(c.history().length, 2, 'clone history');
// PGN round trip
g = new Chess();
const game = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 cxb5 axb5 Nc3 Bb7 Bg5 b4 Nb1 h6 Bh4 c5 dxe5 Nxe4 Bxe7 Qxe7 exd6 Qf6 Nbd2 Nxd6 Nc4 Nxc4 Bxc4 Nb6 Ne5 Rae8 Bxf7+ Rxf7 Nxf7 Rxe1+ Qxe1 Kxf7 Qe3 Qg5 Qxg5 hxg5 b3 Ke6 a3 Kd6 axb4 cxb4 Ra5 Nd5 f3 Bc8 Kf2 Bf5 Ra7 g6 Ra6+ Kc5 Ke1 Nf4 g3 Nxh3 Kd2 Kb5 Rd6 Kc5 Ra6 Nf2 g4 Bd3 Re6'.split(' ');
for (const s of game) if (!g.move(s)) { fails++; console.log('FAIL playing', s); break; }
const pgn = g.pgn({ headers: { White: 'Fischer', Black: 'Spassky' } });
const g2 = new Chess(); eq(g2.loadPgn(pgn), true, 'loadPgn'); eq(g2.fen(), g.fen(), 'PGN round trip fen');
eq(/\[White "Fischer"\]/.test(pgn), true, 'header present');
g = new Chess('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 3 20'); g.move('O-O'); g.move('Ra2'); g.move('Rf2');
const p3 = g.pgn(); eq(/\[SetUp "1"\]/.test(p3) && /\[FEN "r3k2r/.test(p3), true, 'SetUp/FEN headers');
eq(/20\.\.\. O-O/.test(p3), true, 'black-first numbering');
const g3 = new Chess(); eq(g3.loadPgn(p3), true, 'loadPgn with FEN'); eq(g3.fen(), g.fen(), 'FEN PGN round trip');
const messy = `[Event "x"]\n[Result "1-0"]\n\n1. e4 {best by test} e5 2. Nf3 $1 (2. f4 exf4 (2... d5)) 2... Nc6 3.Bb5!? a6 ; comment\n4. Ba4 1-0`;
const g4 = new Chess(); eq(g4.loadPgn(messy), true, 'messy PGN'); eq(g4.history().length, 7, 'messy PGN move count');
eq(/1-0$/.test(g4.pgn().trim()), true, 'loaded Result kept');
eq(new Chess().loadPgn('1. e4 e5 2. Ke3'), false, 'bad PGN returns false');
// pgn result on mate
g = new Chess(); ['f3', 'e5', 'g4', 'Qh4#'].forEach(s => g.move(s)); eq(/0-1\s*$/.test(g.pgn()), true, 'mate result token');

// engine sanity
let r = ChessEngine.search('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { timeMs: 1000 });
eq(r.uci, 'a1a8', 'engine finds back-rank mate'); eq(r.mate, 1, 'mate = 1');
r = ChessEngine.search('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', {}); eq(r.best, null, 'no legal moves -> best null');
r = ChessEngine.search('k7/8/8/8/8/8/1r6/K1r5 w - - 0 1', {}); // only one move? K takes b2
eq(r.uci, 'a1b2', 'single legal move');
// repetition against opts.history: losing side grabs the repetition (draw = 0)
r = ChessEngine.search('k7/q7/8/8/8/5N2/8/7K w - - 10 6', { timeMs: 300, history: ['k7/q7/8/8/8/8/8/6NK b - - 11 6'] });
eq(r.uci, 'f3g1', 'engine repeats position from history when losing'); eq(r.score, 0, 'repetition score 0');
r = ChessEngine.search('k7/q7/8/8/8/5N2/8/7K w - - 10 6', { timeMs: 300 });
eq(r.score < -300, true, 'without history it is losing');
// skill levels always return legal moves
for (let sk = 0; sk <= 20; sk += 5) { const rr = ChessEngine.search(Chess.START, { skill: sk, timeMs: 200 }); eq(!!new Chess().move(rr.uci), true, 'skill ' + sk + ' legal move ' + rr.san); }
// worker protocol (simulated WorkerGlobalScope)
{
  const vm = require('vm'), fs = require('fs'), msgs = [];
  class WorkerGlobalScope {}
  const ctx = new WorkerGlobalScope(); // stands in for the worker's `self`
  ctx.postMessage = m => msgs.push(JSON.parse(JSON.stringify(m)));
  const sandbox = { WorkerGlobalScope, self: ctx };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(__dirname + '/../src/core.js', 'utf8'), sandbox);
  ctx.onmessage({ data: { id: 7, cmd: 'search', fen: Chess.START, opts: { timeMs: 200, stream: true } } });
  ctx.onmessage({ data: { id: 8, cmd: 'search', fen: 'bad fen', opts: {} } });
  eq(msgs.some(m => m.id === 7 && m.type === 'info' && m.depth >= 1), true, 'worker info messages');
  eq(msgs.some(m => m.id === 7 && m.type === 'done' && !!m.uci), true, 'worker done message');
  eq(msgs.some(m => m.id === 8 && m.type === 'error'), true, 'worker error message');
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
