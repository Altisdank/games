// The ending's scene without a browser: node tests/finale.mjs (some seconds). Builds the real finale.js and steps it:
// the beats come once each, in order and on time at any frame rate; a skip, a reset and a finished game show the right
// state from any moment; what falls passes near the skiff and never through it; no light, and no new material in play.
// Whether it looks right takes pictures: tests/ending-shots.mjs.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c));`)}`);
const pixels = new Uint8ClampedArray(1 << 22);
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? pixels : ['width', 'height'].includes(k) ? 64 : any()), apply: () => any(), set: () => true });
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }) };
globalThis.matchMedia = () => ({ matches: false });
const THREE = await import('three');
const { createWorld } = await import('../src/world.js'), { buildFinale, BEATS } = await import('../src/finale.js');
const old = await import('../src/hollow.js');

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const scene = new THREE.Scene(), world = createWorld(scene), before = new Set(); scene.traverse((o) => before.add(o));
const sent = [], f = buildFinale(scene, { mend: (k) => { sent.push(k); world.mend(k); } });
const V = (x, y, z) => new THREE.Vector3(x, y, z), eyeOut = [50, 8];
assert(old.buildFinale === buildFinale, 'hollow.js still hands out buildFinale');

const berth = (turn = Math.PI) => { const d = V(Math.sin(turn), 0, Math.cos(turn)); return { d, skiff: { pos: f.goal.clone().addScaledVector(d, 29).setY(f.goal.y - 2) }, eye: f.goal.clone().addScaledVector(d, eyeOut[0]).setY(f.goal.y + eyeOut[1]) }; };
let clock = 100;
const run = (fps, secs, B, calm = false, each = () => {}) => { const dt = 1 / fps; for (let i = 0; i < Math.round(secs * fps); i++) { clock += dt; f.update(clock, true, dt, { skiff: B.skiff, calm }); each(f.t); } };
const fly = (B, secs = 2) => { for (let i = 0; i < secs * 60; i++) { clock += 1 / 60; f.update(clock, false, 1 / 60, { skiff: B.skiff }); } };
const start = (B, calm = false) => { f.reset(); fly(B, 0.5); f.start({ from: B.skiff.pos.clone().addScaledVector(B.d, -4), calm }); };

// ---- the beats
const want = ['leave0', 'home0', 'ring0', 'ring1', 'ring2', 'drop0', 'beam0', 'sky0'], times = [BEATS.leave, BEATS.home, ...BEATS.ring, BEATS.drop, BEATS.beam, BEATS.sky];
assert(times.join() === '3.5,5.5,7,8.3,9.6,10.6,13,14' && BEATS.done === 24, `the times are those of design/ending.md (${times.join(', ')})`);
for (const fps of [20, 60, 7]) {
  const got = []; f.onBeat = (n, i, pos) => got.push([n + i, f.t, pos]);
  start(berth()); assert(f.t === 0, `${fps} fps: the clock starts at 0`); run(fps, 40, berth());
  const late = got.map(([, t], i) => t - times[i]);
  assert(got.map((g) => g[0]).join() === want.join(), `${fps} fps: every beat once, in order (${got.length})`);
  assert(late.every((d) => d > -1e-6 && d < 1 / fps + 1e-6), `${fps} fps: none early, none more than a frame late (latest ${Math.max(...late).toFixed(3)} s)`);
  assert(got.every(([, , p]) => p.isVector3 && p.distanceTo(f.goal) < 40), `${fps} fps: each has its place`);
}
{ const got = []; f.onBeat = (n) => got.push(n); start(berth()); clock += 0.016; for (let i = 0; i < 300; i++) f.update(clock, true, 0, { skiff: berth().skiff }); assert(!got.length && f.t === 0, 'a pause (no time passes) stops it'); }

// ---- the last state: the same however it is reached
const what = (o) => { const out = []; o.updateMatrixWorld(true); o.traverse((x) => { if (!x.isMesh && x.name !== 'eyes') return; let v = true; for (let p = x; p; p = p.parent) v &&= p.visible || p === f.group; out.push([x, v]); }); return out; };
const parts = what(f.group).map(([o]) => o), rings = parts.filter((o) => o.receiveShadow && o.material.metalness === 0.55 && o.material.vertexColors), skins = parts.filter((o) => o.material.customProgramCacheKey?.().includes('K') || o.name === 'eyes');
const level = () => rings.every((r) => V(0, 1, 0).applyQuaternion(r.quaternion).y > 0.99999 && Math.abs(r.position.y) < 1e-3);
const seen = (list) => { const on = new Map(what(f.group)); return list.filter((o) => on.get(o)).length; };
const last = () => ({ level: level(), thing: seen(skins), mend: sent[sent.length - 1], shown: what(f.group).map(([, v]) => +v).join('') });
assert(rings.length === 3 && skins.length === 6, `three rings, and the follower in six pieces (${rings.length}, ${skins.length})`);
const good = (s) => s.level && !s.thing && s.mend === 1;
f.onBeat = null; start(berth()); assert(!level() && seen(skins) === 3, 'at the start the rings lean and it hangs in the chains, body, head and eyes');
run(60, 40, berth()); const whole = last(); assert(good(whole), 'played to the end: rings level, nothing in the chains, the sky mended');
let bad = [];
for (const t of [0, 0.4, 3.6, 5.6, 7.1, 9, 10.7, 11.8, 13.2, 17, 23.9, 30]) {
  const got = []; start(berth()); run(60, t, berth()); f.onBeat = (n) => got.push(n); f.end(); run(60, 1 / 60, berth()); f.onBeat = null;
  const s = last(); if (!good(s) || s.shown !== whole.shown || got.length || f.t < BEATS.done) bad.push(t);
}
assert(!bad.length, `end() from any second gives that same state at once and calls no beat (${bad.join(', ') || '12 moments'})`);
bad = [];
for (const t of [0.4, 3.6, 5.6, 9, 11.2, 13.2, 17, 30]) {
  start(berth()); run(60, t, berth()); f.reset(); const m = sent[sent.length - 1]; fly(berth(), 0.1);
  if (f.t !== -1 || m !== 0 || level() || seen(skins) !== 3) bad.push(t);
  const got = []; f.onBeat = (n) => got.push(n); f.start({ from: berth().skiff.pos }); run(60, 15, berth()); f.onBeat = null; if (got.length !== 8) bad.push(t);
}
assert(!bad.length, `reset() from any second makes it as new, and it can be played again (${bad.join(', ') || '8 moments'})`);
f.reset(); run(60, 0.05, berth()); assert(good(last()) && last().shown === whole.shown, 'a finished game that is resumed (won, never started) shows the last state');
f.reset(); f.update(clock += 0.02, true); assert(good(last()), 'and also through the old call, update(t, true)');
f.reset(); f.update(clock += 0.02, false); assert(f.t === -1 && !level(), 'the old call update(t, false) still shows the way up');

// ---- the follower
{
  const far = { pos: f.path[0].clone() }, near = { pos: f.path[1].clone() }; f.reset();
  f.update(clock += 0.02, false, 0.02, { skiff: far }); const a = seen(skins); f.update(clock += 0.02, false, 0.02, { skiff: near }); assert(a === 0 && seen(skins) === 3, 'it is there from the second ring on, not before');
}
const reach = (o) => { const p = o.geometry.attributes.position, m = o.matrixWorld, v = V(0, 0, 0), out = []; for (let i = 0; i < p.count; i += 23) out.push(v.fromBufferAttribute(p, i).applyMatrix4(m).clone()); return out; };
for (const [name, turn, calm] of [['', Math.PI, false], [' from the east', Math.PI / 2, false], [' from the south-west', -0.7, false], [' with reduced motion', Math.PI, true]]) {
  const B = berth(turn); let held = 1, least = 1e9, most = 0, keel = 1e9, last = null, step = 0, gone = false; start(B, calm); run(60, BEATS.drop - 0.01, B, calm);
  run(60, 5, B, calm, (t) => {
    const now = skins.filter((o) => o.isMesh && o.visible); f.group.updateMatrixWorld(true); if (!now.length) { gone ||= t; return; }
    const at = now[0].parent.position; if (t > BEATS.drop + 0.1 && last) step = Math.max(step, at.distanceTo(last)); last = at.clone();
    const pts = now.flatMap(reach); let lo = 1e9, hi = -1e9; const view = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 999); view.position.copy(B.eye); view.lookAt(f.goal); view.updateMatrixWorld();
    for (const p of pts) { least = Math.min(least, p.distanceTo(B.skiff.pos)); const q = p.clone().project(view); if (q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1) { lo = Math.min(lo, q.y); hi = Math.max(hi, q.y); } }
    if (t > BEATS.drop + 0.4) for (const p of pts) if (Math.abs(p.y - f.goal.y) < 11) keel = Math.min(keel, Math.hypot(p.x - f.goal.x, p.z - f.goal.z));
    most = Math.max(most, (hi - lo) / 2);
    if (t > BEATS.drop + 0.4 && t < 12.61) for (const [fov, wide] of [[62, 16 / 9], [75, 390 / 844], [62, 844 / 390]]) { view.fov = fov; view.aspect = wide; view.updateProjectionMatrix(); view.lookAt(f.look); view.updateMatrixWorld(); held = Math.min(held, pts.filter((p) => { const q = p.clone().project(view); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; }).length / pts.length); }
  });
  if (calm) assert(least > 14 && most < 0.33, `the fall${name}: far off, never closer than ${least.toFixed(1)} m, at most ${(most * 100).toFixed(0)} % of the view`);
  if (!calm) assert(held > 0.95, `an eye that follows finale.look keeps it in the picture until 12.6 s, on a wide screen and on a phone held either way (${(held * 100).toFixed(0)} % of it)`);
  if (!calm) assert(least > 5 && least < 11 && most > 0.33, `the fall${name}: past the skiff at ${least.toFixed(1)} m (its hull reaches 4), filling ${(most * 100).toFixed(0)} % of the view's height`);
  assert(keel > 6 && step < 1.7 && gone < BEATS.drop + 4.2, `  clear of the keel (${keel.toFixed(1)} m), no jump in its path (${step.toFixed(2)} m a frame), gone after ${(gone - BEATS.drop).toFixed(1)} s`);
}

// ---- the rings leave the shard in sight, whatever way they happened to turn when it began
{
  const hoops = parts.filter((o) => o.receiveShadow && o.material.metalness === 0.55 && o.material.vertexColors), before4 = [], q = new THREE.Quaternion(); let near = 1e9, turned = 0;
  for (const [n, turn] of [Math.PI, 0.4, 2, -1.2, Math.PI, 5].entries()) {
    clock += 3.7 * n; const B = berth(turn), view = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 999), at = f.goal.clone().addScaledVector(B.d, 4).setY(f.goal.y + 2.9); f.reset(); run(60, 0.05, B); start(B);
    view.position.copy(B.eye); view.lookAt(f.goal); view.updateMatrixWorld(); const mid = at.clone().project(view); before4.length = 0;
    run(60, 6.4, B, false, (t) => {
      hoops.forEach((o, i) => { o.getWorldQuaternion(q); if (before4[i]) turned = Math.max(turned, before4[i].angleTo(q)); before4[i] = q.clone(); });
      if (t < 4) return; f.group.updateMatrixWorld(true);
      for (const p of hoops.flatMap(reach)) if (p.distanceTo(B.eye) < at.distanceTo(B.eye)) { p.project(view); near = Math.min(near, Math.hypot((p.x - mid.x) * view.aspect, p.y - mid.y)); }
    });
  }
  assert(near > 0.12, `from 4 to 6.4 s no ring passes in front of the shard (nearest ${(near * 50).toFixed(0)} % of the view's height from its middle, 6 starts)`);
  assert(turned < 0.05, `and none jumps to get out of the way (at most ${(turned * 60).toFixed(1)} radians a second)`);
}

// ---- the shard is the relic's
{
  const size = (g) => { g.computeBoundingBox(); return [...g.boundingBox.min, ...g.boundingBox.max].map((v) => v.toFixed(4)).join(); }, tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const mine = parts.find((o) => o.material.emissive?.getHex() === 0xc98a45); let relic = null; for (const o of before) if (o.isMesh && o.material.emissive?.getHex() === 0xc98a45) relic = o;
  assert(relic && size(mine.geometry) === size(relic.geometry) && tris(mine.geometry) === tris(relic.geometry) && mine.material.color.equals(relic.material.color) && mine.material.customProgramCacheKey() === relic.material.customProgramCacheKey(), 'the shard that goes home has the shape, the colour and the glass of the one on the plinth');
}

// ---- cost and the shader rule
{
  let lights = 0; f.group.traverse((o) => { if (o.isLight) lights++; }); assert(lights === 0, 'it brings no light');
  const mats = () => { const s = new Map(); f.group.traverse((o) => { if (o.material) s.set(o.uuid, `${o.material.uuid} ${o.material.version} ${o.material.side} ${o.material.transparent} ${o.castShadow} ${o.receiveShadow} ${JSON.stringify(o.material.defines || {})}`); }); return JSON.stringify([...s]); };
  const a = mats(), kids = parts.length; start(berth()); let same = true, most = 0, tris = 0;
  run(20, 30, berth(), false, () => { same &&= mats() === a; let n = 0, k = 0; for (const [o, v] of what(f.group)) if (v) { const g = o.geometry; n += o.castShadow ? 2 : 1; k += (o.castShadow ? 2 : 1) * (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.count || 1); } most = Math.max(most, n); tris = Math.max(tris, k); });
  let nan = 0; f.group.traverse((o) => { if (o.geometry) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) nan++; }); assert(!nan, 'every corner of every model is a number');
  assert(same && what(f.group).length === kids, 'every material, its settings and who casts shadows stay the same from first to last');
  const way = 18, was = 6;   // the hoops and pennants on the way up, and the anchor's six draws before it was finished
  assert(most - way - was < 12, `at most ${most - way - was} draws more than the plain anchor had, shadows counted (${Math.round(tris / 1000)} thousand triangles at the worst moment)`);
}

// ---- the sky
{
  const sun = scene.children.find((o) => o.isDirectionalLight), hemi = scene.children.find((o) => o.isHemisphereLight), cam = V(0, 100, -100), look = () => { world.update(1 / 60, cam, null); return JSON.stringify([sun.intensity, sun.color, hemi.intensity, hemi.color, hemi.groundColor, scene.fog.color, world.sunDir, world.sky.skyMat.uniforms.uMend.value, world.sky.waterMat.uniforms.uMend.value, world.sky.fallMat.uniforms.uDim.value]); };
  world.mend(0); const day = look(), bright = sun.intensity; world.mend(1); const dusk = look(), low = sun.intensity; world.mend(0);
  assert(day !== dusk && low < bright * 0.7 && look() === day, 'mend(1) is dusk, and mend(0) is the very same day again');
  const code = world.sky.skyMat.fragmentShader; assert(/if \(uMend > 0\.0\)/.test(code) && !/fwidth|dFd/.test(code.slice(code.indexOf('if (uMend > 0.0)'))), 'the day never enters the branch that paints the dusk, and no screen difference is taken inside it');
}
process.exit(failed ? 1 : 0);
