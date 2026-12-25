// On-foot exploration with a physical plasma torch.
// The torch is a real shadow-casting PointLight with layered flicker, so ruins
// throw moving shadows as you walk.
import * as THREE from 'three';
import { clamp, damp, sstep } from './util.js';
import { TUNE } from './tuning.js';
import { settings } from './settings.js';
import { Hands } from './hands.js';

// The light sits beside the head, a little behind the eye, so the nearest wall is never a hand's width from it
// (look.js also clamps point-light falloff under a metre). No shadows: beside the eye they barely show and cost six renders.
const STRIKE = 0.6;   // seconds: two sparks that fail, then it catches and flares
const EYE_LIGHT = new THREE.Vector3(0.28, 0.02, 0.12);

// A tallow torch: wooden shaft, a sooty cloth head, a flame of three crossed noise-scrolled quads and rising embers.
export function createTorch({ mobile = false } = {}) {
  const g = new THREE.Group();
  // Unlit: the light sits right beside it and would make it glow.
  const wood = new THREE.MeshBasicMaterial({ color: 0x3a2416 });
  const cloth = new THREE.MeshBasicMaterial({ color: 0x1e140e });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.56, 7), wood);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.12, 8), cloth); head.position.y = 0.3;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 4, 10), new THREE.MeshBasicMaterial({ color: 0x6a4a2c }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.23;
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uOn: { value: 1 } },
    vertexShader: `uniform float uT; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position;
      float k = uv.y * uv.y; p.x += sin(uT * 9.0 + p.y * 22.0) * 0.02 * k; p.z += cos(uT * 7.0 + p.y * 18.0) * 0.015 * k;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uOn; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = vUv; float x = abs(p.x - 0.5) * 2.0;
        float turb = n(vec2(p.x * 5.0, p.y * 4.0 - uT * 5.0)) * 0.6 + n(vec2(p.x * 11.0, p.y * 9.0 - uT * 9.0)) * 0.4;
        float width = mix(0.95, 0.0, pow(p.y, 0.8)) * (0.75 + 0.5 * turb);
        float body = 1.0 - smoothstep(width * 0.55, width, x);
        body *= smoothstep(0.0, 0.12, p.y) * (1.0 - smoothstep(0.55, 1.0, p.y + turb * 0.25));
        float core = (1.0 - smoothstep(0.0, width * 0.45, x)) * (1.0 - smoothstep(0.1, 0.45, p.y));
        vec3 c = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.62, 0.25), turb) * body + vec3(1.0, 0.86, 0.6) * core;
        c *= mix(1.0, 0.35, smoothstep(0.55, 0.9, p.y));   // the sooty tip
        gl_FragColor = vec4(c * uOn * 0.85, 1.0); }`,
  });
  const fl = new THREE.Group(); fl.position.y = 0.36;
  const quad = new THREE.PlaneGeometry(0.1, 0.24).translate(0, 0.12, 0);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(quad, flameMat); m.rotation.y = i * Math.PI / 3; fl.add(m); }
  // embers: twelve sparks that rise and fade
  const EN = 12, ePos = new Float32Array(EN * 3), eSeed = [];
  for (let i = 0; i < EN; i++) eSeed.push(Math.random());
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffa04a, size: 0.012, map: sparkTexture(), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  embers.frustumCulled = false; embers.position.y = 0.4;
  g.add(handle, head, band, fl, embers);
  const light = new THREE.PointLight(0xffa257, 0, 70, 1.5);
  g.userData.light = light;
  let level = 0, gutter = 0, strike = 0, was = false;
  g.userData.settle = (on) => { was = on; strike = 0; level = on ? 1 : 0; };   // lit (or out) from the first frame, no strike
  g.userData.update = (dt, time, on, power = 90) => {
    const calm = settings.calm;
    if (on && !was && !calm) strike = STRIKE;
    was = on; strike = on ? Math.max(0, strike - dt) : 0;
    const s = STRIKE - strike;
    if (strike > 0) level = s < 0.09 ? 0.25 : s < 0.2 ? 0.04 : s < 0.29 ? 0.28 : s < 0.36 ? 0.08 : 0.08 + 1.1 * sstep(0.36, 0.52, s);
    else level += ((on ? 1 : 0) - level) * Math.min(1, dt * 8);
    // 15% flicker from a sine stack, and now and then an 80 ms gutter
    if (gutter > 0) gutter -= dt; else if (!calm && Math.random() < dt * 0.25) gutter = 0.08;
    const f = (0.85 + 0.07 * Math.sin(time * 17.3) + 0.05 * Math.sin(time * 41.7 + 1.3) + 0.03 * Math.sin(time * 7.1)) * (gutter > 0 ? 0.72 : 1);
    light.intensity = power * f * level;
    light.position.set(EYE_LIGHT.x + Math.sin(time * 9) * 0.015, EYE_LIGHT.y, EYE_LIGHT.z + Math.cos(time * 7.3) * 0.015);
    flameMat.uniforms.uT.value = time; flameMat.uniforms.uOn.value = level * (gutter > 0 ? 0.7 : 1);
    fl.scale.set(1, 0.85 + 0.3 * f, 1); fl.visible = level > 0.03; embers.visible = level > 0.03 || strike > 0;
    const burst = strike > 0 ? 1 + 1.4 * (strike / STRIKE) : 1;
    for (let i = 0; i < EN; i++) {
      const t = (time * (0.5 + eSeed[i] * 0.6) + eSeed[i]) % 1;
      ePos[i * 3] = Math.sin(eSeed[i] * 40 + t * 6) * 0.05 * t * burst; ePos[i * 3 + 1] = t * 0.5; ePos[i * 3 + 2] = Math.cos(eSeed[i] * 30 + t * 5) * 0.05 * t * burst;
    }
    eg.attributes.position.needsUpdate = true; embers.material.opacity = strike > 0 ? 0.9 : 0.9 * Math.min(1, level); embers.material.size = 0.012 * burst;
  };
  return g;
}

// A spark: a soft round dot, so the embers are not little squares.
function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), fill = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fill.addColorStop(0, '#fff'); fill.addColorStop(0.45, '#fff'); fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Dark twisted hemp, drawn once. Unlit: the torch beside the hand would turn it into a glowing beam.
function ropeTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32); g.strokeStyle = '#777'; g.lineWidth = 5;
  for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * 16); g.lineTo(32, i * 16 + 16); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class OnFoot {
  constructor(world, camera, mobile) {
    this.zone = world; this.camera = camera;     // zone: the surface world or the Hollow
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.active = false; this.mantleT = 0; this.grounded = false; this.torchOn = true; this.crouching = false;
    this.noise = 0; this.stride = 0; this.sound = 'still'; this.onStep = null; this.onRope = null; this.onLand = null;
    this.daze = 0;         // seconds after a fall into a pit during which you can only look
    this.steps = 0;        // counts every step taken (the maze listens for steps on planks)
    this.safe = new THREE.Vector3(); this.fellAt = new THREE.Vector3();   // fellAt: where the last fall began to count
    this.rope = null; this.aim = null; this.aimFar = null; this.coyote = 0; this.buffer = 0; this.eye = TUNE.foot.eye;
    this.torch = createTorch({ mobile });
    this.hands = new Hands(camera, this.torch); this.hands.rig.visible = false;
    this.light = this.torch.userData.light; camera.add(this.light);
    // With the torch out in the maze: just enough to make out the floor at your feet.
    this.dim = new THREE.PointLight(0xb8b0a0, 0, TUNE.maze.dimRange, 1); this.dim.position.set(0, 0.2, -1.6); this.dimZ = -1.6; camera.add(this.dim);   // a little ahead, so the floor in front catches it
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.008, 1, 5, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ map: ropeTexture(), color: 0x4a3420 }));
    this.line.visible = false; this.line.frustumCulled = false;
    this.held = false;     // something has hold of you: you can look, not move (set by the maze)
    this.spent = false;    // the rope let go at the hook: no new grab until you have stood on something
    this.fear = 0;         // 0..1, how much the hands shake (set by the maze)
    this.slip = new THREE.Vector3(); this.slipT = 0; this.bobAmp = 0; this.creepAmp = 0; this.creep = 0;
  }
  enter(x, z, yaw) {
    this.place(x, this.zone.groundAt(x, z, this.zone.groundAt(x, z) + 1), z, yaw);
    this.active = true; this.hands.rig.visible = true; this.hands.reset(); this.torch.userData.settle(this.torchOn);
  }
  place(x, y, z, yaw = this.yaw) {
    this.pos.set(x, y, z); this.safe.copy(this.pos); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0; this.rope = this.aim = this.aimFar = null; this.line.visible = false; this.grounded = true;
    this.held = this.spent = this.jumping = false; this.mantleT = this.slipT = this.buffer = 0;
  }
  // Lights are only turned down, never hidden: a change in their number rebuilds every shader.
  leave() { this.active = this.hands.rig.visible = false; this.light.intensity = this.dim.intensity = 0; this.rope = this.aim = this.aimFar = null; this.line.visible = false; }
  get inMaze() { return !!this.zone.inMaze?.(this.pos); }

  // The hook that would be grabbed: ahead of where you look (pitch counts), above you, at a comfortable
  // rope length. The current aim is kept unless another scores clearly better, so the reticle does not flicker.
  // A hook just out of reach becomes aimFar: the grey "out of reach" reticle.
  findAnchor() {
    this.aimFar = null;
    if (this.zone.ropeOk && !this.zone.ropeOk(this.pos)) return null;
    const R = TUNE.rope, cp = Math.cos(this.pitch);
    const fx = -Math.sin(this.yaw) * cp, fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * cp;
    let best = null, score = 1e9, keep = 1e9, far = null, farScore = 1e9;
    for (const a of this.zone.anchors) {
      if (this.zone.anchorOk && !this.zone.anchorOk(a, this.pos)) continue;
      const dx = a.x - this.pos.x, dy = a.y - this.pos.y - 1.5, dz = a.z - this.pos.z;
      const hd = Math.hypot(dx, dz), d = Math.hypot(hd, dy);
      if (dy < R.minUp || d > R.farRange) continue;
      // A hook straight overhead only wins when nothing lies ahead.
      const ahead = Math.max((dx * fx + dy * fy + dz * fz) / d, hd < 6 ? 0.5 : -1);
      if (ahead < 0.35) continue;
      const sc = (1 - ahead) * 45 + Math.abs(Math.min(d, R.range) - R.idealDist);
      if (d > R.range) { if (sc < farScore) { farScore = sc; far = a; } continue; }
      if (a === this.aim) keep = sc;
      if (sc < score) { score = sc; best = a; }
    }
    if (keep < 1e9 && score > keep - R.stick) best = this.aim;
    if (!best) this.aimFar = far;
    return best;
  }

  attach(a) {
    const R = TUNE.rope, d = a.distanceTo(this.pos), v = this.vel;
    this.jumping = false;
    // Over solid ground the rope is taken in until your feet clear it; over a drop it stays long.
    const clear = a.y - this.zone.groundAt(a.x, a.z, a.y - 3) - 3;
    this.rope = { anchor: a, length: d, min: Math.max(R.minLength, Math.min(d * R.shorten, clear)), ease: this.grounded ? 0 : R.easeTime };
    // Speed toward the hook is raised to `toward` only if it is lower: re-grabs never stack.
    const hx = a.x - this.pos.x, hz = a.z - this.pos.z, hl = Math.hypot(hx, hz);
    if (hl > 1) { const along = (v.x * hx + v.z * hz) / hl; if (along < R.toward) { v.x += hx / hl * (R.toward - along); v.z += hz / hl * (R.toward - along); } }
    if (this.grounded) v.y = Math.max(v.y, R.hop);   // from the ground: a hop; in the air the fall eases instead
    this.grounded = false; this.coyote = 0;
    this.onRope && this.onRope();
  }
  release() {
    const R = TUNE.rope, v = this.vel, had = !!this.rope;
    this.rope = null; this.line.visible = false;
    if (!had || this.grounded) return;
    this.mantleT = 1.4;   // for a moment after letting go, a ledge just above the feet is caught (see update)
    v.y = Math.max(v.y, Math.min(v.y + R.releaseLift, R.maxRise));
    v.x *= R.releaseBoost; v.z *= R.releaseBoost;
  }

  update(dt, time, input) {
    const z = this.zone, T = TUNE.foot, R = TUNE.rope, v = this.vel, maze = this.inMaze ? TUNE.maze : null;
    const calm = settings.calm, held = this.held || this.daze > 0, ix = held ? 0 : input.x, iy = held ? 0 : input.y;
    this.yaw -= input.lookX + input.turn * 2.2 * dt; this.pitch = clamp(this.pitch - input.lookY, -1.45, 1.45);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = fx * iy + rx * ix, mz = fz * iy + rz * ix;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    this.crouching = input.crouch && this.grounded;
    const walk = maze ? maze.walk : T.walk;
    const speed = this.crouching ? (maze ? maze.sneak : T.crouch) : input.boost && !held ? (maze ? maze.run : T.run) : walk;

    this.aim = this.rope ? this.rope.anchor : this.spent ? null : this.findAnchor();
    if (this.spent) this.aimFar = null;
    if (this.rope && (!input.rope || (z.ropeOk && !z.ropeOk(this.pos)))) this.release();
    else if (input.rope && !held && !this.rope && this.aim) this.attach(this.aim);

    const hs = Math.hypot(v.x, v.z), p = this.pos;
    if (this.rope) {
      // Pump across the rope, along the arc: strong with the swing, weak against it.
      const a = this.rope.anchor, dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z, d = Math.hypot(dx, dy, dz) || 1;
      const nx = dx / d, ny = dy / d, nz = dz / d, k = mx * nx + mz * nz;
      const px = mx - nx * k, py = -ny * k, pz = mz - nz * k;
      const pump = (px * v.x + py * v.y + pz * v.z >= 0 ? R.pump : R.pumpAgainst) * dt;
      v.x += px * pump; v.y += py * pump; v.z += pz * pump;
    } else {
      // In the air, speed carried out of a swing is kept: steering only bends it.
      const top = this.grounded || mx * v.x + mz * v.z <= 0 ? speed : Math.max(speed, hs), acc = (this.grounded ? T.groundAccel : T.airAccel) * dt;
      if (this.grounded || len > 0.05) {
        const dx = mx * top - v.x, dz = mz * top - v.z, d = Math.hypot(dx, dz), k = d > acc ? acc / d : 1;
        v.x += dx * k; v.z += dz * k;
      } else { v.x -= v.x * T.airDrag * dt; v.z -= v.z * T.airDrag * dt; }
    }

    if (input.consume('jump') && !held) this.buffer = T.buffer; else this.buffer -= dt;
    this.coyote = this.grounded ? T.coyote : this.coyote - dt;
    if (this.buffer > 0 && this.coyote > 0 && !this.rope) { v.y = maze ? maze.jump : T.jump; this.grounded = false; this.jumping = true; this.buffer = this.coyote = 0; }
    const g = this.rope ? R.gravity : v.y > 0 ? (this.jumping && !input.jumpHeld ? T.gravityCut : T.gravityRise) : T.gravityFall;
    v.y = Math.max(-T.terminal, v.y - g * dt);

    // Slide along walls: try the full move, then each axis.
    const sx = v.x * dt, sz = v.z * dt;
    if (z.walkable(p.x + sx, p.z + sz, p.y)) { p.x += sx; p.z += sz; }
    else if (z.walkable(p.x + sx, p.z, p.y)) { p.x += sx; v.z = 0; }
    else if (z.walkable(p.x, p.z + sz, p.y)) { p.z += sz; v.x = 0; }
    else v.x = v.z = 0;
    p.y += v.y * dt;

    if (this.rope) {
      const r = this.rope;
      // A grab in mid-fall eases the drop to a gentle sink over a moment instead of snapping upward.
      if (r.ease > 0) { if (v.y < R.fallEase) v.y += (R.fallEase - v.y) * Math.min(1, dt / r.ease); r.ease -= dt; }
      // Holding jump reels you up, but only if pressed once on the rope: a held jump into a swing stays a swing.
      r.armed ||= !input.jumpHeld;
      const climb = r.armed && input.jumpHeld;
      if (climb) { const k = Math.exp(-R.climbDamp * dt); v.x *= k; v.z *= k; }
      const min = climb ? R.minLength : r.min, reeling = climb && r.length > min;
      r.length = Math.max(min, r.length - (climb ? R.climb : R.reel) * dt);
      const dx = p.x - r.anchor.x, dy = p.y - r.anchor.y, dz = p.z - r.anchor.z, d = Math.hypot(dx, dy, dz);
      if (d > r.length) {
        const nx = dx / d, ny = dy / d, nz = dz / d, k = r.length / d;
        p.set(r.anchor.x + dx * k, r.anchor.y + dy * k, r.anchor.z + dz * k);
        // Only outward speed is taken away; a climb also pulls you in.
        const out = v.x * nx + v.y * ny + v.z * nz, want = reeling ? -R.climb : 0;
        if (out > want) { v.x -= nx * (out - want); v.y -= ny * (out - want); v.z -= nz * (out - want); }
      }
      const s = v.length(); if (s > R.maxSpeed) v.multiplyScalar(R.maxSpeed / s);
      // Never left hanging above the hook, nor thrown up from it. A hook of the climb is then spent (anchor.from: the ledge it belongs to).
      // Over a gap there is nothing to stand on: the rope may be taken again, and one who reeled up drops straight down under the hook.
      if (p.y > r.anchor.y - 1) { const gap = r.anchor.from === undefined; this.release(); this.spent = !gap; v.y = Math.min(v.y, 4); if (gap && climb) { v.x *= 0.3; v.z *= 0.3; } }
    }
    const hit = z.collide(p);
    if (hit) { const vn = v.x * hit.x + v.z * hit.z; if (vn < 0) { v.x -= vn * hit.x; v.z -= vn * hit.z; } }

    // Ledge catch: just after letting go of a rope, a ledge edge up to 1.7 m above the feet, ahead or
    // where you are heading, pulls you up onto it. Letting go a little early still lands the climb.
    if (this.mantleT > 0) {
      this.mantleT -= dt;
      if (!this.rope && !this.grounded && v.y > -9) {
        const hs2 = Math.hypot(v.x, v.z), dirs = hs2 > 0.5 ? [[v.x / hs2, v.z / hs2], [fx, fz]] : [[fx, fz]];
        for (const [dx, dz] of dirs) {
          let caught = false;
          for (const reach of [0.45, 0.9]) {
            const qx = p.x + dx * reach, qz = p.z + dz * reach, top = z.groundAt(qx, qz, p.y + 1.7);
            if (top > p.y + 0.05 && top - p.y <= 1.7 && z.groundAt(qx, qz, top + 2.2) <= top + 0.01) {
              this.slip.set(p.x - qx, p.y - top, p.z - qz); this.slipT = 1;   // the body is up at once, the eyes follow
              p.set(qx, top, qz); v.set(v.x * 0.3, 0, v.z * 0.3); this.mantleT = 0; caught = true; break;
            }
          }
          if (caught) break;
        }
      }
    }
    const ground = z.groundAt(p.x, p.z, p.y), wasAir = !this.grounded, impact = v.y;
    if (p.y <= ground && v.y <= 0.5) {
      p.y = ground; v.y = 0; this.grounded = true; this.spent = false;
      if (wasAir && impact < -2.5) this.hands.land = Math.min(1, -impact / 12);
      if (wasAir && impact < -3 && this.onLand) this.onLand(impact);
    } else if (p.y > ground + 0.35) this.grounded = false;
    if (this.grounded && !this.rope) z.safeSpot(p, this.safe);
    this.fell = z.fallen(p, v.y, !!this.rope);
    if (this.fell) { this.fellAt.copy(p); p.copy(this.safe); v.set(0, 0, 0); this.release(); this.grounded = true; this.slipT = this.mantleT = 0; this.spent = false; if (this.fell === 'drop') this.daze = 1.1; }   // black: a key still held must not walk you over the same edge
    else this.daze = Math.max(0, this.daze - dt);

    // A creep with the stick is a sneak, and hopping at a run is as loud as running.
    const hsp = Math.hypot(v.x, v.z), moving = this.grounded && hsp > 0.35 && len > 0.05;
    const slow = this.crouching || (maze && hsp < maze.sneak + 0.1);
    // What can be heard of you: 'still' | 'sneak' | 'walk' | 'run' | 'rope' | 'air'
    this.sound = this.rope ? 'rope' : !this.grounded ? (maze && hsp > walk + 1 ? 'run' : 'air') : !moving ? 'still' : slow ? 'sneak' : hsp > walk + 1 ? 'run' : 'walk';
    this.noise = { still: 0, sneak: 0.04, walk: 0.4, run: 0.85, rope: 0.6, air: 0.3 }[this.sound];
    if (moving && !slow) { this.stride += hsp * dt; if (this.stride > 2.6) { this.stride = 0; this.steps++; this.onStep && this.onStep(this.sound === 'run', this.sound); } }
    else if (moving) { this.creep += hsp * dt; if (this.creep > 1.7) { this.creep = 0; this.steps++; maze && this.onStep && this.onStep(false, 'sneak'); } }

    this.bobAmp = damp(this.bobAmp, moving && !slow && !calm ? 0.05 : 0, 10, dt);
    this.creepAmp = damp(this.creepAmp, moving && slow && !calm ? 0.02 : 0, 10, dt);
    const bob = Math.sin(this.stride / 2.6 * Math.PI) * this.bobAmp + Math.sin(this.creep / 1.7 * Math.PI) * this.creepAmp;
    this.eye = damp(this.eye, this.crouching ? T.eyeCrouch : T.eye, 12, dt);
    this.camera.position.set(p.x, p.y + this.eye + bob, p.z);
    if (this.slipT > 0) {
      // Pulled up onto a ledge: up first, then in over the edge.
      this.slipT = Math.max(0, this.slipT - dt / 0.25);
      const t = 1 - this.slipT, up = 1 - sstep(0, 0.75, t), along = 1 - sstep(0.2, 1, t);
      this.camera.position.x += this.slip.x * along; this.camera.position.y += this.slip.y * up; this.camera.position.z += this.slip.z * along;
    }
    this.camera.rotation.set(this.pitch - (calm ? 0 : this.hands.nod), this.yaw, 0, 'YXZ');
    const L = maze || T;
    // Close to a wall the flame is held back: probe straight ahead along the floor.
    let near = 3;
    for (let d = 0.35; d < 3; d += 0.3) if (!z.walkable(p.x - Math.sin(this.yaw) * d, p.z - Math.cos(this.yaw) * d)) { near = d; break; }
    this.glare = damp(this.glare ?? 1, 0.45 + 0.55 * Math.min(1, Math.max(0, (near - 0.3) / 2)), 6, dt);
    this.torch.userData.update(dt, time, this.torchOn, L.torchPower * this.glare * (1 - 0.55 * (this.gutter || 0)));   // gutter: set by the maze (a draught)
    this.light.distance = L.torchRange; this.light.decay = L.torchDecay;
    this.hands.update(dt, time, { near, bob, run: this.sound === 'run', lookX: input.lookX + input.turn * 2.2 * dt, lookY: input.lookY, fear: this.fear, level: this.torchOn ? this.glare : 0, busy: !!this.rope, calm });
    // Torch out: a cold, shapeless light that grows as the eye adapts, so floor, wall edges and openings
    // read for several metres. Still far darker than the flame, and it never counts as being lit.
    this.darkT = maze && !this.torchOn ? (this.darkT || 0) + dt : 0;
    this.adapt = !maze ? 0 : this.torchOn ? Math.max(0, (this.adapt || 0) - dt / STRIKE) : clamp((this.darkT - maze.adaptDelay) / maze.adaptTime, 0, 1);
    // It hangs in front of you: up against a wall it is drawn back and lowered, or it would sit inside the stone.
    this.dimZ = damp(this.dimZ, -Math.min(1.6, near), 10, dt); this.dim.position.set(0, 0.2, this.dimZ);
    this.dim.distance = maze ? maze.dimRange : 4;
    this.dim.intensity = damp(this.dim.intensity, maze && !this.torchOn ? maze.dimLight * (0.25 + 0.75 * this.adapt) * clamp(0.4 + 0.6 * (near - 0.35) / 1.25, 0.4, 1) : 0, 6, dt);

    this.line.visible = !!this.rope;
    if (this.rope) {
      const from = hand.set(-0.3, -0.36, -0.55).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      const to = tip.copy(this.rope.anchor).sub(from), L = to.length();
      this.line.position.copy(from); this.line.scale.y = L; this.line.material.map.repeat.set(1, L * 6); this.line.quaternion.setFromUnitVectors(up, to.divideScalar(L));
    }
  }
}
const hand = new THREE.Vector3(), tip = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
