// The street of the drowned city, without a browser: node tests/city.mjs (a few seconds).
// The two ways to the pillar are free to walk, whatever stands beside them stops you, the edge of the fissure is where
// the slabs end, the lamps are taller than a man, and the thing in the tram shows itself once.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c));`)}`);
const pixels = new Uint8ClampedArray(1 << 22);
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? pixels : ['width', 'height'].includes(k) ? 64 : any()), apply: () => any(), set: () => true });
const store = new Map();
Object.assign(globalThis, { document: { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }) }, matchMedia: () => ({ matches: false }), localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) } });
const THREE = await import('three');
const { createWorld, centerX } = await import('../src/world.js');
const { roadX, markerX, lane } = await import('../src/city.js');
const { settings } = await import('../src/settings.js');

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const build = () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 16 / 9); scene.add(camera); return { scene, camera, world: createWorld(scene) }; };
const { world, scene, camera } = build(), { city } = world, relic = world.relic.pos, bridge = world.hiddens[0].mesh.position;

assert(Math.abs(roadX(bridge.z) - bridge.x) < 1 && Math.abs(roadX(relic.z) - relic.x) < 0.5 && Math.abs(markerX(relic.z) - relic.x) < 0.5, 'the road leads to the hidden bridge and on to the pillar');
// Walk each way in steps of a hand's width, a metre to either side as well: nothing may push the player off it.
const walk = (xOf, z0, z1) => { let pushed = 0; for (const off of [-1, 0, 1]) for (let z = z0; z > z1; z -= 0.1) { const p = new THREE.Vector3(xOf(z) + off, 0, z); p.y = world.terrainHeight(p.x, p.z); if (world.collide(p)) { pushed++; if (process.env.WHERE) console.log(p.x, p.z); } } return pushed; };
assert(walk(markerX, -921, -1080.5) === 0, 'straight at the marker: nothing in the way');
assert(walk(roadX, -905, -1080.5) === 0, 'along the road: nothing in the way');
assert(walk(() => bridge.x - 14, -976, -1018) === 0 && walk(() => bridge.x, -974, -1018) === 0, 'the run-up to the fissure, the landing and the bridge are free');
assert(walk((z) => centerX(z), -1086, -1100) === 0, 'from the shard to the ring in the floor: free');
const near = world.hiddens.filter((h) => h.kind === 'beacon').every((h) => { const p = h.mesh.position; return [0, 1, 2, 3, 4, 5, 6, 7].some((i) => { const q = new THREE.Vector3(p.x + 2 * Math.cos(i * 0.785), world.terrainHeight(p.x, p.z), p.z + 2 * Math.sin(i * 0.785)); return !world.collide(q); }); });
assert(near, 'every beacon can be walked up to');
// Something solid beside the way: a walker who leaves the road for the tram is stopped at its side.
const p = new THREE.Vector3(roadX(-958), 0, -958); let x = p.x; for (let i = 0; i < 200; i++) { p.x += 0.1; p.y = world.terrainHeight(p.x, p.z); world.collide(p); x = p.x; }
assert(x < roadX(-958) + 8.2 && x > roadX(-958) + 5, `the tram stops you at its side (${(x - roadX(-958)).toFixed(1)} m from the middle of the road)`);
let dense = 0, wide = 0; for (const c of city.solids) (lane((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2) < 14 ? dense++ : wide++);
assert(dense > wide, `most of what stands there stands near the way (${dense} boxes within 14 m of it, ${wide} beyond)`);

const drawn = []; city.group.traverse((o) => { if ((o.isMesh || o.isPoints) && o.visible) drawn.push(o); });
assert(drawn.length <= 25, `the whole street is ${drawn.length} draw calls at most (25 allowed)`);
assert(drawn.every((o) => !o.castShadow), 'none of it is a shadow caster');
let lights = 0; scene.traverse((o) => { if (o.isLight) lights++; });
assert(lights === 3, `no light was added (${lights}: sky, sun, the relic's)`);
// The slabs of the lip reach to where the floor gives way, on both sides, along both ways.
const ray = new THREE.Raycaster(), stone = drawn.filter((o) => o.isMesh && !o.isInstancedMesh); city.group.updateMatrixWorld(true);
const over = (x, z) => { ray.set(new THREE.Vector3(x, world.terrainHeight(x, z) + 1.5, z), new THREE.Vector3(0, -1, 0)); ray.far = 2.2; return ray.intersectObjects(stone).length > 0; };
let bare = 0, spans = 0; for (let x = -45; x < 10; x += 0.5) for (const s of [-1, 1]) { const fz = -1000 + 6 * Math.sin(x * 0.05); if (!over(x, fz + s * 8.6)) bare++; if (over(x, fz + s * 7)) spans++; }
assert(bare <= 4 && spans === 0, `the pale lip lies along the whole edge and not beyond it (${bare} gaps in 220 places, ${spans} over the drop)`);

// The thing in the tram.
const run = (world, camera, secs, move) => { for (let t = 0; t < secs; t += 1 / 60) { move?.(t); camera.updateMatrixWorld(true); world.update(1 / 60, camera.position, null); } };
const face = (camera, x, z, to) => { camera.position.set(x, world.terrainHeight(x, z) + 1.7, z); camera.lookAt(to.x, camera.position.y, to.z); };
const d = city.dread, home = d.mesh.getWorldPosition(new THREE.Vector3()), shown = () => d.mesh.visible && d.mesh.children.filter((m) => m.visible).length;
face(camera, markerX(-1012), -1012, relic); run(world, camera, 3);
assert(d.state === 'waiting' && shown() === 1, `it keeps still while the light is far off (${camera.position.distanceTo(home).toFixed(0)} m)`);
assert(home.distanceTo(new THREE.Vector3(-15, home.y, -925)) > 90, 'the lamp of the parked skiff does not reach it');
face(camera, -28, -1030, new THREE.Vector3(-28, 0, -900)); run(world, camera, 3);
assert(d.state === 'waiting', 'it waits while your back is turned');
// Whoever walks to the pillar with his eyes on it, by either way, sees it go: near the middle of the picture, lit, once.
for (const [name, xOf] of [['straight at the marker', markerX], ['by the bridge and the road', roadX]]) for (const speed of [8.5, 13.5]) {
  const b = build(), e = b.world.city.dread; let first = 0, off = 0, moved = 0;
  run(b.world, b.camera, 7, (t) => { const z = Math.max(-1078, -1014 - speed * t); face(b.camera, xOf(z), z, relic); if (e.state === 'waiting') return; const at = e.mesh.getWorldPosition(new THREE.Vector3());
    if (!first) { first = b.camera.position.distanceTo(home); off = Math.abs(home.clone().project(b.camera).x); } if (e.mesh.visible) moved = Math.max(moved, at.distanceTo(home)); });
  assert(first > 8 && first < 13.5 && off < 0.6 && moved > 1 && e.state === 'gone' && !e.mesh.visible, `${name}, at ${speed} m/s: it is drawn in ${first.toFixed(0)} m away, ${(off * 100).toFixed(0)} % out from the middle of the picture, and is gone`);
}
face(camera, -28, -1030, home); run(world, camera, 3); assert(d.state === 'gone' && !shown(), 'looked at, it goes');
face(camera, -28, -1012, home); run(world, camera, 1); face(camera, -28, -1030, home); run(world, camera, 3); assert(d.state === 'gone' && !shown(), 'and it does not come back');
{ const b = build(), e = b.world.city.dread; let jump = 0; settings.set('calm', true); face(b.camera, -28, -1030, home); run(b.world, b.camera, 2, () => { if (e.mesh.visible) jump = Math.max(jump, e.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(home)); });
  settings.set('calm', false); assert(jump < 0.001 && e.state === 'gone', 'with reduced motion it never moves: it is there, and then it is not'); }
{ const b = build(); b.world.takeRelic(); run(b.world, b.camera, 0.1); assert(b.world.city.dread.state === 'gone', 'a run that starts beyond the shard has no hand in the tram'); }
process.exit(failed ? 1 : 0);
