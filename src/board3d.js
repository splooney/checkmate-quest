/* Checkmate Quest: N64-style 3D battle board (three.js).
 * It mirrors the battle state that game.js keeps in `B` (pieces, highlights, animations, tricks, gimmicks)
 * and draws it as a low-poly diorama. Input still goes through game.js: canvasPt() turns a tap on the 3D view
 * into the same 2D board coordinates the flat board uses, so all chess / trick logic is shared.
 * If WebGL or three.js is missing, game.js keeps the flat 2D board. */
(function () {
  'use strict';
  const BS = 136, SQ = 16, OFF = 4;
  let T = null, renderer = null, scene = null, cam = null, wrap = null, cv = null, ro = null;
  let B = null, themeKey = 'village', running = false, raf = 0, t0 = 0, lastFen = '', pieceGroups = [], mover = null, moverKey = '';
  let geo = null, mats = null, overlays = [], ovI = 0, parts = [], lockObjs = [], fogObjs = [], propsGroup = null, boardGroup = null;
  let shakeT = 0, introT = 0, raycaster = null, plane = null;
  const ok = () => !!(window.THREE && T);

  // ---------- geometry ----------
  const V2 = (r, y) => new T.Vector2(r, y);
  const BASE = [[0, 0], [.36, 0], [.37, .05], [.33, .09], [.27, .12]];
  function lathe(pts, seg = 12) { return new T.LatheGeometry(pts.map(([r, y]) => V2(Math.max(r, 0.0001), y)), seg); }
  function buildGeo() {
    const g = {};
    g.pawn = lathe(BASE.concat([[.15, .16], [.11, .36], [.2, .4], [.2, .43], [.11, .46], [0, .47]]));
    g.pawnHead = new T.SphereGeometry(.15, 10, 8);
    g.rook = lathe(BASE.concat([[.24, .16], [.2, .52], [.28, .56], [.28, .72], [.18, .72], [.18, .66], [0, .66]]));
    g.merlon = new T.BoxGeometry(.11, .12, .11);
    g.bishop = lathe(BASE.concat([[.15, .16], [.11, .46], [.21, .5], [.12, .54], [0, .54]]));
    g.mitre = lathe([[0, .52], [.15, .56], [.18, .66], [.13, .78], [.05, .86], [0, .88]], 10);
    g.ball = new T.SphereGeometry(.055, 8, 6);
    g.queen = lathe(BASE.concat([[.17, .16], [.11, .58], [.23, .62], [.14, .66], [.21, .8], [.25, .86], [.16, .86], [0, .84]]));
    g.king = lathe(BASE.concat([[.18, .16], [.12, .62], [.24, .66], [.15, .7], [.22, .86], [.14, .88], [0, .88]]));
    g.crossV = new T.BoxGeometry(.075, .28, .075); g.crossH = new T.BoxGeometry(.22, .075, .075);
    g.knightBase = lathe(BASE.concat([[.25, .16], [.22, .2], [0, .2]]));
    const s = new T.Shape(), hp = [[-.2, .16], [.2, .16], [.17, .3], [.1, .42], [.3, .52], [.35, .6], [.28, .7], [.13, .79], [.06, .93], [-.02, .84], [-.15, .72], [-.22, .52], [-.21, .3]];
    s.moveTo(hp[0][0], hp[0][1]); for (const [x, y] of hp.slice(1)) s.lineTo(x, y);
    g.knightHead = new T.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 });
    g.knightHead.translate(0, 0, -.1);
    g.eye = new T.BoxGeometry(.06, .06, .3); g.mane = new T.BoxGeometry(.08, .42, .14);
    g.blob = new T.CircleGeometry(.38, 14);
    g.square = new T.BoxGeometry(1, .2, 1);
    g.ov = new T.PlaneGeometry(1, 1);
    g.dot = new T.CircleGeometry(.14, 12);
    g.ring = new T.RingGeometry(.36, .47, 16);
    g.shard = new T.TetrahedronGeometry(.1);
    g.conf = new T.PlaneGeometry(.22, .13);
    g.ice = new T.BoxGeometry(.82, 1.02, .82); g.iceEdges = new T.EdgesGeometry(g.ice);
    g.vine = new T.TorusGeometry(.3, .045, 6, 14);
    g.leaf = new T.BoxGeometry(.1, .03, .07);
    return g;
  }
  function buildMats() {
    const ph = (c, o = {}) => new T.MeshPhongMaterial(Object.assign({ color: c, shininess: 40, specular: 0x333333 }, o));
    return {
      w: ph(0xe9d3a0, { specular: 0x554422 }), wD: ph(0xb89a64), b: ph(0x2b2d4c, { specular: 0x5566aa, shininess: 60 }), bD: ph(0x1a1b30),
      eyeW: new T.MeshLambertMaterial({ color: 0x2a2018 }), eyeB: new T.MeshLambertMaterial({ color: 0xbfd0ff }),
      blob: new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .32, depthWrite: false }),
      ice: ph(0x7cc8ff, { transparent: true, opacity: .55, shininess: 120, specular: 0xffffff, emissive: 0x18406a, depthWrite: false }), iceEdge: new T.LineBasicMaterial({ color: 0xe8f8ff }),
      vine: new T.MeshLambertMaterial({ color: 0x2f7a22 }), leaf: new T.MeshLambertMaterial({ color: 0x6fc23a }), thorn: new T.MeshLambertMaterial({ color: 0xe0406a })
    };
  }
  function pieceMesh(key, ghost) {
    const c = key[0], t = key[1], g = geo, grp = new T.Group();
    let m = c === 'w' ? mats.w : mats.b;
    if (ghost) m = m.clone(), m.transparent = true, m.opacity = .45, m.depthWrite = false;
    const add = (geom, x = 0, y = 0, z = 0, mm = m) => { const me = new T.Mesh(geom, mm); me.position.set(x, y, z); grp.add(me); return me; };
    if (t === 'p') { add(g.pawn); add(g.pawnHead, 0, .58, 0); }
    else if (t === 'r') { add(g.rook); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add(g.merlon, Math.cos(a) * .2, .77, Math.sin(a) * .2); } }
    else if (t === 'b') { add(g.bishop); add(g.mitre); add(g.ball, 0, .92, 0); }
    else if (t === 'q') { add(g.queen); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(g.ball, Math.cos(a) * .2, .88, Math.sin(a) * .2); } add(g.ball, 0, .95, 0).scale.setScalar(1.4); }
    else if (t === 'k') { add(g.king); add(g.crossV, 0, 1.02, 0); add(g.crossH, 0, 1.04, 0); }
    else if (t === 'n') {
      add(g.knightBase);
      const h = add(g.knightHead); h.rotation.y = c === 'w' ? .55 : Math.PI - .55;
      const e = new T.Mesh(g.eye, c === 'w' ? mats.eyeW : mats.eyeB); e.position.set(.13, .67, 0); h.add(e);
      const mane = new T.Mesh(g.mane, c === 'w' ? mats.wD : mats.bD); mane.position.set(-.17, .6, 0); mane.rotation.z = -.5; h.add(mane);
    }
    if (!ghost) { const s = new T.Mesh(g.blob, mats.blob); s.rotation.x = -Math.PI / 2; s.position.y = .006; grp.add(s); }
    grp.scale.setScalar(.92);
    return grp;
  }

  // ---------- coordinates ----------
  const sqXZ = (sq) => [sq.charCodeAt(0) - 97 - 3.5, 3.5 - (+sq[1] - 1)];
  const TOP = .2;
  function from2D(x, y) { // 2D board pixels -> world x,z
    const u = (x - OFF) / SQ, v = (y - OFF) / SQ;
    const F = B.flip ? 8 - u : u, R = B.flip ? v : 8 - v;
    return [F - 4, 4 - R];
  }
  function to2D(wx, wz) {
    const F = wx + 4, R = 4 - wz, u = B.flip ? 8 - F : F, v = B.flip ? R : 8 - R;
    return [OFF + u * SQ, OFF + v * SQ];
  }

  // ---------- scene ----------
  const THEMES = {
    village: { sky: 0x9fd4ff, fog: 0xbfe2ff, ground: 0x5a9a3a, sun: 0xfff0d0, amb: .85 },
    woods: { sky: 0x7fb59a, fog: 0x8fbf9f, ground: 0x3f7a2e, sun: 0xf0ffd0, amb: .75 },
    harbor: { sky: 0x8fc8ee, fog: 0xa8d6f2, ground: 0xd9c48a, sun: 0xfff2d8, amb: .85 },
    snow: { sky: 0xcfe0f4, fog: 0xdde9f8, ground: 0xeef4fc, sun: 0xffffff, amb: .95 },
    castle: { sky: 0x1a0f26, fog: 0x24132e, ground: 0x4a3058, sun: 0xffc890, amb: .8 },
    riddle: { sky: 0xa7b89a, fog: 0xb8c6ac, ground: 0x6f7a5a, sun: 0xfff6e0, amb: .8 }
  };
  const col = (h) => new T.Color(h);
  function buildBoard(theme) {
    const [L, D, F] = theme, g = new T.Group();
    const mL = new T.MeshLambertMaterial({ color: col(L) }), mD = new T.MeshLambertMaterial({ color: col(D) });
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const m = new T.Mesh(geo.square, (f + r) % 2 ? mL : mD); m.position.set(f - 3.5, TOP - .1, 3.5 - r); g.add(m);
    }
    const fc = col(F), frame = new T.Mesh(new T.BoxGeometry(9, .3, 9), new T.MeshLambertMaterial({ color: fc })); frame.position.y = .03; g.add(frame);
    const ped = new T.Mesh(new T.BoxGeometry(9.8, .7, 9.8), new T.MeshLambertMaterial({ color: fc.clone().multiplyScalar(.6) })); ped.position.y = -.4; g.add(ped);
    // file / rank letters on the frame
    const label = (txt, x, z) => {
      const c = document.createElement('canvas'); c.width = c.height = 32; const x2 = c.getContext('2d');
      x2.fillStyle = '#f4ead0'; x2.font = 'bold 22px monospace'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(txt, 16, 17);
      const tex = new T.CanvasTexture(c); tex.magFilter = T.LinearFilter;
      const m = new T.Mesh(new T.PlaneGeometry(.36, .36), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, .185, z); if (B.flip) m.rotation.z = Math.PI; g.add(m);
    };
    for (let i = 0; i < 8; i++) { label('abcdefgh'[i], i - 3.5, B.flip ? -4.25 : 4.25); label(String(i + 1), B.flip ? 4.25 : -4.25, 3.5 - i); }
    return g;
  }
  function buildProps(key) {
    const g = new T.Group(), th = THEMES[key] || THEMES.village, rnd = mulberry(key.length * 977 + 13);
    const ground = new T.Mesh(new T.CircleGeometry(40, 24), new T.MeshLambertMaterial({ color: th.ground })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.75; g.add(ground);
    const lam = (c, o) => new T.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
    const trunk = lam(0x6a4426), leaves = lam(key === 'woods' ? 0x2f6a2a : 0x3f8f34), leaves2 = lam(0x5aaa40), snowM = lam(0xffffff), stone = lam(0x8a8a90), dark = lam(0x3a2a4a);
    const tree = (x, z, s) => { const t = new T.Mesh(new T.CylinderGeometry(.18 * s, .25 * s, 1.2 * s, 6), trunk); t.position.set(x, -.15 + .6 * s, z); g.add(t);
      const c = new T.Mesh(new T.IcosahedronGeometry(1 * s, 0), rnd() < .5 ? leaves : leaves2); c.position.set(x, -.15 + 1.6 * s, z); c.rotation.y = rnd() * 3; g.add(c); };
    const pine = (x, z, s, snowy) => { const t = new T.Mesh(new T.CylinderGeometry(.15 * s, .2 * s, .6 * s, 5), trunk); t.position.set(x, -.45 + .3 * s, z); g.add(t);
      for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.ConeGeometry((1 - i * .25) * s, 1.1 * s, 7), snowy && i === 2 ? snowM : snowy ? lam(0x2f6a5a) : leaves); c.position.set(x, -.2 + (.7 + i * .55) * s, z); g.add(c); } };
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rnd() * .3, r = 8.5 + rnd() * 5, x = Math.cos(a) * r, z = Math.sin(a) * r, s = .8 + rnd() * .7;
      if (key === 'village') tree(x, z, s);
      else if (key === 'woods') pine(x, z, s * 1.3, false);
      else if (key === 'snow') { if (rnd() < .75) pine(x, z, s * 1.2, true); else { const m = new T.Mesh(new T.SphereGeometry(.9 * s, 8, 5), snowM); m.position.set(x, -.75, z); m.scale.y = .5; g.add(m); } }
      else if (key === 'harbor') { if (z > 2 || rnd() < .4) { const p = new T.Mesh(new T.CylinderGeometry(.18, .2, 1.6, 6), trunk); p.position.set(x, 0, z); g.add(p); } else { const b = new T.Mesh(new T.CylinderGeometry(.4, .4, .8, 8), lam(0x8a5a30)); b.position.set(x, -.35, z); g.add(b); } }
      else if (key === 'castle') { const p = new T.Mesh(new T.CylinderGeometry(.45, .55, 4.5, 8), dark); p.position.set(x, 1.5, z); g.add(p); if (i % 4 === 0) { const l = new T.PointLight(0xff8a3c, 1.2, 9); l.position.set(x * .8, 1.6, z * .8); g.add(l); const f = new T.Mesh(new T.SphereGeometry(.16, 6, 4), new T.MeshBasicMaterial({ color: 0xffb040 })); f.position.copy(l.position); g.add(f); } }
      else { const st = new T.Mesh(new T.BoxGeometry(.7 * s, 1.8 * s, .5 * s), stone); st.position.set(x, .1, z); st.rotation.y = rnd() * 3; g.add(st); }
    }
    if (key === 'harbor') { const w = new T.Mesh(new T.PlaneGeometry(80, 30), lam(0x2f78b8)); w.rotation.x = -Math.PI / 2; w.position.set(0, -.72, -22); g.add(w); }
    if (key === 'castle') for (const [x, z] of [[-7, -6], [7, -6], [-7, 6], [7, 6]]) { const l = new T.Mesh(new T.CircleGeometry(1.6, 10), new T.MeshBasicMaterial({ color: 0xff6a20 })); l.rotation.x = -Math.PI / 2; l.position.set(x, -.73, z); g.add(l); }
    return g;
  }
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- overlays (highlights) ----------
  function ov(sq, color, opacity, kind, y) {
    let o = overlays[ovI];
    if (!o) { o = new T.Mesh(geo.ov, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })); o.rotation.x = -Math.PI / 2; scene.add(o); overlays[ovI] = o; }
    ovI++;
    o.geometry = kind === 'dot' ? geo.dot : kind === 'ring' ? geo.ring : geo.ov;
    o.material.color.set(color); o.material.opacity = opacity; o.visible = true;
    const [x, z] = sqXZ(sq); o.position.set(x, TOP + (y || .004), z); o.scale.setScalar(kind ? 1 : .98);
    return o;
  }

  // ---------- particles ----------
  function burst(sq, colors, n, o = {}) {
    if (!running) return;
    const [x, z] = sqXZ(sq);
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(geo.shard, new T.MeshLambertMaterial({ color: colors[i % colors.length], transparent: true }));
      const a = Math.random() * Math.PI * 2, v = (o.speed || 1.2) * (.025 + Math.random() * .035);
      m.position.set(x, TOP + .35, z); scene.add(m);
      parts.push({ m, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: .04 + (o.up || .6) * .05 * Math.random() + .02, g: o.g == null ? .0035 : o.g * .03, life: (o.life || 26) + Math.random() * 14, spin: Math.random() * .3 });
    }
  }
  function confetti() {
    if (!running) return;
    const cols = [0xffd23c, 0xff5f7a, 0x5fd3ff, 0x7dff6a, 0xffffff, 0xc58cff];
    for (let i = 0; i < 90; i++) {
      const m = new T.Mesh(geo.conf, new T.MeshBasicMaterial({ color: cols[i % cols.length], side: T.DoubleSide, transparent: true }));
      m.position.set((Math.random() - .5) * 9, 4 + Math.random() * 4, (Math.random() - .5) * 9); scene.add(m);
      parts.push({ m, vx: (Math.random() - .5) * .01, vz: (Math.random() - .5) * .01, vy: -.02 - Math.random() * .02, g: 0, life: 200 + Math.random() * 80, spin: .1 + Math.random() * .2, conf: 1 });
    }
  }
  function stepParts() {
    parts = parts.filter((p) => {
      p.life--; p.vy -= p.g; p.m.position.x += p.vx; p.m.position.y += p.vy; p.m.position.z += p.vz;
      p.m.rotation.x += p.spin; p.m.rotation.y += p.spin * .7;
      if (p.conf) p.m.position.x += Math.sin(p.life / 9) * .01;
      if (!p.conf && p.m.position.y < TOP + .05) { p.m.position.y = TOP + .05; p.vy *= -.35; p.vx *= .7; p.vz *= .7; }
      p.m.material.opacity = Math.min(1, p.life / 14);
      if (p.life <= 0 || p.m.position.y < -2) { scene.remove(p.m); p.m.material.dispose(); return false; }
      return true;
    });
  }

  // ---------- pieces ----------
  function syncPieces(now) {
    const fen = B.game.fen();
    if (fen !== lastFen) {
      for (const p of pieceGroups) scene.remove(p.g);
      pieceGroups = [];
      const board = B.game.board();
      for (let i = 0; i < 64; i++) {
        const p = board[i]; if (!p) continue;
        const sq = 'abcdefgh'[i % 8] + (8 - (i >> 3)), g = pieceMesh(p.color + p.type), [x, z] = sqXZ(sq);
        g.position.set(x, TOP, z); scene.add(g); pieceGroups.push({ sq, g, key: p.color + p.type });
      }
      lastFen = fen;
    }
    const hideTo = B.anim ? B.anim.to : null, hideFrom = B.drag && B.drag.moved ? B.drag.from : null;
    for (const p of pieceGroups) {
      p.g.visible = p.sq !== hideTo && p.sq !== hideFrom;
      const lift = B.sel === p.sq && !B.drag ? .1 + Math.sin(now / 160) * .04 : 0;
      p.g.position.y = TOP + lift;
    }
    // moving piece: hop between squares, or follow the finger while dragging
    let mk = '', pos = null;
    if (B.anim) {
      const a = B.anim, t = Math.min(1, (performance.now() - a.t0) / a.dur), e = t * (2 - t);
      const [x0, z0] = sqXZ(a.from), [x1, z1] = sqXZ(a.to), d = Math.hypot(x1 - x0, z1 - z0);
      mk = a.piece; pos = [x0 + (x1 - x0) * e, TOP + Math.sin(Math.PI * t) * Math.min(1.2, .3 + d * .18), z0 + (z1 - z0) * e];
    } else if (B.drag && B.drag.moved) { const [x, z] = from2D(B.drag.x, B.drag.y); mk = B.drag.piece; pos = [x, TOP + .45, z]; }
    if (mk) {
      if (moverKey !== mk) { if (mover) scene.remove(mover); mover = pieceMesh(mk); scene.add(mover); moverKey = mk; }
      mover.visible = true; mover.position.set(pos[0], pos[1], pos[2]);
    } else if (mover) mover.visible = false;
  }

  // ---------- gimmicks ----------
  function syncGimmicks(now) {
    for (const o of lockObjs) scene.remove(o); lockObjs = [];
    const G = B.gim; if (!G) return;
    for (const l of G.locks) {
      const [x, z] = sqXZ(l.sq), grp = new T.Group(); grp.position.set(x, TOP, z);
      if (l.look === 'ice') { const c = new T.Mesh(geo.ice, mats.ice); c.position.y = .51; c.rotation.y = .12; c.add(new T.LineSegments(geo.iceEdges, mats.iceEdge)); grp.add(c); }
      else {
        for (let i = 0; i < 3; i++) { const v = new T.Mesh(geo.vine, mats.vine); v.rotation.x = Math.PI / 2 + Math.sin(i * 2.1) * .35; v.rotation.y = i * .9; v.position.y = .18 + i * .24; grp.add(v); }
        for (let i = 0; i < 6; i++) { const lf = new T.Mesh(geo.leaf, i % 3 ? mats.leaf : mats.thorn); const a = i * 1.05 + now / 900; lf.position.set(Math.cos(a) * .32, .15 + (i % 3) * .26, Math.sin(a) * .32); lf.rotation.y = -a; grp.add(lf); }
      }
      // turn counter
      const c = document.createElement('canvas'); c.width = c.height = 32; const x2 = c.getContext('2d');
      x2.fillStyle = '#000'; x2.beginPath(); x2.arc(16, 16, 14, 0, 7); x2.fill(); x2.fillStyle = '#fff'; x2.font = 'bold 20px monospace'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(String(Math.max(1, l.turns - 1)), 16, 17);
      const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); sp.scale.setScalar(.34); sp.position.set(.3, 1.2, 0); grp.add(sp);
      scene.add(grp); lockObjs.push(grp);
    }
    const want = G.fog > 0;
    if (want && !fogObjs.length) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x2 = c.getContext('2d'), gr = x2.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, 'rgba(235,228,248,.95)'); gr.addColorStop(1, 'rgba(235,228,248,0)'); x2.fillStyle = gr; x2.fillRect(0, 0, 64, 64);
      const tex = new T.CanvasTexture(c);
      for (let i = 0; i < 26; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, opacity: .95, depthWrite: false })); sp.scale.set(3.8, 2.6, 1); sp.userData.ph = i; scene.add(sp); fogObjs.push(sp); }
    } else if (!want && fogObjs.length) { for (const f of fogObjs) scene.remove(f); fogObjs = []; }
    const side = B.pc === 'w' ? -1 : 1; // the opponent's half
    for (const f of fogObjs) { const i = f.userData.ph; f.position.set(((i * 1.7 + now / 2500) % 10) - 5, .5 + (i % 3) * .35, side * (.6 + (i * 1.37) % 3.6)); }
  }

  // ---------- camera ----------
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  function placeCamera(now) {
    const it = Math.min(1, (now - introT) / 1500), e = easeOut(it);
    const base = B.flip ? Math.PI : 0;
    const fit = Math.max(1, 1.02 / cam.aspect); // keep the whole board in view on narrow screens
    const az = base + (1 - e) * 2.2 + Math.sin(now / 3200) * .035, el = (68 - 14 * e) * Math.PI / 180, r = (24 - 8.6 * e) * fit;
    const tx = 0, ty = -.3, tz = .45 * (B.flip ? -1 : 1);
    cam.position.set(tx + Math.sin(az) * Math.cos(el) * r, ty + Math.sin(el) * r, tz + Math.cos(az) * Math.cos(el) * r);
    if (shakeT > 0) { cam.position.x += (Math.random() - .5) * shakeT * .5; cam.position.y += (Math.random() - .5) * shakeT * .3; shakeT *= .86; if (shakeT < .02) shakeT = 0; }
    cam.lookAt(tx, ty, tz);
  }

  // ---------- frame ----------
  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!B || !window.__cq || window.__cq.battle !== B) return;
    const now = performance.now();
    ovI = 0;
    const g = B.game;
    if (B.last) { ov(B.last.from, 0xffdc3c, .38); ov(B.last.to, 0xffdc3c, .5); }
    if (B.sel) ov(B.sel, 0x5ac8ff, .55);
    if (g.inCheck()) { const k = g.kingSquare(g.turn()); ov(k, 0xe82828, .55 + Math.sin(now / 120) * .25); }
    if (B.hint) for (const s of [B.hint.from, B.hint.to]) ov(s, 0x3cf0ff, .3 + .3 * Math.abs(Math.sin(now / 250)), 'ring', .01);
    if (B.flash) ov(B.flash.sq, 0xffffff, Math.min(.8, B.flash.n / 10 * .8), null, .02);
    for (const m of B.targets) ov(m.to, m.flags.capture ? 0xe8453c : 0x14203c, m.flags.capture ? .75 : .5, m.flags.capture ? 'ring' : 'dot', .01);
    if (B.trick) {
      const sqs = B.trick.stage === 'pick' ? [...new Set(B.trick.cands.map((c) => c.from))] : B.trick.cands.map((c) => c.sq);
      for (const q of sqs) ov(q, 0xff5fd2, .3 + .3 * Math.abs(Math.sin(now / 200)), null, .015);
      if (B.trick.from) ov(B.trick.from, 0xff5fd2, .45, null, .02);
    }
    for (let i = ovI; i < overlays.length; i++) overlays[i].visible = false;
    // trick ghosts
    const gk = B.trick && B.trick.ghost ? B.trick.ghost + B.trick.cands.map((c) => c.sq).join() : '';
    if (gk !== (frame.gk || '')) { for (const o of frame.ghosts || []) scene.remove(o); frame.ghosts = []; frame.gk = gk;
      if (gk) for (const c of B.trick.cands) { const m = pieceMesh(B.trick.ghost, true), [x, z] = sqXZ(c.sq); m.position.set(x, TOP, z); scene.add(m); frame.ghosts.push(m); } }
    syncPieces(now); syncGimmicks(now); stepParts(); placeCamera(now);
    renderer.render(scene, cam);
  }

  // ---------- public ----------
  function size() {
    if (!renderer || !wrap) return;
    const w = wrap.clientWidth || 300, h = wrap.clientHeight || 300;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * .55); // a soft, low-res N64 image
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  const Board3D = {
    get active() { return running; },
    supported() {
      if (!window.THREE) return false;
      try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
    },
    start(b, key) {
      if (!this.supported()) return false;
      T = window.THREE; B = b; themeKey = key in THEMES ? key : 'village';
      try {
        if (!renderer) {
          wrap = document.querySelector('.bt-board');
          cv = document.getElementById('board3d');
          renderer = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'low-power' });
          geo = buildGeo(); mats = buildMats(); raycaster = new T.Raycaster(); plane = new T.Plane(new T.Vector3(0, 1, 0), -TOP);
          cam = new T.PerspectiveCamera(38, 1, .1, 140);
          ro = new ResizeObserver(size); ro.observe(wrap);
        }
        scene = new T.Scene(); overlays = []; parts = []; lockObjs = []; fogObjs = []; pieceGroups = []; mover = null; moverKey = ''; lastFen = ''; frame.gk = ''; frame.ghosts = [];
        const th = THEMES[themeKey];
        scene.background = col(th.sky); scene.fog = new T.Fog(th.fog, 16, 42);
        scene.add(new T.HemisphereLight(th.sky, th.ground, th.amb));
        const sun = new T.DirectionalLight(th.sun, themeKey === 'castle' ? .75 : .85); sun.position.set(-5, 10, 6); scene.add(sun);
        boardGroup = buildBoard(B.theme); scene.add(boardGroup);
        propsGroup = buildProps(themeKey); scene.add(propsGroup);
        cv.classList.remove('hide'); size();
        introT = performance.now(); running = true; cancelAnimationFrame(raf); frame();
        return true;
      } catch (e) { console.error(e); this.stop(); return false; }
    },
    stop() { running = false; cancelAnimationFrame(raf); if (cv) cv.classList.add('hide'); for (const p of parts) p.m.material.dispose(); parts = []; scene = null; },
    // tap on the 3D view -> 2D board coordinates used by game.js
    canvasPt(e) {
      const r = cv.getBoundingClientRect();
      const ndc = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, cam); const hit = new T.Vector3();
      if (!raycaster.ray.intersectPlane(plane, hit)) return [-99, -99];
      return to2D(hit.x, hit.z);
    },
    // client coordinates of a square's centre (tests)
    sqClient(sq) { const [x, z] = sqXZ(sq), v = new T.Vector3(x, TOP, z).project(cam), r = cv.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
    burst, confetti,
    shake() { shakeT = 1; }
  };
  window.Board3D = Board3D;
})();
