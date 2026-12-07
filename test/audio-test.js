// Headless check of src/audio.js: run with `node test/audio-test.js`.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const AUDIO_JS = path.join(__dirname, '..', 'src', 'audio.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(cond, msg) {
  if (cond) console.log('  ok   ' + msg);
  else { failures++; console.log('  FAIL ' + msg); }
}

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  } catch (e) {
    browser = await chromium.launch();
  }
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });

  await page.goto('data:text/html,<!doctype html><html><body>audio test</body></html>');
  await page.addScriptTag({ path: AUDIO_JS });

  const meta = await page.evaluate(() => ({
    tracks: AUDIO._tracks, sfx: AUDIO._sfxNames,
    api: ['unlock', 'music', 'sfx', 'setMuted', 'setVolume'].every((k) => typeof AUDIO[k] === 'function'),
    mutedType: typeof AUDIO.muted
  }));
  console.log('API');
  check(meta.api && meta.mutedType === 'boolean', 'AUDIO exposes unlock/music/sfx/setMuted/setVolume/muted');
  const expectTracks = ['title', 'village', 'field', 'woods', 'harbor', 'snow', 'castle', 'battle', 'boss', 'victory', 'defeat'];
  const expectSfx = ['blip', 'select', 'cancel', 'bump', 'door', 'encounter', 'move', 'capture', 'check', 'castle',
    'promote', 'illegal', 'coin', 'item', 'heal', 'save', 'win', 'lose', 'stairs'];
  check(expectTracks.every((t) => meta.tracks.includes(t)), 'all 11 tracks present');
  check(expectSfx.every((t) => meta.sfx.includes(t)), 'all 19 sfx present');

  console.log('Pre-unlock calls are silent no-ops');
  const pre = await page.evaluate(() => {
    try {
      AUDIO.sfx('coin'); AUDIO.music('title'); AUDIO.music('nope'); AUDIO.setVolume(0.6);
      AUDIO.setMuted(false); AUDIO.sfx('nope');
      return { ok: true, state: AUDIO._state() };
    } catch (e) { return { ok: false, err: String(e) }; }
  });
  check(pre.ok && pre.state.ctx === 'none', 'no throw, no AudioContext before unlock');

  console.log('Track structure');
  for (const t of expectTracks) {
    const info = await page.evaluate((n) => AUDIO._trackInfo(n), t);
    const lens = Object.values(info.totals);
    check(lens.every((l) => l === info.steps), `${t}: all channels ${info.steps} steps`);
    if (info.loop) check(info.seconds >= 20 && info.seconds <= 45, `${t}: loop length ${info.seconds.toFixed(1)}s in 20-45s`);
    else check(!['victory', 'defeat'].includes(t) === false, `${t}: one-shot (${info.seconds.toFixed(1)}s)`);
  }

  console.log('Live playback');
  await page.evaluate(() => AUDIO.unlock());
  await sleep(300);
  let st = await page.evaluate(() => AUDIO._state());
  check(st.ctx === 'running', 'context running after unlock (' + st.ctx + ')');
  check(st.track === 'title', 'track requested before unlock starts on unlock');
  for (const t of expectTracks) {
    await page.evaluate((n) => { AUDIO.music(n); AUDIO.music(n); }, t);
    await sleep(1000);
    st = await page.evaluate(() => AUDIO._state());
    check(st.track === t && st.activeVoices > 0, `${t}: playing (${st.activeVoices} live voices)`);
  }
  for (const s of expectSfx) {
    await page.evaluate((n) => AUDIO.sfx(n), s);
    await sleep(120);
  }
  check(true, 'all sfx triggered');

  console.log('Mute / volume / persistence');
  const mute = await page.evaluate(() => {
    AUDIO.setMuted(true); const a = AUDIO.muted; AUDIO.sfx('coin');
    AUDIO.setMuted(false); const b = AUDIO.muted; AUDIO.setVolume(2); AUDIO.setVolume(-1); AUDIO.setVolume(0.7);
    return { a, b, vol: AUDIO._state().volume };
  });
  check(mute.a === true && mute.b === false && mute.vol === 0.7, 'muted getter/setter, volume clamp');

  console.log('Hidden tab handling');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(300);
  st = await page.evaluate(() => AUDIO._state());
  check(st.ctx === 'suspended' && !st.timer, 'hidden: context suspended, scheduler stopped');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(500);
  st = await page.evaluate(() => AUDIO._state());
  check(st.ctx === 'running' && st.timer, 'visible: context resumed, scheduler running');

  console.log('Stop + node cleanup');
  await page.evaluate(() => AUDIO.music(null));
  await sleep(2500);
  st = await page.evaluate(() => AUDIO._state());
  check(st.track === null && st.activeVoices === 0, `music(null) stops; live voices = ${st.activeVoices}`);

  console.log('Offline renders (peak < 1, audible)');
  for (const t of expectTracks) {
    const info = await page.evaluate((n) => AUDIO._trackInfo(n), t);
    const secs = info.loop ? info.seconds + 1 : info.seconds + 1;
    const r = await page.evaluate(([n, s]) => AUDIO._renderOffline(n, s, 'music'), [t, secs]);
    check(r.peak < 1 && r.peak > 0.05 && r.rms > 0.005,
      `track ${t.padEnd(8)} ${secs.toFixed(1)}s peak=${r.peak.toFixed(3)} rms=${r.rms.toFixed(4)}`);
  }
  for (const s of expectSfx) {
    const r = await page.evaluate((n) => AUDIO._renderOffline(n, 2.5, 'sfx'), s);
    check(r.peak < 1 && r.peak > 0.01 && r.rms > 0.0005,
      `sfx   ${s.padEnd(9)} peak=${r.peak.toFixed(3)} rms=${r.rms.toFixed(4)}`);
  }

  check(errors.length === 0, 'no page/console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
