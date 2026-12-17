// Screenshots of the maze creatures and fear effects (no pass/fail beyond page errors).
// Run like smoke.mjs: NODE_PATH=... CHROMIUM=... SMOKE_GPU=1 node tests/maze-shots.mjs [only]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.env.SHOTS || 'tests/shots/maze'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
const server = await serve(8124);
const gl = process.env.SMOKE_GPU ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: [...gl, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: process.env.REDUCE ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto('http://localhost:8124/'); await page.waitForFunction(() => window.__aetheris, null, { timeout: 30000 });
const ev = (fn, arg) => page.evaluate(fn, arg);
const W = async (ms) => { const t0 = await ev(() => __aetheris.G.time); await page.waitForFunction(([t, d]) => __aetheris.G.time - t >= d, [t0, ms / 1000], { timeout: 120000, polling: 100 }); };
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
await page.click('#solo'); await W(500);
await ev(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(1200, 0, 0); a.story.enterHollow(); });
await W(800);
// Put the player at cell (c,r) (+dx,dz metres), facing yaw; everyone reset and held still unless free.
const at = (c, r, yaw, dx = 0, dz = 0, torch = false) => ev(([c, r, yaw, dx, dz, torch]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); a.foot.torchOn = torch; }, [c, r, yaw, dx, dz, torch]);
// keep: ids left awake (the rest are switched off for the shot)
const reset = (keep = '') => ev((keep) => { const m = __aetheris.story.maze; m.stalkers.reset(0); m.entered = m.scared = m.visited = true; for (const e of m.stalkers.list) e.off = !!keep && !keep.split(',').includes(e.id); }, keep);
const want = (n) => !only || only.split(',').includes(n);

if (want('stare')) {
  // The Stare behind the bars, torch on: it sees you and lunges.
  await reset('w0'); await at(8, 8, -Math.PI / 2, 0, 0, true); await W(1800); await shot('01-stare-bars-lit');
  await at(8, 8, -Math.PI / 2, 0, 0, false); await W(2500); await shot('02-stare-bars-dark');
}
if (want('sniff')) {
  // The Listener comes to smell you (still, torch on: it cannot see).
  await reset('B2'); await at(10, 21, -Math.PI / 2, 0, 0, true);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('B2', a.foot.pos); });
  await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').close, null, { timeout: 90000, polling: 200 });
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); a.foot.yaw = Math.atan2(-(e.pos.x - a.foot.pos.x), -(e.pos.z - a.foot.pos.z)); });
  await W(2200); await shot('03-listener-sniff-lit');
  await ev(() => { __aetheris.foot.torchOn = false; }); await W(2500); await shot('04-listener-sniff-dark');
}
if (want('watcher')) {
  await reset('W1'); await at(8, 24, Math.PI / 2, 0, 0, false);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('W1', a.foot.pos); });
  await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'W1').close, null, { timeout: 90000, polling: 200 });
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); a.foot.yaw = Math.atan2(-(e.pos.x - a.foot.pos.x), -(e.pos.z - a.foot.pos.z)); a.foot.pitch = -0.2; });
  await W(2500); await shot('05-stare-sniff-dark');
}
if (want('chase')) {
  await reset('W1'); await at(10, 24, Math.PI / 2, 0, 0, true);
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); e.pos.set(a.foot.pos.x - 9, 0, a.foot.pos.z); a.foot.yaw = Math.PI / 2; });
  await W(900); await shot('06-stare-chase');
}
if (want('fear')) {
  await reset('w0'); await at(8, 7, Math.PI, 0, 0, true);
  await ev(() => { const m = __aetheris.story.maze; m.entered = true; m.scared = false; });
  // hold the close-up at chosen moments, so slow screenshots do not miss them
  await ev(() => { const S = __aetheris.story.maze.shot, run = S.update.bind(S); window.__hold = 0.14; S.update = (dt) => run(Math.max(0, Math.min(dt, window.__hold - S.t))); });
  await at(8, 8, Math.PI, 0, 0, true);
  for (const [t, name] of [[0.14, '07a-scare-lunge'], [0.5, '07-first-scare'], [0.76, '07b-scare-rip']]) {
    await ev((t) => { window.__hold = t; }, t);
    await page.waitForFunction((t) => __aetheris.story.maze.shot.t >= t - 0.001, t, { timeout: 60000, polling: 50 });
    await W(250); await shot(name);
  }
  await ev(() => { window.__hold = 99; }); await W(1800); await shot('08-first-scare-later');
}
if (want('catch')) {
  // Caught by the Stare (chased, torch on) and by the Listener.
  for (const [id, name] of [['W1', 'stare'], ['B2', 'listener']]) {
    await reset(id); await at(10, 24, Math.PI / 2, 0, 0, true);
    await ev((id) => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === id); e.pos.set(a.foot.pos.x - 6, 0, a.foot.pos.z); a.story.maze.stalkers.go(e, 'chase', a.foot.pos); e.sus = 1; }, id);
    await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.some((e) => !e.off && e.d < 3), null, { timeout: 30000, polling: 'raf' });
    await shot(`11-near-${name}`);
    await page.waitForFunction(() => __aetheris.story.maze.shot.kind === 'catch', null, { timeout: 30000, polling: 'raf' });
    await W(600); await shot(`12-catch-${name}`);
    await W(2500);
  }
}
if (want('dark')) {
  // Torch out, eyes fully adapted, looking down a corridor.
  await reset('b4'); await at(8, 25, Math.PI, 0, 0, false); await W(6000); await shot('13-dark-adapted');
}
if (want('bridge')) {
  await ev(() => { const m = __aetheris.story.maze; m.stalkers.reset(1e9); });
  const b = await ev(() => { const B = __aetheris.mazeLib.BRIDGES?.[0]; return B ? [B.c, B.r0] : null; });
  if (b) { await at(b[0], b[1] - 1, Math.PI, 0, 0, true); await W(800); await shot('09-bridge-room'); await at(b[0], b[1] - 1, Math.PI, 0, 0, false); await W(4000); await shot('10-bridge-room-dark'); }
}
await browser.close(); server.close();
if (errors.length) { console.log('PROBLEMS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('shots in', out);
