// The Aether-Skiff: magnetic hover-drift craft.
// Forward is -Z at yaw 0. Physics are deliberately "arcade-harmonic":
// low lateral grip while drifting, a hover spring over terrain, and a Flow meter
// that charges from slip + resonance gates and is spent as boost.
import * as THREE from 'three';
import { clamp, damp } from './util.js';
import { STALL_Z, centerX } from './world.js';
import { TUNE } from './tuning.js';
import { patchLook, LOOK } from './look.js';

// Painted stripes, one per player: pigments, not neon (oxide red is kept for danger).
export const SKIFF_COLORS = [0xb9823f, 0x4f7a68, 0x7c93a0, 0x3f6a70, 0xa8643a, 0xcfc6ae];

function dialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e4dac0'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  g.strokeStyle = '#14100e'; g.lineWidth = 3; g.stroke();
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + i * 0.15); g.lineWidth = i % 5 ? 2 : 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.lineTo(64 + Math.cos(a) * (i % 5 ? 42 : 36), 64 + Math.sin(a) * (i % 5 ? 42 : 36)); g.stroke(); }
  g.strokeStyle = '#8e2f22'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 46, Math.PI * 2.0, Math.PI * 2.25); g.stroke();
  g.fillStyle = '#14100e'; g.font = 'italic 16px Georgia, serif'; g.textAlign = 'center'; g.fillText('AETHER', 64, 98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// remote: a friend's skiff. No cockpit (nobody sees it) and no headlight: one more light rebuilds every shader.
export function createSkiffMesh(accent = SKIFF_COLORS[0], { remote = false } = {}) {
  const g = new THREE.Group();
  const hullMat = patchLook(new THREE.MeshStandardMaterial({ color: 0xb9ab8c, metalness: 0.15, roughness: 0.55 }));
  const ironMat = patchLook(new THREE.MeshStandardMaterial({ color: 0x3a302a, metalness: 0.6, roughness: 0.5 }));
  const brass = patchLook(new THREE.MeshStandardMaterial({ color: 0xb9823f, metalness: 0.85, roughness: 0.32 }));
  const paint = patchLook(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 }));
  const fire = new THREE.MeshBasicMaterial({ color: 0xff9a45 });
  const jetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    uniforms: { uT: LOOK.uTime, uP: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uP; varying vec2 vUv;
      void main(){ float y = 1.0 - vUv.y; float f = 0.75 + 0.25 * sin(uT * 40.0 + vUv.x * 30.0 + y * 8.0);
        float a = pow(1.0 - y, 2.2) * f * uP * 0.7;
        vec3 c = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.85, 0.55), pow(1.0 - y, 4.0));
        gl_FragColor = vec4(c * a, 1.0); }`,
  });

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
  // a dark belly and a painted keel stripe
  const belly = new THREE.Mesh(hullGeo, ironMat); belly.scale.set(0.97, 0.75, 0.98); belly.position.y = -0.06; g.add(belly);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x24302f, metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.62 }));
  canopy.scale.set(0.95, 0.75, 1.9); canopy.position.set(0, 0.22, 0.25); g.add(canopy);

  // Outrigger mag-pods on swept struts, brass banded, with fire in the nozzles.
  const podGeo = new THREE.CapsuleGeometry(0.26, 2.3, 6, 12); podGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.29, 0.045, 6, 18);
  const thrusters = [], nozzles = [];
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, ironMat); pod.position.set(s * 2.05, -0.08, 0.9); pod.castShadow = true; g.add(pod);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.9), ironMat);
    strut.position.set(s * 1.25, -0.02, 0.7); strut.rotation.y = s * 0.35; strut.castShadow = true; g.add(strut);
    for (const z of [-0.2, 0.9, 2.0]) { const r = new THREE.Mesh(ringGeo, brass); r.position.set(s * 2.05, -0.08, z); g.add(r); }
    const th = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), fire.clone()); th.position.set(s * 2.05, -0.08, 2.33); g.add(th); thrusters.push(th);
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.19, 1.6, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.8), jetMat); jet.position.set(s * 2.05, -0.08, 2.35); g.add(jet); nozzles.push(jet);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 1.1), paint); fin.position.set(s * 0.55, 0.45, 2.5); fin.rotation.z = -s * 0.35; g.add(fin);
  }
  const main = new THREE.Mesh(new THREE.CircleGeometry(0.36, 18), fire.clone()); main.position.set(0, 0.05, 3.42); g.add(main); thrusters.push(main);
  { const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.4, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 1.2), jetMat); jet.position.set(0, 0.05, 3.44); g.add(jet); nozzles.push(jet); }
  const exhaust = { material: jetMat, scale: new THREE.Vector3(), jets: nozzles };
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 4.4), paint); spine.position.set(0, 0.37, 0.6); g.add(spine);

  // Dust kicked up under the hull (normal blending: a soft brown shadow, not a glow).
  const dc = document.createElement('canvas'); dc.width = dc.height = 64;
  const dg = dc.getContext('2d'), grad = dg.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(60,40,24,.85)'); grad.addColorStop(0.6, 'rgba(90,64,40,.35)'); grad.addColorStop(1, 'rgba(90,64,40,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, 64, 64);
  const under = new THREE.Mesh(new THREE.CircleGeometry(2.8, 24),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.4, depthWrite: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.9; g.add(under);

  if (remote) { g.userData = { spine, thrusters, under, accent: new THREE.Color(accent), exhaust }; return g; }

  // Cockpit interior (only shown in first-person intro): a brass and timber dash, two dials, three levers.
  const cockpit = new THREE.Group(); cockpit.visible = false; g.add(cockpit);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.7 });
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.4), wood);
  dash.position.set(0, 0.36, -0.82); dash.rotation.x = 0.5; cockpit.add(dash);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.17, 0.03, 0.04), brass); lip.position.set(0, 0.43, -0.98); lip.rotation.x = 0.5; cockpit.add(lip);
  const dialMat = new THREE.MeshStandardMaterial({ map: dialTexture(), roughness: 0.5 });
  const dials = [-1, 1].map((s) => {
    const d = new THREE.Group(); d.position.set(s * 0.42, 0.45, -0.86); d.rotation.x = -0.9; cockpit.add(d);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), dialMat); d.add(face);
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 5, 20), brass); d.add(bez);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.06, 0.004).translate(0, 0.03, 0.004), new THREE.MeshBasicMaterial({ color: 0x8e2f22 })); d.add(needle);
    return needle;
  });
  for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.2), brass); rail.position.set(s * 0.62, 0.55, -0.4); rail.rotation.x = 0.12; cockpit.add(rail); }
  const switches = [];
  for (let i = 0; i < 3; i++) {
    const base = new THREE.Group(); base.position.set((i - 1) * 0.2, 0.43, -0.8); base.rotation.x = -0.45; cockpit.add(base);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.09), brass); base.add(plate);
    const lever = new THREE.Group(); lever.rotation.x = 0.6; base.add(lever);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 6).translate(0, 0.06, 0), brass); lever.add(stalk);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshStandardMaterial({ color: 0xdcd3bc, roughness: 0.4, emissive: 0x2a2014 }));
    knob.position.y = 0.13; lever.add(knob);
    const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3a1a10 }));
    pilot.position.set(0.04, 0.012, 0.03); base.add(pilot);
    knob.userData.sw = i;
    knob.userData.flip = () => { lever.rotation.x = -0.6; pilot.material.color.setHex(0xffa257); knob.material.emissive.setHex(0x5a3010); };
    switches.push(knob);
  }
  const headlight = new THREE.SpotLight(0xffe2b8, 0, 90, 0.5, 0.6, 1.6);
  headlight.position.set(0, 0.3, -2.5); headlight.target.position.set(0, -1.2, -20); g.add(headlight, headlight.target);

  g.userData = { spine, thrusters, under, cockpit, switches, headlight, accent: new THREE.Color(accent), exhaust, dials };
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
    this.flight = false; this.alt = 0;   // true lift, earned with the Anchor Shard
    this.summon = null;
    const d = world.deck;
    this.pos.set(d.x, d.y + 1.2, 42);
  }
  get forward() { return fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  // Fly in from the sky and park at (x, z).
  call(x, z, yaw) {
    const to = new THREE.Vector3(x, this.world.terrainHeight(x, z) + 1.2, z);
    const from = to.clone().add(new THREE.Vector3(Math.sin(yaw) * 70, 55, Math.cos(yaw) * 70));
    this.summon = { from, to, t: 0 }; this.pos.copy(from); this.yaw = yaw; this.vel.set(0, 0, 0); this.speed = 0;
  }

  // A friend's sonic push. Never faster than the skiff can fly by itself with full boost, or than it already was.
  // Upward the same: a pulse from below lifts it, it does not throw it into the sky.
  addImpulse(v) {
    const top = Math.max(95, Math.hypot(this.vel.x, this.vel.z)), up = Math.max(12, this.vel.y);
    this.vel.add(v); this.yawVel += (Math.random() - 0.5) * 3;
    const s = Math.hypot(this.vel.x, this.vel.z); if (s > top) { this.vel.x *= top / s; this.vel.z *= top / s; }
    this.vel.y = Math.min(this.vel.y, up);
  }

  update(dt, input) {
    const w = this.world;
    if (this.summon) {
      const s = this.summon; s.t = Math.min(1, s.t + dt / 2.6);
      this.pos.lerpVectors(s.from, s.to, 1 - (1 - s.t) ** 3);
      this.group.rotation.set(0, this.yaw, 0); this.applyVisuals(1, 1 - s.t, 0);
      if (s.t >= 1) this.summon = null;
      return;
    }
    const ctl = this.occupied && this.ignition >= 3;
    const flying = ctl && this.flight;
    const emStall = !this.flight && this.pos.z < STALL_Z;   // true flight is past the fog's reach
    this.stalled = emStall;
    this.power = damp(this.power, ctl && !emStall ? 1 : 0, emStall ? 1.2 : 2.5, dt);

    const ix = ctl ? input.x : 0, iy = ctl ? input.y : 0;
    const steer = 1.45 * (0.55 + 0.45 * clamp(this.speed / 25, 0, 1)) * this.power;
    this.yawVel = damp(this.yawVel, -ix * steer * (input.drift && ctl && !flying ? 1.35 : 1), 6, dt);
    this.yaw += this.yawVel * dt;
    // Gentle help: while nobody is steering, the nose eases round with the canyon.
    if (ctl && !flying && !emStall && ix === 0 && !input.drift && this.speed > 8 && this.pos.z < 0) {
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
    const drifting = ctl && input.drift && !flying;
    vr -= vr * Math.min(1, (drifting ? 0.9 : 3.6) * dt);
    this.slip = Math.abs(vr);
    this.vel.x = fwd.x * vf + right.x * vr; this.vel.z = fwd.z * vf + right.z * vr;
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // Flow charges from sideways slip at speed, and trickles in when flying fast.
    if (ctl && this.power > 0.5) this.flow = clamp(this.flow + dt * (this.slip * this.speed * 0.00045 + (this.speed > 38 ? 0.012 : -0.01)), 0, 1);

    // Horizontal move with canyon-wall + box collision.
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (w.wallFactor(nx, nz) > 0.2 && !(flying && w.terrainHeight(nx, nz) < this.pos.y - 1.5)) {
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
    let ay = (-26 + 13 * this.power) * (1 - k) + ((hoverH - this.pos.y) * 26 - this.vel.y * 7) * k;
    if (flying) {
      this.alt = clamp(this.alt + ((input.drift ? 1 : 0) - (input.crouch ? 1 : 0)) * TUNE.flight.climb * dt, hoverH, TUNE.flight.ceiling);
      ay = (this.alt - this.pos.y) * 8 - this.vel.y * 5;
    }
    this.vel.y += ay * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y < rest) { this.pos.y = rest; if (this.vel.y < 0) this.vel.y = 0; }
    if (this.power < 0.1 && this.pos.y <= rest + 0.01) { this.vel.x *= 1 - Math.min(1, 4 * dt); this.vel.z *= 1 - Math.min(1, 4 * dt); }

    // Attitude: follow the slope, bank into turns.
    const hF = w.groundAt(this.pos.x + fwd.x * 3, this.pos.z + fwd.z * 3, this.pos.y), hB = w.groundAt(this.pos.x - fwd.x * 3, this.pos.z - fwd.z * 3, this.pos.y);
    const slope = flying ? 0 : clamp(Math.atan2(hF - hB, 6), -0.5, 0.5) * clamp(1 - (this.pos.y - hoverH) / 4, 0, 1);
    this.pitch = damp(this.pitch, slope + clamp(this.vel.y * 0.012, -0.3, 0.3), 5, dt);
    this.roll = damp(this.roll, this.yawVel * 0.42 - vr * 0.012, 6, dt);
    this.group.rotation.set(this.pitch, this.yaw, this.roll);

    this.noise = clamp((Math.abs(iy) * 0.45 + this.speed / 80 * 0.5 + this.boostT * 0.35) * this.power, 0, 1);
    this.applyVisuals(this.power, this.boostT, this.flow);
  }

  applyVisuals(power, boost, flow, abyss = this.world.state.abyss) {
    const u = this.group.userData;
    for (const t of u.thrusters) t.material.color.setRGB(1, 0.55, 0.22).multiplyScalar(0.1 + power * (0.35 + boost * 0.5));
    u.exhaust.material.uniforms.uP.value = power * (0.5 + boost * 0.8);
    for (const j of u.exhaust.jets) j.scale.set(1, 1, 0.4 + power * 0.6 + boost * 1.2);
    u.under.material.opacity = (0.12 + 0.3 * power) * (1 - abyss * 0.5);
    u.under.scale.setScalar(1 + boost * 0.4 + flow * 0.2);
    u.headlight.intensity = Math.max(power, 0.35) * abyss * 3000;   // the lamp survives the stall
    u.dials[0].rotation.z = 2.2 - power * 2.6 - this.speed * 0.02; u.dials[1].rotation.z = 2.2 - flow * 3.8;
  }
}
