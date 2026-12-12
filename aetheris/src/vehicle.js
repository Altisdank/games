// The Aether-Skiff: magnetic hover-drift craft.
// Forward is -Z at yaw 0. Physics are deliberately "arcade-harmonic":
// low lateral grip while drifting, a hover spring over terrain, and a Flow meter
// that charges from slip + resonance gates and is spent as boost.
import * as THREE from 'three';
import { clamp, damp } from './util.js';
import { STALL_Z, centerX } from './world.js';

export const SKIFF_COLORS = [0x4be3ff, 0xffb14b, 0xc77dff, 0x7dffa1, 0xff6b8b, 0xfff36b];

export function createSkiffMesh(accent = SKIFF_COLORS[0]) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1c2a33, metalness: 0.9, roughness: 0.28 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 1, roughness: 0.2 });
  const glow = new THREE.MeshBasicMaterial({ color: accent });

  // Hull: a capsule sculpted into a tapered, flat-bellied blade.
  const hullGeo = new THREE.CapsuleGeometry(1, 3.6, 8, 20); hullGeo.rotateX(Math.PI / 2);
  const p = hullGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), t = clamp((-z + 2.8) / 5.6, 0, 1);         // 0 tail .. 1 nose
    const taper = 1 - 0.72 * t * t;
    let y = p.getY(i) * 0.42 * (1 - 0.5 * t);
    if (y < 0) y *= 0.45;
    p.setXYZ(i, p.getX(i) * 1.15 * taper, y, z * 1.25 - 0.4 * t);
  }
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, hullMat); hull.castShadow = true; g.add(hull);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.38 }));
  canopy.scale.set(0.95, 0.75, 1.9); canopy.position.set(0, 0.22, 0.25); g.add(canopy);

  // Outrigger mag-pods on swept struts.
  const podGeo = new THREE.CapsuleGeometry(0.26, 2.3, 6, 12); podGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.33, 0.028, 8, 24);
  const thrusters = [];
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, trimMat); pod.position.set(s * 2.05, -0.08, 0.9); pod.castShadow = true; g.add(pod);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.9), hullMat);
    strut.position.set(s * 1.25, -0.02, 0.7); strut.rotation.y = s * 0.35; strut.castShadow = true; g.add(strut);
    for (const z of [-0.2, 0.9, 2.0]) { const r = new THREE.Mesh(ringGeo, glow); r.position.set(s * 2.05, -0.08, z); g.add(r); }
    const th = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), glow.clone()); th.position.set(s * 2.05, -0.08, 2.32); g.add(th); thrusters.push(th);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 1.1), hullMat); fin.position.set(s * 0.55, 0.45, 2.5); fin.rotation.z = -s * 0.35; g.add(fin);
  }
  const main = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), glow.clone()); main.position.set(0, 0.05, 3.42); g.add(main); thrusters.push(main);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 4.4), glow); spine.position.set(0, 0.36, 0.6); g.add(spine);

  // Soft underglow disc (the mag-field kissing the ground).
  const under = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.9; g.add(under);

  // Cockpit interior (only shown in first-person intro).
  const cockpit = new THREE.Group(); cockpit.visible = false; g.add(cockpit);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.34), new THREE.MeshStandardMaterial({ color: 0x10161b, metalness: 0.6, roughness: 0.6 }));
  dash.position.set(0, 0.36, -0.82); dash.rotation.x = 0.5; cockpit.add(dash);
  for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), trimMat); rail.position.set(s * 0.62, 0.55, -0.4); rail.rotation.x = 0.12; cockpit.add(rail); }
  const switches = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
    m.position.set((i - 1) * 0.26, 0.47, -0.8); m.rotation.x = -0.45; m.userData.sw = i; m.renderOrder = 10;
    cockpit.add(m); switches.push(m);
  }
  const headlight = new THREE.SpotLight(0xcfeaff, 0, 90, 0.5, 0.6, 1.6);
  headlight.position.set(0, 0.3, -2.5); headlight.target.position.set(0, -1.2, -20); g.add(headlight, headlight.target);

  g.userData = { spine, thrusters, under, cockpit, switches, headlight, accent: new THREE.Color(accent), glow };
  return g;
}

const fwd = new THREE.Vector3(), right = new THREE.Vector3(), n = new THREE.Vector3();

export class Skiff {
  constructor(world, accent) {
    this.world = world;
    this.group = createSkiffMesh(accent);
    this.group.rotation.order = 'YXZ';
    this.pos = this.group.position;
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.yawVel = 0; this.pitch = 0; this.roll = 0;
    this.ignition = 0;        // 0..3 switches flipped
    this.power = 0;           // smoothed drive power 0..1
    this.flow = 0; this.boosting = false; this.boostT = 0;
    this.speed = 0; this.slip = 0; this.noise = 0; this.stalled = false;
    this.occupied = true;
    const d = world.deck;
    this.pos.set(d.x, d.y + 1.2, 42);
  }
  get forward() { return fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  addImpulse(v) { this.vel.add(v); this.yawVel += (Math.random() - 0.5) * 3; }

  update(dt, input) {
    const w = this.world;
    const ctl = this.occupied && this.ignition >= 3;
    const emStall = this.pos.z < STALL_Z;
    this.stalled = emStall;
    this.power = damp(this.power, ctl && !emStall ? 1 : 0, emStall ? 1.2 : 2.5, dt);

    const ix = ctl ? input.x : 0, iy = ctl ? input.y : 0;
    const steer = 1.45 * (0.55 + 0.45 * clamp(this.speed / 25, 0, 1)) * this.power;
    this.yawVel = damp(this.yawVel, -ix * steer * (input.drift && ctl ? 1.35 : 1), 6, dt);
    this.yaw += this.yawVel * dt;
    // Gentle help: while nobody is steering, the nose eases round with the canyon.
    if (ctl && !emStall && ix === 0 && !input.drift && this.speed > 8 && this.pos.z < 0) {
      const d = Math.atan2(this.pos.x - centerX(this.pos.z - 45), 45) - this.yaw;
      this.yaw += clamp(Math.atan2(Math.sin(d), Math.cos(d)), -0.8 * dt, 0.8 * dt);
    }
    fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let vf = this.vel.dot(fwd), vr = this.vel.dot(right);
    // Harmonic Flow boost
    this.boosting = ctl && input.boost && this.flow > 0.02 && this.power > 0.5;
    this.boostT = damp(this.boostT, this.boosting ? 1 : 0, 4, dt);
    if (this.boosting) this.flow = Math.max(0, this.flow - dt * 0.22);
    const accel = (iy >= 0 ? 38 : 20) * iy * this.power + this.boostT * 24 * this.power;
    vf += accel * dt;
    vf -= vf * 0.68 * dt;
    const drifting = ctl && input.drift;
    vr -= vr * Math.min(1, (drifting ? 0.9 : 3.6) * dt);
    this.slip = Math.abs(vr);
    this.vel.x = fwd.x * vf + right.x * vr; this.vel.z = fwd.z * vf + right.z * vr;
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // Flow charges from sideways slip at speed, and trickles in when flying fast.
    if (ctl && this.power > 0.5) this.flow = clamp(this.flow + dt * (this.slip * this.speed * 0.00045 + (this.speed > 38 ? 0.012 : -0.01)), 0, 1);

    // Horizontal move with canyon-wall + box collision.
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (w.wallFactor(nx, nz) > 0.2) {
      w.wallNormal(nx, nz, n);
      const vn = this.vel.x * n.x + this.vel.z * n.z;
      if (vn < 0) { this.vel.x -= 1.5 * vn * n.x; this.vel.z -= 1.5 * vn * n.z; this.vel.multiplyScalar(0.82); this.hit = Math.min(1, -vn / 20); }
      nx = this.pos.x + n.x * 0.15; nz = this.pos.z + n.z * 0.15;
    }
    this.pos.x = nx; this.pos.z = nz;
    const hitN = w.resolveCircle(this.pos, 2.3, this.pos.y - 0.8, this.pos.y + 1);
    if (hitN) {
      const vn = this.vel.x * hitN.x + this.vel.z * hitN.z;
      if (vn < 0) { this.vel.x -= 1.4 * vn * hitN.x; this.vel.z -= 1.4 * vn * hitN.z; this.hit = Math.min(1, -vn / 20); }
    }

    // Hover spring / gravity.
    const ground = w.groundAt(this.pos.x, this.pos.z, this.pos.y);
    const rest = ground + 0.95, hoverH = ground + 0.95 + 1.5 * this.power;
    const k = clamp((hoverH + 5 - this.pos.y) / 5, 0, 1) * this.power;
    const ay = (-26 + 13 * this.power) * (1 - k) + ((hoverH - this.pos.y) * 26 - this.vel.y * 7) * k;
    this.vel.y += ay * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y < rest) { this.pos.y = rest; if (this.vel.y < 0) this.vel.y = 0; }
    if (this.power < 0.1 && this.pos.y <= rest + 0.01) { this.vel.x *= 1 - Math.min(1, 4 * dt); this.vel.z *= 1 - Math.min(1, 4 * dt); }

    // Attitude: follow the slope, bank into turns.
    const hF = w.groundAt(this.pos.x + fwd.x * 3, this.pos.z + fwd.z * 3, this.pos.y), hB = w.groundAt(this.pos.x - fwd.x * 3, this.pos.z - fwd.z * 3, this.pos.y);
    const slope = clamp(Math.atan2(hF - hB, 6), -0.5, 0.5) * clamp(1 - (this.pos.y - hoverH) / 4, 0, 1);
    this.pitch = damp(this.pitch, slope + clamp(this.vel.y * 0.012, -0.3, 0.3), 5, dt);
    this.roll = damp(this.roll, this.yawVel * 0.42 - vr * 0.012, 6, dt);
    this.group.rotation.set(this.pitch, this.yaw, this.roll);

    this.noise = clamp((Math.abs(iy) * 0.45 + this.speed / 80 * 0.5 + this.boostT * 0.35) * this.power, 0, 1);
    this.applyVisuals(this.power, this.boostT, this.flow);
  }

  applyVisuals(power, boost, flow, abyss = this.world.state.abyss) {
    const u = this.group.userData;
    for (const t of u.thrusters) t.material.color.copy(u.accent).multiplyScalar(0.25 + power * (0.6 + boost * 2.2));
    u.under.material.opacity = 0.03 + 0.09 * power + 0.16 * boost;
    u.under.scale.setScalar(1 + boost * 0.4 + flow * 0.2);
    u.headlight.intensity = Math.max(power, 0.35) * abyss * 3000;   // the lamp survives the stall
  }
}
