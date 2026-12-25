// Stones to throw: picked up at the `o` cells (each one grows back), carried two at a time.
// A stone makes its noise where it first hits floor, wall or roof, then drops and can be picked up again.
// One that goes over the edge of a pit is heard as it passes below the floor, and is gone.
// It does no damage: it only tells the things in the dark where to go.
// So nobody misses them: every stone has a fleck that pulses, the nearest one carries a chalk mark within
// a few metres (also in the dark), and aiming draws the arc with a ring where it will strike.
import * as THREE from 'three';
import { STONES, cellX, cellZ, inMaze, tileAtPos, blocksBody, roofAt, sightClear, floorAt, pitAt, colOf, rowOf } from './maze.js';
import { chalkTexture } from './look.js';
import { settings } from './settings.js';
import { clamp, damp } from './util.js';
import { TUNE } from './tuning.js';

const ARC_POINTS = 48, SKIP = 3;                    // the first dots would hang right in front of the eye
const MARK = 6.5, GHOSTS = 8, GHOST_AGE = 6;        // metres; a friend's stones: at most so many, for at most so long
const pos = new THREE.Vector3(), vel = new THREE.Vector3(), was = new THREE.Vector3(), normal = new THREE.Vector3(), FLAT = new THREE.Vector3(0, 0, 1);

// Chalk on the dark: a small arrow pointing down at the stone, and the key above it (none on a touch screen).
const markTexture = (key) => chalkTexture((g) => {
  g.lineWidth = 9; g.beginPath(); g.moveTo(40, 92); g.lineTo(64, 116); g.lineTo(88, 92); g.stroke();
  if (!key) return;
  g.lineWidth = 6; g.strokeRect(36, 12, 56, 62);
  g.lineWidth = 8; g.beginPath(); g.moveTo(78, 26); g.lineTo(52, 26); g.lineTo(52, 60); g.lineTo(78, 60); g.moveTo(52, 43); g.lineTo(72, 43); g.stroke();   // E
}, 128, 128, 9);

export class Stones {
  constructor(group, zone) {
    this.group = group; this.zone = zone; this.carried = 0;
    this.onNoise = null; this.onGhostHit = null;   // onNoise(position, how): yours struck something; onGhostHit(position, how): a friend's did. how: 'drop' when it went down a pit
    this.overDrop = false;                         // the throw being aimed would go down a pit
    this.geo = new THREE.DodecahedronGeometry(0.13, 0);
    this.glintGeo = new THREE.OctahedronGeometry(0.034, 0);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: 0.7, flatShading: true, emissive: 0x2c3036 });
    this.glint = new THREE.MeshBasicMaterial({ color: 0x9aa7b0 });   // a fleck that catches the eye in the dark
    this.pickups = STONES.map(([c, r]) => this.addPickup(cellX(c), 0.1, cellZ(r), true));
    this.flying = []; this.time = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_POINTS * 3), 3));
    this.arc = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe2d9c4, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
    this.arc.visible = false; this.arc.frustumCulled = false; group.add(this.arc);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.5, 28), new THREE.MeshBasicMaterial({ color: 0xe2d9c4, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false }));
    this.ring.add(new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), this.ring.material));
    this.ring.visible = false; this.ring.renderOrder = 5; group.add(this.ring);
    this.chalk = this.ring.material.color.clone(); this.rust = new THREE.Color(0xb4623c);   // the ring over a drop
    this.markMaps = [markTexture(true), markTexture(false)];
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.markMaps[0], color: 0xf2e8d0, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.mark.visible = false; this.mark.renderOrder = 5; group.add(this.mark);
  }
  mesh() {
    const m = new THREE.Mesh(this.geo, this.mat), f = new THREE.Mesh(this.glintGeo, this.glint);
    f.position.set(0.05, 0.1, 0.03); m.add(f); m.rotation.set(Math.random() * 0.5, Math.random() * 6, 0);   // the fleck stays on top
    this.group.add(m); return m;
  }
  addPickup(x, y, z, home) { const mesh = this.mesh(); mesh.position.set(x, y, z); return { mesh, home, taken: false, regrow: 0 }; }

  // The nearest stone on the ground within R metres of p (seen: with no wall between).
  nearest(p, R = TUNE.maze.stone.pickup, seen = false) {
    let best = null, bd = R;
    for (const s of this.pickups) {
      if (s.taken) continue;
      const d = Math.hypot(s.mesh.position.x - p.x, s.mesh.position.z - p.z);
      if (d < bd && Math.abs(s.mesh.position.y - p.y) < 2 && (!seen || sightClear(p.x, p.z, s.mesh.position.x, s.mesh.position.z))) { bd = d; best = s; }
    }
    return best;
  }
  get full() { return this.carried >= TUNE.maze.stone.carry; }
  canPick(p) { return !this.full && !!this.nearest(p); }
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
  // ghost: a friend's throw (it cannot be picked up; where it lands is told to onGhostHit).
  throw(origin, yaw, pitch, ghost = false) {
    if (!ghost && this.carried <= 0) return null;
    if (!ghost) this.carried--;
    else { const old = this.flying.filter((s) => s.ghost); if (old.length >= GHOSTS) this.drop(old[0]); }
    const s = { mesh: this.mesh(), pos: origin.clone(), vel: this.velocity(yaw, pitch, new THREE.Vector3()), hit: false, ghost, rest: 0, age: 0 };
    s.mesh.position.copy(s.pos); this.flying.push(s);
    return s;
  }
  drop(s) { this.flying.splice(this.flying.indexOf(s), 1); this.group.remove(s.mesh); }

  // One small step of flight. Returns what it struck: 'floor' | 'wall' | 'roof' | 'drop' (below the floor of the maze: down a pit) | ''.
  step(p, v, h) {
    v.y -= TUNE.maze.stone.gravity * h;
    const nx = p.x + v.x * h, ny = p.y + v.y * h, nz = p.z + v.z * h;
    if (inMaze(nz) && ny < -1) { if (pitAt(colOf(nx), rowOf(nz)) >= 0 && !floorAt(nx, nz)) p.set(nx, ny, nz); else p.y = ny; return 'drop'; }   // against the pit's wall it keeps its place over the pit
    if (inMaze(nz) && blocksBody(tileAtPos(nx, nz))) { v.x *= -0.2; v.z *= -0.2; p.y = ny; return 'wall'; }
    if (ny > roofAt(nz) - 0.15) { v.y = -Math.abs(v.y) * 0.2; v.x *= 0.5; v.z *= 0.5; return 'roof'; }
    const floor = this.zone.groundAt(nx, nz, p.y) + 0.1;
    if (ny <= floor) { p.set(nx, floor, nz); v.set(0, 0, 0); return 'floor'; }
    p.set(nx, ny, nz); return '';
  }

  // aim: { origin, yaw, pitch } while the throw is held (shows the arc and the ring), else null.
  // near: { pos, touch } of the player in the maze (for the mark on the nearest stone), else null.
  update(dt, aim, near = null) {
    for (const s of this.pickups) if (s.taken && s.home && (s.regrow -= dt) <= 0) { s.taken = false; s.mesh.visible = true; }
    for (const s of [...this.flying]) {
      if (s.rest > 0) { if ((s.rest -= dt) <= 0) this.drop(s); continue; }
      if (s.ghost && (s.age += dt) > GHOST_AGE) { this.drop(s); continue; }
      const n = Math.max(1, Math.ceil(s.vel.length() * dt / 0.2));
      let gone = false;
      for (let i = 0; i < n; i++) {
        const hit = this.step(s.pos, s.vel, dt / n);
        gone = hit === 'drop';
        // Over the edge it is heard once, as it goes down, even if it struck something on the way.
        if (hit && (!s.hit || gone)) { s.hit = true; (s.ghost ? this.onGhostHit : this.onNoise)?.(s.pos, gone ? 'drop' : hit); }
        if (hit === 'floor' || gone) break;
      }
      s.mesh.position.copy(s.pos); s.mesh.rotation.x += dt * 9;
      const landed = s.vel.lengthSq() === 0, lost = gone || s.pos.y < -25;
      if (landed && s.ghost && !lost) s.rest = 3;
      else if (landed || lost) {
        this.drop(s);
        if (landed && !lost) this.pickups.push(this.addPickup(s.pos.x, s.pos.y, s.pos.z, false));   // thrown stones stay and can be used again
      }
    }
    this.showMark(dt, near);
    this.arc.visible = !!aim && this.carried > 0; this.ring.visible = false; this.overDrop = false;
    if (this.arc.visible) this.drawArc(aim);
  }

  showMark(dt, near) {
    this.time += dt;
    const beat = 0.5 + 0.5 * Math.sin(this.time * 3.4), k = settings.calm ? 0.75 : 0.35 + 0.65 * beat;
    this.glint.color.setRGB(0.95 * k, 0.98 * k, 1.0 * k); this.mat.emissiveIntensity = 0.5 + 0.5 * k;
    const M = this.mark, s = near && !this.full ? this.nearest(near.pos, MARK, true) : null;
    if (s) {
      const p = s.mesh.position, d = Math.hypot(p.x - near.pos.x, p.z - near.pos.z), size = clamp(d * 0.09, 0.16, 0.42);
      M.position.set(p.x, p.y + 0.18 + size * 0.6 + (settings.calm ? 0 : 0.03 * Math.sin(this.time * 2.2)), p.z);
      M.scale.setScalar(size); M.material.map = this.markMaps[near.touch ? 1 : 0];
    }
    M.material.opacity = damp(M.material.opacity, s ? 0.95 : 0, s ? 6 : 14, dt); M.visible = M.material.opacity > 0.02;
  }

  // Where a throw that bounced off a wall or the roof ends up: down a pit?
  endsBelow() {
    const p = pos.clone(), v = vel.clone(); let hit = '';
    for (let i = 0; i < 300 && hit !== 'floor' && hit !== 'drop'; i++) hit = this.step(p, v, 0.012);
    return hit === 'drop';
  }
  drawArc(aim) {
    const attr = this.arc.geometry.attributes.position;
    pos.copy(aim.origin); this.velocity(aim.yaw, aim.pitch, vel);
    let k = 0, hit = '';
    for (; k < ARC_POINTS; k++) {
      attr.setXYZ(k, pos.x, pos.y, pos.z);
      for (let i = 0; i < 4 && !hit; i++) { was.copy(vel); hit = this.step(pos, vel, 0.012); }
      if (hit) { k++; attr.setXYZ(Math.min(k, ARC_POINTS - 1), pos.x, pos.y, pos.z); break; }
    }
    const from = Math.min(SKIP, k); this.arc.geometry.setDrawRange(from, Math.min(k + 1, ARC_POINTS) - from); attr.needsUpdate = true;
    // The ring lies on what it strikes, and grows with distance so it is seen across a gallery.
    this.ring.visible = !!hit; if (!hit) return;
    // Over a drop the ring lies in the mouth of the pit, rust red: this one goes down.
    this.overDrop = hit === 'drop' || ((hit === 'wall' || hit === 'roof') && this.endsBelow()); this.ring.material.color.copy(this.overDrop ? this.rust : this.chalk);
    if (hit === 'wall') {
      if (blocksBody(tileAtPos(pos.x + was.x * 0.012, pos.z))) normal.set(-Math.sign(was.x), 0, 0); else normal.set(0, 0, -Math.sign(was.z));
    } else normal.set(0, hit === 'roof' ? -1 : 1, 0);
    this.ring.position.copy(pos).addScaledVector(normal, hit === 'floor' ? -0.05 : 0.02);
    // Leaning a little toward the eye: flat on a far floor it would be a hair-thin line.
    this.ring.quaternion.setFromUnitVectors(FLAT, normal.multiplyScalar(1.6).add(was.copy(aim.origin).sub(pos).normalize()).normalize());
    this.ring.scale.setScalar(clamp(pos.distanceTo(aim.origin) / 9, 0.7, 2));
  }
}
