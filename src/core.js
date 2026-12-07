/* core.js - chess rules + engine. Classic script: works via <script>, as a Blob Web Worker, and in Node. */
(function () {
  'use strict';
  var G = typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this);

  // ---------------------------------------------------------------- constants
  var WHITE = 0, BLACK = 1;
  var PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  var F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8, F_PROMO = 16;
  var START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var NDIR = [-33, -31, -18, -14, 14, 18, 31, 33];
  var BDIR = [-17, -15, 15, 17];
  var RDIR = [-16, -1, 1, 16];
  var KDIR = [-17, -16, -15, -1, 1, 15, 16, 17];
  var FILES = 'abcdefgh', PCH = ' pnbrqk', SANCH = ' PNBRQK';

  // 0x88: sq = row*16 + file, row 0 = rank 8
  function sqName(s) { return FILES[s & 7] + (8 - (s >> 4)); }
  function sqParse(n) {
    if (typeof n !== 'string' || !/^[a-h][1-8]$/.test(n)) return -1;
    return (8 - (+n[1])) * 16 + (n.charCodeAt(0) - 97);
  }

  // castling-rights mask per square
  var CMASK = new Int32Array(128);
  for (var i = 0; i < 128; i++) CMASK[i] = 15;
  CMASK[112] = 15 & ~2; CMASK[119] = 15 & ~1; CMASK[116] = 15 & ~3;
  CMASK[0] = 15 & ~8; CMASK[7] = 15 & ~4; CMASK[4] = 15 & ~12;

  // ---------------------------------------------------------------- zobrist
  var seed = 0x2545F491;
  function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
  var ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
  for (i = 0; i < 16 * 128; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
  var ZCL = new Int32Array(16), ZCH = new Int32Array(16);
  for (i = 0; i < 16; i++) { ZCL[i] = rnd(); ZCH[i] = rnd(); }
  ZCL[0] = 0; ZCH[0] = 0;
  var ZEL = new Int32Array(8), ZEH = new Int32Array(8);
  for (i = 0; i < 8; i++) { ZEL[i] = rnd(); ZEH[i] = rnd(); }
  var ZSL = rnd(), ZSH = rnd();

  // ---------------------------------------------------------------- PeSTO tables (a8..h1, white POV)
  var MGV = [0, 82, 337, 365, 477, 1025, 0], EGV = [0, 94, 281, 297, 512, 936, 0], PHV = [0, 0, 1, 1, 2, 4, 0];
  var MGT = [null, [
    0, 0, 0, 0, 0, 0, 0, 0, 98, 134, 61, 95, 68, 126, 34, -11, -6, 7, 26, 31, 65, 56, 25, -20, -14, 13, 6, 21, 23, 12, 17, -23,
    -27, -2, -5, 12, 17, 6, 10, -25, -26, -4, -4, -10, 3, 3, 33, -12, -35, -1, -20, -23, -15, 24, 38, -22, 0, 0, 0, 0, 0, 0, 0, 0], [
    -167, -89, -34, -49, 61, -97, -15, -107, -73, -41, 72, 36, 23, 62, 7, -17, -47, 60, 37, 65, 84, 129, 73, 44, -9, 17, 19, 53, 37, 69, 18, 22,
    -13, 4, 16, 13, 28, 19, 21, -8, -23, -9, 12, 10, 19, 17, 25, -16, -29, -53, -12, -3, -1, 18, -14, -19, -105, -21, -58, -33, -17, -28, -19, -23], [
    -29, 4, -82, -37, -25, -42, 7, -8, -26, 16, -18, -13, 30, 59, 18, -47, -16, 37, 43, 40, 35, 50, 37, -2, -4, 5, 19, 50, 37, 37, 7, -2,
    -6, 13, 13, 26, 34, 12, 10, 4, 0, 15, 15, 15, 14, 27, 18, 10, 4, 15, 16, 0, 7, 21, 33, 1, -33, -3, -14, -21, -13, -12, -39, -21], [
    32, 42, 32, 51, 63, 9, 31, 43, 27, 32, 58, 62, 80, 67, 26, 44, -5, 19, 26, 36, 17, 45, 61, 16, -24, -11, 7, 26, 24, 35, -8, -20,
    -36, -26, -12, -1, 9, -7, 6, -23, -45, -25, -16, -17, 3, 0, -5, -33, -44, -16, -20, -9, -1, 11, -6, -71, -19, -13, 1, 17, 16, 7, -37, -26], [
    -28, 0, 29, 12, 59, 44, 43, 45, -24, -39, -5, 1, -16, 57, 28, 54, -13, -17, 7, 8, 29, 56, 47, 57, -27, -27, -16, -16, -1, 17, -2, 1,
    -9, -26, -9, -10, -2, -4, 3, -3, -14, 2, -11, -2, -5, 2, 14, 5, -35, -8, 11, 2, 8, 15, -3, 1, -1, -18, -9, 10, -15, -25, -31, -50], [
    -65, 23, 16, -15, -56, -34, 2, 13, 29, -1, -20, -7, -8, -4, -38, -29, -9, 24, 2, -16, -20, 6, 22, -22, -17, -20, -12, -27, -30, -25, -14, -36,
    -49, -1, -27, -39, -46, -44, -33, -51, -14, -14, -22, -46, -44, -30, -15, -27, 1, 7, -8, -64, -43, -16, 9, 8, -15, 36, 12, -54, 8, -28, 24, 14]];
  var EGT = [null, [
    0, 0, 0, 0, 0, 0, 0, 0, 178, 173, 158, 134, 147, 132, 165, 187, 94, 100, 85, 67, 56, 53, 82, 84, 32, 24, 13, 5, -2, 4, 17, 17,
    13, 9, -3, -7, -7, -8, 3, -1, 4, 7, -6, 1, 0, -5, -1, -8, 13, 8, 8, 10, 13, 0, 2, -7, 0, 0, 0, 0, 0, 0, 0, 0], [
    -58, -38, -13, -28, -31, -27, -63, -99, -25, -8, -25, -2, -9, -25, -24, -52, -24, -20, 10, 9, -1, -9, -19, -41, -17, 3, 22, 22, 22, 11, 8, -18,
    -18, -6, 16, 25, 16, 17, 4, -18, -23, -3, -1, 15, 10, -3, -20, -22, -42, -20, -10, -5, -2, -20, -23, -44, -29, -51, -23, -15, -22, -18, -50, -64], [
    -14, -21, -11, -8, -7, -9, -17, -24, -8, -4, 7, -12, -3, -13, -4, -14, 2, -8, 0, -1, -2, 6, 0, 4, -3, 9, 12, 9, 14, 10, 3, 2,
    -6, 3, 13, 19, 7, 10, -3, -9, -12, -3, 8, 10, 13, 3, -7, -15, -14, -18, -7, -1, 4, -9, -15, -27, -23, -9, -23, -5, -9, -16, -5, -17], [
    13, 10, 18, 15, 12, 12, 8, 5, 11, 13, 13, 11, -3, 3, 8, 3, 7, 7, 7, 5, 4, -3, -5, -3, 4, 3, 13, 1, 2, 1, -1, 2,
    3, 5, 8, 4, -5, -6, -8, -11, -4, 0, -5, -1, -7, -12, -8, -16, -6, -6, 0, 2, -9, -9, -11, -3, -9, 2, 3, -1, -5, -13, 4, -20], [
    -9, 22, 22, 27, 27, 19, 10, 20, -17, 20, 32, 41, 58, 25, 30, 0, -20, 6, 9, 49, 47, 35, 19, 9, 3, 22, 24, 45, 57, 40, 57, 36,
    -18, 28, 19, 47, 31, 34, 39, 23, -16, -27, 15, 6, 9, 17, 10, 5, -22, -23, -30, -16, -16, -23, -36, -32, -33, -28, -22, -43, -5, -32, -20, -41], [
    -74, -35, -18, -18, -11, 15, 4, -17, -12, 17, 14, 17, 17, 38, 23, 11, 10, 17, 23, 15, 20, 45, 44, 13, -8, 22, 24, 27, 26, 33, 26, 3,
    -18, -4, 21, 24, 27, 23, 9, -11, -19, -3, 11, 21, 23, 16, 7, -9, -27, -11, 4, 13, 14, 4, -5, -17, -53, -34, -21, -11, -28, -14, -24, -43]];
  var MG = new Int32Array(16 * 128), EG = new Int32Array(16 * 128), PH16 = new Int32Array(16);
  for (var t = 1; t <= 6; t++) {
    PH16[t] = PH16[8 | t] = PHV[t];
    for (i = 0; i < 64; i++) {
      var r = i >> 3, f = i & 7;
      MG[t * 128 + r * 16 + f] = MGV[t] + MGT[t][i];
      EG[t * 128 + r * 16 + f] = EGV[t] + EGT[t][i];
      MG[(8 | t) * 128 + (7 - r) * 16 + f] = -(MGV[t] + MGT[t][i]);
      EG[(8 | t) * 128 + (7 - r) * 16 + f] = -(EGV[t] + EGT[t][i]);
    }
  }

  // ---------------------------------------------------------------- position (internal)
  // move int: from | to<<7 | promoType<<14 | flags<<17
  function Pos() {
    this.b = new Int8Array(128);
    this.cnt = new Int32Array(16);
    this.k = new Int32Array(2);
    this.side = 0; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.hl = 0; this.hh = 0; this.mg = 0; this.eg = 0; this.ph = 0;
    this.ply = 0; this.cap = 0;
    this.alloc(512);
  }
  var STK = ['sMove', 'sCap', 'sCastle', 'sEp', 'sHalf', 'sHL', 'sHH', 'sMg', 'sEg', 'sPh'];
  Pos.prototype.alloc = function (n) {
    for (var j = 0; j < STK.length; j++) {
      var a = new Int32Array(n), old = this[STK[j]];
      if (old) a.set(old.subarray(0, Math.min(old.length, n)));
      this[STK[j]] = a;
    }
    this.cap = n;
  };
  Pos.prototype.clone = function () {
    var p = new Pos();
    p.b.set(this.b); p.cnt.set(this.cnt); p.k.set(this.k);
    p.side = this.side; p.castle = this.castle; p.ep = this.ep; p.half = this.half; p.full = this.full;
    p.hl = this.hl; p.hh = this.hh; p.mg = this.mg; p.eg = this.eg; p.ph = this.ph; p.ply = this.ply;
    p.alloc(this.cap);
    for (var j = 0; j < STK.length; j++) p[STK[j]].set(this[STK[j]]);
    return p;
  };
  Pos.prototype.put = function (sq, p) {
    var k = p * 128 + sq;
    this.b[sq] = p; this.hl ^= ZL[k]; this.hh ^= ZH[k]; this.mg += MG[k]; this.eg += EG[k]; this.ph += PH16[p]; this.cnt[p]++;
  };
  Pos.prototype.remove = function (sq) {
    var p = this.b[sq], k = p * 128 + sq;
    this.b[sq] = 0; this.hl ^= ZL[k]; this.hh ^= ZH[k]; this.mg -= MG[k]; this.eg -= EG[k]; this.ph -= PH16[p]; this.cnt[p]--;
  };
  Pos.prototype.setFen = function (fen) {
    if (typeof fen !== 'string') return false;
    var fl = fen.trim().split(/\s+/);
    if (fl.length < 4 || fl.length > 6) return false;
    var rows = fl[0].split('/');
    if (rows.length !== 8) return false;
    var b = new Int8Array(128), kings = [0, 0], ks = [0, 0];
    for (var r = 0; r < 8; r++) {
      var file = 0, row = rows[r];
      for (var j = 0; j < row.length; j++) {
        var c = row[j];
        if (c >= '1' && c <= '8') { file += +c; continue; }
        var t = 'pnbrqk'.indexOf(c.toLowerCase());
        if (t < 0 || file > 7) return false;
        t++;
        var col = c === c.toLowerCase() ? BLACK : WHITE;
        if (t === PAWN && (r === 0 || r === 7)) return false;
        b[r * 16 + file] = col << 3 | t;
        if (t === KING) { kings[col]++; ks[col] = r * 16 + file; }
        file++;
      }
      if (file !== 8) return false;
    }
    if (kings[0] !== 1 || kings[1] !== 1) return false;
    var side = fl[1] === 'w' ? 0 : fl[1] === 'b' ? 1 : -1;
    if (side < 0) return false;
    var castle = 0;
    if (fl[2] !== '-') {
      if (!/^K?Q?k?q?$/.test(fl[2])) return false;
      for (j = 0; j < fl[2].length; j++) castle |= { K: 1, Q: 2, k: 4, q: 8 }[fl[2][j]];
    }
    if (b[116] !== (KING)) castle &= ~3;
    if (b[119] !== ROOK) castle &= ~1;
    if (b[112] !== ROOK) castle &= ~2;
    if (b[4] !== (8 | KING)) castle &= ~12;
    if (b[7] !== (8 | ROOK)) castle &= ~4;
    if (b[0] !== (8 | ROOK)) castle &= ~8;
    var ep = -1;
    if (fl[3] !== '-') {
      if (!/^[a-h][36]$/.test(fl[3])) return false;
      if ((side === 0 && fl[3][1] !== '6') || (side === 1 && fl[3][1] !== '3')) return false;
      ep = sqParse(fl[3]);
    }
    var half = fl.length > 4 ? fl[4] : '0', full = fl.length > 5 ? fl[5] : '1';
    if (!/^\d+$/.test(half) || !/^\d+$/.test(full)) return false;
    // commit
    this.b.fill(0); this.cnt.fill(0);
    this.hl = this.hh = this.mg = this.eg = this.ph = 0;
    for (var sq = 0; sq < 128; sq++) if (!(sq & 0x88) && b[sq]) this.put(sq, b[sq]);
    this.k[0] = ks[0]; this.k[1] = ks[1];
    this.side = side; this.castle = castle;
    this.hl ^= ZCL[castle]; this.hh ^= ZCH[castle];
    if (ep >= 0) {
      var cp = side === 0 ? 1 : 9, vp = side === 0 ? 9 : 1, vs = side === 0 ? ep + 16 : ep - 16;
      var a1 = side === 0 ? ep + 15 : ep - 15, a2 = side === 0 ? ep + 17 : ep - 17;
      if (this.b[vs] !== vp || this.b[ep] || !((!(a1 & 0x88) && this.b[a1] === cp) || (!(a2 & 0x88) && this.b[a2] === cp))) ep = -1;
    }
    this.ep = ep;
    if (ep >= 0) { this.hl ^= ZEL[ep & 7]; this.hh ^= ZEH[ep & 7]; }
    if (side) { this.hl ^= ZSL; this.hh ^= ZSH; }
    this.half = +half; this.full = Math.max(1, +full); this.ply = 0;
    if (this.attacked(this.k[side ^ 1], side)) return false;
    return true;
  };
  Pos.prototype.fen = function () {
    var s = '', b = this.b;
    for (var r = 0; r < 8; r++) {
      var e = 0;
      for (var f = 0; f < 8; f++) {
        var p = b[r * 16 + f];
        if (!p) { e++; continue; }
        if (e) { s += e; e = 0; }
        var ch = PCH[p & 7];
        s += (p >> 3) ? ch : ch.toUpperCase();
      }
      if (e) s += e;
      if (r < 7) s += '/';
    }
    var c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return s + ' ' + (this.side ? 'b' : 'w') + ' ' + (c || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  };
  Pos.prototype.attacked = function (sq, by) {
    var b = this.b, t, d, q, j;
    if (by === WHITE) {
      t = sq + 15; if (!(t & 0x88) && b[t] === 1) return true;
      t = sq + 17; if (!(t & 0x88) && b[t] === 1) return true;
    } else {
      t = sq - 15; if (!(t & 0x88) && b[t] === 9) return true;
      t = sq - 17; if (!(t & 0x88) && b[t] === 9) return true;
    }
    var c = by << 3, kn = c | KNIGHT, kg = c | KING, bi = c | BISHOP, ro = c | ROOK, qu = c | QUEEN;
    for (j = 0; j < 8; j++) { t = sq + NDIR[j]; if (!(t & 0x88) && b[t] === kn) return true; }
    for (j = 0; j < 8; j++) { t = sq + KDIR[j]; if (!(t & 0x88) && b[t] === kg) return true; }
    for (j = 0; j < 4; j++) {
      d = BDIR[j]; t = sq + d;
      while (!(t & 0x88)) { q = b[t]; if (q) { if (q === bi || q === qu) return true; break; } t += d; }
    }
    for (j = 0; j < 4; j++) {
      d = RDIR[j]; t = sq + d;
      while (!(t & 0x88)) { q = b[t]; if (q) { if (q === ro || q === qu) return true; break; } t += d; }
    }
    return false;
  };
  Pos.prototype.inCheck = function () { return this.attacked(this.k[this.side], this.side ^ 1); };

  function addPromos(list, n, from, to, fl, capsOnly) {
    var base = from | to << 7 | (fl | F_PROMO) << 17;
    list[n++] = base | QUEEN << 14;
    if (!capsOnly) { list[n++] = base | ROOK << 14; list[n++] = base | BISHOP << 14; list[n++] = base | KNIGHT << 14; }
    return n;
  }
  // pseudo-legal generation; returns new end index
  Pos.prototype.gen = function (list, n, capsOnly) {
    var b = this.b, us = this.side, them = us ^ 1, sq, p, to, d, q, j, dirs, len;
    var dir = us ? 16 : -16, promoRow = us ? 7 : 0, startRow = us ? 1 : 6, ep = this.ep;
    for (sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      p = b[sq];
      if (!p || (p >> 3) !== us) continue;
      var t = p & 7;
      if (t === PAWN) {
        to = sq + dir;
        if (!b[to]) {
          if ((to >> 4) === promoRow) n = addPromos(list, n, sq, to, 0, capsOnly);
          else if (!capsOnly) {
            list[n++] = sq | to << 7;
            if ((sq >> 4) === startRow && !b[to + dir]) list[n++] = sq | (to + dir) << 7 | F_DOUBLE << 17;
          }
        }
        for (j = -1; j <= 1; j += 2) {
          var c = to + j;
          if (c & 0x88) continue;
          q = b[c];
          if (q && (q >> 3) === them) {
            if ((c >> 4) === promoRow) n = addPromos(list, n, sq, c, F_CAP, capsOnly);
            else list[n++] = sq | c << 7 | F_CAP << 17;
          } else if (c === ep) list[n++] = sq | c << 7 | (F_CAP | F_EP) << 17;
        }
      } else if (t === KNIGHT || t === KING) {
        dirs = t === KNIGHT ? NDIR : KDIR;
        for (j = 0; j < 8; j++) {
          to = sq + dirs[j];
          if (to & 0x88) continue;
          q = b[to];
          if (!q) { if (!capsOnly) list[n++] = sq | to << 7; }
          else if ((q >> 3) === them) list[n++] = sq | to << 7 | F_CAP << 17;
        }
      } else {
        dirs = t === BISHOP ? BDIR : t === ROOK ? RDIR : KDIR; len = dirs.length;
        for (j = 0; j < len; j++) {
          d = dirs[j]; to = sq + d;
          while (!(to & 0x88)) {
            q = b[to];
            if (!q) { if (!capsOnly) list[n++] = sq | to << 7; }
            else { if ((q >> 3) === them) list[n++] = sq | to << 7 | F_CAP << 17; break; }
            to += d;
          }
        }
      }
    }
    if (!capsOnly && this.castle) {
      var cs = this.castle;
      if (us === WHITE) {
        if ((cs & 1) && !b[117] && !b[118] && !this.attacked(116, 1) && !this.attacked(117, 1)) list[n++] = 116 | 118 << 7 | F_CASTLE << 17;
        if ((cs & 2) && !b[115] && !b[114] && !b[113] && !this.attacked(116, 1) && !this.attacked(115, 1)) list[n++] = 116 | 114 << 7 | F_CASTLE << 17;
      } else {
        if ((cs & 4) && !b[5] && !b[6] && !this.attacked(4, 0) && !this.attacked(5, 0)) list[n++] = 4 | 6 << 7 | F_CASTLE << 17;
        if ((cs & 8) && !b[3] && !b[2] && !b[1] && !this.attacked(4, 0) && !this.attacked(3, 0)) list[n++] = 4 | 2 << 7 | F_CASTLE << 17;
      }
    }
    return n;
  };
  Pos.prototype.make = function (m) {
    if (this.ply >= this.cap) this.alloc(this.cap * 2);
    var i = this.ply++, b = this.b, from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >>> 17;
    var us = this.side, them = us ^ 1;
    this.sMove[i] = m; this.sCastle[i] = this.castle; this.sEp[i] = this.ep; this.sHalf[i] = this.half;
    this.sHL[i] = this.hl; this.sHH[i] = this.hh; this.sMg[i] = this.mg; this.sEg[i] = this.eg; this.sPh[i] = this.ph;
    var p = b[from], cap = 0;
    if (this.ep >= 0) { this.hl ^= ZEL[this.ep & 7]; this.hh ^= ZEH[this.ep & 7]; this.ep = -1; }
    if (fl & F_EP) { var cs = to + (us ? -16 : 16); cap = b[cs]; this.remove(cs); }
    else if (b[to]) { cap = b[to]; this.remove(to); }
    this.sCap[i] = cap;
    this.remove(from);
    this.put(to, pr ? (us << 3 | pr) : p);
    if (fl & F_CASTLE) {
      if (to > from) { this.remove(from + 3); this.put(from + 1, us << 3 | ROOK); }
      else { this.remove(from - 4); this.put(from - 1, us << 3 | ROOK); }
    }
    if ((p & 7) === KING) this.k[us] = to;
    var nc = this.castle & CMASK[from] & CMASK[to];
    if (nc !== this.castle) { this.hl ^= ZCL[this.castle] ^ ZCL[nc]; this.hh ^= ZCH[this.castle] ^ ZCH[nc]; this.castle = nc; }
    if (fl & F_DOUBLE) {
      var ep2 = them << 3 | PAWN;
      if ((!((to + 1) & 0x88) && b[to + 1] === ep2) || (!((to - 1) & 0x88) && b[to - 1] === ep2)) {
        this.ep = (from + to) >> 1; this.hl ^= ZEL[to & 7]; this.hh ^= ZEH[to & 7];
      }
    }
    this.half = ((p & 7) === PAWN || cap) ? 0 : this.half + 1;
    if (us === BLACK) this.full++;
    this.side = them; this.hl ^= ZSL; this.hh ^= ZSH;
  };
  Pos.prototype.unmake = function () {
    var i = --this.ply, m = this.sMove[i], b = this.b, from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >>> 17;
    this.side ^= 1;
    var us = this.side, p = b[to], cap = this.sCap[i];
    if (pr) { b[from] = us << 3 | PAWN; this.cnt[us << 3 | pr]--; this.cnt[us << 3 | PAWN]++; } else b[from] = p;
    b[to] = 0;
    if (cap) { this.cnt[cap]++; if (fl & F_EP) b[to + (us ? -16 : 16)] = cap; else b[to] = cap; }
    if (fl & F_CASTLE) {
      if (to > from) { b[from + 3] = b[from + 1]; b[from + 1] = 0; }
      else { b[from - 4] = b[from - 1]; b[from - 1] = 0; }
    }
    if ((p & 7) === KING) this.k[us] = from;
    this.castle = this.sCastle[i]; this.ep = this.sEp[i]; this.half = this.sHalf[i];
    this.hl = this.sHL[i]; this.hh = this.sHH[i]; this.mg = this.sMg[i]; this.eg = this.sEg[i]; this.ph = this.sPh[i];
    if (us === BLACK) this.full--;
  };
  Pos.prototype.makeNull = function () {
    if (this.ply >= this.cap) this.alloc(this.cap * 2);
    var i = this.ply++;
    this.sMove[i] = 0; this.sCap[i] = 0; this.sCastle[i] = this.castle; this.sEp[i] = this.ep; this.sHalf[i] = this.half;
    this.sHL[i] = this.hl; this.sHH[i] = this.hh; this.sMg[i] = this.mg; this.sEg[i] = this.eg; this.sPh[i] = this.ph;
    if (this.ep >= 0) { this.hl ^= ZEL[this.ep & 7]; this.hh ^= ZEH[this.ep & 7]; this.ep = -1; }
    this.side ^= 1; this.hl ^= ZSL; this.hh ^= ZSH; this.half = 0;
  };
  Pos.prototype.unmakeNull = function () {
    var i = --this.ply;
    this.side ^= 1; this.ep = this.sEp[i]; this.half = this.sHalf[i]; this.hl = this.sHL[i]; this.hh = this.sHH[i];
  };
  Pos.prototype.legalMoves = function () {
    var buf = new Int32Array(256), n = this.gen(buf, 0, false), out = [], us = this.side;
    for (var j = 0; j < n; j++) {
      this.make(buf[j]);
      if (!this.attacked(this.k[us], us ^ 1)) out.push(buf[j]);
      this.unmake();
    }
    return out;
  };
  Pos.prototype.hasLegal = function () {
    var buf = new Int32Array(256), n = this.gen(buf, 0, false), us = this.side;
    for (var j = 0; j < n; j++) {
      this.make(buf[j]);
      var ok = !this.attacked(this.k[us], us ^ 1);
      this.unmake();
      if (ok) return true;
    }
    return false;
  };
  Pos.prototype.perft = function (depth) {
    if (depth <= 0) return 1;
    var buf = new Int32Array(256 * (depth + 1)), self = this;
    function rec(d, off) {
      var n = self.gen(buf, off, false), c = 0, us = self.side;
      for (var j = off; j < n; j++) {
        self.make(buf[j]);
        if (!self.attacked(self.k[us], us ^ 1)) c += d === 1 ? 1 : rec(d - 1, n);
        self.unmake();
      }
      return c;
    }
    return rec(depth, 0);
  };
  Pos.prototype.insufficient = function () {
    var c = this.cnt;
    if (c[1] || c[9] || c[4] || c[12] || c[5] || c[13]) return false;
    var minors = c[2] + c[10] + c[3] + c[11];
    if (minors <= 1) return true;
    if (c[2] || c[10]) return false;
    var col = -1, b = this.b;
    for (var sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      if ((b[sq] & 7) === BISHOP) {
        var sc = ((sq >> 4) + (sq & 7)) & 1;
        if (col < 0) col = sc; else if (col !== sc) return false;
      }
    }
    return true;
  };
  Pos.prototype.repCount = function () { // occurrences of current position since load (incl. current)
    var c = 1, lim = Math.max(0, this.ply - this.half);
    for (var j = this.ply - 1; j >= lim; j--) if (this.sHL[j] === this.hl && this.sHH[j] === this.hh) c++;
    return c;
  };

  function uciOf(m) {
    var s = sqName(m & 127) + sqName((m >> 7) & 127), pr = (m >> 14) & 7;
    return pr ? s + PCH[pr] : s;
  }
  function sanBase(pos, m, legal) {
    var from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >>> 17, p = pos.b[from], t = p & 7, s;
    if (fl & F_CASTLE) return to > from ? 'O-O' : 'O-O-O';
    if (t === PAWN) {
      s = (fl & F_CAP) ? FILES[from & 7] + 'x' + sqName(to) : sqName(to);
      return pr ? s + '=' + SANCH[pr] : s;
    }
    s = SANCH[t];
    var amb = false, sameF = false, sameR = false;
    for (var j = 0; j < legal.length; j++) {
      var o = legal[j], of = o & 127;
      if (of !== from && ((o >> 7) & 127) === to && pos.b[of] === p) {
        amb = true;
        if ((of & 7) === (from & 7)) sameF = true;
        if ((of >> 4) === (from >> 4)) sameR = true;
      }
    }
    if (amb) s += !sameF ? FILES[from & 7] : !sameR ? String(8 - (from >> 4)) : sqName(from);
    if (fl & F_CAP) s += 'x';
    return s + sqName(to);
  }
  // full public move object
  function pubMove(pos, m, legal) {
    var from = m & 127, to = (m >> 7) & 127, pr = (m >> 14) & 7, fl = m >>> 17, p = pos.b[from];
    var mv = { from: sqName(from), to: sqName(to), piece: PCH[p & 7], color: (p >> 3) ? 'b' : 'w' };
    if (fl & F_EP) mv.captured = 'p'; else if (fl & F_CAP) mv.captured = PCH[pos.b[to] & 7];
    if (pr) mv.promotion = PCH[pr];
    var san = sanBase(pos, m, legal);
    pos.make(m);
    var check = pos.inCheck(), mate = check && !pos.hasLegal();
    pos.unmake();
    mv.san = san + (mate ? '#' : check ? '+' : '');
    mv.uci = uciOf(m);
    mv.flags = {
      capture: !!(fl & F_CAP), enPassant: !!(fl & F_EP), castle: (fl & F_CASTLE) ? (to > from ? 'k' : 'q') : null,
      promotion: !!pr, check: check, mate: mate
    };
    return mv;
  }
  function copyMove(mv) {
    var o = {};
    for (var k in mv) o[k] = mv[k];
    o.flags = {};
    for (k in mv.flags) o.flags[k] = mv.flags[k];
    return o;
  }

  // ---------------------------------------------------------------- public Chess
  function Chess(fen) {
    if (!(this instanceof Chess)) return new Chess(fen);
    if (fen === undefined || fen === null) fen = START;
    if (!this.load(fen)) throw new Error('Invalid FEN: ' + fen);
  }
  Chess.START = START;
  var CP = Chess.prototype;
  CP.load = function (fen) {
    var p = new Pos();
    if (!p.setFen(fen)) return false;
    this._p = p; this._hist = []; this._startFen = p.fen(); this._headers = {}; this._loadedLen = -1;
    return true;
  };
  CP.reset = function () { this.load(START); };
  CP.fen = function () { return this._p.fen(); };
  CP.turn = function () { return this._p.side ? 'b' : 'w'; };
  function pieceObj(p) { return p ? { type: PCH[p & 7], color: (p >> 3) ? 'b' : 'w' } : null; }
  CP.board = function () {
    var out = new Array(64);
    for (var j = 0; j < 64; j++) out[j] = pieceObj(this._p.b[(j >> 3) * 16 + (j & 7)]);
    return out;
  };
  CP.get = function (sq) { var s = sqParse(sq); return s < 0 ? null : pieceObj(this._p.b[s]); };
  CP.moves = function () {
    var p = this._p, legal = p.legalMoves();
    return legal.map(function (m) { return pubMove(p, m, legal); });
  };
  CP.movesFrom = function (sq) {
    var s = sqParse(sq), p = this._p, legal = p.legalMoves();
    return legal.filter(function (m) { return (m & 127) === s; }).map(function (m) { return pubMove(p, m, legal); });
  };
  CP._match = function (arg, legal) {
    var p = this._p, j, from, to, promo;
    if (arg && typeof arg === 'object') {
      from = sqParse(arg.from); to = sqParse(arg.to);
      promo = arg.promotion ? String(arg.promotion).toLowerCase() : 'q';
    } else if (typeof arg === 'string') {
      var s = arg.trim(), u = /^([a-h][1-8])-?([a-h][1-8])=?([qrbnQRBN])?$/.exec(s);
      if (u) { from = sqParse(u[1]); to = sqParse(u[2]); promo = u[3] ? u[3].toLowerCase() : 'q'; }
      else {
        var clean = s.replace(/(e\.p\.)$/, '').replace(/[+#!?]+$/, '').replace(/0/g, 'O').replace(/=/g, '');
        for (j = 0; j < legal.length; j++) if (sanBase(p, legal[j], legal).replace(/=/g, '') === clean) return legal[j];
        // lenient fallback (over-disambiguated etc.)
        var r = /^([NBRQK])?([a-h])?([1-8])?x?-?([a-h][1-8])([NBRQ])?$/.exec(clean);
        if (!r) return null;
        var pt = r[1] ? 'pnbrqk'.indexOf(r[1].toLowerCase()) + 1 : PAWN, found = [];
        for (j = 0; j < legal.length; j++) {
          var m = legal[j], f = m & 127;
          if ((p.b[f] & 7) !== pt || sqName((m >> 7) & 127) !== r[4]) continue;
          if (r[2] && FILES[f & 7] !== r[2]) continue;
          if (r[3] && String(8 - (f >> 4)) !== r[3]) continue;
          var mp = (m >> 14) & 7;
          if (r[5] ? mp !== 'pnbrqk'.indexOf(r[5].toLowerCase()) + 1 : mp !== 0) continue;
          found.push(m);
        }
        return found.length === 1 ? found[0] : null;
      }
    } else return null;
    if (from < 0 || to < 0) return null;
    var cand = null;
    for (j = 0; j < legal.length; j++) {
      var mm = legal[j];
      if ((mm & 127) !== from || ((mm >> 7) & 127) !== to) continue;
      var pr = (mm >> 14) & 7;
      if (!pr) return mm;
      if (PCH[pr] === promo) return mm;
    }
    return cand;
  };
  CP.move = function (arg) {
    var p = this._p, legal = p.legalMoves(), m = this._match(arg, legal);
    if (m === null || m === undefined) return null;
    var mv = pubMove(p, m, legal);
    mv.fenBefore = p.fen();
    p.make(m);
    mv.fenAfter = p.fen();
    this._hist.push({ m: m, mv: mv });
    return copyMove(mv);
  };
  CP.undo = function () {
    if (!this._hist.length) return null;
    var h = this._hist.pop();
    this._p.unmake();
    return copyMove(h.mv);
  };
  CP.history = function () { return this._hist.map(function (h) { return copyMove(h.mv); }); };
  CP.inCheck = function () { return this._p.inCheck(); };
  CP.isCheckmate = function () { return this._p.inCheck() && !this._p.hasLegal(); };
  CP.isStalemate = function () { return !this._p.inCheck() && !this._p.hasLegal(); };
  CP.isInsufficientMaterial = function () { return this._p.insufficient(); };
  CP.isThreefold = function () { return this._p.repCount() >= 3; };
  CP.isFiftyMove = function () { return this._p.half >= 100; };
  CP.isDraw = function () { return this.isStalemate() || this.isInsufficientMaterial() || this.isThreefold() || this.isFiftyMove(); };
  CP.isGameOver = function () { return this.isCheckmate() || this.isDraw(); };
  CP.status = function () {
    var p = this._p, chk = p.inCheck(), any = p.hasLegal();
    if (!any) return chk ? { over: true, winner: p.side ? 'w' : 'b', reason: 'checkmate' } : { over: true, winner: null, reason: 'stalemate' };
    if (p.insufficient()) return { over: true, winner: null, reason: 'insufficient material' };
    if (p.repCount() >= 3) return { over: true, winner: null, reason: 'threefold repetition' };
    if (p.half >= 100) return { over: true, winner: null, reason: '50-move rule' };
    return { over: false, winner: null, reason: null };
  };
  CP.kingSquare = function (color) { return sqName(this._p.k[color === 'b' ? 1 : 0]); };
  CP.attacked = function (sq, byColor) { var s = sqParse(sq); return s >= 0 && this._p.attacked(s, byColor === 'b' ? 1 : 0); };
  CP.perft = function (d) { return this._p.perft(d); };
  CP.clone = function () {
    var c = Object.create(Chess.prototype);
    c._p = this._p.clone();
    c._hist = this._hist.map(function (h) { return { m: h.m, mv: h.mv }; });
    c._startFen = this._startFen; c._headers = Object.assign({}, this._headers); c._loadedLen = this._loadedLen;
    return c;
  };
  CP.headers = function () { return Object.assign({}, this._headers); };
  CP.pgn = function (opts) {
    opts = opts || {};
    var oh = opts.headers || {}, st = this.status();
    var res = st.over ? (st.winner === 'w' ? '1-0' : st.winner === 'b' ? '0-1' : '1/2-1/2') : '*';
    if (!st.over && this._loadedLen === this._hist.length && this._headers.Result) res = this._headers.Result;
    if (oh.Result) res = oh.Result;
    var h = Object.assign({ Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?' }, this._headers, oh);
    h.Result = res;
    delete h.SetUp; delete h.FEN;
    if (this._startFen !== START) { h.SetUp = '1'; h.FEN = this._startFen; }
    var order = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'], keys = order.slice();
    for (var k in h) if (order.indexOf(k) < 0) keys.push(k);
    var out = keys.map(function (k) { return '[' + k + ' "' + String(h[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]'; }).join('\n');
    var toks = [];
    this._hist.forEach(function (e, idx) {
      var parts = e.mv.fenBefore.split(' '), num = parts[5];
      if (parts[1] === 'w') toks.push(num + '.');
      else if (idx === 0) toks.push(num + '...');
      toks.push(e.mv.san);
    });
    toks.push(res);
    var lines = [], line = '';
    toks.forEach(function (t) {
      if (line && line.length + 1 + t.length > 80) { lines.push(line); line = t; }
      else line = line ? line + ' ' + t : t;
    });
    if (line) lines.push(line);
    return out + '\n\n' + lines.join('\n') + '\n';
  };
  CP.loadPgn = function (str) {
    if (typeof str !== 'string') return false;
    var headers = {}, s = str.replace(/\r/g, '');
    s = s.replace(/^\s*\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm, function (_, k, v) {
      headers[k] = v.replace(/\\(.)/g, '$1'); return '';
    });
    s = s.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    var prev;
    do { prev = s; s = s.replace(/\([^()]*\)/g, ' '); } while (s !== prev);
    s = s.replace(/\$\d+/g, ' ');
    var g = new Chess();
    if (headers.FEN && !g.load(headers.FEN)) return false;
    var toks = s.split(/\s+/);
    for (var j = 0; j < toks.length; j++) {
      var tk = toks[j].replace(/^\d+\.+/, '');
      if (!tk || /^\.+$/.test(tk) || /^\d+\.*$/.test(tk)) continue;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tk)) continue;
      tk = tk.replace(/[!?]+$/, '');
      if (!tk) continue;
      if (!g.move(tk)) return false;
    }
    this._p = g._p; this._hist = g._hist; this._startFen = g._startFen;
    this._headers = headers; this._loadedLen = this._hist.length;
    return true;
  };

  // ---------------------------------------------------------------- engine
  var ChessEngine = (function () {
    var MATE = 30000, INF = 32000, MAXPLY = 120, MB = MATE - 1000;
    var TT_SIZE = 1 << 20, TT_MASK = TT_SIZE - 1, ttK = null, ttM, ttS, ttD, ttF;
    var EXACT = 1, LOWER = 2, UPPER = 3;
    var pos, nodes = 0, stopTime = 0, stopped = false, canStop = false, rootScore = 0;
    var mBuf = new Int32Array(MAXPLY * 256), sBuf = new Int32Array(MAXPLY * 256);
    var killers = new Int32Array(MAXPLY * 2), hist = new Int32Array(16 * 128);
    var pvT = new Int32Array(MAXPLY * MAXPLY), pvL = new Int32Array(MAXPLY);
    var VAL = [0, 100, 320, 330, 500, 900, 2000];
    var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : Date.now;

    function ttInit() {
      if (ttK) return;
      ttK = new Int32Array(TT_SIZE); ttM = new Int32Array(TT_SIZE); ttS = new Int16Array(TT_SIZE);
      ttD = new Int8Array(TT_SIZE); ttF = new Uint8Array(TT_SIZE);
    }
    function ttStore(depth, flag, score, m, ply) {
      var i = pos.hl & TT_MASK;
      if (ttF[i] && ttK[i] === pos.hh && depth < ttD[i] - 2 && flag !== EXACT) return;
      if (score > MB) score += ply; else if (score < -MB) score -= ply;
      ttK[i] = pos.hh; ttM[i] = m; ttS[i] = score; ttD[i] = depth; ttF[i] = flag;
    }
    function evaluate() {
      var p = pos, c = p.cnt, ph = p.ph > 24 ? 24 : p.ph;
      var s = ((p.mg * ph + p.eg * (24 - ph)) / 24) | 0;
      if (c[3] >= 2) s += 35; if (c[11] >= 2) s -= 35;
      var wm = c[2] * 3 + c[3] * 3 + c[4] * 5 + c[5] * 9, bm = c[10] * 3 + c[11] * 3 + c[12] * 5 + c[13] * 9;
      // drawish: no pawns and small material edge
      if (s > 0 && !c[1] && wm - bm <= 3 && wm < 13) s = s >> 3;
      else if (s < 0 && !c[9] && bm - wm <= 3 && bm < 13) s = -((-s) >> 3);
      // mop-up: drive lone king to edge
      if (!c[9] && bm === 0 && wm >= 5) s += mop(p.k[1], p.k[0]);
      else if (!c[1] && wm === 0 && bm >= 5) s -= mop(p.k[0], p.k[1]);
      return (p.side ? -s : s) + 12;
    }
    function mop(lk, wk) {
      var lr = lk >> 4, lf = lk & 7, cd = Math.max(3 - lr, lr - 4) + Math.max(3 - lf, lf - 4);
      var kd = Math.abs(lr - (wk >> 4)) + Math.abs(lf - (wk & 7));
      return 200 + cd * 20 + (14 - kd) * 8;
    }
    function isRep() {
      var p = pos, hl = p.hl, hh = p.hh, lim = Math.max(0, p.ply - p.half);
      for (var j = p.ply - 2; j >= lim; j--) if (p.sHL[j] === hl && p.sHH[j] === hh) return true;
      return false;
    }
    function scoreMoves(base, end, ttm, ply) {
      var b = pos.b, k0 = killers[ply * 2], k1 = killers[ply * 2 + 1];
      for (var j = base; j < end; j++) {
        var m = mBuf[j], fl = m >>> 17, sc;
        if (m === ttm) sc = 10000000;
        else if (fl & F_CAP) sc = 1000000 + VAL[(fl & F_EP) ? 1 : b[(m >> 7) & 127] & 7] * 16 - (b[m & 127] & 7) + (((m >> 14) & 7) === QUEEN ? 5000 : 0);
        else if (fl & F_PROMO) sc = ((m >> 14) & 7) === QUEEN ? 950000 : -100000;
        else if (m === k0) sc = 900000;
        else if (m === k1) sc = 800000;
        else sc = hist[b[m & 127] * 128 + ((m >> 7) & 127)];
        sBuf[j] = sc;
      }
    }
    function pick(j, end) {
      var bi = j, bs = sBuf[j];
      for (var x = j + 1; x < end; x++) if (sBuf[x] > bs) { bs = sBuf[x]; bi = x; }
      if (bi !== j) {
        var tm = mBuf[j]; mBuf[j] = mBuf[bi]; mBuf[bi] = tm;
        var ts = sBuf[j]; sBuf[j] = sBuf[bi]; sBuf[bi] = ts;
      }
      return mBuf[j];
    }
    function checkTime() {
      if ((++nodes & 2047) === 0 && canStop && now() >= stopTime) stopped = true;
      return stopped;
    }
    function qs(alpha, beta, ply) {
      pvL[ply] = ply;
      if (checkTime()) return 0;
      var stand = evaluate();
      if (ply >= MAXPLY - 1) return stand;
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      var p = pos, us = p.side, base = ply * 256, end = p.gen(mBuf, base, true), best = stand;
      scoreMoves(base, end, 0, ply);
      for (var j = base; j < end; j++) {
        var m = pick(j, end), fl = m >>> 17;
        if (!(fl & F_PROMO) && stand + VAL[(fl & F_EP) ? 1 : p.b[(m >> 7) & 127] & 7] + 200 < alpha) continue;
        p.make(m);
        if (p.attacked(p.k[us], us ^ 1)) { p.unmake(); continue; }
        var s = -qs(-beta, -alpha, ply + 1);
        p.unmake();
        if (stopped) return 0;
        if (s > best) {
          best = s;
          if (s > alpha) {
            alpha = s;
            if (s >= beta) return s;
          }
        }
      }
      return best;
    }
    function search(depth, alpha, beta, ply, doNull) {
      var p = pos;
      pvL[ply] = ply;
      if (checkTime()) return 0;
      var pvNode = beta - alpha > 1;
      if (ply > 0) {
        if (p.half >= 100 || isRep() || p.insufficient()) return 0;
        if (alpha < -MATE + ply) alpha = -MATE + ply;
        if (beta > MATE - ply - 1) beta = MATE - ply - 1;
        if (alpha >= beta) return alpha;
      }
      if (ply >= MAXPLY - 1) return evaluate();
      var us = p.side, them = us ^ 1, inCheck = p.attacked(p.k[us], them);
      if (inCheck) depth++;
      if (depth <= 0) return qs(alpha, beta, ply);
      var idx = p.hl & TT_MASK, ttm = 0;
      if (ttF[idx] && ttK[idx] === p.hh) {
        ttm = ttM[idx];
        if (!pvNode && ply > 0 && ttD[idx] >= depth) {
          var ts = ttS[idx], tf = ttF[idx];
          if (ts > MB) ts -= ply; else if (ts < -MB) ts += ply;
          if (tf === EXACT || (tf === LOWER && ts >= beta) || (tf === UPPER && ts <= alpha)) return ts;
        }
      }
      var ev = 0, c = p.cnt, o = us << 3;
      if (!inCheck && !pvNode) {
        ev = evaluate();
        if (depth <= 3 && ev - 110 * depth >= beta && beta > -MB && beta < MB) return ev;
        if (doNull && depth >= 3 && ev >= beta && (c[o | 2] + c[o | 3] + c[o | 4] + c[o | 5]) > 0) {
          var R = depth >= 7 ? 3 : 2;
          p.makeNull();
          var ns = -search(depth - 1 - R, -beta, -beta + 1, ply + 1, false);
          p.unmakeNull();
          if (stopped) return 0;
          if (ns >= beta) return ns >= MB ? beta : ns;
        }
      }
      var base = ply * 256, end = p.gen(mBuf, base, false);
      scoreMoves(base, end, ttm, ply);
      var best = -INF, bestM = 0, legal = 0, oldAlpha = alpha, futile = !inCheck && !pvNode && depth <= 2 && ev + 120 + 140 * depth <= alpha;
      for (var j = base; j < end; j++) {
        var m = pick(j, end), fl = m >>> 17;
        p.make(m);
        if (p.attacked(p.k[us], them)) { p.unmake(); continue; }
        legal++;
        var quiet = !(fl & (F_CAP | F_PROMO)), gives = p.attacked(p.k[them], us), s;
        if (futile && quiet && !gives && legal > 1) { p.unmake(); continue; }
        if (legal === 1) s = -search(depth - 1, -beta, -alpha, ply + 1, true);
        else {
          var r = 0;
          if (depth >= 3 && legal > 3 && quiet && !inCheck && !gives && m !== killers[ply * 2] && m !== killers[ply * 2 + 1]) {
            r = 1 + (legal > 10 ? 1 : 0) + (depth >= 8 ? 1 : 0) - (pvNode ? 1 : 0);
            if (r > depth - 2) r = depth - 2;
            if (r < 0) r = 0;
          }
          s = -search(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && r > 0 && !stopped) s = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && s < beta && !stopped) s = -search(depth - 1, -beta, -alpha, ply + 1, true);
        }
        p.unmake();
        if (stopped) return 0;
        if (s > best) {
          best = s; bestM = m;
          if (s > alpha) {
            alpha = s;
            var row = ply * MAXPLY, crow = (ply + 1) * MAXPLY, cl = pvL[ply + 1];
            pvT[row + ply] = m;
            for (var x = ply + 1; x < cl; x++) pvT[row + x] = pvT[crow + x];
            pvL[ply] = cl > ply + 1 ? cl : ply + 1;
            if (ply === 0) rootScore = s;
            if (s >= beta) {
              if (quiet) {
                if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
                var hi = p.b[m & 127] * 128 + ((m >> 7) & 127);
                hist[hi] += depth * depth;
                if (hist[hi] > 400000) for (var y = 0; y < hist.length; y++) hist[y] >>= 1;
              }
              break;
            }
          }
        }
      }
      if (legal === 0) return inCheck ? -MATE + ply : 0;
      ttStore(depth, best >= beta ? LOWER : best > oldAlpha ? EXACT : UPPER, best, bestM, ply);
      return best;
    }

    function mateOf(score) {
      if (score > MB) return Math.ceil((MATE - score) / 2);
      if (score < -MB) return -Math.ceil((MATE + score) / 2);
      return null;
    }
    function moveObj(m) {
      var o = { from: sqName(m & 127), to: sqName((m >> 7) & 127) }, pr = (m >> 14) & 7;
      if (pr) o.promotion = PCH[pr];
      return o;
    }
    function mkInfo(fen, pv, score, depth, t0) {
      var g = new Chess(fen), sans = [], ucis = [];
      for (var j = 0; j < pv.length; j++) {
        var mv = g.move(uciOf(pv[j]));
        if (!mv) break;
        sans.push(mv.san); ucis.push(mv.uci);
      }
      var el = Math.max(0, Math.round(now() - t0));
      return {
        best: moveObj(pv[0]), uci: uciOf(pv[0]), san: sans[0], score: score, mate: mateOf(score), pv: sans, pvUci: ucis,
        depth: depth, nodes: nodes, timeMs: el, nps: el > 0 ? Math.round(nodes * 1000 / el) : 0
      };
    }
    function gauss() {
      var u = 0, v = 0;
      while (u === 0) u = Math.random();
      while (v === 0) v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    var SKILL_DEPTH = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10];

    function run(fen, opts) {
      opts = opts || {};
      var t0 = now();
      var timeMs = opts.timeMs != null ? Math.max(1, +opts.timeMs) : 1000;
      var maxDepth = Math.max(1, Math.min(MAXPLY - 20, opts.maxDepth || 64));
      var skill = opts.skill == null ? 20 : Math.max(0, Math.min(20, Math.round(+opts.skill)));
      var onInfo = typeof opts.onInfo === 'function' ? opts.onInfo : null;
      ttInit();
      pos = new Pos();
      if (!pos.setFen(fen)) throw new Error('Invalid FEN: ' + fen);
      fen = pos.fen();
      if (opts.history && opts.history.length) {
        var hp = new Pos(), HL = [], HH = [];
        for (var j = 0; j < opts.history.length; j++) if (hp.setFen(opts.history[j])) { HL.push(hp.hl); HH.push(hp.hh); }
        while (pos.cap <= HL.length + MAXPLY) pos.alloc(pos.cap * 2);
        for (j = 0; j < HL.length; j++) { pos.sHL[j] = HL[j]; pos.sHH[j] = HH[j]; }
        pos.ply = HL.length;
      }
      nodes = 0; stopped = false; canStop = false; stopTime = t0 + timeMs;
      killers.fill(0);
      for (j = 0; j < hist.length; j++) hist[j] >>= 3;
      var legal = pos.legalMoves();
      if (!legal.length) {
        var chk = pos.inCheck();
        return { best: null, uci: null, san: null, score: chk ? -MATE : 0, mate: chk ? 0 : null, pv: [], pvUci: [], depth: 0, nodes: 0, timeMs: 0 };
      }
      if (legal.length === 1) { // forced move: answer at once (tiny search only to get a meaningful score/pv)
        stopTime = t0 + Math.min(timeMs, 25);
        return full(fen, legal, Math.min(maxDepth, 12), Math.min(timeMs, 25), null, t0);
      }
      if (skill >= 20) return full(fen, legal, maxDepth, timeMs, onInfo, t0);
      return weak(fen, legal, Math.min(maxDepth, SKILL_DEPTH[skill]), skill, timeMs, onInfo, t0);
    }

    function full(fen, legal, maxDepth, timeMs, onInfo, t0) {
      var bestPv = [legal[0]], bestScore = 0, depthDone = 0, prev = 0, info = null;
      for (var d = 1; d <= maxDepth; d++) {
        canStop = d > 1;
        var alpha = -INF, beta = INF, s;
        if (d >= 5) { alpha = prev - 40; beta = prev + 40; }
        for (;;) {
          s = search(d, alpha, beta, 0, false);
          if (stopped) break;
          if (s <= alpha && alpha > -INF) { alpha = -INF; continue; }
          if (s >= beta && beta < INF) { beta = INF; continue; }
          break;
        }
        if (stopped) {
          if (pvL[0] > 0 && pvT[0] !== bestPv[0] && rootScore > bestScore - 30) {
            bestPv = Array.prototype.slice.call(pvT, 0, pvL[0]); bestScore = rootScore;
          }
          break;
        }
        if (pvL[0] > 0) bestPv = Array.prototype.slice.call(pvT, 0, pvL[0]);
        bestScore = s; prev = s; depthDone = d;
        if (onInfo) onInfo(mkInfo(fen, bestPv, bestScore, d, t0));
        var el = now() - t0;
        if (el > timeMs * 0.5) break;
        if (Math.abs(s) > MB && d >= (MATE - Math.abs(s)) + 2) break;
      }
      info = mkInfo(fen, bestPv, bestScore, depthDone, t0);
      return info;
    }

    function weak(fen, legal, depthLimit, skill, timeMs, onInfo, t0) {
      var sigma = Math.pow(20 - skill, 1.5) * 3;
      var moves = legal.slice(), scores = moves.map(function () { return 0; }), depthDone = 0;
      for (var d = 1; d <= depthLimit; d++) {
        canStop = d > 1;
        var ns = [], bestS = -INF, done = 0;
        for (var j = 0; j < moves.length; j++) {
          var a = bestS === -INF ? -INF : Math.max(-INF, Math.round(bestS - 3 * sigma - 1));
          pos.make(moves[j]);
          var s = -search(d - 1, -INF, -a, 1, true);
          pos.unmake();
          if (stopped) break;
          if (a > -INF && s <= a) s = a - Math.round(3 * sigma);
          ns.push(s);
          if (s > bestS) bestS = s;
          done++;
        }
        if (done < moves.length) break;
        var idx = moves.map(function (_, k) { return k; }).sort(function (x, y) { return ns[y] - ns[x]; });
        moves = idx.map(function (k) { return moves[k]; });
        scores = idx.map(function (k) { return ns[k]; });
        depthDone = d;
        if (onInfo) onInfo(mkInfo(fen, [moves[0]], scores[0], d, t0));
        if (now() - t0 > timeMs * 0.5) break;
      }
      var chosen = 0, pBlunder = skill <= 3 ? [0.25, 0.18, 0.12, 0.06][skill] : 0;
      if (pBlunder && Math.random() < pBlunder) {
        var big = scores[0] > MB || scores[0] - evaluate() >= 450;
        if (!(big && Math.random() < 0.85)) chosen = Math.floor(Math.random() * moves.length);
      } else {
        var bn = -Infinity;
        for (var k = 0; k < moves.length; k++) {
          var v = scores[k] + gauss() * sigma;
          if (v > bn) { bn = v; chosen = k; }
        }
      }
      return mkInfo(fen, [moves[chosen]], scores[chosen], depthDone, t0);
    }

    return {
      search: function (fen, opts) { return run(fen, opts); },
      clearHash: function () { if (ttK) { ttF.fill(0); } hist.fill(0); },
      MATE: MATE
    };
  })();

  G.Chess = Chess;
  G.ChessEngine = ChessEngine;

  // ---------------------------------------------------------------- worker protocol
  if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
    self.onmessage = function (e) {
      var d = e.data || {};
      if (d.cmd === 'search') {
        try {
          var o = {}, src = d.opts || {};
          for (var k in src) o[k] = src[k];
          if (o.stream) o.onInfo = function (info) {
            var msg = { id: d.id, type: 'info' };
            for (var q in info) msg[q] = info[q];
            self.postMessage(msg);
          };
          var res = ChessEngine.search(d.fen, o), out = { id: d.id, type: 'done' };
          for (var q in res) out[q] = res[q];
          self.postMessage(out);
        } catch (err) {
          self.postMessage({ id: d.id, type: 'error', message: String((err && err.message) || err) });
        }
      } else if (d.cmd === 'stop') {
        // search is synchronous; the page should terminate the worker to abort.
      }
    };
  }
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { Chess: globalThis.Chess, ChessEngine: globalThis.ChessEngine };
