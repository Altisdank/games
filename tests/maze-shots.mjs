// Pictures of the maze creatures and the fear effects (no pass or fail beyond page errors and a group that stops).
//   node tests/maze-shots.mjs              every group
//   node tests/maze-shots.mjs sniff,fear   only these; each has its own page and a fresh start (--list: the names)
// REDUCE=1: with reduced motion. More settings: tests/harness.mjs.
import * as H from './harness.mjs';
const groups = {}, NAMES = ['stare', 'sniff', 'watcher', 'chase', 'fear', 'catch', 'dark', 'bridge'];
const pick = process.argv[2] && process.argv[2] !== '--list' ? process.argv[2].split(',') : NAMES, unknown = pick.filter((n) => !NAMES.includes(n));
if (process.argv[2] === '--list' || unknown.length) { console.log(unknown.length ? `No such group: ${unknown}. There are: ${NAMES}` : NAMES.join('\n')); process.exit(unknown.length ? 2 : 0); }
const { browser, base, close } = await H.boot(), out = H.pictureDir('tests/shots/maze');
let page;
const ev = (fn, arg) => page.evaluate(fn, arg), W = (ms) => H.W(page, ms), shot = (name) => H.picture(page, `${out}/${name}.png`);
// Put the player at cell (c,r) (+dx,dz metres), facing yaw; everyone reset and held still unless free.
const at = (c, r, yaw, dx = 0, dz = 0, torch = false) => ev(([c, r, yaw, dx, dz, torch]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); a.foot.torchOn = torch; }, [c, r, yaw, dx, dz, torch]);
// keep: ids left awake (the rest are switched off for the shot)
const reset = (keep = '') => ev((keep) => { const m = __aetheris.story.maze; m.stalkers.reset(0); m.entered = m.scared = m.visited = true; for (const e of m.stalkers.list) e.off = !!keep && !keep.split(',').includes(e.id); }, keep);

groups.stare = async () => {
  // The Stare behind the bars, torch on: it sees you and lunges.
  await reset('w0'); await at(8, 8, -Math.PI / 2, 0, 0, true); await W(1800); await shot('01-stare-bars-lit');
  await at(8, 8, -Math.PI / 2, 0, 0, false); await W(2500); await shot('02-stare-bars-dark');
};
groups.sniff = async () => {
  // The Listener comes to smell you (still, torch on: it cannot see).
  await reset('B2'); await at(10, 21, -Math.PI / 2, 0, 0, true);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('B2', a.foot.pos); });
  await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').close, null, { timeout: 90000, polling: 200 });
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); a.foot.yaw = Math.atan2(-(e.pos.x - a.foot.pos.x), -(e.pos.z - a.foot.pos.z)); });
  await W(2200); await shot('03-listener-sniff-lit');
  await ev(() => { __aetheris.foot.torchOn = false; }); await W(2500); await shot('04-listener-sniff-dark');
};
groups.watcher = async () => {
  await reset('W1'); await at(8, 24, Math.PI / 2, 0, 0, false);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('W1', a.foot.pos); });
  await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'W1').close, null, { timeout: 90000, polling: 200 });
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); a.foot.yaw = Math.atan2(-(e.pos.x - a.foot.pos.x), -(e.pos.z - a.foot.pos.z)); a.foot.pitch = -0.2; });
  await W(2500); await shot('05-stare-sniff-dark');
};
groups.chase = async () => {
  await reset('W1'); await at(10, 24, Math.PI / 2, 0, 0, true);
  await ev(() => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); e.pos.set(a.foot.pos.x - 9, 0, a.foot.pos.z); a.foot.yaw = Math.PI / 2; });
  await W(900); await shot('06-stare-chase');
};
groups.fear = async () => {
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
};
groups.catch = async () => {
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
};
groups.dark = async () => {
  // Torch out, eyes fully adapted, looking down a corridor.
  await reset('b4'); await at(8, 25, Math.PI, 0, 0, false); await W(6000); await shot('13-dark-adapted');
};
// Resolves to 'skipped' until the bridge rooms (design/bridge.md) are in the grid.
groups.bridge = async () => {
  const b = await ev(() => { const G = __aetheris.mazeLib.GRID, r = G.findIndex((row) => row.includes('+')); return r < 0 ? null : [G[r].indexOf('+'), r - 1]; });
  if (!b) return 'skipped: there are no bridge rooms yet';
  await ev(() => { __aetheris.story.maze.stalkers.reset(1e9); });
  await at(...b, 0, 0, 0, true); await W(800); await shot('09-bridge-room');
  await at(...b, 0, 0, 0, false); await W(4000); await shot('10-bridge-room-dark');
};

let bad = 0;
try {
  for (const n of pick) {
    let note; const t0 = Date.now(), errors = [], ctx = await browser.newContext({ viewport: H.VIEW, reducedMotion: process.env.REDUCE ? 'reduce' : 'no-preference' });
    try { page = H.listen(await ctx.newPage(), errors); await page.goto(base); await H.ready(page); await H.toHollow(page); note = await groups[n](); }
    catch (e) { errors.push('stopped: ' + String(e.message).split('\n')[0]); }
    await ctx.close().catch(() => {});
    if (errors.length) bad++;
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${n} (${Math.round((Date.now() - t0) / 1000)} s) ${[note, ...new Set(errors)].filter(Boolean).join(' | ')}`);
  }
} finally { await close(); }
console.log('shots in', out); process.exit(bad ? 1 : 0);
