// Pictures of the maze itself, part by part, torch lit and torch out: for judging how it looks (no pass or fail
// beyond page errors). The beasts are switched off; tests/maze-shots.mjs has their pictures.
//   node tests/art-shots.mjs               every view
//   node tests/art-shots.mjs hall,room1    only the views whose names start so (--list: the names)
// TAG=before: into tests/shots/art/before. ONLY=lit or ONLY=dark: that half alone.
// AT=c,r,yaw,pitch,dx,dz: one more view, from that cell (the last four may be left out).
//   node tests/art-shots.mjs --check       no browser: builds the maze in plain Node and runs the rule of the walking
//                                          room (src/dressing.js: nothing below 2.2 m further than 0.45 m out from a wall)
// More settings (browser, graphics card, picture folder): tests/harness.mjs.
import * as H from './harness.mjs';

const E = -Math.PI / 2, W_ = Math.PI / 2, N = Math.PI;   // yaw: 0 looks further in (a higher row), E toward higher columns
// [name, column, row, yaw, pitch, metres off the middle of the cell: x, z]
const VIEWS = [
  // the first hall and the passage to the cage
  ['hall-landing', 8, 2, 0],
  ['hall-door', 8, 5, 0, 0.1, 0, -0.2],
  ['hall-wall', 4, 3, W_, 0.05],
  ['hall-corner', 12, 1, -2.4, 0.1],
  ['passage', 8, 7, 0],
  ['cage', 8, 8, E],
  // the sleeper's corridors
  ['sleeper-west', 8, 10, W_],
  ['sleeper-turn', 2, 11, 0],
  ['sleeper-long', 2, 13, E],
  ['sleeper-stones', 14, 15, W_],
  ['sleeper-door', 9, 15, 0, 0, 0, 1],
  // the first galleries
  ['gallery-north', 4, 18, E],
  ['gallery-aisle', 6, 19, 0],
  ['gallery-middle', 8, 21, W_],
  ['gallery-niche', 3, 23, W_, 0, 1, 0],
  ['gallery-south', 14, 24, W_],
  ['gallery-gate', 8, 24, 0],
  // the first bridge room
  ['room1-enter', 8, 26, 0],
  ['room1-head', 8, 27, 0, -0.15, 0, -1.2],
  ['room1-planks', 8, 29, 0, -0.25],
  ['room1-down', 8, 29, W_, -0.9],
  ['room1-bank', 4, 27, -0.6, -0.2],
  ['room1-wall', 3, 26, W_, 0.1],
  ['room1-back', 8, 33, N, -0.15],
  // the second galleries
  ['deep-north', 2, 36, E],
  ['deep-bars', 8, 36, 0],
  ['deep-middle', 8, 38, W_],
  ['deep-aisle', 2, 40, 0],
  ['deep-south', 14, 43, W_],
  // the last door
  ['last-row', 4, 45, E],
  ['last-door', 8, 45, 0, 0, 0, 0.6],
  ['concept', 8, 47, N, 0, 0, -1.2],   // a straight corridor toward a bulkhead door, as in the owner's concept picture
  ['fan', 12, 13, E, 0.05],
  ['switchboard', 8, 18, 0, 0, 0, 1.2],
  ['tanks', 11, 36, N, 0.1, 0, -0.8],
  ['vault', 8, 46, W_, 0, 0.6, -0.5],
  ['hook', 8, 27, -0.77, 0.05, 0, -1.2],
  ['lift', 9, 53, N, 0, 0.3, 0],
  ['clock', 8, 3, 0, 0.75],
  // the second bridge room
  ['room2-enter', 8, 48, 0.3],
  ['room2-head', 5, 49, 0, -0.2, 0, -1.2],
  ['room2-bend', 5, 53, E, -0.25],
  ['room2-island', 8, 53, E, -0.2],
  ['room2-last', 11, 54, 0, -0.2],
  ['room2-back', 11, 57, N, -0.1],
  // the last chamber
  ['out-chamber', 8, 60, 0],
  ['out-side', 6, 60, E, 0.1],
];
if (process.env.AT) VIEWS.push(['at', ...process.env.AT.split(',').map(Number)]);

const arg = process.argv[2];
if (arg === '--check') {
  const { register } = await import('node:module'), root = new URL('../', import.meta.url).href;
  const bodies = `data:text/javascript,${encodeURIComponent(`import { Group } from '${root}vendor/three.module.js';
const body = () => { const g = new Group(); g.userData = { drool: new Group(), pose() {} }; return g; };
export const stareBody = body, listenerBody = body, setXray = () => {};
export const grabHand = () => { const g = new Group(); g.userData.clench = () => {}; return g; };`)}`;
  register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => {
  const url = s === 'three' ? '${root}vendor/three.module.js' : s.endsWith('/creatures.js') ? ${JSON.stringify(bodies)} : null;
  return url ? { url, shortCircuit: true } : next(s, c); };`)}`);
  const pixels = new Uint8ClampedArray(1 << 22), any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? pixels : any()), apply: () => any(), set: () => true });
  globalThis.document = { createElement: () => ({ style: {}, getContext: () => any() }) }; globalThis.matchMedia = () => ({ matches: false }); globalThis.auditDressing = true;
  const THREE = await import('three'), { buildHollow } = await import('../src/hollow.js');
  const zone = buildHollow(new THREE.Scene()), bad = zone.dress.check();
  zone.updateMaze(0.016, 1);
  console.log(`${zone.dress.triangles} triangles hung in the maze: ${Object.entries(zone.dress.count).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  for (const [part, at] of Object.entries(zone.dress.names)) console.log(`ok   ${part}: something to name, at ${[...(at.toArray?.() || at)].map((v) => v.toFixed(0)).join(', ')}`);
  for (const b of bad) console.log('FAIL', b);
  console.log(bad.length ? `${bad.length} FAILED` : 'the walking room is clear');
  process.exit(bad.length ? 1 : 0);
}
if (arg === '--list') { console.log(VIEWS.map((v) => v[0]).join('\n')); process.exit(0); }
const want = arg ? arg.split(',') : null, views = VIEWS.filter(([n]) => !want || want.some((w) => n.startsWith(w)));
if (!views.length) { console.log(`No view starts with ${arg}. There are: ${VIEWS.map((v) => v[0]).join(' ')}`); process.exit(2); }

// What one whole frame costs from where the player stands: draw calls and triangles, the screen passes included.
const count = (page) => H.ev(page, () => new Promise((done) => {
  const R = __aetheris.renderer; window.__draw = true; R.info.autoReset = false;
  requestAnimationFrame(() => { R.info.reset(); requestAnimationFrame(() => { const n = { calls: R.info.render.calls, tris: R.info.render.triangles }; R.info.autoReset = true; window.__draw = false; done(n); }); });
}));

const { browser, base, close } = await H.boot(), out = H.pictureDir(`tests/shots/art${process.env.TAG ? '/' + process.env.TAG : ''}`);
const errors = [], worst = { calls: 0, tris: 0 };
let bad = 0;
try {
  // Reduced motion: the torch does not gutter, so a picture is never caught in a dip of the flame.
  const page = H.listen(await (await browser.newContext({ viewport: H.VIEW, reducedMotion: 'reduce' })).newPage(), errors);
  await page.goto(base); await H.ready(page); await H.toHollow(page);
  await H.ev(page, () => { const m = __aetheris.story.maze; Object.assign(m, { entered: true, scared: true, visited: true }); m.stalkers.reset(1e9); for (const e of m.stalkers.list) e.off = true; });
  const at = ([, c, r, yaw = 0, pitch = 0, dx = 0, dz = 0], torch) => H.ev(page, ([c, r, yaw, pitch, dx, dz, torch]) => {
    const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); a.foot.pitch = pitch; a.foot.torchOn = torch;
  }, [c, r, yaw, pitch, dx, dz, torch]);
  for (const half of ['lit', 'dark']) {
    if (process.env.ONLY && process.env.ONLY !== half) continue;
    // Torch out: the eye needs some seconds once; after that it stays adapted from view to view.
    if (half === 'dark') { await at(views[0], false); await H.W(page, 5000); }
    for (const v of views) {
      await at(v, half === 'lit'); await H.W(page, 800);
      await H.picture(page, `${out}/${v[0]}-${half}.png`);
      const n = half === 'lit' ? await count(page) : null;
      console.log(`shot ${`${v[0]}-${half}`.padEnd(22)}${n ? ` ${String(n.calls).padStart(4)} draw calls, ${String(Math.round(n.tris / 1000)).padStart(4)} thousand triangles` : ''}`);
      if (n) { worst.calls = Math.max(worst.calls, n.calls); worst.tris = Math.max(worst.tris, n.tris); }
    }
  }
} catch (e) { errors.push('stopped: ' + String(e.message).split('\n')[0]); }
finally { await close(); }
if (errors.length) { bad = 1; console.log('FAIL', [...new Set(errors)].slice(0, 6).join(' | ')); }
if (worst.calls) console.log(`the most in one view: ${worst.calls} draw calls, ${Math.round(worst.tris / 1000)} thousand triangles`);
console.log('shots in', out); process.exit(bad);
