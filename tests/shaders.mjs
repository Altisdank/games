// No shader may be built during play: each one is a freeze, seconds long on the owner's machine.
// Walks the whole route, alone and with a friend who comes, steps out and leaves, and counts every linkProgram call.
// Also checks the light count, the light a friend's torch gives, what is left behind by friends, what reduced motion
// takes out of the picture, and (without a browser) the quality step-down.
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
  // seconds of play on a machine that needs `cost` ms at full quality; until: stop when this comes true
  const play = (q, secs, cost, hold = false, until = () => false) => { for (let t = 0; t < secs * 1000 && !until(q);) { const ms = typeof cost === 'function' ? cost(q.levels[q.level]) : cost; q.frame(ms, hold); t += ms; } };
  const pixels = (l) => 6 + 34 * (l.ratio / 1.5) ** 2;                    // slow because of the pixels
  let q = make(); play(q, 60, 16.7); check(q.level === 0, 'a machine at 60 frames a second keeps everything');
  q = make(); play(q, 60, pixels); const l = q.levels[q.level]; check(l.samples === 0 && l.blur === 0 && l.ratio < 1.5 && pixels(l) < 25, `a slow graphics card: smoothing, blur, then resolution (level ${q.level}, ratio ${l.ratio.toFixed(2)})`);
  q = make(); play(q, 90, 33.3); check(q.level === 0, 'a browser held at 30 frames a second gets its picture back: nothing helped');
  q = make(); play(q, 60, 40, true); check(q.level === 0, 'never a step during a chase');
  q = make(); play(q, 1, 16.7); q.frame(3000); play(q, 10, 16.7); check(q.level === 0, 'one long freeze is not a slow machine');
  q = make(); play(q, 10, 40); const low = q.level; play(q, 120, 16.7); check(low > 0 && q.level < low && q.ups <= 2, `one bad patch does not last for ever (level ${low} -> ${q.level})`);
  q = make(true); play(q, 120, (x) => 60 * x.ratio); check(q.level === 2 && q.levels.length === 3, 'a phone takes two steps at most');
  // A step in resolution, then a new place before the step could be judged, and that place is heavier to draw.
  const heavy = (x) => 1.6 * pixels(x);
  q = make(); play(q, 60, pixels, false, (q) => q.levels[q.level].ratio < 1.5); play(q, 4, heavy, true); play(q, 120, heavy);
  check(q.levels[q.level].ratio < 1.5 && !q.done, `a heavier place right after a step: the step is kept, not judged by the new place (level ${q.level}, ${heavy(q.levels[q.level]).toFixed(0)} ms a frame, ${heavy(q.levels[0]).toFixed(0)} at full)`);
  q = make(); play(q, 180, (x) => 10 * pixels(x)); check(q.level === q.levels.length - 1, `under four frames a second: stepped all the way down (level ${q.level} of ${q.levels.length - 1})`);
  q = make(); play(q, 180, 260); check(q.done && q.level === 0, 'under four frames a second whatever is drawn: the steps are tried, then the picture is given back');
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
// One wait that runs out must not take every later check with it: it is written down and the next part starts.
const part = async (name, run) => { try { await run(); } catch (e) { check(false, `${name}: stopped, ${String(e.message).split('\n')[0]}`); } };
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
// The light a friend's torch borrows (src/remotePlayers.js): lent just now or not, how strong, how far from him, how far it reaches.
const lamp = () => ev(() => {
  const a = __aetheris, L = a.remotes.lamp, r = [...a.remotes.map.values()][0], light = (window.__lent ||= L?.light);
  if (!light || !r) return null;
  return { lent: !!L.light, power: light.intensity, off: light.getWorldPosition(a.camera.position.clone()).distanceTo(r.avatar.position), reach: light.distance };
});

let base = null;
await part('the route', async () => {
  await page.goto(`http://localhost:${port}/?net=local`, { timeout: 180000 }); await page.waitForFunction(() => window.__aetheris, null, { timeout: 180000 });
  await ev(async () => {
    window.__prefix = /PREFIX = '([^']+)'/.exec(await (await fetch('/src/network.js')).text())[1];
    const q = __aetheris.quality, frame = q.frame.bind(q); q.frame = (ms, hold) => { window.__hold = hold; frame(ms, hold); };   // what the game asks of the step-down
  });
  await page.waitForFunction(() => __aetheris.warm ? __aetheris.warm.done : __aetheris.G.time > 1.5, null, { timeout: 180000, polling: 100 });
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
  // The friend stands a few steps ahead with his torch lit: it is a light now, not only a painted glow on the floor.
  const lit = await lamp();
  if (!process.env.COUNT_ONLY) check(lit && lit.lent && lit.power > 5 && lit.off < 2.5 && lit.reach > 4 && lit.reach < 12, `in the maze a friend's lit torch is a light at his hand (${lit ? `strength ${lit.power.toFixed(0)}, ${lit.off.toFixed(1)} m from his feet, reach ${lit.reach} m` : 'no light lent'})`);
  await at(8, 8, -Math.PI / 2); await ev(() => { __aetheris.story.maze.stalkers.grace = 0; }); await W(1.3); await stage('the first scare');
  await ev(() => { const a = __aetheris, M = a.mazeLib, st = a.story.maze.stalkers; st.reset(1e9); a.foot.place(M.cellX(9), 0, M.cellZ(18), 0); a.foot.pitch = 0; const M2 = a.story.maze; M2.stones.carried = 2; M2.stones.throw(a.camera.position.clone(), 0, 0); a.tools.scanCd = 0; a.doScan(); }); await W(0.6); await stage('scan in the maze, a stone');
  // The stage above only means something if the scan's see-through look was really drawn.
  const through = await ev(() => { const a = __aetheris; return a.story.maze.stalkers.list.filter((e) => { let x = false; e.mesh.traverse((o) => { if (o.visible && o.material && o.material.depthTest === false) x = true; }); const p = e.pos.clone().setY(1.5).project(a.camera); return x && e.mesh.visible && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1; }).length; });
  if (!process.env.COUNT_ONLY) check(through > 0, `the scan drew ${through} beasts through the walls at that moment`);
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.kind === 'blind' && !e.sealed); a.foot.place(e.pos.x, 0, e.pos.z + 3, 0); }); await W(0.4); await stage('a Listener in view');
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.kind === 'watcher' && !e.sealed); a.foot.place(e.pos.x, 0, e.pos.z + 3, 0); a.foot.torchOn = false; }); await W(0.4); await stage('a Watcher in view, torch out');
  await ev(() => { const a = __aetheris; a.story.caught(a.story.maze.stalkers.list[3]); }); await W(1.0); await stage('caught');
  await W(1.5); await stage('back at the checkpoint');
  // The step-down must not change the picture while something is close, or in the hush after a scare.
  if (!process.env.COUNT_ONLY) {
    for (let i = 0; i < 12 && await ev(() => window.__hold); i++) await W(0.5);   // the fade and the first seconds of the place
    const free = await ev(() => window.__hold);
    await ev(() => { __aetheris.story.maze.hushT = 3; }); await W(0.1); const hush = await ev(() => window.__hold);
    await ev(() => { const a = __aetheris, st = a.story.maze.stalkers, e = st.list.find((e) => e.kind === 'blind' && !e.sealed); a.story.maze.hushT = 0; st.reset(1e9); a.foot.place(e.pos.x, 0, e.pos.z + 3, 0); a.foot.torchOn = false; }); await W(0.1);
    const near = await ev(() => ({ hold: window.__hold, threat: __aetheris.story.maze.threat, chased: !!__aetheris.story.maze.chasing, shot: !!__aetheris.story.maze.shot.e }));
    check(free === false && hush === true, `the step-down is free in quiet play (${free === false}) and waits through the hush after a scare (${hush})`);
    check(near.hold === true && near.threat > 0.3 && !near.chased && !near.shot, `it waits while one stands three metres away without having noticed you (threat ${near.threat.toFixed(2)}, waits: ${near.hold})`);
  }
  await ev(() => { __aetheris.story.enterSky(); }); await W(0.5); await stage('daylight');
  const out = await lamp();
  if (!process.env.COUNT_ONLY) check(out && !out.lent && out.power === 0, `under the open sky the light is given back, dark (${out ? `lent: ${out.lent}, strength ${out.power}` : 'never lent'})`);
  await ev(() => { const a = __aetheris; a.foot.torchOn = false; a.story.callSkiff(); a.skiff.summon = null; a.skiff.pos.copy(a.foot.pos); a.boardSkiff(); }); await W(0.4);
  await ev(() => { const a = __aetheris, g = a.story.finale.goal; a.skiff.pos.copy(g).x -= 60; }); await W(0.4); await stage('the last flight');
  await ev(() => { __aetheris.story.finish(); }); await W(0.4); base = await stage('the end');
});
// The shadow shader depends on the kind of model the light happens to meet first (src/warmup.js). The route above
// only meets some of them, so compare the lists too: nothing casts a shadow now that was not known behind the start screen.
if (!process.env.COUNT_ONLY) await part('the shadow casters', async () => {
  const kinds = await ev(async () => { const a = __aetheris, { casterKinds } = await import('/src/warmup.js'); let s = a.camera; while (s.parent) s = s.parent; return { now: [...casterKinds([s]).keys()], warm: a.warm.casters }; });
  const strange = kinds.now.filter((k) => !kinds.warm.includes(k));
  check(kinds.warm.length > 0 && !strange.length, `every kind of shadow caster had its shader built before play (${kinds.warm.length} kinds${strange.length ? ', new in play: ' + strange.join(' | ') : ''})`);
});
await part('friends who leave', async () => {
  await friend('p-Ada', null); await W(0.4); const one = await stage('the friend leaves');
  for (let i = 0; i < 5; i++) { await friend('p-Bo' + i, { foot: true }); await W(0.25); await friend('p-Bo' + i, null); await W(0.15); }
  const five = await stage('five friends came and went');
  if (process.env.COUNT_ONLY) return;
  check(new Set(rows.map((r) => r.lights)).size === 1, `the same lights all the way (${[...new Set(rows.map((r) => r.lights))].join(' | ')})`);
  check(five.geo <= one.geo && five.tex <= one.tex && one.geo < base.geo, `friends leave nothing behind (geometries ${base.geo} -> ${one.geo} -> ${five.geo}, textures ${base.tex} -> ${one.tex} -> ${five.tex})`);
});
if (!process.env.COUNT_ONLY) await part('the quality levels', async () => {
  // every quality level can be forced, draws a picture and builds nothing
  const levels = await ev(() => __aetheris.quality.levels.map((l) => l.ratio));
  for (let n = 0; n < levels.length; n++) {
    await ev((n) => __aetheris.quality.force(n), n); await W(0.15);
    const q = await ev(() => { const a = __aetheris, t = a.scenePass.target, c = a.renderer.domElement; return { w: t.width, cw: c.width, s: t.samples, l: window.__links, err: a.renderer.getContext().getError() }; });
    check(q.w === q.cw && q.l === last && q.err === 0, `quality level ${n}: ${q.w} pixels wide, ${q.s} samples, no shader built`);
  }
  // A step in resolution comes at the end of a frame, after the picture is drawn, and a canvas that changes size is
  // wiped: it must be drawn again before the frame is shown, or the page's dark colour blinks through.
  await ev(() => __aetheris.quality.force(0)); await W(0.15);
  const lost = await ev((n) => new Promise((done) => requestAnimationFrame(() => {   // runs after the game's own frame
    const a = __aetheris, gl = a.renderer.getContext(), c = a.renderer.domElement;
    a.quality.set(n); a.renderer.setRenderTarget(null);
    const px = new Uint8Array(4 * c.width * 8); gl.readPixels(0, c.height >> 1, c.width, 8, gl.RGBA, gl.UNSIGNED_BYTE, px);
    done({ wiped: px.every((v, i) => i % 4 === 3 || v === 0), w: c.width });   // black in every colour: nothing was drawn
  })), levels.findIndex((r) => r < levels[0]));
  check(!lost.wiped && lost.w < 320 * levels[0], `a step in resolution leaves a drawn picture, not a wiped canvas (${lost.w} pixels wide)`);
  await ev(() => __aetheris.quality.force(0));
});
// Reduced motion: no widening of the view on a boost, no bending of the picture round a sonic pulse.
if (!process.env.COUNT_ONLY) await part('reduced motion', async () => {
  const view = () => ev(() => { const a = __aetheris; return { boost: a.skiff.boostT, wide: a.camera.fov - (62 + a.skiff.speed * 0.24) }; });
  const boost = async (calm) => { await ev((calm) => { const a = __aetheris; a.settings.set('calm', calm); a.skiff.flow = 1; }, calm); await page.keyboard.down('Shift'); await W(1.2); const v = await view(); await page.keyboard.up('Shift'); await W(0.8); return v; };
  await ev(() => { __aetheris.story.ending = null; });   // the ending has the controls until its card is closed
  const still = await boost(true), moved = await boost(false);
  check(still.boost > 0.5 && still.wide < 2.5 && moved.wide > 5, `a boost widens the view by ${moved.wide.toFixed(1)} degrees, and by ${still.wide.toFixed(1)} with reduced motion (boost ${still.boost.toFixed(2)})`);
  const pulse = async (calm) => { await ev((calm) => { const a = __aetheris; a.settings.set('calm', calm); a.tools.sonicCd = 0; a.doSonic(); }, calm); await W(0.15); return ev(() => ({ bends: __aetheris.shockPass?.enabled, flying: __aetheris.tools.pulses.length })); };
  const quiet = await pulse(true); await W(1.3); const loud = await pulse(false);
  check(quiet.flying > 0 && quiet.bends === false && loud.bends === true, `a sonic pulse bends the picture (${loud.bends}), and not with reduced motion (${quiet.bends})`);
});
check(errors.length === 0, `no page errors ${[...new Set(errors)].slice(0, 4).join(' | ')}`);
await browser.close(); server.close();
console.log(bad ? `\n${bad} problems.` : '\nNo shader is built during play.');
process.exit(bad ? 1 : 0);
