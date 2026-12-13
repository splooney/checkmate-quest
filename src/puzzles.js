/* puzzles.js - verified tactics puzzles. moves are UCI; solver (side to move) first, then reply, solver, ... */
globalThis.PUZZLES = [
  { id: 1, title: "Scholar's mate", theme: 'Mate in 1', rating: 600, fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', moves: ['h5f7'] },
  { id: 2, title: 'Back rank', theme: 'Mate in 1', rating: 650, fen: '6k1/pp3ppp/2p5/8/8/1P6/P1r2PPP/4R1K1 w - - 0 1', moves: ['e1e8'] },
  { id: 3, title: 'Arabian mate', theme: 'Mate in 1', rating: 750, fen: '2r4k/pR5p/5N2/8/8/6P1/P4P1P/6K1 w - - 0 1', moves: ['b7h7'] },
  { id: 4, title: 'Smothered mate', theme: 'Mate in 1', rating: 800, fen: 'r5rk/1p4pp/p1n5/6N1/2Q5/8/PP1q2PP/5R1K w - - 0 1', moves: ['g5f7'] },
  { id: 5, title: "Anastasia's mate", theme: 'Mate in 1', rating: 900, fen: '2r2r2/pp2Nppk/4p3/8/8/3R4/PP3PPP/6K1 w - - 0 1', moves: ['d3h3'] },
  { id: 6, title: 'Back-rank queen sacrifice', theme: 'Mate in 2', rating: 1000, fen: '2r3k1/5ppp/p7/1p1q4/8/1P2Q3/P4PPP/4R1K1 w - - 0 1', moves: ['e3e8', 'c8e8', 'e1e8'] },
  { id: 7, title: "Petrov's trap", theme: 'Win the queen', rating: 1050, fen: 'rnbqkb1r/pppp1ppp/5n2/4N3/8/8/PPPPQPPP/RNB1KB1R w KQkq - 2 5', moves: ['e5c6', 'd8e7', 'c6e7'] },
  { id: 8, title: "Légal's mate", theme: 'Mate in 2', rating: 1100, fen: 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6', moves: ['c4f7', 'e8e7', 'c3d5'] },
  { id: 9, title: 'Royal fork', theme: 'Win the queen', rating: 1150, fen: 'r4rk1/pp3ppp/1bq5/3N4/8/8/PPP2PPP/R2Q1RK1 w - - 0 1', moves: ['d5e7', 'g8h8', 'e7c6'] },
  { id: 10, title: 'Skewer on the seventh', theme: 'Win the rook', rating: 1200, fen: '8/3k3r/2p5/8/8/6P1/5PK1/R7 w - - 0 1', moves: ['a1a7', 'd7d6', 'a7h7'] },
  { id: 11, title: "Boden's mate", theme: 'Mate in 2', rating: 1350, fen: '2kr1b1r/pp1n1ppp/2n1p3/8/5B1q/2N2Q2/PPP1BPPP/R3K2R w KQ - 0 1', moves: ['f3c6', 'b7c6', 'e2a6'] },
  { id: 12, title: 'Anastasia with a sacrifice', theme: 'Mate in 2', rating: 1450, fen: '2r2r1k/pp2Nppp/4p3/7Q/8/5R2/Pq3PPP/6K1 w - - 0 1', moves: ['h5h7', 'h8h7', 'f3h3'] },
  { id: 13, title: "Philidor's legacy", theme: 'Mate in 2', rating: 1550, fen: '4r2k/pp4pp/2p5/3Q2N1/2B5/8/Pq3PPP/6K1 w - - 0 1', moves: ['d5g8', 'e8g8', 'g5f7'] },
  { id: 14, title: 'Double check and smother', theme: 'Mate in 3', rating: 1750, fen: 'r5k1/pp3Npp/2p5/8/2Q5/8/PP3PPP/2q2RK1 w - - 0 1', moves: ['f7h6', 'g8h8', 'c4g8', 'a8g8', 'h6f7'] }
];
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.PUZZLES;
