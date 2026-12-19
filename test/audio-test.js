// Headless check of src/audio.js: run with `node test/audio-test.js`.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const AUDIO_JS = path.join(__dirname, '..', 'src', 'audio.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const AUDIO_OK = (st) => !!st;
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

  // serve from a real (fake) origin so localStorage works
  await page.route('http://audio.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>audio test</body></html>' }));
  await page.goto('http://audio.test/');
  await page.addScriptTag({ path: AUDIO_JS });

  const meta = await page.evaluate(() => ({
    tracks: AUDIO._tracks, sfx: AUDIO._sfxNames,
    api: ['unlock', 'music', 'sfx', 'setMuted', 'setMusicMuted', 'setVolume'].every((k) => typeof AUDIO[k] === 'function'),
    mutedType: typeof AUDIO.muted, musicMutedType: typeof AUDIO.musicMuted
  }));
  console.log('API');
  check(meta.api && meta.mutedType === 'boolean' && meta.musicMutedType === 'boolean',
    'AUDIO exposes unlock/music/sfx/setMuted/setMusicMuted/setVolume/muted/musicMuted');
  const expectTracks = ['title', 'village', 'field', 'woods', 'harbor', 'snow', 'castle', 'battle', 'boss', 'rival', 'riddle', 'final', 'ending', 'victory', 'defeat', 'crown', 'boss_victory', 'battle2', 'battle3', 'boss_thorn', 'boss_brine', 'boss_glacia', 'final2', 'home', 'shop', 'inn', 'trophy', 'sad', 'mystery', 'danger'];
  const expectSfx = ['blip', 'select', 'cancel', 'bump', 'door', 'encounter', 'move', 'capture', 'check', 'castle',
    'promote', 'illegal', 'coin', 'item', 'heal', 'save', 'win', 'lose', 'stairs'];
  check(expectTracks.every((t) => meta.tracks.includes(t)), 'all tracks present');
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

  console.log('Track structure / variation');
  const loopTracks = ['title', 'village', 'field', 'woods', 'harbor', 'snow', 'castle', 'battle', 'boss', 'rival', 'riddle', 'final', 'ending', 'battle2', 'battle3', 'boss_thorn', 'boss_brine', 'boss_glacia', 'final2', 'home', 'shop', 'inn', 'trophy', 'sad', 'mystery', 'danger'];
  for (const t of expectTracks) {
    const info = await page.evaluate((n) => AUDIO._trackInfo(n), t);
    if (!info.loop) { check(['victory', 'defeat', 'crown', 'boss_victory'].includes(t) && info.seconds < 15, `${t}: one-shot (${info.seconds.toFixed(1)}s)`); continue; }
    const passes = await page.evaluate((n) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => AUDIO._pass(n, k)), t);
    const secs = passes.map((p) => p.seconds);
    check(secs.every((x) => x >= 90 && x <= 150),
      `${t}: pass lengths ${secs.map((x) => x.toFixed(0)).join('/')}s all in 90-150s (form ${info.form.join('-')})`);
    const ser = passes.map((p) => JSON.stringify(p.events));
    check(ser[0] !== ser[1] && ser.every((x, i) => i === 0 || x !== ser[i - 1]), `${t}: consecutive passes differ`);
    check(new Set(ser).size === ser.length, `${t}: 8 passes all distinct`);
    const again = await page.evaluate((n) => JSON.stringify(AUDIO._pass(n, 3).events), t);
    check(again === ser[3], `${t}: passes are deterministic (seeded)`);
    const bad = passes.flatMap((p) => p.events.filter((e) => typeof e[2] === 'number' && !info.pcs.includes(e[2] % 12)));
    check(bad.length === 0, `${t}: every note in key/harmony (${bad.length} stray)`);
    const sorted = passes.every((p) => p.events.every((e, i) => i === 0 || e[0] >= p.events[i - 1][0]) && p.events.every((e) => e[0] < p.steps && e[3] > 0));
    check(sorted, `${t}: events sorted and inside the pass`);
  }
  for (const t of ['village', 'woods', 'snow', 'home', 'inn', 'trophy', 'sad', 'mystery']) {
    const p = await page.evaluate((n) => AUDIO._pass(n, 1), t);
    check(p.form[p.form.length - 1] === 'R', `${t}: ends each pass with a soft rest section`);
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

  console.log('Music mute (sfx stay audible)');
  await page.evaluate(() => AUDIO.music('battle'));
  await sleep(800);
  await page.evaluate(() => AUDIO.setMusicMuted(true));
  await sleep(1500);
  st = await page.evaluate(() => AUDIO._state());
  const stored = await page.evaluate(() => localStorage.getItem('cq-music-muted'));
  check(AUDIO_OK(st) && st.musicMuted && st.track === 'battle' && st.musicGain < 0.01 && st.activeVoices === 0,
    `music muted: track still running, music gain ${st.musicGain.toFixed(3)}, ${st.activeVoices} live voices; stored '${stored}'`);
  check(stored === '1', 'music mute persisted in localStorage cq-music-muted');
  const sfxWhileMuted = await page.evaluate(async () => {
    AUDIO.sfx('item'); await new Promise((r) => setTimeout(r, 60)); return AUDIO._state();
  });
  check(sfxWhileMuted.activeVoices > 0 && !sfxWhileMuted.muted, `sfx still play while music muted (${sfxWhileMuted.activeVoices} voices)`);
  const masterMuteKept = await page.evaluate(() => AUDIO.muted);
  check(masterMuteKept === false, 'music mute does not touch master mute');
  await page.evaluate(() => AUDIO.setMusicMuted(false));
  await sleep(800);
  st = await page.evaluate(() => AUDIO._state());
  check(!st.musicMuted && st.musicGain > 0.5 && st.activeVoices > 0, `music unmuted: gain ${st.musicGain.toFixed(2)}, ${st.activeVoices} voices`);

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
