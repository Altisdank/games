// Stones to throw: picked up at the `o` cells (each one grows back), carried two at a time.
// A stone makes its noise where it first hits floor, wall or roof, then drops and can be picked up again.
// It does no damage: it only tells the things in the dark where to go.
import * as THREE from 'three';
import { STONES, cellX, cellZ, inMaze, tileAtPos, blocksBody, roofAt } from './maze.js';
import { TUNE } from './tuning.js';

const ARC_POINTS = 48;
const pos = new THREE.Vector3(), vel = new THREE.Vector3();

export class Stones {
  constructor(group, zone) {
    this.group = group; this.zone = zone; this.carried = 0; this.onNoise = null;   // onNoise(position)
    this.geo = new THREE.DodecahedronGeometry(0.13, 0);
    this.glintGeo = new THREE.SphereGeometry(0.022, 6, 4);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x8a8c90, roughness: 0.7, flatShading: true });
    this.glint = new THREE.MeshBasicMaterial({ color: 0x9aa7b0 });   // a fleck that catches the eye in the dark
    this.pickups = STONES.map(([c, r]) => this.addPickup(cellX(c), 0.1, cellZ(r), true));
    this.flying = [];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_POINTS * 3), 3));
    this.arc = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8e2e6, size: 0.07, transparent: true, opacity: 0.75, depthWrite: false }));
    this.arc.visible = false; this.arc.frustumCulled = false; group.add(this.arc);
  }
  mesh() {
    const m = new THREE.Mesh(this.geo, this.mat), f = new THREE.Mesh(this.glintGeo, this.glint);
    f.position.set(0.05, 0.09, 0.03); m.add(f); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    this.group.add(m); return m;
  }
  addPickup(x, y, z, home) { const mesh = this.mesh(); mesh.position.set(x, y, z); return { mesh, home, taken: false, regrow: 0 }; }

  nearest(p) {
    const R = TUNE.maze.stone.pickup;
    let best = null, bd = R;
    for (const s of this.pickups) {
      if (s.taken) continue;
      const d = Math.hypot(s.mesh.position.x - p.x, s.mesh.position.z - p.z);
      if (d < bd && Math.abs(s.mesh.position.y - p.y) < 2) { bd = d; best = s; }
    }
    return best;
  }
  canPick(p) { return this.carried < TUNE.maze.stone.carry && !!this.nearest(p); }
  pickUp(p) {
    const s = this.canPick(p) && this.nearest(p);
    if (!s) return false;
    s.taken = true; s.mesh.visible = false; this.carried++;
    if (s.home) s.regrow = TUNE.maze.stone.regrow;   // the pile grows back, so no door stays blocked
    else { this.group.remove(s.mesh); this.pickups.splice(this.pickups.indexOf(s), 1); }
    return true;
  }
  // Along the view, tipped up a little.
  velocity(yaw, pitch, out) {
    const S = TUNE.maze.stone, a = pitch + S.up * Math.PI / 180;
    return out.set(-Math.sin(yaw) * Math.cos(a), Math.sin(a), -Math.cos(yaw) * Math.cos(a)).multiplyScalar(S.speed);
  }
  // ghost: a friend's throw, drawn only (it makes no noise here and cannot be picked up).
  throw(origin, yaw, pitch, ghost = false) {
    if (!ghost && this.carried <= 0) return null;
    if (!ghost) this.carried--;
    const s = { mesh: this.mesh(), pos: origin.clone(), vel: this.velocity(yaw, pitch, new THREE.Vector3()), hit: false, ghost, rest: 0 };
    s.mesh.position.copy(s.pos); this.flying.push(s);
    return s;
  }

  // One small step of flight. Returns what it struck: 'floor' | 'wall' | 'roof' | ''.
  step(p, v, h) {
    v.y -= TUNE.maze.stone.gravity * h;
    const nx = p.x + v.x * h, ny = p.y + v.y * h, nz = p.z + v.z * h;
    if (inMaze(nz) && blocksBody(tileAtPos(nx, nz))) { v.x *= -0.2; v.z *= -0.2; p.y = ny; return 'wall'; }
    if (ny > roofAt(nz) - 0.15) { v.y = -Math.abs(v.y) * 0.2; v.x *= 0.5; v.z *= 0.5; return 'roof'; }
    const floor = this.zone.groundAt(nx, nz, p.y) + 0.1;
    if (ny <= floor) { p.set(nx, floor, nz); v.set(0, 0, 0); return 'floor'; }
    p.set(nx, ny, nz); return '';
  }

  // aim: { origin, yaw, pitch } while the throw is held (shows the arc), else null.
  update(dt, aim) {
    for (const s of this.pickups) if (s.taken && s.home && (s.regrow -= dt) <= 0) { s.taken = false; s.mesh.visible = true; }
    for (const s of [...this.flying]) {
      if (s.rest > 0) { if ((s.rest -= dt) <= 0) { this.group.remove(s.mesh); this.flying.splice(this.flying.indexOf(s), 1); } continue; }
      const n = Math.max(1, Math.ceil(s.vel.length() * dt / 0.2));
      for (let i = 0; i < n; i++) {
        const hit = this.step(s.pos, s.vel, dt / n);
        if (hit && !s.hit) { s.hit = true; if (!s.ghost && this.onNoise) this.onNoise(s.pos); }
        if (hit === 'floor') break;
      }
      s.mesh.position.copy(s.pos); s.mesh.rotation.x += dt * 9;
      const landed = s.vel.lengthSq() === 0, lost = s.pos.y < -25;
      if (landed && s.ghost) s.rest = 3;
      else if (landed || lost) {
        this.flying.splice(this.flying.indexOf(s), 1); this.group.remove(s.mesh);
        if (landed) this.pickups.push(this.addPickup(s.pos.x, s.pos.y, s.pos.z, false));   // thrown stones stay and can be used again
      }
    }
    this.arc.visible = !!aim && this.carried > 0;
    if (!this.arc.visible) return;
    const attr = this.arc.geometry.attributes.position;
    pos.copy(aim.origin); this.velocity(aim.yaw, aim.pitch, vel);
    let k = 0;
    for (; k < ARC_POINTS; k++) {
      attr.setXYZ(k, pos.x, pos.y, pos.z);
      let hit = '';
      for (let i = 0; i < 4 && !hit; i++) hit = this.step(pos, vel, 0.012);
      if (hit) { k++; attr.setXYZ(Math.min(k, ARC_POINTS - 1), pos.x, pos.y, pos.z); break; }
    }
    this.arc.geometry.setDrawRange(0, Math.min(k + 1, ARC_POINTS)); attr.needsUpdate = true;
  }
}
