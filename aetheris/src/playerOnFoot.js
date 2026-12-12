// On-foot exploration with a physical plasma torch.
// The torch is a real shadow-casting PointLight with layered flicker, so ruins
// throw moving shadows as you walk.
import * as THREE from 'three';
import { clamp } from './util.js';

export function createTorch({ shadows = true, mobile = false } = {}) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x20262c, metalness: 0.8, roughness: 0.4 }));
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.09, 8), new THREE.MeshStandardMaterial({ color: 0xb9c2c9, metalness: 1, roughness: 0.25 }));
  head.position.y = 0.28;
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uOn: { value: 1 } },
    vertexShader: `uniform float uT; varying float vH; void main(){ vH = uv.y; vec3 p = position;
      float k = vH * vH; p.x += sin(uT * 13.0 + p.y * 30.0) * 0.022 * k; p.z += cos(uT * 11.0 + p.y * 26.0) * 0.022 * k;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uOn; varying float vH; void main(){
      vec3 c = mix(vec3(0.75, 0.9, 1.0), vec3(1.0, 0.5, 0.12), smoothstep(0.0, 0.55, vH));
      gl_FragColor = vec4(c * (1.0 - vH) * 1.1 * uOn, 1.0); }`,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 10, 6, true), flameMat); flame.position.y = 0.45;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff2d0, fog: false })); core.position.y = 0.34;
  const light = new THREE.PointLight(0xffa95c, 0, 70, 1.5); light.position.y = 0.5;
  if (shadows) { light.castShadow = true; light.shadow.mapSize.setScalar(mobile ? 256 : 512); light.shadow.camera.near = 0.3; light.shadow.camera.far = 46; light.shadow.bias = -0.004; light.shadow.normalBias = 0.05; }
  g.add(handle, head, flame, core, light);
  let level = 0;
  g.userData.update = (dt, time, on) => {
    level += ((on ? 1 : 0) - level) * Math.min(1, dt * 8);
    const f = 0.82 + 0.1 * Math.sin(time * 17.3) + 0.06 * Math.sin(time * 41.7 + 1.3) + 0.05 * Math.sin(time * 7.1);
    light.intensity = 90 * f * level;
    light.position.x = Math.sin(time * 9) * 0.015; light.position.z = Math.cos(time * 7.3) * 0.015;
    flameMat.uniforms.uT.value = time; flameMat.uniforms.uOn.value = level;
    flame.scale.y = 0.85 + 0.3 * f; core.visible = level > 0.05;
  };
  return g;
}

export class OnFoot {
  constructor(world, camera, mobile) {
    this.world = world; this.camera = camera;
    this.pos = new THREE.Vector3(); this.vy = 0;
    this.yaw = 0; this.pitch = 0;
    this.active = false; this.grounded = false; this.torchOn = true;
    this.noise = 0; this.stride = 0; this.onStep = null;
    this.safe = new THREE.Vector3();
    this.torch = createTorch({ mobile });
    this.torch.position.set(0.36, -0.66, -0.7); this.torch.rotation.set(-0.15, 0, -0.18);
    this.torch.visible = false;
    camera.add(this.torch);
  }
  enter(x, z, yaw) {
    this.pos.set(x, this.world.groundAt(x, z, this.world.terrainHeight(x, z) + 50) , z);
    this.pos.y = this.world.groundAt(x, z, this.pos.y + 1);
    this.yaw = yaw; this.pitch = 0; this.vy = 0; this.active = true; this.torch.visible = true; this.safe.copy(this.pos);
  }
  leave() { this.active = false; this.torch.visible = false; }

  update(dt, time, input) {
    const w = this.world;
    this.yaw -= input.lookX + input.turn * 2.2 * dt; this.pitch = clamp(this.pitch - input.lookY, -1.45, 1.45);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = fx * input.y + rx * input.x, mz = fz * input.y + rz * input.x;
    const len = Math.hypot(mx, mz), sprint = input.boost;
    const sp = (sprint ? 8.5 : 5.2) * Math.min(1, len);
    if (len > 0.001) { mx = mx / len * sp * dt; mz = mz / len * sp * dt; } else mx = mz = 0;
    // Slide along canyon walls: try full move, then each axis.
    const ok = (x, z) => w.wallFactor(x, z) < 0.3;
    if (ok(this.pos.x + mx, this.pos.z + mz)) { this.pos.x += mx; this.pos.z += mz; }
    else if (ok(this.pos.x + mx, this.pos.z)) this.pos.x += mx;
    else if (ok(this.pos.x, this.pos.z + mz)) this.pos.z += mz;
    w.resolveCircle(this.pos, 0.5, this.pos.y + 0.4, this.pos.y + 1.8);

    const ground = w.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.grounded && input.consume('jump')) { this.vy = 6.5; this.grounded = false; }
    this.vy -= 20 * dt; this.pos.y += this.vy * dt;
    if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; this.grounded = true; }
    else if (this.pos.y > ground + 0.35) this.grounded = false;
    if (this.grounded && ground - this.safe.y > -3 && w.terrainHeight(this.pos.x, this.pos.z) > -175) this.safe.copy(this.pos);
    this.fell = false;
    if (this.pos.y < -185) { this.pos.copy(this.safe); this.vy = 0; this.fell = true; }   // swallowed by the fissure

    const moving = this.grounded && sp > 0.5;
    this.noise = moving ? (sprint ? 0.55 : 0.22) : 0;
    if (moving) { this.stride += sp * dt; if (this.stride > 2.1) { this.stride = 0; this.onStep && this.onStep(sprint); } }

    const bobA = moving ? Math.sin(this.stride / 2.1 * Math.PI) * 0.05 : 0;
    this.camera.position.set(this.pos.x, this.pos.y + 1.7 + bobA, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.torch.position.y = -0.66 + bobA * 0.6 + Math.sin(time * 1.7) * 0.006;
    this.torch.userData.update(dt, time, this.torchOn);
  }
}
