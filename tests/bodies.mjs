// The creatures' bodies as they are built, without a browser: node tests/bodies.mjs (some seconds).
// Imports the real creatures.js and measures its meshes: no torn seams, the Stare's eyes clear of its skull, every
// tooth rooted in gum or bone, and the poses the maze drives by hand. Then the player's own hands (hands.js) and
// where the two close-ups put a head (shots.js). It proves that the shapes hold together and stay on the screen,
// not that they look right: that takes pictures (tests/looks-shots.mjs).
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c));`)}`);
const THREE = await import('three');
const { stareBody, listenerBody, grabHand } = await import('../src/creatures.js');

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ray = new THREE.Raycaster();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Edges of a mesh that do not have exactly two faces, once corners in the same place count as one.
function seams(geo) {
  const p = geo.attributes.position, ids = new Map(), at = [], edges = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`; if (!ids.has(k)) ids.set(k, ids.size); at.push(ids.get(k)); }
  const n = geo.index ? geo.index.count : p.count, ix = (i) => at[geo.index ? geo.index.getX(i) : i];
  for (let i = 0; i < n; i += 3) {
    const t = [ix(i), ix(i + 1), ix(i + 2)]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a; edges.set(key, (edges.get(key) || 0) + 1); }
  }
  let bad = 0; for (const c of edges.values()) if (c !== 2) bad++;
  return bad;
}
// Sheets, and tubes whose open end is buried in something else.
const OPEN = ['cheeks', 'fan', 'tail', 'throat', 'finger'];
function torn(body) {
  const seen = new Set(), bad = [];
  body.traverse((o) => {
    if (!o.isMesh || !o.visible || OPEN.includes(o.name) || seen.has(o.geometry)) return;
    seen.add(o.geometry); const n = seams(o.geometry); if (n) bad.push(`${o.name || o.geometry.type} ${n}`);
  });
  return { meshes: seen.size, bad };
}
const named = (body, name) => { const out = []; body.traverse((o) => { if (o.name === name) out.push(o); }); return out; };
// Is the point (in the space the meshes hang in) inside one of these closed meshes? Crossings along three rays, two must agree.
const DIRS = [V(0.31, 0.83, 0.46), V(-0.52, -0.71, 0.47), V(0.64, -0.12, -0.76)].map((d) => d.normalize()), probe = new THREE.Mesh(undefined, both);
function inside(point, solids) {
  return solids.some((m) => DIRS.filter((d) => {
    probe.geometry = m.geometry; probe.matrixWorld.copy(m.matrix);
    ray.set(point, d); const hits = []; probe.raycast(ray, hits); return hits.length % 2 === 1;
  }).length >= 2);
}
// How many of a mouth's teeth have the middle of their root inside the flesh or bone they grow from.
function rooted(body) {
  let n = 0, out = [];
  for (const teeth of named(body, 'teeth')) {
    const solids = teeth.parent.children.filter((o) => o.isMesh && !o.isInstancedMesh && ['gum', 'palate', 'skull', 'jaw', 'floor'].includes(o.name));
    const m = new THREE.Matrix4(), p = V(0, 0, 0);
    for (let i = 0; i < teeth.count; i++) { teeth.getMatrixAt(i, m); p.setFromMatrixPosition(m); n++; if (!inside(p, solids)) out.push(`${teeth.parent.name || 'head'} x ${p.x.toFixed(3)} z ${p.z.toFixed(3)}`); }
  }
  return { n, out };
}

const stare = stareBody(1), listener = listenerBody(2), hand = grabHand();
for (const [name, body] of [['the Stare', stare], ['the Listener', listener], ['the grabbing hand', hand]]) {
  body.updateMatrixWorld(true);
  named(body, 'lid').forEach((l) => l.removeFromParent());   // a cap over the eyeball: open by design
  const t = torn(body); assert(t.bad.length === 0 && t.meshes >= 3, `${name}: no seam is torn open (${t.meshes} shapes${t.bad.length ? ', open edges: ' + t.bad.join('; ') : ''})`);
}
for (const [name, body] of [['the Stare', stare], ['the Listener', listener]]) {
  const r = rooted(body); assert(r.n > 40 && r.out.length === 0, `${name}: every tooth is rooted (${r.n - r.out.length} of ${r.n}${r.out.length ? '; bare: ' + r.out.slice(0, 6).join(', ') : ''})`);
}

// ---- nothing may sit on the tip of a snout like a ball: the Stare's nostrils are dents, the Listener's are slits sunk in the skin
{
  const dome = named(listener, 'skull')[0], slits = named(listener, 'nostril'), proud = slits.filter((n) => !inside(n.position, [dome]));
  assert(named(stare, 'nostril').length === 0 && slits.length === 2 && proud.length === 0, `the Listener's two nostrils lie in its snout, the Stare has none standing on it (${proud.length} proud)`);
}

// ---- the skulls: a feature mirrored left and right must not fold the skin where the two halves meet
// The sharpest angle between the two faces that meet at an edge lying along the middle of the crown, in degrees.
function fold(skull) {
  const g = skull.geometry, p = g.attributes.position, ix = g.index, at = (i) => V(0, 0, 0).fromBufferAttribute(p, i), edges = new Map(), tri = new THREE.Triangle();
  for (let i = 0; i < ix.count; i += 3) {
    const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], n = tri.set(at(t[0]), at(t[1]), at(t[2])).getNormal(V(0, 0, 0));
    for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a; (edges.get(key) || edges.set(key, []).get(key)).push(n); }
  }
  let worst = 0;
  for (const [key, n] of edges) {
    const a = at(Math.floor(key / 1e6)), b = at(key % 1e6);
    if (n.length === 2 && Math.max(Math.abs(a.x), Math.abs(b.x)) < 0.0045 && Math.abs(a.x - b.x) < 0.5 * a.distanceTo(b) && Math.min(a.y, b.y) > 0.04) worst = Math.max(worst, n[0].angleTo(n[1]));
  }
  return worst * 180 / Math.PI;
}
for (const [name, body] of [['the Stare', stare], ['the Listener', listener]]) {
  const a = fold(named(body, 'skull')[0]); assert(a < 60, `${name}: the crown does not fold along its middle (sharpest ${a.toFixed(0)} degrees)`);
}

// ---- the Stare's eyes: how much of each ball is seen from in front, and from a little to each side, above and below
{
  const skull = named(stare, 'skull')[0], balls = named(stare, 'eye'), head = skull.parent, toHead = new THREE.Matrix4().copy(head.matrixWorld).invert();
  probe.geometry = skull.geometry; probe.matrixWorld.copy(skull.matrix);
  const seen = (ball, yaw, pitch, cone) => {
    const c = V(0, 0, 0).setFromMatrixPosition(ball.matrixWorld).applyMatrix4(toHead), r = ball.scale.x, to = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let all = 0, clear = 0;
    for (let i = 0; i < 400; i++) {
      const y = 1 - 2 * (i + 0.5) / 400, rad = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * rad, y, Math.sin(a) * rad);
      if (d.dot(to) < cone) continue;
      all++; ray.set(c.clone().addScaledVector(d, r * 1.02), to); const hits = []; probe.raycast(ray, hits); if (!hits.length) clear++;
    }
    return clear / all;
  };
  assert(balls.length === 2, 'the Stare has two eyes');
  const front = balls.map((b) => seen(b, 0, 0, 0.15)), iris = [];
  for (const b of balls) for (const [yaw, pitch] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.25], [0, -0.25]]) iris.push(seen(b, yaw, pitch, 0.955));
  assert(Math.min(...front) > 0.7, `from in front most of each eyeball is clear of the skull (${front.map((v) => Math.round(v * 100) + ' %').join(', ')})`);
  assert(Math.min(...iris) > 0.9, `the iris is seen from in front and from 20 degrees to each side, 14 above and below (least ${Math.round(Math.min(...iris) * 100)} %)`);
}

// ---- the poses the maze sets by hand (design/bridge.md): stepped at 60 frames a second, as stalkers.js does
const beast = (more = {}) => ({ pos: V(0, 0, 0), yaw: 0, state: 'patrol', sus: 0, sees: false, hears: false, spilt: false, close: false, stride: 0, lunge: 0, ...more });
{
  // the glow of an eye lies on that eye from wherever it is seen: in front, from either side, from above
  const body = stareBody(3), e = beast(), balls = named(body, 'eye'), glows = named(body, 'glow'); let worst = 0;
  for (const eye of [V(0, 1.9, 4), V(3.5, 1.9, 2), V(-3.5, 1.9, 2), V(1, 4.5, 2.5)]) {
    for (let i = 0; i < 60; i++) { body.userData.pose(e, 1 / 60, { t: 10 + i / 60, player: V(eye.x, 0, eye.z), eye, torch: false }); body.updateMatrixWorld(true); }
    balls.forEach((b, i) => {
      const c = V(0, 0, 0).setFromMatrixPosition(b.matrixWorld), g = V(0, 0, 0).setFromMatrixPosition(glows[i].matrixWorld);
      worst = Math.max(worst, Math.sin(c.clone().sub(eye).angleTo(g.clone().sub(eye))) * c.distanceTo(eye) / (0.019 * 1.25));
    });
  }
  assert(glows.length === 2 && worst < 0.5, `the glow of each eye lies on the eye from in front, from both sides and from above (at most ${worst.toFixed(2)} of the ball's radius beside it)`);
}
function play(body, e, secs, each) {
  for (let t = 0; t < secs; t += 1 / 60) {
    body.position.copy(e.pos); body.rotation.y = e.yaw;
    body.userData.pose(e, 1 / 60, { t: 10 + t, player: V(3, 0, 7), eye: V(3, 1.7, 7), torch: false });
    each?.(t);
  }
  body.updateMatrixWorld(true);
}
const sound = (body) => { let ok = true; body.traverse((o) => { if (o.matrixWorld.elements.some((v) => !Number.isFinite(v))) ok = false; }); return ok && [...body.userData.drool.geometry.attributes.position.array].every(Number.isFinite); };
const feet = (body) => named(body, 'foot').map((o) => V(0, 0, 0).setFromMatrixPosition(o.matrixWorld));
for (const [name, make] of [['the Stare', stareBody], ['the Listener', listenerBody]]) {
  const bad = [];
  for (const more of [{}, { reach: 1 }, { reach: 7 }, { fall: 0.2 }, { fall: 3 }, { howl: 1 }, { howl: -2 }, { fury: 1 }, { fury: 9, howl: 9, reach: 9 }, { state: 'chase', fury: 1 }, { state: 'sniff', close: true }]) {
    const body = make(3); play(body, beast(more), 1.5); if (!sound(body)) bad.push(JSON.stringify(more));
  }
  assert(bad.length === 0, `${name}: reach, fall, howl and fury give a whole body at any value${bad.length ? ' (broken: ' + bad.join(' ') + ')' : ''}`);
}
{
  // a Stare's eyes: amber at rest, red when furious
  const calm = stareBody(3), mad = stareBody(3); play(calm, beast(), 1); play(mad, beast({ fury: 1 }), 1);
  const glow = (b) => named(b, 'eye')[0].material.emissive;
  assert(glow(calm).g > 0.9 && glow(mad).g < 0.5 && glow(mad).r > 0.9, 'fury turns the Stare\'s eyes from amber to red, each body on its own');
  // a Listener on a ledge 3 m up, walking: its feet stay on the ledge
  const body = listenerBody(2), e = beast({ pos: V(0, 3, 0) }); let low = Infinity;
  play(body, e, 3, () => { e.pos.z -= 1.8 / 60; body.updateMatrixWorld(true); for (const f of feet(body)) low = Math.min(low, f.y); });
  assert(low > 2.6, `a Listener walking 3 m above the maze floor keeps its feet up there (lowest ${low.toFixed(2)} m)`);
  // the floor ends 1 m ahead of it: no hand is set down on air, and its saliva falls into the drop
  const edge = listenerBody(2), over = beast({ reach: 1, floor: (x, z) => (z < -1 ? -30 : 0) }); let out = 0, deep = 0;
  const drops = edge.userData.drool.children[0], m = new THREE.Matrix4();
  play(edge, over, 14, (t) => {
    if (t > 1 && Math.round(t * 60) % 20 === 0) { edge.updateMatrixWorld(true); for (const f of feet(edge)) if (f.z < -1.05 && f.y > -0.2) out++; }
    for (let i = 0; i < drops.count; i++) { drops.getMatrixAt(i, m); if (m.elements[13] < -1 && m.elements[0] > 0) deep++; }
  });
  assert(out === 0, `at an edge no hand stands on air (${out} times one did)`);
  assert(deep > 0, 'saliva falls past the edge into the drop when the maze says how deep the floor is');
  const flat = listenerBody(2); let under = 0; const d2 = flat.userData.drool.children[0];
  play(flat, beast({ state: 'sniff', close: true }), 14, () => { for (let i = 0; i < d2.count; i++) { d2.getMatrixAt(i, m); if (m.elements[13] < -0.01 && m.elements[0] > 0) under++; } });
  assert(under === 0, 'and on plain floor no drop goes through it');
  const falling = listenerBody(2); play(falling, beast({ fall: 0.5 }), 0.5);
  assert(falling.userData.drool.visible === false, 'a falling Listener trails no saliva');
}

// ---- chased down: the body comes on at full speed until it has him (1.3 m), and its snout must not go through his eyes on the way
for (const [name, make, speed, len] of [['the Stare', stareBody, 6.2, 0.62 * 1.25], ['the Listener', listenerBody, 5.4, 0.48]]) {
  const body = make(3), e = beast({ state: 'chase', sees: true, pos: V(0, 0, -6) }), eye = V(0, 1.7, 0), player = V(0, 0, 0); let least = Infinity;
  const head = named(body, 'skull')[0].parent;
  for (let t = 0; e.pos.z < -1.3; t += 1 / 60) {
    e.pos.z += speed / 60; e.stride += speed / 60; body.position.copy(e.pos); body.rotation.y = Math.PI;
    body.userData.pose(e, 1 / 60, { t: 10 + t, player, eye, torch: true }); body.updateMatrixWorld(true);
    least = Math.min(least, head.localToWorld(V(0, 0, len / body.scale.x)).distanceTo(eye));
  }
  assert(least > 0.3, `${name} runs him down: the tip of its snout stays out of his eyes (nearest ${least.toFixed(2)} m)`);
}

// ---- the grabbing hand: as it closes the thumb hooks in with the fingers. Standing straight up beside a fist it is a raised thumb
{
  const hand = grabHand(), thumb = named(hand, 'finger').at(-1), p = thumb.geometry.attributes.position, sides = 12, rings = (p.count - 1) / sides, up = [];
  hand.position.set(0.34, -0.09, -0.54);   // where the scare holds it, in front of the eye (shots.js)
  const ring = (i) => { const c = V(0, 0, 0); for (let j = 0; j < sides; j++) c.add(V(p.getX(i * sides + j), p.getY(i * sides + j), p.getZ(i * sides + j))); c.divideScalar(sides).applyMatrix4(thumb.matrixWorld); return V(c.x / -c.z, c.y / -c.z, 0); };
  for (const k of [0.6, 1]) { hand.userData.clench(k); hand.updateMatrixWorld(true); up.push(ring(rings - 1).sub(ring(Math.round(rings * 0.78))).normalize().y); }
  assert(Number.isInteger(rings) && Math.max(...up) < 0.3, `the thumb of the closing hand hooks over: on the screen its last joint does not point up (it rises ${up.map((v) => v.toFixed(2)).join(' and ')} of its length)`);
}

// ---- the player's own hands: they trail a turn of the view, they do not run ahead of it
{
  const { Hands } = await import('../src/hands.js');
  const hands = new Hands(new THREE.PerspectiveCamera(), new THREE.Group()); hands.count = 1;
  const turn = (lookX, lookY) => { for (let i = 0; i < 30; i++) hands.update(1 / 60, i / 60, { near: 3, bob: 0, run: false, lookX, lookY, fear: 0, level: 1, busy: false, calm: false }); return [hands.torch.position.x, hands.torch.position.y, hands.left.position.x]; };
  const rest = turn(0, 0), right = turn(0.03, 0), still = turn(0, 0), down = turn(0, 0.03);
  assert(right[0] < rest[0] - 0.01 && right[2] < rest[2] - 0.01, `turning right, the torch and the stone hand fall behind to the left (${((right[0] - rest[0]) * 100).toFixed(1)} cm, ${((right[2] - rest[2]) * 100).toFixed(1)} cm)`);
  assert(down[1] > still[1] + 0.01, `looking down, they fall behind upward (${((down[1] - still[1]) * 100).toFixed(1)} cm)`);
  // something has him: both hands are out of the picture in a fifth of a second, and come back after it; with reduced motion at once
  const both = (calm, away, frames) => { hands.away = away; for (let i = 0; i < frames; i++) hands.update(1 / 60, 9, { near: 3, bob: 0, run: false, lookX: 0, lookY: 0, fear: 0, level: 1, busy: false, calm }); return `${hands.torch.visible},${hands.left.visible}`; };
  const went = [both(false, true, 12), both(false, false, 30), both(true, true, 1), both(true, false, 1)].join(' ');
  assert(went === 'false,false true,true false,false true,true' && Math.abs(hands.left.position.x - rest[2]) < 0.02, `a close-up sends both hands out of the picture and brings them back (torch, stone: ${went})`);
  const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 10); let x0 = 9, x1 = -9, bright = 0; hands.camera.updateMatrixWorld(true);
  const stone = hands.stone, p = stone.geometry.attributes.position, q = V(0, 0, 0); hands.rig.updateMatrixWorld(true);
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(stone.matrixWorld).project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); }
  assert(x1 - x0 < 0.16 && x1 - x0 > 0.08, `the stone takes ${((x1 - x0) * 50).toFixed(1)} % of the width of the picture (it was 12)`);
  both(false, false, 1); for (let i = 0; i < 200; i++) hands.update(1 / 60, 9, { near: 3, bob: 0, run: false, lookX: 0, lookY: 0, fear: 0, level: 0, busy: false, calm: false });
  const col = stone.geometry.attributes.color; for (let i = 0; i < col.count; i++) bright = Math.max(bright, col.getY(i) * hands.mat.color.g);
  assert(bright < 0.02, `with the torch out the stone does not glow (brightest face ${bright.toFixed(3)} of 1)`);
}

// ---- the two close-ups (shots.js): where the head and the body are put, stepped at 60 frames a second
{
  const store = new Map();
  globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  globalThis.document = {};   // settings.js marks the page; creatures.js was built above, without one
  const { CloseShot } = await import('../src/shots.js'), { settings } = await import('../src/settings.js'), M = await import('../src/maze.js');
  // A player standing at (x, z) looking yaw, pitch, and one beast. Returns what the shot did to them after `secs`.
  const stage = (kind, calm, x, z, yaw, pitch, bx, bz, type = 'watcher', aspect = 16 / 9, as = ['side', 1]) => {
    settings.set('calm', calm);
    const camera = new THREE.PerspectiveCamera(aspect < 1 ? 68 : 55, aspect, 0.1, 100), foot = { camera, pos: V(x, 0, z), vel: V(0, 0, 0), yaw, pitch, torchOn: true, light: { intensity: 30 }, dim: { position: V(0, 0.2, -1.6), intensity: 0, distance: 7 } };
    const e = { id: 'w0', kind: type, pos: V(bx, 0, bz), yaw: 0 }, shot = new CloseShot(foot, { list: [] });
    camera.position.set(x, 1.7, z);
    const look = () => { camera.rotation.set(foot.pitch, foot.yaw, 0, 'YXZ'); shot.camera(camera); camera.updateMatrixWorld(true); };
    shot.start(kind, e, as); look();
    return { foot, e, shot, camera, step(secs) { for (let t = 0; t < secs; t += 1 / 60) { camera.position.set(foot.pos.x, 1.7, foot.pos.z); shot.update(1 / 60); look(); } return this; },
      // the neck joint, the middle and the tip of the snout, on the screen (-1..1 each way) and in the maze
      head() { const F = e.shot.face, len = type === 'watcher' ? 0.775 : 0.48, dir = F.look.clone().sub(F.pos).normalize(); return [0, 0.5, 1].map((k) => F.pos.clone().addScaledVector(dir, len * k)); } };
  };
  const onScreen = (S, edge = 1) => S.head().every((p) => { const q = p.clone().project(S.camera); return Math.abs(q.x) < edge && Math.abs(q.y) < edge && q.z < 1; });
  const inRock = (p) => M.tileAtPos(p.x, p.z) === '#';
  const X = M.cellX(8), Z = M.cellZ(13);   // the long passage of row 13: rock to the north and south of it

  let S = stage('catch', true, X, Z, 0, -1.1, X, Z - 1.2).step(0.5);
  assert(S.foot.pitch === 0 && onScreen(S, 0.95), 'reduced motion, caught while looking at the floor: one cut and the whole head is on the screen');
  S = stage('catch', true, X, Z + 1.3, Math.PI, 0, X + 1.2, Z + 1.3).step(0.5);
  assert(Math.abs(Math.sin(S.foot.yaw) + 1) < 0.01 && onScreen(S) && !S.head().some(inRock) && !inRock(S.e.shot.pos), 'reduced motion, caught with a wall close in front: the view is cut to the beast and neither its head nor its body is in the rock');
  S = stage('catch', false, X, Z, 0, -1.1, X + 1.2, Z).step(0.8);
  assert(Math.abs(S.foot.pitch) < 0.01 && onScreen(S), 'with motion the view turns to the beast and the head is on the screen at 0.8 s');
  S = stage('catch', false, X, Z + 1.3, 0, 0, X, Z + 2.5, 'blind').step(0.8);
  assert(!inRock(S.e.shot.pos), 'caught by one that stands against a wall: its body is not drawn inside the rock');
  for (const type of ['watcher', 'blind']) {
    S = stage('catch', false, X, Z, 0, 0, X, Z - 1.2, type, 0.46).step(0.8);
    assert(onScreen(S), `an upright phone holds the whole head of the ${type === 'watcher' ? 'Stare' : 'Listener'} in a catch`);
  }
  // every view of a catch, both ways round, both kinds
  const VIEWS = ['side', 'above', 'low', 'near'], KIND = { watcher: 'the Stare', blind: 'the Listener' };
  const lost = [], rock = [], clipped = [], sunk = [], turned = [], seen = new Map();
  // `near` is about one point: the Stare's eye, the Listener's throat (head space, metres, the body's scale in it). The others hold the whole head.
  const POINT = { watcher: V(0.065, 0.1175, 0.48), blind: V(0, -0.09, 0.26) }, spot = new THREE.Object3D();
  const shows = (S, type, view, mirror) => {
    if (view !== 'near') return onScreen(S);
    const F = S.e.shot.face; spot.position.copy(F.pos); spot.lookAt(F.look); spot.rotateZ(F.roll); spot.updateMatrixWorld(true);
    const p = POINT[type].clone(); p.x *= mirror; const q = spot.localToWorld(p).project(S.camera); return Math.abs(q.x) < 0.45 && Math.abs(q.y) < 0.45 && q.z < 1;
  };
  for (const type of ['watcher', 'blind']) for (const view of VIEWS) for (const mirror of [1, -1]) {
    const as = [view, mirror], name = `${type} ${as}`;
    for (const calm of [true, false]) for (const [how, aspect, yaw, pitch, x, z, bx, bz] of [
      ['level', 16 / 9, 0, 0, X, Z, X, Z - 1.2], ['looking at the floor', 16 / 9, 0, -1.1, X, Z, X, Z - 1.2], ['a wall in front', 16 / 9, Math.PI, 0, X, Z + 1.3, X + 1.2, Z + 1.3],
      ['it stands against a wall', 16 / 9, Math.PI, 0, X, Z + 0.2, X, Z + 1.4], ['an upright phone', 0.46, 0, 0, X, Z, X, Z - 1.2]]) {
      const S = stage('catch', calm, x, z, yaw, pitch, bx, bz, type, aspect, as); let ok = calm ? shows(S, type, view, mirror) : true, y = S.camera.rotation.y, cuts = 0;
      for (let t = 0; t < 0.8; t += 1 / 60) {
        S.step(1 / 60); if (calm || t > 0.12) ok &&= shows(S, type, view, mirror);
        if (inRock(S.e.shot.pos) || S.head().some(inRock)) rock.push(`${name}, ${how}`);
        if (calm && Math.abs(S.camera.rotation.y - y) > 1e-6) cuts++;
      }
      if (!ok) lost.push(`${name}, ${how}${calm ? ', reduced motion' : ''}`); if (cuts) turned.push(name);
    }
    // the body as it is drawn: nothing nearer than the near plane cuts it open, and no jaw goes through the floor
    const S = stage('catch', true, X, Z, 0, 0, X, Z - 1.2, type, 16 / 9, as).step(0.5), body = type === 'watcher' ? stare : listener, s = S.e.shot;
    body.position.copy(s.pos); body.rotation.y = s.yaw; body.userData.pose({ ...beast(), pos: S.e.pos }, 1 / 60, { t: 20, player: S.foot.pos, eye: S.camera.position, torch: true, face: s.face }); body.updateMatrixWorld(true);
    let least = Infinity, low = Infinity; const p = V(0, 0, 0);
    for (const n of ['skull', 'jaw', 'gum', 'hinge', 'fan', 'eye', 'lid']) for (const m of named(body, n)) for (let i = 0; i < m.geometry.attributes.position.count; i++) {
      p.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld); if (n !== 'fan') low = Math.min(low, p.y); least = Math.min(least, -p.applyMatrix4(S.camera.matrixWorldInverse).z > -0.05 ? p.length() : 9);
    }
    if (least < 0.12) clipped.push(`${name} ${least.toFixed(2)} m`); if (low < 0.01) sunk.push(`${name} ${low.toFixed(2)} m`);
    const F = s.face, tip = S.head()[2].clone().applyMatrix4(S.camera.matrixWorldInverse).sub(S.head()[0].clone().applyMatrix4(S.camera.matrixWorldInverse)).normalize();
    seen.set(name, [tip.x, tip.y, F.roll, S.foot.pitch, S.camera.position.y]);
  }
  const none = (list, text) => assert(!list.length, `${text}${list.length ? ': ' + [...new Set(list)].join('; ') : ''}`);
  assert(seen.size === 16, 'sixteen pictures of a catch: four views, each both ways round, of both kinds');
  none(lost, 'in every one the head (close by: its eye or its throat) is on the screen the whole time, level, looking at the floor, by a wall and on an upright phone');
  none(rock, 'in none is a head or a body put inside the rock');
  none(turned, 'with reduced motion each is one cut');
  none(clipped, 'in none is the head so near that the picture cuts it open');
  none(sunk, 'in none does a jaw go through the floor');
  for (const type of ['watcher', 'blind']) {
    let near = Infinity; for (const a of VIEWS) for (const b of VIEWS) if (a < b) for (const m of [1, -1]) { const p = seen.get(`${type} ${[a, 1]}`), q = seen.get(`${type} ${[b, m]}`), far = (a === 'near') !== (b === 'near') ? 1 : 0; near = Math.min(near, far + Math.hypot(...p.map((v, i) => v - q[i]))); }
    assert(near > 0.5, `${KIND[type]}: no two views are the same picture (least apart ${near.toFixed(2)})`);
  }
  {
    // caught again and again: the views are drawn so that none comes twice running, not even after the scare
    const S = stage('scare', true, X, Z, 0, 0, X, Z - 1.2), got = []; let last = S.shot.view, twice = 0, same = 0;
    for (let i = 0; i < 400; i++) { S.shot.start('catch', S.e); const { view, mirror } = S.shot; if (view === last) twice++; last = view; if (got.slice(-4).includes(view + mirror)) same++; got.push(view + mirror); }
    assert(twice === 0 && same === 0 && new Set(got).size === 8, `400 catches in a row: all eight pictures come, no view twice running (${twice}), no picture again within four (${same})`);
    let bad = 0; for (let i = 0; i < 40; i++) { const W = stage('catch', true, X, Z + (i % 2 ? 1.6 : -1.6), 0, 0, X + 1.2, Z + (i % 2 ? 1.6 : -1.6), i % 4 < 2 ? 'watcher' : 'blind', 16 / 9, null), F = W.e.shot.face, back = V(F.pos.x - F.look.x, 0, F.pos.z - F.look.z).normalize(); if (inRock(F.pos.clone().addScaledVector(back, 0.12))) bad++; }
    assert(bad === 0, `caught hugging a wall: the back of the head is on the open side (${bad} of 40 in the stone)`);
    const flags = []; const H = S.foot.hands = { away: false }; S.shot.start('catch', S.e); flags.push(H.away); S.shot.stop(); flags.push(H.away);
    assert(flags.join() === 'true,false', 'the player\'s hands are told to leave when a close-up starts and to come back when it ends');
  }
  // the first scare: he steps onto row 8, the caged Stare is three cells east behind the rods
  const rods = M.cellX(9) + 1.85; let least = Infinity, shown = true;
  for (const mirror of [1, -1]) {
    const as = ['side', mirror], way = mirror > 0 ? '' : ' (mirrored)'; least = Infinity; shown = true;
    S = stage('scare', false, M.cellX(8), M.cellZ(8), Math.PI, 0, M.cellX(11), M.cellZ(8), 'watcher', 16 / 9, as);
    for (let t = 0; t < 0.78; t += 1 / 60) { S.foot.pos.x = Math.min(M.cellX(8) + 1.5, M.cellX(8) + 4.5 * t); S.step(1 / 60); least = Math.min(least, S.e.shot.pos.x - rods); if (t > 0.2) shown &&= onScreen(S); }
    assert(least > 1.04, `in the first scare${way} the body stays behind the rods with its chest inside them (never nearer than ${least.toFixed(2)} m)`);
    assert(shown && S.shot.hand.position.x * mirror > 0, 'and the whole head is on the screen from 0.2 s until it lets go, the grabbing hand on the other side');
    S = stage('scare', true, M.cellX(8), M.cellZ(8), Math.PI, 0.6, M.cellX(11), M.cellZ(8), 'watcher', 16 / 9, as).step(0.5);
    assert(Math.abs(Math.sin(S.foot.yaw) + 1) < 0.01 && S.foot.pitch === 0 && onScreen(S) && S.e.shot.pos.x - rods > 1.04, `with reduced motion the scare${way} is one cut to the cage, the head on the screen, the body behind the rods`);
  }
}

process.exit(failed ? 1 : 0);
