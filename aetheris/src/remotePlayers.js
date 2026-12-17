// Remote players: snapshot buffer + render-in-the-past interpolation (~130 ms),
// so friends' skiffs and torches move smoothly at any send rate.
import * as THREE from 'three';
import { createSkiffMesh, SKIFF_COLORS } from './vehicle.js';
import { createTorch } from './playerOnFoot.js';
import { lerp, angleLerp } from './util.js';

const DELAY = 130;

function createAvatar(color) {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, metalness: 0.1, roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.85, 6, 12), suit); body.position.y = 0.95; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), suit); head.position.y = 1.72; head.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.1), new THREE.MeshBasicMaterial({ color })); visor.position.set(0, 1.74, -0.16);
  const torch = createTorch({ shadows: false }); torch.position.set(0.38, 1.15, -0.3); torch.rotation.x = -0.25;
  g.add(body, head, visor, torch); g.userData.torch = torch;
  return g;
}

export class RemotePlayers {
  constructor(scene, world) { this.scene = scene; this.world = world; this.map = new Map(); }
  get count() { return this.map.size; }

  ensure(id, c = 1) {
    let r = this.map.get(id);
    if (!r) {
      const color = SKIFF_COLORS[c % SKIFF_COLORS.length];
      r = { id, skiff: createSkiffMesh(color), avatar: createAvatar(color), buf: [], last: null, gates: 0, name: 'Drifter' };
      r.skiff.rotation.order = 'YXZ'; r.avatar.visible = false; r.skiff.visible = false;
      this.scene.add(r.skiff, r.avatar); this.map.set(id, r);
    }
    return r;
  }
  remove(id) { const r = this.map.get(id); if (!r) return; this.scene.remove(r.skiff, r.avatar); this.map.delete(id); }

  onState(id, s) {
    const r = this.ensure(id, s.c);
    r.buf.push({ t: performance.now(), s }); if (r.buf.length > 30) r.buf.shift();
    r.gates = s.g || 0; if (s.n) r.name = s.n;
  }

  update(dt, time) {
    const rt = performance.now() - DELAY;
    for (const r of this.map.values()) {
      const b = r.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i].t > rt) i--;
      const a = b[i], n = b[Math.min(i + 1, b.length - 1)];
      const k = n.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (n.t - a.t))) : 1;
      const A = a.s, B = n.s;
      r.skiff.visible = true;
      r.skiff.position.set(lerp(A.p[0], B.p[0], k), lerp(A.p[1], B.p[1], k), lerp(A.p[2], B.p[2], k));
      r.skiff.rotation.set(lerp(A.r[0], B.r[0], k), angleLerp(A.r[1], B.r[1], k), lerp(A.r[2], B.r[2], k));
      const u = r.skiff.userData, pw = B.pw || 0, bo = B.b || 0;
      for (const t of u.thrusters) t.material.color.setRGB(1, 0.6, 0.27).multiplyScalar(0.15 + pw * (0.55 + bo * 0.6));
      u.exhaust.material.uniforms.uP.value = pw * (0.5 + bo * 0.8);
      u.under.material.opacity = 0.12 + 0.3 * pw;
      u.headlight.intensity = 0;   // keep remote lights cheap
      const foot = B.m === 1 && B.f;
      r.avatar.visible = !!foot;
      if (foot) {
        const Af = A.f || B.f;
        r.avatar.position.set(lerp(Af[0], B.f[0], k), lerp(Af[1], B.f[1], k), lerp(Af[2], B.f[2], k));
        r.avatar.rotation.y = angleLerp(Af[3], B.f[3], k);
        r.avatar.userData.torch.userData.update(dt, time + r.avatar.position.x, !!B.t);
      }
    }
  }
}
