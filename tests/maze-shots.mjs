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
// Something that takes game time, or the group stops and says what never came.
const wait = async (what, fn, arg, secs = 30, polling = 50) => { if (!await H.until(page, fn, arg, secs, polling)) throw new Error(`${what}: not within ${secs} s of game time`); };
// Put the player at cell (c,r) (+dx,dz metres), facing yaw, the torch lit or not.
const at = (c, r, yaw, dx = 0, dz = 0, torch = false) => ev(([c, r, yaw, dx, dz, torch]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); a.foot.torchOn = torch; }, [c, r, yaw, dx, dz, torch]);
// keep: ids left awake (the rest are switched off for the shot)
const reset = (keep = '') => ev((keep) => { const m = __aetheris.story.maze; m.stalkers.reset(0); m.entered = m.scared = m.visited = true; m.stones.carried = 0; for (const e of m.stalkers.list) e.off = !!keep && !keep.split(',').includes(e.id); }, keep);
// Turn to a beast. pitch: up (+) or down (-) from level, to where its head is.
const lookAt = (id, pitch = 0) => ev(([id, pitch]) => { const a = __aetheris, f = a.foot, e = a.story.maze.stalkers.list.find((e) => e.id === id); f.yaw = Math.atan2(-(e.pos.x - f.pos.x), -(e.pos.z - f.pos.z)); f.pitch = pitch; }, [id, pitch]);
// The beast `off` metres west of the player, facing him, on the hunt. near: from the frame it is that close the beasts
// keep their pose, in mid-stride, until free(). A Stare covers six metres a second, more than a picture can wait for.
const hunt = (id, off, near = 0) => ev(([id, off, near]) => { const a = __aetheris, f = a.foot, st = a.story.maze.stalkers, e = st.list.find((e) => e.id === id), t0 = a.G.time;
  e.pos.set(f.pos.x - off, 0, f.pos.z); e.yaw = -Math.PI / 2; e.sus = 1; st.go(e, 'chase', f.pos);
  if (near) return __frames(() => { if (Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) < near) { st.update = () => null; return true; } if (a.G.time - t0 > 15) throw new Error(`${id} never came within ${near} m`); }); }, [id, off, near]);
const free = () => ev(() => { delete __aetheris.story.maze.stalkers.update; });

groups.stare = async () => {
  // The Stare behind the bars, torch on: it sees you and lunges.
  await reset('w0'); await at(8, 8, -Math.PI / 2, 0, 0, true); await W(1800); await shot('01-stare-bars-lit');
  await at(8, 8, -Math.PI / 2, 0, 0, false); await W(2500); await shot('02-stare-bars-dark');
};
groups.sniff = async () => {
  // The Listener comes to smell you (still, torch on: it cannot see).
  await reset('B2'); await at(10, 21, -Math.PI / 2, 0, 0, true);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('B2', a.foot.pos); });
  await wait('the Listener at your face', () => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').close);
  await lookAt('B2', -0.25);
  await W(2200); await shot('03-listener-sniff-lit');
  // it stays for the second picture: its lingering starts again
  await ev(() => { const a = __aetheris; a.foot.torchOn = false; a.story.maze.stalkers.list.find((e) => e.id === 'B2').linger = 0.001; }); await W(2500); await shot('04-listener-sniff-dark');
};
groups.watcher = async () => {
  await reset('W1'); await at(8, 24, Math.PI / 2, 0, 0, false);
  await ev(() => { const a = __aetheris; a.story.maze.stalkers.summon('W1', a.foot.pos); });
  await wait('the Stare at your face', () => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'W1').close);
  await lookAt('W1', -0.2);
  await W(2500); await shot('05-stare-sniff-dark');
};
groups.chase = async () => {
  // The Stare has seen the torch and comes running down the gallery.
  await reset('W1'); await at(12, 24, Math.PI / 2, 0, 0, true);
  await hunt('W1', 15, 6.5); await shot('06-stare-chase'); await free();
};
groups.fear = async () => {
  await reset('w0'); await at(8, 7, Math.PI, 0, 0, true);
  await ev(() => { const m = __aetheris.story.maze; m.entered = true; m.scared = false; });
  // Hold the close-up at chosen moments, so slow screenshots do not miss them. The hush that hides the HUD is held
  // with it: in play it lasts two seconds from the start of the scare.
  await ev(() => { const m = __aetheris.story.maze, S = m.shot, run = S.update.bind(S); window.__hold = 0.14; S.update = (dt) => { run(Math.max(0, Math.min(dt, window.__hold - S.t))); if (S.e && window.__hold < 99) m.hushT = 2 - S.t; }; });
  await at(8, 8, Math.PI, 0, 0, true);
  for (const [t, name] of [[0.14, '07a-scare-lunge'], [0.5, '07-first-scare'], [0.76, '07b-scare-rip']]) {
    await ev((t) => { window.__hold = t; }, t);
    await wait(`the scare at ${t} s`, (t) => __aetheris.story.maze.shot.t >= t - 0.001, t, 10);
    await W(250); await shot(name);
  }
  await ev(() => { window.__hold = 99; }); await W(1800); await shot('08-first-scare-later');
};
groups.catch = async () => {
  // Caught by the Stare, which sees the torch of one who stands still, and by the Listener, which hears the steps of
  // one who backs away from it (it only smells one who stands still).
  for (const [id, name, c, off, back, pitch] of [['W1', 'stare', 10, 8, false, 0], ['B2', 'listener', 5, 4.5, true, -0.45]]) {
    if (id !== 'W1') await W(6500);   // the retry after the first, and its advice read and gone
    await reset(id); await at(c, 24, Math.PI / 2, 0, 0, true);
    // Close. The Listener gains on a walker by less than a metre a second: it needs no holding.
    if (back) { await page.keyboard.down('s'); await hunt(id, off); await wait(`the ${name} close`, (id) => __aetheris.story.maze.stalkers.list.find((e) => e.id === id).d < 3.2, id, 15, 'raf'); } else await hunt(id, off, 3.2);
    await lookAt(id, pitch); await shot(`11-near-${name}`); await free();
    await wait(`the ${name} taking you`, () => __aetheris.story.maze.shot.kind === 'catch', null, 15, 'raf');
    if (back) await page.keyboard.up('s');
    await W(600); await shot(`12-catch-${name}`);
  }
};
groups.dark = async () => {
  // Torch out, eyes fully adapted, looking down a gallery. Then lit, along a long wall: does the stone repeat?
  await reset('b4'); await at(8, 24, Math.PI / 2, 0, 0, false); await W(6000); await shot('13-dark-adapted');
  await at(9, 24, -Math.PI / 2 + 0.45, 0, 0.9, true); await W(1500); await shot('14-wall-lit');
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
    try {
      page = H.listen(await ctx.newPage(), errors); await page.goto(base); await H.ready(page); await H.toHollow(page);
      await H.radioQuiet(page, ['entrance', 'maze']);   // deep in the maze the voices from the way down are long done
      note = await groups[n]();
    } catch (e) { errors.push('stopped: ' + String(e.message).split('\n')[0]); }
    await ctx.close().catch(() => {});
    if (errors.length) bad++;
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${n} (${Math.round((Date.now() - t0) / 1000)} s) ${[note, ...new Set(errors)].filter(Boolean).join(' | ')}`);
  }
} finally { await close(); }
console.log('shots in', out); process.exit(bad ? 1 : 0);
