// Pictures of the ending's scene, beat by beat, for judging by eye. Drives finale.start itself, with the skiff at its
// berth, so it needs nothing of the story around it. Also counts: no shader built by any of it, and what it costs to draw.
//   node tests/ending-shots.mjs                every group
//   node tests/ending-shots.mjs wide,phone     only these (--list: the names)
// SHOTS: the picture folder (default tests/shots/ending). More settings: tests/harness.mjs.
import * as H from './harness.mjs';
const NAMES = ['flight', 'wide', 'phone', 'calm', 'close', 'after'];
const pick = process.argv[2] && process.argv[2] !== '--list' ? process.argv[2].split(',') : NAMES, unknown = pick.filter((n) => !NAMES.includes(n));
if (process.argv[2] === '--list' || unknown.length) { console.log(unknown.length ? `No such group: ${unknown}. There are: ${NAMES}` : NAMES.join('\n')); process.exit(unknown.length ? 2 : 0); }
const { browser, base, close } = await H.boot(), out = H.pictureDir('tests/shots/ending');
let page, bad = 0;
const ev = (fn, arg) => page.evaluate(fn, arg), shot = (name) => H.picture(page, `${out}/${name}.png`);
const check = (ok, text) => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', text); };

// In the page: E stops the ceremony at any second and puts the eye anywhere.
async function kit(calm) {
  const { dusk } = await import('/src/finale.js'), a = __aetheris, f = a.story.finale, real = f.update.bind(f), s = a.skiff;
  a.settings.set('calm', calm);
  document.body.classList.add('shots'); const css = document.createElement('style'); css.textContent = 'body > *:not(canvas):not(script) { visibility: hidden !important } canvas { visibility: visible !important }'; document.head.append(css);
  [0, 1, 2].forEach(a.flipSwitch); a.story.enterSky(); a.story.boarded(); a.G.phase = 'drive'; a.G.cam = 'chase'; s.occupied = true; a.foot.leave();
  const E = window.E = {
    beats: [], view: null, step: 0, clock: a.G.time,
    tick(dt) { E.clock += dt; real(E.clock, false, dt, { skiff: s, calm }); a.world.mend(dusk(f.t)); },
    // The skiff at its berth, or anywhere on the way up; the ending's own camera (story.moor, main.js) does the rest.
    berth(out = 29, up = -2, eye = [50, 8]) { const g = f.goal, V = (d, y) => g.clone().setY(g.y + y).add({ x: 0, y: 0, z: -d }); s.pos.copy(V(out, up)); s.vel.set(0, 0, 0); s.alt = s.pos.y; s.yaw = Math.PI; a.story.endT = 1e9; a.story.ending = { berth: V(out, up), eye: V(...eye) }; },
    to(t) { if (f.t > t) f.reset(); if (f.t < 0) f.start({ from: s.pos.clone().add({ x: 0, y: 0, z: 4 }), calm }); while (f.t < t - 1e-6) E.tick(Math.min(1 / 30, t - f.t)); },
    from(p, to) { E.view = p && [p, to]; },
  };
  f.onBeat = (name, i, pos) => E.beats.push([name, i, +f.t.toFixed(2), pos.toArray().map((v) => +v.toFixed(1))]);
  f.update = () => E.tick(0);
  const look = a.camera.lookAt.bind(a.camera), g = f.goal;
  a.camera.lookAt = (v) => { if (E.view) { a.camera.position.set(g.x + E.view[0][0], g.y + E.view[0][1], g.z + E.view[0][2]); look(g.x + E.view[1][0], g.y + E.view[1][1], g.z + E.view[1][2]); } else look(E.lean && f.look ? f.look : v); };
}
const cost = () => ev(() => new Promise((done) => {
  const R = __aetheris.renderer, n = {}; window.__draw = true; R.info.autoReset = false;
  const count = () => { R.info.reset(); requestAnimationFrame(() => requestAnimationFrame(() => { const all = { calls: R.info.render.calls, tris: R.info.render.triangles }; if (!n.all) { n.all = all; __aetheris.story.finale.group.visible = false; R.info.reset(); requestAnimationFrame(() => requestAnimationFrame(() => { n.none = { calls: R.info.render.calls, tris: R.info.render.triangles }; __aetheris.story.finale.group.visible = true; R.info.autoReset = true; window.__draw = false; done({ calls: (n.all.calls - n.none.calls) / 2, tris: Math.round((n.all.tris - n.none.tris) / 2) }); })); } })); };
  requestAnimationFrame(count);
}));
const STOPS = [[1, 'berth'], [3.4, 'shard-out'], [4.6, 'shard-across'], [5.75, 'home'], [6.9, 'ring-0'], [8.15, 'ring-1'], [9.45, 'ring-2'], [10.4, 'level'], [11.1, 'drop-1'], [11.6, 'drop-2'], [11.85, 'drop-3'], [12.1, 'drop-4'], [14, 'beam'], [16.5, 'sky-1'], [19, 'sky-2'], [24.5, 'sky-3'], [32, 'last']];
const ceremony = async (tag, lean) => { await ev((lean) => { E.berth(); E.lean = lean; }, lean); await H.W(page, 3500); for (const [t, name] of STOPS) { await ev((t) => E.to(t), t); await shot(`${tag}-${String(t).padStart(4, '0')}-${name}`); } };

const groups = {
  async flight() {
    for (const [d, up] of [[230, -75], [140, -52], [75, -20]]) { await ev(([d, up]) => E.berth(d, up, [d + 13, up + 4]), [d, up]); await H.W(page, 3500); await ev(() => E.tick(0.7)); await shot(`flight-${d}`); }
    console.log('  cost on the way up', JSON.stringify(await cost()));
  },
  async wide() {
    await ceremony('wide', true);
    const beats = await ev(() => E.beats); console.log('  beats', JSON.stringify(beats));
    console.log('  cost at the end', JSON.stringify(await cost()));
  },
  phone: () => ceremony('phone', true),
  calm: () => ceremony('calm', true),
  async close() {
    await ev(() => E.berth()); await H.W(page, 1500);
    for (const [name, t, p, to] of [['keel-open', 1.2, [0, 3, -24], [0, 0, 0]], ['shard-in', 5.45, [2, 3, -17], [0, 1, 0]], ['shut', 7.2, [2, 3, -17], [0, 1, 0]], ['clock', 10.4, [10, 11, -34], [0, 1, 0]], ['clinging', 4, [6, 21, -14], [5, 21, 5]], ['clinging-side', 4, [18, 23, -2], [5, 21, 5]], ['fall-near', 11.5, [2, 9, -42], [4, 9, -20]], ['face', 4, [3, 22, -6], [6, 21.5, 6]], ['back', 4, [14, 22, 10], [6, 21.5, 6]], ['yoke', 1.2, [16, 14, -32], [0, 24, 0]], ['sky-up', 24.5, [0, 8, -50], [0, 50, 0]], ['sky-sun', 24.5, [0, 8, 50], [0, 10, -60]]]) {
      await ev(([t, p, to]) => { E.to(t); E.from(p, to); }, [t, p, to]); await shot(`close-${name}`);
    }
  },
  async after() {   // a finished game, resumed: nobody has started the ceremony; and a skip from the middle of it
    await ev(() => { E.berth(); const f = __aetheris.story.finale; f.reset(); f.end(); E.tick(0.01); }); await H.W(page, 3500); await shot('after-resumed');
    await ev(() => { const f = __aetheris.story.finale; f.reset(); E.to(8); f.end(); E.tick(0.01); }); await shot('after-skipped');
    await ev(() => { __aetheris.story.finale.reset(); E.tick(0.01); }); await shot('after-reset');
  },
};
try {
  for (const n of pick) {
    const errors = [], t0 = Date.now(), ctx = await browser.newContext({ viewport: n === 'phone' ? { width: 390, height: 844 } : H.VIEW });
    try {
      page = H.listen(await ctx.newPage(), errors);
      await page.addInitScript(() => { window.__links = 0; const P = WebGL2RenderingContext.prototype, link = P.linkProgram; P.linkProgram = function (p) { window.__links++; return link.call(this, p); }; });
      await page.goto(base); await H.ready(page); await page.waitForFunction(() => __aetheris.warm.done, null, { timeout: H.START });
      await page.click('#solo'); await H.W(page, 200); await ev(kit, n === 'calm');
      const lights = () => ev(() => { let s = __aetheris.camera, k = 0; while (s.parent) s = s.parent; s.traverseVisible((o) => { if (o.isLight) k++; }); return k; });
      const built = await ev(() => window.__links), lit = await lights();
      await groups[n]();
      check(await ev(() => window.__links) === built, `${n}: no shader built (${built} before)`); check(await lights() === lit, `${n}: the same ${lit} lights`);
    } catch (e) { errors.push('stopped: ' + String(e.message).split('\n')[0]); }
    await ctx.close().catch(() => {});
    check(!errors.length, `${n} (${Math.round((Date.now() - t0) / 1000)} s) ${[...new Set(errors)].join(' | ')}`);
  }
} finally { await close(); }
console.log('shots in', out); process.exit(bad ? 1 : 0);
