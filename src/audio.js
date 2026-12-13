/*
 * Checkmate Quest - chiptune music + sound effects.
 * Pure WebAudio synthesis (no samples, no libraries). Classic script; defines globalThis.AUDIO.
 *
 * Public API:
 *   AUDIO.unlock()          call from a user gesture; creates/resumes the AudioContext.
 *   AUDIO.music(name|null)  start looping track (crossfades the previous one); same name = no-op; null = stop.
 *   AUDIO.sfx(name)         one-shot sound effect.
 *   AUDIO.setMuted(bool) / AUDIO.muted   master mute (persisted in localStorage 'cq-muted')
 *   AUDIO.setMusicMuted(bool) / AUDIO.musicMuted   music-only mute, SFX still play ('cq-music-muted')
 *   AUDIO.setVolume(0..1)
 *
 * Voices emulate an NES-style APU: two pulse channels (12.5/25/50% duty), a triangle bass
 * and a noise channel (LFSR long/short mode). Notes are scheduled ahead of time against
 * AudioContext.currentTime by a small lookahead scheduler. Looping songs are 90-150 s long, built
 * from sections, and every pass is re-arranged with seeded variation so repeats are never identical.
 *
 * All melodies are original compositions written for this game.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- utilities
  var NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function noteToMidi(s) {
    var m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(s);
    if (!m) return null;
    var pc = NOTE_PC[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 12 * (parseInt(m[3], 10) + 1) + pc;
  }
  function rep(str, n) { var a = []; for (var i = 0; i < n; i++) a.push(str); return a.join(' '); }

  var CHORD_IV = {
    '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], '7': [0, 4, 7, 10],
    maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus: [0, 5, 7]
  };
  function chordTones(name, oct) {
    var m = /^([A-G])([#b]?)(.*)$/.exec(name);
    var root = 12 * (oct + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    var iv = CHORD_IV[m[3]] || CHORD_IV[''];
    var t = iv.map(function (x) { return root + x; });
    if (t.length < 4) t.push(root + 12);
    return t;
  }
  // Fill a per-bar pattern template with chord tones.
  // Template tokens: "<idx>[+|-]*:<len>" where idx 0=root 1=third 2=fifth 3=seventh/octave; "r:<len>" rest.
  function fill(chords, pattern, oct) {
    var out = [];
    chords.forEach(function (c, bi) {
      var tones = chordTones(c, oct);
      var pat = typeof pattern === 'function' ? pattern(bi, chords.length) : pattern;
      pat.trim().split(/\s+/).forEach(function (tok) {
        var m = /^([0-3])([+-]*):(\d+)$/.exec(tok);
        if (!m) { out.push(tok); return; }
        var n = tones[+m[1]];
        for (var i = 0; i < m[2].length; i++) n += m[2][i] === '+' ? 12 : -12;
        out.push(n + ':' + m[3]);
      });
    });
    return out.join(' ');
  }

  // Parse a channel string into events. Tokens: NOTE[:len] (e.g. "F#5:4"), MIDI[:len] ("64:2"),
  // "r[:len]" rest, drum letters k/s/h/o[:len], "@0/@1/@2" duty switch (12.5/25/50%). Lengths are sticky.
  var DUTIES = ['p12', 'p25', 'p50'];
  function parse(str, defDuty) {
    var ev = [], s = 0, len = 4, duty = defDuty;
    str.trim().split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      if (tok[0] === '@') { duty = DUTIES[+tok.slice(1)] || duty; return; }
      var parts = tok.split(':');
      if (parts[1]) len = parseInt(parts[1], 10);
      var name = parts[0], midi = null, drum = null;
      if (name === 'r') { /* rest */ }
      else if (/^[kshotc]$/.test(name)) drum = name;
      else if (/^\d+$/.test(name)) midi = parseInt(name, 10);
      else { midi = noteToMidi(name); if (midi === null) throw new Error('AUDIO: bad token ' + tok); }
      if (midi !== null || drum) ev.push({ s: s, len: len, midi: midi, drum: drum, w: duty });
      s += len;
    });
    return { events: ev, total: s };
  }

  // ---------------------------------------------------------------- compositions
  // Looping tracks are songs built from sections (I intro, A theme, B second theme, B2 variation of B,
  // C bridge, D quiet breakdown, A2 theme reprise, R soft rest). A and B are hand-written; B2 and C are
  // generated once at load (seeded per track) from the track's own rhythms and harmony, so they are fixed,
  // original material. Every pass through the song is then re-arranged with seeded randomness: drum
  // grooves and fills, bass and arpeggio figures, pulse duty, ornaments, octave placement, second-voice
  // role (arpeggio / counter-melody / harmony / doubling / echo) and occasionally the section order.
  // All pitches come from chord tones or the key's scale adjusted to the current chord, so nothing is
  // ever out of key.
  // Steps are 16th notes (spb=4) except 'harbor': 8th-note steps in 6/8 (spb=3, bpm = dotted quarter).
  var BASS_8THS = '0:2 0+:2 0:2 0+:2 2-:2 2:2 0:2 0+:2';
  var SONGS = {};

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function nearest(list, x) {
    var best = list[0];
    for (var i = 1; i < list.length; i++) if (Math.abs(list[i] - x) < Math.abs(best - x)) best = list[i];
    return best;
  }
  function chordPcs(name) {
    var t = chordTones(name, 4), out = [];
    t.forEach(function (m) { if (out.indexOf(m % 12) < 0) out.push(m % 12); });
    return out;
  }
  var SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  // The key's scale with any altered chord tone substituted for the scale note it alters
  // (raised leading tones on dominants, flattened roots on Neapolitan/flat-side chords).
  function chordScale(sp, chord) {
    var sc = SCALES[sp.mode].map(function (x) { return (x + sp.key) % 12; });
    var pcs = chordPcs(chord), rootIn = sc.indexOf(pcs[0]) >= 0;
    pcs.forEach(function (pc) {
      if (sc.indexOf(pc) >= 0) return;
      var lo = (pc + 11) % 12, hi = (pc + 1) % 12;
      var drop = rootIn ? (sc.indexOf(lo) >= 0 ? lo : hi) : (sc.indexOf(hi) >= 0 ? hi : lo);
      sc = sc.filter(function (q) { return q !== drop; });
      sc.push(pc);
    });
    return sc;
  }
  function notesIn(pcs, lo, hi) {
    var out = [];
    for (var m = lo; m <= hi; m++) if (pcs.indexOf(m % 12) >= 0) out.push(m);
    return out;
  }
  function melEvents(str, bars, bar, what) {
    var p = parse(str.replace(/\|/g, ' '), 'p50');
    if (p.total !== bars * bar) throw new Error('AUDIO: ' + what + ' is ' + p.total + ' steps, want ' + bars * bar);
    return p.events.map(function (e) { return { s: e.s, len: e.len, midi: e.midi }; });
  }
  function rhythmsOf(ev, bar) {
    var out = [];
    ev.forEach(function (e) {
      var b = Math.floor(e.s / bar), off = e.s - b * bar;
      (out[b] = out[b] || []).push([off, Math.min(e.len, bar - off)]);
    });
    return out.filter(function (r) { return r && r.length; });
  }
  // Generate a melody over `chords` using bar rhythms taken from the song itself.
  function genMelody(sp, chords, rhythms, rng) {
    var bar = sp.bar, lo = sp.lo, hi = sp.hi, ev = [], prev = null, dir = rng() < 0.5 ? 1 : -1;
    chords.forEach(function (c, b) {
      var ct = chordPcs(c), cTones = notesIn(ct, lo, hi), sTones = notesIn(chordScale(sp, c), lo, hi);
      if (prev === null) prev = nearest(cTones, (lo + hi) / 2);
      var cad = b % 8 === 7 || b === chords.length - 1;
      var rh = cad ? [[0, sp.cadLen]] : rhythms[b % rhythms.length];
      rh.forEach(function (n, j) {
        var off = n[0], m;
        if (cad) m = nearest(notesIn([ct[0], ct[1]], lo, hi), prev);
        else if (off % sp.beat === 0 || j === 0) {
          var leap = 2 + Math.floor(rng() * 4);
          if (prev + dir * leap > hi - 1) dir = -1;
          if (prev + dir * leap < lo + 1) dir = 1;
          m = nearest(cTones.filter(function (x) { return x !== prev; }), prev + dir * leap);
        } else {
          var idx = sTones.indexOf(nearest(sTones, prev)), ni = idx + dir * (rng() < 0.8 ? 1 : 2);
          if (ni < 0 || ni >= sTones.length) { dir = -dir; ni = idx + dir; }
          m = sTones[ni];
        }
        if (rng() < 0.2) dir = -dir;
        ev.push({ s: b * bar + off, len: n[1], midi: m });
        prev = m;
      });
    });
    return ev;
  }

  // Define a song. d: {name, bpm, spb, bpb, key, mode, p1, p2, tri, noi, A:{ch,mel}, B:{ch,mel}, C:[chords],
  //   form, optional, swap, grooves, fills, brk, bass, arps, arpOct, bassOct, duties, p2modes, echo}
  function song(d) {
    var sp = d;
    sp.duties = d.duties || ['p50'];
    sp.bar = d.spb * (d.bpb || 4);
    sp.beat = d.spb;
    sp.stepDur = 60 / d.bpm / d.spb;
    sp.cadLen = d.bpb === 2 ? 5 : 12;
    var bar = sp.bar, rng = mulberry(hashStr(d.name) + 17);
    var A = melEvents(d.A.mel, d.A.ch.length, bar, d.name + '.A');
    var B = melEvents(d.B.mel, d.B.ch.length, bar, d.name + '.B');
    var all = A.concat(B).map(function (e) { return e.midi; });
    sp.lo = Math.min.apply(null, all);
    sp.hi = Math.max.apply(null, all);
    var rA = rhythmsOf(A, bar);
    for (var i = rA.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = rA[i]; rA[i] = rA[j]; rA[j] = t; }
    sp.secs = {
      I: { kind: 'intro', ch: d.A.ch.slice(-2) },
      A: { kind: 'theme', ch: d.A.ch, mel: A },
      A2: { kind: 'theme', ch: d.A.ch, mel: A, alt: true },
      B: { kind: 'theme', ch: d.B.ch, mel: B },
      B2: { kind: 'theme', ch: d.B.ch, mel: genMelody(sp, d.B.ch, rhythmsOf(B, bar), rng), alt: true },
      C: { kind: 'theme', ch: d.C, mel: genMelody(sp, d.C, rA, rng) },
      D: { kind: 'break', ch: d.A.ch.slice(0, 4) },
      R: { kind: 'rest', ch: [d.A.ch[0], d.A.ch[0]] }
    };
    Object.keys(sp.secs).forEach(function (k) { sp.secs[k].bars = sp.secs[k].ch.length; });
    sp.drumPats = {};
    [].concat(d.grooves, d.fills, [d.brk]).forEach(function (s) {
      var p = parse(s.replace(/\|/g, ' '), 'p50');
      if (p.total % bar) throw new Error('AUDIO: ' + d.name + ' drum pattern not whole bars: ' + s);
      sp.drumPats[s] = p;
    });
    sp.loop = true;
    SONGS[d.name] = sp;
  }

  // ================================================================ compositions
  // A late-90s console RPG sound: strings, piano, woodwinds, brass, organ and choir, with reverb.
  // Each channel names an instrument (see INSTRUMENTS); 'pad' holds the chords under the tune.
  // All melodies are original compositions written for this game.

  // TITLE "Prologue" - D minor, slow: a lone flute over piano and strings.
  song({
    name: 'title', bpm: 72, spb: 4, key: 2, mode: 'minor',
    p1: { inst: 'flute', v: 0.24, gate: 0.95 }, p2: { inst: 'piano', v: 0.13, gate: 1 },
    tri: { inst: 'bass', v: 0.3, gate: 0.95 }, noi: { v: 0.14 }, pad: { inst: 'strings', v: 0.055 },
    A: { ch: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Bb', 'C', 'A', 'Dm'], mel:
      'A4:4 D5:4 E5:4 F5:4 | F5:6 E5:2 D5:8 | C5:4 F5:4 A5:6 G5:2 | G5:12 E5:4 |' +
      ' F5:4 A5:4 D6:6 C6:2 | Bb5:4 A5:4 F5:8 | G5:4 Bb5:4 D6:4 C6:2 Bb5:2 | A5:12 r:4 |' +
      ' D6:6 C6:2 Bb5:4 F5:4 | E5:4 G5:4 C6:6 Bb5:2 | A5:4 E5:4 C#5:4 E5:4 | D5:12 r:4' },
    B: { ch: ['Gm', 'C', 'F', 'Dm', 'Bb', 'Gm', 'A', 'A'], mel:
      'Bb4:4 D5:4 G5:6 F5:2 | E5:4 G5:4 C6:8 | A5:6 G5:2 F5:4 C5:4 | D5:8 F5:4 A5:4 |' +
      ' Bb5:6 A5:2 G5:4 F5:4 | G5:4 Bb5:4 D6:8 | C#6:6 D6:2 A5:4 G5:4 | A5:12 r:4' },
    C: ['Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'A', 'A'],
    form: ['I', 'A', 'B', 'A2', 'R'], optional: [], swap: [],
    grooves: ['r:16', 'r:16', 'k:8 r:8'], fills: ['r:8 t:4 t:4', 'r:12 t:4'], brk: 'r:16',
    bass: ['0:16', '0:8 2-:8'], bassOct: 2,
    arps: ['0:2 2:2 0+:2 1+:2 2+:2 1+:2 0+:2 2:2', '0:2 1:2 2:2 0+:2 1+:2 0+:2 2:2 1:2'], arpOct: 3,
    p2modes: ['arp', 'arp', 'counter']
  });

  // VILLAGE "Pawnbrook" - F major waltz: oboe and pizzicato strings.
  song({
    name: 'village', bpm: 108, spb: 4, bpb: 3, key: 5, mode: 'major', calm: true,
    p1: { inst: 'oboe', v: 0.22, gate: 0.9 }, p2: { inst: 'pizz', v: 0.16, gate: 0.9 },
    tri: { inst: 'bass', v: 0.3, gate: 0.7 }, noi: { v: 0.1 }, pad: { inst: 'strings', v: 0.035 },
    A: { ch: ['F', 'C', 'Dm', 'Bb', 'F', 'Gm', 'C', 'C', 'Dm', 'Bb', 'F', 'Dm', 'Gm', 'C', 'F', 'F'], mel:
      'C5:4 F5:4 A5:4 | G5:8 E5:4 | F5:4 A5:4 D6:4 | C6:8 Bb5:4 | A5:4 G5:2 F5:2 C5:4 | D5:4 G5:4 Bb5:4 | A5:4 G5:4 E5:4 | G5:12 |' +
      ' A5:4 F5:4 D5:4 | D5:4 F5:4 Bb5:4 | A5:6 G5:2 F5:4 | D6:8 C6:4 | Bb5:4 A5:4 G5:4 | E5:4 G5:4 Bb5:4 | A5:8 C5:4 | F5:12' },
    B: { ch: ['Bb', 'F', 'Gm', 'C', 'Am', 'Dm', 'Gm', 'C'], mel:
      'D6:6 C6:2 Bb5:4 | A5:8 F5:4 | G5:4 Bb5:4 D6:4 | C6:12 | E5:4 A5:4 C6:4 | D6:6 C6:2 A5:4 | Bb5:4 A5:4 G5:4 | E5:8 G5:4' },
    C: ['Dm', 'Am', 'Bb', 'F', 'Gm', 'Dm', 'C', 'C', 'Bb', 'F', 'Gm', 'Dm', 'Bb', 'C', 'F', 'F'],
    form: ['I', 'A', 'B', 'A2', 'C', 'R'], optional: ['C'], swap: [],
    grooves: ['k:4 h:4 h:4', 'r:4 h:4 h:4', 'k:4 h:4 h:2 h:2'], fills: ['k:4 h:4 h:2 h:2', 'k:4 s:4 h:4'], brk: 'r:12',
    bass: ['0:4 r:8', '0:4 r:4 2-:4', '0:8 2-:4'], bassOct: 2,
    arps: ['r:4 1:4 2:4', 'r:4 2:4 1:4', '0:4 1:4 2:4'], arpOct: 4,
    p2modes: ['arp', 'arp', 'counter']
  });

  // FIELD "Open Meadows" - G major: horns and strings, the call to adventure.
  song({
    name: 'field', bpm: 116, spb: 4, key: 7, mode: 'major',
    p1: { inst: 'horn', v: 0.22, gate: 0.9 }, p2: { inst: 'strings', v: 0.11, gate: 0.95 },
    tri: { inst: 'bass', v: 0.32, gate: 0.8 }, noi: { v: 0.17 }, pad: { inst: 'strings', v: 0.04 },
    A: { ch: ['G', 'D', 'Em', 'C', 'G', 'Bm', 'C', 'D', 'Em', 'C', 'G', 'D', 'C', 'D', 'G', 'G'], mel:
      'D5:4 G5:4 B5:6 A5:2 | A5:4 F#5:4 D5:8 | E5:4 G5:4 B5:4 E6:4 | D6:6 C6:2 G5:8 |' +
      ' B5:6 C6:2 D6:4 B5:4 | F#5:4 B5:4 D6:8 | E6:4 D6:2 C6:2 G5:4 E5:4 | F#5:12 r:4 |' +
      ' G5:4 B5:4 E6:6 D6:2 | C6:4 G5:4 E5:8 | D5:4 G5:4 B5:4 D6:4 | A5:12 F#5:4 |' +
      ' G5:4 C6:4 E6:6 D6:2 | C6:4 A5:4 F#5:4 A5:4 | G5:16 | r:4 D5:4 G5:4 B5:4' },
    B: { ch: ['Am', 'D', 'G', 'Em', 'C', 'Am', 'D', 'D'], mel:
      'C6:6 B5:2 A5:4 E5:4 | F#5:4 A5:4 D6:8 | B5:6 A5:2 G5:4 D5:4 | E5:4 G5:4 B5:8 |' +
      ' C6:6 D6:2 E6:4 C6:4 | A5:4 C6:4 E6:8 | D6:4 C6:4 A5:4 F#5:4 | D6:12 r:4' },
    C: ['C', 'G', 'Am', 'Em', 'C', 'G', 'D', 'D', 'Em', 'Bm', 'C', 'G', 'Am', 'D', 'G', 'G'],
    form: ['I', 'A', 'B', 'C', 'D', 'A2'], optional: ['C', 'D'], swap: ['B', 'C'],
    grooves: ['k:4 h:2 h:2 s:4 h:2 h:2', 'k:2 k:2 h:2 h:2 s:4 h:2 s:1 s:1', 'k:4 h:4 s:4 h:2 k:2'],
    fills: ['s:1 s:1 s:1 s:1 s:2 s:2 s:1 s:1 s:1 s:1 c:4', 'k:4 s:2 s:2 t:2 t:2 c:4'], brk: 'k:8 r:8',
    bass: ['0:4 0:4 2-:4 0:4', BASS_8THS, '0:6 2-:2 0:8'], bassOct: 2,
    arps: ['0:4 1:4 2:4 1:4', '0:8 2:8'], arpOct: 4,
    p2modes: ['counter', 'harm', 'counter', 'arp']
  });

  // WOODS "Bramblewood" - E minor: flute and harp under a distant choir.
  song({
    name: 'woods', bpm: 84, spb: 4, key: 4, mode: 'minor', calm: true,
    p1: { inst: 'flute', v: 0.23, gate: 0.95 }, p2: { inst: 'harp', v: 0.15, gate: 1 },
    tri: { inst: 'bass', v: 0.28, gate: 0.95 }, noi: { v: 0.1 }, pad: { inst: 'choir', v: 0.04 },
    A: { ch: ['Em', 'C', 'Am', 'B', 'Em', 'G', 'Am', 'B', 'C', 'D', 'Em', 'Em'], mel:
      'B4:4 E5:4 G5:6 F#5:2 | E5:8 G5:4 C6:4 | B5:6 A5:2 E5:8 | F#5:4 D#5:4 B4:8 |' +
      ' E5:4 G5:4 B5:6 A5:2 | G5:4 B5:4 D6:8 | C6:6 B5:2 A5:4 E5:4 | F#5:12 r:4 |' +
      ' G5:4 C6:4 E6:6 D6:2 | D6:4 A5:4 F#5:8 | G5:6 F#5:2 E5:4 B4:4 | E5:12 r:4' },
    B: { ch: ['Am', 'Em', 'C', 'B', 'Am', 'Em', 'B', 'B'], mel:
      'A5:8 C6:4 E6:4 | D6:4 B5:4 G5:8 | E5:4 G5:4 C6:4 B5:4 | D#6:8 B5:8 |' +
      ' C6:6 B5:2 A5:8 | G5:4 B5:4 E6:8 | F#6:4 D#6:4 B5:8 | B5:12 r:4' },
    C: ['C', 'G', 'Am', 'Em', 'C', 'D', 'B', 'B'],
    form: ['I', 'A', 'B', 'A2', 'D', 'R'], optional: ['D'], swap: [],
    grooves: ['r:8 h:4 h:4', 'k:8 h:8', 'r:16'], fills: ['r:8 t:4 t:4'], brk: 'r:16',
    bass: ['0:8 2-:8', '0:16'], bassOct: 2,
    arps: ['0:2 1:2 2:2 0+:2 1+:2 0+:2 2:2 1:2', '0:2 2:2 0+:2 2:2 1+:2 2:2 0+:2 2:2'], arpOct: 3,
    p2modes: ['arp', 'arp', 'counter']
  });

  // HARBOR "Brinehaven" - D major shanty in 6/8: accordion and guitar.
  (function () {
    var P1c = ['D', 'D', 'G', 'A', 'D', 'Bm', 'Em', 'A'], P2c = ['G', 'D', 'Em', 'A', 'G', 'D', 'A', 'D'];
    var P1 = 'A4:2 D5:1 F#5:3 | A5:2 F#5:1 D5:3 | B5:2 A5:1 G5:2 D5:1 | E5:3 C#5:3 | F#5:2 G5:1 A5:3 | B5:2 A5:1 F#5:3 | G5:2 F#5:1 E5:2 B4:1 | A4:6 |';
    var P2 = ' B4:2 D5:1 G5:3 | F#5:2 E5:1 D5:3 | E5:2 G5:1 B5:3 | A5:3 C#6:3 | D6:2 B5:1 G5:3 | A5:2 F#5:1 D5:3 | E5:2 F#5:1 G5:2 C#5:1 | D5:6 |';
    song({
      name: 'harbor', bpm: 100, spb: 3, bpb: 2, key: 2, mode: 'major',
      p1: { inst: 'accordion', v: 0.2, gate: 0.85 }, p2: { inst: 'guitar', v: 0.15, gate: 1 },
      tri: { inst: 'bass', v: 0.3, gate: 0.7 }, noi: { v: 0.15 },
      A: { ch: P1c.concat(P2c, P1c), mel: P1 + P2 + ' ' + P1 },
      B: { ch: ['Bm', 'Bm', 'G', 'A', 'Bm', 'Bm', 'Em', 'A', 'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'D'], mel:
        'F#5:2 B5:1 D6:3 | C#6:2 B5:1 F#5:3 | G5:2 B5:1 D6:3 | C#6:2 A5:1 E5:3 | D5:2 F#5:1 B5:3 | A5:2 F#5:1 D5:3 | E5:2 G5:1 B5:2 A5:1 | A5:6 |' +
        ' B5:2 A5:1 G5:3 | A5:2 C#6:1 E6:3 | F#6:2 E6:1 C#6:3 | D6:2 C#6:1 B5:3 | G5:2 A5:1 B5:3 | C#6:2 B5:1 A5:3 | D6:6 | r:3 A4:3' },
      C: ['G', 'D', 'A', 'D', 'G', 'D', 'Em', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A', 'D', 'D'],
      form: ['I', 'A', 'B', 'C', 'A2'], optional: [], swap: ['B', 'C'],
      grooves: ['k:3 s:3', 'k:2 h:1 s:2 h:1', 'k:3 h:1 h:1 s:1'], fills: ['k:1 s:1 s:1 s:1 s:1 s:1', 'k:2 s:1 c:3'], brk: 'k:3 r:3',
      bass: ['0:3 2-:3', '0:2 r:1 2-:2 r:1'], bassOct: 2,
      arps: ['0:1 1:1 2:1 0+:1 2:1 1:1', '0:2 2:1 0+:2 2:1'], arpOct: 3,
      p2modes: ['arp', 'arp', 'counter']
    });
  })();

  // SNOW "Frostpeak" - A minor: a music box over piano and soft strings.
  song({
    name: 'snow', bpm: 70, spb: 4, key: 9, mode: 'minor', calm: true,
    p1: { inst: 'bell', v: 0.22, gate: 1 }, p2: { inst: 'piano', v: 0.12, gate: 1 },
    tri: { inst: 'bass', v: 0.24, gate: 0.95 }, noi: { v: 0.08 }, pad: { inst: 'strings', v: 0.045 },
    A: { ch: ['Am', 'F', 'C', 'G', 'Am', 'F', 'E', 'E', 'F', 'G', 'Am', 'Am'], mel:
      'E5:4 A5:4 C6:4 B5:4 | A5:8 F5:8 | G5:4 E5:4 C5:4 E5:4 | D5:12 r:4 |' +
      ' C5:4 E5:4 A5:6 B5:2 | C6:8 A5:8 | G#5:6 A5:2 B5:4 E5:4 | E5:12 r:4 |' +
      ' F5:4 A5:4 C6:6 B5:2 | B5:4 D6:4 G6:8 | E6:6 D6:2 C6:4 B5:4 | A5:12 r:4' },
    B: { ch: ['Dm', 'Am', 'G', 'C', 'Dm', 'Am', 'E', 'E'], mel:
      'F5:6 E5:2 D5:8 | E5:4 A5:4 C6:8 | B5:6 A5:2 G5:8 | E5:4 G5:4 C6:8 |' +
      ' D6:6 C6:2 A5:8 | C6:4 B5:4 A5:8 | G#5:4 B5:4 E6:8 | D6:4 B5:4 G#5:8' },
    C: ['F', 'C', 'Dm', 'Am', 'F', 'G', 'E', 'E'],
    form: ['A', 'B', 'A2', 'D', 'R'], optional: ['D'], swap: [],
    grooves: ['r:16'], fills: ['r:16'], brk: 'r:16',
    bass: ['0:16', '0:8 2-:8'], bassOct: 2,
    arps: ['0:2 2:2 0+:2 2:2 1+:2 2:2 0+:2 2:2', '0:4 2:4 0+:4 1+:4'], arpOct: 3,
    p2modes: ['arp', 'arp', 'counter']
  });

  // CASTLE "Vorlund's Keep" - C minor: low strings, organ and choir, timpani like a heartbeat.
  song({
    name: 'castle', bpm: 76, spb: 4, key: 0, mode: 'minor',
    p1: { inst: 'strings', v: 0.2, gate: 0.95 }, p2: { inst: 'organ', v: 0.09, gate: 0.95 },
    tri: { inst: 'bass', v: 0.32, gate: 0.95 }, noi: { v: 0.2 }, pad: { inst: 'choir', v: 0.05 },
    A: { ch: ['Cm', 'Cm', 'Ab', 'G', 'Fm', 'Cm', 'Db', 'G', 'Cm', 'Eb', 'Fm', 'G'], mel:
      'C5:8 Eb5:4 G5:4 | Ab5:6 G5:2 Eb5:8 | C5:4 Eb5:4 Ab5:8 | G5:4 F5:4 D5:4 B4:4 |' +
      ' F5:6 Ab5:2 C6:8 | Bb5:4 Ab5:4 G5:8 | F5:4 Ab5:4 Db6:8 | B5:12 r:4 |' +
      ' C6:6 Bb5:2 G5:8 | G5:4 Bb5:4 Eb6:8 | Ab5:6 G5:2 F5:4 Ab5:4 | G5:12 r:4' },
    B: { ch: ['Ab', 'Eb', 'Fm', 'Cm', 'Ab', 'Bb', 'G', 'G'], mel:
      'Eb6:8 C6:4 Ab5:4 | Bb5:8 G5:8 | Ab5:4 C6:4 F6:8 | Eb6:6 D6:2 C6:8 |' +
      ' C6:4 Eb6:4 Ab6:8 | F6:6 D6:2 Bb5:8 | B5:4 D6:4 G6:8 | F6:4 D6:4 B5:8' },
    C: ['Fm', 'Cm', 'Db', 'G', 'Fm', 'Ab', 'G', 'G'],
    form: ['I', 'A', 'B', 'C', 'A2'], optional: ['C'], swap: [],
    grooves: ['t:4 r:4 t:2 r:6', 't:4 r:12'], fills: ['t:2 t:2 t:2 t:2 t:4 c:4'], brk: 'r:16',
    bass: ['0:8 0-:8', '0:16'], bassOct: 2,
    arps: ['0:4 2:4 0+:4 2:4', '0:8 1:8'], arpOct: 3,
    p2modes: ['arp', 'harm', 'counter']
  });

  // BATTLE "Check!" - F minor, fast: slap bass, brass stabs and a synth lead.
  song({
    name: 'battle', bpm: 152, spb: 4, key: 5, mode: 'minor',
    p1: { inst: 'lead', v: 0.2, gate: 0.85 }, p2: { inst: 'brass', v: 0.12, gate: 0.7 },
    tri: { inst: 'synbass', v: 0.3, gate: 0.6 }, noi: { v: 0.22 }, pad: { inst: 'strings', v: 0.035 },
    A: { ch: ['Fm', 'Fm', 'Db', 'Eb', 'Fm', 'Fm', 'Db', 'C', 'Bbm', 'Fm', 'Db', 'C', 'Db', 'Eb', 'C', 'C'], mel:
      'F5:2 r:1 F5:1 Ab5:2 C6:2 Bb5:3 Ab5:1 G5:2 Ab5:2 | F5:6 C5:2 F5:2 G5:2 Ab5:4 | Ab5:2 r:1 Ab5:1 Bb5:2 Db6:2 C6:3 Bb5:1 Ab5:2 F5:2 | G5:8 Bb5:4 Eb6:4 |' +
      ' F6:2 r:1 F6:1 Eb6:2 C6:2 Ab5:3 C6:1 Eb6:2 F6:2 | C6:6 Ab5:2 F5:8 | Db6:2 C6:2 Bb5:2 Ab5:2 F5:4 Ab5:4 | G5:4 E5:4 C5:4 E5:4 |' +
      ' Bb5:2 r:1 Bb5:1 Db6:2 F6:2 Eb6:3 Db6:1 C6:2 Db6:2 | C6:8 Ab5:4 F5:4 | Ab5:2 Bb5:2 Db6:2 F6:2 Eb6:4 Db6:4 | E6:6 C6:2 G5:8 |' +
      ' F5:2 Ab5:2 Db6:4 C6:2 Bb5:2 Ab5:4 | G5:2 Bb5:2 Eb6:4 Db6:2 C6:2 Bb5:4 | C6:2 E6:2 G6:4 F6:2 E6:2 C6:4 | G6:4 E6:4 C6:4 G5:4' },
    B: { ch: ['Db', 'Eb', 'Cm', 'Fm', 'Bbm', 'Eb', 'Ab', 'C'], mel:
      'F6:4 Db6:2 Ab5:2 F6:4 Eb6:4 | Eb6:4 Bb5:2 G5:2 Bb5:8 | C6:4 G5:2 Eb5:2 G5:4 C6:4 | Ab5:12 F5:4 |' +
      ' Db6:4 Bb5:2 F5:2 Db6:4 F6:4 | Eb6:6 Db6:2 Bb5:8 | C6:4 Eb6:4 Ab6:4 G6:4 | G6:4 E6:4 C6:4 G5:4' },
    C: ['Bbm', 'C', 'Fm', 'Fm', 'Db', 'Eb', 'Ab', 'C', 'Bbm', 'Fm', 'Db', 'Eb', 'Bbm', 'C', 'Fm', 'C'],
    form: ['I', 'A', 'B', 'C', 'D', 'A2', 'B2'], optional: ['D', 'B2'], swap: ['B', 'C'],
    grooves: ['k:2 h:2 s:2 h:2 k:2 k:2 s:2 h:2', 'k:2 h:2 s:2 k:1 k:1 h:2 k:2 s:2 h:2', 'k:3 k:1 s:2 h:2 r:2 k:2 s:2 h:2'],
    fills: ['s:1 s:1 s:2 t:2 t:2 s:1 s:1 s:1 s:1 c:4', 'k:2 s:2 k:2 s:2 t:2 t:2 c:4'], brk: 'k:4 h:4 k:4 h:4',
    bass: ['0:2 0:1 0:1 0+:2 0:2 2-:2 0:2 1:2 2:2', BASS_8THS, '0:3 0:3 0+:2 0:3 2-:3 2:2'], bassOct: 2,
    arps: ['0:1 1:1 2:1 0+:1 2:1 1:1 0:1 1:1 2:1 0+:1 2:1 1:1 0:2 2:2', rep('0:1 2:1 0+:1 2:1', 4)], arpOct: 4,
    p2modes: ['harm', 'counter', 'harm', 'double']
  });

  // BOSS "Crown Guardian" - B minor, faster: brass over organ and choir.
  song({
    name: 'boss', bpm: 168, spb: 4, key: 11, mode: 'minor',
    p1: { inst: 'brass', v: 0.2, gate: 0.85 }, p2: { inst: 'organ', v: 0.08, gate: 0.8 },
    tri: { inst: 'synbass', v: 0.3, gate: 0.6 }, noi: { v: 0.23 }, pad: { inst: 'choir', v: 0.05 },
    A: { ch: ['Bm', 'Bm', 'G', 'F#', 'Bm', 'Em', 'F#', 'F#', 'G', 'A', 'F#m', 'Bm', 'G', 'A', 'F#', 'F#'], mel:
      'B4:2 D5:2 F#5:2 B5:2 A5:2 F#5:2 D5:2 F#5:2 | B5:6 C#6:2 D6:4 B5:4 | D6:2 B5:2 G5:2 B5:2 D6:4 G6:4 | F#6:6 E6:2 C#6:4 A#5:4 |' +
      ' D6:2 C#6:2 B5:2 F#5:2 D5:4 F#5:4 | G5:6 B5:2 E6:8 | F#5:2 A#5:2 C#6:2 F#6:2 E6:4 C#6:4 | A#5:8 F#5:8 |' +
      ' G5:2 B5:2 D6:2 G6:2 F#6:4 D6:4 | A5:2 C#6:2 E6:2 A6:2 G6:4 E6:4 | F#6:6 E6:2 C#6:4 A5:4 | B5:12 r:4 |' +
      ' D6:4 B5:2 D6:2 G6:4 D6:4 | E6:4 C#6:2 E6:2 A6:4 E6:4 | F#6:4 E6:4 C#6:4 A#5:4 | F#5:2 A#5:2 C#6:2 E6:2 F#6:8' },
    B: { ch: ['Em', 'Bm', 'G', 'F#', 'Em', 'Bm', 'F#', 'F#'], mel:
      'E6:4 B5:2 G5:2 E5:4 G5:4 | F#5:4 B5:2 D6:2 F#6:8 | G6:4 D6:2 B5:2 G5:4 B5:4 | A#5:4 C#6:2 E6:2 F#6:8 |' +
      ' G6:6 F#6:2 E6:4 B5:4 | D6:6 C#6:2 B5:8 | C#6:4 E6:4 A#5:4 C#6:4 | F#6:12 r:4' },
    C: ['G', 'A', 'Bm', 'Bm', 'Em', 'F#', 'Bm', 'Bm', 'G', 'A', 'F#m', 'Bm', 'Em', 'F#', 'F#', 'F#'],
    form: ['I', 'A', 'B', 'C', 'A2', 'B2'], optional: ['B2'], swap: ['B', 'C'],
    grooves: ['k:1 k:1 h:2 s:2 h:2 k:1 k:1 h:2 s:2 h:2', 'k:2 h:1 h:1 s:2 h:2 k:2 k:2 s:2 h:1 s:1', 'k:2 k:2 s:2 k:2 k:2 k:2 s:2 h:2'],
    fills: ['s:1 s:1 s:1 s:1 t:2 t:2 s:1 s:1 s:1 s:1 c:4', 't:2 t:2 t:2 t:2 s:1 s:1 s:1 s:1 c:4'], brk: 'k:4 t:4 k:4 t:4',
    bass: [rep('0:1 r:1', 4) + ' ' + rep('0+:1 r:1 0:1 r:1', 2), '0:2 0:1 0+:1 0:2 0:1 0+:1 2-:2 2-:1 0+:1 0:2 r:2'], bassOct: 2,
    arps: [rep('0:1 0+:1 2:1 0+:1', 4), rep('0:1 2:1 0+:1 1+:1', 4)], arpOct: 3,
    p2modes: ['arp', 'harm', 'arp', 'counter']
  });

  // RIVAL "Cat Fight" - Bb major: clarinet and pizzicato, sneaky and cheeky.
  song({
    name: 'rival', bpm: 138, spb: 4, key: 10, mode: 'major',
    p1: { inst: 'clarinet', v: 0.22, gate: 0.7 }, p2: { inst: 'pizz', v: 0.17, gate: 0.9 },
    tri: { inst: 'bass', v: 0.3, gate: 0.5 }, noi: { v: 0.16 },
    A: { ch: ['Bb', 'Gm', 'Eb', 'F', 'Bb', 'Gm', 'C', 'F', 'Eb', 'F', 'Dm', 'Gm', 'Eb', 'F', 'Bb', 'F'], mel:
      'F5:1 r:1 Bb5:1 r:1 D6:2 C6:2 Bb5:2 F5:2 D5:4 | G5:2 Bb5:2 D6:2 Bb5:2 G5:8 | Eb5:1 r:1 G5:1 r:1 Bb5:2 G5:2 Eb6:4 D6:4 | C6:6 A5:2 F5:8 |' +
      ' D6:1 r:1 D6:1 r:1 F6:2 D6:2 Bb5:4 F5:4 | Bb5:2 A5:2 G5:2 D5:2 G5:8 | E5:2 G5:2 C6:2 E6:2 D6:4 C6:4 | A5:12 r:4 |' +
      ' G5:2 Bb5:2 Eb6:2 G6:2 F6:4 Eb6:4 | F6:2 C6:2 A5:2 F5:2 A5:4 C6:4 | D6:4 F6:2 D6:2 A5:8 | Bb5:2 D6:2 G6:4 F6:4 D6:4 |' +
      ' Eb6:2 r:2 Bb5:2 r:2 G5:4 Bb5:4 | A5:2 r:2 C6:2 r:2 F6:4 Eb6:4 | D6:4 F6:4 Bb6:8 | A6:2 r:2 F6:2 r:2 C6:8' },
    B: { ch: ['Gm', 'D', 'Gm', 'C', 'F', 'Bb', 'C', 'F'], mel:
      'G5:4 Bb5:2 D6:2 G6:8 | F#6:4 D6:2 A5:2 F#5:8 | G5:2 A5:2 Bb5:2 D6:2 G6:4 D6:4 | E6:4 C6:2 G5:2 E5:8 |' +
      ' F5:2 A5:2 C6:2 F6:2 A6:4 F6:4 | D6:6 C6:2 Bb5:8 | C6:2 E6:2 G6:2 E6:2 C6:4 E6:4 | F6:2 r:2 C6:2 r:2 A5:2 r:2 F5:4' },
    C: ['Eb', 'Bb', 'Cm', 'F', 'Eb', 'Bb', 'Gm', 'F', 'Eb', 'F', 'Dm', 'Gm', 'Cm', 'F', 'Bb', 'F'],
    form: ['I', 'A', 'B', 'C', 'D', 'A2'], optional: ['D'], swap: ['B', 'C'],
    grooves: ['k:3 h:1 s:2 h:2 k:3 h:1 s:2 h:2', 'k:2 h:2 s:2 h:2 k:2 h:2 s:2 h:1 h:1'], fills: ['k:2 s:2 s:2 s:2 s:1 s:1 s:1 s:1 c:4'], brk: 'k:4 r:4 h:4 r:4',
    bass: ['0:2 r:2 2-:2 r:2 0:2 r:2 2-:2 r:2', '0:2 r:2 1:2 r:2 2:2 r:2 1:2 r:2'], bassOct: 2,
    arps: ['r:2 1:2 r:2 2:2 r:2 1:2 r:2 2:2', '0:2 r:2 2:2 r:2 0+:2 r:2 2:2 r:2'], arpOct: 4,
    p2modes: ['arp', 'arp', 'counter']
  });

  // RIDDLE "The Stone Asks" - F# minor waltz: music box and harp.
  song({
    name: 'riddle', bpm: 96, spb: 4, bpb: 3, key: 6, mode: 'minor', calm: true,
    p1: { inst: 'bell', v: 0.22, gate: 1 }, p2: { inst: 'harp', v: 0.14, gate: 1 },
    tri: { inst: 'bass', v: 0.24, gate: 0.9 }, noi: { v: 0.06 }, pad: { inst: 'choir', v: 0.035 },
    A: { ch: ['F#m', 'D', 'Bm', 'C#', 'F#m', 'A', 'D', 'C#', 'Bm', 'F#m', 'D', 'C#', 'F#m', 'Bm', 'C#', 'F#m'], mel:
      'C#5:4 F#5:4 A5:4 | A5:8 F#5:4 | D5:4 F#5:4 B5:4 | G#5:8 C#5:4 | F#5:4 A5:4 C#6:4 | E6:8 C#6:4 | D6:4 C#6:4 A5:4 | G#5:12 |' +
      ' F#5:4 B5:4 D6:4 | C#6:8 A5:4 | A5:4 F#5:4 D5:4 | C#5:8 G#4:4 | A4:4 C#5:4 F#5:4 | B5:8 A5:4 | G#5:4 F#5:4 G#5:4 | F#5:12' },
    B: { ch: ['D', 'A', 'Bm', 'F#m', 'D', 'E', 'C#', 'C#'], mel:
      'F#5:4 A5:4 D6:4 | C#6:8 E6:4 | D6:4 C#6:4 B5:4 | A5:12 | A5:4 D6:4 F#6:4 | E6:8 B5:4 | C#6:4 B5:4 G#5:4 | G#5:12' },
    C: ['Bm', 'F#m', 'D', 'C#', 'Bm', 'F#m', 'D', 'C#', 'D', 'A', 'Bm', 'F#m', 'D', 'E', 'C#', 'F#m'],
    form: ['I', 'A', 'B', 'C', 'A2', 'R'], optional: [], swap: [],
    grooves: ['r:12'], fills: ['r:12'], brk: 'r:12',
    bass: ['0:12', '0:4 r:8'], bassOct: 2,
    arps: ['0:2 1:2 2:2 0+:2 2:2 1:2', '0:4 2:4 0+:4'], arpOct: 4,
    p2modes: ['arp', 'arp', 'counter']
  });

  // FINAL "The Black King" - Bb minor: brass, organ, choir and timpani. Opens with the title's flute
  // motif (A-D-E-F), now in the king's key.
  song({
    name: 'final', bpm: 144, spb: 4, key: 10, mode: 'minor',
    p1: { inst: 'brass', v: 0.21, gate: 0.88 }, p2: { inst: 'organ', v: 0.09, gate: 0.85 },
    tri: { inst: 'synbass', v: 0.31, gate: 0.6 }, noi: { v: 0.23 }, pad: { inst: 'choir', v: 0.06 },
    A: { ch: ['Bbm', 'Bbm', 'Gb', 'F', 'Bbm', 'Gb', 'Ab', 'F', 'Ebm', 'Bbm', 'Gb', 'F', 'Ebm', 'F', 'Bbm', 'F'], mel:
      'F4:4 Bb4:4 C5:4 Db5:4 | F5:6 Eb5:2 Db5:8 | Gb5:4 Bb5:4 Db6:6 C6:2 | C6:8 A5:4 F5:4 |' +
      ' Bb5:4 Db6:4 F6:6 Eb6:2 | Db6:6 Bb5:2 Gb5:8 | Ab5:4 C6:4 Eb6:4 Db6:2 C6:2 | C6:12 r:4 |' +
      ' Eb6:4 Gb6:4 Bb6:6 Ab6:2 | F6:6 Db6:2 Bb5:8 | Gb5:2 Bb5:2 Db6:2 Gb6:2 F6:4 Db6:4 | A5:4 C6:4 F6:8 |' +
      ' Gb6:6 F6:2 Eb6:4 Bb5:4 | A5:4 C6:4 Eb6:4 F6:4 | Db6:4 C6:4 Bb5:8 | A5:2 C6:2 F6:2 A6:2 C7:8' },
    B: { ch: ['Gb', 'Db', 'Ebm', 'Bbm', 'Gb', 'Ab', 'F', 'F'], mel:
      'Bb5:8 Db6:4 Gb6:4 | F6:8 Db6:8 | Gb6:6 F6:2 Eb6:8 | Db6:4 C6:4 Bb5:8 |' +
      ' Gb6:4 F6:4 Db6:4 Bb5:4 | C6:4 Eb6:4 Ab6:8 | A6:6 F6:2 C6:8 | Eb6:4 C6:4 A5:8' },
    C: ['Gb', 'Ab', 'Bbm', 'Bbm', 'Ebm', 'F', 'Bbm', 'Bbm', 'Gb', 'Ab', 'Fm', 'Bbm', 'Ebm', 'F', 'F', 'F'],
    form: ['I', 'A', 'B', 'C', 'A2', 'B2'], optional: ['B2'], swap: ['B', 'C'],
    grooves: ['k:2 h:1 h:1 s:2 h:2 k:2 k:2 s:2 h:1 s:1', 'k:2 h:2 s:2 k:2 t:2 h:2 s:2 h:2', 'k:1 k:1 h:2 s:2 h:2 k:1 k:1 h:2 s:2 s:1 s:1'],
    fills: ['t:2 t:2 t:2 t:2 s:1 s:1 s:1 s:1 c:4', 's:1 s:1 s:1 s:1 s:2 s:2 t:2 t:2 c:4'], brk: 't:4 r:4 t:4 t:2 t:2',
    bass: [rep('0:1 r:1', 4) + ' ' + rep('0+:1 r:1 0:1 r:1', 2), '0:2 0:1 0+:1 0:2 0:1 0+:1 2-:2 2-:1 0+:1 0:2 r:2', BASS_8THS], bassOct: 2,
    arps: [rep('0:1 0+:1 2:1 0+:1', 4), rep('0:1 2:1 0+:1 1+:1', 4)], arpOct: 3,
    p2modes: ['harm', 'arp', 'counter', 'double']
  });

  // ENDING "Clocks Start Again" - the title tune once more, on strings with piano and choir.
  song({
    name: 'ending', bpm: 80, spb: 4, key: 2, mode: 'minor', calm: true,
    p1: { inst: 'strings', v: 0.22, gate: 0.98 }, p2: { inst: 'piano', v: 0.13, gate: 1 },
    tri: { inst: 'bass', v: 0.28, gate: 0.95 }, noi: { v: 0.1 }, pad: { inst: 'choir', v: 0.045 },
    A: SONGS.title.A, B: SONGS.title.B, C: SONGS.title.C,
    form: ['I', 'A', 'B', 'A2', 'R'], optional: [], swap: [],
    grooves: ['r:16', 'k:8 r:8'], fills: ['r:12 t:4'], brk: 'r:16',
    bass: ['0:16', '0:8 2-:8'], bassOct: 2,
    arps: ['0:2 2:2 0+:2 1+:2 2+:2 1+:2 0+:2 2:2', '0:4 2:4 0+:4 2:4'], arpOct: 3,
    p2modes: ['arp', 'counter', 'arp']
  });

  // ---- arrangement: one pass through a song, re-voiced with a per-pass seeded RNG
  function formSeconds(sp, form) {
    var bars = 0;
    form.forEach(function (n) { bars += sp.secs[n].bars; });
    return bars * sp.bar * sp.stepDur;
  }
  function arrange(sp, k, rng) {
    var form = sp.form.slice();
    if (k === 0) return form;
    if (rng() < 0.3) { // drop one optional section
      var opts = [];
      form.forEach(function (n, i) { if (sp.optional.indexOf(n) >= 0) opts.push(i); });
      if (opts.length) {
        var f1 = form.slice(); f1.splice(pick(rng, opts), 1);
        if (formSeconds(sp, f1) >= 90) form = f1;
      }
    }
    if (rng() < 0.3) { // swap two neighbouring swappable sections
      var sw = [];
      for (var i = 0; i + 1 < form.length; i++) {
        if (sp.swap.indexOf(form[i]) >= 0 && sp.swap.indexOf(form[i + 1]) >= 0) sw.push(i);
      }
      if (sw.length) { var j = pick(rng, sw), t = form[j]; form[j] = form[j + 1]; form[j + 1] = t; }
    }
    if (rng() < 0.2 && form.indexOf('D') < 0) { // bring the quiet breakdown back before the reprise
      var at = form.indexOf('A2'), f2 = form.slice();
      if (at > 0) { f2.splice(at, 0, 'D'); if (formSeconds(sp, f2) <= 150) form = f2; }
    }
    return form;
  }

  function drumEvents(sp, pat, bars, fillPat, vm) {
    var p = sp.drumPats[pat], pb = p.total / sp.bar, out = [];
    for (var b = 0; b < bars; b++) {
      var src = p, sb = b % pb;
      if (fillPat && b === bars - 1) { src = sp.drumPats[fillPat]; sb = 0; }
      src.events.forEach(function (e) {
        var eb = Math.floor(e.s / sp.bar);
        if (eb === sb) out.push({ ch: 'noi', s: b * sp.bar + e.s - eb * sp.bar, len: e.len, drum: e.drum, vm: vm });
      });
    }
    return out;
  }
  function chordEvents(ch, chords, pattern, oct, extra) {
    return parse(fill(chords, pattern, oct), 'p50').events.map(function (e) {
      var o = { ch: ch, s: e.s, len: e.len, midi: e.midi };
      for (var key in extra) o[key] = extra[key];
      return o;
    });
  }
  function chordAt(sec, sp, s) { return sec.ch[Math.min(sec.ch.length - 1, Math.floor(s / sp.bar))]; }

  function buildSection(sp, name, rng, k, last) {
    var sec = sp.secs[name], bar = sp.bar, bars = sec.bars, ev = [];
    var canon = k === 0 && name === 'A';
    if (sp.pad) { // sustained chords under everything, held across repeated chords
      var held = null;
      sec.ch.forEach(function (c, b) {
        if (sec.kind === 'rest' && b > 0) { if (held) held.forEach(function (e) { e.len += bar; }); return; }
        if (held && held.c === c) { held.forEach(function (e) { e.len += bar; }); return; }
        held = chordTones(c, sp.padOct || 3).slice(0, 3).map(function (m, i) {
          var e = { ch: 'pad', s: b * bar, len: bar, midi: m + (i === 0 ? 12 : 0), vm: sec.kind === 'break' ? 0.8 : 1 };
          ev.push(e); return e;
        });
        held.c = c;
      });
    }
    if (sec.kind === 'rest') { // a soft breath between passes: low tonic, one chime, then silence
      var tonic = chordTones(sec.ch[0], 2)[0], top = chordTones(sec.ch[0], 5);
      ev.push({ ch: 'tri', s: 0, len: bar + sp.beat * 2, midi: tonic, vm: 0.55 });
      ev.push({ ch: 'p1', s: 0, len: sp.beat * 2, midi: top[0], w: 'p12', vm: 0.4 });
      ev.push({ ch: 'p1', s: sp.beat * 2, len: sp.beat * 2, midi: top[2], w: 'p12', vm: 0.3 });
      if (rng() < 0.5) ev.push({ ch: 'p1', s: sp.beat * 4, len: sp.beat * 2, midi: top[1], w: 'p12', vm: 0.22 });
      return { events: ev, total: bars * bar };
    }
    var brk = sec.kind === 'break';
    // drums
    var groove = brk ? sp.brk : canon ? sp.grooves[0] : pick(rng, sp.grooves);
    var fillPat = !brk && (canon || last || rng() < 0.65) ? (canon ? sp.fills[0] : pick(rng, sp.fills)) : null;
    ev = ev.concat(drumEvents(sp, groove, bars, fillPat, brk ? 0.8 : 1));
    // bass
    var bpat = brk || canon ? sp.bass[0] : pick(rng, sp.bass);
    ev = ev.concat(chordEvents('tri', sec.ch, bpat, sp.bassOct, {}));
    if (!sec.mel) {
      // intro / breakdown: second pulse arpeggiates, lead adds a sparse high figure some of the time
      ev = ev.concat(chordEvents('p2', sec.ch, brk ? sp.arps[0] : pick(rng, sp.arps), sp.arpOct, { vm: brk ? 0.8 : 1 }));
      if (brk ? rng() < 0.6 : (k > 0 && rng() < 0.4)) {
        var fig = sp.bar === 6 ? '0+:3 2:3' : pick(rng, ['0+:4 2:4 1+:4 2:4', '2:4 0+:8 1+:4', '0+:8 2:8']);
        ev = ev.concat(chordEvents('p1', sec.ch, fig, sp.arpOct, { w: 'p12', vm: 0.55 }));
      }
      return { events: ev, total: bars * bar };
    }
    // lead melody
    var duty = canon ? sp.duties[0] : pick(rng, sp.duties);
    var mel = sec.mel.map(function (e) { return { s: e.s, len: e.len, midi: e.midi }; });
    var lo = Math.min.apply(null, mel.map(function (e) { return e.midi; }));
    var hi = Math.max.apply(null, mel.map(function (e) { return e.midi; }));
    if (!canon && rng() < 0.15) {
      var sh = hi + 12 <= 88 ? 12 : lo - 12 >= 60 ? -12 : 0;
      mel.forEach(function (e) { e.midi += sh; });
    }
    var orn = canon ? 0 : pick(rng, [0, 0.12, 0.25]);
    var lead = [];
    mel.forEach(function (e) {
      var sTones = notesIn(chordScale(sp, chordAt(sec, sp, e.s)), 36, 100), i = sTones.indexOf(e.midi);
      if (orn && e.len >= 4 && i > 0 && i + 1 < sTones.length && rng() < orn) {
        if (rng() < 0.5) { // appoggiatura from the upper neighbour
          lead.push({ s: e.s, len: 1, midi: sTones[i + 1] });
          lead.push({ s: e.s + 1, len: e.len - 1, midi: e.midi });
        } else { // lower mordent
          lead.push({ s: e.s, len: 1, midi: e.midi });
          lead.push({ s: e.s + 1, len: 1, midi: sTones[i - 1] });
          lead.push({ s: e.s + 2, len: e.len - 2, midi: e.midi });
        }
      } else lead.push(e);
    });
    lead.forEach(function (e) { ev.push({ ch: 'p1', s: e.s, len: e.len, midi: e.midi, w: duty }); });
    // second voice
    var mode = canon ? sp.p2modes[0] : sec.alt && rng() < 0.5 ? (sp.echo ? 'counter' : 'harm') : pick(rng, sp.p2modes);
    var total = bars * bar;
    if (mode === 'arp') {
      ev = ev.concat(chordEvents('p2', sec.ch, canon ? sp.arps[0] : pick(rng, sp.arps), sp.arpOct + (rng() < 0.2 ? 1 : 0), {}));
    } else if (mode === 'echo') {
      lead.forEach(function (e) {
        if (e.s + sp.echo < total) ev.push({ ch: 'p2', s: e.s + sp.echo, len: e.len, midi: e.midi, w: sp.p2.w });
      });
    } else if (mode === 'double') {
      lead.forEach(function (e) { ev.push({ ch: 'p2', s: e.s, len: e.len, midi: e.midi - 12, w: pick(rng, ['p12', 'p25']), vm: 0.85 }); });
    } else if (mode === 'harm') {
      lead.forEach(function (e) {
        var ct = notesIn(chordPcs(chordAt(sec, sp, e.s)), e.midi - 9, e.midi - 3);
        if (ct.length) ev.push({ ch: 'p2', s: e.s, len: e.len, midi: ct[ct.length - 1], vm: 0.9 });
      });
    } else { // counter: half-bar chord tones moving smoothly under the tune
      var half = bar / 2, prev = null;
      for (var s = 0; s < total; s += half) {
        var c = chordAt(sec, sp, s), ts = notesIn(chordPcs(c), 55, 72);
        var under = lead.filter(function (e) { return e.s <= s && e.s + e.len > s; })[0];
        if (under) ts = ts.filter(function (m) { return m < under.midi - 2; });
        if (!ts.length) continue;
        var m = prev === null ? ts[ts.length - 1] : nearest(ts, prev + (rng() < 0.5 ? -1 : 1));
        ev.push({ ch: 'p2', s: s, len: half, midi: m, vm: sp.echo ? 1.4 : 0.9, gate: 0.95 });
        prev = m;
      }
    }
    return { events: ev, total: total };
  }

  var CH_ORDER = { p1: 0, p2: 1, tri: 2, noi: 3, pad: 4 };
  function buildPass(sp, k) {
    var rng = mulberry((hashStr(sp.name) ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0);
    var form = arrange(sp, k, rng), events = [], s0 = 0;
    form.forEach(function (n, i) {
      var sec = buildSection(sp, n, rng, k, i === form.length - 1);
      sec.events.forEach(function (e) { e.s += s0; events.push(e); });
      s0 += sec.total;
    });
    events.sort(function (a, b) { return a.s - b.s || CH_ORDER[a.ch] - CH_ORDER[b.ch]; });
    return { events: events, total: s0, form: form, seconds: s0 * sp.stepDur };
  }

  var T = {};
  // VICTORY - a brass fanfare, plays once.
  T.victory = {
    bpm: 120, spb: 4, loop: false,
    p1: { inst: 'brass', v: 0.24, gate: 0.92, seq: 'C5:2 E5:2 G5:2 C6:6 r:2 A5:2 B5:2 C6:2 D6:4 E6:12 r:4' },
    p2: { inst: 'strings', v: 0.13, gate: 0.95, seq: 'E4:2 G4:2 C5:2 E5:6 r:2 F5:2 G5:2 A5:2 B5:4 C6:12 r:4' },
    tri: { inst: 'bass', v: 0.32, gate: 0.95, seq: 'C3:8 r:4 F3:4 G3:8 C3:12 r:4' },
    noi: { v: 0.22, seq: 's:2 s:2 s:2 k:6 r:2 s:2 s:2 s:2 k:4 c:12 r:4' }
  };
  // CROWN - the title's flute motif, bright, for each crown shard. Plays once.
  T.crown = {
    bpm: 100, spb: 4, loop: false,
    p1: { inst: 'horn', v: 0.24, gate: 0.95, seq: 'A4:2 D5:2 E5:2 F#5:6 r:2 A5:2 B5:2 C#6:2 D6:12 r:4' },
    p2: { inst: 'strings', v: 0.12, gate: 0.95, seq: 'F#4:2 A4:2 C#5:2 D5:6 r:2 F#5:2 G5:2 A5:2 F#5:12 r:4' },
    tri: { inst: 'bass', v: 0.3, gate: 0.95, seq: 'D3:8 r:4 G3:4 A3:8 D3:8 r:4' },
    noi: { v: 0.2, seq: 't:2 t:2 t:2 k:6 r:2 s:2 s:2 s:2 c:12 r:4' }
  };
  // DEFEAT - slow, sad strings, plays once.
  T.defeat = {
    bpm: 66, spb: 4, loop: false,
    p1: { inst: 'strings', v: 0.22, gate: 0.98, seq: 'E5:4 D5:4 C5:4 B4:4 A4:6 G#4:2 A4:12 r:4' },
    p2: { inst: 'piano', v: 0.12, gate: 1, seq: 'C5:4 B4:4 A4:4 G#4:4 E4:6 D4:2 C4:12 r:4' },
    tri: { inst: 'bass', v: 0.28, gate: 0.95, seq: 'A2:8 F2:8 E2:8 A2:12 r:4' },
    noi: { v: 0.16, seq: 'r:24 t:4 r:12' }
  };

  // Compile one-shot jingles into a merged, time-sorted event list.
  var CHANNELS = ['p1', 'p2', 'tri', 'noi'];
  function compile(name, def) {
    var parsed = {}, total = 0;
    CHANNELS.forEach(function (c) {
      parsed[c] = parse(def[c].seq.replace(/\|/g, ' '), def[c].w || 'p50');
      total = Math.max(total, parsed[c].total);
    });
    var all = [];
    CHANNELS.forEach(function (c) { parsed[c].events.forEach(function (e) { e.ch = c; all.push(e); }); });
    all.sort(function (a, b) { return a.s - b.s; });
    var stepDur = 60 / def.bpm / def.spb;
    return { name: name, def: def, events: all, total: total, stepDur: stepDur, seconds: total * stepDur, loop: false };
  }
  var TRACKS = {};
  Object.keys(SONGS).forEach(function (k) {
    var sp = SONGS[k], p0 = buildPass(sp, 0);
    TRACKS[k] = { name: k, def: sp, song: sp, loop: true, stepDur: sp.stepDur, total: p0.total, seconds: p0.seconds, first: p0 };
  });
  Object.keys(T).forEach(function (k) { TRACKS[k] = compile(k, T[k]); });

  // ---------------------------------------------------------------- audio rig (per context)
  var activeVoices = 0;

  function pulseWave(ctx, duty) {
    var n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (var k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    return ctx.createPeriodicWave(re, im);
  }
  function lfsrBuffer(ctx, shortMode, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    var reg = 1, tap = shortMode ? 6 : 1, hold = shortMode ? 2 : 1;
    for (var i = 0; i < len; i++) {
      if (i % hold === 0) {
        var fb = (reg & 1) ^ ((reg >> tap) & 1);
        reg = (reg >> 1) | (fb << 14);
      }
      d[i] = (reg & 1) ? 0.8 : -0.8;
    }
    return buf;
  }

  function makeRig(ctx) {
    var r = { ctx: ctx };
    r.waves = { p12: pulseWave(ctx, 0.125), p25: pulseWave(ctx, 0.25), p50: pulseWave(ctx, 0.5),
      piano: addWave(ctx, [1, 0.45, 0.28, 0.12, 0.09, 0.04, 0.03, 0.015]), harp: addWave(ctx, [1, 0.3, 0.12, 0.05, 0.02]),
      reed: addWave(ctx, [0.55, 1, 0.75, 0.5, 0.35, 0.22, 0.12, 0.08]), organ: addWave(ctx, [1, 0.8, 0.5, 0.45, 0, 0.3, 0, 0.25]) };
    r.white = lfsrBuffer(ctx, false, 1.0);
    r.metal = lfsrBuffer(ctx, true, 0.5);
    r.comp = ctx.createDynamicsCompressor();
    r.comp.threshold.value = -14;
    r.comp.knee.value = 6;
    r.comp.ratio.value = 12;
    r.comp.attack.value = 0.003;
    r.comp.release.value = 0.2;
    r.out = ctx.createGain();
    r.out.gain.value = 0.9;
    r.master = ctx.createGain();
    r.music = ctx.createGain();
    r.music.gain.value = 0.55;
    r.sfx = ctx.createGain();
    r.sfx.gain.value = 0.8;
    // music: a gentle lowpass to round off the pulse waves, plus a soft stereo echo (like a 16-bit console's)
    r.musicTone = ctx.createBiquadFilter(); r.musicTone.type = 'lowpass'; r.musicTone.frequency.value = 9000; r.musicTone.Q.value = 0.5;
    r.music.connect(r.musicTone); r.musicTone.connect(r.master);
    // a hall reverb from a generated impulse response
    var rl = 2.6, n = Math.floor(ctx.sampleRate * rl), ir = ctx.createBuffer(2, n, ctx.sampleRate), seed = 12345;
    for (var c = 0; c < 2; c++) {
      var dd = ir.getChannelData(c), lpv = 0;
      for (var i = 0; i < n; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        var x = seed / 0x3fffffff - 1, tt = i / n;
        lpv += (x - lpv) * (0.55 - 0.4 * tt); // darker as it decays
        dd[i] = lpv * Math.pow(1 - tt, 2.6) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
      }
    }
    var verb = ctx.createConvolver(), wet = ctx.createGain();
    verb.buffer = ir; wet.gain.value = 0.42;
    r.musicTone.connect(verb); verb.connect(wet); wet.connect(r.master);
    r.sfx.connect(r.master);
    r.master.connect(r.comp);
    r.comp.connect(r.out);
    r.out.connect(ctx.destination);
    return r;
  }

  // Generic tone voice. o: {t, midi|f, f2 (slide target), slide (sec), dur, w, v, a, sus, dtc, rel, vib}
  function tone(r, o, dest) {
    var ctx = r.ctx, t = o.t, dur = Math.max(0.01, o.dur), v = o.v;
    var osc = ctx.createOscillator(), g = ctx.createGain(), lfo = null, lg = null;
    if (o.w === 'tri') osc.type = 'triangle';
    else if (o.w === 'sine') osc.type = 'sine';
    else osc.setPeriodicWave(r.waves[o.w] || r.waves.p50);
    var f = o.f || mtof(o.midi);
    osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + (o.slide || dur));
    var a = o.a || 0.004, rel = o.rel || 0.03, sus = o.sus === undefined ? 1 : o.sus;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (sus < 1) g.gain.setTargetAtTime(v * sus, t + a, o.dtc || 0.1);
    g.gain.setTargetAtTime(0, t + dur, rel / 4);
    if (o.vib && dur > 0.3) {
      lfo = ctx.createOscillator(); lg = ctx.createGain();
      lfo.frequency.value = 5.5;
      lg.gain.setValueAtTime(0, t);
      lg.gain.setValueAtTime(0, t + 0.22);
      lg.gain.linearRampToValueAtTime(14, t + 0.4);
      lfo.connect(lg); lg.connect(osc.detune);
      lfo.start(t); lfo.stop(t + dur + rel + 0.05);
    }
    osc.connect(g); g.connect(dest || r.sfx);
    activeVoices++;
    osc.onended = function () {
      activeVoices--;
      osc.disconnect(); g.disconnect();
      if (lfo) { lfo.disconnect(); lg.disconnect(); }
    };
    osc.start(t);
    osc.stop(t + dur + rel + 0.05);
  }

  // Noise voice. o: {t, dur, v, metal, rate, hp, lp, bp, q, sus}
  function noise(r, o, dest) {
    var ctx = r.ctx, t = o.t, dur = o.dur;
    var src = ctx.createBufferSource(), g = ctx.createGain(), filt = null;
    src.buffer = o.metal ? r.metal : r.white;
    src.loop = true;
    src.playbackRate.value = o.rate || 1;
    var node = src;
    if (o.hp || o.lp || o.bp) {
      filt = ctx.createBiquadFilter();
      filt.type = o.hp ? 'highpass' : o.lp ? 'lowpass' : 'bandpass';
      filt.frequency.value = o.hp || o.lp || o.bp;
      if (o.q) filt.Q.value = o.q;
      if (o.lp2) {
        filt.frequency.setValueAtTime(o.lp, t);
        filt.frequency.exponentialRampToValueAtTime(o.lp2, t + dur);
      }
      src.connect(filt); node = filt;
    }
    g.gain.setValueAtTime(o.v, t);
    if (o.sus) g.gain.setValueAtTime(o.v, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    node.connect(g); g.connect(dest || r.sfx);
    activeVoices++;
    src.onended = function () {
      activeVoices--;
      src.disconnect(); g.disconnect(); if (filt) filt.disconnect();
    };
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.02);
  }

  // ---------------------------------------------------------------- instruments
  // Small subtractive / FM voices that stand in for a 90s console's sampled orchestra.
  // P: osc [{type|wave, mul, det, gain}], a attack, s sustain level, dt decay time, decay (plucked: fade to s over this),
  //    rel release, lp/q filter (bp: bandpass), fenv [start, peak] filter sweep, vib cents, vibDelay, fm {ratio, index, decay}
  var INSTRUMENTS = {
    piano: { osc: [{ wave: 'piano' }], a: 0.003, decay: 1.4, s: 0, rel: 0.3, lp: 3800 },
    harp: { osc: [{ wave: 'harp' }], a: 0.004, decay: 1.1, s: 0, rel: 0.5, lp: 3200 },
    guitar: { osc: [{ wave: 'harp' }, { type: 'sawtooth', gain: 0.12 }], a: 0.003, decay: 0.7, s: 0, rel: 0.2, lp: 2400 },
    pizz: { osc: [{ type: 'sawtooth', gain: 0.5 }, { type: 'triangle', gain: 0.6 }], a: 0.004, decay: 0.28, s: 0, rel: 0.12, lp: 1700 },
    strings: { osc: [{ type: 'sawtooth', det: -9, gain: 0.38 }, { type: 'sawtooth', det: 9, gain: 0.38 }, { type: 'sawtooth', mul: 0.5, gain: 0.12 }],
      a: 0.22, s: 0.9, dt: 0.4, rel: 0.5, lp: 2300, q: 0.4, vib: 7, vibDelay: 0.35 },
    choir: { osc: [{ type: 'sawtooth', det: -12, gain: 0.32 }, { type: 'sawtooth', det: 12, gain: 0.32 }, { type: 'triangle', gain: 0.5 }],
      a: 0.4, s: 0.95, dt: 0.5, rel: 0.7, lp: 1150, q: 2.2, vib: 6, vibDelay: 0.2 },
    flute: { osc: [{ type: 'sine' }, { type: 'triangle', gain: 0.22 }, { type: 'sine', mul: 2, gain: 0.08 }],
      a: 0.06, s: 0.85, dt: 0.3, rel: 0.14, lp: 3500, vib: 13, vibDelay: 0.25 },
    oboe: { osc: [{ wave: 'reed' }], a: 0.035, s: 0.88, dt: 0.25, rel: 0.1, lp: 2700, q: 1.1, vib: 9, vibDelay: 0.2 },
    clarinet: { osc: [{ type: 'square', gain: 0.55 }, { type: 'sine', gain: 0.3 }], a: 0.025, s: 0.85, dt: 0.2, rel: 0.08, lp: 1900, vib: 6, vibDelay: 0.3 },
    accordion: { osc: [{ wave: 'reed', det: -11, gain: 0.6 }, { wave: 'reed', det: 11, gain: 0.6 }], a: 0.04, s: 0.9, dt: 0.2, rel: 0.1, lp: 2600 },
    brass: { osc: [{ type: 'sawtooth', det: -6, gain: 0.42 }, { type: 'sawtooth', det: 6, gain: 0.42 }], a: 0.045, s: 0.8, dt: 0.25, rel: 0.12,
      lp: 1700, fenv: [350, 3600], q: 0.8, vib: 9, vibDelay: 0.35 },
    horn: { osc: [{ type: 'sawtooth', gain: 0.5 }, { type: 'triangle', gain: 0.45 }], a: 0.08, s: 0.85, dt: 0.3, rel: 0.2,
      lp: 1000, fenv: [300, 1900], q: 0.6, vib: 7, vibDelay: 0.4 },
    organ: { osc: [{ wave: 'organ' }], a: 0.02, s: 1, rel: 0.14, lp: 4200, vib: 5, vibDelay: 0, vibRate: 6.6 },
    lead: { osc: [{ type: 'sawtooth', det: -7, gain: 0.42 }, { type: 'square', det: 7, gain: 0.3 }], a: 0.01, s: 0.82, dt: 0.2, rel: 0.08,
      lp: 3000, fenv: [1200, 5200], q: 1.4, vib: 16, vibDelay: 0.22 },
    bell: { osc: [{ type: 'sine' }], fm: { ratio: 3.5, index: 2.2, decay: 0.5 }, a: 0.002, decay: 1.8, s: 0, rel: 0.6 },
    bass: { osc: [{ type: 'sawtooth', gain: 0.45 }, { type: 'sine', gain: 0.85 }], a: 0.006, s: 0.6, dt: 0.3, rel: 0.09, lp: 650, fenv: [1400, 1400] },
    synbass: { osc: [{ type: 'square', gain: 0.4 }, { type: 'sawtooth', det: -8, gain: 0.4 }, { type: 'sine', gain: 0.6 }], a: 0.004, s: 0.55, dt: 0.12, rel: 0.06,
      lp: 800, fenv: [2600, 2600], q: 2 }
  };
  function addWave(ctx, amps) { // amps[k] = harmonic k+1
    var n = amps.length + 1, re = new Float32Array(n), im = new Float32Array(n);
    amps.forEach(function (a, i) { im[i + 1] = a; });
    return ctx.createPeriodicWave(re, im);
  }
  // held voices per track bus, so a track that stops or is muted can cut its long chords short
  function killVoices(r, bus, when) {
    if (!r.voices) return;
    r.voices.forEach(function (vc) { if (vc.root === bus) vc.oscs.forEach(function (x) { try { x.stop(when); } catch (e) { /* done */ } }); });
  }
  function instrument(r, name, o, dest, root) {
    var P = INSTRUMENTS[name] || INSTRUMENTS.flute, ctx = r.ctx, t = o.t, dur = Math.max(0.02, o.dur), v = o.v;
    var f = o.f || mtof(o.midi), rel = P.rel || 0.08, end = t + dur + rel + 0.08;
    if (P.decay) end = Math.min(end, t + P.decay * 1.6 + rel + 0.08);
    var g = ctx.createGain(), into = g, filt = null, nodes = [g], oscs = [];
    if (P.lp) {
      filt = ctx.createBiquadFilter(); filt.type = P.bp ? 'bandpass' : 'lowpass'; filt.Q.value = P.q || 0.7;
      if (P.fenv) {
        filt.frequency.setValueAtTime(P.fenv[0], t);
        filt.frequency.linearRampToValueAtTime(P.fenv[1], t + (P.a || 0.01) + 0.03);
        filt.frequency.setTargetAtTime(P.lp, t + (P.a || 0.01) + 0.03, 0.18);
      } else filt.frequency.value = P.lp;
      filt.connect(g); into = filt; nodes.push(filt);
    }
    var vg = null;
    if (P.vib && dur > 0.25) {
      var lfo = ctx.createOscillator(); vg = ctx.createGain();
      lfo.frequency.value = P.vibRate || 5.3;
      vg.gain.setValueAtTime(0, t); vg.gain.setValueAtTime(0, t + (P.vibDelay || 0)); vg.gain.linearRampToValueAtTime(P.vib, t + (P.vibDelay || 0) + 0.35);
      lfo.connect(vg); lfo.start(t); lfo.stop(end); oscs.push(lfo); nodes.push(vg);
    }
    P.osc.forEach(function (s) {
      var os = ctx.createOscillator(), og = ctx.createGain();
      if (s.wave) os.setPeriodicWave(r.waves[s.wave]); else os.type = s.type;
      os.frequency.value = f * (s.mul || 1); if (s.det) os.detune.value = s.det;
      if (vg) vg.connect(os.detune);
      og.gain.value = s.gain === undefined ? 1 : s.gain;
      if (P.fm) {
        var mod = ctx.createOscillator(), mg = ctx.createGain();
        mod.frequency.value = f * P.fm.ratio;
        mg.gain.setValueAtTime(f * P.fm.index, t); mg.gain.setTargetAtTime(f * 0.15, t, P.fm.decay / 3);
        mod.connect(mg); mg.connect(os.frequency); mod.start(t); mod.stop(end); oscs.push(mod); nodes.push(mg);
      }
      os.connect(og); og.connect(into); os.start(t); os.stop(end); oscs.push(os); nodes.push(og);
    });
    var a = P.a || 0.005;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (P.decay) g.gain.setTargetAtTime(v * (P.s || 0), t + a, P.decay / 3);
    else if (P.s !== undefined && P.s < 1) g.gain.setTargetAtTime(v * P.s, t + a, P.dt || 0.15);
    g.gain.setTargetAtTime(0, t + dur, rel / 3);
    g.connect(dest || r.sfx);
    activeVoices++;
    var vc = root ? { root: root, oscs: oscs } : null;
    if (vc) { r.voices = r.voices || []; r.voices.push(vc); }
    oscs[oscs.length - 1].onended = function () {
      activeVoices--;
      if (vc) { var k = r.voices.indexOf(vc); if (k >= 0) r.voices.splice(k, 1); }
      oscs.forEach(function (x) { try { x.disconnect(); } catch (e) { /* gone */ } });
      nodes.forEach(function (x) { try { x.disconnect(); } catch (e) { /* gone */ } });
    };
  }

  function drum(r, kind, t, v, dest) { // an acoustic-ish kit
    if (kind === 'k') {
      tone(r, { t: t, f: 140, f2: 46, slide: 0.12, dur: 0.22, w: 'sine', v: v * 2.6, rel: 0.06 }, dest);
      noise(r, { t: t, dur: 0.025, v: v * 0.35, lp: 2200 }, dest);
    } else if (kind === 's') {
      noise(r, { t: t, dur: 0.2, v: v * 1.1, bp: 1900, q: 0.6 }, dest);
      tone(r, { t: t, f: 190, f2: 160, dur: 0.07, w: 'tri', v: v * 0.9, rel: 0.03 }, dest);
    } else if (kind === 'h') {
      noise(r, { t: t, dur: 0.045, v: v * 0.4, hp: 8000, metal: true, rate: 1.4 }, dest);
    } else if (kind === 'o') {
      noise(r, { t: t, dur: 0.32, v: v * 0.32, hp: 7000 }, dest);
    } else if (kind === 't') { // timpani
      tone(r, { t: t, f: 82, f2: 74, slide: 0.4, dur: 0.9, w: 'sine', v: v * 2.2, rel: 0.3 }, dest);
      noise(r, { t: t, dur: 0.25, v: v * 0.4, lp: 400 }, dest);
    } else if (kind === 'c') { // crash
      noise(r, { t: t, dur: 1.7, v: v * 0.42, hp: 4500 }, dest);
    }
  }

  var CH_PAN = { p1: -0.12, p2: 0.28, tri: 0, noi: 0.06, pad: -0.2 };
  function chanBus(ctx, bus) { // the track's bus, split per channel with a little stereo placement
    var out = { bus: bus };
    Object.keys(CH_PAN).forEach(function (c) {
      if (!ctx.createStereoPanner || !CH_PAN[c]) { out[c] = bus; return; }
      var p = ctx.createStereoPanner(); p.pan.value = CH_PAN[c]; p.connect(bus); out[c] = p;
    });
    return out;
  }
  function playEvent(r, track, e, t, dest) {
    var root = dest && dest.bus ? dest.bus : null;
    if (root) dest = dest[e.ch] || root;
    var cd = track.def[e.ch], dur = e.len * track.stepDur, v = cd.v * (e.vm || 1);
    if (e.ch === 'noi') { drum(r, e.drum, t, v, dest); return; }
    if (cd.inst) {
      instrument(r, cd.inst, { t: t, midi: e.midi, dur: dur * (e.gate || cd.gate || 0.9), v: v }, dest, root);
      return;
    }
    if (e.ch === 'tri') {
      tone(r, { t: t, midi: e.midi, dur: dur * (e.gate || cd.gate || 0.9), w: 'tri', v: v, rel: 0.015 }, dest);
      return;
    }
    tone(r, { t: t, midi: e.midi, dur: dur * (e.gate || cd.gate || 0.9), w: e.w || cd.w, v: v,
      sus: cd.sus, dtc: cd.dtc, rel: 0.04, vib: cd.vib }, dest);
  }

  // A running track: events are scheduled up to `until` seconds of AudioContext time.
  // Looping songs build a freshly varied pass each time round (pass k is seeded by the track and k).
  // silent(): when true (music muted) the timeline advances but no voices are created.
  function Player(r, track, startTime, dest, silent) {
    this.r = r; this.track = track; this.start = startTime; this.dest = dest; this.silent = silent || null;
    this.i = 0; this.k = 0; this.base = 0; this.done = false;
    this.pass = track.loop ? track.first : { events: track.events, total: track.total };
  }
  Player.prototype.timeOf = function () {
    return this.start + (this.base + this.pass.events[this.i].s) * this.track.stepDur;
  };
  Player.prototype.schedule = function (until, now) {
    var tr = this.track;
    if (this.done || !this.pass.events.length) return;
    // If we fell behind (throttled timers etc.), slide the timeline forward instead of bursting notes.
    if (now !== undefined) {
      var late = now - this.timeOf();
      if (late > 0.02) this.start += late + 0.05;
    }
    var guard = 0, mute = this.silent && this.silent();
    while (!this.done && this.timeOf() < until && guard++ < 50000) {
      if (!mute) playEvent(this.r, tr, this.pass.events[this.i], this.timeOf(), this.dest);
      this.i++;
      if (this.i >= this.pass.events.length) {
        if (tr.loop) {
          this.base += this.pass.total; this.k++; this.i = 0;
          this.pass = buildPass(tr.song, this.k);
        } else this.done = true;
      }
    }
  };

  // ---------------------------------------------------------------- sound effects
  function seq(r, t, w, v, notes, opt) {
    opt = opt || {};
    notes.forEach(function (n) {
      if (n[0] !== null) tone(r, { t: t, midi: n[0], dur: n[1] * (opt.gate || 0.9), w: w, v: v,
        sus: opt.sus, dtc: opt.dtc, rel: opt.rel || 0.03, vib: opt.vib }, r.sfx);
      t += n[1];
    });
    return t;
  }
  function click(r, t, v) {
    noise(r, { t: t, dur: 0.035, v: v, bp: 2200, q: 2.5 });
    tone(r, { t: t, f: 620, f2: 260, dur: 0.03, w: 'tri', v: v * 1.2, rel: 0.01 });
  }

  var SFX = {
    blip: function (r, t) { tone(r, { t: t, midi: 86, dur: 0.022, w: 'p12', v: 0.07, rel: 0.006 }); },
    select: function (r, t) { seq(r, t, 'p25', 0.17, [[81, 0.05], [88, 0.08]]); },
    cancel: function (r, t) { seq(r, t, 'p25', 0.17, [[83, 0.05], [76, 0.09]]); },
    bump: function (r, t) {
      tone(r, { t: t, f: 120, f2: 55, dur: 0.09, w: 'p50', v: 0.22, rel: 0.02 });
      noise(r, { t: t, dur: 0.07, v: 0.2, lp: 500 });
    },
    door: function (r, t) {
      tone(r, { t: t, f: 150, f2: 230, dur: 0.14, w: 'p25', v: 0.1, rel: 0.02 });
      noise(r, { t: t + 0.12, dur: 0.25, v: 0.35, lp: 1200, lp2: 200 });
      tone(r, { t: t + 0.12, f: 85, f2: 45, dur: 0.16, w: 'tri', v: 0.5, rel: 0.03 });
    },
    encounter: function (r, t) {
      var e = seq(r, t, 'p50', 0.17, [[79, 0.035], [85, 0.035], [91, 0.035]]);
      tone(r, { t: e, midi: 96, dur: 0.32, w: 'p50', v: 0.18, sus: 0.6, dtc: 0.15, rel: 0.05, vib: true });
      tone(r, { t: e, midi: 90, dur: 0.32, w: 'p12', v: 0.13, sus: 0.6, dtc: 0.15, rel: 0.05 });
      noise(r, { t: e, dur: 0.3, v: 0.22, hp: 3000 });
    },
    move: function (r, t) { click(r, t, 0.32); },
    capture: function (r, t) {
      click(r, t, 0.3);
      noise(r, { t: t + 0.01, dur: 0.16, v: 0.4, lp: 2600, lp2: 300 });
      tone(r, { t: t + 0.01, f: 330, f2: 70, dur: 0.13, w: 'p50', v: 0.18, rel: 0.02 });
    },
    check: function (r, t) {
      seq(r, t, 'p25', 0.17, [[88, 0.07], [95, 0.07], [88, 0.07], [95, 0.13]], { gate: 0.85 });
      seq(r, t, 'p12', 0.08, [[81, 0.07], [88, 0.07], [81, 0.07], [88, 0.13]], { gate: 0.85 });
    },
    castle: function (r, t) {
      click(r, t, 0.3);
      click(r, t + 0.12, 0.3);
      tone(r, { t: t + 0.2, f: 330, f2: 660, dur: 0.1, w: 'p25', v: 0.12, rel: 0.02 });
    },
    promote: function (r, t) {
      var e = seq(r, t, 'p12', 0.15, [[72, 0.045], [76, 0.045], [79, 0.045], [84, 0.045], [88, 0.045], [91, 0.045]]);
      seq(r, t, 'tri', 0.3, [[60, 0.09], [67, 0.09], [72, 0.09]]);
      tone(r, { t: e, midi: 96, dur: 0.3, w: 'p25', v: 0.15, sus: 0.5, dtc: 0.12, vib: true });
      tone(r, { t: e, midi: 84, dur: 0.3, w: 'tri', v: 0.3 });
    },
    illegal: function (r, t) {
      tone(r, { t: t, f: 98, dur: 0.08, w: 'p50', v: 0.2, rel: 0.01 });
      tone(r, { t: t + 0.11, f: 92, dur: 0.14, w: 'p50', v: 0.2, rel: 0.02 });
    },
    coin: function (r, t) {
      tone(r, { t: t, midi: 86, dur: 0.06, w: 'p50', v: 0.15, rel: 0.01 });
      tone(r, { t: t + 0.06, midi: 93, dur: 0.32, w: 'p50', v: 0.15, sus: 0.2, dtc: 0.1 });
    },
    item: function (r, t) {
      seq(r, t, 'p25', 0.16, [[79, 0.08], [84, 0.08], [88, 0.08], [91, 0.42]], { sus: 0.6, dtc: 0.2, vib: true });
      seq(r, t, 'p12', 0.09, [[76, 0.08], [79, 0.08], [84, 0.08], [88, 0.42]], { sus: 0.6, dtc: 0.2 });
      tone(r, { t: t + 0.24, midi: 55, dur: 0.42, w: 'tri', v: 0.35 });
    },
    heal: function (r, t) {
      seq(r, t, 'p25', 0.15, [[77, 0.15], [81, 0.15], [84, 0.15], [89, 0.45], [88, 0.15], [86, 0.15],
        [82, 0.15], [79, 0.15], [84, 0.15], [88, 0.15], [89, 0.7]], { sus: 0.6, dtc: 0.25, vib: true });
      seq(r, t, 'p12', 0.08, [[72, 0.45], [77, 0.45], [74, 0.3], [70, 0.3], [76, 0.3], [81, 0.7]], { sus: 0.5, dtc: 0.3 });
      seq(r, t, 'tri', 0.32, [[53, 0.45], [53, 0.45], [46, 0.3], [46, 0.3], [48, 0.3], [53, 0.7]]);
    },
    save: function (r, t) {
      seq(r, t, 'p12', 0.15, [[88, 0.1], [95, 0.35]], { sus: 0.3, dtc: 0.12 });
      seq(r, t + 0.13, 'p12', 0.06, [[88, 0.1], [95, 0.35]], { sus: 0.3, dtc: 0.12 });
    },
    win: function (r, t) {
      var e = seq(r, t, 'p50', 0.16, [[72, 0.07], [76, 0.07], [79, 0.07], [84, 0.07], [79, 0.07], [84, 0.07]]);
      tone(r, { t: e, midi: 88, dur: 0.6, w: 'p50', v: 0.16, sus: 0.6, dtc: 0.3, vib: true });
      tone(r, { t: e, midi: 84, dur: 0.6, w: 'p25', v: 0.09, sus: 0.6, dtc: 0.3 });
      tone(r, { t: e, midi: 48, dur: 0.6, w: 'tri', v: 0.35 });
    },
    lose: function (r, t) {
      seq(r, t, 'p50', 0.15, [[76, 0.18], [75, 0.18], [74, 0.18]], { gate: 0.85 });
      tone(r, { t: t + 0.54, midi: 73, f2: mtof(61), slide: 0.6, dur: 0.6, w: 'p50', v: 0.15, sus: 0.7, dtc: 0.3 });
      tone(r, { t: t + 0.54, midi: 45, f2: mtof(40), slide: 0.6, dur: 0.6, w: 'tri', v: 0.35 });
    },
    stairs: function (r, t) {
      var ns = [84, 79, 81, 76, 77, 72, 74, 67];
      ns.forEach(function (n, i) {
        tone(r, { t: t + i * 0.06, midi: n, dur: 0.045, w: 'p25', v: 0.12, rel: 0.01 });
        noise(r, { t: t + i * 0.06, dur: 0.02, v: 0.1, hp: 4000 });
      });
    }
  };

  // ---------------------------------------------------------------- live engine
  var LOOKAHEAD = 0.25, TICK_MS = 25, FADE = 0.4;
  var ctx = null, rig = null, timer = null;
  var current = null;     // {name, player, bus}
  var wanted = null;      // track name requested (also remembered before unlock)
  var muted = false, volume = 0.7, musicMuted = false, MUSIC_GAIN = 0.55;

  try { muted = localStorage.getItem('cq-muted') === '1'; } catch (e) { /* storage unavailable */ }
  try { musicMuted = localStorage.getItem('cq-music-muted') === '1'; } catch (e) { /* storage unavailable */ }
  try {
    var sv = localStorage.getItem('cq-volume');
    if (sv !== null && isFinite(+sv)) volume = Math.min(1, Math.max(0, +sv));
  } catch (e) { /* storage unavailable */ }

  function applyGain() {
    if (!rig) return;
    var target = muted ? 0 : volume;
    var g = rig.master.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(target, now, 0.03);
    var mg = rig.music.gain;
    mg.cancelScheduledValues(now);
    mg.setValueAtTime(mg.value, now);
    mg.setTargetAtTime(musicMuted ? 0 : MUSIC_GAIN, now, 0.05);
  }
  function isMusicMuted() { return musicMuted; }

  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (current && current.player) current.player.schedule(ctx.currentTime + LOOKAHEAD, ctx.currentTime);
  }
  function startTimer() { if (!timer) timer = setInterval(tick, TICK_MS); }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  function retire(cur) {
    if (!cur) return;
    var now = ctx.currentTime, g = cur.bus.gain;
    cur.player.done = true;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + FADE);
    killVoices(rig, cur.bus, now + FADE + 0.05);
    // Voices already scheduled inside the lookahead window end on their own and disconnect themselves.
    setTimeout(function () { try { cur.bus.disconnect(); } catch (e) { /* already gone */ } },
      (FADE + LOOKAHEAD + 1.5) * 1000);
  }

  function startWanted() {
    if (!ctx) return;
    if (current && current.name === wanted) return;
    var fadeOld = !!current;
    retire(current);
    current = null;
    if (!wanted || !TRACKS[wanted]) return;
    var now = ctx.currentTime;
    var bus = ctx.createGain();
    bus.connect(rig.music);
    var startAt = now + (fadeOld ? 0.25 : 0.06);
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(1, startAt + 0.02);
    current = { name: wanted, bus: bus, player: new Player(rig, TRACKS[wanted], startAt, chanBus(ctx, bus), isMusicMuted) };
    tick();
  }

  function onVisibility() {
    if (!ctx) return;
    if (document.hidden) {
      stopTimer();
      try { ctx.suspend(); } catch (e) { /* ignore */ }
    } else {
      var p;
      try { p = ctx.resume(); } catch (e) { /* ignore */ }
      if (p && p.then) p.then(function () { startTimer(); tick(); }, function () {});
      startTimer();
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', onVisibility);
  }

  // 0.1 s of silence as a WAV data URI (keeps the iOS media session in 'playback')
  var silentEl = null;
  var SILENT_WAV = (function () {
    var n = 800, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer), w = function (o, t) { for (var i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
    for (var i = 44; i < buf.length; i++) buf[i] = 128;
    var bin = ''; for (var j = 0; j < buf.length; j++) bin += String.fromCharCode(buf[j]);
    return 'data:audio/wav;base64,' + (typeof btoa !== 'undefined' ? btoa(bin) : '');
  })();
  var AUDIO = {
    unlock: function () {
      // iPhone: make Web Audio play even with the ring/silent switch on
      try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
      try {
        if (!silentEl && typeof Audio !== 'undefined') {
          silentEl = new Audio(SILENT_WAV); silentEl.loop = true; silentEl.volume = 0.01;
          silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('x-webkit-playsinline', '');
        }
        if (silentEl && silentEl.paused && !(typeof document !== 'undefined' && document.hidden)) { var sp = silentEl.play(); if (sp && sp.catch) sp.catch(function () {}); }
      } catch (e) { /* ignore */ }
      try {
        if (!ctx) {
          var AC = globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          rig = makeRig(ctx);
          rig.master.gain.value = muted ? 0 : volume;
          rig.music.gain.value = musicMuted ? 0 : MUSIC_GAIN;
          // iOS-style unlock: play one silent sample inside the gesture.
          var b = ctx.createBufferSource();
          b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
          b.connect(ctx.destination);
          b.onended = function () { b.disconnect(); };
          b.start(0);
        }
        if (ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) {
          // replay a silent sample inside this gesture (iOS only counts touchend/click)
          try { var sb = ctx.createBufferSource(); sb.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); sb.connect(ctx.destination); sb.start(0); } catch (e2) { /* ignore */ }
          var p = ctx.resume();
          if (p && p.then) p.then(function () { tick(); }, function () {});
        }
        startTimer();
        startWanted();
      } catch (e) { /* never throw from unlock */ }
    },
    music: function (name) {
      try {
        name = name || null;
        if (name !== null && !TRACKS[name]) return;
        if (name === wanted) return;
        wanted = name;
        if (ctx) startWanted();
      } catch (e) { /* ignore */ }
    },
    sfx: function (name) {
      try {
        if (!ctx || muted || !SFX[name] || ctx.state !== 'running') return;
        SFX[name](rig, ctx.currentTime + 0.005);
      } catch (e) { /* ignore */ }
    },
    setMuted: function (b) {
      muted = !!b;
      try { localStorage.setItem('cq-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
      try { applyGain(); } catch (e) { /* ignore */ }
    },
    // Music-only mute: songs go silent (and stop creating voices) while sound effects keep playing.
    setMusicMuted: function (b) {
      musicMuted = !!b;
      try { localStorage.setItem('cq-music-muted', musicMuted ? '1' : '0'); } catch (e) { /* ignore */ }
      try { applyGain(); } catch (e) { /* ignore */ }
      try { if (musicMuted && rig && current) killVoices(rig, current.bus, ctx.currentTime + 0.15); } catch (e) { /* ignore */ }
    },
    setVolume: function (v) {
      v = +v;
      if (!isFinite(v)) return;
      volume = Math.min(1, Math.max(0, v));
      try { localStorage.setItem('cq-volume', String(volume)); } catch (e) { /* ignore */ }
      try { applyGain(); } catch (e) { /* ignore */ }
    },

    // ---- internal / test hooks
    _tracks: Object.keys(TRACKS),
    _sfxNames: Object.keys(SFX),
    _trackInfo: function (name) {
      var tr = TRACKS[name];
      if (!tr) return null;
      if (!tr.loop) return { seconds: tr.seconds, steps: tr.total, loop: false, events: tr.events.length };
      var sp = tr.song, pcs = SCALES[sp.mode].map(function (x) { return (x + sp.key) % 12; });
      Object.keys(sp.secs).forEach(function (n) {
        sp.secs[n].ch.forEach(function (c) { chordPcs(c).forEach(function (pc) { if (pcs.indexOf(pc) < 0) pcs.push(pc); }); });
      });
      return { seconds: tr.seconds, steps: tr.total, loop: true, events: tr.first.events.length, form: tr.first.form, pcs: pcs };
    },
    // Pass k of a looping song: {seconds, form, events:[[step, channel, midi|drum, len, duty, volMul]]}
    _pass: function (name, k) {
      var tr = TRACKS[name];
      if (!tr || !tr.loop) return null;
      var p = k === 0 ? tr.first : buildPass(tr.song, k);
      return { seconds: p.seconds, steps: p.total, form: p.form,
        events: p.events.map(function (e) { return [e.s, e.ch, e.midi !== undefined && e.midi !== null ? e.midi : e.drum, e.len, e.w || '', e.vm || 1]; }) };
    },
    _state: function () {
      return { ctx: ctx ? ctx.state : 'none', track: current ? current.name : null, wanted: wanted,
        activeVoices: activeVoices, timer: !!timer, muted: muted, volume: volume, musicMuted: musicMuted,
        musicGain: rig ? rig.music.gain.value : null, pass: current && current.player ? current.player.k : null };
    },
    // Render a track or sfx offline through the same master chain; resolves {peak, rms, seconds}.
    // kind: 'music' | 'sfx' (needed for 'castle', which is both); default prefers the track.
    _renderOffline: function (name, seconds, kind) {
      var OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      if (!OAC) return Promise.reject(new Error('no OfflineAudioContext'));
      var isTrack = kind === 'sfx' ? false : kind === 'music' ? true : !!TRACKS[name];
      if (isTrack ? !TRACKS[name] : !SFX[name]) return Promise.reject(new Error('unknown sound ' + name));
      seconds = seconds || (isTrack ? TRACKS[name].seconds : 2);
      var sr = 44100, octx = new OAC(2, Math.ceil(sr * seconds), sr);
      var r = makeRig(octx);
      r.master.gain.value = 1; // full volume for worst-case peak measurement
      if (isTrack) {
        var bus = octx.createGain();
        bus.connect(r.music);
        new Player(r, TRACKS[name], 0.01, chanBus(octx, bus)).schedule(seconds);
      } else {
        SFX[name](r, 0.01);
      }
      return octx.startRendering().then(function (buf) {
        var peak = 0, sum = 0, n = 0;
        for (var c = 0; c < buf.numberOfChannels; c++) {
          var d = buf.getChannelData(c);
          for (var i = 0; i < d.length; i++) {
            var a = Math.abs(d[i]);
            if (a > peak) peak = a;
            sum += d[i] * d[i]; n++;
          }
        }
        return { peak: peak, rms: Math.sqrt(sum / n), seconds: seconds };
      });
    }
  };
  Object.defineProperty(AUDIO, 'muted', { get: function () { return muted; }, enumerable: true });
  Object.defineProperty(AUDIO, 'musicMuted', { get: function () { return musicMuted; }, enumerable: true });

  globalThis.AUDIO = AUDIO;
})();
