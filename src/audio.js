/*
 * Checkmate Quest - chiptune music + sound effects.
 * Pure WebAudio synthesis (no samples, no libraries). Classic script; defines globalThis.AUDIO.
 *
 * Public API:
 *   AUDIO.unlock()          call from a user gesture; creates/resumes the AudioContext.
 *   AUDIO.music(name|null)  start looping track (crossfades the previous one); same name = no-op; null = stop.
 *   AUDIO.sfx(name)         one-shot sound effect.
 *   AUDIO.setMuted(bool) / AUDIO.muted   (persisted in localStorage 'cq-muted')
 *   AUDIO.setVolume(0..1)
 *
 * Voices emulate an NES-style APU: two pulse channels (12.5/25/50% duty), a triangle bass
 * and a noise channel (LFSR long/short mode). Notes are scheduled ahead of time against
 * AudioContext.currentTime by a small lookahead scheduler.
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
      else if (/^[ksho]$/.test(name)) drum = name;
      else if (/^\d+$/.test(name)) midi = parseInt(name, 10);
      else { midi = noteToMidi(name); if (midi === null) throw new Error('AUDIO: bad token ' + tok); }
      if (midi !== null || drum) ev.push({ s: s, len: len, midi: midi, drum: drum, w: duty });
      s += len;
    });
    return { events: ev, total: s };
  }

  // ---------------------------------------------------------------- compositions
  // Steps are 16th notes (spb=4) except 'harbor' which uses 8th-note steps in 6/8 (spb=3, bpm = dotted quarter).
  var BASS_8THS = '0:2 0+:2 0:2 0+:2 2-:2 2:2 0:2 0+:2';
  var T = {};

  // TITLE - D major, heroic and hopeful.
  (function () {
    var ch = ['D', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'A', 'G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'A'];
    T.title = {
      bpm: 112, spb: 4, loop: true,
      p1: { w: 'p50', v: 0.26, gate: 0.92, sus: 0.65, dtc: 0.25, vib: true, seq:
        '@2 A4:6 D5:2 F#5:4 A5:4 | G5:6 F#5:2 E5:4 D5:4 | F#5:4 A5:4 D6:6 C#6:2 | B5:4 A5:4 E5:8 |' +
        ' @1 F#5:6 B5:2 A5:4 F#5:4 | G5:4 D5:4 B4:8 | E5:4 G5:4 B5:4 A5:2 G5:2 | A5:12 r:4 |' +
        ' @2 B5:6 A5:2 G5:4 D5:4 | C#6:6 B5:2 A5:4 E5:4 | F#5:4 A5:4 C#6:4 A5:4 | D6:6 C#6:2 B5:8 |' +
        ' @1 G5:4 B5:4 D6:4 B5:4 | E6:4 D6:4 C#6:4 E5:4 | D6:12 A5:2 F#5:2 | E5:4 A4:4 C#5:4 E5:4' },
      p2: { w: 'p12', v: 0.15, gate: 0.7, sus: 0.35, dtc: 0.08, seq: fill(ch, '0:2 1:2 2:2 1:2 0+:2 2:2 1:2 2:2', 4) },
      tri: { v: 0.42, gate: 0.85, seq: fill(ch, BASS_8THS, 2) },
      noi: { v: 0.2, seq: rep('k:2 h:2 s:2 h:2 k:2 k:2 s:2 h:2', 15) + ' s:2 s:2 s:2 h:2 s:1 s:1 s:2 s:2 o:2' }
    };
  })();

  // VILLAGE - F major, cosy and gentle.
  (function () {
    var ch = ['F', 'C', 'Dm', 'Bb', 'F', 'Bb', 'C', 'C', 'Dm', 'Bb', 'C', 'F'];
    T.village = {
      bpm: 92, spb: 4, loop: true,
      p1: { w: 'p25', v: 0.22, gate: 0.9, sus: 0.55, dtc: 0.3, vib: true, seq:
        'C5:4 A4:2 C5:2 F5:6 E5:2 | D5:4 C5:4 G4:8 | A4:4 D5:2 E5:2 F5:4 A5:4 | G5:6 F5:2 D5:8 |' +
        ' C5:4 F5:4 A5:4 G5:2 F5:2 | D5:4 F5:4 Bb5:6 A5:2 | G5:4 E5:4 C5:4 D5:2 E5:2 | G5:12 r:4 |' +
        ' F5:4 E5:2 D5:2 A5:8 | Bb5:4 A5:2 G5:2 F5:4 D5:4 | E5:4 G5:4 C6:4 Bb5:4 | A5:12 r:4' },
      p2: { w: 'p12', v: 0.13, gate: 0.8, sus: 0.4, dtc: 0.15, seq: fill(ch, '0:4 1:4 2:4 1:4', 4) },
      tri: { v: 0.4, gate: 0.6, seq: fill(ch, '0:4 2-:4 0:4 2-:4', 3) },
      noi: { v: 0.1, seq: rep('r:4 h:4 r:4 h:2 h:2', 12) }
    };
  })();

  // FIELD - G major overworld march.
  (function () {
    var ch = ['G', 'G', 'C', 'D', 'Em', 'C', 'A', 'D7', 'G', 'Bm', 'C', 'G', 'Am', 'D', 'G', 'D'];
    T.field = {
      bpm: 132, spb: 4, loop: true,
      p1: { w: 'p50', v: 0.24, gate: 0.85, sus: 0.6, dtc: 0.2, vib: true, seq:
        '@2 G4:3 B4:1 D5:4 G5:4 D5:4 | B5:3 A5:1 G5:4 D5:8 | E5:3 G5:1 C6:4 B5:4 A5:4 | A5:6 F#5:2 D5:8 |' +
        ' G5:3 F#5:1 E5:4 B5:4 G5:4 | E6:6 D6:2 C6:4 G5:4 | C#6:3 B5:1 A5:4 E5:4 C#5:4 | D5:4 F#5:4 A5:4 C6:4 |' +
        ' @1 B5:6 A5:2 G5:4 B5:4 | D6:6 C#6:2 B5:4 F#5:4 | G5:3 A5:1 G5:4 E5:4 C5:4 | D5:6 G5:2 B5:8 |' +
        ' C6:3 B5:1 A5:4 E5:4 A5:4 | F#5:3 G5:1 A5:4 D5:4 F#5:4 | G5:4 D5:4 B4:4 D5:4 | A4:4 D5:4 F#5:4 A5:4' },
      p2: { w: 'p25', v: 0.14, gate: 0.55, sus: 0.4, dtc: 0.1, seq: fill(ch, 'r:2 1:2 r:2 2:2 r:2 1:2 r:2 3:2', 4) },
      tri: { v: 0.42, gate: 0.7, seq: fill(ch, '0:4 2-:4 0:4 2-:2 1-:2', 2) },
      noi: { v: 0.2, seq: rep('k:4 s:2 s:2 k:4 s:4 k:4 s:2 s:2 k:2 k:2 s:1 s:1 s:2', 7) + ' k:4 s:2 s:2 k:4 s:4 s:2 s:2 s:1 s:1 s:2 s:1 s:1 s:1 s:1 o:4' }
    };
  })();

  // WOODS - E minor (dorian colour), mysterious and light, with an echo voice.
  (function () {
    var ch = ['Em', 'D', 'Em', 'D', 'C', 'Bm', 'Am', 'B7', 'Em', 'G', 'Am', 'B7'];
    T.woods = {
      bpm: 100, spb: 4, loop: true,
      p1: { w: 'p12', v: 0.24, gate: 0.85, sus: 0.5, dtc: 0.3, vib: true, seq:
        'B4:4 r:2 E5:2 F#5:4 G5:4 | F#5:6 E5:2 D5:4 r:4 | B4:2 E5:2 G5:2 B5:2 A5:4 G5:4 | F#5:8 A5:8 |' +
        ' G5:4 E5:4 C5:4 E5:4 | F#5:6 D5:2 B4:8 | C5:2 E5:2 A5:4 G5:4 E5:4 | D#5:8 F#5:4 B5:4 |' +
        ' G5:6 F#5:2 E5:8 | D5:4 G5:4 B5:6 A5:2 | C6:4 B5:4 A5:4 E5:4 | D#5:4 F#5:4 A5:4 B5:4' },
      p2: { w: 'p12', v: 0.09, gate: 0.85, sus: 0.5, dtc: 0.3, echo: { of: 'p1', delay: 3 } },
      tri: { v: 0.38, gate: 0.9, seq: fill(ch, '0:6 2-:2 0:8', 2) },
      noi: { v: 0.09, seq: rep('h:2 r:2 h:1 h:1 r:2 h:2 r:2 h:2 h:2', 12) }
    };
  })();

  // HARBOR - A major sea shanty in 6/8 (step = eighth note).
  (function () {
    var chA = ['A', 'D', 'A', 'E', 'A', 'D', 'E', 'A'];
    var chB = ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'B', 'E'];
    var ch = chA.concat(chA, chB);
    var a1 = 'E5:2 A5:1 A5:2 B5:1 | C#6:2 B5:1 A5:2 F#5:1 | E5:2 C#5:1 E5:2 A5:1 | B5:3 G#5:3 |' +
             ' E5:2 A5:1 A5:2 B5:1 | C#6:2 D6:1 E6:2 C#6:1 |';
    T.harbor = {
      bpm: 104, spb: 3, loop: true,
      p1: { w: 'p50', v: 0.24, gate: 0.8, sus: 0.55, dtc: 0.18, vib: true, seq:
        '@2 ' + a1 + ' B5:2 G#5:1 E5:2 G#5:1 | A5:3 r:3 |' +
        ' @1 ' + a1 + ' B5:2 C#6:1 D6:2 B5:1 | A5:5 r:1 |' +
        ' @2 C#6:3 A5:2 C#6:1 | D6:3 F#5:3 | E6:2 C#6:1 A5:2 C#6:1 | B5:6 |' +
        ' A5:2 F#5:1 A5:2 C#6:1 | D6:2 E6:1 F#6:3 | D#6:2 C#6:1 B5:2 F#5:1 | G#5:2 B5:1 E5:3' },
      p2: { w: 'p25', v: 0.12, gate: 0.6, sus: 0.4, dtc: 0.08, seq: fill(ch, 'r:1 1:1 1:1 r:1 2:1 2:1', 4) },
      tri: { v: 0.42, gate: 0.7, seq: fill(ch, '0:2 2-:1 0:2 2-:1', 2) },
      noi: { v: 0.18, seq: rep('k:1 r:1 h:1 s:1 r:1 h:1', 23) + ' s:1 s:1 s:1 s:1 h:1 o:1' }
    };
  })();

  // SNOW - C major, sparse and crystalline, delayed echo on the second pulse.
  (function () {
    var ch = ['Cmaj7', 'Am7', 'Fmaj7', 'G', 'Cmaj7', 'Em', 'Fmaj7', 'Dm7', 'F', 'Gsus'];
    T.snow = {
      bpm: 76, spb: 4, loop: true,
      p1: { w: 'p12', v: 0.2, gate: 0.8, sus: 0.25, dtc: 0.25, seq:
        'E6:4 r:4 G6:2 E6:2 D6:4 | C6:8 r:4 A5:4 | C6:4 r:2 A5:2 F6:8 | E6:4 D6:4 B5:8 |' +
        ' G5:4 C6:4 E6:4 G6:4 | G6:8 r:4 E6:4 | F6:4 E6:4 C6:4 A5:4 | D6:8 r:4 F5:4 |' +
        ' A5:4 C6:4 F6:4 E6:4 | D6:12 r:4' },
      p2: { w: 'p12', v: 0.08, gate: 0.8, sus: 0.25, dtc: 0.25, echo: { of: 'p1', delay: 3 } },
      tri: { v: 0.36, gate: 0.95, seq: fill(ch, '0:8 3-:8', 2) },
      noi: { v: 0.06, seq: rep('h:8 r:6 h:2', 10) }
    };
  })();

  // CASTLE - D minor, dark and ominous.
  (function () {
    var ch = ['Dm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'Eb', 'A', 'Dm', 'Bb', 'Gm', 'A'];
    T.castle = {
      bpm: 84, spb: 4, loop: true,
      p1: { w: 'p50', v: 0.22, gate: 0.95, sus: 0.7, dtc: 0.4, vib: true, seq:
        'D5:8 F5:4 E5:4 | D5:4 C#5:4 D5:8 | F5:8 D5:4 Bb4:4 | A4:12 r:4 |' +
        ' G5:8 Bb5:4 A5:4 | F5:4 E5:4 D5:8 | G5:6 F5:2 Eb5:4 D5:4 | C#5:8 E5:4 A5:4 |' +
        ' A5:6 G5:2 F5:4 E5:4 | D5:4 F5:4 Bb5:8 | G5:4 F5:4 E5:4 D5:4 | C#5:4 E5:4 A4:8' },
      p2: { w: 'p25', v: 0.11, gate: 0.6, sus: 0.4, dtc: 0.1, seq: fill(ch, '0:2 2:2 0+:2 2:2 0:2 2:2 0+:2 1:2', 3) },
      tri: { v: 0.45, gate: 0.9, seq: fill(ch, '0:4 0:4 0-:4 0:4', 2) },
      noi: { v: 0.16, seq: rep('k:4 r:4 k:2 k:2 s:4', 11) + ' k:4 s:2 s:2 s:2 s:2 s:1 s:1 s:1 s:1' }
    };
  })();

  // BATTLE - A minor, energetic chess duel.
  (function () {
    var ch = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'Dm', 'Am', 'Dm', 'E', 'F', 'G', 'Am', 'E'];
    T.battle = {
      bpm: 150, spb: 4, loop: true,
      p1: { w: 'p25', v: 0.24, gate: 0.85, sus: 0.6, dtc: 0.15, vib: true, seq:
        '@1 A5:2 E5:2 A5:2 B5:2 C6:4 B5:2 A5:2 | E5:6 A4:2 C5:2 E5:2 A5:4 | C6:2 A5:2 F5:2 A5:2 C6:4 D6:2 C6:2 | B5:6 A5:2 G5:4 D5:4 |' +
        ' A5:2 E5:2 A5:2 B5:2 C6:4 B5:2 A5:2 | E6:6 D6:2 C6:2 B5:2 A5:4 | F5:2 A5:2 C6:2 F6:2 E6:4 C6:4 | B5:4 G#5:4 E5:4 G#5:4 |' +
        ' @2 D6:4 A5:2 F5:2 D5:4 F5:4 | E5:4 A5:2 C6:2 E6:8 | F6:4 E6:2 D6:2 A5:4 F5:4 | G#5:4 B5:4 E6:4 D6:4 |' +
        ' @1 C6:2 A5:2 C6:2 F6:2 E6:2 C6:2 A5:4 | D6:2 B5:2 D6:2 G6:2 F6:2 D6:2 B5:4 | C6:4 E6:4 A5:8 | G#5:2 A5:2 B5:2 C6:2 D6:2 E6:2 G#5:4' },
      p2: { w: 'p12', v: 0.12, gate: 0.6, sus: 0.3, dtc: 0.06, seq: fill(ch, rep('0:1 1:1 2:1 1:1', 2) + ' ' + rep('0+:1 2:1 1:1 2:1', 2), 4) },
      tri: { v: 0.42, gate: 0.6, seq: fill(ch, BASS_8THS, 2) },
      noi: { v: 0.2, seq: rep('k:2 h:2 s:2 h:2 k:2 k:2 s:2 h:2', 15) + ' s:1 s:1 s:2 s:1 s:1 s:2 s:1 s:1 s:1 s:1 s:2 o:2' }
    };
  })();

  // BOSS - C minor (harmonic), fast and intense.
  (function () {
    var ch = ['Cm', 'Cm', 'Db', 'Cm', 'Ab', 'Bb', 'G7', 'G7', 'Fm', 'Cm', 'Db', 'Cm', 'Ab', 'Bb', 'G7', 'G7'];
    T.boss = {
      bpm: 168, spb: 4, loop: true,
      p1: { w: 'p50', v: 0.22, gate: 0.85, sus: 0.6, dtc: 0.15, seq:
        '@2 C5:2 C5:2 Eb5:2 G5:2 C6:4 B5:2 C6:2 | D6:2 Eb6:2 D6:2 C6:2 G5:8 | Ab5:2 F5:2 Db5:2 F5:2 Ab5:4 Db6:4 | C6:6 B5:2 G5:8 |' +
        ' Eb6:4 C6:2 Ab5:2 Eb5:4 Ab5:4 | F6:4 D6:2 Bb5:2 F5:4 Bb5:4 | B5:2 C6:2 D6:2 F6:2 Eb6:4 D6:4 | B5:8 G5:4 D5:4 |' +
        ' @1 F5:2 Ab5:2 C6:2 F6:2 Eb6:4 C6:4 | G5:4 C6:2 Eb6:2 G6:8 | F6:4 Eb6:2 Db6:2 C6:4 Ab5:4 | G5:6 Eb5:2 C5:8 |' +
        ' C5:2 Eb5:2 Ab5:4 G5:4 Eb5:4 | D5:2 F5:2 Bb5:4 Ab5:4 F5:4 | G5:2 B5:2 D6:2 F6:2 Eb6:2 D6:2 C6:2 B5:2 | G5:2 G5:2 r:2 G5:2 B5:2 D6:2 F6:4' },
      p2: { w: 'p25', v: 0.11, gate: 0.55, sus: 0.3, dtc: 0.05, seq: fill(ch, rep('0:1 0+:1 2:1 0+:1', 4), 3) },
      tri: { v: 0.44, gate: 0.55, seq: fill(ch, rep('0:1 r:1', 4) + ' ' + rep('0+:1 r:1 0:1 r:1', 2), 2) },
      noi: { v: 0.21, seq: rep('k:2 h:1 h:1 s:2 h:2 k:2 k:2 s:2 h:1 s:1', 15) + ' s:1 s:1 s:1 s:1 s:2 s:2 s:1 s:1 s:1 s:1 k:2 o:2' }
    };
  })();

  // VICTORY - short C major fanfare, plays once.
  T.victory = {
    bpm: 132, spb: 4, loop: false,
    p1: { w: 'p50', v: 0.26, gate: 0.9, sus: 0.7, dtc: 0.3, vib: true, seq:
      'E5:2 G5:2 C6:4 r:2 A5:2 B5:2 C6:2 D6:6 B5:2 G5:4 C6:12 r:4' },
    p2: { w: 'p25', v: 0.16, gate: 0.9, sus: 0.6, dtc: 0.3, seq:
      'C5:2 E5:2 G5:4 r:2 F5:2 G5:2 A5:2 B5:6 G5:2 D5:4 E5:12 r:4' },
    tri: { v: 0.42, gate: 0.95, seq: 'C3:8 r:2 F3:6 G3:12 C3:12 r:4' },
    noi: { v: 0.2, seq: 's:2 s:2 k:4 r:2 s:2 s:2 s:2 k:6 s:2 s:4 k:4 o:8 r:4' }
  };

  // DEFEAT - short, sad A minor jingle, plays once.
  T.defeat = {
    bpm: 72, spb: 4, loop: false,
    p1: { w: 'p25', v: 0.22, gate: 0.95, sus: 0.6, dtc: 0.4, vib: true, seq: 'E5:4 D5:4 C5:4 B4:4 A4:6 G#4:2 A4:12 r:4' },
    p2: { w: 'p12', v: 0.13, gate: 0.95, sus: 0.6, dtc: 0.4, seq: 'C5:4 B4:4 A4:4 G#4:4 E4:6 D4:2 C4:12 r:4' },
    tri: { v: 0.4, gate: 0.95, seq: 'A2:8 F2:8 E2:8 A2:12 r:4' },
    noi: { v: 0.1, seq: 'r:24 k:4 r:12' }
  };

  // Compile tracks into a merged, time-sorted event list.
  var CHANNELS = ['p1', 'p2', 'tri', 'noi'];
  function compile(name, def) {
    var parsed = {}, total = 0;
    CHANNELS.forEach(function (c) {
      var cd = def[c];
      if (!cd || cd.echo) return;
      parsed[c] = parse(cd.seq.replace(/\|/g, ' '), cd.w || 'p50');
      total = Math.max(total, parsed[c].total);
    });
    CHANNELS.forEach(function (c) {
      var cd = def[c];
      if (!cd || !cd.echo) return;
      var src = parsed[cd.echo.of], d = cd.echo.delay;
      parsed[c] = {
        total: src.total,
        events: src.events.map(function (e) {
          var s = e.s + d;
          if (def.loop) s %= total; else if (s >= total) return null;
          return { s: s, len: e.len, midi: e.midi, drum: e.drum, w: cd.w || e.w };
        }).filter(Boolean)
      };
    });
    var all = [];
    CHANNELS.forEach(function (c) {
      if (!parsed[c]) return;
      parsed[c].events.forEach(function (e) { e.ch = c; all.push(e); });
    });
    all.sort(function (a, b) { return a.s - b.s; });
    var stepDur = 60 / def.bpm / def.spb;
    var totals = {};
    CHANNELS.forEach(function (c) { if (parsed[c]) totals[c] = parsed[c].total; });
    return { name: name, def: def, events: all, total: total, stepDur: stepDur,
      seconds: total * stepDur, loop: !!def.loop, totals: totals };
  }
  var TRACKS = {};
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
    r.waves = { p12: pulseWave(ctx, 0.125), p25: pulseWave(ctx, 0.25), p50: pulseWave(ctx, 0.5) };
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
    r.music.connect(r.master);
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

  function drum(r, kind, t, v, dest) {
    if (kind === 'k') {
      tone(r, { t: t, f: 170, f2: 45, slide: 0.09, dur: 0.1, w: 'tri', v: v * 2.2, rel: 0.03 }, dest);
      noise(r, { t: t, dur: 0.04, v: v * 0.5, lp: 900 }, dest);
    } else if (kind === 's') {
      noise(r, { t: t, dur: 0.13, v: v * 1.1, hp: 1100 }, dest);
      tone(r, { t: t, f: 210, f2: 150, dur: 0.04, w: 'tri', v: v * 0.9, rel: 0.02 }, dest);
    } else if (kind === 'h') {
      noise(r, { t: t, dur: 0.035, v: v * 0.55, hp: 7000, metal: true, rate: 1.7 }, dest);
    } else if (kind === 'o') {
      noise(r, { t: t, dur: 0.18, v: v * 0.5, hp: 6000 }, dest);
    }
  }

  function playEvent(r, track, e, t, dest) {
    var cd = track.def[e.ch], dur = e.len * track.stepDur;
    if (e.ch === 'noi') { drum(r, e.drum, t, cd.v, dest); return; }
    if (e.ch === 'tri') {
      tone(r, { t: t, midi: e.midi, dur: dur * (cd.gate || 0.9), w: 'tri', v: cd.v, rel: 0.015 }, dest);
      return;
    }
    tone(r, { t: t, midi: e.midi, dur: dur * (cd.gate || 0.9), w: e.w, v: cd.v,
      sus: cd.sus, dtc: cd.dtc, rel: 0.04, vib: cd.vib }, dest);
  }

  // A running track: events are scheduled up to `until` seconds of AudioContext time.
  function Player(r, track, startTime, dest) {
    this.r = r; this.track = track; this.start = startTime; this.dest = dest;
    this.i = 0; this.k = 0; this.done = false;
  }
  Player.prototype.timeOf = function () {
    var tr = this.track;
    return this.start + (this.k * tr.total + tr.events[this.i].s) * tr.stepDur;
  };
  Player.prototype.schedule = function (until, now) {
    var tr = this.track;
    if (this.done || !tr.events.length) return;
    // If we fell behind (throttled timers etc.), slide the timeline forward instead of bursting notes.
    if (now !== undefined) {
      var late = now - this.timeOf();
      if (late > 0.02) this.start += late + 0.05;
    }
    var guard = 0;
    while (!this.done && this.timeOf() < until && guard++ < 50000) {
      playEvent(this.r, tr, tr.events[this.i], this.timeOf(), this.dest);
      this.i++;
      if (this.i >= tr.events.length) {
        if (tr.loop) { this.i = 0; this.k++; } else this.done = true;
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
  var muted = false, volume = 0.7;

  try { muted = localStorage.getItem('cq-muted') === '1'; } catch (e) { /* storage unavailable */ }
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
  }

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
    current = { name: wanted, bus: bus, player: new Player(rig, TRACKS[wanted], startAt, bus) };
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
      return tr ? { seconds: tr.seconds, steps: tr.total, totals: tr.totals, loop: tr.loop, events: tr.events.length } : null;
    },
    _state: function () {
      return { ctx: ctx ? ctx.state : 'none', track: current ? current.name : null, wanted: wanted,
        activeVoices: activeVoices, timer: !!timer, muted: muted, volume: volume };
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
        new Player(r, TRACKS[name], 0.01, bus).schedule(seconds);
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

  globalThis.AUDIO = AUDIO;
})();
