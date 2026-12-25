// The player's own two hands, drawn on the camera: the torch in the right, a stone in the left.
// Only looks. mazeRun.js says how many stones are carried and when one is aimed or thrown; the light is a
// separate object at the camera and stays still, or every shadow would swim with the hand.
import * as THREE from 'three';
import { clamp, damp, lerp, sstep } from './util.js';

const TORCH = new THREE.Vector3(0.36, -0.62, -0.78), STONE = new THREE.Vector3(-0.28, -0.24, -0.62), SIZE = 0.62;
const RISE = 0.22, FLICK = 0.32;            // seconds
const SUN = new THREE.Vector3(0.75, 0.6, 0.35).normalize();   // the flame side of the hand is the bright side

// ---- shapes, shared with the beasts (creatures.js)
// Smooth noise from where a corner is, never from its number: every copy of a corner moves the same way,
// so nothing tears open.
export const lump = (x, y, z, seed = 0) => (Math.sin(x * 1.9 + y * 3.1 + seed * 7.8) + Math.sin(y * 2.3 - z * 3.7 + seed * 3.1) + Math.sin(z * 2.9 + x * 4.1 + seed * 5.7)) / 3;
// A closed ball of skin or bone, finely divided and welded; shape(d, out) puts the point of direction d in place.
export function sculpt(detail, shape) {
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
export function tube(pts, radius, { seg = 24, sides = 8 } = {}) {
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

// One unlit mesh with the light painted on: a real light this close would burn it white, and in the dark it must still be seen.
// A part is [geometry, colour, x, y, z, rx, ry, rz, faceted]: a hand is painted round, corner by corner; a stone keeps its faces.
function painted(parts) {
  const pos = [], col = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), k = new THREE.Color();
  const lit = (hex, grit) => k.setHex(hex).multiplyScalar((0.1 + 0.95 * Math.max(0, n.dot(SUN)) + 0.1 * Math.max(0, n.y)) * grit);
  parts.forEach(([geo, hex, x, y, z, rx = 0, ry = 0, rz = 0, faceted = false], part) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, round = g.attributes.normal;
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      if (faceted) { n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); lit(hex, 0.85 + 0.3 * Math.abs(Math.sin(part * 7.1 + Math.floor(i / 6) * 12.9898) % 1)); }
      [a, b, c].forEach((v, j) => {
        if (!faceted) { n.fromBufferAttribute(round, i + j).normalize(); lit(hex, 0.92 + 0.1 * Math.sin(v.x * 90 + v.y * 70) * Math.sin(v.z * 80)); }   // worn leather, not one flat tone
        pos.push(v.x, v.y, v.z); col.push(k.r, k.g, k.b);
      });
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

const GLOVE = 0x6e4f36, WRAP = 0x524838, SLEEVE = 0x332b24, ROCK = 0x64615c;
const at = (...p) => new THREE.Vector3(...p);
// A finger of a worn glove: thick at the root, pinched between the joints, blunt at the tip. The line of it is a curve, so no joint shows an edge.
const digit = (pts, r, joints) => tube(pts, (t) => { let knob = 0; for (const k of joints) knob = Math.max(knob, Math.exp(-(((t - k) / 0.07) ** 2))); return r * lerp(1.08, 0.8, t) * (0.9 + 0.17 * knob) * Math.sqrt(Math.max(0.04, 1 - Math.max(0, (t - 0.86) / 0.145) ** 2)); }, { seg: 30, sides: 12 });
// Palm up under the stone, seen from behind the wrist: the fingers go away from him and close over the far side of the
// stone, the thumb comes over the near one. The stone hides most of the hand, as a stone does.
function handGeometry() {
  const palm = sculpt(9, (d, o) => o.set(d.x * (0.05 - 0.008 * d.z) + 0.002, -0.056 + d.y * (d.y > 0 ? 0.02 : 0.031) + 0.003 * lump(d.x * 3, d.y * 2, d.z * 4, 2), 0.012 + d.z * 0.066));
  const ball = sculpt(7, (d, o) => o.set(-0.036 + d.x * 0.024, -0.044 + d.y * 0.022, 0.03 + d.z * 0.038));   // the ball of the thumb
  const parts = [[palm, GLOVE, 0, 0, 0], [ball, GLOVE, 0, 0, 0]];
  [[-0.037, 0.0130, 0.96], [-0.0125, 0.0138, 1.04], [0.0125, 0.0133, 1], [0.036, 0.0118, 0.9]].forEach(([x, r, l], i) => {
    parts.push([digit([at(x * 0.9, -0.058, -0.03), at(x, -0.054, -0.072), at(x * 1.06, -0.02 * l, -0.098 * l), at(x * 1.0 + 0.002 * i, 0.028 * l, -0.09 * l), at(x * 0.86, 0.058 * l, -0.056 * l)], r, [0.3, 0.62]), GLOVE, 0, 0, 0]);
  });
  parts.push([digit([at(-0.034, -0.052, 0.05), at(-0.058, -0.03, 0.054), at(-0.066, 0.006, 0.042), at(-0.046, 0.04, 0.024), at(-0.026, 0.056, 0.008)], 0.0155, [0.36, 0.72]), GLOVE, 0, 0, 0]);
  const line = [at(0.002, -0.062, 0.06), at(0.004, -0.08, 0.105), at(0.008, -0.1, 0.15), at(0.02, -0.17, 0.3), at(0.04, -0.3, 0.52)];
  parts.push([tube(line.slice(0, 3), (t, d) => (0.031 + 0.004 * t) * (1 + 0.16 * Math.abs(d.x)) + 0.0022 * Math.abs(Math.sin(t * 11 + d.x * 1.2)), { seg: 26, sides: 16 }), WRAP, 0, 0, 0]);   // a strip of cloth wound round the wrist
  parts.push([tube(line.slice(2), (t, d) => 0.042 + 0.02 * t + 0.003 * lump(d.x * 3, t * 14, d.y * 3, 4), { seg: 24, sides: 16 }), SLEEVE, 0, 0, 0]);
  return painted(parts);
}
// A stone like the ones on the floor: broken, longer one way, no two faces alike.
const rockGeometry = () => painted([[sculpt(2, (d, o) => o.multiplyScalar(0.058 * (1 + 0.26 * lump(d.x * 1.6, d.y * 1.6, d.z * 1.6, 3) + 0.09 * lump(d.x * 5, d.y * 5, d.z * 5, 6))).multiply(at(1.12, 0.84, 1))), ROCK, 0, 0, 0, 0.4, 0.5, 0.25, true]]);

export class Hands {
  constructor(camera, torch) {
    this.camera = camera; this.torch = torch;
    // Both hands hang on one rig: scaled toward the eye near a wall it looks the same and never enters the stone.
    this.rig = new THREE.Group(); camera.add(this.rig); this.rig.add(torch);
    torch.position.copy(TORCH); torch.rotation.set(-0.3, 0, -0.2);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    this.left = new THREE.Group(); this.left.visible = false; this.rig.add(this.left);
    const rock = rockGeometry();
    this.stone = new THREE.Mesh(rock, this.mat); this.stone.position.y = 0.012;
    this.second = new THREE.Mesh(rock, this.mat); this.second.scale.setScalar(0.72); this.second.position.set(0.045, 0.05, -0.035); this.second.rotation.set(1, 0.6, 0);
    this.left.add(new THREE.Mesh(handGeometry(), this.mat), this.stone, this.second);
    this.left.traverse((o) => { o.frustumCulled = false; });
    this.left.position.copy(STONE); this.reset();
  }
  reset() { this.count = 0; this.shown = 0; this.lift = 0; this.aim = 0; this.aiming = false; this.flick = 0; this.nudge = 0; this.near = 1; this.sx = this.sy = 0; this.land = 0; this.lit = 1; this.away = false; this.gone = 0; }
  // Where the stone in the hand is, seen from the eye.
  origin(out) { return out.copy(this.stone.position).multiplyScalar(this.left.scale.x).applyEuler(this.left.rotation).add(this.left.position).multiplyScalar(this.near); }
  thrown() { this.flick = FLICK; }
  // A small nod of the view after the throw (radians, down). The throw has already read where you aim.
  get nod() { const t = 1 - this.flick / FLICK; return this.flick > 0 ? 0.028 * Math.sin(Math.PI * t) : 0; }

  // s: { near (metres of free floor ahead), bob, run, lookX, lookY (radians this frame), fear 0..1, level (torch 0..1), busy (rope), calm }
  update(dt, time, s) {
    const calm = s.calm, L = this.left;
    // Something has him (shots.js sets `away`): both hands drop out of the picture, and come up again after it.
    this.gone = calm ? +this.away : clamp(this.gone + dt / (this.away ? 0.12 : -0.35), 0, 1);
    this.torch.visible = this.gone < 1; const drop = 0.75 * this.gone * this.gone;
    this.near = damp(this.near, clamp(0.4 + (s.near - 0.35) * 1.3, 0.4, 1), 12, dt); this.rig.scale.setScalar(this.near);
    // The hands lag a little behind the view (a turn to the right leaves them to the left, a look down leaves them up),
    // dip on a landing and shake with fear.
    const rate = (v) => (calm ? 0 : clamp(v / Math.max(dt, 1e-3) * 0.012, -0.03, 0.03));
    this.sx = damp(this.sx, rate(s.lookX), 9, dt); this.sy = damp(this.sy, rate(s.lookY), 9, dt);
    this.land = damp(this.land, 0, 7, dt);
    const dip = calm ? 0 : -0.07 * this.land, bob = s.bob * (s.run ? 1.5 : 0.6), tr = calm ? 0 : 0.0035 * s.fear;
    const jx = tr * Math.sin(time * 47) * Math.sin(time * 13), jy = tr * Math.sin(time * 53 + 1);
    this.torch.position.set(TORCH.x - this.sx + jx, TORCH.y + bob + dip + this.sy + (calm ? 0 : Math.sin(time * 1.7) * 0.006) + jy - drop, TORCH.z);

    // ---- the stone hand
    this.nudge = Math.max(0, this.nudge - dt / 0.25);
    if (this.count > this.shown && this.shown > 0) this.nudge = 1;   // the second stone lands on the first
    this.flick = Math.max(0, this.flick - dt);
    if (this.flick <= 0) { if (this.shown > 0 && this.count < this.shown) this.lift = 0; this.shown = this.count; }
    const up = this.count > 0 && !s.busy;
    if (this.flick <= 0) this.lift = clamp(this.lift + (up ? dt / RISE : -dt / 0.15), 0, 1);
    this.aim = damp(this.aim, this.aiming && this.count > 0 ? 1 : 0, 12, dt);
    L.visible = this.gone < 1 && (this.lift > 0 || this.flick > 0);
    if (!L.visible) return;
    const f = this.flick > 0 ? 1 - this.flick / FLICK : 0, out = this.flick > 0 ? Math.sin(Math.min(1, f * 2.2) * Math.PI / 2) : 0, away = sstep(0.45, 1, f);
    const e = this.lift < 1 ? 1 - (1 - this.lift) ** 3 : 1, a = this.aim * (1 - out);
    // A narrow (upright) screen: a smaller hand, pulled in so it stays in the picture and leaves room for it.
    L.scale.setScalar(clamp(this.camera.aspect * 1.15, 0.6, 1) * SIZE);
    const half = Math.tan(this.camera.fov * Math.PI / 360) * -STONE.z * this.camera.aspect, x = Math.max(STONE.x, -half * 0.62);
    L.position.set(x - 0.03 * a + 0.05 * out - this.sx + jx, STONE.y - 0.3 * (1 - e) - 0.32 * away + 0.055 * a + 0.09 * out * (1 - away) - 0.03 * Math.sin(this.nudge * Math.PI) + bob * 0.6 + dip + this.sy + jy - drop, STONE.z + 0.06 * a - 0.2 * out * (1 - away));
    L.rotation.set(0.25 * a - 0.8 * out, -0.5, 0.1 * a);
    this.stone.visible = this.flick <= 0; this.second.visible = this.flick <= 0 && this.shown > 1;
    // Firelight on it, or the grey of the adapted eye.
    this.lit = damp(this.lit, s.level, 8, dt); const k = this.lit;
    this.mat.color.setRGB(lerp(0.095, 0.9, k), lerp(0.098, 0.62, k), lerp(0.108, 0.4, k));
  }
}
