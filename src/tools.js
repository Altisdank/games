// Non-lethal toolkit: 3D Acoustic Scanner + Sonic Pulse Cannon.
// (Arc-Taser / EMP Lance slots in here next sprint.)
import * as THREE from 'three';
import { scanUniforms } from './world.js';

// Screen-space refraction pass: bends the image around each travelling shockwave.
export const ShockwaveShader = {
  uniforms: { tDiffuse: { value: null }, uW: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec4 uW[4]; uniform float uAspect; varying vec2 vUv;
    void main(){ vec2 uv = vUv; vec2 off = vec2(0.0);
      for (int i = 0; i < 4; i++) { vec4 w = uW[i]; if (w.w > 0.0) {
        vec2 d = uv - w.xy; d.x *= uAspect; float l = length(d) + 1e-5; float e = (l - w.z) / max(w.z * 0.22, 0.012);
        off += (d / l) * exp(-e * e) * w.w * 0.035 * vec2(1.0 / uAspect, 1.0); } }
      vec4 c = texture2D(tDiffuse, uv + off);
      c.r = texture2D(tDiffuse, uv + off * 1.35).r; c.b = texture2D(tDiffuse, uv + off * 0.65).b;
      gl_FragColor = c; }`,
};

const SCAN_SPEED = 42, SCAN_LIFE = 5, SCAN_CD = 3.5, SONIC_CD = 0.9, MAX_REMOTE = 6;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);

export class Tools {
  constructor(scene, world, audio) {
    this.scene = scene; this.world = world; this.audio = audio;
    this.scans = [0, 1, 2].map(() => ({ life: 0, radius: 0, origin: new THREE.Vector3() }));
    this.pulses = [];
    this.scanCd = 0; this.sonicCd = 0;
    this.onShatter = null; this.onReveal = null;

    this.ringGeo = new THREE.TorusGeometry(1, 0.07, 6, 48);
    // The sonic pulse: broken chalk rings of air, drawn in bone (no glow).
    const ringMat = () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { uA: { value: 1 }, uSeed: { value: Math.random() * 10 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uA; uniform float uSeed; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.2);
          float a = atan(vP.y, vP.x);
          float broken = step(0.3, fract(sin(floor(a * 9.0 + uSeed) * 43.7) * 917.3)) * (0.6 + 0.4 * sin(a * 31.0 + uSeed));
          gl_FragColor = vec4(vec3(0.9, 0.86, 0.76), uA * broken * (0.35 + 0.65 * f)); }`,
    });
    // Sets of three rings, reused: a ring that is thrown away takes its shader with it, and the next pulse builds it again.
    this.ringSet = () => [0, 1, 2].map(() => { const r = new THREE.Mesh(this.ringGeo, ringMat()); r.visible = false; scene.add(r); return r; });
    this.freeRings = [this.ringSet()];

    // Crystal shard particle pool.
    this.shardN = 160; this.shardI = 0;
    this.shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0xd2dad6, roughness: 0.3, flatShading: true }), this.shardN);
    this.shards.frustumCulled = false; this.shardData = [];
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.shardN; i++) { this.shards.setMatrixAt(i, m); this.shardData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 1, r: new THREE.Euler() }); }
    scene.add(this.shards);
  }

  // ---- Acoustic scanner -------------------------------------------------
  // vol: 1 for your own, less for a friend's by distance (0: too far to hear).
  scan(origin, local = true, vol = 1) {
    if (local) { if (this.scanCd > 0) return false; this.scanCd = SCAN_CD; }
    const slot = local ? 0 : (this.scans[1].life <= this.scans[2].life ? 1 : 2);
    const s = this.scans[slot]; s.life = SCAN_LIFE; s.radius = 0; s.origin.copy(origin);
    if (vol > 0) this.audio.scanPing((local ? 1 : 0.5) * vol);
    return true;
  }

  // ---- Sonic pulse cannon -----------------------------------------------
  fireSonic(origin, dir, local = true, vol = 1) {
    if (local) { if (this.sonicCd > 0) return false; this.sonicCd = SONIC_CD; }
    else if (this.pulses.filter((p) => !p.local).length >= MAX_REMOTE) return false;
    const p = { pos: origin.clone(), dir: dir.clone().normalize(), age: 0, local, vol, rings: this.freeRings.pop() || this.ringSet() };
    const q = new THREE.Quaternion().setFromUnitVectors(zAxis, p.dir);
    for (const r of p.rings) { r.quaternion.copy(q); r.visible = true; }
    this.pulses.push(p);
    if (vol > 0) this.audio.sonicBoom((local ? 1 : 0.6) * vol);
    return true;
  }

  burst(c, vol = 1) {
    for (let i = 0; i < 26; i++) {
      const d = this.shardData[this.shardI = (this.shardI + 1) % this.shardN];
      d.p.copy(c.pos).add(tmp.set((Math.random() - 0.5) * c.r, (Math.random() - 0.3) * c.r * 1.5, (Math.random() - 0.5) * c.r));
      d.v.set((Math.random() - 0.5) * 22, Math.random() * 16 + 3, (Math.random() - 0.5) * 22);
      d.life = 1.6 + Math.random(); d.s = 0.4 + Math.random() * 1.1; d.r.set(Math.random() * 6, Math.random() * 6, 0);
    }
    if (vol > 0) this.audio.shatter(vol);
  }
  shatterById(id, vol = 1) { const c = this.world.crystals[id]; if (c && this.world.shatter(c)) this.burst(c, vol); }

  update(dt, camera, shockPass) {
    this.scanCd = Math.max(0, this.scanCd - dt); this.sonicCd = Math.max(0, this.sonicCd - dt);
    const w = this.world;

    this.scans.forEach((s, i) => {
      if (s.life > 0) {
        s.life -= dt; s.radius += SCAN_SPEED * dt;
        for (const h of w.hiddens) if (!h.revealed && !h.taken && h.mesh.position.distanceTo(s.origin) < s.radius) { w.reveal(h); this.onReveal && this.onReveal(h); }
        for (const h of w.hiddens) if (h.revealed && Math.abs(h.mesh.position.distanceTo(s.origin) - s.radius) < 3) h.glow = 1;
      }
      scanUniforms.uScan.value[i].set(s.origin.x, s.origin.y, s.origin.z, s.radius);
      scanUniforms.uScanA.value[i] = Math.max(0, Math.min(1, s.life / 1.5));
    });

    const uW = shockPass.uniforms.uW.value; let wi = 0;
    for (const v of uW) v.w = 0;
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]; p.age += dt;
      p.pos.addScaledVector(p.dir, 75 * dt);
      const life = 1.15, k = p.age / life, radius = 1.5 + p.age * 9;
      p.rings.forEach((r, j) => {
        const lag = j * 3.2; r.position.copy(p.pos).addScaledVector(p.dir, -lag);
        r.scale.setScalar(Math.max(0.2, radius - j * 1.1)); r.material.uniforms.uA.value = (1 - k) * (1 - j * 0.25);
      });
      for (const c of w.crystals) if (c.alive && c.pos.distanceTo(p.pos) < radius + c.r) { w.shatter(c); this.burst(c, p.vol); if (p.local && this.onShatter) this.onShatter(c.id); }
      // Feed the screen-space distortion pass.
      if (wi < 4) {
        tmp.copy(p.pos).project(camera);
        if (tmp.z < 1 && tmp.z > -1) {
          tmp2.copy(p.pos).addScaledVector(camera.up, radius).project(camera);
          uW[wi++].set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, Math.abs(tmp2.y - tmp.y) * 0.5, (1 - k));
        }
      }
      if (p.age > life) { p.rings.forEach((r) => { r.visible = false; }); this.freeRings.push(p.rings); this.pulses.splice(i, 1); }
    }

    const m = this._m || (this._m = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), s = this._s || (this._s = new THREE.Vector3());
    let any = false;
    this.shardData.forEach((d, i) => {
      if (d.life <= 0) return; any = true;
      d.life -= dt; d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt); d.r.x += dt * 5; d.r.y += dt * 3;
      const g = w.terrainHeight(d.p.x, d.p.z); if (d.p.y < g) { d.p.y = g; d.v.y *= -0.35; d.v.x *= 0.6; d.v.z *= 0.6; }
      const sc = d.life > 0 ? d.s * Math.min(1, d.life) : 0;
      m.compose(d.p, q.setFromEuler(d.r), s.setScalar(sc)); this.shards.setMatrixAt(i, m);
    });
    if (any) this.shards.instanceMatrix.needsUpdate = true;
  }
}
