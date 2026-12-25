// The two things in the maze (design/art.md 6, redrawn round 3), built from code geometry: lathes,
// tapered limbs and jittered stones, vertex-colour grime, matte skin, wet mouths. Their limbs move in
// 12 fps steps while the camera stays smooth, which makes them feel wrong. Code names:
// Watcher = the Stare (tall, stooped, a long skull with amber eyes, sees light),
// Blind = the Listener (long, low, spider-limbed, eyeless, a head that is mostly jaw, hears).
// Both are long and starved, with huge drooling jaws, and both bring their heads right up to your
// face when they are close and do not know you are there (the 'sniff' state in stalkers.js).
//
// Each body's userData.pose(e, dt, ctx) is called every frame by stalkers.js with
//   e   = the enemy state (pos, yaw, state, sus, sees, hears, stride, ...), and what the maze may set on it by hand:
//         reach 0..1  it leans out over an edge, head down after a sound; the Listener gropes below it with one arm
//         fall        seconds since the Listener stepped off (0 or unset: not falling); the maze moves e.pos.y down
//         howl 0..1   head thrown back, jaw wide
//         fury 0..1   the jaw never stops, it twitches and breathes faster, wetter; the Stare's eyes go red
//         floor       the height of the floor under it: a number, or (x, z) => height where the floor has holes.
//                     Saliva falls that far, and no foot is set down on air. Unset: the floor is where it stands.
//   ctx = { t, player (Vector3), eye (camera position), torch (bool), face (a close-up, see shots.js) }
// userData.drool is a world-space mesh (saliva strands and drops) the owner adds to the scene;
// userData.onDrip(pos) is called when a drop lands (for the drool sound).
import * as THREE from 'three';
import { patchLook, grime } from './look.js';
import { clamp, lerp } from './util.js';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), s1 = new THREE.Vector3();

// Shared materials per kind. Every skin, gum and tooth is the same shader with other numbers (look.js `skin`),
// so they cost one program between them. All of them exist from the start: nothing is compiled in play.
const skinMat = (color, roughness, skin, more = {}) => patchLook(new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness, ...more }), { scan: false, skin });
const STARE = {
  skin: skinMat(0x6d7076, 0.8, { vein: 0.5, wet: 0.35, grey: 0.72 }),
  face: skinMat(0xb4b3b0, 0.66, { vein: 0.55, wet: 0.7, grey: 0.66 }),
};
const LISTENER = { skin: skinMat(0x9c9da0, 0.74, { vein: 0.5, wet: 0.55, grey: 0.66 }) };
const HAND = skinMat(0xa3a19e, 0.68, { vein: 0.6, wet: 0.5, grey: 0.6, relief: 0.8 });
// The wet inside of a mouth: raw gums, stained teeth, a black throat, and the saliva.
const MOUTH = {
  gum: skinMat(0xffffff, 0.42, { vein: 1.2, wet: 0.8, grey: 0.4, relief: 0.6 }, { emissive: 0x0a0202 }),
  tooth: skinMat(0xffffff, 0.34, { vein: 0.35, wet: 0.4, grey: 0.5, relief: 0.25 }, { emissive: 0x12100a }),   // teeth read faintly with the torch out
  throat: new THREE.MeshBasicMaterial({ color: 0x050101 }),
  drool: new THREE.MeshStandardMaterial({ color: 0xd3d8d0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.34, emissive: 0x0b0a08, depthWrite: false }),
};

// Scan reveal: the whole kind is drawn through walls in bone for a moment. It has its own see-through
// materials, made at load and swapped in, because changing `transparent` in play would build a new shader.
const XRAY = new THREE.MeshStandardMaterial({ color: 0x40403c, emissive: 0x000000, roughness: 1, transparent: true, depthTest: false });
const KINDS = { watcher: { xray: XRAY, parts: [], on: false }, blind: { xray: XRAY.clone(), parts: [], on: false } };
const spare = new THREE.BufferGeometry(); spare.setAttribute('position', new THREE.Float32BufferAttribute(9, 3)); spare.setAttribute('normal', new THREE.Float32BufferAttribute(9, 3));
function register(kind, g, mats) {
  const K = KINDS[kind];
  g.traverse((o) => { if (mats.includes(o.material)) K.parts.push([o, o.material]); });
  // never drawn: they are here so the see-through shaders are built with all the others
  for (const m of [new THREE.Mesh(spare, K.xray), new THREE.InstancedMesh(spare, K.xray, 1)]) { m.visible = false; g.add(m); }
}
export function setXray(kind, k) {
  const K = KINDS[kind], on = k > 0.01;
  if (on !== K.on) { K.on = on; for (const [o, m] of K.parts) o.material = on ? K.xray : m; }
  if (on) { K.xray.emissive.setRGB(0.55 * k, 0.5 * k, 0.4 * k); K.xray.opacity = 0.35 + 0.65 * (1 - k); }
}

const rand = (seed) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

// Smooth noise from where a corner is, never from its number: every copy of a corner moves the same way,
// so nothing tears open.
const lump = (x, y, z, seed = 0) => (Math.sin(x * 1.9 + y * 3.1 + seed * 7.8) + Math.sin(y * 2.3 - z * 3.7 + seed * 3.1) + Math.sin(z * 2.9 + x * 4.1 + seed * 5.7)) / 3;
const bell = (d2, r) => Math.exp(-d2 / (r * r));

// A closed ball of skin or bone, finely divided and welded; shape(d, out) puts the point of direction d in place.
function sculpt(detail, shape) {
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position, seen = new Map(), pos = [], index = [], d = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    d.fromBufferAttribute(src, i);
    const key = Math.round(d.x * 5e3) + ',' + Math.round(d.y * 5e3) + ',' + Math.round(d.z * 5e3);
    let n = seen.get(key);
    if (n === undefined) { n = pos.length / 3; seen.set(key, n); shape(d, o.copy(d)); pos.push(o.x, o.y, o.z); }
    index.push(n);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
// A closed tube along points; radius(t, dir) gives its half-thickness toward the unit direction dir.
function tube(pts, radius, { seg = 24, sides = 8 } = {}) {
  const curve = Array.isArray(pts) ? new THREE.CatmullRomCurve3(pts) : pts, F = curve.computeFrenetFrames(seg), pos = [], index = [], c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2; d.copy(F.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[i], Math.sin(a));
      const r = radius(i / seg, d); pos.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r);
      if (i < seg) { const p = i * sides + j, q = i * sides + (j + 1) % sides; index.push(p, q, p + sides, q, q + sides, p + sides); }
    }
  }
  for (const [end, k] of [[0, 0], [seg, 1]]) {
    curve.getPointAt(k, c); const n = pos.length / 3; pos.push(c.x, c.y, c.z);
    for (let j = 0; j < sides; j++) { const p = end * sides + j, q = end * sides + (j + 1) % sides; if (k) index.push(p, q, n); else index.push(q, p, n); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
// Vertex colours from a function (x, y, z) => [r, g, b] in 0..1 (linear).
function paint(g, f) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

// A lathe profile with a rounded end put on both ends, so the body is closed where a neck or a pelvis sits in it.
function capped(prof) {
  const a = prof[0], b = prof[prof.length - 1], dir = Math.sign(b.y - a.y), end = (p, s) => [[0.9, 0.25], [0.6, 0.5], [0, 0.62]].map(([k, h]) => new THREE.Vector2(p.x * k, p.y + s * p.x * h));
  return [...end(a, -dir).reverse(), ...prof, ...end(b, dir)];
}
// A tapered limb of unit length along +y (base at 0): bone under tight skin, knobbed at both ends, corded.
function limbGeo(r0, r1, seg = 6, color = 0x2a2624, seed = 1) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, seg + 3, 9).translate(0, 0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), end = Math.abs(2 * y - 1) ** 7;
    const k = 0.68 + 0.74 * end * (y > 0.995 || y < 0.005 ? 0.75 : 1) + 0.15 * Math.sin(a * 3 + y * 4 + seed) + 0.08 * Math.sin(y * 9 + seed);
    p.setX(i, x * k + Math.sin(y * 5 + seed) * 0.012 * Math.sin(y * Math.PI)); p.setZ(i, z * k);
  }
  return grime(g, color, { dark: 0.55, seed, scale: 9 });
}
// Place a unit +y limb mesh from a to b.
function span(mesh, a, b) {
  v1.subVectors(b, a); const l = v1.length() || 1e-3;
  mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UP, v1.divideScalar(l)); mesh.scale.set(1, l, 1);
}
function jitterStone(r, color, seed) {
  const g = sculpt(2, (d, o) => o.multiplyScalar(r * (1 + 0.24 * lump(d.x * 1.3, d.y * 1.3, d.z * 1.3, seed))));
  return grime(g, color, { dark: 0.4, seed, scale: 6 });
}
// A long two-joint finger hanging along -y: [knuckle group, tip group] so it can curl.
function finger(len, r, mat, seed) {
  const a = new THREE.Group(), b = new THREE.Group();
  const p1 = new THREE.Mesh(limbGeo(r, r * 0.75, 3, 0x6e655a, seed), mat); p1.rotation.x = Math.PI; p1.scale.y = len * 0.55; a.add(p1);
  b.position.y = -len * 0.55; a.add(b);
  const p2 = new THREE.Mesh(grime(new THREE.ConeGeometry(r * 0.75, len * 0.5, 5).rotateX(Math.PI).translate(0, -len * 0.25, 0), 0x4a4238, { seed }), mat); b.add(p2);
  return { a, b };
}

// ------------------------------------------------------------------ the maw (shared)
// A head group with its snout along +z (so head.lookAt aims the snout), the origin at the neck joint.
// Upper teeth in a gum on the head, a hinged lower jaw (rotation.x > 0 opens it) with its own teeth and a
// tongue, cheeks of torn skin stretched between them, and a black throat that shows when it gapes.
// Returns anchor points for the saliva, and flex(angle), which stretches the cheeks.
const TOOTH = (() => {   // thin and hooked, brown at the root
  const g = new THREE.ConeGeometry(0.5, 1, 6, 5).translate(0, 0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * (0.8 + 0.2 * y) + 1.5 * y * y); p.setX(i, p.getX(i) * (1 + 0.25 * Math.sin(y * 3))); }
  g.computeVertexNormals();
  return paint(g, (x, y) => { const k = clamp(y * 1.5, 0, 1), m = 0.75 + 0.25 * Math.sin(y * 21 + x * 8); return [lerp(0.13, 0.62, k) * m, lerp(0.055, 0.53, k) * m, lerp(0.03, 0.36, k) * m]; });
})();
const rawFlesh = (r, g, b, seed, dark = () => 1) => (x, y, z) => { const k = (0.7 + 0.45 * lump(x * 40, y * 40, z * 40, seed)) * dark(x, y, z); return [r * k, g * k, b * k]; };
const CH_I = 9, CH_J = 6;   // cheek strips: along the jaw, and from the upper to the lower lip
function maw({ len, width, seed, bone, boneMat, teeth = 11 }) {
  const r = rand(seed), head = new THREE.Group(), jaw = new THREE.Group(), cSkin = new THREE.Color(bone);
  const halfW = (z) => width * 0.5 * (1 - 0.6 * z / len);
  const deep = (x, y, z) => clamp(z / (len * 0.55), 0.03, 1);   // blacker toward the throat
  // the tooth row, there and back round the tip of the snout
  const row = (y, k, z0, tip) => { const o = []; for (const q of [0, 0.25, 0.5, 0.75, 0.93]) o.push(new THREE.Vector3(-halfW(z0 + (len - z0) * q) * k, y, z0 + (len - z0) * q)); const back = o.map((v) => v.clone().setX(-v.x)).reverse(); return new THREE.CatmullRomCurve3([...o, new THREE.Vector3(0, y, len * tip), ...back]); };
  // palate with ridges across it, and the gum the upper teeth grow out of
  const palate = new THREE.Mesh(paint(sculpt(9, (d, o) => o.set(d.x * width * 0.44, -0.012 + d.y * 0.022 + 0.006 * Math.sin(d.z * 24) * (1 - d.x * d.x), len * (0.5 + 0.48 * d.z))), rawFlesh(0.08, 0.02, 0.022, seed, deep)), MOUTH.gum); palate.name = 'palate'; head.add(palate);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(width * 0.4, 12), MOUTH.throat); throat.name = 'throat'; throat.position.set(0, -0.05, 0.06); head.add(throat);
  const archUp = row(-0.019, 0.9, len * 0.1, 0.985), archLow = row(0.004, 0.9, len * 0.1, 0.985);
  const gumTop = new THREE.Mesh(paint(tube(archUp, (t, d) => 0.0078 * (len / 0.55) * (1 + 0.3 * Math.sin(t * teeth * 6.4 + seed) + (d.y < 0 ? 0.25 * -d.y : 0)), { seg: 64, sides: 8 }), rawFlesh(0.055, 0.021, 0.02, seed + 1, deep)), MOUTH.gum); gumTop.name = 'gum'; head.add(gumTop);
  // upper teeth: too many, uneven, crooked, the front ones longest. Each root sits on the line its gum follows.
  const up = new THREE.InstancedMesh(TOOTH, MOUTH.tooth, teeth * 3 + 5);
  let n = 0;
  const put = (mesh, x, y, z, l, down, lean) => {
    e1.set(down ? Math.PI + (r() - 0.5) * 0.35 : (r() - 0.5) * 0.35, down ? 0 : Math.PI, lean + (r() - 0.5) * 0.35);
    mesh.setMatrixAt(n++, m4.compose(v1.set(x, y, z), q1.setFromEuler(e1), s1.set(l * 0.095 + 0.005, l, l * 0.08 + 0.004)));
  };
  const along = (mesh, arch, count, down, size) => {
    for (let i = 0; i < count; i++) {
      const u = clamp(0.035 + 0.93 * (i + 0.5 * (r() - 0.5)) / (count - 1), 0, 1), p = arch.getPointAt(u, v2), front = bell((u - 0.5) ** 2, 0.07), s = Math.sign(p.x) || 1;
      put(mesh, p.x, p.y, p.z, size(front) * (len / 0.5), down, (down ? 0.2 : -0.18) * s * (1 - front));
    }
  };
  along(up, archUp, teeth * 2 + 5, true, (front) => lerp((0.045 + r() * 0.06) * (r() < 0.25 ? 1.6 : 1), 0.06 + r() * 0.045, front));
  for (let i = 0; i < teeth; i++) {   // a second row, coming in behind, out of the palate
    const s = i % 2 ? 1 : -1, z = len * (0.3 + 0.5 * r()), x = s * halfW(z) * 0.8, thick = Math.sqrt(Math.max(0, 1 - (x / (width * 0.44)) ** 2 - ((z - len * 0.5) / (len * 0.48)) ** 2));
    put(up, x, -0.012 - 0.011 * thick, z, (0.02 + r() * 0.025) * (len / 0.5), true, s * -0.3);
  }
  up.name = 'teeth'; head.add(up);
  // the lower jaw: one bent bone from hinge to hinge, high at the back, its gum, the floor and a long tongue
  jaw.name = 'lower'; jaw.position.set(0, -0.045, len * 0.04); head.add(jaw);
  const bar = new THREE.Mesh(grime(tube(row(-0.016, 0.95, -len * 0.05, 1.0), (t, d) => { const back = Math.abs(2 * t - 1), chin = bell((t - 0.5) ** 2, 0.06); return 0.0185 * (width / 0.25) * (1 + 0.65 * Math.abs(d.y) * (0.5 + back) + 0.45 * back ** 6 + 0.55 * chin * (d.y < 0 ? 1 : 0.3)); }, { seg: 56, sides: 10 }), cSkin.clone().multiplyScalar(0.6), { dark: 0.6, seed, scale: 14 }), boneMat); bar.name = 'jaw'; jaw.add(bar);
  const gumLow = new THREE.Mesh(paint(tube(archLow, (t) => 0.0095 * (len / 0.55) * (1 + 0.3 * Math.sin(t * teeth * 6.1 + seed)), { seg: 60, sides: 7 }), rawFlesh(0.06, 0.022, 0.021, seed + 2, deep)), MOUTH.gum); gumLow.name = 'gum'; jaw.add(gumLow);
  const floor = new THREE.Mesh(paint(sculpt(8, (d, o) => o.set(d.x * halfW(len * (0.5 + 0.48 * d.z)) * 0.95, -0.012 + d.y * 0.018 - 0.012 * (1 - d.x * d.x), len * (0.47 + 0.49 * d.z))), rawFlesh(0.075, 0.018, 0.02, seed + 3, deep)), MOUTH.gum); floor.name = 'floor'; jaw.add(floor);
  const lick = [[0, -0.005, 0.06], [0.012, 0.02, 0.25], [0.016, 0.026, 0.45], [-0.004, 0.02, 0.62], [-0.02, 0.034, 0.78]].map(([x, y, z]) => new THREE.Vector3(x * (width / 0.25), y, z * len));
  const tongue = new THREE.Mesh(paint(tube(lick, (t, d) => (width / 0.25) * lerp(0.038, 0.006, t ** 2.2) * (Math.abs(d.x) * 1 + 0.42 * (1 - Math.abs(d.x))) * (1 - (d.y > 0.7 ? 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.1)) : 0)), { seg: 26, sides: 12 }), rawFlesh(0.13, 0.045, 0.055, seed + 4, deep)), MOUTH.gum); jaw.add(tongue);
  const low = new THREE.InstancedMesh(TOOTH, MOUTH.tooth, teeth * 2);
  n = 0;
  along(low, archLow, teeth * 2, false, () => (0.035 + r() * 0.05) * (r() < 0.2 ? 1.7 : 1));
  low.name = 'teeth'; jaw.add(low);
  // the cheeks: a skin side and a raw side, with holes torn along the free edge
  const CN = (CH_I + 1) * (CH_J + 1), cg = new THREE.BufferGeometry(), cp = new Float32Array(CN * 4 * 3), cc = new Float32Array(cp.length), ci = [];
  for (let q = 0; q < 4; q++) {   // left skin, left raw, right skin, right raw
    for (let i = 0; i <= CH_I; i++) for (let j = 0; j <= CH_J; j++) {
      const o = (q * CN + i * (CH_J + 1) + j) * 3, k = 0.75 + 0.35 * lump(i * 1.7, j * 2.3, q, seed), edge = i / CH_I;
      if (q % 2) cc.set([0.17 * k * clamp(edge * 2, 0.1, 1), 0.035 * k * edge, 0.032 * k * edge], o);
      else cc.set([lerp(cSkin.r * 0.4, 0.2, edge ** 3) * k, lerp(cSkin.g * 0.36, 0.05, edge ** 3) * k, lerp(cSkin.b * 0.36, 0.045, edge ** 3) * k], o);
      if (i === CH_I || j === CH_J || (i >= 5 && r() < 0.22 + 0.12 * (i - 5) && j > 0 && j < CH_J - 1)) continue;
      const a = q * CN + i * (CH_J + 1) + j, b = a + 1, c = a + CH_J + 1, d = c + 1;
      if ((q === 1 || q === 2)) ci.push(a, c, b, b, c, d); else ci.push(a, b, c, b, d, c);
    }
  }
  cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); cg.setIndex(ci);
  const cheeks = new THREE.Mesh(cg, boneMat); cheeks.name = 'cheeks'; cheeks.frustumCulled = false; head.add(cheeks);
  let flexed = -1;
  const flex = (a) => {
    if (Math.abs(a - flexed) < 0.004) return;
    flexed = a; const ca = Math.cos(a), sa = Math.sin(a), open = clamp(a, 0, 1.4);
    for (let q = 0; q < 4; q++) {
      const s = q < 2 ? -1 : 1, inn = q % 2 ? 0.955 : 1;
      for (let i = 0; i <= CH_I; i++) for (let j = 0; j <= CH_J; j++) {
        const zi = i / CH_I, zu = len * (-0.03 + 0.36 * zi), zl = len * (-0.06 + 0.36 * zi), k = j / CH_J, sag = Math.sin(Math.PI * k);
        const ly = -0.012 * ca - zl * sa - 0.045, lz = -0.012 * sa + zl * ca + len * 0.04;
        const o = (q * CN + i * (CH_J + 1) + j) * 3, wob = 0.006 * Math.sin(j * 2.4 + i * 1.3 + seed);
        cp[o] = s * (lerp(halfW(zu) * 1.06, halfW(zl) * 1.0, k) * (1 - 0.32 * sag * zi * open) + wob) * inn;
        cp[o + 1] = lerp(-0.026, ly, k);
        cp[o + 2] = lerp(zu, lz, k) - sag * zi * zi * len * 0.2 * open;
      }
    }
    cg.attributes.position.needsUpdate = true; cg.computeVertexNormals();
  };
  flex(0.2);
  // saliva hangs between the teeth: anchors in head and jaw space, most of it at the front
  const zs = [0.42, 0.66, 0.86, 0.55, 0.76, 0.97];
  const side = (i) => (i === 5 ? 0.7 : i % 2 ? -1 : 1);
  const upper = zs.map((k, i) => new THREE.Vector3(side(i) * halfW(len * k) * 0.95, -0.06, len * k));
  const lower = zs.map((k, i) => new THREE.Vector3(side(i) * halfW(len * k) * 0.85, 0.025, len * k * 0.97));
  const lip = [new THREE.Vector3(0, -0.02, len * 0.98), new THREE.Vector3(halfW(len * 0.55) * 0.9, -0.01, len * 0.55), new THREE.Vector3(-halfW(len * 0.3) * 0.9, -0.01, len * 0.3)];
  return { head, jaw, upper, lower, lip, flex };
}

// ------------------------------------------------------------------ saliva
// Strands simulated in world space (verlet rope with gravity and stickiness): some stretch between the
// upper and lower teeth and thin out as the jaw opens, some hang from the jaw, grow and let a drop go.
// Drops fall, splat and slowly shrink on the floor. One mesh per body, rebuilt only when it is near.
const K = 8, RING = 3;
class Drool {
  constructor(m, seed) {
    this.m = m; this.r = rand(seed + 11);
    this.strands = [
      ...m.upper.map((a, i) => ({ bridge: true, a, b: m.lower[i], L: 0.05, p: [], o: [] })),
      ...m.lip.map((a, i) => ({ bridge: false, a, L: 0.03 + i * 0.05, max: 0.22 + this.r() * 0.3, p: [], o: [] })),
    ];
    for (const s of this.strands) for (let k = 0; k < K; k++) { s.p.push(new THREE.Vector3()); s.o.push(new THREE.Vector3()); }
    const n = this.strands.length * K * RING, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), index = [];
    this.strands.forEach((s, si) => {
      for (let k = 0; k < K - 1; k++) for (let j = 0; j < RING; j++) {
        const a = (si * K + k) * RING + j, b = (si * K + k) * RING + (j + 1) % RING, c = a + RING, d = b + RING;
        index.push(a, c, b, b, c, d);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, MOUTH.drool); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), MOUTH.drool, 18); this.drops.frustumCulled = false;
    this.mesh.add(this.drops);
    this.pool = Array.from({ length: 18 }, () => ({ live: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), floor: false, s: 0.012, ground: 0 }));
    this.wasNear = false; this.onDrip = null; this.under = () => 0; this.last = new THREE.Vector3();
  }
  anchor(s, end, out) { return end ? this.m.jaw.localToWorld(out.copy(s.b)) : (s.bridge ? this.m.head : this.m.jaw).localToWorld(out.copy(s.a)); }
  reset() {
    for (const s of this.strands) {
      this.anchor(s, false, v1); if (s.bridge) this.anchor(s, true, v2); else v2.copy(v1).y -= s.L;
      for (let k = 0; k < K; k++) { s.p[k].lerpVectors(v1, v2, k / (K - 1)); s.o[k].copy(s.p[k]); }
    }
  }
  // gape 0..1: how wide the jaw is; wet 0..1: how much it drools now; under(x, z): the height of the floor there.
  update(dt, near, gape, wet, under) {
    this.mesh.visible = near; this.under = under;
    if (!near) { this.wasNear = false; return; }
    // a close-up moves the head metres in one frame: hang it anew instead of whipping across the picture
    this.anchor(this.strands[0], false, v1);
    if (!this.wasNear || v1.distanceTo(this.last) > 0.5) { this.reset(); this.wasNear = true; }
    this.anchor(this.strands[0], false, this.last);
    dt = Math.min(dt, 1 / 30);
    for (const s of this.strands) {
      this.anchor(s, false, v1);
      if (s.bridge) {
        this.anchor(s, true, v2);
        const d = v1.distanceTo(v2);
        s.L = Math.max(d * (1.03 + 0.12 * (1 - gape)), 0.02);   // taut: saliva is pulled into a thread, it does not hang like a rope
        const snap = d > 0.46;
        if (snap && !s.hide) this.drop(s.p[K >> 1], v3.set(0, 0, 0));   // stretched too far: it lets go
        s.hide = snap; s.fade = clamp((0.46 - d) / 0.18, 0, 1); s.fat = 1 + 0.5 * clamp((gape - 0.5) * 2, 0, 1);
      } else {
        s.L += dt * (0.02 + 0.09 * wet) * (0.6 + this.r() * 0.8);
        if (s.L > s.max) { this.drop(s.p[K - 1], s.p[K - 1].clone().sub(s.o[K - 1]).divideScalar(dt)); s.L = 0.03; s.max = 0.18 + this.r() * 0.4 * (0.5 + wet); }
      }
      const seg = s.L / (K - 1);
      for (let k = 0; k < K; k++) {   // verlet: viscous fall
        const p = s.p[k], o = s.o[k];
        v3.subVectors(p, o).multiplyScalar(0.9); o.copy(p); p.add(v3); p.y -= 7 * dt * dt;
      }
      for (let it = 0; it < 5; it++) {
        s.p[0].copy(v1); if (s.bridge) s.p[K - 1].copy(v2);
        for (let k = 0; k < K - 1; k++) {
          const a = s.p[k], b = s.p[k + 1]; v3.subVectors(b, a); const l = v3.length();
          if (l <= seg) continue;   // rope: only too long is corrected, so it can sag
          v3.multiplyScalar((l - seg) / l);
          const pinA = k === 0, pinB = s.bridge && k + 1 === K - 1;
          if (pinA && pinB) continue;
          if (pinA) b.sub(v3); else if (pinB) a.add(v3); else { v3.multiplyScalar(0.5); a.add(v3); b.sub(v3); }
        }
      }
      s.p[0].copy(v1); if (s.bridge) s.p[K - 1].copy(v2);
    }
    this.build();
    this.fall(dt);
  }
  drop(at, vel) {
    const d = this.pool.find((d) => d.live <= 0) || this.pool[0];
    d.live = 9; d.floor = false; d.p.copy(at); d.v.copy(vel).clampLength(0, 1.5); d.s = 0.008 + this.r() * 0.008; d.ground = this.under(at.x, at.z) + 0.012;
  }
  fall(dt) {
    let i = 0;
    for (const d of this.pool) {
      if (d.live > 0) {
        d.live -= dt;
        if (!d.floor) {
          d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
          if (d.p.y <= d.ground) { d.p.y = d.ground; d.floor = true; d.live = Math.min(d.live, 7); this.onDrip && this.onDrip(d.p); }
        }
        const k = d.floor ? Math.min(1, d.live / 3) : 1;
        this.drops.setMatrixAt(i, m4.compose(d.p, q1.identity(), d.floor ? s1.set(d.s * 3.2 * k, d.s * 0.25, d.s * 2.6 * k) : s1.set(d.s * 0.8, d.s * 1.4, d.s * 0.8)));
      } else this.drops.setMatrixAt(i, m4.makeScale(0, 0, 0));
      i++;
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
  build() {
    const pos = this.mesh.geometry.attributes.position, nor = this.mesh.geometry.attributes.normal;
    this.strands.forEach((s, si) => {
      const thin = s.bridge ? clamp(Math.sqrt(0.08 / Math.max(s.L, 0.02)), 0.35, 1.3) : 1;
      for (let k = 0; k < K; k++) {
        const p = s.p[k];
        v3.subVectors(s.p[Math.min(K - 1, k + 1)], s.p[Math.max(0, k - 1)]).normalize();
        if (v3.lengthSq() < 0.5) v3.set(0, -1, 0);
        v4.set(1, 0, 0); if (Math.abs(v3.x) > 0.9) v4.set(0, 0, 1);
        v1.crossVectors(v3, v4).normalize(); v2.crossVectors(v3, v1);
        const t = k / (K - 1);
        let rad = s.bridge ? 0.0055 * thin * (1 + 0.8 * (Math.abs(t - 0.5) * 2) ** 3) : 0.006 * (1 - 0.45 * t) + (k === K - 1 ? 0.004 + s.L * 0.02 : 0);
        if (s.bridge) rad *= s.hide ? 0 : (s.fade ?? 1) * (s.fat ?? 1);
        for (let j = 0; j < RING; j++) {
          const a = j / RING * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), i = (si * K + k) * RING + j;
          const nx = v1.x * c + v2.x * sn, ny = v1.y * c + v2.y * sn, nz = v1.z * c + v2.z * sn;
          pos.setXYZ(i, p.x + nx * rad, p.y + ny * rad, p.z + nz * rad); nor.setXYZ(i, nx, ny, nz);
        }
      }
    });
    pos.needsUpdate = true; nor.needsUpdate = true;
  }
}

// A big clawed hand for the grab (shots.js), in camera space, coming in from the right with the palm to
// your face. Each finger is one skin over four bones: the line of the finger is bent and the skin is laid
// round it again whenever it moves, so no joint shows an edge. Knuckles, cords, pads and long dirty nails.
const F_RINGS = 34, F_SIDES = 12;
class Finger {
  constructor(at, spread, len, r, seed, thumb = false) {
    Object.assign(this, { at, spread, len, r, thumb });
    this.joints = thumb ? [0.42, 0.74] : [0.36, 0.64, 0.84];
    const n = F_RINGS * F_SIDES + 1, index = [], col = new Float32Array(n * 3), c = new THREE.Color(0x8f8578), dirt = new THREE.Color(0x1d1512);
    for (let i = 0; i < F_RINGS; i++) for (let j = 0; j < F_SIDES; j++) {
      const p = i * F_SIDES + j, q = i * F_SIDES + (j + 1) % F_SIDES, u = i / (F_RINGS - 1);
      if (i < F_RINGS - 1) index.push(p, p + F_SIDES, q, q, p + F_SIDES, q + F_SIDES); else index.push(p, (F_RINGS) * F_SIDES, q);
      const crease = this.joints.reduce((a, k) => Math.max(a, bell((u - k) ** 2, 0.022)), 0), tip = clamp((u - 0.8) / 0.2, 0, 1);
      c.setHex(0x8f8578).lerp(dirt, clamp(0.55 * crease + 0.65 * tip * tip + 0.2 * lump(u * 30, j, seed), 0, 0.9)); col.set([c.r, c.g, c.b], p * 3);
    }
    col.set([dirt.r, dirt.g, dirt.b], (n - 1) * 3);
    this.pos = new Float32Array(n * 3);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.geo.setIndex(index);
    this.mesh = new THREE.Mesh(this.geo, HAND); this.mesh.name = 'finger'; this.mesh.frustumCulled = false;
    this.nail = new THREE.Mesh(NAIL, MOUTH.tooth); this.nail.scale.set(r * 0.74, r * (thumb ? 4.6 : 6.2), r * 0.8); this.mesh.add(this.nail);
  }
  // hook: how far each joint is bent toward you; lean: sideways, in the plane of the picture
  bend(hook, lean) {
    const { at, len, r, joints, pos } = this, P = v1.copy(at), D = v2, S = v3, N = v4;
    let ax = 0, az = 0;
    for (let i = 0; i < F_RINGS; i++) {
      const u = i / (F_RINGS - 1);
      ax = 0.06; az = this.spread;
      joints.forEach((k, m) => { const s = clamp((u - k + 0.05) / 0.1, 0, 1), e = s * s * (3 - 2 * s); ax += e * hook * (m === 0 ? 0.75 : 1); az += e * lean; });
      D.set(Math.sin(az), -Math.cos(az) * Math.cos(ax), Math.cos(az) * Math.sin(ax)).normalize();
      S.set(Math.cos(az), Math.sin(az), 0); N.crossVectors(S, D).normalize(); S.crossVectors(D, N);   // N: out of the palm side
      if (i) P.addScaledVector(D, len / (F_RINGS - 1));
      let knob = 0; for (const k of joints) knob = Math.max(knob, bell((u - k) ** 2, 0.034));
      const base = r * lerp(1.12, 0.62, u) * (u > 0.94 ? Math.sqrt(Math.max(0.05, 1 - ((u - 0.94) / 0.07) ** 2)) : 1);
      for (let j = 0; j < F_SIDES; j++) {
        const a = j / F_SIDES * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);   // sa > 0: palm side
        const cord = (1 - knob) * 0.1 * Math.exp(-((sa - 1) ** 2) * 9);
        const pad = sa > 0 ? 0.16 * sa * (1 - knob) * Math.abs(Math.sin(u * 9.5)) : 0;
        const k = base * (0.78 + 0.42 * knob * (0.75 + 0.45 * Math.abs(ca)) + cord + pad), o = (i * F_SIDES + j) * 3;
        pos[o] = P.x + (S.x * ca + N.x * sa) * k; pos[o + 1] = P.y + (S.y * ca + N.y * sa) * k; pos[o + 2] = P.z + (S.z * ca + N.z * sa) * k;
      }
    }
    pos.set([P.x + D.x * r * 0.2, P.y + D.y * r * 0.2, P.z + D.z * r * 0.2], F_RINGS * F_SIDES * 3);
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
    this.nail.position.copy(P).addScaledVector(D, -r * 0.75).addScaledVector(N, -r * 0.2);
    m4.makeBasis(S, D, v5.crossVectors(S, D)); this.nail.quaternion.setFromRotationMatrix(m4);   // the claw hooks the way the finger bends
  }
}
const v5 = new THREE.Vector3();
// Grown out, thick at the root, split and curved like a claw; the dirt sits in the groove and under the edge.
const NAIL = (() => {
  const g = new THREE.SphereGeometry(1, 14, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = (p.getY(i) + 1) / 2, z = p.getZ(i), w = Math.sin(Math.acos(clamp(2 * y - 1, -1, 1))) || 1, taper = (1 - y) ** 0.62 * Math.min(1, 0.55 + y * 2.2) + 0.03;
    p.setXYZ(i, x / w * taper * 0.95 + 0.05 * Math.sin(y * 9), y, z / w * taper * (z < 0 ? 0.55 : 0.28) - 1.1 * y * y + 0.1 * Math.cos(x / w * 9) * taper * clamp(-z / w * 3, 0, 1));   // the groove fades out at the sides, where the sphere's own seam runs
  }
  g.computeVertexNormals();
  return paint(g, (x, y) => { const k = clamp(y * 1.3, 0, 1), m = 0.7 + 0.3 * Math.sin(x * 26 + y * 5); return [lerp(0.045, 0.42, k) * m, lerp(0.028, 0.33, k) * m, lerp(0.018, 0.2, k) * m]; });
})();
export function grabHand() {
  const g = new THREE.Group(), h = new THREE.Group(); g.add(h);
  const flesh = 0x8f8578, roots = [[-0.052, -0.42], [-0.02, -0.13], [0.013, 0.13], [0.044, 0.4]];
  // the palm: narrow, hollow in the middle, a cord to every finger, a ball under the thumb
  const palm = sculpt(16, (d, o) => {
    const y = d.y, w = 0.062 * (1 - 0.24 * clamp(y, 0, 1)) ;
    o.set(d.x * w, d.y * 0.078, d.z * 0.021);
    let ridge = 0; for (const [x] of roots) ridge = Math.max(ridge, bell((o.x - x * (1 - 0.5 * (y + 1) / 2)) ** 2, 0.0085));
    if (d.z > 0) { o.z += 0.007 * ridge * d.z - 0.013 * bell(o.x * o.x + (o.y + 0.004) ** 2, 0.03) + 0.016 * bell((o.x + 0.038) ** 2 + (o.y - 0.028) ** 2, 0.03) + 0.008 * bell((o.x - 0.04) ** 2 + (o.y - 0.02) ** 2, 0.03); }
    else o.z -= 0.008 * ridge;
  });
  h.add(new THREE.Mesh(grime(palm, flesh, { dark: 0.6, seed: 5, scale: 30 }), HAND));
  // the forearm: two bones and the cords between them, out of the picture at the lower right
  const arm = tube([[0, 0.045, 0], [0.002, 0.09, -0.004], [0.004, 0.2, -0.012], [0.01, 0.4, -0.03], [0.02, 0.8, -0.05]].map((p) => new THREE.Vector3(...p)), (t, d) => {
    const w = lerp(0.027, 0.05, clamp((t - 0.1) * 1.6, 0, 1));
    return w * (0.62 + 0.4 * Math.abs(d.x) + 0.16 * bell((d.x - 0.35) ** 2, 0.16) + 0.16 * bell((d.x + 0.2) ** 2, 0.14) + 0.35 * bell((t - 0.11) ** 2, 0.03) * (d.x > 0.5 ? 1 : 0.2));
  }, { seg: 40, sides: 22 });
  h.add(new THREE.Mesh(grime(arm, flesh, { dark: 0.6, seed: 6, scale: 16 }), HAND));
  const fingers = roots.map(([x, sp], i) => new Finger(new THREE.Vector3(x * 0.9, -0.045, 0), sp, [0.31, 0.38, 0.36, 0.3][i], 0.0148, i + 1));
  fingers.push(new Finger(new THREE.Vector3(-0.036, 0.03, 0.004), -0.95, 0.24, 0.0155, 9, true));
  for (const f of fingers) h.add(f.mesh);
  h.rotation.set(0.25, 0.5, -1.78, 'ZYX'); h.scale.setScalar(1.12);   // the palm turned down a little as well, so the hooking of the fingers shows in the picture
  // close on him: every joint hooks toward his face, and a little in the picture, so it stays a hand
  let was = -1;
  g.userData.clench = (k) => {
    if (Math.abs(k - was) < 0.004) return; was = k;
    fingers.forEach((f, i) => f.bend((f.thumb ? 0.3 : 0.12) + (f.thumb ? 0.45 : 0.42 + 0.05 * (i % 2)) * k, f.thumb ? 0.33 + 0.27 * k : 0.05 + 0.13 * k));
  };
  g.userData.clench(0);
  return g;
}

// The floor under (x, z) as the maze gave it for this body (see the head of the file). hole: what to say over a drop when nothing was given.
const floorOf = (e, x, z, hole = e.pos.y) => (typeof e.floor === 'function' ? e.floor(x, z) : e.floor ?? hole);
const unit = (v) => clamp(v || 0, 0, 1);
// Furious: the jaw never closes and never stops working.
const rage = (open, fury, t, seed) => (fury > 0 ? lerp(open, Math.max(open, 0.62 + 0.3 * Math.abs(Math.sin(t * 9 + seed)) + 0.12 * Math.sin(t * 23)), fury) : open);

// ------------------------------------------------------------------ shared head and neck control
// The head is placed by its neck: idle it hangs where the body carries it; alert it locks onto you;
// sniffing (close, and it does not know you are there) it creeps right up to your face and sweeps,
// snorting, the jaw slowly opening, the head cocked `cock` radians to one side and now and then snapped
// over to the other: it never faces you square. Twitches snap it to odd angles for a moment.
// Two moods lie over all of that: `howl` 0..1 throws the head back, `groping` 0..1 stretches it out over an edge,
// and `fury` 0..1 makes it twitch faster.
function headRig({ root, head, jaw, flex, neck, knuckles, base, rest, reach, gap, len, seed, down = 0.6, cock = 0.5 }) {
  const st = { hp: rest.clone(), jaw: 0.2, twitch: 0, tw: new THREE.Euler(), twT: 1 + seed % 3, yaw: 0, hold: 1, look: new THREE.Vector3(), cock: 0, side: seed % 2 ? 1 : -1, off: 0 };
  const eyeL = new THREE.Vector3(), tgt = new THREE.Vector3(), mid = new THREE.Vector3(), inv = new THREE.Matrix4();
  return (e, ctx, dt, mode, jawOpen, sway, stoop = 0) => {
    const howl = unit(e.howl), groping = unit(e.reach), fury = unit(e.fury);
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert();
    eyeL.copy(ctx.eye).applyMatrix4(inv);
    // twitches: rarer at rest, often when it is puzzled
    if ((st.twT -= dt * (1 + 3.5 * fury)) <= 0) {
      st.twT = mode === 'sniff' ? 0.5 + Math.random() * 1.2 : 1.6 + Math.random() * 4;
      st.tw.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1); st.twitch = 1;
      if (Math.random() < 0.35) st.side = -st.side;
    }
    st.twitch = Math.max(0, st.twitch - dt * (2.2 + Math.random()));
    if (mode === 'sniff') {
      // right up to you: the face at `gap` from your eye, a little below it, sweeping and snorting
      tgt.subVectors(base, eyeL).setY(0).normalize();
      const sweep = Math.sin(ctx.t * 1.7 + seed) * 0.16, snort = Math.max(0, Math.sin(ctx.t * 7.5)) ** 4 * 0.05;
      tgt.multiplyScalar(gap - snort).add(eyeL); tgt.y -= 0.12; tgt.x += sweep;
      st.look.copy(eyeL); st.look.y -= 0.05 + Math.sin(ctx.t * 0.9) * 0.08; st.look.x += sweep * 0.6;
      // the snout goes past your cheek, one side of the head to you
      st.cock += (st.side * cock - st.cock) * Math.min(1, dt * 4);
      const c = Math.cos(st.cock), s = Math.sin(st.cock), x = st.look.x - tgt.x, z = st.look.z - tgt.z;
      st.look.x = tgt.x + x * c + z * s; st.look.z = tgt.z - x * s + z * c;
    } else if (mode === 'alert') {
      tgt.copy(rest).add(v1.set(sway, 0.05, -0.1));
      st.look.copy(eyeL);
    } else {
      tgt.copy(rest); tgt.x += sway;
      if ((st.hold -= dt) <= 0) { st.hold = 0.7 + Math.random() * 2.4; st.yaw = (Math.random() - 0.5) * (Math.random() < 0.3 ? 2.6 : 1.2); }
      st.look.set(tgt.x - Math.sin(st.yaw) * 2, tgt.y - down, tgt.z - Math.cos(st.yaw) * 2);
    }
    // chasing you up close it stoops, so the head stays at your eye height
    if (stoop > 0 && mode !== 'sniff') {
      tgt.lerp(v1.subVectors(base, eyeL).setY(0).normalize().multiplyScalar(1.25).add(eyeL), stoop);
      st.look.lerp(eyeL, stoop);
    }
    if (groping > 0) {   // out over the edge, smelling its way down after the sound
      tgt.lerp(v1.copy(base).add(v4.set(Math.sin(ctx.t * 1.3) * 0.3, -0.42, -1.3)), groping);
      st.look.lerp(v1.copy(base).add(v4.set(Math.sin(ctx.t * 1.3) * 0.5, -2.6, -2.2)), groping);
    }
    if (howl > 0) {
      tgt.lerp(v1.copy(base).add(v4.set(Math.sin(ctx.t * 21) * 0.03, 0.5, -0.75)), howl);
      st.look.lerp(v1.copy(base).add(v4.set(Math.sin(ctx.t * 2.1) * 0.5, 3.4, -1.9)), howl);
    }
    // the neck stretches, but only so far
    v1.subVectors(tgt, base); if (v1.length() > reach) tgt.copy(base).addScaledVector(v1.normalize(), reach);
    tgt.y = Math.max(0.35, tgt.y);
    st.hp.lerp(tgt, Math.min(1, dt * (howl > 0.3 ? 7 : mode === 'sniff' ? 1.6 : mode === 'alert' ? 6 : 3)));
    // a body that runs him down carries its head forward faster than the neck draws it in, and the head is only moved
    // twelve times a second: the snout is kept short of his eyes by as far as the body comes in one such step
    const off = eyeL.distanceTo(base), closing = Math.max(0, st.off - off) / Math.max(dt, 1e-3); st.off = off;
    if (mode === 'alert') { const d = v1.subVectors(st.hp, eyeL).length(), least = len + 0.4 + Math.min(1, closing / 12); if (d < least && d > 1e-3) st.hp.addScaledVector(v1, (least - d) / d); }
    st.jaw += (jawOpen - st.jaw) * Math.min(1, dt * (jawOpen > st.jaw ? 2.2 : 5));
    return { st, apply: () => {   // in the 12 fps tick
      const F = ctx.face;   // a close-up (shots.js): the head goes exactly there, however far the neck must stretch
      if (F) {
        root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert();
        st.hp.copy(F.pos).applyMatrix4(inv); st.look.copy(F.look).applyMatrix4(inv); st.jaw = F.jaw; st.twitch = 0;
      }
      head.position.copy(st.hp);
      head.lookAt(v2.copy(st.look).applyMatrix4(root.matrixWorld));
      if (F) head.rotateZ(F.roll || 0);
      if (st.twitch > 0) { head.rotateX(st.tw.x * st.twitch); head.rotateY(st.tw.y * st.twitch); head.rotateZ(st.tw.z * st.twitch); }
      jaw.rotation.x = st.jaw; flex(st.jaw);
      // a bowed neck: bones laid end to end along an arc that rises more the less it is stretched, knuckles on top
      mid.addVectors(base, st.hp).multiplyScalar(0.5); mid.y += 0.24 + 0.24 * (1 - Math.min(1, base.distanceTo(st.hp) / reach));
      const arc = (t, out) => out.copy(base).multiplyScalar((1 - t) * (1 - t)).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(st.hp, t * t);
      arc(0, v3);
      for (let i = 0; i < neck.length; i++) { span(neck[i], v3, arc((i + 1) / neck.length, v4)); v3.copy(v4); }
      for (let i = 0; i < knuckles.count; i++) { arc((i + 0.5) / knuckles.count, v3); knuckles.setMatrixAt(i, m4.makeTranslation(v3.x, v3.y + 0.05, v3.z)); }
      knuckles.instanceMatrix.needsUpdate = true;
    } };
  };
}

// ------------------------------------------------------------------ the Stare / Watcher (sees light)
// Very tall and starved: stilt legs with backward hocks, a narrow ribcage bent forward under the roof,
// arms that hang to the floor with long jointed fingers, a long stretching neck, and a long skull that
// is mostly mouth: needle teeth all along, a slack lower jaw hanging open, saliva between the teeth.
// Two eyes deep under the brow: wet, bloodshot and far too open, with a pinprick of a pupil that never
// leaves you. Their amber glow is what you see first in the dark; up close the glow gives way to the eye.
const PAINT = typeof document !== 'undefined';   // without a page (a test in Node) the bodies are built with unpainted eyes
const EYE_GLOW = PAINT && (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.1, 'rgba(255,165,75,.8)'); gr.addColorStop(0.25, 'rgba(255,120,40,.28)'); gr.addColorStop(0.5, 'rgba(255,100,30,.07)'); gr.addColorStop(1, 'rgba(255,90,20,0)');   // a hard ember and little bloom: two eyes, not one lamp
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
// The eyeball, painted from the pupil (top row) backward: pinprick, a wide animal iris, dark rim, and round it a white
// gone yellow and bloodshot. Clean white all round a small iris read as a cartoon's surprise. [colour, glow]
const EYE_MAPS = PAINT ? (() => {
  const make = (draw) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const P = 3.2, I = 25;   // rows: edge of the pupil, edge of the iris
  const iris = (g, r) => { for (let x = 0; x < 256; x++) { const k = 0.55 + 0.45 * r(); const gr = g.createLinearGradient(0, P, 0, I); gr.addColorStop(0, `rgb(${225 * k},${196 * k},${120 * k})`); gr.addColorStop(0.6, `rgb(${170 * k},${122 * k},${50 * k})`); gr.addColorStop(1, `rgb(${90 * k},${36 * k},${12 * k})`); g.fillStyle = gr; g.fillRect(x, P, 1, I - P); } };
  const color = make((g) => {
    const r = rand(17), bg = g.createLinearGradient(0, I, 0, 64);   // the white goes raw and then dark where it turns into the socket
    bg.addColorStop(0, '#9c8a62'); bg.addColorStop(0.32, '#7d5f42'); bg.addColorStop(0.58, '#5e2a20'); bg.addColorStop(0.8, '#3a1210'); bg.addColorStop(1, '#0a0303'); g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 70; i++) {   // burst vessels, reaching for the iris
      let x = r() * 256, y = 60, w = 0.5 + r() * 1.5; g.strokeStyle = `rgba(${120 + r() * 50},${12 + r() * 14},10,${0.35 + r() * 0.45})`;
      const end = I + 2 + r() * r() * 34;
      while (y > end) { const nx = x + (r() - 0.5) * 9, ny = y - 3 - r() * 4; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; w *= 0.93; }
    }
    iris(g, r); g.fillStyle = 'rgba(16,8,5,.85)'; g.fillRect(0, I - 2, 256, 4); g.fillStyle = '#030202'; g.fillRect(0, 0, 256, P);
    for (let x = 0; x < 256; x++) {   // the shadow of the brow over the top of the ball (u = 0.75 is up), and raw flesh along the bottom
      const up = -Math.sin((x / 256) * Math.PI * 2), top = Math.max(0, up), low = Math.max(0, -up);
      const sh = g.createLinearGradient(0, 8, 0, 52); sh.addColorStop(0, `rgba(4,2,2,${top * 0.1})`); sh.addColorStop(0.4, `rgba(4,2,2,${top * 0.5})`); sh.addColorStop(1, 'rgba(4,2,2,1)'); g.fillStyle = sh; g.fillRect(x, 8, 1, 120);
      const raw = g.createLinearGradient(0, 24, 0, 40); raw.addColorStop(0, 'rgba(70,10,8,0)'); raw.addColorStop(1, `rgba(70,10,8,${low * 0.7})`); g.fillStyle = raw; g.fillRect(x, 24, 1, 30);
    }
  });
  const glow = make((g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 128); iris(g, rand(17)); g.fillStyle = '#000'; g.fillRect(0, 0, 256, P); });
  return [color, glow];
})() : [null, null];
const EYEBALL = new THREE.SphereGeometry(1, 24, 20).rotateX(Math.PI / 2);   // the pupil looks along +z
// The upper lid: a cap of hide over the ball, lower toward the snout (turned over for the other side), so it glares.
const LID = (() => { const g = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, 1.02), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = 0.7 + 0.3 * g.attributes.position.getY(i); c.set([0.26 * k, 0.21 * k, 0.18 * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })();

// The skull, from the back of the head to the lip: half-width, crown and underside at each step along the snout.
const profile = (rows) => (z) => {
  let i = 1; while (i < rows.length - 1 && z > rows[i][0]) i++;
  const a = rows[i - 1], b = rows[i], k = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), e = k * k * (3 - 2 * k);
  return [lerp(a[1], b[1], e), lerp(a[2], b[2], e), lerp(a[3], b[3], e)];
};
// A push to the left on the left and to the right on the right must be nothing on the midline, or the skin folds there.
const mirrored = (x) => { const k = Math.min(1, Math.abs(x) / 0.02); return k * k * (3 - 2 * k); };
function skull(detail, rows, features) {
  const at = profile(rows), z0 = rows[0][0], z1 = rows[rows.length - 1][0];
  return sculpt(detail, (d, o) => {
    const z = lerp(z0, z1, (d.z + 1) / 2), [w, top, low] = at(z), L = Math.hypot(d.x, d.y) || 1, blunt = Math.max(0, 1 - d.z * d.z) ** 0.3;
    o.set(d.x / L * w * blunt, d.y / L * (d.y > 0 ? top : low) * blunt, z);
    const s = Math.sign(o.x) || 1, ax = Math.abs(o.x);
    features(o, s, (x, y, zz, r) => bell((ax - x) ** 2 + (o.y - y) ** 2 + (o.z - zz) ** 2, r));
  });
}
const STARE_EYE = [0.052, 0.094, 0.385];
export function stareBody(seed = 1) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const C = 0x8c8273, BONE = 0xb9ad92, HIP = 1.5, BEND = 0.82, TL = 1.05;
  const axis = new THREE.Vector3(0, Math.cos(BEND), -Math.sin(BEND)), back = new THREE.Vector3(0, Math.sin(BEND), Math.cos(BEND));
  const PEL = new THREE.Vector3(0, HIP, 0.12);
  // the ribcage: a lathe, wasp-thin at the waist, ribs standing out, bent forward from the hips
  const R = (t) => (t < 0.32 ? 0.075 + 0.02 * Math.sin(t * 9) : 0.075 + 0.15 * Math.sin(((t - 0.32) / 0.68) * Math.PI * 0.85) * (1 + (t > 0.4 && t < 0.88 ? 0.16 * Math.max(0, Math.sin(t * 70)) : 0)));
  const prof = []; for (let i = 0; i <= 72; i++) { const t = i / 72; prof.push(new THREE.Vector2(R(t), t * TL)); }
  const torso = new THREE.Mesh(grime(new THREE.LatheGeometry(capped(prof), 18).scale(1.2, 1, 0.8), C, { dark: 0.7, seed, scale: 8 }), STARE.skin);
  torso.name = 'torso'; torso.position.copy(PEL); torso.rotation.x = -BEND; root.add(torso);
  const pelvis = new THREE.Mesh(jitterStone(0.13, C, seed), STARE.skin); pelvis.position.copy(PEL); pelvis.scale.set(1.5, 0.7, 0.9); root.add(pelvis);
  const spine = new THREE.InstancedMesh(jitterStone(0.045, 0x6c6254, seed + 4), STARE.skin, 12);
  for (let i = 0; i < 12; i++) { const t = i / 11; v1.copy(PEL).addScaledVector(axis, t * TL).addScaledVector(back, R(t) * 0.85 + 0.02); spine.setMatrixAt(i, m4.makeTranslation(v1.x, v1.y, v1.z)); }
  root.add(spine);
  const SH = PEL.clone().addScaledVector(axis, TL * 0.97);   // the shoulders, out in front and high
  const hump = new THREE.Mesh(jitterStone(0.16, C, seed + 6), STARE.skin); hump.position.copy(SH).addScaledVector(back, 0.08); hump.scale.set(1.6, 0.8, 1); root.add(hump);
  // the head: a long skull with a ridged brow over the eyes
  const LEN = 0.62, m = maw({ len: LEN, width: 0.215, seed, bone: BONE, boneMat: STARE.face, teeth: 18 });
  const head = m.head; root.add(head);
  const [ex, ey, ez] = STARE_EYE;
  // seen from the front: a low narrow crown, the eyes sunk under a heavy brow, hollow temples and cheeks, a thin muzzle
  const skullG = skull(19, [[-0.11, 0.075, 0.07, 0.05], [0, 0.112, 0.142, 0.05], [0.11, 0.12, 0.18, 0.04], [0.23, 0.112, 0.186, 0.036], [0.33, 0.103, 0.172, 0.034], [0.41, 0.098, 0.142, 0.03], [0.47, 0.076, 0.084, 0.026], [0.56, 0.054, 0.05, 0.023], [0.635, 0.044, 0.03, 0.02]], (o, k, near) => {
    // each eye in a cup sunk into the slope of the brow: a ridge juts out over it, the bridge between the two is low
    const side = k * mirrored(o.x), sock = near(ex, ey, ez + 0.05, 0.031), brow = near(ex, ey + 0.034, ez + 0.045, 0.036), bridge = near(0, ey - 0.012, ez + 0.05, 0.036), cheek = near(0.088, 0.05, 0.41, 0.024);
    o.x += side * (-0.004 * sock + 0.015 * cheek - 0.03 * near(0.115, 0.115, 0.3, 0.055)) - o.x * 0.14 * clamp((0.045 - o.y) * 18, 0, 1) * clamp((0.56 - o.z) * 8, 0, 1) * clamp((o.z - 0.12) * 5, 0, 1);
    o.y += 0.006 * brow + 0.012 * Math.max(0, Math.sin(o.z * 34 + seed)) * bell(o.x * o.x, 0.018) * clamp((o.y - 0.09) * 40, 0, 1);
    o.z += -0.085 * sock - 0.045 * bridge + 0.045 * brow + 0.012 * cheek - 0.03 * near(0.008, 0.045, 0.6, 0.016);
    if (o.y > 0.06) { const w = 0.0055 * lump(o.x * 28, o.y * 24, o.z * 24, seed); o.y += w; o.x += side * w; }   // a crown of old dents
  });
  const cranium = new THREE.Mesh(paint(skullG, (x, y, z) => {
    const a = Math.abs(x), hole = Math.max(z > 0.24 ? bell((a - ex) ** 2 + (y - ey - 0.002) ** 2, 0.041) * 1.35 : 0, 1.2 * bell((a - 0.011) ** 2 + (y - 0.031) ** 2 + 0.3 * (z - 0.605) ** 2, 0.013), 0.55 * bell((a - 0.125) ** 2 + (y - 0.1) ** 2 + (z - 0.31) ** 2, 0.05));
    const k = (0.82 + 0.3 * lump(x * 30, y * 30, z * 22, seed + 3)) * (1 - 0.97 * Math.min(1, hole)), raw = clamp((0.012 - y) * 40, 0, 1) * clamp((z - 0.1) * 5, 0, 1);   // the lip is gone: raw above the teeth
    return [lerp(0.4, 0.13, raw) * k, lerp(0.38, 0.05, raw) * k * (1 - 0.3 * hole), lerp(0.345, 0.045, raw) * k * (1 - 0.3 * hole)];
  }), STARE.face);
  cranium.name = 'skull'; head.add(cranium);
  // per body: each one's eyes burn on their own
  const wet = new THREE.MeshStandardMaterial({ map: EYE_MAPS[0], emissiveMap: EYE_MAPS[1], color: 0xc8c8c8, emissive: 0xffffff, roughness: 0.07 });
  const eyes = [-1, 1].map((s) => {
    const socket = new THREE.Group(); socket.position.set(s * ex, ey, ez); head.add(socket);
    const ball = new THREE.Mesh(EYEBALL, wet); ball.name = 'eye'; ball.scale.setScalar(0.019); socket.add(ball);
    const lid = new THREE.Mesh(LID, STARE.face); lid.name = 'lid'; lid.scale.setScalar(0.0212); lid.rotation.set(0.2, 0, s * 0.42); socket.add(lid);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: EYE_GLOW || null, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    halo.name = 'glow'; halo.position.set(0, 0, 0.055); socket.add(halo);
    return { s, socket, ball, halo };
  });
  const neck = [0, 1, 2, 3].map((i) => { const n = new THREE.Mesh(limbGeo(0.056 - i * 0.005, 0.051 - i * 0.005, 6, C, seed + 20 + i), STARE.skin); root.add(n); return n; });
  const knuckles = new THREE.InstancedMesh(jitterStone(0.04, 0x6c6254, seed + 9), STARE.skin, 6); root.add(knuckles);
  const base = SH.clone().add(v1.set(0, 0.04, -0.06)), rest = SH.clone().add(v1.set(0, 0.06, -0.5));
  // the whole body is drawn 1.25 times life size below (g.scale): gap 1.3 puts the neck joint 1.6 m
  // from your eye and the tip of the snout about 0.85 m from it (scares.md: never closer than 0.8 m)
  const rig = headRig({ root, head, jaw: m.jaw, flex: m.flex, neck, knuckles, base, rest, reach: 1.6, gap: 1.3, len: LEN, seed });
  // legs: hip -> knee (forward) -> hock (backward) -> long foot -> three toes
  const legs = [-1, 1].map((s) => {
    const parts = [limbGeo(0.07, 0.04, 6, C, seed + s), limbGeo(0.045, 0.03, 5, C, seed + s * 2), limbGeo(0.03, 0.022, 5, C, seed + s * 3)].map((geo) => { const x = new THREE.Mesh(geo, STARE.skin); root.add(x); return x; });
    const toes = new THREE.Group();
    for (const a of [-0.45, 0, 0.45]) { const t = new THREE.Mesh(grime(new THREE.ConeGeometry(0.022, 0.34, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.16), 0x5a5146, { seed }), STARE.skin); t.rotation.y = a; toes.add(t); }
    root.add(toes);
    return { s, parts, toes, hip: new THREE.Vector3(s * 0.13, HIP - 0.02, 0.12) };
  });
  // arms: hang to the floor; four long fingers that curl and spread
  const arms = [-1, 1].map((s) => {
    const upper = new THREE.Mesh(limbGeo(0.05, 0.032, 5, C, seed + 5 + s), STARE.skin), fore = new THREE.Mesh(limbGeo(0.034, 0.022, 5, C, seed + 7 + s), STARE.skin);
    const hand = new THREE.Group(), fingers = [-0.42, -0.14, 0.14, 0.42].map((a, i) => { const f = finger(0.46 - Math.abs(i - 1.5) * 0.05, 0.015, STARE.skin, seed + i); f.a.rotation.z = a * 0.6; f.a.position.x = a * 0.06; hand.add(f.a); return f; });
    root.add(upper, fore, hand);
    return { s, upper, fore, hand, fingers, sh: new THREE.Vector3(s * 0.24, SH.y - 0.05, SH.z + 0.04) };
  });
  const drool = new Drool(m, seed); g.userData.drool = drool.mesh;
  Object.defineProperty(g.userData, 'onDrip', { set: (f) => { drool.onDrip = f; } });
  g.scale.setScalar(1.25);   // stooped under the 5 m roof and still a head taller than a doorway
  register('watcher', g, [STARE.skin, STARE.face]);
  const st = { tq: -1, glow: 0.6, lean: 0, last: new THREE.Vector3(), speed: 0, gait: 0, e: null };
  const under = (x, z) => floorOf(st.e, x, z, unit(st.e.reach) > 0.3 ? -1e3 : st.e.pos.y);   // leaning out with no floor given: it drips into the drop
  const knee = new THREE.Vector3(), hock = new THREE.Vector3(), foot = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), reachTo = new THREE.Vector3();

  g.userData.pose = (e, dt, ctx) => {
    const chase = e.state === 'chase', sniff = e.state === 'sniff' && e.close, alert = e.sees || chase || e.spilt, sus = e.state === 'investigate' || e.state === 'search';
    st.speed += (e.pos.distanceTo(st.last) / Math.max(dt, 1e-3) - st.speed) * Math.min(1, dt * 8); st.last.copy(e.pos);
    // ---- the eyes: a dull ember at rest, brighter when it hunts, a hard flare when it has your light
    v3.subVectors(ctx.player, e.pos);
    st.glow += ((e.sees || chase ? 1.6 : sus || sniff ? 1.0 : 0.65) - st.glow) * Math.min(1, dt * 6);
    const flick = 0.92 + 0.08 * Math.sin(ctx.t * 23 + seed * 3) * Math.sin(ctx.t * 7.1);
    const fury = unit(e.fury), howl = unit(e.howl), close = clamp((v3.length() - 2.2) / 4, 0, 1);
    // the iris burns a little in the dark; under the torch it is only an eye. Furious, it goes from amber to red.
    wet.emissive.setRGB(1, 1 - 0.62 * fury, 1 - 0.8 * fury);
    wet.emissiveIntensity = st.glow * flick * lerp(ctx.torch ? 0.05 : 0.3, 0.5, fury) * (1 + 0.8 * fury);   // fury shows in torchlight too
    for (const E of eyes) {   // the halo keeps a readable size as it walks away; at your face there is no halo, only eyes
      E.halo.material.color.setRGB(1, 1 - 0.55 * fury, 1 - 0.7 * fury);
      E.halo.material.opacity = Math.min(1, lerp(ctx.torch ? 0.4 : 0.8, 0.9, fury) * st.glow * (1 + 0.5 * fury)) * flick * (ctx.face ? (ctx.torch ? 0 : 0.04) : lerp(ctx.torch ? 0.03 : 0.08, 1, Math.max(close, 0.6 * fury)));
      E.halo.scale.setScalar((0.1 + 0.07 * st.glow) * (ctx.torch ? 1 : 1.35) * clamp(v3.length() / 7, 0.8, 1.6));
    }
    const stoop = chase ? clamp((6 - v3.length()) / 3, 0, 1) : 0;
    st.lean += ((chase ? 0.22 : sniff ? 0.12 : sus ? 0.08 : 0) - st.lean) * Math.min(1, dt * 3);
    let jawOpen = chase ? 1.0 + 0.15 * Math.sin(ctx.t * 11) : sniff ? 0.55 + 0.2 * Math.sin(ctx.t * 0.7) : sus ? 0.45 : 0.3 + 0.12 * Math.max(0, Math.sin(ctx.t * 0.5 + seed));
    jawOpen = lerp(rage(jawOpen, fury, ctx.t, seed), 1.25 + 0.08 * Math.sin(ctx.t * 31), howl);
    const { st: hs, apply } = rig(e, ctx, dt, sniff ? 'sniff' : alert ? 'alert' : 'idle', jawOpen, Math.sin(ctx.t * 0.6 + seed) * 0.08, stoop);
    st.e = e; drool.update(dt, v3.length() < 18 && g.visible, clamp(hs.jaw, 0, 1), Math.max(sniff ? 1 : chase ? 0.8 : 0.35, fury, howl), under);
    // ---- the drawn pose, in 12 fps steps
    const tq = Math.floor(ctx.t * 12);
    if (tq === st.tq && !ctx.face) return;
    st.tq = tq;
    const breathe = Math.sin(ctx.t * (sniff ? 3.2 : 1.5 + 5 * fury) + seed) * (0.025 + 0.02 * fury) + 0.05 * howl;
    root.rotation.x = st.lean + 0.32 * howl;
    torso.scale.set(1 + breathe * 1.5, 1, 1 + breathe * 1.5);
    const moving = st.speed > 0.25, stride = chase ? 2.4 : 1.8;
    const ph = e.stride / stride * Math.PI * 2, amp = moving ? (chase ? 0.55 : 0.38) : 0.02;
    root.position.y = moving ? Math.abs(Math.sin(ph)) * 0.06 - 0.03 : 0;
    root.rotation.z = moving ? Math.sin(ph) * 0.07 : Math.sin(ctx.t * 0.4 + seed) * 0.02;   // a lurching, side-to-side gait
    for (const L of legs) {
      const p = ph + (L.s > 0 ? Math.PI : 0), sw = Math.sin(p) * amp, lift = Math.max(0, Math.cos(p)) * (moving ? 0.35 : 0);
      const a1 = 0.45 + sw * 0.8 + lift * 0.5, a2 = a1 - 1.25 - lift;
      knee.set(L.hip.x * 1.1, L.hip.y - Math.cos(a1) * 0.64, L.hip.z - Math.sin(a1) * 0.64);
      hock.set(knee.x, knee.y - Math.cos(a2) * 0.6, knee.z - Math.sin(a2) * 0.6);
      foot.set(hock.x * 1.1, 0.04 + lift * 0.25, hock.z - 0.14 - sw * 0.2);
      span(L.parts[0], L.hip, knee); span(L.parts[1], knee, hock); span(L.parts[2], hock, foot);
      L.toes.position.copy(foot); L.toes.rotation.x = -0.1 + lift * 0.6;
    }
    if (ctx.face) { root.position.y = 0; root.rotation.set(0, 0, 0); } else root.position.y -= 0.22 * stoop;
    if (fury > 0 && !ctx.face) root.rotation.z += (Math.random() - 0.5) * 0.05 * fury;
    hs && apply();
    // the eyes hold you: each ball turns to your face, trembling under a lid that never closes
    head.updateWorldMatrix(true, false);
    const flinch = Math.random() < 0.12 ? 0.05 : 0.012;
    for (const E of eyes) {
      v1.copy(ctx.eye); E.socket.worldToLocal(v1);
      E.halo.position.copy(v1).setLength(0.05);   // the glow lies on the eye from wherever it is seen: just clear of the ball, toward the viewer
      v1.x = clamp(v1.x, -Math.abs(v1.z) * 0.6, Math.abs(v1.z) * 0.6); v1.y = clamp(v1.y, -Math.abs(v1.z) * 0.7, Math.abs(v1.z) * 0.7); v1.z = Math.max(0.05, v1.z);
      E.ball.rotation.set(-Math.atan2(v1.y, v1.z) + (Math.random() - 0.5) * flinch, Math.atan2(v1.x, v1.z) + (Math.random() - 0.5) * flinch, 0, 'YXZ');
    }
    // arms: hang and drag; sniffing, the near hand comes up beside your face, fingers spread
    root.updateWorldMatrix(true, false); m4.copy(root.matrixWorld).invert();
    for (const A of arms) {
      const p = ph + (A.s > 0 ? 0 : Math.PI), sw = Math.sin(p) * amp * 0.5;
      const grab = e.lunge > 0 && !ctx.face, lift = !ctx.face && (sniff || grab) && A.s === (seed % 2 ? 1 : -1), far = grab ? 4.2 : 1.6;
      if (lift) {
        reachTo.copy(ctx.eye).applyMatrix4(m4); if (!grab) { reachTo.x += A.s * 0.55; reachTo.y -= 0.15; }
        v1.subVectors(reachTo, A.sh); if (v1.length() > far) reachTo.copy(A.sh).addScaledVector(v1.normalize(), far);
        elbow.addVectors(A.sh, reachTo).multiplyScalar(0.5).add(v1.set(A.s * 0.35, 0.3, 0.1)); wrist.copy(reachTo);
      } else {
        const reach = chase ? 0.9 : sus ? 0.3 : 0;
        elbow.set(A.sh.x * 1.25, A.sh.y - Math.cos(sw + reach * 0.8) * 0.8, A.sh.z - Math.sin(sw + reach * 0.8) * 0.8);
        wrist.set(elbow.x * 1.05, Math.max(0.3, elbow.y - Math.cos(sw * 1.3 + reach + 0.1) * 0.9), elbow.z - Math.sin(sw * 1.3 + reach + 0.1) * 0.9);
      }
      if (howl > 0) {   // elbows down and back, the claws up beside the head, fingers spread
        elbow.lerp(v1.set(A.s * 0.72, A.sh.y - 0.28, A.sh.z + 0.18), howl); wrist.lerp(v2.set(A.s * 1.12, A.sh.y + 0.4 + 0.04 * Math.sin(ctx.t * 27 + A.s), A.sh.z - 0.5), howl);
      }
      span(A.upper, A.sh, elbow); span(A.fore, elbow, wrist);
      A.hand.position.copy(wrist); A.hand.quaternion.setFromUnitVectors(DOWN, v1.subVectors(wrist, elbow).normalize());
      const curl = howl > 0.3 ? -0.35 : lift ? -0.2 + 0.15 * Math.sin(ctx.t * 5 + A.s) : 0.35 + 0.25 * Math.sin(ctx.t * 2.3 + A.s * 2) * (Math.random() < 0.15 ? 2 : 1);
      A.fingers.forEach((f, i) => { f.a.rotation.x = curl * 0.6 + (lift ? 0 : 0.2); f.b.rotation.x = curl + Math.sin(ctx.t * 9 + i) * 0.05; f.a.rotation.z = (i - 1.5) * (lift || howl > 0.3 ? 0.4 : 0.18); });
    }
  };
  return g;
}

// An ear of the Listener, flat in the xy plane with its root at the origin and its length along +x: bone ribs, skin
// stretched between them and torn at the edge, in the colours of the body. Both faces are built, so it shows from
// behind too, also in a scan.
function earFan(R, color, seed) {
  const SEG = 36, RING = 6, A0 = -0.55, SPAN = 1.5, RIBS = 5, r = rand(seed), pos = [], col = [], index = [], W = RING + 1, c = new THREE.Color(color);
  for (let i = 0; i <= SEG; i++) {
    const a = A0 + SPAN * i / SEG, f = i / SEG * RIBS, off = Math.abs(f - Math.round(f)), rib = off < 0.09;
    // a little longer along each rib, shorter toward the first and the last, a notch here and there
    const edge = R * (0.82 + 0.18 * Math.cos(off * Math.PI) ** 2) * (0.3 + 0.7 * Math.sin(Math.PI * (0.06 + 0.88 * i / SEG))) * (!rib && r() < 0.16 ? 0.8 : 1);
    for (let j = 0; j <= RING; j++) {
      const q = j / RING, d = edge * q, k = (rib ? 0.42 : 0.72 + 0.28 * lump(i * 0.9, j * 1.7, 0, seed)) * (1 - 0.4 * q * q);
      pos.push(Math.cos(a) * d, Math.sin(a) * d, 0.1 * R * Math.sin(q * Math.PI) * Math.sin(Math.PI * i / SEG));   // cupped a little
      col.push(c.r * k, c.g * k * 0.92, c.b * k * 0.9);
    }
  }
  for (let i = 0; i < SEG; i++) for (let j = 0; j < RING; j++) {
    const f = (i + 0.5) / SEG * RIBS;
    if (j >= RING - 2 && Math.abs(f - Math.round(f)) > 0.2 && r() < 0.2) continue;   // torn
    const a = i * W + j, b = a + 1, n = a + W, d = n + 1;
    index.push(a, n, b, b, n, d);
  }
  const count = pos.length / 3, front = index.length;
  for (let i = 0; i < count * 3; i++) { pos.push(pos[i]); col.push(col[i] * 0.85); }
  for (let i = 0; i < front; i += 3) index.push(index[i] + count, index[i + 2] + count, index[i + 1] + count);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ the Listener (blind, hears)
// Long and low: a starved body 2 m long sagging between bony hips and shoulders, four spider-long
// limbs with the elbows high above the back, a long neck carrying an eyeless head low to the floor,
// swinging toward every sound. The head is mostly jaw, split back to two ragged ear flaps.
export function listenerBody(seed = 2) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const C = 0xbcae98, BONE = 0xcfc2a8;
  const R = (t) => (t < 0.12 ? 0.15 + 0.03 * Math.sin(t * 40) : t < 0.5 ? 0.15 - 0.06 * Math.sin((t - 0.12) / 0.38 * Math.PI * 0.5) : 0.09 + 0.17 * Math.sin((t - 0.5) / 0.5 * Math.PI * 0.85) * (1 + (t > 0.55 && t < 0.92 ? 0.14 * Math.max(0, Math.sin(t * 80)) : 0)));
  const prof = []; for (let i = 0; i <= 90; i++) { const t = i / 90; prof.push(new THREE.Vector2(R(t), (0.5 - t) * 2.0)); }
  const torsoG = new THREE.LatheGeometry(capped(prof), 18).rotateX(Math.PI / 2).scale(1.1, 0.9, 1);
  { const pp = torsoG.attributes.position; for (let i = 0; i < pp.count; i++) { const t = 0.5 - pp.getZ(i) / 2; pp.setY(i, pp.getY(i) - 0.1 * Math.sin(Math.PI * clamp(t, 0, 1))); } }
  const torso = new THREE.Mesh(grime(torsoG, C, { dark: 0.65, seed, scale: 6, low: 0.3 }), LISTENER.skin); torso.name = 'torso'; torso.position.y = 1.0; root.add(torso);
  const spine = new THREE.InstancedMesh(jitterStone(0.055, 0xa8987e, seed + 1), LISTENER.skin, 16);
  for (let i = 0; i < 16; i++) { const t = i / 15, z = (0.5 - t) * 2; spine.setMatrixAt(i, m4.makeTranslation(0, 1.0 + R(t) * 0.86 - 0.1 * Math.sin(Math.PI * t) + 0.02, z)); }
  root.add(spine);
  for (const s of [-1, 1]) { const hipBone = new THREE.Mesh(jitterStone(0.08, BONE, seed + s), LISTENER.skin); hipBone.position.set(s * 0.15, 1.12, 0.82); root.add(hipBone); }
  const tailCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.0, 1.0), new THREE.Vector3(0.1, 0.7, 1.5), new THREE.Vector3(-0.2, 0.2, 2.0), new THREE.Vector3(0.25, 0.03, 2.6)]);
  const tail = new THREE.Mesh(grime(new THREE.TubeGeometry(tailCurve, 20, 0.03, 5), C, { dark: 0.4, seed }), LISTENER.skin); tail.name = 'tail'; root.add(tail);
  // the head: a smooth wrinkled dome, no eyes, splitting into the jaw; ear flaps at the back
  const LEN = 0.46, m = maw({ len: LEN, width: 0.26, seed, bone: BONE, boneMat: LISTENER.skin, teeth: 16 });
  const head = m.head; root.add(head);
  const domeG = skull(17, [[-0.1, 0.07, 0.07, 0.05], [0, 0.128, 0.125, 0.045], [0.1, 0.142, 0.142, 0.036], [0.2, 0.13, 0.13, 0.034], [0.3, 0.108, 0.1, 0.033], [0.4, 0.078, 0.066, 0.03], [0.5, 0.048, 0.03, 0.026]], (o, k, near) => {
    const grown = near(0.072, 0.075, 0.31, 0.034), lid = near(0.072, 0.075, 0.325, 0.015);   // where eyes should be: skin grown over two hollows
    o.x += k * mirrored(o.x) * (-0.016 * grown + 0.016 * near(0.11, 0.02, 0.27, 0.04) - 0.02 * near(0.1, 0.0, 0.37, 0.035)); o.y += -0.012 * grown + 0.01 * near(0.066, 0.108, 0.3, 0.03); o.z += -0.024 * grown + 0.013 * lid;
    if (o.y > 0) {   // deep folds over the crown, and a groove down the middle
      const f = Math.sin(o.z * 62 + 7 * o.x * o.x * 40 + 1.6 * lump(o.x * 20, 0, o.z * 14, seed)); o.y += (0.0065 * f - 0.014 * bell(o.x * o.x, 0.014)) * clamp(o.y * 12, 0, 1) * (o.z > 0.02 ? 1 : 0.4);
    }
  });
  const dome = new THREE.Mesh(paint(domeG, (x, y, z) => {
    const a = Math.abs(x), hole = bell((a - 0.072) ** 2 + (y - 0.07) ** 2 + (z - 0.3) ** 2, 0.032), raw = clamp((0.01 - y) * 40, 0, 1) * clamp((z - 0.06) * 6, 0, 1);
    const k = (0.8 + 0.32 * lump(x * 30, y * 30, z * 22, seed + 3)) * (1 - 0.62 * hole) * (1 - 0.45 * bell(x * x, 0.012) * (y > 0.02 ? 1 : 0));
    return [lerp(0.43, 0.13, raw) * k, lerp(0.39, 0.05, raw) * k, lerp(0.34, 0.045, raw) * k];
  }), LISTENER.skin);
  dome.name = 'skull'; head.add(dome);
  // two wet slits close together on top of the snout near its tip, sunk in the skin along its slope; they widen when
  // it smells. Nothing on this head may read as a pair of eyes, or sit on its nose like a ball
  const nostrils = [-1, 1].map((s) => { const n = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), MOUTH.throat); n.name = 'nostril'; n.position.set(s * 0.009, 0.0185, 0.462); n.scale.set(0.16, 1.15, 0.5); n.rotation.set(-1.07, 0, s * 0.2); head.add(n); return n; });
  const fanGeo = earFan(0.3, C, seed + 9);
  const fans = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.118, 0.055, 0.035); head.add(pivot);
    const fan = new THREE.Mesh(fanGeo, LISTENER.skin); fan.name = 'fan'; fan.scale.x = s; pivot.add(fan);
    return { s, pivot, open: 0.3, to: 0.3, aim: 0, hold: Math.random() };
  });
  const neck = [0, 1, 2, 3].map((i) => { const n = new THREE.Mesh(limbGeo(0.075 - i * 0.008, 0.067 - i * 0.008, 6, C, seed + 20 + i), LISTENER.skin); root.add(n); return n; });
  const knuckles = new THREE.InstancedMesh(jitterStone(0.045, 0xa8987e, seed + 9), LISTENER.skin, 7); root.add(knuckles);
  const base = new THREE.Vector3(0, 0.98, -1.0), rest = new THREE.Vector3(0, 0.55, -1.95);
  const rig = headRig({ root, head, jaw: m.jaw, flex: m.flex, neck, knuckles, base, rest, reach: 1.55, gap: 1.25, len: LEN + 0.04, seed, down: 0.4, cock: 0.7 });   // snout tip ~0.8 m from your eye; it turns an ear to you
  // four limbs: shoulder -> elbow high above the back -> long hand flat on the floor
  const limbs = [[-1, -0.78, -1.45, 1.05], [1, -0.78, -1.45, 1.05], [-1, 0.82, 1.3, 0.95], [1, 0.82, 1.3, 0.95]].map(([s, z, fz, fx], i) => {
    const upper = new THREE.Mesh(limbGeo(0.07, 0.045, 6, C, seed + i), LISTENER.skin), fore = new THREE.Mesh(limbGeo(0.045, 0.026, 5, C, seed + i + 9), LISTENER.skin);
    const hand = new THREE.Group(); hand.name = 'foot';
    for (const a of [-0.6, -0.2, 0.2, 0.6]) { const f = new THREE.Mesh(grime(new THREE.ConeGeometry(0.017, 0.36, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.17), 0x7d6e5c, { seed }), LISTENER.skin); f.rotation.y = a; hand.add(f); }
    const joint = new THREE.Mesh(jitterStone(0.05, BONE, seed + i), LISTENER.skin);
    root.add(upper, fore, hand, joint);
    return { s, z, fz, fx, i, upper, fore, hand, joint, sh: new THREE.Vector3(s * 0.2, 1.0, z), foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, planted: false };
  });
  const drool = new Drool(m, seed); g.userData.drool = drool.mesh;
  Object.defineProperty(g.userData, 'onDrip', { set: (f) => { drool.onDrip = f; } });
  register('blind', g, [LISTENER.skin]);
  const st = { tq: -1, low: 0, lastPos: new THREE.Vector3(), speed: 0, shudder: 0, e: null };
  const under = (x, z) => floorOf(st.e, x, z, unit(st.e.reach) > 0.3 ? -1e3 : st.e.pos.y);
  const elbow = new THREE.Vector3(), home = new THREE.Vector3(), local = new THREE.Vector3();

  g.userData.pose = (e, dt, ctx) => {
    const chase = e.state === 'chase', sniff = e.state === 'sniff' && e.close, sus = e.hears || e.state === 'investigate' || e.state === 'search';
    // ---- feet: planted in the world, they jump to a new hold when the body has moved on (a scuttle)
    g.updateWorldMatrix(true, false);
    st.speed = st.lastPos.distanceTo(e.pos) / Math.max(dt, 1e-3); st.lastPos.copy(e.pos);
    let lifted = limbs.filter((L) => L.t < 1).length;
    const fall = e.fall || 0, howl = unit(e.howl), fury = unit(e.fury), groping = unit(e.reach), floorY = g.position.y;
    if (fall > 0) {   // nothing under it: it claws at the edge for a moment, then every limb is flung about
      const claw = clamp(1 - fall / 0.6, 0, 1), a = ctx.t * 14;
      root.updateWorldMatrix(true, false);
      for (const L of limbs) {
        v1.set(L.s * (0.75 + 0.35 * Math.sin(a * 0.7 + L.i * 2.1)), 1.0 + 0.95 * Math.sin(a * 0.9 + L.i * 1.7), L.z * 1.5 + 0.5 * Math.cos(a * 0.8 + L.i));
        v1.lerp(v2.set(L.s * 0.5, 1.35 + 0.25 * Math.sin(a * 2.4 + L.i * 2), L.z < 0 ? 0.5 : 1.2), claw);
        L.foot.copy(root.localToWorld(v1)); L.planted = false; L.t = 1;
      }
    } else for (const L of limbs) {
      if (groping > 0.05 && L.i === (seed % 2)) {   // one long arm out over the edge, feeling for what made the sound
        home.set(L.s * (0.3 + 0.45 * Math.sin(ctx.t * 2.7)), 0.15 - 0.75 * groping + 0.25 * Math.sin(ctx.t * 4.1), -2.5).applyMatrix4(g.matrixWorld);
        L.foot.lerp(home, Math.min(1, dt * 7)); L.t = 1; continue;
      }
      home.set(L.s * L.fx, 0.02, L.fz - (st.speed > 0.5 ? 0.3 : 0)).applyMatrix4(g.matrixWorld);
      // nothing to stand on out there: the hand is set down nearer the body, where the floor still is
      for (let k = 0; k < 3 && floorOf(e, home.x, home.z, floorY) < floorY - 0.4; k++) { home.x = lerp(home.x, g.position.x, 0.3); home.z = lerp(home.z, g.position.z, 0.3); }
      if (!L.planted || ctx.face) { L.foot.copy(home); L.planted = true; }
      if (L.t >= 1 && L.foot.distanceTo(home) > (chase ? 0.85 : 0.55) && lifted < 2 && ((L.i + Math.floor(ctx.t * 4)) % 2 === 0 || chase)) {
        L.from.copy(L.foot); L.to.copy(home).addScaledVector(v1.subVectors(home, L.foot).setY(0).normalize(), 0.3); L.t = 0; lifted++;
      }
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / (chase ? 0.1 : 0.17));
        L.foot.lerpVectors(L.from, L.to, L.t); L.foot.y = floorY + 0.02 + Math.sin(L.t * Math.PI) * (chase ? 0.45 : 0.35);
      }
    }
    v1.subVectors(ctx.player, e.pos);
    const d = v1.length();
    for (const F of fans) {   // ears: each opens and shuts on its own; both spread wide at you when it listens; flat back in a charge
      if (chase || fury > 0.5) F.to = 0;
      else if (sus || sniff || howl > 0.3 || ctx.face) F.to = 1;
      else if ((F.hold -= dt) <= 0) { F.hold = 0.4 + Math.random() * 1.6; F.to = 0.15 + Math.random() * 0.6; }
      F.open += (F.to - F.open) * Math.min(1, dt * (F.to > F.open ? 14 : 5));
    }
    st.low += ((chase ? 0.15 : sniff ? 0.05 : sus ? 0.25 : 0) - st.low) * Math.min(1, dt * 4);
    // at rest it hangs open, dripping, with now and then a slow gape
    let jawOpen = chase ? 1.1 + 0.2 * Math.sin(ctx.t * 17) : sniff ? 0.65 + 0.25 * Math.sin(ctx.t * 0.8) : sus ? 0.45 : 0.4 + 0.08 * Math.sin(ctx.t * 1.9) + 0.45 * Math.max(0, Math.sin(ctx.t * 0.43 + seed)) ** 6;
    jawOpen = fall > 0 ? 1.25 : lerp(rage(jawOpen, fury, ctx.t, seed), 1.3 + 0.1 * Math.sin(ctx.t * 29), Math.max(howl, groping * 0.35));
    const sway = (sus ? Math.sin(ctx.t * 2.4) * 0.35 : Math.sin(ctx.t * 0.8 + seed) * 0.28);
    const { st: hs, apply } = rig(e, ctx, dt, sniff ? 'sniff' : chase ? 'alert' : 'idle', jawOpen, sway, chase ? clamp((5 - d) / 2.5, 0, 1) : 0);
    if (fall > 0) { hs.hp.x = base.x + 0.5 * Math.sin(ctx.t * 11); hs.hp.y = base.y + 0.45 + 0.5 * Math.sin(ctx.t * 8.3); hs.hp.z = base.z - 0.75; hs.look.set(hs.hp.x * 3, hs.hp.y + 1.2, hs.hp.z - 1); }   // the neck whips
    st.e = e; drool.update(dt, d < 18 && g.visible && fall <= 0, clamp(hs.jaw, 0, 1), Math.max(sniff ? 1 : chase ? 0.8 : 0.45, fury, howl, groping), under);
    // ---- the drawn pose, in 12 fps steps
    const tq = Math.floor(ctx.t * 12);
    if (tq === st.tq && !ctx.face) return;
    st.tq = tq;
    if (Math.random() < (sniff ? 0.03 : 0.008) + 0.07 * fury) st.shudder = 4;
    const shake = st.shudder-- > 0 ? (Math.random() - 0.5) * 0.08 : 0;
    const breathe = Math.sin(ctx.t * (sus || sniff ? 4.5 : 2 + 5 * fury)) * (0.025 + 0.02 * fury) + 0.05 * howl;
    root.position.set(0, (-st.low * (1 - howl) + breathe) - 0.12 * groping, -0.3 * groping); root.rotation.set((chase ? 0.1 : 0) + 0.3 * howl - 0.24 * groping, 0, shake);
    if (fall > 0) { const k = clamp(fall / 0.6, 0, 1); root.position.set(0, 0, -0.5 * k); root.rotation.set(-0.35 * k - Math.max(0, fall - 0.35) * 1.5, 0, 0.5 * k * Math.sin(fall * 2.3 + seed) + shake); }
    torso.scale.set(1 + breathe * 1.5, 1 + breathe * 2.5, 1);
    const flare = sniff || sus ? 1 + 0.9 * Math.max(0, Math.sin(ctx.t * 7.5)) ** 4 : 1;
    for (const n of nostrils) n.scale.x = 0.16 * flare;
    tail.rotation.y = Math.sin(ctx.t * 1.3 + seed) * 0.3; tail.rotation.x = -st.low * 0.3;
    if (ctx.face) { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); }
    apply();
    g.updateWorldMatrix(true, true);
    // each ear turns its face to you as far as it opens, from lying back along the neck
    v1.copy(ctx.eye); head.worldToLocal(v1); const toEar = clamp(Math.atan2(v1.x, v1.z), -1.3, 1.3);
    for (const F of fans) {
      F.aim += (lerp(toEar, F.s * 0.55, howl) - F.aim) * 0.5;
      F.pivot.rotation.set(0, lerp(F.s * 1.35, F.s * 0.5 + F.aim * 0.6, F.open), F.s * (lerp(-0.5, 0, Math.min(1, F.open * 3)) + 0.2 * howl) + Math.sin(ctx.t * 9 + F.s) * (0.03 + 0.05 * howl));
    }
    m4.copy(root.matrixWorld).invert();
    for (const L of limbs) {
      local.copy(L.foot).applyMatrix4(m4);
      const front = L.z < 0;
      elbow.addVectors(L.sh, local).multiplyScalar(0.5).add(v1.set(L.s * 0.3, ((front ? 0.85 : 0.65) - st.low * 0.5) * (fall > 0 ? 0.3 : groping > 0.3 && L.i === seed % 2 ? 0.35 : 1), front ? -0.1 : 0.15));
      span(L.upper, L.sh, elbow); span(L.fore, elbow, local); L.joint.position.copy(elbow);
      L.hand.position.copy(local); L.hand.rotation.y = L.s * 0.5 + (front ? 0 : Math.PI);
    }
  };
  return g;
}
