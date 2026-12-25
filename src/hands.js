// The player's own two hands, drawn on the camera: the torch in the right, a stone in the left.
// Only looks. mazeRun.js says how many stones are carried and when one is aimed or thrown; the light is a
// separate object at the camera and stays still, or every shadow would swim with the hand.
import * as THREE from 'three';
import { clamp, damp, lerp, sstep } from './util.js';

const TORCH = new THREE.Vector3(0.36, -0.62, -0.78), STONE = new THREE.Vector3(-0.25, -0.2, -0.62);
const RISE = 0.22, FLICK = 0.32;            // seconds
const SUN = new THREE.Vector3(0.75, 0.6, 0.35).normalize();   // the flame side of the hand is the bright side

// One unlit mesh with the light painted on: a real light this close would burn it white, and in the dark it must still be seen.
// A part is [geometry, colour, x, y, z, rx, ry, rz, faceted]: a hand is painted round, corner by corner; a stone keeps its faces.
function painted(parts) {
  const pos = [], col = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), k = new THREE.Color();
  const lit = (hex, grit) => k.setHex(hex).multiplyScalar((0.22 + 0.78 * Math.max(0, n.dot(SUN)) + 0.12 * Math.max(0, n.y)) * grit);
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

const GLOVE = 0x7a5636, WRAP = 0xa89878, SLEEVE = 0x4a3c30, ROCK = 0xb4b2ac;
// Palm up under the stone, four fingers closed over its far side, the thumb on the near one, a wrapped wrist.
function handGeometry() {
  const parts = [
    [new THREE.SphereGeometry(0.066, 14, 10).scale(1.05, 0.5, 1.15), GLOVE, 0, -0.066, 0.01],
    [new THREE.CylinderGeometry(0.036, 0.042, 0.09, 12), WRAP, -0.03, -0.115, 0.075, 0.95, 0, -0.35],
    [new THREE.CylinderGeometry(0.045, 0.075, 0.34, 12), SLEEVE, -0.095, -0.26, 0.2, 0.75, 0, -0.38],
  ];
  for (let i = 0; i < 4; i++) {
    const z = -0.055 + i * 0.031, r = 0.0165 - Math.abs(i - 1.4) * 0.0012;
    parts.push([new THREE.CapsuleGeometry(r, 0.05, 3, 8), GLOVE, -0.078, -0.022, z, 0, 0, 0.32]);
    parts.push([new THREE.CapsuleGeometry(r * 0.92, 0.036, 3, 8), GLOVE, -0.063, 0.034, z, 0, 0, -0.75]);
  }
  parts.push([new THREE.CapsuleGeometry(0.019, 0.048, 3, 8), GLOVE, 0.06, -0.03, 0.05, 0.3, 0, -0.35], [new THREE.CapsuleGeometry(0.016, 0.034, 3, 8), GLOVE, 0.062, 0.02, 0.042, 0.2, 0, 0.35]);
  return painted(parts);
}

export class Hands {
  constructor(camera, torch) {
    this.camera = camera; this.torch = torch;
    // Both hands hang on one rig: scaled toward the eye near a wall it looks the same and never enters the stone.
    this.rig = new THREE.Group(); camera.add(this.rig); this.rig.add(torch);
    torch.position.copy(TORCH); torch.rotation.set(-0.3, 0, -0.2);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    this.left = new THREE.Group(); this.left.visible = false; this.rig.add(this.left);
    const rock = painted([[new THREE.DodecahedronGeometry(0.062, 0).scale(1.05, 0.85, 1.15), ROCK, 0, 0, 0, 0.4, 0.3, 0.2, true]]);
    this.stone = new THREE.Mesh(rock, this.mat); this.stone.position.y = 0.012;
    this.second = new THREE.Mesh(rock, this.mat); this.second.scale.setScalar(0.72); this.second.position.set(0.045, 0.05, -0.035); this.second.rotation.set(1, 0.6, 0);
    this.left.add(new THREE.Mesh(handGeometry(), this.mat), this.stone, this.second);
    this.left.traverse((o) => { o.frustumCulled = false; });
    this.left.position.copy(STONE); this.reset();
  }
  reset() { this.count = 0; this.shown = 0; this.lift = 0; this.aim = 0; this.aiming = false; this.flick = 0; this.nudge = 0; this.near = 1; this.sx = this.sy = 0; this.land = 0; this.lit = 1; }
  // Where the stone in the hand is, seen from the eye.
  origin(out) { return out.copy(this.stone.position).multiplyScalar(this.left.scale.x).applyEuler(this.left.rotation).add(this.left.position).multiplyScalar(this.near); }
  thrown() { this.flick = FLICK; }
  // A small nod of the view after the throw (radians, down). The throw has already read where you aim.
  get nod() { const t = 1 - this.flick / FLICK; return this.flick > 0 ? 0.028 * Math.sin(Math.PI * t) : 0; }

  // s: { near (metres of free floor ahead), bob, run, lookX, lookY (radians this frame), fear 0..1, level (torch 0..1), busy (rope), calm }
  update(dt, time, s) {
    const calm = s.calm, L = this.left;
    this.near = damp(this.near, clamp(0.4 + (s.near - 0.35) * 1.3, 0.4, 1), 12, dt); this.rig.scale.setScalar(this.near);
    // The hands lag a little behind the view (a turn to the right leaves them to the left, a look down leaves them up),
    // dip on a landing and shake with fear.
    const rate = (v) => (calm ? 0 : clamp(v / Math.max(dt, 1e-3) * 0.012, -0.03, 0.03));
    this.sx = damp(this.sx, rate(s.lookX), 9, dt); this.sy = damp(this.sy, rate(s.lookY), 9, dt);
    this.land = damp(this.land, 0, 7, dt);
    const dip = calm ? 0 : -0.07 * this.land, bob = s.bob * (s.run ? 1.5 : 0.6), tr = calm ? 0 : 0.0035 * s.fear;
    const jx = tr * Math.sin(time * 47) * Math.sin(time * 13), jy = tr * Math.sin(time * 53 + 1);
    this.torch.position.set(TORCH.x - this.sx + jx, TORCH.y + bob + dip + this.sy + (calm ? 0 : Math.sin(time * 1.7) * 0.006) + jy, TORCH.z);

    // ---- the stone hand
    this.nudge = Math.max(0, this.nudge - dt / 0.25);
    if (this.count > this.shown && this.shown > 0) this.nudge = 1;   // the second stone lands on the first
    this.flick = Math.max(0, this.flick - dt);
    if (this.flick <= 0) { if (this.shown > 0 && this.count < this.shown) this.lift = 0; this.shown = this.count; }
    const up = this.count > 0 && !s.busy;
    if (this.flick <= 0) this.lift = clamp(this.lift + (up ? dt / RISE : -dt / 0.15), 0, 1);
    this.aim = damp(this.aim, this.aiming && this.count > 0 ? 1 : 0, 12, dt);
    L.visible = this.lift > 0 || this.flick > 0;
    if (!L.visible) return;
    const f = this.flick > 0 ? 1 - this.flick / FLICK : 0, out = this.flick > 0 ? Math.sin(Math.min(1, f * 2.2) * Math.PI / 2) : 0, away = sstep(0.45, 1, f);
    const e = this.lift < 1 ? 1 - (1 - this.lift) ** 3 : 1, a = this.aim * (1 - out);
    // A narrow (upright) screen: a smaller hand, pulled in so it stays in the picture and leaves room for it.
    L.scale.setScalar(clamp(this.camera.aspect * 1.15, 0.6, 1));
    const half = Math.tan(this.camera.fov * Math.PI / 360) * -STONE.z * this.camera.aspect, x = Math.max(STONE.x, -half * 0.62);
    L.position.set(x - 0.03 * a + 0.05 * out - this.sx + jx, STONE.y - 0.3 * (1 - e) - 0.32 * away + 0.055 * a + 0.09 * out * (1 - away) - 0.03 * Math.sin(this.nudge * Math.PI) + bob * 0.6 + dip + this.sy + jy, STONE.z + 0.06 * a - 0.2 * out * (1 - away));
    L.rotation.set(0.25 * a - 0.8 * out, 0.15, 0.1 * a);
    this.stone.visible = this.flick <= 0; this.second.visible = this.flick <= 0 && this.shown > 1;
    // Firelight on it, or the grey of the adapted eye.
    this.lit = damp(this.lit, s.level, 8, dt); const k = this.lit;
    this.mat.color.setRGB(lerp(0.2, 0.95, k), lerp(0.21, 0.72, k), lerp(0.23, 0.5, k));
  }
}
