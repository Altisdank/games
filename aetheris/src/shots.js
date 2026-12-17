// The two close-ups (design/critic-round4.md): the first scare at the bars and being caught. Visual only.
// The creature is borrowed for a moment and drawn with its face in front of the eyes (e.shot, read by
// stalkers.animate and creatures.js); a clawed hand on the camera does the grab. With reduced motion
// there is no view turn, no shake and no movement: the face and hand are simply there.
import * as THREE from 'three';
import { grabHand } from './creatures.js';
import { lerp, sstep, angleLerp } from './util.js';

const SCARE = 1.05;                                  // seconds; the catch stays until the respawn
const IN = new THREE.Vector3(0.37, -0.12, -0.56), OUT = new THREE.Vector3(1.05, -0.55, -0.55);
const fwd = new THREE.Vector3();

export class CloseShot {
  constructor(foot, stalkers, calm) {
    Object.assign(this, { foot, stalkers, calm, e: null, kind: '', t: 0, shake: 0 });
    this.hand = grabHand(); this.hand.visible = false; foot.camera.add(this.hand);
    this.dimHome = foot.dim.position.clone();
  }
  start(kind, e) {
    this.stop();
    const f = this.foot, yaw = this.calm ? f.yaw : Math.atan2(-(e.pos.x - f.pos.x), -(e.pos.z - f.pos.z));
    Object.assign(this, { e, kind, t: 0, yaw, yaw0: f.yaw, pitch0: f.pitch, hold: f.pos.clone() });
    e.shot = { pos: new THREE.Vector3(), yaw: yaw + Math.PI, face: { pos: new THREE.Vector3(), look: new THREE.Vector3(), jaw: 0.6 } };
    this.place();
  }
  stop() {
    if (this.e) this.e.shot = null;
    this.e = null; this.kind = ''; this.shake = 0; this.hand.visible = false; this.foot.dim.position.copy(this.dimHome);
  }
  update(dt) {
    if (!this.e) return;
    this.t += dt;
    if (this.kind === 'scare' && this.t > SCARE) return this.stop();
    if (this.kind === 'catch') { this.foot.pos.copy(this.hold); this.foot.vel.set(0, 0, 0); }
    this.place();
  }
  // Where the face is now, in front of the eyes.
  place() {
    const { e, t, calm, foot } = this, s = e.shot, F = s.face, eye = foot.camera.position, tall = e.kind === 'watcher';
    fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    let d, up, aim;
    if (this.kind === 'scare') {
      const k = calm ? 1 : sstep(0, 0.16, t), back = calm ? 0 : sstep(0.78, SCARE, t);
      d = lerp(tall ? 2.6 : 2.2, tall ? 1.42 : 1.15, k) + back * 1.2;
      up = tall ? 0.02 : 0.05; aim = -0.08; F.jaw = lerp(0.35, 0.8, k);
    } else {
      const k = calm ? 1 : sstep(0, 0.4, t), press = calm ? 0 : Math.max(0, t - 0.5) * 0.1;
      d = lerp(tall ? 1.9 : 1.4, tall ? 1.2 : 0.8, k) - press;
      up = tall ? 0.24 : 0.2; aim = 0.12; F.jaw = lerp(0.5, 1.3, k); F.wide = lerp(1.2, 1.75, k);
    }
    F.pos.copy(eye).addScaledVector(fwd, d); F.pos.y += up;
    F.look.copy(eye); F.look.y += aim;
    s.pos.copy(foot.pos).addScaledVector(fwd, d + (tall ? 1.45 : 1.5)); s.pos.y = 0;
  }
  // After the game camera is set: turn it to the face, move the hand, light them.
  camera(camera) {
    if (!this.e) return;
    const { t, calm, foot } = this, scare = this.kind === 'scare';
    this.shake = calm ? 0 : scare ? (t < 0.8 ? 1.8 : 0.6) : (t > 0.2 ? 1.8 : 0.8);
    if (!calm) {
      const k = sstep(0, 0.11, t);
      foot.yaw = camera.rotation.y = angleLerp(this.yaw0, this.yaw, k);
      foot.pitch = camera.rotation.x = lerp(this.pitch0, 0, k);
      if (scare) { const rip = sstep(0.68, 0.8, t); camera.position.x += Math.sin(this.yaw) * 0.25 * rip; camera.position.z += Math.cos(this.yaw) * 0.25 * rip; }
    }
    this.hand.visible = scare && t > 0.16 && t < 0.92;
    if (this.hand.visible) {
      const k = calm ? 1 : sstep(0.16, 0.3, t) * (1 - sstep(0.76, 0.92, t));
      this.hand.position.lerpVectors(OUT, IN, k); this.hand.position.x *= Math.min(1, camera.aspect / 1.78);
      this.hand.userData.clench(calm ? 0.5 : sstep(0.3, 0.55, t));
    }
    foot.dim.position.set(-0.3, 0.35, -0.15); foot.dim.distance = 7; foot.dim.intensity = this.kind === 'catch' ? (foot.torchOn ? 1 : 4) : foot.torchOn ? 3 : 7;
  }
}
