// The two close-ups (design/critic-round4.md): the first scare at the bars and being caught. Visual only.
// The creature is borrowed for a moment and drawn with its head in front of the eyes (e.shot, read by
// stalkers.animate and creatures.js); a clawed hand on the camera does the grab. The head is shown turned,
// never straight on: a long skull seen down its snout is an egg, seen across it is all jaw. The torch sinks and a
// low light from the side takes over, so skin and teeth have shape. With reduced motion the view is cut to the
// beast once and then nothing turns, shakes or moves: the head and the hand are simply there.
import * as THREE from 'three';
import { grabHand } from './creatures.js';
import { settings } from './settings.js';
import { tileAt, tileAtPos, colOf, rowOf, cellX, cellZ } from './maze.js';
import { clamp, lerp, sstep, angleLerp } from './util.js';

const SCARE = 1.05, BACK = 0.8;                      // seconds; from BACK on the beast slides home. The catch stays until the respawn
const IN = new THREE.Vector3(0.34, -0.09, -0.54), OUT = new THREE.Vector3(1.05, -0.55, -0.55);
const KEY = new THREE.Vector3(-0.62, -0.18, -0.3);   // the side light in a close-up: low, and well off to the left of the eye
const BARS = 1.85;                                   // the rods stand this far from the middle of their cell, toward the cage (hollow.js)
const HALF = { watcher: 0.39, blind: 0.24 };         // from the neck joint to the middle of the head, metres
// The views of a catch. far: metres from the eye to the point the picture is about; turn: how far the snout points past
// him, across the picture; dip: how far it points down; roll: crown toward him; x, y: that point's place in the picture,
// metres; pitch: he looks up; low: his eyes sink to this height; at: the point in the head, metres from the neck joint
// (unset: its middle); key: where the side light stands, if not at KEY. All of it is turned over left to right when the shot is mirrored.
const CALLED = ['side', 'above', 'low', 'near'];
const VIEWS = {
  watcher: {
    side: { far: 0.76, turn: 0.9, dip: 0.06, roll: -0.4, x: 0.08, y: 0.03, jaw: 0.85 },
    above: { far: 0.82, turn: 0.6, dip: 0.75, roll: 0.25, x: 0.02, y: 0.08, jaw: 0.8, pitch: 0.6 },
    low: { far: 0.9, turn: 0.75, dip: 0.2, roll: -0.5, x: 0.05, y: 0.02, jaw: 0.8, pitch: 0.5, low: 0.6 },
    near: { far: 0.2, turn: 1.1, dip: 0.1, roll: -0.25, x: 0.02, y: 0.03, jaw: 0.7, at: [0.065, 0.1175, 0.48], key: [-0.55, -0.42, 0.28] },
  },
  blind: {
    side: { far: 0.62, turn: 0.9, dip: 0.06, roll: -0.4, x: 0.08, y: 0.06, jaw: 0.85 },
    above: { far: 0.7, turn: 0.6, dip: 0.6, roll: 0.25, x: 0.02, y: 0.08, jaw: 0.95, pitch: 0.55 },
    low: { far: 0.74, turn: 0.75, dip: -0.05, roll: 0.75, x: 0, y: 0.03, jaw: 0.95, pitch: 0.1, low: 0.42 },
    near: { far: 0.36, turn: 0.45, dip: -0.1, roll: -0.35, x: 0, y: 0, jaw: 1.2, at: [0, -0.09, 0.26] },
  },
};
const key = new THREE.Vector3(), ahead = new THREE.Vector3(), above = new THREE.Vector3(), headX = new THREE.Vector3(), headY = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), axis = new THREE.Vector3(), mid = new THREE.Vector3(), face = new THREE.Vector3();

// The bars between the player and a caged beast: { axis, at, side }, side pointing in toward the cage. Null if there are none.
function barsBetween(e, pos) {
  const c = colOf(e.pos.x), r = rowOf(e.pos.z), dc = colOf(pos.x) - c, dr = rowOf(pos.z) - r, x = Math.abs(dc) >= Math.abs(dr);
  const sc = x ? Math.sign(dc) : 0, sr = x ? 0 : Math.sign(dr);
  if (!sc && !sr) return null;
  for (let k = 1; k <= 3; k++) if (tileAt(c + sc * k, r + sr * k) === '=') {
    const side = x ? -sc : sr;   // rows run down -z
    return { axis: x ? 'x' : 'z', at: (x ? cellX(c + sc * k) : cellZ(r + sr * k)) + side * BARS, side };
  }
  return null;
}

export class CloseShot {
  constructor(foot, stalkers) {
    Object.assign(this, { foot, stalkers, e: null, kind: '', t: 0, shake: 0, bars: null, view: 'side', mirror: 1, bag: [], sides: {} });
    this.hand = grabHand(); this.hand.visible = false; foot.camera.add(this.hand);
    this.dimHome = foot.dim.position.clone();
  }
  get calm() { return settings.calm; }
  // The next catch: all four views before one comes back, never the same twice running, and a view that comes back is
  // turned over left to right.
  draw() {
    if (!this.bag.length) {
      this.bag = [...CALLED]; for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      if (this.bag[3] === this.view) this.bag.unshift(this.bag.pop());
    }
    const view = this.bag.pop();
    return [view, this.sides[view] = -(this.sides[view] || (Math.random() < 0.5 ? 1 : -1))];
  }
  // as: [view, mirror (1 or -1)], for a picture or a test that wants one of them
  start(kind, e, as) {
    this.stop();
    [this.view, this.mirror] = as || (kind === 'catch' ? this.draw() : ['side', Math.random() < 0.5 ? 1 : -1]);
    if (this.foot.hands) this.foot.hands.away = true;
    // Both shots face the beast: the scare must show the cage, and a head put where he happens to look can end up in
    // a wall or off the screen. With reduced motion that is one cut.
    const f = this.foot, there = Math.atan2(-(e.pos.x - f.pos.x), -(e.pos.z - f.pos.z)), scare = kind === 'scare';
    Object.assign(this, { e, kind, t: 0, yaw: there, yaw0: f.yaw, pitch0: f.pitch, hold: f.pos.clone(), bars: scare ? barsBetween(e, f.pos) : null, cut: this.calm, eyeY: f.camera.position.y });
    e.shot = { pos: new THREE.Vector3(), yaw: this.yaw + Math.PI, face: { pos: new THREE.Vector3(), look: new THREE.Vector3(), jaw: 0.6, roll: 0 } };
    this.room = 0.4; while (this.room < 3 && tileAtPos(f.pos.x - Math.sin(there) * this.room, f.pos.z - Math.cos(there) * this.room) !== '#') this.room += 0.1;   // free floor toward the beast
    this.place();
    // hugging a wall: the back of the head goes to the open side of him, not into the stone
    if (!as && !scare) {
      const inRock = () => tileAtPos(e.shot.face.pos.x + right.x * 0.25 * this.mirror, e.shot.face.pos.z + right.z * 0.25 * this.mirror) === '#';
      if (inRock()) { this.mirror *= -1; this.place(); if (inRock()) { this.mirror *= -1; this.place(); } }
      this.sides[this.view] = this.mirror;
    }
  }
  stop() {
    if (this.e) this.e.shot = null;
    this.e = null; this.kind = ''; this.shake = 0; this.hand.visible = false; this.foot.dim.position.copy(this.dimHome);
    if (this.foot.hands) this.foot.hands.away = false;
  }
  update(dt) {
    if (!this.e) return;
    this.t += dt;
    if (this.kind === 'scare' && this.t > SCARE) return this.stop();
    if (this.kind === 'catch') { this.foot.pos.copy(this.hold); this.foot.vel.set(0, 0, 0); }
    this.place();
  }
  // Where the head is now: the point the picture is about `far` metres ahead of the eyes, the snout `turn` radians past them.
  place() {
    const { e, t, calm, foot, mirror } = this, s = e.shot, F = s.face, eye = foot.camera.position, tall = e.kind === 'watcher', scare = this.kind === 'scare';
    const wide = clamp((foot.camera.aspect - 0.46) / 0.9, 0, 1);   // an upright phone must hold the whole head: further off, and less turned
    let far, turn, dip, roll, side, lift, at = null, pitch = 0;
    if (scare) {
      const k = calm ? 1 : sstep(0, 0.16, t);
      far = lerp(2.4, tall ? 1.05 : 0.9, k); turn = 0.7; dip = 0.1; roll = -0.35; side = -0.1; lift = 0.06; F.jaw = lerp(0.35, 0.72, k);
    } else {
      const V = VIEWS[e.kind][this.view], k = calm ? 1 : sstep(0, 0.4, t), press = calm ? 0 : Math.max(0, t - 0.5) * 0.12;
      ({ turn, dip, at, pitch = 0 } = V); side = V.x; lift = V.y; roll = V.roll * k;
      far = lerp(clamp(this.room - 0.75, V.far, V.far + 0.95), V.far, k) - press * Math.min(1, V.far / 0.7); F.jaw = lerp(0.45, V.jaw, k);
      if (V.low) eye.y = lerp(this.eyeY, foot.pos.y + V.low, calm ? 1 : sstep(0, 0.22, t));   // thrown to the floor
    }
    far += (at ? 0.05 : 0.3) * (1 - wide); turn *= lerp(0.65, 1, wide);
    fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); right.set(-fwd.z, 0, fwd.x);
    ahead.copy(fwd).multiplyScalar(Math.cos(pitch)); ahead.y = Math.sin(pitch); above.copy(fwd).multiplyScalar(-Math.sin(pitch)); above.y = Math.cos(pitch);
    // the snout comes toward him and across the picture to the left, the hand has the right (mirrored: the other way
    // round). The head is rolled crown toward him: the lower jaw then swings away across the picture and the two jaws
    // read as jaws, not as a post
    axis.copy(fwd).multiplyScalar(-Math.cos(turn)).addScaledVector(right, -Math.sin(turn) * mirror).multiplyScalar(Math.cos(dip)); axis.y = -Math.sin(dip);
    mid.copy(eye).addScaledVector(ahead, far).addScaledVector(right, side * mirror).addScaledVector(above, lift);
    F.roll = roll * mirror; F.pos.copy(mid).addScaledVector(axis, at ? -at[2] : -HALF[e.kind]);
    if (at) {   // the head's own right and up, as lookAt and the roll will turn it
      headX.crossVectors(UP, axis).normalize().applyAxisAngle(axis, F.roll); headY.crossVectors(axis, headX);
      F.pos.addScaledVector(headX, -at[0] * mirror).addScaledVector(headY, -at[1]);
    }
    F.look.copy(F.pos).addScaledVector(axis, 2);
    this.tilt = pitch;
    const reach = Math.hypot(F.pos.x - foot.pos.x, F.pos.z - foot.pos.z) + (tall ? 1.45 : 1.5);
    s.pos.set(foot.pos.x + fwd.x * reach, 0, foot.pos.z + fwd.z * reach);
    // one that took him from against a wall stands nearer, its neck drawn in: never a body inside the rock
    for (let k = 0; k < 6 && tileAt(colOf(s.pos.x), rowOf(s.pos.z)) === '#'; k++) s.pos.addScaledVector(fwd, -0.3);
    if (!scare) return;
    const B = this.bars;
    if (B) {   // the chest stays inside the rods: only the neck, the head and its arms come through
      const o = B.axis === 'x' ? 'z' : 'x', least = B.at + B.side * (tall ? 1.05 : 1.15);
      if ((s.pos[B.axis] - least) * B.side < 0) { s.pos[B.axis] = least; s.pos[o] = lerp(s.pos[o], e.pos[o], 0.6); }
    }
    // Let go: it slides back to where it really stands, so nothing jumps when the shot ends.
    const home = calm ? 0 : sstep(BACK, SCARE - 0.03, t);
    if (home > 0) {
      s.pos.lerp(e.pos, home); s.yaw = angleLerp(this.yaw + Math.PI, e.yaw, home);
      face.set(e.pos.x - Math.sin(e.yaw) * (tall ? 1.3 : 1.9), tall ? 2.7 : 0.8, e.pos.z - Math.cos(e.yaw) * (tall ? 1.3 : 1.9));
      F.pos.lerp(face, home); F.look.lerp(eye, home); F.roll *= 1 - home; F.jaw = lerp(F.jaw, 0.9, home);
    }
  }
  // Sniffed at from arm's length: the same low side light, softer, so there is a face and not a glare or a black hole.
  sniffed() {
    const { foot } = this, near = this.stalkers.list.some((e) => !e.off && e.state === 'sniff' && Math.hypot(e.pos.x - foot.pos.x, e.pos.z - foot.pos.z) < 3.4);
    this.low = lerp(this.low || 0, near ? 1 : 0, 0.06); if (this.low < 0.01) { this.low = 0; return; }
    foot.light.intensity *= lerp(1, 0.4, this.low);
    foot.dim.position.lerpVectors(this.dimHome, KEY, this.low); foot.dim.intensity = lerp(foot.dim.intensity, 7, this.low);
  }
  // After the game camera is set: turn it to the face, move the hand, light them.
  camera(camera) {
    if (!this.e) return this.sniffed();
    const { t, calm, foot } = this, scare = this.kind === 'scare';
    this.shake = calm ? 0 : scare ? (t < 0.8 ? 1.8 : 0.6) : (t > 0.2 ? 1.8 : 0.8);
    if (this.cut) { this.cut = false; foot.yaw = camera.rotation.y = this.yaw; foot.pitch = camera.rotation.x = this.tilt; }
    else if (!calm) {
      const k = sstep(0, 0.11, t);
      foot.yaw = camera.rotation.y = angleLerp(this.yaw0, this.yaw, k);
      foot.pitch = camera.rotation.x = lerp(this.pitch0, this.tilt, k);
      if (scare) { const rip = 0.25 * sstep(0.68, 0.8, t) * (1 - sstep(0.84, SCARE - 0.03, t)); camera.position.x += Math.sin(this.yaw) * rip; camera.position.z += Math.cos(this.yaw) * rip; }
    }
    this.hand.visible = scare && t > 0.16 && t < 0.92;
    if (this.hand.visible) {
      const k = calm ? 1 : sstep(0.16, 0.3, t) * (1 - sstep(0.76, 0.92, t));
      // on a narrow screen a smaller hand, nearer the edge: it must not cover the face
      const wide = clamp((camera.aspect - 0.46) / 1.04, 0, 1);
      this.hand.scale.setScalar(lerp(0.55, 1, wide)); this.hand.scale.x *= this.mirror;
      this.hand.position.lerpVectors(OUT, IN, k); this.hand.position.x *= lerp(0.55, 1, wide) * this.mirror;
      this.hand.userData.clench(calm ? 0.6 : sstep(0.26, 0.55, t));
    }
    // The torch gutters down and the light comes from the side. Only the picture: torchOn, which they see, is untouched.
    const on = scare ? 1 - sstep(BACK, SCARE, t) : 1;
    foot.light.intensity *= lerp(1, 0.14, on);
    const own = !scare && VIEWS[this.e.kind][this.view].key; if (own) key.fromArray(own); else key.copy(KEY);
    key.x *= this.mirror; foot.dim.position.lerpVectors(this.dimHome, key, on); foot.dim.distance = 7;
    foot.dim.intensity = lerp(foot.dim.intensity, (foot.torchOn ? 13 : 8) * (this.e.kind === 'watcher' ? 1 : 0.6), on);   // the Listener is pale: less light, or it is all one white
  }
}
