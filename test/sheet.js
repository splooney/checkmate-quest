// Renders a labelled contact sheet of every asset in src/sprites.js.
// Usage: node test/sheet.js   -> test/sheet.png (+ test/sheet_<section>.png)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SPRITES = require('../src/sprites.js');

// ---- validator: row lengths and palette membership ----
function validate(S) {
  const errs = [];
  const keys = new Set(Object.keys(S.palette));
  const chk = (name, rows, w, h, opaque) => {
    if (!Array.isArray(rows) || rows.length !== h) return errs.push(`${name}: ${rows && rows.length} rows, want ${h}`);
    rows.forEach((r, y) => {
      if (r.length !== w) errs.push(`${name}[${y}] len ${r.length}, want ${w}`);
      for (const c of r) {
        if (c !== '.' && !keys.has(c)) errs.push(`${name}[${y}] bad char '${c}'`);
        if (opaque && c === '.') { errs.push(`${name}[${y}] transparent pixel in tile`); break; }
      }
    });
  };
  for (const [n, t] of Object.entries(S.tiles)) chk('tiles.' + n, t, 16, 16, true);
  for (const [n, c] of Object.entries(S.chars)) for (const d of ['down', 'up', 'left', 'right']) {
    if (!c[d] || c[d].length !== 2) errs.push(`chars.${n}.${d} needs 2 frames`);
    else c[d].forEach((f, i) => chk(`chars.${n}.${d}[${i}]`, f, 16, 16));
  }
  for (const [n, p] of Object.entries(S.pieces)) chk('pieces.' + n, p, 16, 16);
  for (const [n, p] of Object.entries(S.portraits)) chk('portraits.' + n, p, 32, 32);
  for (const [n, p] of Object.entries(S.ui)) chk('ui.' + n, p, 8, 8);
  for (const [n, c] of Object.entries(S.costumes || {})) {
    for (const set of ['walk', 'sit']) for (const d of ['down', 'up', 'left', 'right']) {
      if (!c[set] || !c[set][d] || c[set][d].length !== 2) errs.push(`costumes.${n}.${set}.${d} needs 2 frames`);
      else c[set][d].forEach((f, i) => chk(`costumes.${n}.${set}.${d}[${i}]`, f, 16, 16));
    }
    chk(`costumes.${n}.portrait`, c.portrait, 32, 32);
    chk(`costumes.${n}.icon`, c.icon, 8, 8);
  }
  return errs;
}

const errs = validate(SPRITES);
if (errs.length) { console.error('VALIDATION FAILED\n' + errs.join('\n')); process.exit(1); }
console.log('validation OK:',
  Object.keys(SPRITES.tiles).length, 'tiles,',
  Object.keys(SPRITES.chars).length, 'chars,',
  Object.keys(SPRITES.pieces).length, 'pieces,',
  Object.keys(SPRITES.portraits).length, 'portraits,',
  Object.keys(SPRITES.ui).length, 'ui,',
  Object.keys(SPRITES.costumes || {}).length, 'costumes');

const page_js = `
const S = window.SPRITES;
function draw(ctx, rows, x0, y0, sc) {
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = r[x]; if (c === '.') continue;
    ctx.fillStyle = S.palette[c]; ctx.fillRect(x0 + x * sc, y0 + y * sc, sc, sc); } });
}
function label(ctx, t, x, y) { ctx.fillStyle = '#ddd'; ctx.font = '11px monospace'; ctx.fillText(t, x, y); }
function title(ctx, t, x, y) { ctx.fillStyle = '#ffd866'; ctx.font = 'bold 16px monospace'; ctx.fillText(t, x, y); }
function make(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  ctx.fillStyle = '#26263a'; ctx.fillRect(0, 0, w, h); ctx.imageSmoothingEnabled = false; return [c, ctx]; }

const out = {};
// ---- tiles: 4x each, plus 3x3 tiling previews at 2x ----
{
  const names = Object.keys(S.tiles); const cols = 8, cw = 150, ch = 104;
  const rows = Math.ceil(names.length / cols);
  const [c, ctx] = make(cols * cw + 20, rows * ch + 40 + 220);
  title(ctx, 'TILES (4x)', 10, 20);
  names.forEach((n, i) => { const x = 10 + (i % cols) * cw, y = 34 + Math.floor(i / cols) * ch; draw(ctx, S.tiles[n], x, y, 4); label(ctx, n, x, y + 78); });
  const seam = ['grass', 'grass2', 'flowers', 'path', 'sand', 'water', 'water2', 'snow', 'checker', 'floor', 'wall', 'carpet', 'roof', 'roof_blue', 'lava', 'dark_floor', 'house_wall', 'fence', 'bridge', 'wall_top'];
  const y0 = 40 + rows * ch; title(ctx, 'TILING CHECK (3x3 at 1x... 2x)', 10, y0);
  seam.forEach((n, i) => { const x = 10 + (i % 10) * 110, y = y0 + 12 + Math.floor(i / 10) * 106;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) draw(ctx, S.tiles[n], x + a * 32, y + b * 32, 2); label(ctx, n, x, y + 104); });
  out.tiles = c.toDataURL();
}
// ---- chars: every frame 4x ----
{
  const names = Object.keys(S.chars); const fw = 68, rh = 84;
  const [c, ctx] = make(130 + 8 * fw + 10, 30 + names.length * rh);
  title(ctx, 'CHARACTERS (4x) down0 down1 up0 up1 left0 left1 right0 right1', 10, 20);
  names.forEach((n, i) => { const y = 30 + i * rh; label(ctx, n, 10, y + 36);
    let k = 0; for (const d of ['down', 'up', 'left', 'right']) for (const f of [0, 1]) {
      const x = 130 + k * fw; ctx.fillStyle = (k >> 1) % 2 ? '#5cb43e' : '#4a9a38'; ctx.fillRect(x, y, 64, 64);
      draw(ctx, S.chars[n][d][f], x, y, 4); k++; } });
  out.chars = c.toDataURL();
}
// ---- pieces on light, dark-brown and green squares ----
{
  const names = ['p', 'n', 'b', 'r', 'q', 'k']; const sqs = ['#e8d8b0', '#8a6b4a', '#769656', '#eeeed2'];
  const [c, ctx] = make(10 + 12 * 70, 40 + sqs.length * 72 + 160);
  title(ctx, 'PIECES (4x) on light / dark / green / cream squares', 10, 20);
  sqs.forEach((col, r) => { ['w', 'b'].forEach((side, s) => names.forEach((p, i) => {
    const x = 10 + (s * 6 + i) * 70, y = 30 + r * 72; ctx.fillStyle = col; ctx.fillRect(x, y, 64, 64);
    draw(ctx, S.pieces[side + p], x, y, 4); if (r === 0) label(ctx, side + p, x, 30 + sqs.length * 72 + 8); })); });
  // 2x board snippet
  const y0 = 40 + sqs.length * 72 + 22; title(ctx, '2x board', 10, y0);
  const order = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) { const x = 10 + f * 32, y = y0 + 8 + r * 32;
    ctx.fillStyle = (r + f) % 2 ? '#8a6b4a' : '#e8d8b0'; ctx.fillRect(x, y, 32, 32);
    const p = r === 0 ? 'b' + order[f] : r === 1 ? 'bp' : r === 2 ? 'wp' : 'w' + order[f]; draw(ctx, S.pieces[p], x, y, 2); }
  for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) { const x = 300 + f * 32, y = y0 + 8 + r * 32;
    ctx.fillStyle = (r + f) % 2 ? '#769656' : '#eeeed2'; ctx.fillRect(x, y, 32, 32);
    const p = r === 0 ? 'b' + order[f] : r === 1 ? 'bp' : r === 2 ? 'wp' : 'w' + order[f]; draw(ctx, S.pieces[p], x, y, 2); }
  out.pieces = c.toDataURL();
}
// ---- portraits 4x + ui 4x ----
{
  const names = Object.keys(S.portraits); const cols = 5, cw = 140, ch = 150;
  const rows = Math.ceil(names.length / cols);
  const [c, ctx] = make(cols * cw + 20, 30 + rows * ch + 80);
  title(ctx, 'PORTRAITS (4x)', 10, 20);
  names.forEach((n, i) => { const x = 10 + (i % cols) * cw, y = 30 + Math.floor(i / cols) * ch;
    ctx.fillStyle = '#3c3c5a'; ctx.fillRect(x, y, 128, 128); draw(ctx, S.portraits[n], x, y, 4); label(ctx, n, x, y + 142); });
  const y0 = 30 + rows * ch; title(ctx, 'UI (4x)', 10, y0 + 10);
  Object.keys(S.ui).forEach((n, i) => { const x = 10 + i * 80, y = y0 + 18; draw(ctx, S.ui[n], x, y, 4); label(ctx, n, x, y + 46); });
  out.portraits = c.toDataURL();
}
// ---- combined sheet ----
window.__out = out;
`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: 'window.SPRITES=' + JSON.stringify(SPRITES) + ';' });
  await page.addScriptTag({ content: page_js });
  // combine sections vertically into one PNG
  const combined = await page.evaluate(async () => {
    const o = window.__out; const imgs = [];
    for (const k of Object.keys(o)) { const im = new Image(); im.src = o[k]; await im.decode(); imgs.push(im); }
    const w = Math.max(...imgs.map(i => i.width)), h = imgs.reduce((a, i) => a + i.height, 0);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
    ctx.fillStyle = '#26263a'; ctx.fillRect(0, 0, w, h); let y = 0; for (const im of imgs) { ctx.drawImage(im, 0, y); y += im.height; }
    return { sections: o, all: c.toDataURL() };
  });
  const save = (file, url) => fs.writeFileSync(path.join(__dirname, file), Buffer.from(url.split(',')[1], 'base64'));
  save('sheet.png', combined.all);
  for (const [k, url] of Object.entries(combined.sections)) save(`sheet_${k}.png`, url);
  await browser.close();
  console.log('wrote test/sheet.png and test/sheet_{tiles,chars,pieces,portraits}.png');
})();
