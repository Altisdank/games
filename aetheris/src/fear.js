// The Drifter's fear in the maze: his heart, his breath and his voice, and what his eyes do.
// Gameplay-neutral: nothing here is heard by the creatures (only the microphone is).
//   heart  beats faster the closer the nearest one is (path metres), and after a fright. Every beat
//          is a thump in the ears and a red throb around the screen edges (look.js uThrob / uPulse).
//   breath pants harder every time one comes, most the first time; held while one is at his face.
//   voice  gasps, whimpers and moans, terrified; a cry at the first scare.
//   shake  camera shake at a fright (never with reduced motion).
import { clamp } from './util.js';

const FAR = 24, NEAR = 2.5;   // path metres: no fear beyond FAR, full terror at NEAR

export class Fear {
  constructor(audio, calm = false) {
    this.audio = audio; this.calm = calm;
    this.reset();
  }
  reset() {
    Object.assign(this, { k: 0, panic: 0, breath: 0, phase: 0, pulse: 0, dub: -1, throb: 0, shake: 0,
      encounters: 0, scares: 0, pantT: 0, voiceT: 4, quietT: 0, held: false, cue: [], near: new Map(), bpm: 70, cageT: 0, ring: 1 });
  }
  // A fright: 1 = the first scare (the worst), smaller for later ones.
  scare(v = 1) {
    this.scares++;
    this.panic = Math.max(this.panic, v); this.breath = Math.max(this.breath, v); this.shake = Math.max(this.shake, v);
    const A = this.audio, first = this.scares === 1;
    A.fearVoice('gasp', v);
    if (v > 0.6) this.cue.push([0.18, 'cry', v], [first ? 1.4 : 1.1, 'sob', v], [first ? 2.3 : 2.0, 'sob', v * 0.8], [first ? 3.6 : 3.0, 'moan', v * 0.8]);
    if (first) this.cue.push([5.2, 'whimper', 0.9], [7.5, 'sob', 0.6], [10, 'moan', 0.6]);
  }
  // One came into his life again (it is near and he can feel it): heavier breathing every time.
  encounter() {
    this.encounters++;
    const first = this.encounters === 1;
    this.breath = Math.max(this.breath, first ? 0.95 : Math.min(0.9, 0.55 + 0.08 * this.encounters));
    this.panic = Math.max(this.panic, first ? 0.6 : 0.3);
    if (!this.held) this.cue.push([0.25, first ? 'whimper' : 'gasp', first ? 0.9 : 0.55]);
  }

  // st: Stalkers (list, holding, chasing). Returns the look: { throb 0..1, pulse 0..1, shake 0..1 }.
  update(dt, st, active = true) {
    const A = this.audio;
    let nearest = Infinity, closest = null;
    if (active) for (const e of st.list) {
      if (e.off || e.dead) continue;
      if (e.pathDist < nearest) { nearest = e.pathDist; closest = e; }
      // an encounter: it comes within 16 m along the floor (seen or close enough to smell), after being away for 8 s
      const n = this.near.get(e.id) || { on: false, away: 99 };
      const close = e.pathDist < 16 && (e.los || e.pathDist < 10);
      if (close && !n.on && n.away > 8) this.encounter();
      n.away = close ? 0 : n.away + dt; n.on = close; this.near.set(e.id, n);
    }
    const kNow = active ? clamp(1 - (nearest - NEAR) / (FAR - NEAR), 0, 1) : 0;
    const chased = active && !!st.chasing;
    this.k += ((chased ? Math.max(kNow, 0.85) : kNow) - this.k) * Math.min(1, dt * 2.5);
    this.panic = Math.max(0, this.panic - dt / 14);
    this.breath = Math.max(this.k * 0.85, this.panic, this.breath - dt / 22);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const held = active && st.holding;
    if (held !== this.held) { this.held = held; if (!held) { this.quietT = 0; this.cue.push([0.9, 'whimper', 0.5]); } }

    // a caged one that cannot come: after 6 s the red ring eases to half, so it keeps meaning something
    this.cageT = closest?.sealed ? this.cageT + dt : 0;
    this.ring += ((this.cageT > 6 ? 0.5 : 1) - this.ring) * Math.min(1, dt);

    // ---- the heart: lub-dub, faster and harder as it comes
    const fear = Math.max(this.k, this.panic * 0.9);
    this.bpm = 66 + 104 * fear ** 0.8 + (held ? -12 : 0);
    this.phase += dt * this.bpm / 60;
    if (this.phase >= 1) {
      this.phase -= 1;
      if (fear > 0.06) { A.heartbeat(0.25 + 0.75 * fear, held); this.pulse = 1; this.dub = held ? 0.24 : 0.17; }
    }
    if (this.dub > 0 && (this.dub -= dt) <= 0) this.pulse = Math.max(this.pulse, 0.6);
    this.pulse = Math.max(0, this.pulse - dt * 5);
    this.throb += (clamp(fear * 1.15, 0, 1) - this.throb) * Math.min(1, dt * 3);

    // ---- breath: panting harder each time, held while it is at his face
    if (!held && this.breath > 0.12 && (this.pantT -= dt) <= 0) {
      this.pantT = 1.7 - 1.15 * this.breath + Math.random() * 0.15;
      A.pant(this.breath);
    }
    // ---- voice: whimpers and moans while afraid (not while holding his breath)
    for (const c of this.cue) c[0] -= dt;
    this.cue.sort((a, b) => a[0] - b[0]);
    while (this.cue.length && this.cue[0][0] <= 0) { const [, kind, v] = this.cue.shift(); if (!held || kind === 'gasp') A.fearVoice(kind, v); }
    if (!held && this.breath > 0.45 && (this.voiceT -= dt) <= 0) {
      this.voiceT = 3 + Math.random() * 5 + (1 - this.breath) * 6;
      A.fearVoice(chased ? (Math.random() < 0.5 ? 'cry' : 'sob') : Math.random() < 0.6 ? 'whimper' : 'moan', this.breath * 0.8);
    }
    const calm = this.calm;
    return { throb: this.throb, ring: this.ring, pulse: calm ? 0 : this.pulse, shake: calm ? 0 : this.shake, bpm: this.bpm };
  }
}
