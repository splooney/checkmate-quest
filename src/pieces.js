/* Checkmate Quest: smooth, high-resolution chess pieces (original vector drawings) for the flat battle board.
 * Each piece is an SVG in a 100x100 box, standing on y=90. PIECES.img(k) gives a preloaded Image, PIECES.url(k) its data URL. */
(function () {
  'use strict';
  const BASE = (x, w) => `<rect x="${x}" y="79" width="${w}" height="11" rx="5"/>`;
  const FLARE = 'M33 65 C33 72,27 76,22 80 L78 80 C73 76,67 72,67 65 Z';
  const SHAPES = {
    p: { body: [BASE(18, 64), '<path d="M37 52 C35 62,31 70,26 80 L74 80 C69 70,65 62,63 52 Z"/>', '<ellipse cx="50" cy="51" rx="17" ry="5.5"/>', '<circle cx="50" cy="32" r="15"/>'], detail: '' },
    r: { body: [BASE(16, 68), '<rect x="22" y="71" width="56" height="9" rx="3"/>', '<path d="M30 72 L33 38 L67 38 L70 72 Z"/>', '<rect x="26" y="31" width="48" height="8" rx="2"/>', '<path d="M26 33 V13 H36 V20 H45 V13 H55 V20 H64 V13 H74 V33 Z"/>'],
      detail: '<path d="M32 64 H68 M34 45 H66"/>' },
    b: { body: [BASE(18, 64), `<path d="${FLARE}"/>`, '<ellipse cx="50" cy="64" rx="18" ry="5.5"/>', '<path d="M50 19 C33 32,29 48,37 60 L63 60 C71 48,67 32,50 19 Z"/>', '<circle cx="50" cy="13" r="6"/>'],
      detail: '<path d="M58 31 L47 46 M40 55 H60"/>' },
    n: { body: [BASE(18, 64), '<path d="M30 80 C29 68,38 60,46 52 C40 52,33 56,28 60 C21 65,13 58,16 51 C18 44,26 38,33 31 L35 15 L43 23 L50 14 L53 25 C71 30,81 47,77 80 Z"/>'],
      detail: '<path d="M56 28 C67 36,71 50,70 72"/>', dots: [[37, 36, 3.2], [21, 53, 2.2]] },
    q: { body: [BASE(16, 68), `<path d="${FLARE}"/>`, '<ellipse cx="50" cy="66" rx="20" ry="5.5"/>', '<path d="M30 66 L18 30 L32 50 L34 22 L44 48 L50 18 L56 48 L66 22 L68 50 L82 30 L70 66 Z"/>',
      '<circle cx="18" cy="28" r="5.5"/>', '<circle cx="34" cy="20" r="5.5"/>', '<circle cx="50" cy="14" r="5.5"/>', '<circle cx="66" cy="20" r="5.5"/>', '<circle cx="82" cy="28" r="5.5"/>'],
      detail: '<path d="M28 58 Q50 53 72 58"/>' },
    k: { body: [BASE(16, 68), `<path d="${FLARE}"/>`, '<ellipse cx="50" cy="66" rx="21" ry="5.5"/>', '<path d="M29 66 C16 52,20 34,34 34 C42 34,47 40,50 46 C53 40,58 34,66 34 C80 34,84 52,71 66 Z"/>',
      '<path d="M50 46 C44 38,44 30,50 25 C56 30,56 38,50 46 Z"/>', '<path d="M47 26 V18 H41 V12 H47 V5 H53 V12 H59 V18 H53 V26 Z"/>'],
      detail: '<path d="M30 58 Q50 53 70 58"/>' }
  };
  const COL = {
    w: { a: '#ffffff', b: '#d6cdb9', line: '#3a3633', det: '#3a3633' },
    b: { a: '#6f6a65', b: '#302d2b', line: '#141312', det: '#c9c2b8' }
  };
  function svg(k) {
    const c = COL[k[0]], s = SHAPES[k[1]], id = 'g' + k;
    const dots = (s.dots || []).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.det}" stroke="none"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100">` +
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${c.a}"/><stop offset="1" stop-color="${c.b}"/></linearGradient></defs>` +
      `<g fill="url(#${id})" stroke="${c.line}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">${s.body.join('')}</g>` +
      `<g fill="none" stroke="${c.det}" stroke-width="2.4" stroke-linecap="round">${s.detail}</g>${dots}</svg>`;
  }
  const urls = {}, imgs = {};
  let onload = null, pending = 0;
  for (const c of 'wb') for (const t of 'pnbrqk') {
    const k = c + t; urls[k] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(k));
    const im = new Image(); pending++; im.onload = () => { if (--pending === 0 && onload) onload(); }; im.src = urls[k]; imgs[k] = im;
  }
  window.PIECES = {
    img: (k) => imgs[k], url: (k) => urls[k], svg,
    get ready() { return pending === 0; },
    whenReady(fn) { if (pending === 0) fn(); else onload = fn; }
  };
})();
