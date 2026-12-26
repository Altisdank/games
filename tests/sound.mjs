// Measures the sound: every method rendered offline in a headless browser, its loudest 400 ms (LUFS) and peak against the
// table in src/sounds.js, then the comparisons the game depends on. Nobody listens here: this says how loud, not how good.
// It loads the sound modules, not the game: who calls a sound, and how often, is not tested (part 1 names what nobody calls).
//   node tests/sound.mjs           about two minutes; fails on clipping, silence, NaN, missing files, a sound off its level
//   node tests/sound.mjs --tune    also prints the gain each take and each loop would need to hit its target
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tune = process.argv.includes('--tune');
let failed = 0; const check = (ok, text) => { if (!ok) failed++; console.log(`${ok ? '  ok ' : 'FAIL '} ${text}`); };
const f = (v) => (Number.isFinite(v) ? v.toFixed(1) : String(v)), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const server = await serve(0), port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const errors = []; let page = null, shut = false, lostFile = false;

// In the page: the game's sound modules, a seeded Math.random and the measuring tools.
async function tools() {
  let seed = 7; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const reseed = (n) => { seed = n; };   // the same draws again, for two renders that must differ in one thing only
  const { GameAudio } = await import('/src/audio.js'), S = await import('/src/sounds.js'), { Fear } = await import('/src/fear.js'), { TUNE } = await import('/src/tuning.js'), M = await import('/src/maze.js');
  const SR = 48000, shared = new S.Sounds(), empty = new S.Sounds(); empty.done = Promise.resolve();
  await shared.load(new OfflineAudioContext(1, 1, SR));
  const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } return y; };
  const kw = (x) => biquad(biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621);
  // a laptop's speakers: nothing under 200 Hz
  const lap = (x) => { for (const q of [0.5412, 1.3066]) { const w = 2 * Math.PI * 200 / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; x = biquad(x, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0); } return x; };
  // Loudest 400 ms and peak between two times; mean: over all of it.
  const measure = (buf, a = 0, b = buf.duration, { laptop = false, mean = false } = {}) => {
    const i0 = Math.round(a * SR), i1 = Math.min(buf.length, Math.round(b * SR)); let peak = 0, bad = false; const pow = new Float64Array(i1 - i0 + 1);
    for (let c = 0; c < 2; c++) {
      let x = buf.getChannelData(c); for (let i = i0; i < i1; i++) { const v = Math.abs(x[i]); if (!(v < 1e3)) bad = true; if (v > peak) peak = v; }
      x = kw(laptop ? lap(x) : x); for (let i = i0; i < i1; i++) pow[i - i0 + 1] += x[i] * x[i];
    }
    for (let i = 1; i < pow.length; i++) pow[i] += pow[i - 1];
    const w = Math.min(mean ? 1e12 : 0.4 * SR, pow.length - 1); let m = 0; for (let i = w; i < pow.length; i += 48) m = Math.max(m, pow[i] - pow[i - w]);
    return { lufs: -0.691 + 10 * Math.log10(m / w + 1e-12), peak: db(peak), bad };
  };
  // Runs `step(audio, t)` thirty times a second (it calls audio.update itself if it wants to), returns the finished sound.
  // sounds: the loaded files to play from (default: all of them; clips false: none, so the computed sounds play).
  const render = async (dur, step, { clips = true, before, sounds } = {}) => {
    const off = new OfflineAudioContext(2, Math.round(dur * SR), SR); window.AudioContext = function () { return off; };
    const a = new GameAudio(); a.sounds = sounds || (clips ? shared : empty); a.start(); before?.(a);
    for (let k = 1; k < dur * 30 - 1; k++) off.suspend(k / 30).then(() => { try { step(a, k / 30, k); } finally { off.resume(); } });
    return off.startRendering();
  };
  const P = { speed: 0, flow: 0, boost: 0, abyss: 1, power: 0, maze: true, engine: 0 };
  // n plays of one take, `gap` apart; loudness as the energy mean of them. The first comes 0.3 s in: before that the limiter
  // has not settled, and a short sound reads up to 1.7 dB low.
  const plays = async (call, len, n, clips = true) => {
    const first = 9, gap = Math.round((len + 1.5) * 30), at = (i) => (first + i * gap) / 30 - 0.05;
    const buf = await render(at(n) + 0.15, (a, t, k) => { a.update(1 / 30, P); if (k >= first && (k - first) % gap === 0) call(a); }, { clips });
    let e = 0, peak = -200, bad = false; for (let i = 0; i < n; i++) { const m = measure(buf, at(i), at(i + 1)); e += 10 ** (m.lufs / 10); peak = Math.max(peak, m.peak); bad ||= m.bad; }
    return { lufs: 10 * Math.log10(e / n), peak, bad };
  };
  // A take as the table has it, with none of the variation in level and speed that play() draws.
  const plain = (fn) => (a) => { const real = Math.random; Math.random = () => 0.5; try { return fn(a); } finally { Math.random = real; } };
  // The way in and on through the real maze, in path metres from the caged Stare. bars: where it passes the cage (the first
  // scare). after(speed, t): how far off someone is t seconds after the scare, who went on at that speed once the hand let go.
  let WAY = { dist: [], bars: -1 };   // as it stays if the maze no longer has these: the parts that need the way say so
  try {
    const cage = M.ENEMIES.find((e) => e.sealed && e.kind === 'watcher').route[0], field = M.distanceField(...cage), way = [M.START]; for (let c = M.START, i = 0; i < 500 && (c = M.stepToExit(...c)); i++) way.push(c);
    const dist = way.map((c) => field[M.idx(...c)]), bars = dist.indexOf(Math.min(...dist)), GRAB = 0.8;   // GRAB: mazeRun.js
    WAY = { cage, dist, bars, after: (speed, t) => dist[Math.min(dist.length - 1, bars + Math.round(Math.max(0, t - GRAB) * speed / M.CELL))] };
  } catch (e) { /* parts 8 and 9 */ }
  // A stand-in for stalkers.js with one beast. What it lets through is the rule of Stalkers.sound: nothing beyond its range.
  const stage = (beast) => ({ list: [beast], holding: false, chasing: null, sound: (e, fn, range = 46) => { const v = Math.max(0, Math.min(1, 1 - e.pathDist / range)) ** 1.5; if (v > 0.01) return fn(-0.5, v, !e.los, Math.max(0, Math.min(1, 1 - (e.pathDist - 1) / 4))); } });
  // Volume and closeness as stalkers.js gives them at d metres (closeness by straight distance when it is in sight).
  const vol = (d, range) => Math.max(0, 1 - d / range) ** 1.5, close = (d) => Math.max(0, Math.min(1, 1 - (d - 1) / 4));
  Object.assign(window, { GameAudio, S, Fear, TUNE, shared, measure, render, plays, plain, reseed, P, SR, WAY, stage, vol, close });
}
async function open() {
  page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !(lostFile && /404/.test(m.text())) && errors.push(m.text()));
  await page.goto(`http://localhost:${port}/package.json`);   // any page of the same address: the game itself is not started
  await page.evaluate(tools);
}
// One answer from the page. A throw, or no answer in `secs`, is one FAIL: the page is replaced and the test goes on.
async function ask(what, fn, arg, secs = 120) {
  if (shut) return null; let timer;
  try {
    if (!page) await open().catch((e) => { shut = true; throw new Error(`the page does not open: ${e.message}`); });
    return await Promise.race([page.evaluate(fn, arg), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${secs} s`)), secs * 1000); })]);
  } catch (e) { check(false, `${what}: stopped: ${String(e.message).split('\n')[0]}`); await page?.close().catch(() => {}); page = null; return null; }
  finally { clearTimeout(timer); }
}
// One numbered part. Whatever goes wrong in it is its own FAIL; the parts after it still run.
async function part(title, fn) {
  console.log(`\n${title}`);
  if (shut) { check(false, `${title}: not run, the page does not open`); return; }
  try { await fn(); } catch (e) { check(false, `${title}: stopped: ${String(e.message).split('\n')[0]}`); }
}

// ---- every event, at volume 1, straight ahead: [event, the call, seconds, no computed body]
const CASES = [
  ['blindBreath', "a.blindBreath(0, 1, false, 1)", 3.2], ['blindChase', "{ a.breathN = 0; a.blindBreath(0, 1, false, 1, true); }", 0.9], ['blindChaseHalf', "{ a.breathN = 2; a.blindBreath(0, 1, false, 1, true); }", 0.9],
  ['watcherBreath', "a.watcherBreath(0, 1, false, 1)", 2.6], ['watcherChase', "{ a.breathN = 0; a.watcherBreath(0, 1, false, 1, true); }", 0.9], ['watcherChaseHalf', "{ a.breathN = 2; a.watcherBreath(0, 1, false, 1, true); }", 0.9],
  ['sniff', "a.sniff(0, 1, false, 1)", 1.6], ['jawOpen', "a.jaw(0, 1, 'open', false, 1)", 1], ['jawSnap', "a.jaw(0, 1, 'snap')", 0.5], ['drool', "{ a.droolT = 0; a.drool(0, 1); }", 1],
  ['blindStep', "a.blindStep(0, 1)", 0.6], ['watcherClaws', "a.watcherClaws(0, 1, false)", 0.4], ['watcherClawsFar', "a.watcherClaws(0, 1, true)", 0.4], ['blindClick', "a.blindClick(0, 1, false)", 1], ['blindHunt', "a.blindClick(0, 1, true)", 0.8],
  ['blindCreak', "a.blindCreak(0, 1)", 0.6], ['watcherMoan', "a.watcherMoan(0, 1)", 3], ['watcherMoanLong', "a.watcherMoan(0, 1, false, true)", 4], ['watcherShriek', "a.watcherShriek(0, 1)", 1.4], ['bars', "{ a.barsT = 0; a.barsRattle(0, 1); }", 2.4], ['barsShort', "{ a.barsT = 1e9; a.barsRattle(0, 1); }", 0.6],
  ['howlBlind', "{ a.howls = []; a.howl('blind', 0, 1); }", 1.7], ['howlWatcher', "{ a.howls = []; a.howl('watcher', 0, 1); }", 1.7], ['fallCry', "a.fallCry(0, 1)", 2], ['bodyFall', "a.bodyFall(0, 1)", 1.8],
  ['stoneHit', "a.stoneHit(0, 1, false)", 0.6], ['stonePick', "a.stonePick()", 0.5], ['stoneDrop', "a.stoneDrop(0, 1)", 3.4], ['boardCreak', "{ a.boardN = 0; a.boardCreak(0, 1); }", 0.7], ['boardKnock', "{ a.boardN = 3; a.boardCreak(0, 1); }", 0.5],
  ['stepWalk', "a.footstep(false, 'walk')", 0.4], ['stepRun', "a.footstep(true, 'run')", 0.4], ['stepSneak', "a.footstep(false, 'sneak')", 0.4], ['wetWalk', "a.footstep(false, 'walk', 'wet')", 0.5], ['wetRun', "a.footstep(true, 'run', 'wet')", 0.5], ['wetSneak', "a.footstep(false, 'sneak', 'wet')", 0.5], ['friendStep', "a.friendStep(0, 1)", 0.4],
  ['grab', "a.grab()", 0.8], ['rope', "a.play('rope', a.near(0))", 0.4, 1], ['checkpoint', "a.play('checkpoint', a.near(0))", 1.8, 1], ['caughtOpen', "a.play('caughtOpen', a.dry(0))", 1, 1], ['caughtSnap', "{ a.play('caughtSnap', a.dry(0)); a.tone(160, a.ctx.currentTime + 0.02, 0.18, { vol: 0.45, slideTo: 50, dest: a.dry(0) }); }", 0.5], ['caughtBreath', "a.breath()", 1.1],
  ['chord', "a.wrongChord()", 7], ['wail', "a.wail()", 2.8], ['behind', "a.behind(0)", 1.6], ['drip', "a.drip(0, 1)", 1], ['knock', "a.knock(0, 1)", 1.8], ['scrape', "a.scrape(0, 1)", 2.6], ['drag', "a.drag(0, 1)", 3.6], ['pebble', "a.play('pebble', a.dry(0))", 0.5, 1],
  ['chainCreak', "a.chainCreak(0, 1)", 1.8], ['shardHome', "a.shardHome()", 3], ['ringLock', "a.ringLock(1)", 5], ['endFall', "a.endFall(0)", 1.6],
];
// ---- computed sounds: [name, the call, seconds, lowest, highest LUFS, with the files]
const COMPUTED = [
  ['heartbeat, first', 'a.heartbeat(0.31)', 0.5, -38, -30], ['heartbeat, full', 'a.heartbeat(1)', 0.5, -28, -21], ['pant', 'a.pant(1)', 1, -32, -22], ["gasp", "a.fearVoice('gasp')", 0.6, -32, -20], ["cry", "a.fearVoice('cry')", 1, -32, -20], ["sob", "a.fearVoice('sob')", 0.8, -34, -22], ["whimper", "a.fearVoice('whimper')", 1.2, -34, -22], ["moan", "a.fearVoice('moan')", 1.4, -34, -22],
  ['hold: catch', "a.holdBreath('catch')", 0.5, -42, -28], ['hold: release', "a.holdBreath('release')", 1.1, -44, -28], ['torch on', 'a.torch(true)', 0.5, -37, -31], ['torch off', 'a.torch(false)', 0.4, -42, -34], ['throw', 'a.stoneThrow()', 0.4, -46, -36], ['you fall', 'a.playerFall()', 1.5, -23, -17], ['scan in the maze', 'a.scanPing(1)', 2.4, -24, -17],
  ['step, chapter 1', 'a.footstep(false)', 0.3, -46, -36], ['rope', 'a.rope()', 0.5, -44, -28], ['rope, no files', 'a.rope()', 0.5, -44, -28, false], ['checkpoint, all', 'a.checkpoint()', 2.5, -37, -30], ['checkpoint, no files', 'a.checkpoint()', 2.5, -44, -30, false],
  ['the shard leaves', 'a.shardLeave()', 2.6, -36, -26], ['the beam', 'a.beamLight()', 5, -28, -20], ['the beam, no files', 'a.beamLight()', 5, -30, -20, false],
];

await part('1 files', async () => {
  const S = await ask('the clip table', () => { const used = new Set(), add = (t) => (typeof t === 'function' ? t() : t).forEach((l) => used.add(l.clip)); for (const e of Object.values(S.EVENTS)) for (let i = 0; i < 12; i++) Array.isArray(e.takes) ? e.takes.forEach(add) : add(e.takes); return { clips: S.CLIPS, loops: Object.keys(S.LOOPS), music: S.MUSIC.clip, used: [...used], failed: shared.failed, events: Object.keys(S.EVENTS) }; });
  if (S) {
    const dir = path.join(root, 'assets/audio/game'), files = fs.readdirSync(dir).map((n) => n.replace('.mp3', '')), size = fs.readdirSync(dir).reduce((s, n) => s + fs.statSync(path.join(dir, n)).size, 0), all = [...S.clips, ...S.loops, S.music];
    check(!S.failed.length, `all ${all.length} files load and decode ${S.failed.join(' ')}`);
    check(files.every((n) => all.includes(n)) && all.every((n) => files.includes(n)), 'the folder holds exactly the clips in the table');
    check(S.used.every((c) => S.clips.includes(c)) && S.clips.every((c) => S.used.includes(c)), `every clip is used, and every clip used is loaded ${S.clips.filter((c) => !S.used.includes(c))}`);
    check(size < 1.75e6, `size ${(size / 1024).toFixed(0)} kB (limit 1.75 MB, half of it the music)`);
    const missing = S.events.filter((k) => !CASES.some((c) => c[0] === k)); check(!missing.length, `every event in the table is measured ${missing}`);
  }
  // Each build by itself: the finished files and nothing else under assets/.
  const desktop = JSON.parse(read('package.json')).build.files.filter((n) => n.startsWith('assets')), phone = [...read('scripts/build-www.mjs').matchAll(/['"`](assets[^'"`]*)['"`]/g)].map((m) => m[1]);
  check(desktop.join() === 'assets/audio/game/**', `the desktop build takes the finished files and never raw/ (${desktop})`);
  check(phone.length > 0 && phone.every((n) => n === 'assets/audio/game'), `the phone build copies the finished files and never raw/ (${[...new Set(phone)]})`);
  // Not a check, a list to read: a sound nobody asks for is in the files and in this test, and never in the game.
  const src = fs.readdirSync(path.join(root, 'src')).filter((n) => n.endsWith('.js') && !['audio.js', 'sounds.js'].includes(n)).map((n) => read(`src/${n}`)).join('\n');
  const methods = [...new Set([...CASES, ...COMPUTED].flatMap((c) => [...c[1].matchAll(/a\.(\w+)\(/g)].map((m) => m[1])))].filter((m) => !['play', 'near', 'dry', 'tone'].includes(m));
  const idle = methods.filter((m) => !new RegExp(`\\.${m}\\??\\.?\\(|['"]${m}['"]`).test(src));
  console.log(`      no caller in src/: ${idle.join(', ') || 'none'}${/['"]wet['"]/.test(src) ? '' : '; no step is asked for on a wet surface'}`);
});

await part('2 every event, at volume 1, straight ahead', async () => {
  console.log('event              take  target   LUFS   peak    computed');
  for (const [name, call, len, noBody] of CASES) {
    const r = await ask(name, async ([name, call, len, noBody]) => {
      const e = S.EVENTS[name], f = new Function('a', call), rows = [], T = e.takes, g = e.gain, list = Array.isArray(T);
      for (let i = 0; i < (list ? T.length : 1); i++) { if (list) { e.takes = [T[i]]; e.gain = [Array.isArray(g) ? g[i] : g]; } rows.push({ ...await plays(f, len, list ? 3 : 6), gain: Array.isArray(g) ? g[i] : g }); }
      e.takes = T; e.gain = g; return { lufs: e.lufs, rows, body: noBody ? null : await plays(f, len, 3, false) };
    }, [name, call, len, noBody], 60);
    if (!r) continue;
    r.rows.forEach((m, i) => {
      const ok = Math.abs(m.lufs - r.lufs) < 2.5 && m.peak < -2.5 && !m.bad; if (!ok) failed++;
      // without its files an event is still that event: not lost (14 dB under) and not something louder (7 dB over)
      const b = !i && r.body, bad = b && (b.bad || b.peak > -2.5 || b.lufs < r.lufs - 14 || b.lufs > r.lufs + 7); if (bad) failed++;
      console.log(`${ok && !bad ? '  ok ' : 'FAIL '} ${name.padEnd(17)}${r.rows.length > 1 ? i + 1 : ' '}  ${r.lufs}   ${m.lufs.toFixed(1)}  ${m.peak.toFixed(1).padStart(5)}  ${b ? `${b.lufs.toFixed(1)} / ${b.peak.toFixed(1)}` : ''}${tune ? `   gain ${m.gain} -> ${(m.gain * 10 ** ((r.lufs - m.lufs) / 20)).toPrecision(3)}` : ''}`);
    });
  }
});

await part('3 computed sounds', async () => {
  for (const [name, call, len, lo, hi, clips = true] of COMPUTED) {
    const m = await ask(name, ([c, l, clips]) => plays(new Function('a', c), l, 3, clips), [call, len, clips], 60);
    if (m) check(m.lufs > lo && m.lufs < hi && m.peak < -3 && !m.bad, `${name.padEnd(20)} ${m.lufs.toFixed(1)} LUFS, peak ${m.peak.toFixed(1)}`);
  }
});

let bed = null;   // the bed's levels, for the parts that compare with it
await part('4 the bed, the wind and their loops', async () => {
  const r = bed = await ask('the bed', async () => {
    const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs;
    // the loops as the game starts them: speed, and where they go round
    const made = []; await render(0.5, (a, t, k) => { if (k !== 3) return; const make = a.ctx.createBufferSource.bind(a.ctx); a.ctx.createBufferSource = () => { const s = make(); made.push(s); return s; }; a.mazeBed(1, 0.5); a.wind(0, 1); a.ctx.createBufferSource = make; });
    out.src = Object.keys(S.LOOPS).map((n) => { const s = made.find((s) => s.buffer === shared.buf.get(n)); return { n, rate: s ? +s.playbackRate.value.toFixed(4) : 0, round: !!s && s.loop && Math.abs(s.loopStart - 0.1) < 1e-6 && Math.abs(s.loopEnd - 0.1 - S.LOOPS[n]) < 1e-6 }; });
    // each loop by itself (what is computed under it silenced) for one whole round: its loudest moment is what the table's
    // level means; and the same with all of it
    out.loops = {};
    for (const [n, call] of [['bed', (a) => a.mazeBed(1, 0)], ['deep', (a) => a.mazeBed(1, 1)], ['wind', (a) => a.wind(0, 1)]]) {
      const end = 13 + S.LOOPS[n] / (out.src.find((s) => s.n === n).rate || 1) + 0.5, alone = await render(end + 0.1, (a) => { a.update(1 / 30, P); call(a); a.bedG?.disconnect(); }), all = n === 'wind' ? alone : await render(end + 0.1, (a) => { a.update(1 / 30, P); call(a); }), m = measure(alone, 13, end);
      out.loops[n] = { loudest: m.lufs, mean: M(alone, 13, end, { mean: true }), peak: m.peak, all: M(all, 13, end), allMean: M(all, 13, end, { mean: true }), gain: S.LOOP_GAIN[n] };
    }
    // in play: bed and wind for a whole round, and what a laptop gives of it; without the files
    const still = (depth) => render(39, (a) => { a.update(1 / 30, P); a.mazeBed(1, depth); a.wind(0, 0.5); a.ambLevel(1); });
    const up = await still(0), deep = await still(1); out.bed = M(up, 13, 38.9, { mean: true }); out.bedLap = M(up, 13, 38.9, { mean: true, laptop: true }); out.deep = M(deep, 13, 38.9, { mean: true }); out.deepLap = M(deep, 13, 38.9, { mean: true, laptop: true });
    const cold = await render(8, (a) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); }, { clips: false }); out.bedComputed = M(cold, 5, 8, { mean: true });
    // the bed dips under a stone: the same half second with the dip and without it
    const dip = async (on) => { reseed(5); return M(await render(7, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); if (on && k === 180) a.duck(0.5, 0.6); }), 6.15, 6.6); }; out.duck = await dip(true) - await dip(false);
    // the caves outside the maze, a whole round each
    for (const [n, kind, k] of [['swing', 'swing', 0], ['climb', 'climb', 0.2], ['top', 'climb', 1]]) out[n] = M(await render(39, (a) => { a.update(1 / 30, P); a.caveAmbience(1 / 30, kind, k); }), 13, 38.9, { mean: true });
    // where a loop goes round, the sound must go on as if nothing happened
    out.seam = Object.entries(S.LOOPS).map(([n, len]) => { const b = shared.buf.get(n), d = b.getChannelData(0), i = Math.round(0.1 * b.sampleRate), j = i + Math.round(len * b.sampleRate); let e = 0, s = 0; for (let q = -400; q < 400; q++) { e += (d[i + q] - d[j + q]) ** 2; s += d[i + q] ** 2; } return `${n} ${(10 * Math.log10(e / s)).toFixed(0)}`; });
    return out;
  }, null, 180);
  if (!r) return;
  // The plan: the bed at 0.8 and the deep bed at 0.85 of their speed (their files are filtered for that), the wind as it is.
  check(r.src.every((s) => s.rate === { bed: 0.8, deep: 0.85, wind: 1 }[s.n] && s.round), `the loops play at the speed their files were cut for: ${r.src.map((s) => `${s.n} ${s.rate}`).join(', ')}`);
  for (const [n, want] of [['bed', -36], ['deep', -33], ['wind', -38]]) { const l = r.loops[n]; check(Math.abs(l.loudest - want) < 2.5 && l.peak < -2.5, `${n}: loudest ${f(l.loudest)} (aim ${want}), average ${f(l.mean)}, peak ${f(l.peak)}${n === 'wind' ? '' : `; with its drone ${f(l.all)}, average ${f(l.allMean)}`}${tune ? `   gain ${l.gain} -> ${(l.gain * 10 ** ((want - l.loudest) / 20)).toPrecision(3)}` : ''}`); }
  check(r.bed < -33 && r.bed > -39 && r.deep > r.bed && r.deep < -29, `bed with wind ${f(r.bed)} (laptop ${f(r.bedLap)}), deep ${f(r.deep)} (laptop ${f(r.deepLap)}), computed ${f(r.bedComputed)}`);
  check(r.swing > -46 && r.swing < -34 && r.climb > -46 && r.top > r.climb, `swing cave ${f(r.swing)}, foot of the climb ${f(r.climb)}, top ${f(r.top)}`);
  check(r.seam.every((s) => +s.split(' ')[1] < -12), `loop seams, difference in dB: ${r.seam.join(', ')}`);
});

await part('5 steps and the stone', async () => {
  const r = await ask('steps', async () => {
    const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs;
    const row = async (every, call) => { const b = await render(6, (a, t, k) => { a.update(1 / 30, P); if (k % Math.round(every * 30) === 0) call(a); }); return { lufs: M(b, 1, 6), lap: M(b, 1, 6, { laptop: true }) }; };
    out.walk = await row(0.57, (a) => a.footstep(false, 'walk')); out.run = await row(0.35, (a) => a.footstep(true, 'run')); out.sneak = await row(0.8, (a) => a.footstep(false, 'sneak'));
    // the stone 12 m away (0.7 as mazeRun gives it), with the bed left out: how loud is it itself
    out.stone = await row(1.5, (a) => a.stoneHit(0, 0.7, false));
    return out;
  });
  if (!r) return;
  check(r.run.lufs - r.walk.lufs > 3 && r.walk.lufs - r.sneak.lufs > 3, `steps in a row: sneaking ${f(r.sneak.lufs)}, walking ${f(r.walk.lufs)}, running ${f(r.run.lufs)}`);
  if (!bed) { check(false, 'steps and the stone against the bed: the bed was not measured'); return; }
  check(r.walk.lap > bed.bedLap - 3 && r.run.lap > bed.bedLap + 3, `on a laptop, against the bed at ${f(bed.bedLap)}: sneaking ${f(r.sneak.lap)}, walking ${f(r.walk.lap)}, running ${f(r.run.lap)}`);
  check(bed.duck < -4 && r.stone.lap > bed.bedLap + bed.duck + 3, `the stone at 12 m ${f(r.stone.lufs)} (laptop ${f(r.stone.lap)}), the bed dips ${f(bed.duck)} dB under it`);
});

await part('6 the beasts, near and far', async () => {
  const r = await ask('the beasts', async () => {
    const out = {}, T = TUNE.maze, tail = (b, len) => measure(b, 0.3 + len + 0.15, 0.3 + len + 0.55).lufs;
    // At your face is where a sniffing beast stops (sniffStop), not nearer; then at 8 m, and 4 m round a corner.
    // Plain takes, so that the distances can be compared. drop: what the plan's curve for a breath takes off the table's level.
    for (const [kind, breath] of [['blind', 'blindBreath'], ['watcher', 'watcherBreath']]) {
      const stop = T[kind].sniffStop, drop = 20 * Math.log10(vol(stop, T.breathDist) ** 0.6 * (1 + 0.9 * close(stop)) / 1.9);
      const at = async (d, muf) => (await plays(plain((a) => a[breath](0, vol(d, T.breathDist), muf, close(d))), 3.2, 1)).lufs;
      // dry: once it has ended nothing of it is left (through the cave echo it comes back 0.37 s later)
      let len = 0; const one = await render(5, (a, t, k) => { a.update(1 / 30, P); if (k === 9) len = plain((a) => a[breath](0, vol(stop, T.breathDist), false, close(stop)))(a); });
      out[kind] = { stop, drop, table: S.EVENTS[breath].lufs, face: measure(one, 0.25, 0.3 + (len || 1) + 0.1).lufs, left: tail(one, len || 1), far: await at(8, false), corner: await at(4, true) };
      out[kind].voice = (await plays((a) => (kind === 'blind' ? a.blindStep(0, vol(4, 46), true) : a.watcherClaws(0, vol(4, 46), true)), 0.6, 3)).lufs;
    }
    // the snorts and the jaw at your face (range 10, as stalkers.js asks for them): dry as well
    const stop = T.blind.sniffStop;
    for (const [n, call] of [['sniff', (a) => a.sniff(0, vol(stop, 10), false, close(stop))], ['jaw', (a) => a.jaw(0, vol(stop, 10), 'open', false, close(stop))]]) {
      let len = 0; const b = await render(4, (a, t, k) => { a.update(1 / 30, P); if (k === 9) len = plain(call)(a); });
      out[n] = { lufs: measure(b, 0.25, 0.3 + (len || 1) + 0.1).lufs, left: tail(b, len || 1) };
    }
    // The lengths the callers wait for: with the files, without them, and of a sound too far off to be heard.
    out.len = {};
    for (const clips of [true, false]) {
      const L = out.len[clips ? 'files' : 'computed'] = {};
      await render(0.5, (a, t, k) => {
        if (k !== 9) return; a.breathN = 0;
        Object.assign(L, { blindBreath: a.blindBreath(0, 1, false, 1), watcherBreath: a.watcherBreath(0, 1, false, 1), blindChase: a.blindBreath(0, 1, false, 1, true), watcherChase: a.watcherBreath(0, 1, false, 1, true),
          sniff: a.sniff(0, 1, false, 1), jawOpen: a.jaw(0, 1, 'open', false, 1), jawSnap: a.jaw(0, 1, 'snap'), fallCry: a.fallCry(0, 1, false), bodyFall: a.bodyFall(0, 1), howlBlind: a.howl('blind', 0, 1, false), howlWatcher: a.howl('watcher', 0, 1, false), stoneDrop: a.stoneDrop(0, 1), boardCreak: a.boardCreak(0, 1), playerFall: a.playerFall() });
        L.unheard = [a.blindBreath(0, 0, false), a.watcherBreath(0, 0, false), a.sniff(0, 0, false), a.jaw(0, 0), a.jaw(0, 1, 'snap'), a.fallCry(0, 0, false), a.bodyFall(0, 0), a.howl('blind', 0, 0, false), a.stoneDrop(0, 0), a.boardCreak(0, 0)];
      }, { clips });
    }
    // saliva: asked for at every drop that lands, sounding at most every 1.8 s
    for (const clips of [true, false]) { let n = 0; await render(3.6, (a, t, k) => { if (k === 3) { const play = a.play.bind(a); a.play = (name, ...x) => { if (name === 'drool') n++; return play(name, ...x); }; } if (k >= 9 && k < 99 && k % 3 === 0) a.drool(0, 1); }, { clips }); (out.drool ||= []).push(n); }
    return out;
  }, null, 180);
  if (!r) return;
  for (const k of ['blind', 'watcher']) {
    const b = r[k];
    check(Math.abs(b.face - b.table - b.drop) < 1.5 && b.face - b.far > 7 && b.left < -70, `${k}: at your face (${b.stop} m) ${f(b.face)} (the table's ${b.table}, less ${f(-b.drop)} dB for the distance) and dry (${f(b.left)} left of it), at 8 m ${f(b.far)}`);
    check(!bed ? false : Math.max(b.corner, b.voice) > bed.bed - 3, `${k}, 4 m round a corner: breath ${f(b.corner)}, steps ${f(b.voice)}${bed ? `, against the bed at ${f(bed.bed)}` : ': the bed was not measured'}`);
  }
  check(r.sniff.left < -70 && r.jaw.left < -70 && r.sniff.lufs > -34 && r.jaw.lufs > -34, `at your face the snorts ${f(r.sniff.lufs)} and the jaw ${f(r.jaw.lufs)} are dry (${f(r.sniff.left)}, ${f(r.jaw.left)} left of them)`);
  for (const [n, L] of Object.entries(r.len)) {
    const { unheard, ...heard } = L, bad = Object.entries(heard).filter(([, v]) => !(Number.isFinite(v) && v > 0.1)).map(([k, v]) => `${k} ${v}`);
    check(!bad.length && heard.blindChase < 1 && heard.watcherChase < 1 && unheard.every((v) => v === 0), `lengths, ${n}: ${Object.entries(heard).map(([k, v]) => `${k} ${Number.isFinite(v) ? v.toFixed(2) : v}`).join(', ')}; unheard, or a second snap at once: ${[...new Set(unheard.map(String))].join(' ')}`);
  }
  check(r.drool.every((n) => n === 2), `thirty drops of saliva in 3 s: ${r.drool.join(' and ')} of them sound (files, computed)`);
});

await part('7 the landing', async () => {
  const r = await ask('the landing', async () => {
    const M = (b, a, z) => measure(b, a, z).lufs;
    // the air stops, and comes back to half; the one drip is 3 s after the landing
    const enter = await render(12, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1); if (k === 90) a.mazeEnter(); if (k === 330) a.hush(0); });
    return { before: M(enter, 2, 3), hush: M(enter, 4.3, 5.4), drip: M(enter, 5.95, 6.75), after: M(enter, 9.5, 10.9) };
  });
  if (!r) return;
  check(r.hush < -50 && r.after < r.before - 3 && r.after > r.before - 12, `landing: ${f(r.before)}, in the hush ${f(r.hush)}, back at ${f(r.after)}`);
  check(r.drip > -45 && r.drip < -37, `the one drip after it is heard: ${f(r.drip)}`);
});

let scare = null;   // the first scare's level, for the flying that must stay under it
await part('8 the first scare', async () => {
  const r = await ask('the first scare', async () => {
    if (WAY.bars < 0) throw new Error('no way in past a caged Stare: has src/maze.js changed?');
    const out = { bars: WAY.dist[WAY.bars] }, T = TUNE.maze, cage = (dead) => ({ id: 'w0', kind: 'watcher', sealed: true, pathDist: 99, los: false, state: 'patrol', route: [WAY.cage], dead });
    // As the game plays it, with the real Fear: he walks in, the scare, and he walks on. side: where the shriek comes from
    // (0 when the view has turned to it, 1 from his right). Shriek, snap and bars as the table has them, the rest as drawn.
    const scene = async (side) => {
      const w = cage(), st = stage(w), heard = [], pants = []; let fear, t0 = 0; reseed(11);
      const buf = await render(16, (a, t, k) => {
        a.update(1 / 30, P); a.mazeBed(1); a.wind(0, 0.5); a.ambLevel(1);
        if (k === 1) { fear = new Fear(a); for (const m of ['grab', 'wrongChord', 'wail', 'behind', 'fearVoice']) { const real = a[m].bind(a); a[m] = (...x) => { heard.push([+(t0 ? a.ctx.currentTime - t0 : 0).toFixed(1), m, x[0]].join(' ')); return real(...x); }; } const pant = a.pant.bind(a); a.pant = (v) => { if (t0) pants.push(+(a.ctx.currentTime - t0).toFixed(2)); return pant(v); }; }
        if (k < 60) w.pathDist = out.bars + (2 - t) * T.walk;
        if (k === 60) { t0 = t; Object.assign(w, { pathDist: out.bars, los: true, state: 'chase' }); fear.scare(1); plain(() => { a.watcherShriek(side, 1, false); a.jaw(0, 1, 'snap'); a.barsRattle(0, 1); })(); }
        if (k > 60) w.pathDist = WAY.after(T.walk, t - t0);
        fear.update(1 / 30, st);
      });
      return { ...measure(buf, 1.9, 4), heard, pants };
    };
    out.ahead = await scene(0); out.right = await scene(1);
    // The breath from the cage, without rendering: when it comes, and how far off he is by then. speed 0: he stays.
    const breath = (speed, dead) => {
      const w = cage(dead), st = stage(w), got = [], A = new Proxy({ enterT: 0 }, { get: (o, k) => (k in o ? o[k] : () => { got.push(k); }), set: (o, k, v) => { o[k] = v; return true; } }), fear = new Fear(A);
      Object.assign(w, { pathDist: out.bars, los: true, state: 'chase' }); fear.scare(1);
      for (let k = 1; k <= 14 * 30; k++) { w.pathDist = WAY.after(speed, k / 30); const n = got.length; fear.update(1 / 30, st); if (got.slice(n).includes('behind')) return `${(k / 30).toFixed(1)} s, ${w.pathDist.toFixed(0)} m`; }
      return null;
    };
    out.behind = { 'staying': breath(0), 'sneaking on': breath(T.sneak), 'walking on': breath(T.walk), 'running on': breath(T.run) };
    out.unfair = [breath(T.walk, true), breath(40)];   // from a dead one; from further than it could carry
    return out;
  });
  if (!r) return;
  scare = r.ahead;
  for (const [n, s] of [['ahead', r.ahead], ['from his right', r.right]]) check(s.lufs > -20 && s.lufs < -13 && s.peak < -1, `the first scare, the shriek ${n}: ${f(s.lufs)}, peak ${f(s.peak)}`);
  console.log(`      after it: ${r.ahead.heard.join(', ')}`);
  check(['grab', 'wrongChord', 'wail', 'behind'].every((m) => r.ahead.heard.some((h) => h.includes(m))), 'the hand, the chord, the wail and the breath from the cage all come for one who walks on');
  // His panting is the same kind of sound as that breath and louder: while it breathes (4 s, 1.2 s long) he must not start one.
  const at = +(r.ahead.heard.find((h) => h.includes('behind')) || 'x').split(' ')[0], over = r.ahead.pants.filter((t) => t > at && t < at + 1.2), n = r.ahead.pants.length;
  check(Number.isFinite(at) && !over.length && n > 8, `he pants ${n} times in the 14 s after the scare, and not while the cage breathes (${over.length ? `at ${over.join(', ')} s` : 'none between ' + at + ' and ' + (at + 1.2).toFixed(1) + ' s'})`);
  check(Object.values(r.behind).every(Boolean) && r.unfair.every((v) => v === null), `the breath from the cage (${r.bars} m at the scare): ${Object.entries(r.behind).map(([k, v]) => `${k} ${v || 'never'}`).join('; ')}; from a dead one, or 40 m a second away: ${r.unfair.map((v) => v || 'never').join(', ')}`);
});

await part('9 fear: the ring, the heart and the cues of a scare', async () => {
  const r = await ask('fear', () => {
    if (WAY.bars < 0) throw new Error('no way in past a caged Stare: has src/maze.js changed?');
    const out = {}, DT = 1 / 30, far = WAY.dist[0], near = WAY.dist[WAY.bars], walk = TUNE.maze.walk;
    const quiet = (beats = []) => ({ beats, enterT: 0, hush() {}, heartbeat: (v) => beats.push(v), pant() {}, fearVoice() {}, grab() {}, wrongChord() {}, wail() {}, behind() {} });
    // The red ring beside one that cannot come, or that sleeps: he waits 8 s where he landed, walks up to it, stays 10 s,
    // is away 10 s, and comes back. ring: [after the wait, on arrival, after the stay, away, back]; heart: how hard it beats
    // 3 s into the stay and at the end of it.
    const ring = (beast) => {
      const A = quiet(), fear = new Fear(A), st = stage(beast); let look;
      const go = (secs, d) => { for (let t = 0; t < secs; t += DT) { beast.pathDist = typeof d === 'function' ? d(t) : d; look = fear.update(DT, st); } return +look.ring.toFixed(2); };
      const ring = [go(8, far), go((far - near) / walk, (t) => far - t * walk)]; go(3, near); const early = A.beats.at(-1); ring.push(go(7, near)); const late = A.beats.at(-1);
      return { ring: [...ring, go(10, far), go(1, near)], heart: [+early.toFixed(2), +late.toFixed(2)] };
    };
    out.cage = ring({ id: 'w0', kind: 'watcher', sealed: true, los: false, state: 'patrol', route: [WAY.cage] });
    out.sleeper = ring({ id: 'b1', kind: 'blind', los: false, state: 'patrol', route: [[9, 16]] });
    // busy: while cues of a scare are still waiting (the radio lines wait for it); an encounter alone is not one
    const fear = new Fear(quiet()), st = stage({ id: 'w0', kind: 'watcher', sealed: true, pathDist: near, los: true, state: 'chase', route: [WAY.cage] });
    fear.encounter(); const idle = fear.busy; fear.scare(1); const on = fear.busy; let t = 0; while (fear.busy && t < 30) { fear.update(DT, st); t += DT; }
    fear.scare(0.85); const again = fear.busy; fear.reset(); out.busy = { idle, on, until: +t.toFixed(1), again, reset: fear.busy };
    return out;
  });
  if (!r) return;
  for (const k of ['cage', 'sleeper']) { const [wait, arrive, stay, away, back] = r[k].ring, [early, late] = r[k].heart; check(wait > 0.95 && arrive > 0.9 && stay < 0.6 && away > 0.95 && back > 0.9 && early > late + 0.05, `the ring by the ${k}: ${wait} after a wait far off, ${arrive} on reaching it, ${stay} after 10 s there, ${away} away again, ${back} back; his heart there ${early}, then ${late}`); }
  const b = r.busy; check(b.idle === false && b.on === true && b.until > 4 && b.until < 15 && b.again === true && b.reset === false, `Fear.busy: ${b.idle} at an encounter, ${b.on} from the first scare for ${b.until} s, ${b.again} when caught, ${b.reset} after a reset`);
});

await part('10 outside the maze', async () => {
  const r = await ask('outside the maze', async () => {
    const out = {}, fly = { speed: 45, flow: 0.6, boost: 0, abyss: 0, power: 1, maze: false, engine: 1 };
    const cruise = await render(14, (a) => a.update(1 / 30, fly)), boost = await render(14, (a) => a.update(1 / 30, { ...fly, boost: 1, speed: 60, flow: 1 })); out.cruise = measure(cruise, 6, 14); out.boost = measure(boost, 6, 14);
    for (const m of ['gate', 'pickup', 'relic', 'scanPing', 'click', 'sonicBoom', 'shatter', 'thud']) { const b = await render(7, (a, t, k) => { a.update(1 / 30, { ...fly, engine: 0 }); if (k === 60) { a.pad.flat().forEach((o) => o.disconnect()); a.nextT = 1e9; } if (k === 150) a[m](1); }); out[m] = measure(b, 4.9, 7); }
    // a friend's, from far off: the same sound at a quarter of the volume
    out.friend = {};
    for (const m of ['shatter', 'pickup', 'scanPing']) { const lv = []; for (const v of [1, 0.25]) { reseed(3); lv.push(measure(await render(3, (a, t, k) => { a.update(1 / 30, P); if (k === 9) a[m](v); }), 0.25, 3).lufs); } out.friend[m] = lv[1] - lv[0]; }
    return out;
  });
  if (!r) return;
  check(!!scare && r.cruise.lufs < scare.lufs - 3 && r.boost.lufs < scare.lufs - 1, `flying ${f(r.cruise.lufs)}, boosting ${f(r.boost.lufs)}: quieter than the scare${scare ? '' : ' (which was not measured)'}`);
  // gate, pick-up, relic and the scan outside the maze belong at the plan's -26 to -24; the others have no level in the plan
  for (const m of ['gate', 'pickup', 'relic', 'scanPing']) check(r[m].lufs > -28 && r[m].lufs < -22 && r[m].peak < -2, `${m} ${f(r[m].lufs)}, peak ${f(r[m].peak)}`);
  for (const m of ['click', 'sonicBoom', 'shatter', 'thud']) check(r[m].lufs > -40 && r[m].lufs < -14 && r[m].peak < -2, `${m} ${f(r[m].lufs)}, peak ${f(r[m].peak)}`);
  check(Object.values(r.friend).every((d) => Math.abs(d + 12) < 1), `a friend's sound at a quarter of the volume: ${Object.entries(r.friend).map(([k, d]) => `${k} ${f(d)} dB`).join(', ')}`);
});

await part('11 caught, a chase, everything at once', async () => {
  const r = await ask('caught', async () => {
    const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs;
    // caught: jaw, snap, breath, and nothing left of it when the light is back; the bus opens again. With the files and without.
    for (const clips of [true, false]) { let bus = 0; const b = await render(5, (a, t, k) => { a.update(1 / 30, P); if (k === 30) { a.caught(); a.breath(); } if (k === 148) bus = a.sfx.gain.value; }, { clips }); out[clips ? 'caught' : 'caughtBare'] = { open: M(b, 1, 1.8), snap: M(b, 1.83, 2.15), snapPeak: measure(b, 1.83, 2.15).peak, breath: M(b, 2.2, 3.1), after: M(b, 3.5, 4.5), bus }; }
    // a chase: one of each behind you while you run
    const chase = await render(12, (a, t, k) => { a.update(1 / 30, P); a.mazeBed(1); a.ambLevel(1); if (k % 10 === 0) a.footstep(true, 'run'); if (k % 27 === 0) { a.blindBreath(-0.4, 0.8, false, 0.2, true); a.watcherBreath(0.4, 0.8, false, 0.2, true); } if (k % 16 === 0) { a.blindStep(-0.4, 0.8, false); a.watcherClaws(0.4, 0.8, false); } if (k % 40 === 0) a.blindClick(-0.4, 0.8, true, false); }); out.chase = measure(chase, 2, 12);
    // four howls and the hit at once: the worst moment for the limiter
    out.worst = measure(await render(4, (a, t, k) => { a.update(1 / 30, P); if (k === 30) { for (const p of [-1, -0.3, 0.3, 1]) a.howl(p > 0 ? 'watcher' : 'blind', p, 1, false); a.howl('blind', 0, 1); a.bodyFall(0, 1); a.watcherShriek(0, 1); a.barsRattle(0, 1); } }));
    return out;
  });
  if (!r) return;
  const c = r.caught, n = r.caughtBare;
  check(c.open > -25 && c.snap > -26 && c.breath > -28 && c.after < -50 && c.bus > 0.8, `caught: jaw ${f(c.open)}, snap ${f(c.snap)} (peak ${f(c.snapPeak)}), breath ${f(c.breath)}, light back ${f(c.after)}, bus open ${f(c.bus)}`);
  check(n.open > -34 && n.snap > -34 && n.breath > -38 && n.snapPeak < -2.5 && n.after < -50 && n.bus > 0.8, `caught without the files: jaw ${f(n.open)}, snap ${f(n.snap)} (peak ${f(n.snapPeak)}), breath ${f(n.breath)}, light back ${f(n.after)}`);
  check(r.chase.lufs > -26 && r.chase.lufs < -16 && r.chase.peak < -2, `a chase by one of each ${f(r.chase.lufs)}, peak ${f(r.chase.peak)}`);
  check(r.worst.peak < 0 && !r.worst.bad, `everything at once: ${f(r.worst.lufs)}, peak ${f(r.worst.peak)}`);
});

await part('12 the limiter, pause and volume', async () => {
  const r = await ask('pause and volume', async () => {
    const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs, fly = { speed: 45, flow: 0.6, boost: 0, abyss: 0, power: 1, maze: false, engine: 1 };
    // the limiter leaves quiet sound alone: a held tone (not one that dies away) at -40 and at -20 dBFS, its gain on the way out
    const held = async (v) => { const b = await render(2, (a, t, k) => { if (k !== 6) return; const o = a.ctx.createOscillator(), g = a.ctx.createGain(); o.frequency.value = 1000; g.gain.value = v; o.connect(g); g.connect(a.master); o.start(); }); let p = 0; const x = b.getChannelData(0); for (let i = SR; i < 1.5 * SR; i++) p = Math.max(p, Math.abs(x[i])); return 20 * Math.log10(p / (v * 0.8)); };
    out.limiter = [await held(0.0125), await held(0.125)];
    let level = 0; const pause = await render(6, (a, t, k) => { a.update(1 / 30, fly); if (k === 90) { a.setPaused(true); level = a.outLevel(); } if (k === 135) a.setPaused(false); }); out.pause = { before: M(pause, 2, 3), during: M(pause, 3.6, 4.4), after: M(pause, 5.2, 6), level };
    // one sound that has a single take, the same draws both times: only the volume differs
    const pick = (before) => { reseed(3); return render(2, (a, t, k) => { if (k === 9) a.stonePick(); }, { before }); }; out.half = M(await pick((a) => a.setVolume(0.5))) - M(await pick());
    return out;
  });
  if (!r) return;
  check(Math.abs(r.limiter[0] - r.limiter[1]) < 0.1 && Math.abs(r.limiter[0]) < 1, `the limiter leaves quiet sound alone: a held tone at -40 dBFS comes out ${r.limiter[0].toFixed(2)} dB up, at -20 dBFS ${r.limiter[1].toFixed(2)}`);
  check(r.pause.during < -60 && r.pause.level === -100 && Math.abs(r.pause.after - r.pause.before) < 4, `pause ${f(r.pause.before)} -> ${f(r.pause.during)} -> ${f(r.pause.after)}`);
  check(Math.abs(r.half + 12) < 0.5, `half volume is ${f(r.half)} dB`);
});

await part('13 the ending', async () => {
  // The beats as design/ending.md has them; the sky is where the theme begins.
  const r = await ask('the ending', async () => {
    const out = {}, M = (b, a, z, o) => measure(b, a, z, o).lufs, E = { speed: 0, flow: 0, boost: 0, abyss: 0, power: 1, maze: false, engine: 1 }, T0 = 1;
    const BEATS = [[1.5, (a) => a.chainCreak(-0.5, 0.6)], [3.5, (a) => a.shardLeave()], [5.5, (a) => a.shardHome()], [7, (a) => a.ringLock(0)], [8.3, (a) => a.ringLock(1)], [9.6, (a) => a.ringLock(2)], [10.6, (a) => a.endFall(-0.4)], [13, (a) => a.beamLight()], [14, (a) => a.endTheme(true)]];
    const at = (k, t) => k === Math.round((T0 + t) * 30);   // T0: the limiter settles first
    const whole = async (dur, o) => render(dur, (a, t, k) => { a.update(1 / 30, E); for (const [b, fn] of BEATS) if (at(k, b)) fn(a); }, o);
    const curve = (b, a, z, w = 1) => { const c = []; for (let t = a; t + w <= z + 0.01; t += w) c.push(+M(b, t, t + w, { mean: true }).toFixed(1)); return c; };
    for (const clips of [true, false]) {
      const b = await whole(60, { clips }), m = measure(b);
      out[clips ? 'files' : 'computed'] = { peak: m.peak, bad: m.bad, lufs: m.lufs, rings: [7, 8.3, 9.6].map((t) => M(b, T0 + t, T0 + t + 1)), fall: M(b, T0 + 10.6, T0 + 12), still: M(b, T0 + 12.05, T0 + 12.98), beam: M(b, T0 + 13, T0 + 14), curve: curve(b, T0 + 14, T0 + 58, 2) };
    }
    // The cry crosses over: left against right at its start and near its end, from either side.
    out.ears = [];
    for (const pan of [-0.4, 0.4]) { const b = await render(3, (a, t, k) => { a.update(1 / 30, E); if (k === 9) a.endFall(pan); }), e = (c, a, z) => { const x = b.getChannelData(c); let s = 0; for (let i = Math.round(a * SR); i < z * SR; i++) s += x[i] * x[i]; return s; }, side = (a, z) => 10 * Math.log10(e(1, a, z) / e(0, a, z)); out.ears.push([side(0.32, 0.6), side(1.2, 1.5)]); }

    // The theme by itself: no ticks and no engine, so that a click or a hole in it shows.
    const mute = (a) => { a.engG.disconnect(); a.music.disconnect(); }, alone = (a) => { mute(a); a.tick = () => {}; };
    const fft = (x, i0, n) => { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0, j = 0; i < n; i++) { re[j] = (x[i0 + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); let b = n >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; } for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const w = -2 * Math.PI * k / len, c = Math.cos(w), s = Math.sin(w), p = i + k, q = p + len / 2, a = re[q] * c - im[q] * s, b = re[q] * s + im[q] * c; re[q] = re[p] - a; im[q] = im[p] - b; re[p] += a; im[p] += b; } return re.map((v, i) => v * v + im[i] * im[i]).slice(0, n / 2); };
    const N = 65536, band = (p, m, ct = 30) => { const f0 = 440 * 2 ** ((m - 69) / 12), a = Math.floor(f0 * 2 ** (-ct / 1200) * N / SR), z = Math.ceil(f0 * 2 ** (ct / 1200) * N / SR); let s = 0; for (let i = a; i <= z; i++) s = Math.max(s, p[i]); return 10 * Math.log10(s + 1e-12); };
    const chroma = (p) => { const c = Array(12).fill(0); for (let i = Math.round(60 * N / SR); i < 2000 * N / SR; i++) { const m = 69 + 12 * Math.log2(i * SR / N / 440); c[((Math.round(m) % 12) + 12) % 12] += p[i]; } const s = c.reduce((a, b) => a + b); return c.map((v) => v / s); };
    out.theme = {};
    for (const clips of [true, false]) {
      const b = await render(84, (a, t, k) => { a.update(1 / 30, E); if (k === 30) a.endTheme(true); }, { clips, before: alone }), x = b.getChannelData(0), at = (t) => Math.round((T0 + t) * SR), o = out.theme[clips ? 'files' : 'computed'] = {};
      o.curve = curve(b, T0 + 1, T0 + 81, 1); o.bars = curve(b, T0 + 0.1, T0 + 80.1, 4); o.loud = M(b, T0, T0 + 80); o.lap = measure(b, T0, T0 + 80, { laptop: true }).lufs; o.lapStart = measure(b, T0, T0 + 4, { laptop: true }).lufs; o.peak = measure(b).peak;
      // A click is a burst over 5 kHz that a string cannot make: the loudest 3 ms there against the middle one of the second round it.
      const hp = new Float32Array(x.length); { const w = 2 * Math.PI * 5000 / SR, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = ((1 + c) / 2 * (x[i] - 2 * x1 + x2) + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; hp[i] = y; } }
      const w = 144, e = []; for (let i = at(0.3); i < at(81); i += w) { let s = 0; for (let j = 0; j < w; j++) s += hp[i + j] ** 2; e.push(10 * Math.log10(s / w + 1e-14)); }
      o.click = [-200, 0, 0]; for (let i = 0; i < e.length; i++) { const mid = e.slice(Math.max(0, i - 167), i + 167).sort((a, b) => a - b), d = e[i] - mid[mid.length >> 1]; if (e[i] > -85 && d > o.click[0]) o.click = [d, 0.3 + i * w / SR, e[i]]; }
      // The rub of the G and the A flat, in the first bar, gone in the second and in the second round; and C major at the end.
      const rub = (t) => band(fft(x, at(t), N), 44), g = band(fft(x, at(0.5), N), 43); o.rub = [rub(0.5), rub(5), rub(41.5)].map((v) => v - g);
      const c = chroma(fft(x, at(29.5), N)); o.home = c[0] + c[4] + c[7]; o.homeAll = c.map((v) => +v.toFixed(2));
      const first = [0, 0]; for (let i = 0; i < 2; i++) first[i] = band(fft(x, at(20.4 + 2 * i), N), i ? 76 : 72); o.tune = first;
    }

    // Asked for twice: exactly the same sound. Stopped: silence within 2 s, and nothing of it a bar later.
    const twice = async (two) => { reseed(4); return M(await render(12, (a, t, k) => { a.update(1 / 30, E); if (k === 30 || (two && (k === 60 || k === 200))) a.endTheme(true); }, { before: alone }), 1, 12, { mean: true }); }; out.twice = await twice(true) - await twice(false);
    const stop = await render(24, (a, t, k) => { a.update(1 / 30, E); if (k === 30) { a.ringLock(0); a.endTheme(true); } if (k === 330) a.endTheme(false); }, { before: mute }); out.stop = { before: M(stop, 10, 11), after: M(stop, 13, 23.9) };
    // A pause of 11 s early in a bar: the game's time stands still, and the bar goes on where it was.
    const held = []; const pause = await render(30, (a, t, k) => { const on = k >= 180 && k < 510; if (k === 180) a.setPaused(true); if (k === 510) a.setPaused(false); if (!on) a.update(1 / 30, E); if (k === 30) a.endTheme(true); if (k === 179 || k === 520) held.push([a.th.n, a.th.cue[0]]); }, { before: alone });
    out.pause = { before: M(pause, 5, 6), during: M(pause, 6.6, 16.9), after: curve(pause, 17.5, 29.5, 1), held };
    // Mute and volume in the middle of it.
    const vol = await render(22, (a, t, k) => { a.update(1 / 30, E); if (k === 30) a.endTheme(true); if (k === 390) a.setMuted(true); if (k === 450) a.setMuted(false); if (k === 510) a.setVolume(0.5); if (k === 645) a.setVolume(1); }, { before: alone }); out.vol = { before: M(vol, 12, 13, { mean: true }), muted: M(vol, 13.2, 14.9), back: M(vol, 15.2, 16.9, { mean: true }) }; localStorage.removeItem('aetheris-muted');
    // At half volume the same music, 12 dB down.
    const half = async (v) => { reseed(4); return M(await render(9, (a, t, k) => { a.update(1 / 30, E); if (k === 30) a.endTheme(true); if (k === 40) a.setVolume(v); }, { before: alone }), 4, 9, { mean: true }); }; out.half = await half(0.5) - await half(1);
    // Skipped: the card at once, in the middle of the silence, and the theme is there. A new game in the maze ends it all.
    const skip = await render(10, (a, t, k) => { a.update(1 / 30, k < 200 ? E : P); if (k === 30) a.ringLock(0); if (k === 60) a.endFall(0); if (k === 75) a.endTheme(true); if (k === 199) out.running = !!a.th; if (k === 203) out.maze = [a.th, a.clock, a.ending, a.cues.length]; }, { before: (a) => mute(a) }); out.skip = M(skip, 5, 6.6);

    // Five endings in a row, one cut short, one paused: every source that was started has ended, and no timer is left.
    let live = 0, made = 0, left = null; const track = (a) => { for (const m of ['createOscillator', 'createBufferSource']) { const real = a.ctx.constructor.prototype[m].bind(a.ctx); a.ctx[m] = () => { const s = real(); const go = s.start.bind(s); s.start = (...x) => { live++; made++; s.addEventListener('ended', () => { live--; }); return go(...x); }; return s; }; } };
    await render(5 * 22 + 8, (a, t, k) => {
      if (k === 1) { left = a.cues.length; track(a); a.nextT = 1e9; } const n = Math.floor(k / 660), kk = k % 660, stopped = n === 3 && kk >= 300 && kk < 360;
      if (n === 3 && kk === 300) a.setPaused(true); if (n === 3 && kk === 360) a.setPaused(false); if (!stopped) a.update(1 / 30, E);
      if (n < 5) { for (const [b, fn] of BEATS) if (kk === Math.round(b * 30) + 1 && !(n === 2 && b > 9)) fn(a); if (kk === (n === 2 ? 290 : 640)) a.endTheme(false); }
      if (k === 5 * 660 + 230) out.left = { live, made, cues: a.cues.length - left, rest: a.restG.gain.value, th: a.th, clock: a.clock };
    });
    // Before the sound is started, and where there is none.
    const cold = new GameAudio(); try { for (const [, fn] of BEATS) fn(cold); cold.endTheme(false); cold.setPaused(true); cold.setPaused(false); out.cold = cold.endFall(0) === 0 && cold.cues.length === 0 && !cold.th; } catch (e) { out.cold = String(e); }
    // Everything there is at once.
    for (const clips of [true, false]) out[clips ? 'worst' : 'worstBare'] = measure(await render(26, (a, t, k) => { a.update(1 / 30, E); if (k === 30) a.endTheme(true); if (k === 660) { a.shardLeave(); a.shardHome(); for (const i of [0, 1, 2]) a.ringLock(i); a.beamLight(); a.chainCreak(0, 1); a.relic(); a.voice('VESPER', 100); a.endFall(0); a.stillT = 0; a.glide(a.restG.gain, 1, 0.01); } }, { clips }));
    return out;
  }, null, 400);
  if (!r) return;
  const list = (c) => c.map((v) => v.toFixed(0)).join(' ');
  for (const [n, e] of [['files', r.files], ['no files', r.computed]]) {
    check(!e.bad && e.peak < -2.5 && !!scare && e.lufs < scare.lufs - 1, `the whole ending, ${n}: loudest ${f(e.lufs)}, peak ${f(e.peak)}: under the first scare${scare ? ` (${f(scare.lufs)})` : ', which was not measured'}`);
    check(e.rings.every((v) => v > -24) && e.fall > Math.max(...e.rings) + 1 && e.still < -70 && e.beam > -40, `  rings ${e.rings.map(f).join(', ')}; the fall ${f(e.fall)}, then ${f(e.still)} for a second, the beam's first second ${f(e.beam)}`);
    console.log(`      from the sky on, every 2 s: ${list(e.curve)}`);
  }
  check(r.ears[0][0] < -6 && r.ears[0][1] > 6 && r.ears[1][0] > 6 && r.ears[1][1] < -6, `the fall goes from ear to ear (right against left): ${r.ears.map((e) => e.map(f).join(' to ')).join(' dB; ')} dB`);
  for (const [n, t] of Object.entries(r.theme)) {
    const top = Math.max(...t.bars), jump = Math.max(...t.curve.slice(1).map((v, i) => Math.abs(v - t.curve[i])));
    console.log(`      the theme alone, ${n}, every bar: ${t.bars.map(f).join(' ')}\n      every second: ${list(t.curve)}`);
    if (n === 'files') {   // the finished piece: quiet at first, highest before it comes home, a last note, a rest, and round again
      check(t.loud < -15 && t.loud > -20 && t.peak < -4, `  the music box: loudest ${f(t.loud)} (laptop ${f(t.lap)}), peak ${f(t.peak)}`);
      check(Math.max(...t.bars.slice(0, 15)) === Math.max(...t.bars.slice(5, 9)) && t.bars[0] < top - 6 && t.bars[13] < top - 6 && Math.min(...t.curve.slice(0, 52)) > -45 && t.curve[61] > -50, `  it grows, falls to rest at 58 s and begins again at 60, without holes before that (lowest ${f(Math.min(...t.curve.slice(0, 52)))})`);
      check(t.home > 0.8, `  home when the card comes: ${(t.home * 100).toFixed(0)} % is C, E and G (${t.homeAll.join(' ')})`); continue;
    }
    check(t.loud < -18 && t.loud > -27 && t.peak < -6, `  loudest ${f(t.loud)} (laptop ${f(t.lap)}, its first bar ${f(t.lapStart)}), peak ${f(t.peak)}`);
    check(t.bars[5] > t.bars[1] + 3 && Math.max(...t.bars.slice(0, 10)) === Math.max(...t.bars.slice(3, 7)) && t.bars[9] < top - 3 && t.bars[15] < t.bars[5] - 2, '  it grows to its fourth to seventh bar, sinks again, and is softer the second time round');
    check(Math.min(...t.curve) > -48 && jump < 7, `  no holes: never under ${f(Math.min(...t.curve))}, at most ${f(jump)} dB from one second to the next`);
    check(t.click[0] < 20, `  no clicks: the sharpest 3 ms over 5 kHz is ${f(t.click[0])} dB over its second (at ${f(t.click[1])} s, ${f(t.click[2])} dBFS)`);
    check(t.rub[0] > -14 && t.rub[1] < t.rub[0] - 12 && t.rub[2] < t.rub[0] - 12, `  the wrong chord: its A flat against its G ${f(t.rub[0])} dB in the first bar, ${f(t.rub[1])} in the second, ${f(t.rub[2])} the second time round`);
    check(t.home > 0.9, `  home: ${(t.home * 100).toFixed(0)} % of bar 8 is C, E and G (${t.homeAll.join(' ')})`);
  }
  check(Math.abs(r.twice) < 0.05, `asked for three times: ${r.twice.toFixed(2)} dB different from once`);
  check(r.stop.before > -40 && r.stop.after < -70, `told to stop: ${f(r.stop.before)}, 2 s later and on ${f(r.stop.after)}`);
  const [h0, h1] = r.pause.held; check(r.pause.during < -60 && h0[0] === h1[0] && Math.abs(h0[1] - h1[1]) < 0.5 && Math.min(...r.pause.after) > r.pause.before - 12, `a pause of 11 s: ${f(r.pause.before)}, ${f(r.pause.during)} while it lasts, then ${list(r.pause.after)}; bar ${h0[0] + 1} with ${h0[1].toFixed(1)} s left, after it bar ${h1[0] + 1} with ${h1[1].toFixed(1)}`);
  check(r.vol.muted < -80 && r.vol.back > r.vol.before - 5 && Math.abs(r.half + 12) < 0.5, `muted ${f(r.vol.muted)}, and back ${f(r.vol.before)} -> ${f(r.vol.back)}; half volume ${f(r.half)} dB`);
  check(r.skip > -45 && r.running && !r.maze[0] && !r.maze[1] && !r.maze[2] && r.maze[3] === 0, `skipped in the silence: the theme plays (${f(r.skip)}); a new game in the maze ends it`);
  check(r.left.live === 0 && r.left.cues === 0 && r.left.made > 250 && r.left.rest > 0.99 && !r.left.th && !r.left.clock, `five endings: ${r.left.made} sources started, ${r.left.live} left, ${r.left.cues} timers left`);
  check(r.cold === true, `before the sound is started: ${r.cold === true ? 'nothing happens' : r.cold}`);
  check(r.worst.peak < -1 && r.worstBare.peak < -1 && !r.worst.bad, `all of it at once: ${f(r.worst.lufs)}, peak ${f(r.worst.peak)}; no files ${f(r.worstBare.lufs)}, ${f(r.worstBare.peak)}`);
});

await part('14 files that fail', async () => {
  // One file is not there (404): only what is built from it falls back to its computed sound.
  let r = null; lostFile = true;
  try {
    if (!page) await open();
    await page.route('**/assets/audio/game/snore.mp3', (route) => route.fulfill({ status: 404, body: 'not found' }));
    r = await ask('a lost file', async () => {
      const out = {}, say = console.warn, said = []; console.warn = (m) => said.push(m);
      const lost = new S.Sounds(); await lost.load(new OfflineAudioContext(1, 1, SR)); out.lost = lost.failed.join(' '); out.said = said.join(' ');
      for (const [n, m] of [['blind', 'blindBreath'], ['watcher', 'watcherBreath']]) { let len = 0; const b = await render(4, (a, t, k) => { a.update(1 / 30, P); if (k === 9) len = a[m](0, 1, false, 1); }, { sounds: lost }); out[n] = { len, lufs: measure(b, 0.25, 3.6).lufs }; }
      // files that cannot be decoded, and files that decode to silence: quiet, and everything still answers
      const broken = new S.Sounds(); await broken.load({ decodeAudioData: () => Promise.reject(new Error('no')) });
      const silent = new S.Sounds(); await silent.load({ decodeAudioData: (data, ok) => ok(new AudioBuffer({ length: 4800, sampleRate: SR })) });
      console.warn = say; const all = S.CLIPS.length + Object.keys(S.LOOPS).length + 1;   // and the music
      out.broken = broken.failed.length === all && broken.buf.size === 0; out.silent = `${silent.failed.length} of ${all} refused, ${silent.buf.size} kept`; out.silentOk = silent.failed.length === all && silent.buf.size === 0;
      // never the same take twice in a row, over several
      const order = []; for (let i = 0; i < 60; i++) order.push(S.pick('drip')[0][0].clip); out.repeat = order.some((c, i) => c === order[i - 1]);
      return out;
    });
    await page?.unroute('**/assets/audio/game/snore.mp3').catch(() => {});
  } finally { lostFile = false; }
  if (!r) return;
  check(r.lost === 'snore' && /1 files not loaded/.test(r.said) && r.blind.len === 2.6 && r.blind.lufs > -30 && r.watcher.len > 1 && r.watcher.len < 2.3, `one file missing (${r.lost}): the Listener's breath is the computed one (${f(r.blind.len)} s, ${f(r.blind.lufs)}), the Stare's still its clip (${f(r.watcher.len)} s)`);
  check(r.broken, 'files that cannot be decoded: no error, the computed sounds play');
  check(r.silentOk, `files that decode to silence: ${r.silent}`);
  check(!r.repeat, 'never the same take twice in a row');
});

console.log('');
check(!errors.length, `no page errors ${errors.slice(0, 5).join(' | ')}`);
await browser.close().catch(() => {}); server.close();
console.log(failed ? `\n${failed} failed` : '\nall sound checks passed'); process.exit(failed ? 1 : 0);
