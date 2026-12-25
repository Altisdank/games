// The outdoor world's light rules, without a browser: node tests/world.mjs (a few seconds).
// Builds the real world.js on a stand-in canvas and steps its update(): when the sun's shadow map is drawn again,
// and what the salt-glass crystals and the brine mirror give back of the sky once the daylight is gone.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c));`)}`);
const pixels = new Uint8ClampedArray(1 << 22);
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? pixels : ['width', 'height'].includes(k) ? 64 : any()), apply: () => any(), set: () => true });
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }) };
globalThis.matchMedia = () => ({ matches: false });
const THREE = await import('three');
const { createWorld } = await import('../src/world.js');

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const scene = new THREE.Scene(), world = createWorld(scene), sun = scene.children.find((o) => o.isDirectionalLight);
scene.environment = new THREE.Texture();
const at = (z) => new THREE.Vector3(0, 10, z), DAY = -100, TRENCH = -842;
// How many of n frames ask for a new shadow map.
const drawn = (every, z, n = 12) => { world.shadowEvery = every; let c = 0; for (let i = 0; i < n; i++) { world.update(1 / 60, at(z), null); if (sun.shadow.needsUpdate) c++; sun.shadow.needsUpdate = false; } return c; };

world.update(1 / 60, at(DAY), null);
assert(sun.shadow.needsUpdate && sun.castShadow && !sun.shadow.autoUpdate, 'the first frame draws the shadow map, and the sun never stops casting');
const counts = [drawn(1, DAY), drawn(2, DAY), drawn(3, DAY)];
assert(counts.join() === '12,6,4', `in daylight the shadow map is drawn every shadowEvery-th frame (12 frames: ${counts.join(', ')} for 1, 2, 3)`);
const odd = [undefined, 0, NaN, -2, 0.4].map((v) => drawn(v, DAY));
assert(odd.every((c) => c === 12), `a missing or senseless shadowEvery means every frame, never a map that stands still (${odd.join(', ')})`);
assert(drawn(1, TRENCH) === 0, 'in the dark the shadow map is left alone');

const crystal = world.crystals[0].group.children[0].material;
world.update(1 / 60, at(DAY), null); const lit = crystal.envMapIntensity;
world.update(1 / 60, at(TRENCH), null); const dark = crystal.envMapIntensity;
assert(lit > 1 && dark < 0.05, `the crystals give back the sky by day and nothing of it in the dark trench (${lit.toFixed(2)}, then ${dark.toFixed(2)})`);
if (failed) process.exit(1);
await import('./city.mjs');   // the street on foot, a part of the same world; it ends the run
