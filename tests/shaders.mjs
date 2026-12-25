// No shader may be built during play: each one is a freeze, seconds long on the owner's machine.
// Walks the whole route, alone and with a friend who comes, steps out and leaves, and counts every linkProgram call.
// Also checks the light count, what is left behind by friends, and (without a browser) the quality step-down.
// Run: node tests/shaders.mjs   (about a minute with software rendering)
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { Quality, ladder } from '../src/quality.js';
const { chromium } = createRequire(import.meta.url)('playwright');
let bad = 0;
const check = (c, msg) => { if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', msg); };

// ---- the step-down, in Node
{
  const make = (mobile = false) => new Quality(ladder(mobile ? 1.25 : 1.5, mobile), () => {});
  // seconds of play on a machine that needs `cost` ms at full quality
  const play = (q, secs, cost, hold = false) => { for (let t = 0; t < secs * 1000;) { const ms = typeof cost === 'function' ? cost(q.levels[q.level]) : cost; q.frame(ms, hold); t += ms; } };
  const pixels = (l) => 6 + 34 * (l.ratio / 1.5) ** 2;                    // slow because of the pixels
  let q = make(); play(q, 60, 16.7); check(q.level === 0, 'a machine at 60 frames a second keeps everything');
  q = make(); play(q, 60, pixels); const l = q.levels[q.level]; check(l.samples === 0 && l.blur === 0 && l.ratio < 1.5 && pixels(l) < 25, `a slow graphics card: smoothing, blur, then resolution (level ${q.level}, ratio ${l.ratio.toFixed(2)})`);
  q = make(); play(q, 90, 33.3); check(q.level === 0, 'a browser held at 30 frames a second gets its picture back: nothing helped');
  q = make(); play(q, 60, 40, true); check(q.level === 0, 'never a step during a chase');
  q = make(); play(q, 1, 16.7); q.frame(3000); play(q, 10, 16.7); check(q.level === 0, 'one long freeze is not a slow machine');
  q = make(); play(q, 10, 40); const low = q.level; play(q, 120, 16.7); check(low > 0 && q.level < low && q.ups <= 2, `one bad patch does not last for ever (level ${low} -> ${q.level})`);
  q = make(true); play(q, 120, (x) => 60 * x.ratio); check(q.level === 2 && q.levels.length === 3, 'a phone takes two steps at most');
}

const server = await serve(0), port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => {
  window.__links = 0; const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
  P.linkProgram = function (p) { window.__links++; return link.call(this, p); };
});
const ev = (f, a) => page.evaluate(f, a);
const W = async (s) => { const t = await ev(() => __aetheris.G.time); await page.waitForFunction(([t, d]) => __aetheris.G.time - t >= d, [t, s], { timeout: 60000, polling: 50 }); };
let last = 0; const rows = [];
const stage = async (name, inPlay = true) => {
  const r = await ev(() => {
    const a = __aetheris, R = a.renderer, L = {}; let s = a.camera; while (s.parent) s = s.parent;
    s.traverseVisible((o) => { if (o.isLight) L[o.type.replace('Light', '')] = (L[o.type.replace('Light', '')] || 0) + 1; });
    R.info.autoReset = false; R.info.reset();
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const calls = R.info.render.calls; R.info.reset();
      requestAnimationFrame(() => { const c = R.info.render.calls; R.info.autoReset = true; done({ built: window.__links, alive: R.info.programs.length, calls: c || calls, lights: JSON.stringify(L).replace(/["{}]/g, ''), geo: R.info.memory.geometries, tex: R.info.memory.textures }); });
    })));
  });
  r.fresh = r.built - last; last = r.built; rows.push({ name, ...r });
  console.log(`  ${name.padEnd(30)} built ${String(r.built).padStart(3)} (+${r.fresh}), alive ${r.alive}, draws ${r.calls}, lights ${r.lights}, geometries ${r.geo}, textures ${r.tex}`);
  if (inPlay && !process.env.COUNT_ONLY) check(r.fresh === 0, `no shader built: ${name}`);
  return r;
};
// The friend: a second BroadcastChannel in the same page, so his messages take the whole way in.
const friend = (id, over) => ev(([id, over]) => {
  const f = window.__friends ||= {};
  if (!f[id]) { const ch = new BroadcastChannel(window.__prefix + __aetheris.net.room); f[id] = { ch, over: {} }; ch.postMessage({ k: 'hello', id, c: 2, n: id }); f[id].t = setInterval(() => { const a = __aetheris, p = (a.G.phase === 'foot' ? a.foot : a.skiff).pos; ch.postMessage({ k: 'state', id, c: 2, n: id, g: 0, p: [p.x + 4, p.y, p.z - 14], r: [0, 0, 0], pw: 1, b: 0, m: 0, f: null, t: 1, ...(f[id].over.foot ? { m: 1, f: [p.x + 1, p.y, p.z - 4 - Math.sin(a.G.time) * 2, 0], s: 'walk' } : {}) }); }, 60); }
  if (over === null) { clearInterval(f[id].t); f[id].ch.postMessage({ k: 'bye', id }); f[id].ch.close(); delete f[id]; } else Object.assign(f[id].over, over);
}, [id, over]);

await page.goto(`http://localhost:${port}/?net=local`); await page.waitForFunction(() => window.__aetheris, null, { timeout: 60000 });
await ev(async () => { window.__prefix = /PREFIX = '([^']+)'/.exec(await (await fetch('/src/network.js')).text())[1]; });
await page.waitForFunction(() => __aetheris.warm ? __aetheris.warm.done : __aetheris.G.time > 1.5, null, { timeout: 90000, polling: 100 });
await stage('lobby, shaders ready', false);
await page.click('#create'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit'); await W(0.4); await stage('cockpit');
await ev(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.G.cam = 'chase'; }); await W(0.5); await stage('flight');
await ev(() => { __aetheris.doSonic(); __aetheris.doScan(); }); await W(1.6); await stage('sonic pulse and scan');
await ev(() => { __aetheris.tools.sonicCd = 0; __aetheris.doSonic(); }); await W(0.3); await stage('second sonic pulse');
await friend('p-Ada', {}); await W(0.6); await stage('a friend joins');
await ev(() => __aetheris.warp(-700)); await W(0.4); await ev(() => __aetheris.warp(-800)); await W(0.4); await stage('down into the dark trench');
await ev(() => { const a = __aetheris; a.warp(-940); a.skiff.vel.set(0, 0, 0); a.skiff.speed = 0; a.exitSkiff(); }); await W(0.5); await stage('stepping out');
await friend('p-Ada', { foot: true }); await W(0.5); await stage('the friend steps out');
await ev(() => { const a = __aetheris; a.foot.place(a.skiff.pos.x + 3, a.skiff.pos.y, a.skiff.pos.z); a.boardSkiff(); }); await W(0.4); await stage('back into the skiff');
await ev(() => { const a = __aetheris; a.skiff.speed = 0; a.exitSkiff(); const h = a.world.anchors[3]; a.foot.place(h.x, a.world.terrainHeight(h.x, h.z + 18), h.z + 18, 0); a.world.hiddens.forEach((x) => a.world.reveal(x)); }); await W(0.2);
await page.keyboard.down('r'); await W(0.4); await page.keyboard.up('r'); await stage('the city, rope, revealed things');
await ev(() => __aetheris.world.takeRelic()); await W(0.3); await stage('the shard taken');
await ev(() => { const a = __aetheris; a.story.enterHollow(); }); await W(0.4); await stage('the caves');
const at = (c, r, yaw = 0) => ev(([c, r, y]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c), 0, M.cellZ(r), y); a.foot.torchOn = true; }, [c, r, yaw]);
await at(8, 7); await W(0.4); await stage('the maze');
await at(8, 8, -Math.PI / 2); await ev(() => { __aetheris.story.maze.stalkers.grace = 0; }); await W(1.3); await stage('the first scare');
await ev(() => { const a = __aetheris, M = a.mazeLib, st = a.story.maze.stalkers; st.reset(1e9); for (const e of st.list.slice(0, 2)) {} a.foot.place(M.cellX(9), 0, M.cellZ(18), 0); a.foot.pitch = 0; const M2 = a.story.maze; M2.stones.carried = 2; M2.stones.throw(a.camera.position.clone(), 0, 0); a.tools.scanCd = 0; a.doScan(); }); await W(0.6); await stage('scan in the maze, a stone');
await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.kind === 'blind' && !e.sealed); a.foot.place(e.pos.x, 0, e.pos.z + 3, 0); }); await W(0.4); await stage('a Listener in view');
await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.kind === 'watcher' && !e.sealed); a.foot.place(e.pos.x, 0, e.pos.z + 3, 0); a.foot.torchOn = false; }); await W(0.4); await stage('a Watcher in view, torch out');
await ev(() => { const a = __aetheris; a.story.caught(a.story.maze.stalkers.list[3]); }); await W(1.0); await stage('caught');
await W(1.5); await stage('back at the checkpoint');
await ev(() => { __aetheris.story.enterSky(); }); await W(0.5); await stage('daylight');
await ev(() => { const a = __aetheris; a.foot.torchOn = false; a.story.callSkiff(); a.skiff.summon = null; a.skiff.pos.copy(a.foot.pos); a.boardSkiff(); }); await W(0.4);
await ev(() => { const a = __aetheris, g = a.story.finale.goal; a.skiff.pos.copy(g).x -= 60; }); await W(0.4); await stage('the last flight');
await ev(() => { __aetheris.story.finish(); }); await W(0.4); const base = await stage('the end');
// The shadow shader depends on the kind of model the light happens to meet first (src/warmup.js). The route above
// only meets some of them, so compare the lists too: nothing casts a shadow now that was not known behind the start screen.
const kinds = await ev(async () => { const a = __aetheris, { casterKinds } = await import('/src/warmup.js'); let s = a.camera; while (s.parent) s = s.parent; return { now: [...casterKinds([s]).keys()], warm: a.warm.casters }; });
const strange = kinds.now.filter((k) => !kinds.warm.includes(k));
if (!process.env.COUNT_ONLY) check(kinds.warm.length > 0 && !strange.length, `every kind of shadow caster had its shader built before play (${kinds.warm.length} kinds${strange.length ? ', new in play: ' + strange.join(' | ') : ''})`);
await friend('p-Ada', null); await W(0.4); const one = await stage('the friend leaves');
for (let i = 0; i < 5; i++) { await friend('p-Bo' + i, { foot: true }); await W(0.25); await friend('p-Bo' + i, null); await W(0.15); }
const five = await stage('five friends came and went');
if (!process.env.COUNT_ONLY) {
  check(new Set(rows.map((r) => r.lights)).size === 1, `the same lights all the way (${[...new Set(rows.map((r) => r.lights))].join(' | ')})`);
  check(five.geo <= one.geo && five.tex <= one.tex && one.geo < base.geo, `friends leave nothing behind (geometries ${base.geo} -> ${one.geo} -> ${five.geo}, textures ${base.tex} -> ${one.tex} -> ${five.tex})`);
  // every quality level can be forced, draws a picture and builds nothing
  for (const n of await ev(() => __aetheris.quality.levels.map((_, i) => i))) {
    await ev((n) => __aetheris.quality.force(n), n); await W(0.15);
    const q = await ev(() => { const a = __aetheris, t = a.scenePass.target, c = a.renderer.domElement; return { w: t.width, cw: c.width, s: t.samples, l: window.__links, err: a.renderer.getContext().getError() }; });
    check(q.w === q.cw && q.l === last && q.err === 0, `quality level ${n}: ${q.w} pixels wide, ${q.s} samples, no shader built`);
  }
}
check(errors.length === 0, `no page errors ${[...new Set(errors)].slice(0, 4).join(' | ')}`);
await browser.close(); server.close();
console.log(bad ? `\n${bad} problems.` : '\nNo shader is built during play.');
process.exit(bad ? 1 : 0);
