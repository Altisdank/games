// The street of the drowned city, walked on foot from the stalled skiff to the pillar of light: lamp posts, trams,
// house fronts, wrecks, rubble, the pale broken lip of the fissure, and one thing that does not want to be seen.
// All of it is drawn in a handful of calls: everything that stands still is merged by stretch of street, in one material.
// Nothing here casts a shadow: the sun is out down here (world.js), and its map is never drawn.
import * as THREE from 'three';
import { clamp, fbm, mulberry, sstep } from './util.js';
import { patchLook, flames } from './look.js';
import { grabHand } from './creatures.js';
import { settings } from './settings.js';

// ---------------------------------------------------------------- the way through
// The road runs straight to where the bridge was, then bends toward the pillar. Those who walk straight at the marker
// take the other line. Both are kept clear.
export const ROAD = { x: -14.8, bend: -1016, k: 0.4157, half: 4.3 };
export const roadX = (z) => ROAD.x + ROAD.k * Math.min(0, z - ROAD.bend);
const FROM = [-14.5, -920], TO = [-43.66, -1085];
export const markerX = (z) => FROM[0] + (TO[0] - FROM[0]) * clamp((z - FROM[1]) / (TO[1] - FROM[1]), 0, 1);
// Metres from the nearer of the two lines.
export const lane = (x, z) => Math.min(Math.abs(x - roadX(z)) * (z < ROAD.bend ? 0.923 : 1), Math.abs(x - markerX(z)) * 0.985);

// The floor, painted in the terrain's own shader: flagstones, a road of setts with tram rails, kerbs and worn lines,
// cracks, and silt over it all. World metres; nothing outside the cavern is touched.
export const CITY_FLOOR = /* glsl */`
  {
    vec2 cp = vWPos.xz; vec2 cwv = fwidth(cp); float cw = max(cwv.x, cwv.y);
    vec3 cN = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
    float cOn = smoothstep(-872.0, -892.0, cp.y) * smoothstep(-1165.0, -1135.0, cp.y) * smoothstep(-128.0, -136.0, vWPos.y);
    if (cOn > 0.0) {
      vec3 base = diffuseColor.rgb;
      float rx = cp.x - (${ROAD.x.toFixed(3)} + ${ROAD.k.toFixed(4)} * min(0.0, cp.y - (${ROAD.bend.toFixed(1)})));
      float ax = abs(rx), near = 1.0 - smoothstep(0.12, 0.5, cw), road = 1.0 - step(${ROAD.half.toFixed(2)}, ax);
      float n1 = lkNoise(vec3(cp * 0.23, 1.0)), n2 = lkNoise(vec3(cp * 0.9, 4.0)), n3 = lkNoise(vec3(cp * 5.0, 2.0));
      vec2 size = road > 0.5 ? vec2(0.62, 0.4) : vec2(1.9, 1.3), q = vec2(road > 0.5 ? rx : cp.x, cp.y) / size;
      q.x += 0.5 * mod(floor(q.y), 2.0) + 0.16 * (n2 - 0.5); q.y += 0.12 * (n3 - 0.5);
      vec2 id = floor(q), f = fract(q); float e = min(min(f.x, 1.0 - f.x) * size.x, min(f.y, 1.0 - f.y) * size.y);
      float h1 = lkHash(vec3(id, 1.0 + road)), h2 = lkHash(vec3(id, 5.0));
      float joint = (1.0 - smoothstep(0.018, 0.045 + cw, e)) * near;
      vec3 stone = base * mix(1.0, 0.62 + 0.85 * h1, near) * mix(1.3, 1.05, road) * (0.85 + 0.3 * n3);
      stone *= 1.0 - 0.72 * joint;
      vec3 bone = vec3(0.52, 0.47, 0.36), iron = vec3(0.028, 0.026, 0.027);
      // the kerb, the worn lines between the lanes, the rails in their grooves
      float worn = smoothstep(0.3, 0.55, n2 + 0.3 * (n3 - 0.5));
      stone = mix(stone, bone * (0.45 + 0.3 * h2), (1.0 - smoothstep(0.17, 0.19 + cw, abs(ax - 4.45))) * 0.85);
      stone = mix(stone, bone * 0.8, (1.0 - smoothstep(0.09, 0.1 + cw, abs(ax - 2.5))) * step(fract(cp.y / 3.4), 0.55) * worn * 0.8);
      float rail = abs(ax - 0.72);
      stone = mix(stone, iron, (1.0 - smoothstep(0.09, 0.1 + cw, rail)) * 0.9);
      stone = mix(stone, vec3(0.23, 0.19, 0.15), (1.0 - smoothstep(0.03, 0.035 + cw, rail)) * 0.9);
      // silt: rippled, thick against the kerbs, thin where feet and wheels once went
      float silt = smoothstep(0.44, 0.6, n1 * 0.62 + n2 * 0.38 + 0.13 * smoothstep(1.6, 0.2, abs(ax - 4.9)) - 0.09 * road + 0.12 * step(0.9, h2) * near);
      float ripple = sin((cp.y + cp.x * 0.35) * 9.0 + n2 * 7.0) * near;
      vec3 c = mix(stone, base * vec3(1.75, 1.55, 1.25) * (1.0 + 0.13 * ripple + 0.2 * (n3 - 0.5)), silt * 0.92);
      float edge = 4.0 * silt * (1.0 - silt); c *= 1.0 - 0.28 * edge * near;
      // cracks run through paving and silt alike, wider toward the fissure
      float fd = abs(cp.y - (-1000.0 + 6.0 * sin(cp.x * 0.05))), torn = smoothstep(34.0, 10.0, fd);
      float k1 = abs(lkNoise(vec3(cp * 0.42, 9.0)) + 0.16 * (n2 - 0.5) + 0.05 * (n3 - 0.5) - 0.5);
      float k2 = abs(lkNoise(vec3(cp * 1.15, 13.0)) + 0.1 * (n3 - 0.5) - 0.5);
      c *= 1.0 - 0.85 * (1.0 - smoothstep(0.004 + 0.014 * torn, 0.014 + 0.02 * torn + cw * 0.3, k1)) * near;
      c *= 1.0 - 0.6 * (1.0 - smoothstep(0.004, 0.02 + cw * 0.6, k2)) * near * (0.25 + 0.75 * torn);
      // at the fissure the paving is broken pale, and the gap swallows the light
      float lip = smoothstep(12.5, 9.6, fd + 2.4 * (n2 - 0.5)) * smoothstep(6.6, 7.6, fd);
      c = mix(c, bone * (0.6 + 0.6 * h1) * (1.0 - 0.6 * joint), lip * 0.75);
      c *= mix(0.12, 1.0, smoothstep(6.2, 8.0, fd));
      diffuseColor.rgb = mix(base, c, cOn * mix(smoothstep(0.75, 0.9, cN.y), 1.0, 1.0 - smoothstep(6.5, 9.0, fd)));
    }
  }`;

// ---------------------------------------------------------------- a heap of shapes, one mesh for each stretch of street
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
const pose = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(p4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4.set(1, 1, 1));
const COL = { iron: 0x2c2b2c, rust: 0x5e3222, plate: 0x3f4d47, bone: 0xd8ccb0, wood: 0x6f6250, pale: 0xa89c86, stone: 0x857a6a, dark: 0x4c4640, silt: 0x6e6455, black: 0x080706, oxide: 0x6b2c22, brass: 0x8a6a3a, lip: 0xfff4d8 };

class Heap {
  constructor(rnd) { this.rnd = rnd; this.runs = new Map(); this.frame = new THREE.Matrix4(); this.key = 0; this.c = new THREE.Color(); }
  // Everything added until the next call stands in this frame, and belongs to the stretch its origin lies in.
  at(x, y, z, yaw = 0, rx = 0, rz = 0) { this.frame.copy(pose(x, y, z, rx, yaw, rz)); this.key = Math.floor(-z / 48); return this; }
  // jag: how far each corner is knocked off its place. low: soot toward the foot of the shape.
  add(geo, m, color, { jag = 0, low = 0.35 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, run = this.runs.get(this.key) || this.runs.set(this.key, { pos: [], col: [] }).get(this.key);
    geo.computeBoundingBox(); const b = geo.boundingBox, tall = b.max.y - b.min.y || 1, seed = this.rnd() * 90, tone = 0.86 + this.rnd() * 0.28;
    m4.multiplyMatrices(this.frame, m); this.c.setHex(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const h = (v.y - b.min.y) / tall;
      if (jag) { const a = Math.round(v.x * 50) * 1.7 + seed, o = Math.round(v.y * 50) * 2.3, k = Math.round(v.z * 50) * 3.1; v.x += Math.sin(a + o + k) * jag; v.y += Math.sin(a * 1.9 + k) * jag * 0.7; v.z += Math.sin(o * 1.3 + k * 1.7 + a) * jag; }
      v.applyMatrix4(m4); run.pos.push(v.x, v.y, v.z);
      const t = tone * (1 - low * (1 - h)) * (0.72 + 0.56 * fbm(v.x * 1.9 + v.y * 1.3, v.z * 1.9 - v.y));
      run.col.push(this.c.r * t, this.c.g * t, this.c.b * t);
    }
    return this;
  }
  box(w, h, d, x, y, z, color, opt = {}) { return this.add(new THREE.BoxGeometry(w, h, d), pose(x, y, z, opt.rx, opt.ry, opt.rz), color, opt); }
  rod(r0, r1, h, x, y, z, color, opt = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, opt.n || 7), pose(x, y, z, opt.rx, opt.ry, opt.rz), color, opt); }
  meshes(mat) {
    return [...this.runs.values()].map(({ pos, col }) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return new THREE.Mesh(g, mat);
    });
  }
}

// ---------------------------------------------------------------- the city
// ground(x, z): the floor. fissureZ(x): the middle of the gap. ruins: the towers. keep: [x, z, r] places that must stay open.
// solid({...}): a box that stops you, with a walkable top where top is given.
export function buildCity(scene, { ground, fissureZ, walkable, ruins, stone, keep, colliders, platforms, mobile }) {
  const rnd = mulberry(913), H = new Heap(rnd), fires = [];
  const group = new THREE.Group(); scene.add(group);
  const mat = patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 }), { tri: { side: stone, scale: 0.3 } });
  const gap = (x, z) => Math.abs(z - fissureZ(x));
  // Boxes given in the frame of the thing (x across, z along), as squares of at most a metre and a half along its length,
  // so what stands askew still stops you where it is seen.
  const solid = (ox, oz, yaw, x, z, w, d, h, { top = false, from = 0 } = {}) => {
    const s = Math.sin(yaw), c = Math.cos(yaw), n = Math.max(1, Math.ceil(d / 1.5)), m = Math.max(1, Math.ceil(w / 1.5));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const lz = z - d / 2 + (i + 0.5) * d / n, lx = x - w / 2 + (j + 0.5) * w / m, hw = w / m / 2, hd = d / n / 2;
      const cx = ox + lx * c + lz * s, cz = oz - lx * s + lz * c, ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd, y = ground(ox, oz);
      colliders.push({ minX: cx - ex, maxX: cx + ex, minY: y - 1 + from, maxY: y + h, minZ: cz - ez, maxZ: cz + ez, on: true });
      if (top) platforms.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, top: y + h });
    }
  };

  // A street lamp a man could reach up to: plinth, fluted post, a bracket over the road and the lantern hanging from it.
  const lamp = (x, z, side, { fallen = false, yaw = 0 } = {}) => {
    const y = ground(x, z), T = 3.5; H.at(x, y, z, yaw);
    if (fallen) H.frame.multiply(pose(0, 0.16, 0, 0, 0, side * -1.5));
    else { H.frame.multiply(pose(0, 0, 0, (rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.07)); solid(x, z, 0, 0, 0, 0.42, 0.42, 3.6); fires.push({ x: x + side * 0.72, y: y + 3.1, z, s: 0.52 }); }
    if (!fallen) H.rod(0.34, 0.24, 0.5, 0, 0.12, 0, COL.dark, { n: 8 });
    H.rod(0.13, 0.1, 0.5, 0, 0.55, 0, COL.iron, { n: 8 }).rod(0.075, 0.05, T - 0.6, 0, 0.7 + (T - 0.6) / 2, 0, COL.iron, { n: 8, low: 0.1 });
    for (const h of [0.82, 1.9, T - 0.25]) H.rod(0.11, 0.11, 0.07, 0, h, 0, COL.brass, { n: 8 });
    H.box(0.95, 0.05, 0.05, side * 0.42, T, 0, COL.iron).box(0.62, 0.035, 0.035, side * 0.3, T - 0.24, 0, COL.iron, { rz: side * 0.72 }).rod(0.05, 0.005, 0.3, 0, T + 0.18, 0, COL.brass, { n: 6 });
    const lx = side * 0.72, ly = T - 0.62;   // the lantern: roof, floor, four bars
    H.rod(0.03, 0.03, 0.2, lx, T - 0.1, 0, COL.iron, { n: 5 }).add(new THREE.ConeGeometry(0.27, 0.2, 4, 1), pose(lx, ly + 0.4, 0, 0, Math.PI / 4), COL.plate).box(0.3, 0.05, 0.3, lx, ly - 0.02, 0, COL.iron);
    for (const a of [-1, 1]) for (const b of [-1, 1]) H.box(0.025, 0.34, 0.025, lx + a * 0.14, ly + 0.16, b * 0.14, COL.iron);
  };

  // A tram, left where the water found it. Returns its frame, for what lies on the roof.
  const tram = (x, z, yaw, { tilt = 0, sink = 0.35, nose = 0, L = 8.4 } = {}) => {
    const y = ground(x, z) - sink; H.at(x, y, z, yaw, nose, tilt); const W = 2.3, f = H.frame.clone();
    H.box(W - 0.3, 0.5, L - 0.5, 0, 0.45, 0, COL.iron).box(W, 0.16, L, 0, 0.78, 0, COL.rust);
    for (const s of [-1, 1]) {
      H.box(0.08, 0.85, L, s * (W / 2 - 0.04), 1.25, 0, COL.plate).box(0.11, 0.1, L, s * (W / 2 - 0.03), 1.7, 0, COL.brass).box(0.1, 0.3, L, s * (W / 2 - 0.04), 2.62, 0, COL.plate);
      for (let i = 0; i <= 7; i++) if (i % 7 === 0 || rnd() > 0.12) H.box(0.09, 0.85, i % 7 ? 0.1 : 0.2, s * (W / 2 - 0.05), 2.1, -L / 2 + 0.1 + i * (L - 0.2) / 7, COL.oxide);
      for (let i = 0; i < 4; i++) H.box(0.85, 0.08, 0.42, s * 0.55, 1.2, -L / 2 + 1.5 + i * 1.7, COL.wood, { rz: (rnd() - 0.5) * 0.3 }).box(0.85, 0.5, 0.06, s * 0.55, 1.45, -L / 2 + 1.75 + i * 1.7, COL.wood);
      for (const w of [-L * 0.3, L * 0.3]) H.rod(0.42, 0.42, 0.14, s * 0.85, 0.36, w, COL.rust, { n: 10, rz: Math.PI / 2 });
    }
    for (const e of [-1, 1]) {   // the ends: a panel, two windows, a dead lamp, a bumper
      H.box(W, 0.95, 0.09, 0, 1.3, e * (L / 2), COL.plate).box(W, 0.32, 0.1, 0, 2.61, e * (L / 2), COL.plate).box(0.1, 0.8, 0.1, 0, 2.1, e * (L / 2), COL.oxide);
      H.rod(0.17, 0.17, 0.1, 0, 1.35, e * (L / 2 + 0.07), COL.brass, { n: 10, rx: Math.PI / 2 }).rod(0.13, 0.13, 0.03, 0, 1.35, e * (L / 2 + 0.13), COL.black, { n: 10, rx: Math.PI / 2 }).box(1.7, 0.16, 0.22, 0, 0.72, e * (L / 2 + 0.12), COL.iron);
    }
    H.box(W + 0.26, 0.12, L + 0.4, 0, 2.84, 0, COL.dark).box(W - 0.8, 0.26, L - 1.8, 0, 3.02, 0, COL.plate);
    solid(x, z, yaw, 0, 0, W, L, 2.9 - sink, { top: true });
    return f;
  };

  // What is left of a house front: a wall with a door to walk through (or a dark one) and windows, broken off above.
  const front = (x, z, yaw, { L = 7, door = 0, open = true, h = 3.4 } = {}) => {
    const y = ground(x, z) - 0.25; H.at(x, y, z, yaw); const D = 0.55, DW = 1.5, DH = 2.35;
    const run = (a, b, y0, y1) => {   // courses of blocks from a to b
      const n = Math.max(1, Math.round((b - a) / 0.95)), w = (b - a) / n;
      for (let i = 0; i < n; i++) { const t = y1 - rnd() * 0.16; H.box(D, t - y0, w * 1.02, 0, (t + y0) / 2, a + (i + 0.5) * w, rnd() < 0.2 ? COL.dark : COL.stone, { jag: 0.03, low: 0.3 }); }
    };
    const tops = (p) => h * (0.5 + 0.75 * fbm(p * 0.55 + x, z * 0.3)), edge = L / 2, da = door - DW / 2, db = door + DW / 2;
    for (const [a, b] of [[-edge, da], [db, edge]]) {
      if (b - a < 0.4) continue;
      const mid = (a + b) / 2, wide = b - a > 2.2;
      if (!wide) { run(a, b, 0, Math.max(1, tops(mid))); continue; }
      const wa = mid - 0.55, wb = mid + 0.55;   // a window: sill, sides, lintel
      run(a, wa, 0, Math.max(2.3, tops(a))); run(wb, b, 0, Math.max(1.5, tops(b))); run(wa, wb, 0, 1.05);
      H.box(D + 0.22, 0.13, 1.4, 0, 1.12, mid, COL.pale, { jag: 0.02 }); if (rnd() < 0.7) H.box(D + 0.12, 0.3, 1.5, 0, 2.42, mid, COL.pale, { jag: 0.03, rx: (rnd() - 0.5) * 0.14 });
    }
    for (const s of [da, db]) H.box(D + 0.2, DH, 0.24, 0, DH / 2, s, COL.pale, { jag: 0.015 }).box(D + 0.28, 0.16, 0.34, 0, DH, s, COL.pale);   // the door frame
    H.box(D + 0.24, 0.36, DW + 0.5, 0, DH + 0.24, door, COL.pale, { jag: 0.03 }).box(D + 0.9, 0.3, DW + 0.4, 0, 0.17, door, COL.pale, { jag: 0.02 });
    solid(x, z, yaw, 0, (da - 0.1 - edge) / 2, D, da + 0.1 + edge - 0.2, h); solid(x, z, yaw, 0, (db + edge) / 2, D, edge - db, h);
    if (!open) { H.box(0.1, DH, DW, -0.1, DH / 2, door, COL.wood, { low: 0.5 }).box(0.13, 0.12, DW, -0.08, 1.6, door, COL.iron); solid(x, z, yaw, 0, door, D, DW, h); }
  };

  // Bones of a ship: keel, ribs, a stem that still points somewhere.
  const bones = (x, z, yaw, { L = 13, R = 2.5, tilt = 0.1 } = {}) => {
    const y = ground(x, z) - 0.35; H.at(x, y, z, yaw, 0, tilt); const n = Math.round(L / 1.35);
    H.box(0.34, 0.5, L, 0, 0.32, 0, COL.wood, { jag: 0.03 });
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = (i + 0.5) / n, zz = (t - 0.5) * L, r = R * Math.sqrt(Math.max(0.12, 1 - (2 * t - 1) ** 4)) * (t > 0.8 ? 0.78 : 1), whole = 0.45 + 0.55 * rnd();
      const pts = []; for (let k = 0; k <= 6; k++) { const a = k / 6 * whole * 1.75; pts.push(new THREE.Vector3(s * r * Math.sin(Math.min(a, 1.6)) * (1 + 0.04 * k), 0.25 + r * 0.95 * (1 - Math.cos(a)), zz + (rnd() - 0.5) * 0.06)); }
      H.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, 0.085 + rnd() * 0.03, 5), pose(0, 0, 0), rnd() < 0.25 ? COL.wood : COL.pale, { low: 0.45, jag: 0.012 });
    }
    const stem = [0, 1, 2, 3, 4].map((k) => new THREE.Vector3(0, 0.2 + k * k * 0.27, -L / 2 - 0.15 * k - 0.5 * Math.sin(k * 0.6)));
    H.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stem), 10, 0.19, 6), pose(0, 0, 0), COL.wood, { jag: 0.02 });
    for (let i = 0; i < 5; i++) H.box(0.06, 0.24, 2 + rnd() * 2.4, (rnd() < 0.5 ? -1 : 1) * R * (0.86 + rnd() * 0.1), 0.9 + rnd() * 1.5, (rnd() - 0.5) * L * 0.5, COL.wood, { rx: (rnd() - 0.5) * 0.16, jag: 0.01 });
    solid(x, z, yaw, 0, 0, R * 1.5, L, 1.9);
  };

  // A skiff like his own, that came down hard.
  const wreck = (x, z, yaw) => {
    const y = ground(x, z); H.at(x, y + 0.35, z, yaw, 0.2, 0.32);
    const prof = [[0.05, -2.9], [0.5, -2.5], [0.95, -1.5], [1.15, -0.2], [1.0, 1.0], [0.62, 1.9], [0.45, 2.2]].map(([r, h]) => new THREE.Vector2(r, h));
    const hull = new THREE.LatheGeometry(prof, 12, 0.5, Math.PI * 1.72).rotateX(Math.PI / 2); hull.scale(1, 0.62, 1);
    H.add(hull, pose(0, 0.3, 0), COL.bone, { jag: 0.05, low: 0.5 }).box(0.9, 0.5, 1.2, 0, 0.35, 0.1, COL.black);
    for (const s of [-1, 1]) H.box(1.9, 0.12, 0.3, s * 1.5, s < 0 ? 0.35 : 0.1, 0.6, COL.iron, { rz: s * -0.24, ry: s * 0.3 }).rod(0.34, 0.27, 1.5, s * 2.4, s < 0 ? 0.65 : -0.15, 0.9, COL.dark, { rx: Math.PI / 2 + 0.2 * s, n: 9 }).rod(0.38, 0.38, 0.12, s * 2.4, s < 0 ? 0.75 : -0.05, 0.3, COL.brass, { rx: Math.PI / 2 + 0.2 * s, n: 9 });
    solid(x, z, yaw, 0, 0, 3.4, 4.6, 1.3);
  };

  // Columns in drums, one length lying as it fell.
  const column = (x, z, yaw, n = 4) => {
    const y = ground(x, z); H.at(x, y, z, yaw);
    H.rod(0.62, 0.55, 0.9, 0, 0.3, 0, COL.pale, { n: 11, jag: 0.02 }).box(1.5, 0.3, 1.5, 0, 0.02, 0, COL.stone, { jag: 0.03 });
    solid(x, z, yaw, 0, 0, 1.1, 1.1, 0.8, { top: true });
    for (let i = 0; i < n; i++) H.rod(0.5, 0.48, 1.05, (rnd() - 0.5) * 0.35, 0.36, 1.5 + i * 1.25, COL.pale, { n: 11, rx: Math.PI / 2, ry: (rnd() - 0.5) * 0.3, jag: 0.025 });
    solid(x, z, yaw, 0, 1 + n * 0.62, 1, n * 1.25, 0.85, { top: true });
  };
  const slab = (x, z, yaw, tilt, w = 2.4, d = 1.8) => {
    const y = ground(x, z); H.at(x, y, z, yaw, tilt, tilt * 0.4).box(w, 0.32, d, 0, Math.abs(Math.sin(tilt)) * d * 0.36, 0, COL.stone, { jag: 0.09 });
    if (Math.abs(tilt) > 0.15) solid(x, z, yaw, 0, 0, w * 0.86, d * 0.8, 0.25 + Math.abs(Math.sin(tilt)) * d * 0.7, { top: true });
  };
  const cart = (x, z, yaw) => {
    const y = ground(x, z); H.at(x, y, z, yaw, 0.26, 0.1).box(1.1, 0.08, 1.7, 0, 0.62, 0, COL.wood, { jag: 0.01 });
    for (const s of [-1, 1]) {
      H.box(0.06, 0.34, 1.7, s * 0.55, 0.8, 0, COL.wood).box(0.05, 0.06, 1.5, s * 0.4, 0.56, 1.5, COL.wood).add(new THREE.TorusGeometry(0.46, 0.045, 5, 14), pose(s * 0.68, 0.48, 0, 0, Math.PI / 2), COL.iron);
      for (let k = 0; k < 3; k++) H.box(0.03, 0.86, 0.05, s * 0.68, 0.48, 0, COL.wood, { rx: k * Math.PI / 3 });
    }
    for (let i = 0; i < 3; i++) H.box(0.42, 0.36, 0.42, (rnd() - 0.5) * 0.5, 0.86 + i * 0.05, (i - 1) * 0.48, i ? COL.wood : COL.rust, { ry: rnd(), jag: 0.02 });
    solid(x, z, yaw, 0, 0, 1.3, 1.8, 1.05);
  };
  const bench = (x, z, yaw) => { const y = ground(x, z); H.at(x, y, z, yaw, 0, 0.05); for (const s of [-1, 1]) H.box(0.5, 0.45, 0.12, 0, 0.2, s * 0.75, COL.iron).box(0.08, 0.5, 0.1, -0.24, 0.65, s * 0.75, COL.iron, { rz: 0.2 }); for (let i = 0; i < 3; i++) H.box(0.13, 0.05, 1.9, -0.15 + i * 0.16, 0.46, 0, COL.wood).box(0.05, 0.12, 1.9, -0.27 - i * 0.03, 0.6 + i * 0.16, 0, COL.wood); solid(x, z, yaw, 0, 0, 0.6, 1.9, 0.9); };
  const drift = (x, z, w, h, d, yaw = 0) => { H.at(x, ground(x, z) - 0.06, z, yaw).add(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(w, h, d), pose(0, 0, 0), COL.silt, { jag: 0.05, low: 0.1 }); };

  // -------------------------------------------------------------- where things stand (x is given from the road's middle)
  const R = roadX;
  // to the fissure
  bones(-28.2, -930, 0.12); front(R(-932) + 10.4, -932, 0.05, { L: 8, door: -1 }); bench(R(-925) + 7, -925, Math.PI); drift(-27.2, -934, 4, 0.5, 3); drift(R(-936) + 9, -937, 2, 0.45, 2.6);
  lamp(R(-932) - 5.4 - 1.2, -932.5, 1); lamp(R(-943) + 6, -942, 1, { fallen: true, yaw: 0.5 }); cart(R(-946) + 8.4, -945, 0.7);
  tram(R(-957) + 7.3, -958, -0.1, { tilt: 0.05, sink: 0.4 }); drift(R(-958) + 9.1, -957, 1.8, 0.75, 5); drift(R(-953) + 7.3, -963.4, 2.6, 0.5, 1.6);
  lamp(R(-968) + 5.6, -968, -1); wreck(-32.5, -958, 0.9); drift(-34, -957, 3.2, 0.6, 2.4); slab(-26.8, -951, 0.4, 0.3); front(-33.8, -975, 0.08, { L: 9, door: 1.4, h: 3.9 });
  slab(R(-974) + 7.4, -978.5, 0.3, -0.34); front(R(-985) + 9.6, -985, -0.06, { L: 7, door: 0.8, open: false, h: 3 }); column(-35, -986, 0.3, 2);
  lamp(R(-982) - 5.4, -981, 1); lamp(R(-988) + 7, -988, -1, { fallen: true, yaw: -0.4 }); slab(-20.8, -989, 0.8, 0.2, 1.8, 1.4);
  // past it
  column(R(-1022) + 7.6, -1020, -0.5, 3); slab(-25, -1021, 0.2, 0.26, 2.2, 1.7); lamp(R(-1030) + 5.8, -1029, -1);
  front(R(-1037) + 9.4, -1037, 0.42, { L: 8, door: 1, h: 3.8 }); drift(R(-1036) + 8, -1034, 2, 0.45, 2.4); front(-43.5, -1041, 0.32, { L: 8, door: -1.2, h: 3.6 });
  cart(R(-1047) + 7.6, -1046, 2.2); bones(R(-1056) + 11.4, -1056, 0.7, { L: 11, R: 2.2, tilt: -0.14 }); lamp(-43.2, -1051, 1); wreck(-49, -1057, -0.6); drift(-50.5, -1056, 3, 0.55, 2.4);
  lamp(R(-1062) + 6, -1064, -1); front(-48.6, -1069, 0.3, { L: 6, door: 0.6, h: 3.2 }); front(R(-1073) + 9, -1071, 0.42, { L: 7, door: -0.8, h: 3.7 });
  // between the two ways, where both walk past its end, out of the reach of the skiff's lamp: the tram that is not empty
  const den = tram(-32.6, -1045.5, 0.3, { tilt: 0.04, sink: 0.4, L: 7.6 }); drift(-34, -1048.4, 1.5, 0.5, 2.2, 0.3);
  // the gate of the shrine: two piers, what is left of the arch, and the rest of it on the ground outside
  for (const s of [-1, 1]) {
    const z = -1073 - s * 2, x = (roadX(z) + markerX(z)) / 2 + s * 6.4; H.at(x, ground(x, z), z, 0.4);
    H.box(1.7, 0.7, 1.7, 0, 0.2, 0, COL.stone, { jag: 0.04 }); for (let k = 0; k < 5; k++) H.box(1.25, 0.98, 1.25, (rnd() - 0.5) * 0.05, 0.95 + k * 0.95, 0, COL.pale, { jag: 0.035, low: 0.2 });
    H.box(1.75, 0.35, 1.7, 0, 5.4, 0, COL.pale, { jag: 0.03 }); for (let k = 0; k < (s < 0 ? 3 : 1); k++) H.box(1.1, 0.95, 1.05, -s * (0.55 + k * 0.9), 6 + k * 0.42 - k * k * 0.05, 0, COL.stone, { rz: s * (0.75 - k * 0.24), jag: 0.04 });
    solid(x, z, 0.4, 0, 0, 1.4, 1.4, 5.6);
  }
  for (const [a, r] of [[0.5, 15], [2.6, 14.5], [3.5, 15.5], [5.7, 16]]) column(TO[0] + Math.cos(a) * r, TO[1] - Math.sin(a) * r * 0.8, a * 2.2, 2);
  // Doors at the feet of the towers, a man's height, so that the eye can tell how high the towers are.
  for (const r of ruins) {
    const s = r.x < roadX(r.z) ? 1 : -1;
    for (const o of [-0.22, 0.24]) {
      const x = r.x + s * r.w / 2, z = r.z + o * r.d, y = ground(x + s, z); H.at(x, y, z, s > 0 ? 0 : Math.PI);
      H.box(0.16, 2.3, 1.3, 0.02, 1.35, 0, COL.black).box(0.5, 0.3, 2.1, 0.12, 2.66, 0, COL.pale, { jag: 0.02 }).box(0.8, 0.14, 2.4, 0.3, 2.9, 0, COL.pale);
      for (const e of [-1, 1]) H.box(0.42, 2.5, 0.26, 0.12, 1.3, e * 0.78, COL.pale, { jag: 0.015 });
      for (let k = 0; k < 2; k++) H.box(0.9 - k * 0.42, 0.2, 2.2 - k * 0.3, 0.42 - k * 0.2, 0.02 + k * 0.18, 0, COL.stone, { jag: 0.02 });
    }
  }
  // The lip of the fissure: the road and the paving broken off pale, slab by slab, over a darker course of masonry.
  // It reaches out to just where the floor gives way, so what looks like ground is ground.
  for (const s of [-1, 1]) for (let x = -112; x < 78;) {
    const w = 1.5 + rnd() * 1.5, cx = x + w / 2, z0 = fissureZ(cx) + s * (7.75 + rnd() * 0.3), d = 2 + rnd() * 1.5, z = z0 + s * d / 2; x += w;
    if (!walkable(cx, z)) continue;
    const y = Math.max(ground(cx, z), ground(cx, z0 + s * 0.6)), loose = rnd() < 0.18, yaw = Math.atan(-0.3 * Math.cos(cx * 0.05));
    H.at(cx, y, z, yaw).box(w * 0.985, 0.6, d, 0, -0.24 - (loose ? 0.1 : 0), 0, COL.lip, { jag: 0.07, low: 0.12, rx: loose ? s * 0.09 : 0 });
    H.box(w * 1.02, 0.95, d - 0.3, 0, -0.95, s * 0.22, COL.pale, { jag: 0.12, low: 0.45 }).box(w * 1.06, 1.3, d - 0.6, 0, -1.9, s * 0.5, COL.dark, { jag: 0.2, low: 0.7 });
  }
  // What is left of the railing along it: pale stone posts, a man's waist high, some leaning out, a few with their rail.
  for (const s of [-1, 1]) for (let x = -80; x < 50; x += 2.9) {
    const z = fissureZ(x) + s * 9.5; if (lane(x, z) < 4.6 || Math.abs(x - ROAD.x) < 5 || rnd() < 0.2 || !walkable(x, z)) continue;
    const lean = rnd() < 0.3 ? -s * (0.15 + rnd() * 0.45) : (rnd() - 0.5) * 0.1, stump = rnd() < 0.25; H.at(x, ground(x, z), z, 0, lean);
    H.box(0.3, stump ? 0.5 : 0.95, 0.3, 0, stump ? 0.2 : 0.42, 0, COL.lip, { jag: 0.02, low: 0.2 }); if (!stump) H.box(0.42, 0.14, 0.42, 0, 0.94, 0, COL.lip, { jag: 0.02, low: 0 });
    if (!stump && rnd() < 0.4) H.rod(0.035, 0.035, 1.5 + rnd(), 0.9, 0.6 + rnd() * 0.2, 0, COL.iron, { rz: Math.PI / 2 - 0.12 - rnd() * 0.3, n: 5 });
    solid(x, z, 0, 0, 0, 0.36, 0.36, 0.95);
  }
  for (const mesh of H.meshes(mat)) group.add(mesh);
  group.add(flames(fires));

  // -------------------------------------------------------------- rubble: two shapes, thick along the kerbs and at the foot of things
  const open = (x, z, r) => keep.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr + r);
  const tint = new THREE.Color(), N = mobile ? 420 : 1100, solids = colliders.filter((c) => c.maxZ < -900 && c.minZ > -1120);
  [new THREE.DodecahedronGeometry(1, 0), new THREE.BoxGeometry(1.7, 1, 1.25)].forEach((geo, kind) => {
    const white = new Float32Array(geo.attributes.position.count * 3).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(white, 3));
    for (const [za, zb] of [[-908, -990], [-1012, -1112]]) {
      const M = new THREE.InstancedMesh(geo, mat, N / 2 | 0); let n = 0;
      for (let tries = 0; n < M.count && tries < N * 20; tries++) {
        let x, z = za + rnd() * (zb - za), size;
        const pick = rnd();
        if (pick < 0.45) { const c = solids[Math.floor(rnd() * solids.length)]; x = c.minX - 1 + rnd() * (c.maxX - c.minX + 2); z = c.minZ - 1 + rnd() * (c.maxZ - c.minZ + 2); if (z > za || z < zb) continue; }
        else if (pick < 0.8) x = roadX(z) + (rnd() < 0.5 ? -1 : 1) * (4.6 + rnd() * rnd() * 8);
        else x = roadX(z) + (rnd() - 0.5) * 90;
        const off = lane(x, z);
        size = off < 2.6 ? 0.03 + rnd() * 0.05 : off < 4.4 ? 0.05 + rnd() * 0.12 : 0.08 + rnd() ** 2.5 * 0.24;   // never more than a man steps over: rubble does not stop you
        if (gap(x, z) < 8.4 || !walkable(x, z) || !open(x, z, size)) continue;
        const y = ground(x, z) + size * 0.18;
        M.setMatrixAt(n, m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(rnd() * 6, rnd() * 6, rnd() * 6)), s4.set(size, size * (0.6 + rnd() * 0.4), size)));
        M.setColorAt(n, tint.setHex([COL.stone, COL.pale, COL.dark, COL.silt][Math.floor(rnd() * 4)]).multiplyScalar(0.5 + rnd() * 0.35)); n++;
      }
      M.count = n; M.computeBoundingSphere(); group.add(M);
    }
  });

  const dread = buildDread(group, den, 3.8);
  return { group, dread, solids, update: (dt, camera) => dread.update(dt, camera) };
}

// ---------------------------------------------------------------- what sits in the tram
// A hand with fingers as long as a man's arm, hooked out over the sill of a tram. When the light reaches it the fingers
// let go, and it is drawn in over the sill and down into the dark. Once in a run; it can do nothing. The same sculpted
// hand that takes you in the maze, baked in a few positions (one mesh shown at a time, twelve steps a second like
// everything that lives down here).
const POSES = 5, HOLD = 0.4, PULL = 0.9, SIZE = 3.4, REACH = 13, FLESH = 0.0065;   // FLESH: the hand was made to be seen close; from here it needs more on its bones
function buildDread(parent, frame, end) {   // end: from the middle of the tram to its end wall
  const skin = patchLook(new THREE.MeshStandardMaterial({ color: 0xa3a19e, vertexColors: true, roughness: 0.68 }), { scan: false, skin: { vein: 0.35, wet: 0.35, grey: 0.75, relief: 0.6 } });
  const root = new THREE.Group(), arm = new THREE.Group(), poses = [], hand = grabHand();
  root.matrixAutoUpdate = false; root.matrix.copy(frame); root.matrixWorldNeedsUpdate = true; parent.add(root); root.add(arm); arm.scale.setScalar(SIZE);
  if (hand.children[0]) { hand.children[0].rotation.set(-Math.PI / 2, Math.PI, 0, 'XYZ'); hand.children[0].scale.setScalar(1); }   // palm down, fingers along +z
  for (let i = 0; i < POSES; i++) {
    hand.userData.clench(1.35 - 1.2 * (i / (POSES - 1))); hand.updateMatrixWorld(true);
    const out = { position: [], normal: [], color: [] };
    hand.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
      for (const k of ['position', 'normal', 'color']) for (let j = 0, a = g.attributes[k]; j < a.count; j++) { v.fromBufferAttribute(a, j); if (k === 'position') v.applyMatrix4(o.matrixWorld); else if (k === 'normal') v.applyMatrix3(n).normalize(); if (k === 'color') v.multiplyScalar(6.5); out[k].push(v.x, v.y, v.z); }
    });
    out.position = out.position.map((x, j) => x + out.normal[j] * FLESH);
    const g = new THREE.BufferGeometry();
    for (const k in out) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3));
    const m = new THREE.Mesh(g, skin); m.visible = !i; arm.add(m); poses.push(m);
  }
  const look = new THREE.Vector3(), at = new THREE.Vector3();
  const d = {
    state: 'waiting', mesh: arm, seen: 0, t: 0,
    place(k) {   // k: how far it has been drawn in: back over the sill, then down behind the panel
      arm.position.set(-0.52, 1.92 + 0.1 * sstep(0, 0.35, k) - 1.4 * sstep(0.4, 1, k), end - 0.04 - 1.45 * k * k * (3 - 2 * k)); arm.rotation.set(-0.34 - 0.2 * sstep(0.1, 0.6, k), 0.12, 0.06);
    },
    end() { this.state = 'gone'; arm.visible = false; },
    update(dt, camera) {
      if (this.state === 'gone' || !camera) return;
      if (this.state === 'waiting') {
        const far = arm.getWorldPosition(at).distanceTo(camera.position);
        const ahead = far < REACH ? camera.getWorldDirection(look).dot(at.sub(camera.position).normalize()) : 0;
        this.seen = ahead > 0.74 ? this.seen + dt : 0;
        if (this.seen > 0.2 || far < 7) { this.state = 'drawn'; this.t = 0; }   // it is looked at, or you are about to walk past it
        return;
      }
      this.t += dt;
      if (settings.calm) { if (this.t > HOLD) this.end(); return; }   // reduced motion: there, and gone
      const step = Math.floor(this.t * 12) / 12, k = clamp((step - HOLD) / PULL, 0, 1), show = Math.round(clamp((step - 0.15) / HOLD, 0, 1) * (POSES - 1));
      poses.forEach((m, i) => { m.visible = i === show; }); this.place(k);
      if (k >= 1) this.end();
    },
  };
  d.place(0);
  return d;
}
