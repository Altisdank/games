// Measures the sound: every method rendered offline in a headless browser, its loudest 400 ms (LUFS) and peak against the
// table in src/sounds.js, then the comparisons the game depends on. Nobody listens here: this says how loud, not how good.
//   node tests/sound.mjs           about a minute; fails on clipping, silence, NaN, missing files, a sound off its level
//   node tests/sound.mjs --tune    also prints the gain each take would need to hit its target
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tune = process.argv.includes('--tune');
let failed = 0; const check = (ok, text) => { if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${text}`); };
const server = await serve(0), port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://localhost:${port}/package.json`);   // any page of the same address: the game itself is not started

await page.evaluate(async () => {
  let seed = 7; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const { GameAudio } = await import('/src/audio.js'), S = await import('/src/sounds.js'), { Fear } = await import('/src/fear.js');
  const SR = 48000, shared = new S.Sounds(), empty = new S.Sounds(); empty.done = Promise.resolve();
  await shared.load(new OfflineAudioContext(1, 1, SR));
  const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } return y; };
  const kw = (x) => biquad(biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621);
  // a laptop's speakers: nothing under 200 Hz
  const lap = (x) => { for (const q of [0.5412, 1.3066]) { const w = 2 * Math.PI * 200 / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; x = biquad(x, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0); } return x; };
  // Loudest 400 ms and peak between two times; mean: over all of it.
  const measure = (buf, a = 0, b = buf.duration, { laptop = false, mean = false } = {}) => {
    const i0 = Math.round(a * SR), i1 = Math.round(b * SR); let peak = 0, bad = false; const pow = new Float64Array(i1 - i0 + 1);
    for (let c = 0; c < 2; c++) {
      let x = buf.getChannelData(c); for (let i = i0; i < i1; i++) { const v = Math.abs(x[i]); if (!(v < 1e3)) bad = true; if (v > peak) peak = v; }
      x = kw(laptop ? lap(x) : x); for (let i = i0; i < i1; i++) pow[i - i0 + 1] += x[i] * x[i];
    }
    for (let i = 1; i < pow.length; i++) pow[i] += pow[i - 1];
    const w = Math.min(mean ? 1e12 : 0.4 * SR, pow.length - 1); let m = 0; for (let i = w; i < pow.length; i += 48) m = Math.max(m, pow[i] - pow[i - w]);
    return { lufs: -0.691 + 10 * Math.log10(m / w + 1e-12), peak: db(peak), bad };
  };
  // Runs `step(audio, t)` thirty times a second (it calls audio.update itself if it wants to), returns the finished sound.
  const render = async (dur, step, { clips = true, before } = {}) => {
    const off = new OfflineAudioContext(2, Math.round(dur * SR), SR); window.AudioContext = function () { return off; };
    const a = new GameAudio(); a.sounds = clips ? shared : empty; a.start(); before?.(a);
    for (let k = 1; k < dur * 30 - 1; k++) off.suspend(k / 30).then(() => { try { step(a, k / 30, k); } finally { off.resume(); } });
    return off.startRendering();
  };
  const P = { speed: 0, flow: 0, boost: 0, abyss: 1, power: 0, maze: true, engine: 0 };
  Object.assign(window, { GameAudio, S, Fear, shared, measure, render, P });
  // n plays of one take, `gap` seconds apart; loudness as the energy mean of them.
  window.plays = async (call, len, n, clips = true) => {
    const gap = len + 1.5, buf = await render(n * gap + 0.2, (a, t, k) => { a.update(1 / 30, P); if ((k - 3) % Math.round(gap * 30) === 0) call(a); }, { clips });
    let e = 0, peak = -200, bad = false; for (let i = 0; i < n; i++) { const m = measure(buf, 0.05 + i * Math.round(gap * 30) / 30, 0.05 + (i + 1) * Math.round(gap * 30) / 30); e += 10 ** (m.lufs / 10); peak = Math.max(peak, m.peak); bad ||= m.bad; }
    return { lufs: 10 * Math.log10(e / n), peak, bad };
  };
});

// ---- files
const S = await page.evaluate(() => { const used = new Set(), add = (t) => (typeof t === 'function' ? t() : t).forEach((l) => used.add(l.clip)); for (const e of Object.values(S.EVENTS)) for (let i = 0; i < 12; i++) Array.isArray(e.takes) ? e.takes.forEach(add) : add(e.takes); return { clips: S.CLIPS, loops: Object.keys(S.LOOPS), used: [...used], failed: shared.failed, rev: shared.rev.size }; });
const dir = path.join(root, 'assets/audio/game'), files = fs.readdirSync(dir).map((f) => f.replace('.mp3', '')), size = fs.readdirSync(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
console.log('files'); const all = [...S.clips, ...S.loops];
check(!S.failed.length, `all ${all.length} files load and decode ${S.failed.join(' ')}`);
check(files.every((f) => all.includes(f)) && all.every((f) => files.includes(f)), 'the folder holds exactly the clips in the table');
check(S.used.every((c) => S.clips.includes(c)) && S.clips.every((c) => S.used.includes(c)), `every clip is used, and every clip used is loaded ${S.clips.filter((c) => !S.used.includes(c))}`);
check(size < 1.5e6, `size ${(size / 1024).toFixed(0)} kB (limit 1.5 MB)`);
const build = fs.readFileSync(path.join(root, 'package.json'), 'utf8') + fs.readFileSync(path.join(root, 'scripts/build-www.mjs'), 'utf8');
check((build.match(/assets\/audio\/game/g) || []).length >= 2 && !/audio\/raw/.test(build), 'both builds take the finished files and never raw/');

// ---- every event, at volume 1, straight ahead: [event, the call, seconds, no computed body]
const CASES = [
  ['blindBreath', "a.blindBreath(0, 1, false, 1)", 3.2], ['blindChase', "{ a.breathN = 0; a.blindBreath(0, 1, false, 1, true); }", 0.9], ['blindChaseHalf', "{ a.breathN = 2; a.blindBreath(0, 1, false, 1, true); }", 0.9],
  ['watcherBreath', "a.watcherBreath(0, 1, false, 1)", 2.6], ['watcherChase', "{ a.breathN = 0; a.watcherBreath(0, 1, false, 1, true); }", 0.9], ['watcherChaseHalf', "{ a.breathN = 2; a.watcherBreath(0, 1, false, 1, true); }", 0.9],
  ['sniff', "a.sniff(0, 1, false, 1)", 1.6], ['jawOpen', "a.jaw(0, 1, 'open', false, 1)", 1], ['jawSnap', "a.jaw(0, 1, 'snap')", 0.5], ['drool', "a.drool(0, 1)", 1],
  ['blindStep', "a.blindStep(0, 1)", 0.6], ['watcherClaws', "a.watcherClaws(0, 1, false)", 0.4], ['watcherClawsFar', "a.watcherClaws(0, 1, true)", 0.4], ['blindClick', "a.blindClick(0, 1, false)", 1], ['blindHunt', "a.blindClick(0, 1, true)", 0.8],
  ['blindCreak', "a.blindCreak(0, 1)", 0.6], ['watcherMoan', "a.watcherMoan(0, 1)", 3], ['watcherMoanLong', "a.watcherMoan(0, 1, false, true)", 4], ['watcherShriek', "a.watcherShriek(0, 1)", 1.4], ['bars', "{ a.barsT = 0; a.barsRattle(0, 1); }", 2.4], ['barsShort', "{ a.barsT = 1e9; a.barsRattle(0, 1); }", 0.6],
  ['howlBlind', "{ a.howls = []; a.howl('blind', 0, 1); }", 1.7], ['howlWatcher', "{ a.howls = []; a.howl('watcher', 0, 1); }", 1.7], ['fallCry', "a.fallCry(0, 1)", 2], ['bodyFall', "a.bodyFall(0, 1)", 1.8],
  ['stoneHit', "a.stoneHit(0, 1, false)", 0.6], ['stonePick', "a.stonePick()", 0.5], ['stoneDrop', "a.stoneDrop(0, 1)", 3.4], ['boardCreak', "{ a.boardN = 0; a.boardCreak(0, 1); }", 0.7], ['boardKnock', "{ a.boardN = 3; a.boardCreak(0, 1); }", 0.5],
  ['stepWalk', "a.footstep(false, 'walk')", 0.4], ['stepRun', "a.footstep(true, 'run')", 0.4], ['stepSneak', "a.footstep(false, 'sneak')", 0.4], ['wetWalk', "a.footstep(false, 'walk', 'wet')", 0.5], ['wetRun', "a.footstep(true, 'run', 'wet')", 0.5], ['wetSneak', "a.footstep(false, 'sneak', 'wet')", 0.5], ['friendStep', "a.friendStep(0, 1)", 0.4],
  ['grab', "a.grab()", 0.8], ['rope', "a.play('rope', a.near(0))", 0.4, 1], ['checkpoint', "a.play('checkpoint', a.near(0))", 1.8, 1], ['caughtOpen', "a.play('caughtOpen', a.dry(0))", 1, 1], ['caughtSnap', "{ a.play('caughtSnap', a.dry(0)); a.tone(160, a.ctx.currentTime + 0.02, 0.18, { vol: 0.45, slideTo: 50, dest: a.dry(0) }); }", 0.5], ['caughtBreath', "a.breath()", 1.1],
  ['chord', "a.wrongChord()", 7], ['wail', "a.wail()", 2.8], ['behind', "a.behind(0)", 1.6], ['drip', "a.drip(0, 1)", 1], ['knock', "a.knock(0, 1)", 1.8], ['scrape', "a.scrape(0, 1)", 2.6], ['drag', "a.drag(0, 1)", 3.6], ['pebble', "a.play('pebble', a.dry(0))", 0.5, 1],
];
console.log('\nevent              take  target   LUFS   peak    computed'); const missing = await page.evaluate((n) => Object.keys(S.EVENTS).filter((k) => !n.includes(k)), CASES.map((c) => c[0]));
check(!missing.length, `every event in the table is measured ${missing}`);
for (const [name, call, len, noBody] of CASES) {
  const { lufs, rows, body } = await page.evaluate(async ([name, call, len, noBody]) => {
    const e = S.EVENTS[name], f = new Function('a', call), rows = [], T = e.takes, g = e.gain, list = Array.isArray(T);
    for (let i = 0; i < (list ? T.length : 1); i++) { if (list) { e.takes = [T[i]]; e.gain = [Array.isArray(g) ? g[i] : g]; } rows.push({ ...await plays(f, len, list ? 3 : 6), gain: Array.isArray(g) ? g[i] : g }); }
    e.takes = T; e.gain = g; return { lufs: e.lufs, rows, body: noBody ? null : await plays(f, len, 3, false) };
  }, [name, call, len, noBody]);
  rows.forEach((m, i) => {
    const off = Math.abs(m.lufs - lufs), ok = off < 2.5 && m.peak < -2.5 && !m.bad; if (!ok) failed++;
    const b = !i && body, bad = b && (b.bad || b.peak > -2.5 || b.lufs < -60); if (bad) failed++;
    console.log(`${ok && !bad ? '  ok ' : 'FAIL '} ${name.padEnd(17)}${rows.length > 1 ? i + 1 : ' '}  ${lufs}   ${m.lufs.toFixed(1)}  ${m.peak.toFixed(1).padStart(5)}  ${b ? `${b.lufs.toFixed(1)} / ${b.peak.toFixed(1)}` : ''}${tune ? `   gain ${m.gain} -> ${(m.gain * 10 ** ((lufs - m.lufs) / 20)).toPrecision(3)}` : ''}`);
  });
}

// ---- computed sounds
console.log('\ncomputed'); const maze = { maze: true, abyss: 1 };
for (const [name, call, len, lo, hi] of [['heartbeat, first', 'a.heartbeat(0.31)', 0.5, -38, -30], ['heartbeat, full', 'a.heartbeat(1)', 0.5, -28, -21], ['pant', 'a.pant(1)', 1, -32, -22], ["gasp", "a.fearVoice('gasp')", 0.6, -32, -20], ["cry", "a.fearVoice('cry')", 1, -32, -20], ["sob", "a.fearVoice('sob')", 0.8, -34, -22], ["whimper", "a.fearVoice('whimper')", 1.2, -34, -22], ["moan", "a.fearVoice('moan')", 1.4, -34, -22],
  ['hold: catch', "a.holdBreath('catch')", 0.5, -42, -28], ['hold: release', "a.holdBreath('release')", 1.1, -44, -28], ['torch on', 'a.torch(true)', 0.5, -37, -31], ['torch off', 'a.torch(false)', 0.4, -42, -34], ['throw', 'a.stoneThrow()', 0.4, -46, -36], ['you fall', 'a.playerFall()', 1.5, -23, -17], ['scan in the maze', 'a.scanPing(1)', 2.4, -24, -17],
  ['step, chapter 1', 'a.footstep(false)', 0.3, -46, -36], ['rope', 'a.rope()', 0.5, -44, -28], ['checkpoint, all', 'a.checkpoint()', 2.5, -37, -30]]) {
  const m = await page.evaluate(([c, l]) => plays(new Function('a', c), l, 3), [call, len]); check(m.lufs > lo && m.lufs < hi && m.peak < -3 && !m.bad, `${name.padEnd(18)} ${m.lufs.toFixed(1)} LUFS, peak ${m.peak.toFixed(1)}`);
}

// ---- scenes and comparisons
console.log('\nin play');
const r = await page.evaluate(async () => {
  const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs, fly = { speed: 45, flow: 0.6, boost: 0, abyss: 0, power: 1, maze: false, engine: 1 };
  const still = (depth) => render(12, (a) => { a.update(1 / 30, P); a.mazeBed(1, depth); a.wind(0, 0.5); a.ambLevel(1); });
  const bed = await still(0), deep = await still(1); out.bed = M(bed, 6, 12, { mean: true }); out.bedLap = M(bed, 6, 12, { mean: true, laptop: true }); out.deep = M(deep, 10, 12, { mean: true }); out.deepLap = M(deep, 10, 12, { mean: true, laptop: true });
  const cold = await render(8, (a) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); }, { clips: false }); out.bedComputed = M(cold, 5, 8, { mean: true });
  const row = async (every, call) => { const b = await render(6, (a, t, k) => { a.update(1 / 30, P); if (k % Math.round(every * 30) === 0) call(a); }); return { lufs: M(b, 1, 6), lap: M(b, 1, 6, { laptop: true }) }; };
  out.walk = await row(0.57, (a) => a.footstep(false, 'walk')); out.run = await row(0.35, (a) => a.footstep(true, 'run')); out.sneak = await row(0.8, (a) => a.footstep(false, 'sneak'));
  // the stone 12 m away (0.7 as mazeRun gives it), with the bed left out: does the bed dip under it, and how loud is it itself
  out.stone = (await row(1.5, (a) => a.stoneHit(0, 0.7, false))); const ducked = await render(8, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); if (k === 180) a.duck(0.5, 0.6); }); out.duck = M(ducked, 6.15, 6.6) - M(ducked, 5.2, 5.9);
  // a beast at your face, at 8 m, and 4 m round a corner (vol as stalkers.js gives it)
  const vol = (d, range) => Math.max(0, 1 - d / range) ** 1.5, close = (d) => Math.max(0, Math.min(1, 1 - (d - 1) / 4));
  for (const [kind, breath] of [['blind', 'blindBreath'], ['watcher', 'watcherBreath']]) {
    const at = async (d, muf) => (await plays((a) => a[breath](0, vol(d, 14), muf, close(d)), 3.2, 3)).lufs; out[kind] = { face: await at(1, false), far: await at(8, false), corner: await at(4, true) };
    out[kind].voice = (await plays((a) => (kind === 'blind' ? a.blindStep(0, vol(4, 46), true) : a.watcherClaws(0, vol(4, 46), true)), 0.6, 3)).lufs;
  }
  // the lengths that stalkers.js waits for
  out.len = []; await render(1, (a, t, k) => { if (k === 3) for (const c of [false, true]) out.len.push(a.blindBreath(0, 1, false, 1, c), a.watcherBreath(0, 1, false, 1, c)); if (k === 4) out.len.push(a.sniff(0, 1, false, 1), a.fallCry(0, 1, false), a.blindBreath(0, 0, false)); });
  // the landing: the air stops, and comes back to half
  const enter = await render(12, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); if (k === 90) a.mazeEnter(); if (k === 330) a.hush(0); }); out.enter = { before: M(enter, 2, 3), hush: M(enter, 4.3, 5.4), after: M(enter, 9.5, 10.9) };
  // the first scare as the game plays it, with the real Fear
  const cage = { id: 'w0', kind: 'watcher', sealed: true, pathDist: 6, los: true, state: 'chase', route: [[0, 0]] }, st = { list: [cage], holding: false, chasing: null, sound: (e, fn) => fn(-0.5, 0.6, false, 0) };
  const heard = []; let fear, t0 = 0; const scare = await render(16, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1);
    if (k === 1) { fear = new Fear(a); for (const m of ['grab', 'wrongChord', 'wail', 'behind', 'fearVoice']) { const f = a[m].bind(a); a[m] = (...x) => { heard.push([+(t0 ? a.ctx.currentTime - t0 : 0).toFixed(1), m, x[0]].join(' ')); f(...x); }; } }
    if (k === 60) { t0 = t; fear.scare(1); a.watcherShriek(0, 1, false); a.jaw(0, 1, 'snap'); a.barsRattle(0, 1); } if (k > 60) cage.pathDist = Math.min(20, 6 + t - 2); fear.update(1 / 30, st); });
  out.scare = measure(scare, 1.9, 4); out.heard = heard;
  const cruise = await render(14, (a) => a.update(1 / 30, fly)), boost = await render(14, (a) => a.update(1 / 30, { ...fly, boost: 1, speed: 60, flow: 1 })); out.cruise = measure(cruise, 6, 14); out.boost = measure(boost, 6, 14);
  for (const m of ['gate', 'pickup', 'relic', 'scanPing', 'click', 'sonicBoom', 'shatter', 'thud']) { const b = await render(7, (a, t, k) => { a.update(1 / 30, { ...fly, engine: 0 }); if (k === 60) { a.pad.flat().forEach((o) => o.disconnect()); a.nextT = 1e9; } if (k === 150) a[m](1); }); out[m] = measure(b, 4.9, 7); }
  // caught: jaw, snap, breath, and nothing left of it when the light is back; the bus opens again
  let bus = 0; const caught = await render(5, (a, t, k) => { a.update(1 / 30, P); if (k === 30) { a.caught(); a.breath(); } if (k === 148) bus = a.sfx.gain.value; }); out.caught = { open: M(caught, 1, 1.8), snap: M(caught, 1.83, 2.15), snapPeak: measure(caught, 1.83, 2.15).peak, breath: M(caught, 2.2, 3.1), after: M(caught, 3.5, 4.5), bus };
  // a chase: one of each behind you while you run
  const chase = await render(12, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.ambLevel(1); if (k % 10 === 0) a.footstep(true, 'run'); if (k % 27 === 0) { a.blindBreath(-0.4, 0.8, false, 0.2, true); a.watcherBreath(0.4, 0.8, false, 0.2, true); } if (k % 16 === 0) { a.blindStep(-0.4, 0.8, false); a.watcherClaws(0.4, 0.8, false); } if (k % 40 === 0) a.blindClick(-0.4, 0.8, true, false); }); out.chase = measure(chase, 2, 12);
  // the caves outside the maze
  for (const [n, kind, k] of [['swing', 'swing', 0], ['climb', 'climb', 0.2], ['top', 'climb', 1]]) out[n] = M(await render(10, (a) => { a.update(1 / 30, P); a.caveAmbience(1 / 30, kind, k); }), 5, 10, { mean: true });
  // each loop by itself, as long as it goes: the loudest moment is what the table's level means
  out.loops = {}; for (const [n, call] of [['bed', (a) => a.mazeBed(1, 0)], ['deep', (a) => a.mazeBed(1, 1)], ['wind', (a) => a.wind(0, 1)]]) { const b = await render(34, (a) => { a.update(1 / 30, P); call(a); }), m = measure(b, 13, 33.9); out.loops[n] = [m.lufs, M(b, 13, 33.9, { mean: true }), m.peak]; }
  // four howls and the hit at once: the worst moment for the limiter
  out.worst = measure(await render(4, (a, t, k) => { a.update(1 / 30, P); if (k === 30) { for (const p of [-1, -0.3, 0.3, 1]) a.howl(p > 0 ? 'watcher' : 'blind', p, 1, false); a.howl('blind', 0, 1); a.bodyFall(0, 1); a.watcherShriek(0, 1); a.barsRattle(0, 1); } }));
  // the limiter lets a quiet tone through as it came
  const tone = await render(2, (a, t, k) => { if (k === 6) a.tone(1000, t, 60, { vol: 0.05, dest: a.master }); }); let p = 0; const x = tone.getChannelData(0); for (let i = SR0(1); i < SR0(1.5); i++) p = Math.max(p, Math.abs(x[i])); out.limiter = 20 * Math.log10(p / (0.05 * 0.8)); function SR0(s) { return s * 48000; }
  // pause, volume
  let level = 0; const pause = await render(6, (a, t, k) => { a.update(1 / 30, fly); if (k === 90) { a.setPaused(true); level = a.outLevel(); } if (k === 135) a.setPaused(false); }); out.pause = { before: M(pause, 2, 3), during: M(pause, 3.6, 4.4), after: M(pause, 5.2, 6), level };
  const loud = await render(2, (a, t, k) => { if (k === 9) a.stoneHit(0, 1); }), half = await render(2, (a, t, k) => { if (k === 9) a.stoneHit(0, 1); }, { before: (a) => a.setVolume(0.5) }); out.half = M(half) - M(loud);
  // loops: where they go round, the sound must go on as if nothing happened
  out.seam = Object.entries(S.LOOPS).map(([n, len]) => { const b = shared.buf.get(n), d = b.getChannelData(0), i = Math.round(0.1 * b.sampleRate), j = i + Math.round(len * b.sampleRate); let e = 0, s = 0; for (let q = -400; q < 400; q++) { e += (d[i + q] - d[j + q]) ** 2; s += d[i + q] ** 2; } return `${n} ${(10 * Math.log10(e / s)).toFixed(0)}`; });
  // broken files: quiet, and everything still answers
  const broken = new S.Sounds(), warn = console.warn; console.warn = () => {}; await broken.load({ decodeAudioData: () => Promise.reject(new Error('no')) }); console.warn = warn; out.broken = broken.failed.length === S.CLIPS.length + 3 && broken.buf.size === 0;
  // never the same take twice in a row, over several
  const order = []; for (let i = 0; i < 60; i++) order.push(S.pick('drip')[0][0].clip); out.repeat = order.some((c, i) => c === order[i - 1]);
  return out;
});
const f = (v) => v.toFixed(1);
check(Math.abs(r.limiter) < 0.3, `the limiter passes quiet sound unchanged (${f(r.limiter)} dB)`);
check(r.bed < -33 && r.bed > -39 && r.deep > r.bed && r.deep < -29, `bed with wind ${f(r.bed)} (laptop ${f(r.bedLap)}), deep ${f(r.deep)} (laptop ${f(r.deepLap)}), computed ${f(r.bedComputed)}`);
check(r.run.lufs - r.walk.lufs > 3 && r.walk.lufs - r.sneak.lufs > 3, `steps in a row: sneaking ${f(r.sneak.lufs)}, walking ${f(r.walk.lufs)}, running ${f(r.run.lufs)}`);
check(r.walk.lap > r.bedLap - 3 && r.run.lap > r.bedLap + 3, `on a laptop, against the bed at ${f(r.bedLap)}: sneaking ${f(r.sneak.lap)}, walking ${f(r.walk.lap)}, running ${f(r.run.lap)}`);
check(r.duck < -4 && r.stone.lap > r.bedLap + r.duck + 3, `the stone at 12 m ${f(r.stone.lufs)} (laptop ${f(r.stone.lap)}), the bed dips ${f(r.duck)} dB under it`);
for (const k of ['blind', 'watcher']) check(r[k].face - r[k].far > 8 && Math.max(r[k].corner, r[k].voice) > r.bed - 3, `${k}: at your face ${f(r[k].face)}, at 8 m ${f(r[k].far)}; 4 m round a corner: breath ${f(r[k].corner)}, steps ${f(r[k].voice)}`);
check(r.len.every(Number.isFinite) && r.len.slice(2, 4).every((l) => l > 0.2 && l < 1) && r.len[6] === 0, `lengths: breaths ${r.len.slice(0, 2).map(f)} s, in a chase ${r.len.slice(2, 4).map(f)}, sniff ${f(r.len[4])}, fall ${f(r.len[5])}, unheard ${r.len[6]}`);
check(r.enter.hush < -50 && r.enter.after < r.enter.before - 3 && r.enter.after > r.enter.before - 12, `landing: ${f(r.enter.before)}, in the hush ${f(r.enter.hush)}, back at ${f(r.enter.after)}`);
check(r.scare.lufs > -20 && r.scare.lufs < -14 && r.scare.peak < -1, `the first scare ${f(r.scare.lufs)}, peak ${f(r.scare.peak)}`);
console.log(`      after it: ${r.heard.join(', ')}`);
check(['grab', 'wrongChord', 'wail', 'behind'].every((m) => r.heard.some((h) => h.includes(m))), 'the hand, the chord, the wail and the breath behind you all come');
check(r.cruise.lufs < r.scare.lufs - 3 && r.boost.lufs < r.scare.lufs - 1, `flying ${f(r.cruise.lufs)}, boosting ${f(r.boost.lufs)}: quieter than the scare`);
for (const m of ['gate', 'pickup', 'relic', 'scanPing', 'click', 'sonicBoom', 'shatter', 'thud']) check(r[m].lufs > -40 && r[m].lufs < -14 && r[m].peak < -2, `${m} ${f(r[m].lufs)}, peak ${f(r[m].peak)}`);
check(r.caught.open > -25 && r.caught.snap > -26 && r.caught.breath > -28 && r.caught.after < -50 && r.caught.bus > 0.8, `caught: jaw ${f(r.caught.open)}, snap ${f(r.caught.snap)} (peak ${f(r.caught.snapPeak)}), breath ${f(r.caught.breath)}, light back ${f(r.caught.after)}, bus open ${f(r.caught.bus)}`);
check(r.chase.lufs > -26 && r.chase.lufs < -16 && r.chase.peak < -2, `a chase by one of each ${f(r.chase.lufs)}, peak ${f(r.chase.peak)}`);
for (const [n, want] of [['bed', -36], ['deep', -33], ['wind', -38]]) check(Math.abs(r.loops[n][0] - want) < 3, `${n}: loudest ${f(r.loops[n][0])} (aim ${want}), average ${f(r.loops[n][1])}, peak ${f(r.loops[n][2])}`);
check(r.swing > -46 && r.swing < -34 && r.climb > -46 && r.top > r.climb, `swing cave ${f(r.swing)}, foot of the climb ${f(r.climb)}, top ${f(r.top)}`);
check(r.worst.peak < 0 && !r.worst.bad, `everything at once: ${f(r.worst.lufs)}, peak ${f(r.worst.peak)}`);
check(r.pause.during < -60 && r.pause.level === -100 && Math.abs(r.pause.after - r.pause.before) < 4, `pause ${f(r.pause.before)} -> ${f(r.pause.during)} -> ${f(r.pause.after)}`);
check(Math.abs(r.half + 12) < 3.5, `half volume is ${f(r.half)} dB`);
check(r.seam.every((s) => +s.split(' ')[1] < -12), `loop seams, difference in dB: ${r.seam.join(', ')}`);
check(r.broken, 'files that cannot be read: no error, the computed sounds play'); check(!r.repeat, 'never the same take twice in a row');
check(!errors.length, `no page errors ${errors.slice(0, 5).join(' | ')}`);
await browser.close(); server.close();
console.log(failed ? `\n${failed} failed` : '\nall sound checks passed'); process.exit(failed ? 1 : 0);
