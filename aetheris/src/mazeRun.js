// One run through the Hollow maze: checkpoints, gates and guidance, stones, the things in the dark,
// warnings, lessons, ambience and the scan route. story.js owns the chapters and hands the maze over to this.
import * as THREE from 'three';
import { GATES, EXIT, CHECKPOINTS, CELL, EXIT_FIELD, cellX, cellZ, colOf, rowOf, tileAt, idx, stepToExit, CLIMB_Z } from './maze.js';
import { Stalkers } from './stalkers.js';
import { Stones } from './stones.js';
import { Fear } from './fear.js';
import { CloseShot } from './shots.js';
import { TUNE } from './tuning.js';
import { tr } from './i18n.js';

// What the objective says for each gate still ahead: [key, Swedish, English]
const GATE_TEXT = [
  ['door', 'Gå till dörren', 'Cross to the door'],
  ['sleeper', 'Ta dig förbi den sovande', 'Get past the sleeper'],
  ['galleries', 'Korsa gallerierna', 'Cross the galleries'],
  ['wind', 'Följ vinden nedåt', 'Follow the wind down'],
  ['wind', 'Följ vinden nedåt', 'Follow the wind down'],
];
export const MAZE_HINTS = {
  door: ['Dörren är i den höga muren. Plocka upp en sten med E på vägen.', 'The door is in the high wall. Pick up a stone with E on the way.'],
  sleeper: ['Den ser inte. Kasta en sten västerut längs raden, lite uppåt, och smyg sedan genom dörren.', 'It cannot see. Throw a stone west along the row, aimed a little up, then sneak through the door.'],
  galleries: ['Ögon ser ljus: släck facklan nära dem. Klickande hör steg: smyg nära dem. Nischerna gömmer dig.', 'Eyes see light: torch off near them. Clicking hears steps: sneak near them. The niches hide you.'],
  wind: ['Locka bort den sista med en sten längs raden, och smyg sedan genom dörren.', 'Lure the last one away with a stone along the row, then slip through the door.'],
};
export const MAZE_TOUCH_HINTS = {
  door: ['Dörren är i den höga muren. Tryck på Plocka upp vid en sten på vägen.', 'The door is in the high wall. Tap Pick up at a stone on the way.'],
  sleeper: ['Den ser inte. Håll Kasta, sikta västerut lite uppåt, släpp, och smyg sedan genom dörren.', 'It cannot see. Hold Throw, aim west and a little up, let go, then sneak through the door.'],
  galleries: ['Ögon ser ljus: tryck Fackla nära dem. Klickande hör steg: tryck Smyg nära dem. Nischerna gömmer dig.', 'Eyes see light: tap Torch near them. Clicking hears steps: tap Sneak near them. The niches hide you.'],
  wind: ['Locka bort den sista med en sten längs raden, och smyg sedan genom dörren.', 'Lure the last one away with a stone along the row, then slip through the door.'],
};

const at = (c, r, y = 0) => new THREE.Vector3(cellX(c), y, cellZ(r));
const faceOut = (c, r) => { const n = stepToExit(c, r) || [c, r + 1]; return Math.atan2(-(n[0] - c), n[1] - r); };
const FIRST_CP = CHECKPOINTS.find(([, r]) => r < 6);

export class MazeRun {
  constructor({ hollow, foot, audio, hud, mobile }) {
    Object.assign(this, { hollow, foot, audio, hud, mobile });
    this.stalkers = new Stalkers(hollow.group, audio);
    this.stalkers.onSlam = (c, r) => hollow.shakeBars(c, r);
    this.stones = new Stones(hollow.group, hollow);
    this.stones.onNoise = (p) => { this.stalkers.hear(p, 'stone'); this.soundAt(p, (pan, vol) => audio.stoneHit(pan, vol, false)); };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
    this.routeLine = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0x9fdfe6, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0, fog: false }));
    this.routeLine.frustumCulled = false; hollow.group.add(this.routeLine);
    this.aiming = false; this.origin = new THREE.Vector3();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;   // no forced head turn or torch gutter
    this.voiceOn = false;   // set by main.js when the microphone is on
    this.shot = new CloseShot(foot, this.stalkers, this.calm);
    this.fear = new Fear(audio, this.calm); this.look = { throb: 0, pulse: 0, shake: 0 };
    this.reset();
  }
  reset() {
    this.cp = [...FIRST_CP]; this.gate = 0; this.routeT = 0; this.ctrlWarnT = 0;
    this.amb = { drip: 2, knock: 9, scrape: 20, drag: 14, drop: 45, quiet: 0 };
    // Scripted moments (design/scares.md), once per run: the entrance, the first scare, the first visit.
    this.entered = false; this.scared = false; this.visited = false; this.dread = 0; this.jolt = 0; this.yank = null;
    this.shot.stop(); this.hushT = 0; this.later = null;
    this.fear.reset();
    this.hollow.setCheckpoint(...this.cp);
    this.stalkers.reset();
  }
  get chasing() { return this.stalkers.chasing; }
  get threat() { return this.stalkers.threat; }

  goal() {
    const [key, sv, en] = GATE_TEXT[this.gate];
    const target = this.gate < GATES.length ? at(...GATES[this.gate], 1.5) : new THREE.Vector3(cellX(EXIT[0]), 1.5, CLIMB_Z - 6);
    return { key, text: tr(sv, en), target };
  }

  // Each frame while the player is in the maze. Returns { warn, caught }.
  update(dt, fading) {
    const f = this.foot, p = f.pos, c = colOf(p.x), r = rowOf(p.z);
    if (tileAt(c, r) === 'C' && p.y < 2 && (c !== this.cp[0] || r !== this.cp[1])) {
      this.cp = [c, r]; this.hollow.setCheckpoint(c, r); this.audio.checkpoint();
      this.hud.toast(tr('Kontrollpunkt. Hit kommer du tillbaka.', 'Checkpoint. You come back here.'));
    }
    while (this.gate < GATES.length && r > GATES[this.gate][1]) this.gate++;
    this.moments(dt, c, r);
    if (this.shot.kind === 'catch') this.stalkers.animate(this.shot.e, dt);   // everything else holds still
    const caught = fading ? null : this.stalkers.update(dt, { pos: p, lit: f.torchOn, sound: f.sound, niche: this.hollow.inNiche(p), voice: f.voice || 0 }, f);
    this.look = this.fear.update(dt, this.stalkers, true);
    this.ambience(dt, c, r);
    this.ctrlWarnT -= dt;
    return { warn: this.warning(), caught };
  }
  // Out of the maze (swing cave, climb): quiet, no threat.
  idle(dt) {
    this.stalkers.threat = 0; this.stalkers.chasing = null; this.stalkers.closest = null; this.audio.wind(0, 0); this.audio.mazeBed(0); this.audio.ambLevel(1);
    this.jolt = 0; this.dread = 0; this.shot.stop(); this.hushT = 0; this.look = this.fear.update(dt, this.stalkers, false);
    for (const e of this.stalkers.list) { e.mesh.visible = false; e.mesh.userData.drool.visible = false; }
    this.stones.update(dt, null); this.fadeRoute(dt);
  }
  // Every frame in chapter 2: stones in flight, the aiming arc, the bars, the scan route.
  tick(dt, time, camera) {
    this.stones.update(dt, this.aiming && this.foot.inMaze ? { origin: this.throwOrigin(camera), yaw: this.foot.yaw, pitch: this.foot.pitch } : null);
    this.hollow.updateMaze(dt, time);
    this.fadeRoute(dt);
  }

  // The scripted moments: entering, the first scare at the bars, the first visit in the galleries.
  moments(dt, c, r) {
    const f = this.foot, st = this.stalkers, calm = this.calm;
    this.dread = Math.max(0, this.dread - dt / 9);
    this.jolt = Math.max(0, this.jolt - dt * 0.9);
    f.gutter = Math.max(0, (f.gutter || 0) - dt / 1.5);
    if (!this.entered && r >= 7 && f.pos.y < 4) {
      this.entered = true; this.dread = 1; this.audio.mazeEnter(); this.hud.say('entrance');
      this.gutterAt = 5;   // the torch gutters 5 s in (scares.md S1)
    }
    if (this.gutterAt > 0 && (this.gutterAt -= dt) <= 0 && !calm) f.gutter = 1;
    // The first scare: the thing behind the bars throws itself at them and reaches through for you.
    if (!this.scared && r === 8 && c <= 8 && f.pos.y < 4 && st.grace <= 0) {
      this.scared = true; this.jolt = 1; this.fear.scare(1);
      const w = st.lunge('w0', f.pos);
      // The grab: its face at the bars, its hand in from the side; he is dragged a step, then tears free.
      if (w) { this.shot.start('scare', w); this.hushT = 2; }
      if (w && !calm) this.yank = { x: w.pos.x, z: w.pos.z, t: 0.2 };
      this.audio.jaw(0.6, 1, 'snap'); this.audio.barsRattle(0.6, 1);
      this.later = tr('Den kommer inte ut. Andas.', 'It cannot get out. Breathe.');
    }
    this.shot.update(dt);
    this.hushT = Math.max(0, this.hushT - dt);
    if (this.later && this.hushT <= 0) { this.hud.toast(this.later); this.later = null; }
    if (this.yank) {
      const Y = this.yank, dx = Y.x - f.pos.x, dz = Y.z - f.pos.z, d = Math.hypot(dx, dz) || 1, step = 4.5 * dt;
      if (this.hollow.walkable(f.pos.x + dx / d * step, f.pos.z + dz / d * step)) { f.pos.x += dx / d * step; f.pos.z += dz / d * step; }
      if ((Y.t -= dt) <= 0) this.yank = null;
    }
    // The first visit: entering the galleries, the nearest Blind comes to smell where you stand.
    if (!this.visited && r >= 18 && r <= 24 && st.grace <= 0 && !st.chasing) {
      this.visited = true; st.summon('B2', f.pos);
    }
  }

  warning() {
    const st = this.stalkers, ch = st.chasing, list = st.list;
    if (st.closest && !ch) return this.voiceOn ? tr('Rör dig inte. Inte ett ljud. Den hör din röst.', 'Do not move. Not a sound. It can hear your voice.') : tr('Rör dig inte. Inte ett ljud.', 'Do not move. Not a sound.');
    if (list.some((e) => e.state === 'sniff' && e.visit && !e.close)) return tr('Något kommer. Stå helt still.', 'Something is coming. Stand completely still.');
    const light = list.some((e) => e.kind === 'watcher' && (e.sees || e.spilt));
    // `chasing` only counts one that can reach you: a caged one is beaten by the dark or by stillness.
    if (ch && ch.kind === 'blind' && this.foot.voice > 0) return tr('Den följer din röst. Var tyst.', 'It follows your voice. Be quiet.');
    if (ch) return ch.kind === 'watcher' ? tr('Spring! Bryt sedan dess sikt.', 'Run! Then break its sight.') : tr('Sluta springa. Den följer dina steg.', 'Stop running. It follows your steps.');
    if (light) return this.mobile ? tr('Den ser ditt ljus. Släck facklan.', 'It sees your light. Put out your torch.') : tr('Den ser ditt ljus. Släck facklan (F).', 'It sees your light. Put out your torch (F).');
    if (this.foot.voice > 0 && list.some((e) => e.hears)) return tr('Den hörde din röst. Var tyst.', 'It heard your voice. Be quiet.');
    if (list.some((e) => e.kind === 'blind' && e.hears)) return tr('Den hörde dig. Stå still.', 'It heard you. Be still.');
    if (list.some((e) => e.pathDist < TUNE.maze.warnDist && (e.state !== 'patrol' || e.sus > 0.1))) return tr('Göm dig. Var tyst.', 'Hide. Stay quiet.');
    return '';
  }
  // Ctrl pressed while it could close the tab (desktop, no keyboard lock). Throttled.
  ctrlWarning() {
    if (this.mobile || this.ctrlWarnT > 0) return;
    this.ctrlWarnT = 12; this.hud.toast(tr('Ctrl+W stänger fliken. Spela i helskärm, eller smyg med C.', 'Ctrl+W closes the tab. Play fullscreen, or sneak with C.'));
  }

  lessons(teach) {
    const p = this.foot.pos, r = rowOf(p.z);
    if (r <= 5 && this.nearStone(p, 6)) teach('stone',
      tr('Tryck <b>E</b> för att plocka upp. Klicka för att kasta. De följer ljudet.', 'Press <b>E</b> to pick up. Click to throw. They follow the sound.'),
      tr('Tryck på <b>Plocka upp</b>. Håll <b>Kasta</b>, sikta, släpp. De följer ljudet.', 'Tap <b>Pick up</b>. Hold <b>Throw</b>, aim, let go. They follow the sound.'), 10);
    if (r >= 10 && r <= 13) teach('sneak',
      tr('Håll <b>Ctrl</b> eller <b>C</b> för att smyga. Nära hörs även det.', 'Hold <b>Ctrl</b> or <b>C</b> to sneak. Close by, even that is heard.'),
      tr('Tryck på <b>Smyg</b>. Nära hörs även det.', 'Tap <b>Sneak</b>. Close by, even that is heard.'), 10);
    if (r >= 14 && r <= 15 && this.stones.carried > 0) teach('aim',
      tr('Håll för att se bågen. Sikta lite uppåt för att kasta långt.', 'Hold to see the arc. Aim a little up to throw far.'),
      tr('Håll <b>Kasta</b> för att se bågen. Sikta lite uppåt för att kasta långt.', 'Hold <b>Throw</b> to see the arc. Aim a little up to throw far.'), 9);
    if (this.chasing) teach('outrun',
      tr('<b>Skift</b> springer: snabbare än alla här, men det hörs.', '<b>Shift</b> runs: faster than any of them, but loud.'),
      tr('<b>Spring</b> är snabbare än alla här, men det hörs.', '<b>Run</b> is faster than any of them, but loud.'), 7);
  }
  nearStone(p, d) { return this.stones.pickups.some((s) => !s.taken && s.mesh.position.distanceTo(p) < d); }
  context() {
    if (!this.stones.canPick(this.foot.pos)) return '';
    return this.mobile ? tr('Tryck på <b>Plocka upp</b>', 'Tap <b>Pick up</b>') : tr('Tryck <b>E</b> för att plocka upp stenen', 'Press <b>E</b> to pick up the stone');
  }

  catchShot(by) { this.yank = null; this.later = null; this.shot.start('catch', by); this.hushT = 9; }
  // Caught: back to the last checkpoint, torch out, a stone in hand, everything as it was, a moment of grace.
  respawn() {
    const [c, r] = this.cp;
    this.foot.place(cellX(c), 0, cellZ(r), faceOut(c, r)); this.foot.torchOn = false;
    this.stones.carried = Math.max(1, this.stones.carried);
    this.stalkers.reset(TUNE.maze.grace);
    this.jolt = 0; this.yank = null; this.shot.stop(); this.hushT = 0;
  }

  pickUp() { if (!this.stones.pickUp(this.foot.pos)) return false; this.audio.stonePick(); return true; }
  // From the hand: a little ahead, right and below the eye.
  throwOrigin(camera) { return this.origin.set(0.22, -0.22, -0.55).applyQuaternion(camera.quaternion).add(camera.position); }
  throwStone(camera) { const s = this.stones.throw(this.throwOrigin(camera), this.foot.yaw, this.foot.pitch); if (s) this.audio.stoneThrow(); return s; }
  // A loud act of the player: 'scan' | 'sonic' | 'land'.
  loud(kind) { this.stalkers.hear(this.foot.pos, kind); if (kind === 'scan' && this.foot.inMaze) { this.stalkers.reveal(); this.scanRoute(); } }

  // The way out, drawn on the floor a few cells ahead.
  scanRoute() {
    const p = this.foot.pos, attr = this.routeLine.geometry.attributes.position;
    let cell = [colOf(p.x), rowOf(p.z)], n = 0, left = TUNE.maze.scanAhead;
    attr.setXYZ(n++, p.x, 0.08, p.z);
    while (left > 0 && n < 8 && (cell = stepToExit(...cell))) { attr.setXYZ(n++, cellX(cell[0]), 0.08, cellZ(cell[1])); left -= CELL; }
    attr.needsUpdate = true; this.routeLine.geometry.setDrawRange(0, n); this.routeLine.computeLineDistances();
    this.routeT = TUNE.maze.scanShow;
  }
  fadeRoute(dt) { this.routeT = Math.max(0, this.routeT - dt); this.routeLine.material.opacity = Math.min(1, this.routeT) * 0.8; this.routeLine.visible = this.routeT > 0; }

  // Drips, far knocks, a scrape behind you now and then, and the wind from the way out.
  ambience(dt, c, r) {
    const A = this.audio, a = this.amb, f = this.foot, st = this.stalkers;
    // Silence drops: now and then everything falls away for a few seconds. And while one is at your face.
    if ((a.drop -= dt) <= 0) { a.drop = 40 + Math.random() * 35; a.quiet = 4 + Math.random() * 3; }
    const quiet = (a.quiet = Math.max(0, a.quiet - dt)) > 0;
    if (a.quiet > 0 && a.quiet < dt * 1.5) A.drag(Math.random() < 0.5 ? -0.8 : 0.8, 0.6);   // and then something moves, far off
    A.ambLevel(st.closest ? 0.2 : quiet ? 0.04 : 1);
    A.mazeBed(this.entered ? (st.closest ? 0.3 : 1) : 0.4);
    if (quiet) return;
    if ((a.drag -= dt) <= 0) { a.drag = 25 + Math.random() * 30; A.drag(Math.random() * 2 - 1, 0.3 + Math.random() * 0.4); }
    if ((a.drip -= dt) <= 0) { a.drip = 1.5 + Math.random() * 4; A.drip(Math.random() * 2 - 1, 0.4 + Math.random() * 0.6); }
    if ((a.knock -= dt) <= 0) { a.knock = 9 + Math.random() * 14; A.knock(Math.random() * 2 - 1, 0.3 + Math.random() * 0.4); }
    if ((a.scrape -= dt) <= 0) { a.scrape = 20 + Math.random() * 25; A.scrape(Math.random() < 0.5 ? -0.9 : 0.9, 0.5); }
    const next = stepToExit(c, r) || [EXIT[0], EXIT[1] + 1];
    const dx = cellX(next[0]) - f.pos.x, dz = cellZ(next[1]) - f.pos.z, d = Math.hypot(dx, dz) || 1;
    const near = 1 - Math.min(1, (EXIT_FIELD[idx(c, r)] || 0) / 320);
    A.wind((dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / d, 0.25 + 0.75 * near);
  }
  soundAt(p, play) {
    const f = this.foot, dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz) || 1;
    play((dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / d, Math.max(0.15, 1 - d / 40));
  }
}
