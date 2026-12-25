// Remote players: snapshot buffer + render-in-the-past interpolation (~130 ms),
// so friends' skiffs and torches move smoothly at any send rate.
// A friend never brings a light: a light that comes or goes rebuilds every shader in the game (a freeze of
// seconds). The flame lights the floor round his feet with a painted glow, and the nearest friend's torch borrows
// a light that is in every shader already and has nothing to do just then (lend).
import * as THREE from 'three';
import { createSkiffMesh, SKIFF_COLORS } from './vehicle.js';
import { createTorch } from './playerOnFoot.js';
import { lerp, damp, angleLerp } from './util.js';

const DELAY = 130, STEP = 2.6;   // STEP: metres between footfalls, as for the player (playerOnFoot.js)
// What a friend's lit torch gives the walls round him. The reach is short and the light falls off fast, so that
// nothing of it gets through a wall four metres thick. far: beyond this from the player no friend is lit.
const LAMP = { colour: 0xffa257, power: 36, reach: 8, decay: 2, far: 150 };
const flame = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

let glowTex = null;   // shared by all friends, never disposed
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,162,87,.8)'); r.addColorStop(0.4, 'rgba(255,140,66,.3)'); r.addColorStop(1, 'rgba(255,120,50,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; return glowTex;
}

function createAvatar(color) {
  const g = new THREE.Group(), rig = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, metalness: 0.1, roughness: 0.85 });
  const part = (geo, x, y, z, parent = rig) => { const m = new THREE.Mesh(geo, suit); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  part(new THREE.CapsuleGeometry(0.24, 0.48, 6, 12), 0, 1.18, 0);
  part(new THREE.SphereGeometry(0.2, 12, 10), 0, 1.72, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.1), new THREE.MeshBasicMaterial({ color })); visor.position.set(0, 1.74, -0.16); rig.add(visor);
  const armGeo = new THREE.CapsuleGeometry(0.065, 0.42, 4, 8);
  part(armGeo, 0.33, 1.24, -0.14).rotation.set(0.9, 0, 0.1); part(armGeo, -0.3, 1.14, 0).rotation.z = -0.12;
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.6, 4, 8).translate(0, -0.4, 0);   // hangs from the hip
  const legs = [-0.13, 0.13].map((x) => part(legGeo, x, 0.8, 0, g));
  const torch = createTorch(); torch.position.set(0.38, 1.15, -0.3); torch.rotation.x = -0.25; rig.add(torch);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.position.y = 0.05; glow.renderOrder = 1;
  g.add(rig, glow); g.userData = { torch, rig, legs, glow };
  return g;
}
const free = (group) => group.traverse((o) => {
  o.geometry?.dispose();
  for (const m of [o.material].flat()) if (m) { if (m.map && m.map !== glowTex) m.map.dispose(); m.dispose(); }
});

export class RemotePlayers {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.map = new Map();
    this.onStep = null;               // (position, run): a friend's foot comes down
    this.spare = createAvatar(0);     // kept, never shown: its shaders are built before play (warmup.js) and stay built
    this.lamp = { light: null, to: null, level: 0 };   // the borrowed light: which one, whose torch has it, how far it is lit
  }
  get count() { return this.map.size; }

  ensure(id, c = 1) {
    let r = this.map.get(id);
    if (!r) {
      const color = SKIFF_COLORS[c % SKIFF_COLORS.length];
      r = { id, skiff: createSkiffMesh(color, { remote: true }), avatar: createAvatar(color), buf: [], last: null, gates: 0, name: 'Drifter', place: '', paused: false, duck: 0, stride: 0, glow: 0,
        told: -99, fell: -99 };   // game time of the last line about him, and of the last beast he said fell (main.js)
      r.skiff.rotation.order = 'YXZ'; r.avatar.visible = false; r.skiff.visible = false;
      this.scene.add(r.skiff, r.avatar); this.map.set(id, r);
    }
    return r;
  }
  remove(id) {
    const r = this.map.get(id); if (!r) return;
    this.map.delete(id); this.scene.remove(r.skiff, r.avatar); free(r.skiff); free(r.avatar);
    if (this.lamp.to === r) { this.lamp.to = null; this.lamp.level = 0; }
  }

  onState(id, s) {
    const r = this.ensure(id, s.c);
    r.buf.push({ t: performance.now(), s }); if (r.buf.length > 30) r.buf.shift();
    r.last = s; r.gates = s.g || 0; if (s.n) r.name = s.n;
    r.place = s.w || ''; r.paused = !!s.z;
  }
  // Where he was at his last word: on foot, else in the skiff.
  where(id) { const s = this.map.get(id)?.last; return s ? s.f || s.p : null; }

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
      const foot = B.m === 1 && B.f, was = r.avatar.visible;
      r.avatar.visible = !!foot;
      if (foot) {
        const Af = A.f || B.f, P = r.avatar.position, x0 = P.x, z0 = P.z;
        const jump = Math.hypot(B.f[0] - Af[0], B.f[2] - Af[2]) > 6;   // taken, or a new chapter: he does not slide there
        const j = jump ? 1 : k;
        P.set(lerp(Af[0], B.f[0], j), lerp(Af[1], B.f[1], j), lerp(Af[2], B.f[2], j));
        r.avatar.rotation.y = angleLerp(Af[3], B.f[3], j);
        this.walk(r, B, was && !jump ? Math.hypot(P.x - x0, P.z - z0) : 0, dt);
        r.avatar.userData.torch.userData.update(dt, time + P.x, !!B.t);
      }
    }
  }
  // The nearest friend on foot whose torch burns gets `light` at his flame; null: nobody does. Only what a shader
  // reads as numbers is changed (place, colour, reach, strength), so nothing is rebuilt, and a light that is not
  // lent is not touched: its owner keeps it dark. eye: where the player is. seen(p): no wall between the player and p.
  lend(light, dt, eye, seen = () => true) {
    const L = this.lamp; let best = null, near = LAMP.far;
    L.light = light;
    if (light) for (const r of this.map.values()) {
      const d = r.avatar.visible && r.last?.t ? r.avatar.position.distanceTo(eye) : Infinity;
      if (d < near && seen(r.avatar.position)) { near = d; best = r; }
    }
    if (L.to !== best && L.level < 0.02) L.to = best;   // it changes hands in the dark only
    L.level = damp(L.level, L.to && L.to === best ? 1 : 0, 7, dt);
    const r = L.to; if (!light || !r || L.level < 0.005) return;
    // In front of his chest: never inside him, and never inside a wall he stands against.
    flame.set(0, 1.6 - 0.42 * r.duck, -0.3).applyAxisAngle(UP, r.avatar.rotation.y).add(r.avatar.position);
    light.parent.worldToLocal(light.position.copy(flame));
    const t = performance.now() * 0.001;
    light.color.setHex(LAMP.colour); light.distance = LAMP.reach; light.decay = LAMP.decay;
    light.intensity = LAMP.power * L.level * r.glow * (0.88 + 0.07 * Math.sin(t * 17.3) + 0.05 * Math.sin(t * 41.7 + 1.3));
  }
  // Legs that swing with the metres walked, a body that ducks, a footfall every stride (none when sneaking).
  walk(r, s, moved, dt) {
    const { rig, legs, glow } = r.avatar.userData, air = s.s === 'air' || s.s === 'rope';
    r.duck = damp(r.duck, s.q ? 1 : 0, 10, dt); r.glow = damp(r.glow, s.t ? 1 : 0, 8, dt);
    rig.position.y = -0.42 * r.duck; rig.rotation.x = -0.22 * r.duck;
    if (!air && moved < 3) {
      r.stride += moved;
      if (r.stride >= STEP) { r.stride %= STEP; r.side = !r.side; if (!s.q && s.s !== 'sneak') this.onStep?.(r.avatar.position, s.s === 'run'); }
    }
    const speed = moved / Math.max(dt, 1e-3), swing = air ? 0.35 : Math.sin((r.stride / STEP + (r.side ? 1 : 0)) * Math.PI) * Math.min(0.6, speed * 0.13);
    r.swing = damp(r.swing || 0, swing, 18, dt);
    legs.forEach((l, i) => { l.rotation.x = (i ? 1 : -1) * r.swing; l.position.y = 0.8 - 0.36 * r.duck; l.scale.y = 1 - 0.45 * r.duck; });
    glow.material.opacity = r.glow * (0.8 + 0.06 * Math.sin(r.stride * 3 + performance.now() * 0.013)); glow.visible = r.glow > 0.02 && !air;
  }
}
