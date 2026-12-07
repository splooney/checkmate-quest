// Renders the app icons from the game's sprites. Run: node tools/make_icons.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const sprites = fs.readFileSync(path.join(root, 'src/sprites.js'), 'utf8');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<html><body></body></html>'); await p.addScriptTag({ content: sprites });
  const sizes = [['icon-32.png', 32, 0], ['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['maskable-512.png', 512, 1]];
  for (const [name, size, mask] of sizes) {
    const data = await p.evaluate(([size, mask]) => {
      const S = globalThis.SPRITES, px = 32; // design on a 32x32 grid
      const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = (i + j) % 2 ? '#5a3f74' : '#2b1d3d'; x.fillRect(i * 8, j * 8, 8, 8); }
      const draw = (rows, ox, oy) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = S.palette[ch]; x.fillRect(ox + i, oy + j, 1, 1); } }));
      // gold ring + white knight centred
      x.fillStyle = '#f5c542'; x.fillRect(mask ? 7 : 5, mask ? 7 : 5, mask ? 18 : 22, mask ? 18 : 22);
      x.fillStyle = '#1b2a6b'; x.fillRect(mask ? 8 : 6, mask ? 8 : 6, mask ? 16 : 20, mask ? 16 : 20);
      draw(S.pieces.wn, 8, 8);
      const o = document.createElement('canvas'); o.width = o.height = size; const ox = o.getContext('2d');
      ox.imageSmoothingEnabled = false; ox.drawImage(c, 0, 0, size, size);
      return o.toDataURL('image/png');
    }, [size, mask]);
    fs.writeFileSync(path.join(root, 'icons', name), Buffer.from(data.split(',')[1], 'base64'));
  }
  await b.close(); console.log('icons written');
})();
