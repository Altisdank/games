// The two things in the maze (design/art.md 6, redrawn round 3), built from code geometry: lathes,
// tapered limbs and jittered stones, vertex-colour grime, matte skin, wet mouths. Their limbs move in
// 12 fps steps while the camera stays smooth, which makes them feel wrong. Code names:
// Watcher = the Stare (tall, stooped, a long skull with amber eyes, sees light),
// Blind = the Listener (long, low, spider-limbed, eyeless, a head that is mostly jaw, hears).
// Both are long and starved, with huge drooling jaws, and both bring their heads right up to your
// face when they are close and do not know you are there (the 'sniff' state in stalkers.js).
//
// Each body's userData.pose(e, dt, ctx) is called every frame by stalkers.js with
//   e   = the enemy state (pos, yaw, state, sus, sees, hears, stride, ...)
//   ctx = { t, player (Vector3), eye (camera position), torch (bool), xray (0..1 scan reveal) }
// userData.drool is a world-space mesh (saliva strands and drops) the owner adds to the scene;
// userData.onDrip(pos) is called when a drop lands (for the drool sound).
import * as THREE from 'three';
import { patchLook, grime } from './look.js';
import { angleLerp, clamp } from './util.js';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), s1 = new THREE.Vector3();

// Shared materials per kind, so a scan can turn every body of that kind into a chalk outline at once.
const STARE = {
  skin: patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, flatShading: true }), { scan: false }),
  face: patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, flatShading: true }), { scan: false }),
  eye: new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.04, metalness: 0.1 }),
  amber: new THREE.MeshBasicMaterial({ color: 0xffa040, fog: false }),
};
const LISTENER = {
  skin: patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true }), { scan: false }),
  fan: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: 0x0a0402 }),
};
// Dull, cool skin: the warm torch must not turn them into orange plastic.
STARE.skin.color.setHex(0x55595e); STARE.face.color.setHex(0x74757a); LISTENER.skin.color.setHex(0x86888c);
// The wet inside of a mouth: dark gums, yellowed teeth, a black throat, and the saliva.
const MOUTH = {
  gum: new THREE.MeshStandardMaterial({ color: 0x2e0a08, roughness: 0.55, emissive: 0x120302 }),
  tooth: new THREE.MeshStandardMaterial({ color: 0xb4a584, roughness: 0.35, emissive: 0x1a160e }),   // teeth read faintly with the torch out
  throat: new THREE.MeshBasicMaterial({ color: 0x050101 }),
  drool: new THREE.MeshStandardMaterial({ color: 0xd9d2b4, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.82, emissive: 0x1c1912, depthWrite: false }),
};
export const BODY_MATS = { watcher: [STARE.skin, STARE.face], blind: [LISTENER.skin, LISTENER.fan] };

// Scan reveal: the whole kind is drawn through walls in bone for a moment.
export function setXray(kind, k) {
  for (const m of BODY_MATS[kind]) {
    const on = k > 0.01;
    if (m.depthTest === on) { m.depthTest = !on; m.needsUpdate = true; }
    m.emissive.setRGB(0.55 * k, 0.5 * k, 0.4 * k);
    if (m !== LISTENER.fan) { m.transparent = on; m.opacity = on ? 0.35 + 0.65 * (1 - k) : 1; }
  }
}

const rand = (seed) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

// A tapered limb of unit length along +y (base at 0), with grime.
function limbGeo(r0, r1, seg = 6, color = 0x2a2624, seed = 1) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, seg, 4).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {   // knuckled, a little crooked
    const y = p.getY(i), k = 1 + 0.3 * Math.sin(y * 9 + seed) * Math.sin(y * 3.1) + (y > 0.92 || y < 0.08 ? 0.35 : 0);
    p.setX(i, p.getX(i) * k + Math.sin(y * 5 + seed) * 0.012); p.setZ(i, p.getZ(i) * k);
  }
  return grime(g, color, { dark: 0.55, seed, scale: 9 });
}
// Place a unit +y limb mesh from a to b.
function span(mesh, a, b) {
  v1.subVectors(b, a); const l = v1.length() || 1e-3;
  mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(UP, v1.divideScalar(l)); mesh.scale.set(1, l, 1);
}
function jitterStone(r, color, seed, detail = 0) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = 1 + (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1) * 0.25; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
  return grime(g, color, { dark: 0.4, seed, scale: 6 });
}
// A long two-joint finger hanging along -y: [knuckle group, tip group] so it can curl.
function finger(len, r, mat, seed) {
  const a = new THREE.Group(), b = new THREE.Group();
  const p1 = new THREE.Mesh(limbGeo(r, r * 0.75, 4, 0x6e655a, seed), mat); p1.rotation.x = Math.PI; p1.scale.y = len * 0.55; a.add(p1);
  b.position.y = -len * 0.55; a.add(b);
  const p2 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.75, len * 0.5, 4).translate(0, -len * 0.25, 0), mat); b.add(p2);
  return { a, b };
}

// ------------------------------------------------------------------ the maw (shared)
// A head group with its snout along +z (so head.lookAt aims the snout), the origin at the neck joint.
// Upper teeth on the head, a hinged lower jaw (rotation.x > 0 opens it) with its own teeth and a tongue,
// dark gums and a black throat that shows when it gapes. Returns anchor points for the saliva.
const TOOTH = new THREE.ConeGeometry(0.5, 1, 4).translate(0, 0.5, 0);
function maw({ len, width, seed, skin, bone, boneMat, teeth = 11 }) {
  const r = rand(seed), head = new THREE.Group(), jaw = new THREE.Group();
  const halfW = (z) => width * 0.5 * (1 - 0.6 * z / len);
  // palate and gums under the snout
  const palate = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), MOUTH.gum);
  palate.scale.set(width * 0.85, 0.05, len * 0.95); palate.position.set(0, -0.025, len * 0.5); head.add(palate);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(width * 0.36, 10), MOUTH.throat); throat.position.set(0, -0.05, 0.06); head.add(throat);
  // upper teeth: too many, uneven, crooked, the front ones longest
  const up = new THREE.InstancedMesh(TOOTH, MOUTH.tooth, teeth * 2 + 3);
  let n = 0;
  const put = (mesh, x, y, z, l, down, lean) => {
    e1.set(down ? Math.PI + (r() - 0.5) * 0.5 : (r() - 0.5) * 0.5, 0, lean + (r() - 0.5) * 0.4);
    mesh.setMatrixAt(n++, m4.compose(v1.set(x, y, z), q1.setFromEuler(e1), s1.set(l * 0.16, l, l * 0.16)));
  };
  for (let i = 0; i < teeth; i++) for (const s of [-1, 1]) {
    const z = len * (0.18 + 0.8 * i / (teeth - 1)), l = (0.035 + r() * 0.06) * (r() < 0.2 ? 1.7 : 1) * (len / 0.5);
    put(up, s * halfW(z), -0.03, z, l, true, s * 0.25);
  }
  for (let i = 0; i < 3; i++) put(up, (i - 1) * width * 0.12, -0.03, len * 0.99, (0.07 + r() * 0.04) * (len / 0.5), true, 0);
  head.add(up);
  // the lower jaw: two bone bars meeting at the chin, a gum floor, a tongue, a row of teeth
  jaw.position.set(0, -0.045, len * 0.04); head.add(jaw);
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(limbGeo(0.028 * width / 0.22, 0.02 * width / 0.22, 5, bone, seed + s), boneMat);
    span(bar, v2.set(s * halfW(0) * 0.95, 0, 0), v3.set(s * halfW(len) * 0.8, -0.01, len * 0.98)); jaw.add(bar);
  }
  const chin = new THREE.Mesh(jitterStone(width * 0.16, bone, seed + 2), boneMat); chin.position.set(0, -0.01, len * 0.98); chin.scale.set(1.2, 0.6, 0.8); jaw.add(chin);
  const floor = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), MOUTH.gum); floor.scale.set(width * 0.8, 0.04, len * 0.9); floor.position.set(0, 0.0, len * 0.5); jaw.add(floor);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), MOUTH.gum); tongue.scale.set(width * 0.24, 0.035, len * 0.6); tongue.position.set(0, 0.015, len * 0.4); jaw.add(tongue);
  const low = new THREE.InstancedMesh(TOOTH, MOUTH.tooth, teeth * 2);
  n = 0;
  for (let i = 0; i < teeth; i++) for (const s of [-1, 1]) {
    const z = len * (0.2 + 0.76 * i / (teeth - 1)), l = (0.03 + r() * 0.05) * (r() < 0.15 ? 1.8 : 1) * (len / 0.5);
    put(low, s * halfW(z) * 0.9, 0.01, z, l, false, -s * 0.2);
  }
  jaw.add(low);
  // saliva hangs between the teeth: anchors in head and jaw space
  const zs = [0.42, 0.66, 0.86];
  const upper = zs.map((k, i) => new THREE.Vector3((i % 2 ? -1 : 1) * halfW(len * k) * 0.8, -0.05, len * k));
  const lower = zs.map((k, i) => new THREE.Vector3((i % 2 ? -1 : 1) * halfW(len * k) * 0.72, 0.02, len * k * 0.97));
  const lip = [new THREE.Vector3(0, -0.02, len * 0.98), new THREE.Vector3(halfW(len * 0.55) * 0.9, -0.01, len * 0.55), new THREE.Vector3(-halfW(len * 0.3) * 0.9, -0.01, len * 0.3)];
  return { head, jaw, upper, lower, lip, skin };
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
    this.pool = Array.from({ length: 18 }, () => ({ live: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), floor: false, s: 0.012 }));
    this.wasNear = false; this.onDrip = null;
  }
  anchor(s, end, out) { return end ? this.m.jaw.localToWorld(out.copy(s.b)) : (s.bridge ? this.m.head : this.m.jaw).localToWorld(out.copy(s.a)); }
  reset() {
    for (const s of this.strands) {
      this.anchor(s, false, v1); if (s.bridge) this.anchor(s, true, v2); else v2.copy(v1).y -= s.L;
      for (let k = 0; k < K; k++) { s.p[k].lerpVectors(v1, v2, k / (K - 1)); s.o[k].copy(s.p[k]); }
    }
  }
  // gape 0..1: how wide the jaw is; wet 0..1: how much it drools now.
  update(dt, near, gape, wet) {
    this.mesh.visible = near;
    if (!near) { this.wasNear = false; return; }
    if (!this.wasNear) { this.reset(); this.wasNear = true; }
    dt = Math.min(dt, 1 / 30);
    for (const s of this.strands) {
      this.anchor(s, false, v1);
      if (s.bridge) {
        this.anchor(s, true, v2);
        const d = v1.distanceTo(v2);
        s.L = Math.max(d * (1.12 + 0.25 * (1 - gape)), 0.02);
        s.hide = d > 0.36;   // stretched too far: it has snapped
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
    d.live = 9; d.floor = false; d.p.copy(at); d.v.copy(vel).clampLength(0, 1.5); d.s = 0.008 + this.r() * 0.008;
  }
  fall(dt) {
    let i = 0;
    for (const d of this.pool) {
      if (d.live > 0) {
        d.live -= dt;
        if (!d.floor) {
          d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
          if (d.p.y <= 0.012) { d.p.y = 0.012; d.floor = true; d.live = Math.min(d.live, 7); this.onDrip && this.onDrip(d.p); }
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
        if (s.hide) rad = 0;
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

// A big clawed hand for the grab (shots.js), in camera space: fingers along -y turned up and to the
// left, the forearm leaving by the lower right.
export function grabHand() {
  const g = new THREE.Group(), h = new THREE.Group(); g.add(h); h.rotation.z = -1.95;
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c2e34, roughness: 0.6 });
  const nail = new THREE.MeshStandardMaterial({ color: 0x8a7f66, roughness: 0.35 });
  // smooth bones and round knuckles: jagged geometry this close reads as a heap of shards, not a hand
  const bone = (to, len, r0, r1) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 8).translate(0, -len / 2, 0), mat);
    m.add(new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.02, 8, 6), mat)); to.add(m); return m;
  };
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), mat); palm.scale.set(1.05, 1.15, 0.42); h.add(palm);
  const arm = bone(h, 0.6, 0.042, 0.075); arm.rotation.z = Math.PI; arm.position.y = 0.04;
  const joints = [];
  const digit = (x, y, spread, len, r) => {
    let at = new THREE.Group(); at.position.set(x, y, 0); at.rotation.z = spread; h.add(at);
    [0.42, 0.34, 0.26].forEach((k, i) => {
      const seg = bone(at, len * k, r * (1 - 0.18 * i), r * (0.82 - 0.18 * i));
      if (i) { seg.position.y = -len * [0.42, 0.34][i - 1]; joints.push({ seg, i }); }
      at = seg;
    });
    const claw = new THREE.Mesh(new THREE.ConeGeometry(r * 0.46, 0.075, 6).rotateX(Math.PI).translate(0, -0.035, 0), nail);
    claw.position.y = -len * 0.26; claw.rotation.z = 0.35; at.add(claw);
  };
  [[-0.06, -0.5, 0.24], [-0.021, -0.17, 0.3], [0.021, 0.16, 0.29], [0.058, 0.48, 0.23]].forEach(([x, sp, len]) => digit(x, -0.055, sp, len, 0.022));
  digit(-0.07, 0.02, -1.3, 0.18, 0.026);   // the thumb
  h.scale.setScalar(1.15);
  // close on him: each joint hooks a little more, mostly in the plane of the screen so it stays a hand
  g.userData.clench = (k) => joints.forEach(({ seg, i }) => { seg.rotation.z = 0.12 + 0.22 * k * i; seg.rotation.x = 0.1 * k; });
  return g;
}

// ------------------------------------------------------------------ shared head and neck control
// The head is placed by its neck: idle it hangs where the body carries it; alert it locks onto you;
// sniffing (close, and it does not know you are there) it creeps right up to your face and sweeps,
// snorting, the jaw slowly opening. Twitches snap it to odd angles for a moment.
function headRig({ root, head, jaw, neck, knuckles, base, rest, reach, gap, seed }) {
  const st = { hp: rest.clone(), jaw: 0.2, twitch: 0, tw: new THREE.Euler(), twT: 1 + seed % 3, yaw: 0, hold: 1, look: new THREE.Vector3() };
  const eyeL = new THREE.Vector3(), tgt = new THREE.Vector3(), mid = new THREE.Vector3(), inv = new THREE.Matrix4();
  return (e, ctx, dt, mode, jawOpen, sway, stoop = 0) => {
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert();
    eyeL.copy(ctx.eye).applyMatrix4(inv);
    // twitches: rarer at rest, often when it is puzzled
    if ((st.twT -= dt) <= 0) {
      st.twT = mode === 'sniff' ? 0.5 + Math.random() * 1.2 : 1.6 + Math.random() * 4;
      st.tw.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1); st.twitch = 1;
    }
    st.twitch = Math.max(0, st.twitch - dt * (2.2 + Math.random()));
    if (mode === 'sniff') {
      // right up to you: the face at `gap` from your eye, a little below it, sweeping and snorting
      tgt.subVectors(base, eyeL).setY(0).normalize();
      const sweep = Math.sin(ctx.t * 1.7 + seed) * 0.16, snort = Math.max(0, Math.sin(ctx.t * 7.5)) ** 4 * 0.05;
      tgt.multiplyScalar(gap - snort).add(eyeL); tgt.y -= 0.12; tgt.x += sweep;
      st.look.copy(eyeL); st.look.y -= 0.05 + Math.sin(ctx.t * 0.9) * 0.08; st.look.x += sweep * 0.6;   // it looks you in the eye
    } else if (mode === 'alert') {
      tgt.copy(rest).add(v1.set(sway, 0.05, -0.1));
      st.look.copy(eyeL);
    } else {
      tgt.copy(rest); tgt.x += sway;
      if ((st.hold -= dt) <= 0) { st.hold = 0.7 + Math.random() * 2.4; st.yaw = (Math.random() - 0.5) * (Math.random() < 0.3 ? 2.6 : 1.2); }
      st.look.set(tgt.x - Math.sin(st.yaw) * 2, tgt.y - 0.9, tgt.z - Math.cos(st.yaw) * 2);
    }
    // chasing you up close it stoops, so the head stays at your eye height
    if (stoop > 0 && mode !== 'sniff') {
      tgt.lerp(v1.subVectors(base, eyeL).setY(0).normalize().multiplyScalar(1.25).add(eyeL), stoop);
      st.look.lerp(eyeL, stoop);
    }
    // the neck stretches, but only so far
    v1.subVectors(tgt, base); if (v1.length() > reach) tgt.copy(base).addScaledVector(v1.normalize(), reach);
    tgt.y = Math.max(0.35, tgt.y);
    st.hp.lerp(tgt, Math.min(1, dt * (mode === 'sniff' ? 1.6 : mode === 'alert' ? 6 : 3)));
    st.jaw += (jawOpen - st.jaw) * Math.min(1, dt * (jawOpen > st.jaw ? 2.2 : 5));
    return { st, apply: () => {   // in the 12 fps tick
      const F = ctx.face;   // a close-up (shots.js): the head goes exactly there, however far the neck must stretch
      if (F) {
        root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert();
        st.hp.copy(F.pos).applyMatrix4(inv); st.look.copy(F.look).applyMatrix4(inv); st.jaw = F.jaw; st.twitch = 0;
      }
      head.position.copy(st.hp); head.scale.set(F?.wide || 1, 1, 1);
      head.lookAt(v2.copy(st.look).applyMatrix4(root.matrixWorld));
      if (st.twitch > 0) { head.rotateX(st.tw.x * st.twitch); head.rotateY(st.tw.y * st.twitch); head.rotateZ(st.tw.z * st.twitch); }
      jaw.rotation.x = st.jaw;
      // a bowed neck in two pieces, knuckles on top
      mid.addVectors(base, st.hp).multiplyScalar(0.5); mid.y += 0.12 + 0.12 * (1 - Math.min(1, base.distanceTo(st.hp) / reach));
      span(neck[0], base, mid); span(neck[1], mid, st.hp);
      for (let i = 0; i < knuckles.count; i++) {
        const t = (i + 0.5) / knuckles.count, a = t < 0.5 ? base : mid, b = t < 0.5 ? mid : st.hp, k = (t % 0.5) * 2;
        knuckles.setMatrixAt(i, m4.makeTranslation(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 0.05, a.z + (b.z - a.z) * k));
      }
      knuckles.instanceMatrix.needsUpdate = true;
    } };
  };
}

// ------------------------------------------------------------------ the Stare / Watcher (sees light)
// Very tall and starved: stilt legs with backward hocks, a narrow ribcage bent forward under the roof,
// arms that hang to the floor with long jointed fingers, a long stretching neck, and a long skull that
// is mostly mouth: needle teeth all along, a slack lower jaw hanging open, saliva between the teeth.
// Two amber eyes deep under the brow (and two small blind ones above): what you see first in the dark.
const EYE_GLOW = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,200,120,1)'); gr.addColorStop(0.18, 'rgba(255,150,60,.75)'); gr.addColorStop(0.5, 'rgba(255,110,30,.16)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
export function stareBody(seed = 1) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const C = 0x8c8273, BONE = 0xb9ad92, HIP = 1.5, BEND = 0.82, TL = 1.05;
  const axis = new THREE.Vector3(0, Math.cos(BEND), -Math.sin(BEND)), back = new THREE.Vector3(0, Math.sin(BEND), Math.cos(BEND));
  const PEL = new THREE.Vector3(0, HIP, 0.12);
  // the ribcage: a lathe, wasp-thin at the waist, ribs standing out, bent forward from the hips
  const R = (t) => (t < 0.32 ? 0.075 + 0.02 * Math.sin(t * 9) : 0.075 + 0.15 * Math.sin(((t - 0.32) / 0.68) * Math.PI * 0.85) * (1 + (t > 0.4 && t < 0.88 ? 0.16 * Math.max(0, Math.sin(t * 70)) : 0)));
  const prof = []; for (let i = 0; i <= 26; i++) { const t = i / 26; prof.push(new THREE.Vector2(R(t), t * TL)); }
  const torso = new THREE.Mesh(grime(new THREE.LatheGeometry(prof, 10).scale(1.2, 1, 0.8), C, { dark: 0.7, seed, scale: 8 }), STARE.skin);
  torso.position.copy(PEL); torso.rotation.x = -BEND; root.add(torso);
  const pelvis = new THREE.Mesh(jitterStone(0.13, C, seed), STARE.skin); pelvis.position.copy(PEL); pelvis.scale.set(1.5, 0.7, 0.9); root.add(pelvis);
  const spine = new THREE.InstancedMesh(jitterStone(0.045, 0x6c6254, seed + 4), STARE.skin, 12);
  for (let i = 0; i < 12; i++) { const t = i / 11; v1.copy(PEL).addScaledVector(axis, t * TL).addScaledVector(back, R(t) * 0.85 + 0.02); spine.setMatrixAt(i, m4.makeTranslation(v1.x, v1.y, v1.z)); }
  root.add(spine);
  const SH = PEL.clone().addScaledVector(axis, TL * 0.97);   // the shoulders, out in front and high
  const hump = new THREE.Mesh(jitterStone(0.16, C, seed + 6), STARE.skin); hump.position.copy(SH).addScaledVector(back, 0.08); hump.scale.set(1.6, 0.8, 1); root.add(hump);
  // the head: a long skull with a ridged brow over the eyes
  const LEN = 0.62, m = maw({ len: LEN, width: 0.25, seed, skin: C, bone: BONE, boneMat: STARE.face, teeth: 14 });
  const head = m.head; root.add(head);
  const skullG = new THREE.IcosahedronGeometry(0.15, 2);
  { const pp = skullG.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      let x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const front = Math.max(0, z / 0.15);
      x *= 0.95 - 0.45 * front; y *= 0.85 - 0.45 * front; z = z * 1.9 + 0.24;
      if (y > 0.04 && z < 0.2) y += 0.035 * Math.sin(x * 38);                    // ridged crown
      if (y > 0.02 && z > 0.12 && z < 0.24) y += 0.03;                          // a heavy brow
      y += 0.01;
      const n = Math.sin(i * 12.9898 + seed * 78.2) * 43758.5 % 1; x *= 1 + n * 0.07; y *= 1 + n * 0.07;
      pp.setXYZ(i, x, y, z);
    } skullG.computeVertexNormals(); }
  skullG.scale(1.2, 1.2, 1.3);
  head.add(new THREE.Mesh(grime(skullG, BONE, { dark: 0.85, seed: seed + 3, scale: 11 }), STARE.face));
  const amber = STARE.amber.clone();   // per body: each Watcher's eyes burn on their own
  const lids = [];   // the two big eyes, to bring out of the skull in a close-up
  const eyes = [[-1, 0.085, 0.03, 1], [1, 0.085, 0.03, 1], [-1, 0.03, 0.09, 0.45], [1, 0.03, 0.1, 0.45]].map(([s, x, y, k], i) => {
    const z = (i < 2 ? 0.2 : 0.14) * 1.3; x *= 1.2; y *= 1.2;
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.036 * (0.6 + k * 0.4), 10, 8), STARE.eye); sock.position.set(s * x, y, z); sock.scale.set(1, 0.75, 0.7); head.add(sock);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.019 * k + 0.005, 10, 8), amber); ball.position.set(s * x, y, z + 0.012); head.add(ball);
    if (k < 1) return null;
    if (k >= 1) lids.push({ s, sock, ball, home: sock.position.clone() });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: EYE_GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    halo.position.set(s * x, y, z + 0.025); halo.scale.setScalar(0.16); head.add(halo);
    return { halo };
  }).filter(Boolean);
  const neck = [0, 1].map((i) => { const n = new THREE.Mesh(limbGeo(0.055 - i * 0.012, 0.042 - i * 0.01, 6, C, seed + 20 + i), STARE.skin); root.add(n); return n; });
  const knuckles = new THREE.InstancedMesh(jitterStone(0.04, 0x6c6254, seed + 9), STARE.skin, 6); root.add(knuckles);
  const base = SH.clone().add(v1.set(0, 0.04, -0.06)), rest = SH.clone().add(v1.set(0, 0.06, -0.5));
  // the whole body is drawn 1.25 times life size below (g.scale): gap 1.3 puts the neck joint 1.6 m
  // from your eye and the tip of the snout about 0.85 m from it (scares.md: never closer than 0.8 m)
  const rig = headRig({ root, head, jaw: m.jaw, neck, knuckles, base, rest, reach: 1.6, gap: 1.3, seed });
  // legs: hip -> knee (forward) -> hock (backward) -> long foot -> three toes
  const legs = [-1, 1].map((s) => {
    const parts = [limbGeo(0.07, 0.04, 6, C, seed + s), limbGeo(0.045, 0.03, 5, C, seed + s * 2), limbGeo(0.03, 0.022, 5, C, seed + s * 3)].map((geo) => { const x = new THREE.Mesh(geo, STARE.skin); root.add(x); return x; });
    const toes = new THREE.Group();
    for (const a of [-0.45, 0, 0.45]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.34, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.16), STARE.skin); t.rotation.y = a; toes.add(t); }
    root.add(toes);
    return { s, parts, toes, hip: new THREE.Vector3(s * 0.13, HIP - 0.02, 0.12) };
  });
  // arms: hang to the floor; four long fingers that curl and spread
  const arms = [-1, 1].map((s) => {
    const upper = new THREE.Mesh(limbGeo(0.05, 0.032, 5, C, seed + 5 + s), STARE.skin), fore = new THREE.Mesh(limbGeo(0.034, 0.022, 5, C, seed + 7 + s), STARE.skin);
    const hand = new THREE.Group(), fingers = [-0.42, -0.14, 0.14, 0.42].map((a, i) => { const f = finger(0.42 - Math.abs(i - 1.5) * 0.05, 0.014, STARE.skin, seed + i); f.a.rotation.z = a * 0.6; f.a.position.x = a * 0.06; hand.add(f.a); return f; });
    root.add(upper, fore, hand);
    return { s, upper, fore, hand, fingers, sh: new THREE.Vector3(s * 0.24, SH.y - 0.05, SH.z + 0.04) };
  });
  const drool = new Drool(m, seed); g.userData.drool = drool.mesh;
  Object.defineProperty(g.userData, 'onDrip', { set: (f) => { drool.onDrip = f; } });
  g.scale.setScalar(1.25);   // stooped under the 5 m roof and still a head taller than a doorway
  const st = { tq: -1, glow: 0.6, lean: 0, last: new THREE.Vector3(), speed: 0, gait: 0 };
  const knee = new THREE.Vector3(), hock = new THREE.Vector3(), foot = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), reachTo = new THREE.Vector3();

  g.userData.pose = (e, dt, ctx) => {
    const chase = e.state === 'chase', sniff = e.state === 'sniff' && e.close, alert = e.sees || chase || e.spilt, sus = e.state === 'investigate' || e.state === 'search';
    st.speed += (e.pos.distanceTo(st.last) / Math.max(dt, 1e-3) - st.speed) * Math.min(1, dt * 8); st.last.copy(e.pos);
    // ---- the eyes: a dull ember at rest, brighter when it hunts, a hard flare when it has your light
    v3.subVectors(ctx.player, e.pos);
    st.glow += ((e.sees || chase ? 1.6 : sus || sniff ? 1.0 : 0.65) - st.glow) * Math.min(1, dt * 6);
    const flick = 0.92 + 0.08 * Math.sin(ctx.t * 23 + seed * 3) * Math.sin(ctx.t * 7.1);
    amber.color.setRGB(1, 0.55 + 0.1 * st.glow, 0.18).multiplyScalar(Math.min(1.5, st.glow) * flick);
    for (const E of eyes) {   // the halo keeps a readable size as it walks away, larger in the dark, small up close
      E.halo.material.opacity = Math.min(1, (ctx.torch ? 0.45 : 0.75) * st.glow) * flick;
      E.halo.scale.setScalar((0.12 + 0.08 * st.glow) * (ctx.torch ? 1 : 1.5) * Math.max(sniff ? 0.75 : 1, v3.length() / 7));   // up close: two embers a hand's width from your eyes
    }
    const stoop = chase ? clamp((6 - v3.length()) / 3, 0, 1) : 0;
    // seen from dead ahead the long snout hides them: in a close-up they stand out on the skull
    lids.forEach((l, i) => {
      if (ctx.face) l.sock.position.set(l.s * 0.09, 0.085, 0.46); else l.sock.position.copy(l.home);
      l.ball.position.copy(l.sock.position); l.ball.position.z += ctx.face ? 0.028 : 0.012;
      eyes[i].halo.position.copy(l.ball.position).z += 0.015;
      if (ctx.face) eyes[i].halo.scale.setScalar(0.09);
    });
    st.lean += ((chase ? 0.22 : sniff ? 0.12 : sus ? 0.08 : 0) - st.lean) * Math.min(1, dt * 3);
    const jawOpen = chase ? 1.0 + 0.15 * Math.sin(ctx.t * 11) : sniff ? 0.55 + 0.2 * Math.sin(ctx.t * 0.7) : sus ? 0.45 : 0.22 + 0.1 * Math.max(0, Math.sin(ctx.t * 0.5 + seed));
    const { st: hs, apply } = rig(e, ctx, dt, sniff ? 'sniff' : alert ? 'alert' : 'idle', jawOpen, Math.sin(ctx.t * 0.6 + seed) * 0.08, stoop);
    drool.update(dt, v3.length() < 18 && g.visible, clamp(hs.jaw, 0, 1), sniff ? 1 : chase ? 0.8 : 0.35);
    // ---- the drawn pose, in 12 fps steps
    const tq = Math.floor(ctx.t * 12);
    if (tq === st.tq && !ctx.face) return;
    st.tq = tq;
    const breathe = Math.sin(ctx.t * (sniff ? 3.2 : 1.5) + seed) * 0.025;
    root.rotation.x = st.lean;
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
    hs && apply();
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
      span(A.upper, A.sh, elbow); span(A.fore, elbow, wrist);
      A.hand.position.copy(wrist); A.hand.quaternion.setFromUnitVectors(DOWN, v1.subVectors(wrist, elbow).normalize());
      const curl = lift ? -0.2 + 0.15 * Math.sin(ctx.t * 5 + A.s) : 0.35 + 0.25 * Math.sin(ctx.t * 2.3 + A.s * 2) * (Math.random() < 0.15 ? 2 : 1);
      A.fingers.forEach((f, i) => { f.a.rotation.x = curl * 0.6 + (lift ? 0 : 0.2); f.b.rotation.x = curl + Math.sin(ctx.t * 9 + i) * 0.05; f.a.rotation.z = (i - 1.5) * (lift ? 0.4 : 0.18); });
    }
  };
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
  const prof = []; for (let i = 0; i <= 30; i++) { const t = i / 30; prof.push(new THREE.Vector2(R(t), (0.5 - t) * 2.0)); }
  const torsoG = new THREE.LatheGeometry(prof, 10).rotateX(Math.PI / 2).scale(1.1, 0.9, 1);
  { const pp = torsoG.attributes.position; for (let i = 0; i < pp.count; i++) { const t = 0.5 - pp.getZ(i) / 2; pp.setY(i, pp.getY(i) - 0.1 * Math.sin(Math.PI * clamp(t, 0, 1))); } torsoG.computeVertexNormals(); }
  const torso = new THREE.Mesh(grime(torsoG, C, { dark: 0.65, seed, scale: 6, low: 0.3 }), LISTENER.skin); torso.position.y = 1.0; root.add(torso);
  const spine = new THREE.InstancedMesh(jitterStone(0.055, 0xa8987e, seed + 1), LISTENER.skin, 16);
  for (let i = 0; i < 16; i++) { const t = i / 15, z = (0.5 - t) * 2; spine.setMatrixAt(i, m4.makeTranslation(0, 1.0 + R(t) * 0.86 - 0.1 * Math.sin(Math.PI * t) + 0.02, z)); }
  root.add(spine);
  for (const s of [-1, 1]) { const hipBone = new THREE.Mesh(jitterStone(0.08, BONE, seed + s), LISTENER.skin); hipBone.position.set(s * 0.15, 1.12, 0.82); root.add(hipBone); }
  const tailCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.0, 1.0), new THREE.Vector3(0.1, 0.7, 1.5), new THREE.Vector3(-0.2, 0.2, 2.0), new THREE.Vector3(0.25, 0.03, 2.6)]);
  const tail = new THREE.Mesh(grime(new THREE.TubeGeometry(tailCurve, 20, 0.03, 5), C, { dark: 0.4, seed }), LISTENER.skin); root.add(tail);
  // the head: a smooth wrinkled dome, no eyes, splitting into the jaw; ear flaps at the back
  const LEN = 0.46, m = maw({ len: LEN, width: 0.26, seed, skin: C, bone: BONE, boneMat: LISTENER.skin, teeth: 13 });
  const head = m.head; root.add(head);
  const domeG = new THREE.IcosahedronGeometry(0.16, 2);
  { const pp = domeG.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      let x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const front = Math.max(0, z / 0.16);
      x *= 1.0 - 0.3 * front; y = y * (0.75 - 0.35 * front) + 0.03; z = z * 1.6 + 0.2;
      const w = Math.sin(x * 50 + y * 20) * Math.sin(z * 30) * 0.016 + Math.sin(z * 70 + x * 9) * 0.006; x += w; y += w;   // deep wrinkles
      if (y > 0 && Math.abs(x) < 0.03 && z > 0.05) y -= 0.02 * (1 - Math.abs(x) / 0.03);   // a groove down the middle where eyes should be
      pp.setXYZ(i, x, y, z);
    } domeG.computeVertexNormals(); }
  head.add(new THREE.Mesh(grime(domeG, 0x7d6e5c, { dark: 0.9, seed: seed + 3, scale: 14 }), LISTENER.skin));
  // two wet slits at the tip of the snout that flare when it smells (no eyes at all)
  const nostrils = [-1, 1].map((s) => { const n = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), MOUTH.throat); n.position.set(s * 0.03, -0.005, 0.5); n.scale.set(0.5, 0.35, 1.4); n.rotation.z = s * 1.2; head.add(n); return n; });
  const fanGeo = new THREE.CircleGeometry(0.22, 40, -0.15, 2.0);
  { const pp = fanGeo.attributes.position;
    for (let i = 1; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), a = Math.atan2(y, x), f = (((a + 0.15) / 2.0 * 6) % 1 + 1) % 1;
      const k = (0.7 + 0.3 * (1 - Math.sin(f * Math.PI))) * (Math.sin(a * 23 + seed) > 0.8 ? 0.8 : 1);
      pp.setXY(i, x * k, y * k);
    } }
  grime(fanGeo, 0x6e4a3a, { dark: 0.85, seed: seed + 9, scale: 18 });
  const fans = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.12, 0.08, 0.05); head.add(pivot);
    const fan = new THREE.Mesh(fanGeo, LISTENER.fan); fan.rotation.set(0, s * Math.PI / 2, 0); fan.scale.x = s; pivot.add(fan);
    return { s, pivot, yaw: 0, target: 0, hold: Math.random() };
  });
  const neck = [0, 1].map((i) => { const n = new THREE.Mesh(limbGeo(0.075 - i * 0.015, 0.055 - i * 0.012, 6, C, seed + 20 + i), LISTENER.skin); root.add(n); return n; });
  const knuckles = new THREE.InstancedMesh(jitterStone(0.045, 0xa8987e, seed + 9), LISTENER.skin, 7); root.add(knuckles);
  const base = new THREE.Vector3(0, 0.98, -1.0), rest = new THREE.Vector3(0, 0.55, -1.95);
  const rig = headRig({ root, head, jaw: m.jaw, neck, knuckles, base, rest, reach: 1.55, gap: 1.25, seed });   // snout tip ~0.8 m from your eye
  // four limbs: shoulder -> elbow high above the back -> long hand flat on the floor
  const limbs = [[-1, -0.78, -1.45, 1.05], [1, -0.78, -1.45, 1.05], [-1, 0.82, 1.3, 0.95], [1, 0.82, 1.3, 0.95]].map(([s, z, fz, fx], i) => {
    const upper = new THREE.Mesh(limbGeo(0.07, 0.045, 6, C, seed + i), LISTENER.skin), fore = new THREE.Mesh(limbGeo(0.045, 0.026, 5, C, seed + i + 9), LISTENER.skin);
    const hand = new THREE.Group();
    for (const a of [-0.6, -0.2, 0.2, 0.6]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.34, 3).rotateX(-Math.PI / 2).translate(0, 0, -0.17), LISTENER.skin); f.rotation.y = a; hand.add(f); }
    const joint = new THREE.Mesh(jitterStone(0.05, BONE, seed + i), LISTENER.skin);
    root.add(upper, fore, hand, joint);
    return { s, z, fz, fx, i, upper, fore, hand, joint, sh: new THREE.Vector3(s * 0.2, 1.0, z), foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, planted: false };
  });
  const drool = new Drool(m, seed); g.userData.drool = drool.mesh;
  Object.defineProperty(g.userData, 'onDrip', { set: (f) => { drool.onDrip = f; } });
  const st = { tq: -1, low: 0, lastPos: new THREE.Vector3(), speed: 0, shudder: 0 };
  const elbow = new THREE.Vector3(), home = new THREE.Vector3(), local = new THREE.Vector3();

  g.userData.pose = (e, dt, ctx) => {
    const chase = e.state === 'chase', sniff = e.state === 'sniff' && e.close, sus = e.hears || e.state === 'investigate' || e.state === 'search';
    // ---- feet: planted in the world, they jump to a new hold when the body has moved on (a scuttle)
    g.updateWorldMatrix(true, false);
    st.speed = st.lastPos.distanceTo(e.pos) / Math.max(dt, 1e-3); st.lastPos.copy(e.pos);
    let lifted = limbs.filter((L) => L.t < 1).length;
    for (const L of limbs) {
      home.set(L.s * L.fx, 0.02, L.fz - (st.speed > 0.5 ? 0.3 : 0)).applyMatrix4(g.matrixWorld);
      if (!L.planted || ctx.face) { L.foot.copy(home); L.planted = true; }
      if (L.t >= 1 && L.foot.distanceTo(home) > (chase ? 0.85 : 0.55) && lifted < 2 && ((L.i + Math.floor(ctx.t * 4)) % 2 === 0 || chase)) {
        L.from.copy(L.foot); L.to.copy(home).addScaledVector(v1.subVectors(home, L.foot).setY(0).normalize(), 0.3); L.t = 0; lifted++;
      }
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / (chase ? 0.1 : 0.17));
        L.foot.lerpVectors(L.from, L.to, L.t); L.foot.y = 0.02 + Math.sin(L.t * Math.PI) * (chase ? 0.45 : 0.35);
      }
    }
    v1.subVectors(ctx.player, e.pos);
    const d = v1.length(), toYou = Math.atan2(Math.sin(Math.atan2(-v1.x, -v1.z) - e.yaw), Math.cos(Math.atan2(-v1.x, -v1.z) - e.yaw));
    for (const F of fans) {   // ear flaps: each swivels on its own; both lock on you when it listens
      if (chase) F.target = F.s * 0.8;
      else if (sus || sniff) F.target = clamp(toYou, -1, 1) * 0.5 + F.s * 0.2;
      else if ((F.hold -= dt) <= 0) { F.hold = 0.3 + Math.random() * 1.4; F.target = (Math.random() - 0.5) * 1.4; }
      F.yaw = angleLerp(F.yaw, F.target, Math.min(1, dt * 18));
    }
    st.low += ((chase ? 0.15 : sniff ? 0.05 : sus ? 0.25 : 0) - st.low) * Math.min(1, dt * 4);
    const jawOpen = chase ? 1.1 + 0.2 * Math.sin(ctx.t * 17) : sniff ? 0.65 + 0.25 * Math.sin(ctx.t * 0.8) : sus ? 0.35 : 0.14 + 0.08 * Math.max(0, Math.sin(ctx.t * 0.7 + seed));
    const sway = (sus ? Math.sin(ctx.t * 2.4) * 0.35 : Math.sin(ctx.t * 0.8 + seed) * 0.28);
    const { st: hs, apply } = rig(e, ctx, dt, sniff ? 'sniff' : chase ? 'alert' : 'idle', jawOpen, sway, chase ? clamp((5 - d) / 2.5, 0, 1) : 0);
    drool.update(dt, d < 18 && g.visible, clamp(hs.jaw, 0, 1), sniff ? 1 : chase ? 0.8 : 0.45);
    // ---- the drawn pose, in 12 fps steps
    const tq = Math.floor(ctx.t * 12);
    if (tq === st.tq && !ctx.face) return;
    st.tq = tq;
    if (Math.random() < (sniff ? 0.03 : 0.008)) st.shudder = 4;
    const shake = st.shudder-- > 0 ? (Math.random() - 0.5) * 0.08 : 0;
    const breathe = Math.sin(ctx.t * (sus || sniff ? 4.5 : 2)) * 0.025;
    root.position.y = -st.low + breathe; root.rotation.x = chase ? 0.1 : 0; root.rotation.z = shake;
    torso.scale.set(1 + breathe * 1.5, 1 + breathe * 2.5, 1);
    for (const F of fans) F.pivot.rotation.set(chase ? -0.6 : 0.1, F.yaw, F.s * (chase ? 0.6 : 0.1) + Math.sin(ctx.t * 9 + F.s) * 0.04);
    const flare = sniff || sus ? 1 + 0.9 * Math.max(0, Math.sin(ctx.t * 7.5)) ** 4 : 1;
    for (const n of nostrils) n.scale.set(0.5 * flare, 0.35 * flare, 1.4);
    tail.rotation.y = Math.sin(ctx.t * 1.3 + seed) * 0.3; tail.rotation.x = -st.low * 0.3;
    if (ctx.face) { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); }
    apply();
    g.updateWorldMatrix(true, true);
    m4.copy(root.matrixWorld).invert();
    for (const L of limbs) {
      local.copy(L.foot).applyMatrix4(m4);
      const front = L.z < 0;
      elbow.addVectors(L.sh, local).multiplyScalar(0.5).add(v1.set(L.s * 0.3, (front ? 0.85 : 0.65) - st.low * 0.5, front ? -0.1 : 0.15));
      span(L.upper, L.sh, elbow); span(L.fore, elbow, local); L.joint.position.copy(elbow);
      L.hand.position.copy(local); L.hand.rotation.y = L.s * 0.5 + (front ? 0 : Math.PI);
    }
  };
  return g;
}
