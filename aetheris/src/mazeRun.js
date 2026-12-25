// One run through the Hollow maze: checkpoints, gates and guidance, stones, the things in the dark,
// warnings, lessons, ambience and the scan route. story.js owns the chapters and hands the maze over to this.
import * as THREE from 'three';
import { GATES, EXIT, ENEMIES, CHECKPOINTS, CELL, ROWS, EXIT_FIELD, ROOMS, cellX, cellZ, colOf, rowOf, tileAt, idx, stepToExit, blocksBody, tileAtPos, HALL_Z, CLIMB_Z, atPit, roomRow } from './maze.js';
import { Stalkers } from './stalkers.js';
import { Stones } from './stones.js';
import { Fear } from './fear.js';
import { CloseShot } from './shots.js';
import { TUNE } from './tuning.js';
import { EXIT_Y } from './hollow.js';
import { settings } from './settings.js';
import { tr } from './i18n.js';

// What the objective says for each gate still ahead (GATES, in order), and after the last: [key, Swedish, English]
const GATE_TEXT = [
  ['door', 'Gå till dörren', 'Cross to the door'],
  ['sleeper', 'Ta dig förbi den sovande', 'Get past the sleeper'],
  ['galleries', 'Korsa gallerierna', 'Cross the galleries'],
  ['bridge', 'Ta dig över bron', 'Get across the bridge'],
  ['deep', 'Följ handavtrycken till nästa dörr', 'Follow the handprints to the next door'],
  ['chasm', 'Över avgrunden, till dagsljuset', 'Across the chasm, to the daylight'],
  ['wind', 'Ta dig ut', 'Get out'],
];
const PASSAGE = ['Följ gången', 'Follow the passage'];   // past the first door, until the first scare is over: nobody has heard of a sleeper yet
// The lessons that say the same as a warning (by its key). Every other lesson waits until the warning has gone.
const AGREES = { ear: ['outrun'], voice: ['outrun'], eye: ['outsee'], near: ['sneak', 'planks'] };
const LAST_ROW = ENEMIES.find((e) => e.id === 'b4').route[0][1], LURE_ROW = LAST_ROW - 2;   // the last sleeper's door; from two rows before it the help is about him
const ROOM_ROW = ENEMIES.find((e) => e.id === 'b1').route[0][1] - 2;   // the first sleeper's room begins here; in the corridors before it, help about its door would come too soon
// Help when you are stuck, by objective. Each line is said once, the last of a list at most twice.
export const MAZE_HINTS = {
  door: [['Dörren är i den höga muren. Plocka upp en sten med E på vägen.', 'The door is in the high wall. Pick up a stone with E on the way.']],
  sleeper: [['Den ser inte. Kasta en sten långt in i gången, förbi dörren, och sikta lite uppåt. Smyg sedan igenom medan den letar.', 'It cannot see. Throw a stone far down the passage, past the door, aimed a little up. Then sneak through while it searches.']],
  galleries: [
    ['Ögon ser ljus: släck facklan nära dem. De som klickar hör steg: smyg nära dem. Nischerna gömmer dig.', 'Eyes see light: torch off near them. The clicking ones hear steps: sneak near them. The niches hide you.'],
    ['Vilse? Q visar vägen en kort stund, men de som hör kommer dit.', 'Lost? Q shows the way for a moment, but the ones that hear will come.']],
  deep: [['En hör, en ser ljus. Smyg i mörkret och låt dem gå förbi. Handavtrycken och pilarna leder till nästa dörr.', 'One hears, one sees light. Sneak in the dark and let them pass. The handprints and arrows lead to the next door.']],
  lure: [['En av dem sover i dörröppningen. Kasta en sten förbi den, längs raden, lite uppåt. Smyg sedan igenom.', 'One of them sleeps in the doorway. Throw a stone past it, along the row, aimed a little up. Then sneak through.']],
  bridge: [['Varje steg på plankorna hörs långt bort. Smyg över när klickandet är längst bort. Eller kasta en sten ner i djupet och hör vad som följer efter.', 'The planks carry every step. Sneak across when the clicking is furthest off. Or throw a stone down into the dark and hear what follows it.']],
  chasm: [
    ['En hör, en ser. Ha facklan släckt på bron och smyg. Ta stenen på ön och kasta ner den i djupet: den som hör följer efter den.', 'One hears, one sees. Keep the torch out on the bridge, and sneak. Take the stone on the island and throw it down: the one that hears follows it.'],
    ['Faller en av dem kommer de andra springande, även över bron. Då hör till och med den som ser dina steg. Stå still i mörkret tills alla har gått tillbaka.', 'If one of them falls, the others come running, over the bridge too, and then even the one that sees will hear you walk. Stand still in the dark until they have all gone back.']],
};
export const MAZE_TOUCH_HINTS = {
  door: [['Dörren är i den höga muren. Tryck på Plocka upp vid en sten på vägen.', 'The door is in the high wall. Tap Pick up at a stone on the way.']],
  sleeper: [['Den ser inte. Håll Kasta, sikta långt in i gången, förbi dörren och lite uppåt, och släpp. Smyg sedan igenom.', 'It cannot see. Hold Throw, aim far down the passage, past the door and a little up, and let go. Then sneak through.']],
  galleries: [
    ['Ögon ser ljus: ha facklan släckt nära dem. De som klickar hör steg: tryck Smyg nära dem. Nischerna gömmer dig.', 'Eyes see light: keep the torch out near them. The clicking ones hear steps: tap Sneak near them. The niches hide you.'],
    ['Vilse? Skanna visar vägen en kort stund, men de som hör kommer dit.', 'Lost? Scan shows the way for a moment, but the ones that hear will come.']],
  deep: MAZE_HINTS.deep, lure: MAZE_HINTS.lure,
  bridge: [['Varje steg på plankorna hörs långt bort. Tryck Smyg och gå över när klickandet är längst bort. Eller håll Kasta och släpp en sten ner i djupet.', 'The planks carry every step. Tap Sneak and cross when the clicking is furthest off. Or hold Throw and let a stone go down into the dark.']],
  chasm: [
    ...MAZE_HINTS.chasm],
};
// What to say when the same one has taken you twice in a row. The sleepers say it the first time: there, being quieter does not help.
const SLEEPER = ['Så här nära hör den dig även när du smyger. Kasta en sten förbi dörren, längs raden, och gå när den går.', 'It hears even a sneak this close. Throw a stone past the door, along the row, and go when it goes.'];
const BY_BEAST = {
  b1: SLEEPER, b4: SLEEPER,
  W1: ['Den går runt i mitten av gallerierna och ser bara ljus. Släck, vänta tills den gått förbi och gå bakom den.', 'It circles the middle of the galleries and sees only light. Torch off, wait until it has passed, then go behind it.'],
  B2: ['Den går runt längs ytterkanten. Stå still när den kommer och smyg när klickandet är långt borta.', 'It walks the outer rounds. Stand still as it comes, sneak once the clicking is far away.'],
  W2: ['Den ser långt i raka gångar. Gå med släckt fackla och vänta bakom ett hörn tills den vänt.', 'It sees far down a straight passage. Keep the torch out and wait behind a corner until it turns.'],
  B3: ['Den hör steg långt bort. Smyg, eller kasta en sten åt ett annat håll och gå medan den letar.', 'It hears steps from far off. Sneak, or throw a stone the other way and move while it searches.'],
  B5: ['Den går fram och tillbaka på andra sidan och hör plankorna. Smyg över, eller kasta en sten ner i djupet.', 'It paces the far side and hears the planks. Sneak across, or throw a stone down into the dark.'],
  B6: ['Den hör plankorna. Smyg hela vägen, och stå still när den kommer ut på bron.', 'It hears the planks. Sneak all the way, and stand still when it comes out on the bridge.'],
  W3: ['Den ser ljus över hela avgrunden. Släck facklan innan du går ut på bron.', 'It sees light across the whole chasm. Torch out before you step on the bridge.'],
};
const BY_CUE = {
  light: ['Den såg ditt ljus. Försök igen, i mörkret.', 'It saw your light. Try again, in the dark.'],
  sound: ['Den hörde dig. Försök igen, tystare.', 'It heard you. Try again, quieter.'],
  voice: ['Den hörde din röst. Försök igen, utan ett ljud.', 'It heard your voice. Try again, without a sound.'],
  touch: ['Du kom för nära. Stå still när någon av dem är intill dig.', 'You came too close. Stand still when one is near.'],
};
// Seconds. ENTER_HUSH: the held breath after the entrance; GRAB: how long the hand at the bars has hold of you.
// RADIO_REST: the radio waits this long after the last of his cries has begun.
const ENTER_HUSH = 9, GRAB = 0.8, EMPTY_REST = 3, HINT_REST = 60, RADIO_REST = 1.5;
// The small sounds of the place, seconds apart. KNOCK, DRAG and SILENCE: [by the door, in the last rows], a fifth more or
// less each time. DRIP, SCRAPE and QUIET (how long a silence lasts): [least, most].
// SAME_REST: the far scrape and the drag are one recording, so they keep this far apart.
const KNOCK = [30, 14], DRAG = [30, 14], SILENCE = [60, 35], DRIP = [3, 9], SCRAPE = [45, 90], QUIET = [4, 7], SAME_REST = 20;
const pace = ([door, last], depth) => (door + (last - door) * depth) * (0.8 + 0.4 * Math.random());
const between = ([least, most]) => least + Math.random() * (most - least);

const at = (c, r, y = 0) => new THREE.Vector3(cellX(c), y, cellZ(r));
const faceOut = (c, r) => { const n = stepToExit(c, r) || [c, r + 1]; return Math.atan2(-(n[0] - c), n[1] - r); };
const WAY = EXIT_FIELD.reduce((m, d) => (Number.isFinite(d) && d > m ? d : m), 1);   // the longest way out, metres
const FIRST_CP = CHECKPOINTS.find(([, r]) => r < 6);

export class MazeRun {
  constructor({ hollow, foot, audio, hud, mobile }) {
    Object.assign(this, { hollow, foot, audio, hud, mobile });
    this.stalkers = new Stalkers(hollow.group, audio);
    this.stalkers.onCue = (text, side) => hud.caption?.(text, side);   // sounds in words, for who asks for it
    this.stalkers.onSlam = (c, r) => hollow.shakeBars(c, r);
    this.stones = new Stones(hollow.group, hollow);
    this.stones.onNoise = (p, how) => { if (how === 'drop') return this.stoneFell(p); this.stalkers.hear(p, 'stone'); this.soundAt(p, (pan, vol) => audio.stoneHit(pan, vol, false)); };
    this.stones.onGhostHit = (p, how) => this.friendNoise(p, how === 'drop');
    this.stalkers.onFell = (e, at) => this.fell(e, at);
    this.onFell = null;         // (id, at) => tell the others that a beast died here (network, main.js)
    this.hunter = null; this.onTaken = null;   // (by) => true: a fall with that one after you counts as taken (story.js)
    this.onBlack = null;        // () => the picture goes black for a moment (story.js): you fell
    this.onPick = null; this.onCheckpoint = null;   // story.js
    this.throws = 0; this.emptyT = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
    this.routeLine = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0x9fdfe6, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0, fog: false }));
    this.routeLine.frustumCulled = false; hollow.group.add(this.routeLine);
    this.aiming = false; this.origin = new THREE.Vector3();
    this.voiceOn = false;   // set by main.js when the microphone is on
    this.shot = new CloseShot(foot, this.stalkers, settings.calm);
    this.fear = new Fear(audio, settings.calm); this.look = { throb: 0, pulse: 0, shake: 0 };
    this.reset();
  }
  reset() {
    this.cp = [...FIRST_CP]; this.gate = 0; this.routeT = 0; this.ctrlWarnT = 0;
    this.amb = { drip: 3, knock: 14, scrape: 45, drag: 22, dragged: SAME_REST, drop: 45, quiet: 0, moan: false, far: false };
    this.hints = {}; this.busy = false; this.caughtId = ''; this.caughtRow = 0; this.relight = false; this.scanHeard = false; this.sinceEnter = 0; this.parting = false; this.hushed = false; this.wasAim = false;
    this.steps = this.foot.steps; this.creak = 0; this.downSaid = false; this.furyT = 0;
    // Scripted moments (design/scares.md), once per run: the entrance, the first scare, the first visit.
    this.entered = false; this.scared = false; this.settled = false; this.visited = false; this.inside = false; this.dread = 0; this.jolt = 0; this.yank = null;
    this.shot.stop(); this.hushT = 0; this.foot.held = false; this.foot.fear = 0; this.gutterAt = 0;
    this.kept = []; this.radioRest = 0;   // radio lines kept back while a scare has the ear
    this.fear.reset();
    this.hollow.setCheckpoint(...this.cp);
    this.stalkers.reset();
  }
  get chasing() { return this.stalkers.chasing; }
  get threat() { return this.stalkers.threat; }

  goal() {
    const row = rowOf(this.foot.pos.z), gate = this.gate, [key, ...name] = GATE_TEXT[Math.min(gate, GATE_TEXT.length - 1)], [sv, en] = key === 'sleeper' && !this.settled ? PASSAGE : name;
    const target = gate < GATES.length ? at(...GATES[gate], 1.5) : new THREE.Vector3(cellX(EXIT[0]), 1.5, CLIMB_Z - 6);
    return { key: key === 'deep' && row >= LURE_ROW ? 'lure' : key === 'sleeper' && row < ROOM_ROW ? 'cages' : key, text: tr(sv, en), target };
  }
  // The next thing to say to someone stuck at this objective (null: nothing more), and how long to wait first.
  hintAfter(key) { return key === 'sleeper' && !this.hints.sleeper ? TUNE.hintAfter : HINT_REST; }
  hint(key) {
    const list = (this.mobile ? MAZE_TOUCH_HINTS : MAZE_HINTS)[key], n = this.hints[key] || 0;
    if (!list || n >= 2) return null;
    // Nothing about a Listener that is dead.
    const dead = (id) => this.stalkers.list.some((e) => e.id === id && e.dead);
    if (key === 'bridge' && dead('B5')) return null;
    if (key === 'chasm' && dead('B6')) { if (this.hints.lone) return null; this.hints.lone = 1; return ['Den som ser är kvar. Ha facklan släckt på bron och smyg.', 'The one that sees is still there. Keep the torch out on the bridge, and sneak.']; }
    const line = list[Math.min(n, list.length - 1)];
    // The scan calls the ones that hear from far off, and the line says so. It is not offered while one is so near that it would be on you at once.
    if (key === 'galleries' && n === 1 && this.stalkers.list.some((e) => !e.sealed && e.kind === 'blind' && e.pathDist < 28)) return null;
    this.hints[key] = n + 1; return line;
  }

  // Each frame while the player is in the maze. Returns { warn, caught }.
  update(dt, fading) {
    const f = this.foot, p = f.pos, c = colOf(p.x), r = rowOf(p.z), here = tileAt(c, r);
    // In again with the entrance behind you (a saved run, or out through a door and back): the sound is told, or its stray pebbles stop.
    if (!this.inside) { this.inside = true; if (this.entered) { this.audio.mazeResume?.(); this.audio.inMaze = true; } }
    // Only forward: walking back over an old plate does not take you back.
    if (here === 'C' && p.y < 2 && r > this.cp[1]) {
      this.cp = [c, r]; this.caughtId = ''; this.caughtRow = 0; this.hollow.setCheckpoint(c, r); this.audio.checkpoint();
      this.hud.toast(tr('Kontrollpunkt. Hit kommer du tillbaka.', 'Checkpoint. You come back here.'));
      this.onCheckpoint?.();
    }
    while (this.gate < GATES.length && r > GATES[this.gate][1]) this.gate++;
    this.follow();
    this.moments(dt, c, r);
    if (this.shot.kind === 'catch') this.stalkers.animate(this.shot.e, dt);   // everything else holds still
    const niche = this.hollow.inNiche(p);
    // In the last cell before the cage your light falls where the caged one could see it: until its moment it sees none of it.
    const lit = f.torchOn && (this.scared || r !== 7), boards = this.hollow.onBoards(p);
    const caught = fading ? null : this.stalkers.update(dt, { pos: p, lit, sound: f.sound, niche, safe: here === 'C', voice: f.voice || 0, boards }, f);
    // The one after you as you last stood on something: while you fall it cannot reach you, but it is why you fell.
    if (!fading && (f.grounded || this.stalkers.chasing)) this.hunter = this.stalkers.chasing;
    this.planks(boards);
    // One of them is dead and the others know: his heart will not slow down while it lasts.
    if (this.stalkers.fury > 0.2 && this.hunted) this.fear.panic = Math.max(this.fear.panic, 0.4);
    this.furyT = Math.max(0, this.furyT - dt);
    this.look = this.fear.update(dt, this.stalkers, true); f.fear = this.look.throb || 0;
    this.ambience(dt, c, r);
    // A press with nothing in the hand gets an answer (on a touch screen the button is hidden then).
    this.emptyT -= dt;
    if (this.aiming && !this.wasAim && this.stones.carried <= 0 && !this.mobile && this.emptyT <= 0 && !fading) {
      this.emptyT = EMPTY_REST; this.audio.torch?.(false); this.hud.toast(tr('Ingen sten i handen. Leta efter en på golvet.', 'No stone in your hand. Look for one on the floor.'));
    }
    this.wasAim = this.aiming;
    const warn = this.warning();
    // Hiding is not being stuck: no advice while something is on to you, or while you hold still for it.
    this.busy = !!warn || niche || !!this.stalkers.closest || this.stalkers.list.some((e) => !e.sealed && /sniff|investigate|search|chase/.test(e.state));
    return { warn, caught };
  }
  // The player may change this in the middle of a game.
  follow() { for (const o of [this.shot, this.fear]) if (Object.getOwnPropertyDescriptor(o, 'calm')?.writable) o.calm = settings.calm; }
  // The radio waits (lines about to be said are taken out of its queue) or goes on (they are put back, first in line).
  radioWait(on) {
    const q = this.hud.queue; if (!q) return;
    if (on) this.kept.push(...q.splice(0)); else if (this.kept.length) q.unshift(...this.kept.splice(0));
  }
  // Out of the maze (swing cave, climb): no threat, but never dead air (audio.caveAmbience: a low bed, a breeze, drips).
  idle(dt) {
    const A = this.audio, a = this.amb, p = this.foot.pos, up = p.z < CLIMB_Z ? Math.max(0, Math.min(1, p.y / EXIT_Y)) : 0;
    this.stalkers.threat = 0; this.stalkers.chasing = null; this.stalkers.closest = null; this.follow(); this.inside = false; this.radioWait(false);
    if (A.caveAmbience) A.caveAmbience(dt, p.z < CLIMB_Z ? 'climb' : 'swing', up); else { A.mazeBed(0.25); A.ambLevel(1); A.wind(0, up ? 0.45 + 0.55 * up : 0.6); }
    if (a.moan && p.z < CLIMB_Z) { a.moan = false; A.watcherMoan(0, 1, true, true); }   // he ran out before the parting call: it follows him
    // The last ledge before the maze: something in there, far off.
    if (!a.far && p.z < -106 && p.z > HALL_Z && this.foot.grounded) { a.far = true; A.watcherMoan(0.1, 0.45, true, true); }
    this.jolt = 0; this.dread = 0; this.shot.stop(); this.hushT = 0; this.foot.held = false; this.busy = false; this.look = this.fear.update(dt, this.stalkers, false); this.foot.fear = 0;
    for (const e of this.stalkers.list) { e.mesh.visible = false; e.mesh.userData.drool.visible = false; }
  }
  // Leaving the Hollow: its sounds stop with it, and the hands are empty.
  end() { this.audio.wind(0, 0); this.audio.mazeBed(0); this.stones.carried = 0; this.aiming = false; const h = this.foot.hands; h.count = 0; h.aiming = false; this.foot.held = false; this.foot.fear = 0; }
  // Every frame in chapter 2: stones in flight, the aiming arc, the bars, the scan route.
  tick(dt, time, camera) {
    const f = this.foot, aim = this.aiming && f.inMaze && !this.shot.e;
    f.hands.count = this.stones.carried; f.hands.aiming = aim;
    this.stones.update(dt, aim ? { origin: this.throwOrigin(camera), yaw: f.yaw, pitch: f.pitch } : null, f.inMaze && !this.shot.e ? { pos: f.pos, touch: this.mobile } : null);
    this.hollow.updateMaze(dt, time);
    this.fadeRoute(dt);
  }

  // The scripted moments: entering, the first scare at the bars, the first visit in the galleries.
  moments(dt, c, r) {
    const f = this.foot, st = this.stalkers, calm = settings.calm;
    this.dread = Math.max(0, this.dread - dt / 9);
    this.jolt = Math.max(0, this.jolt - dt * 0.9);
    f.gutter = Math.max(0, (f.gutter || 0) - dt / 1.5);
    // It starts when he lands, so there are some seconds of only dread before the bars.
    if (!this.entered && f.pos.y < 4) {
      this.entered = true; this.dread = 1; this.sinceEnter = 0; this.audio.mazeEnter(); this.hud.say('entrance');
      this.gutterAt = 4.5;   // the torch gutters on the way to the door (scares.md S1)
      this.onCheckpoint?.();
    }
    this.sinceEnter += dt;
    if (this.gutterAt > 0 && (this.gutterAt -= dt) <= 0 && !calm) f.gutter = 1;
    // Just before the bars even the air stops; the scare ends it.
    const door = !this.scared && (r === 6 || r === 7);
    if (door && !this.hushed) { this.hushed = true; this.audio.hush?.(12); }
    // No voice on the radio talks into that held air, nor over his cry, the chord, the wail and the breath behind him:
    // each has room around it. Lines about to be said are kept back, in order; the one on the screen ends as usual.
    this.radioRest = door || (this.fear.busy ?? this.fear.cue?.length > 0) ? RADIO_REST : Math.max(0, this.radioRest - dt);
    this.radioWait(this.radioRest > 0);
    if (this.scared && this.hushT <= 0 && this.radioRest <= 0) this.settled = true;
    // The rules, over the radio: well before the first scare, or once it has settled.
    if (this.sinceEnter > 8 && this.hushT <= 0 && this.radioRest <= 0 && (r < 4 || this.scared)) this.hud.say('maze');
    // The first scare: the thing behind the bars throws itself at them and reaches through for you.
    // Also in the quiet seconds after a retry: it is passed only once.
    if (!this.scared && r === 8 && c <= 8 && f.pos.y < 4) {
      this.scared = true;
      const w = st.lunge('w0', f.pos);
      if (w) {   // nothing is staged without the beast itself
        this.jolt = 1; this.fear.scare(1);
        // The grab: its face at the bars, its hand in from the side; he is dragged up to them, then tears free.
        this.shot.start('scare', w); this.hushT = 2;
        if (!calm) this.yank = { x: w.pos.x, z: w.pos.z, t: 0.6 };
        this.audio.jaw(0, 1, 'snap'); this.audio.barsRattle(0, 1);   // the view turns to it, or cuts to it with less shake: straight ahead for everybody
      }
    }
    this.shot.update(dt);
    f.held = this.shot.kind === 'scare' && this.shot.t < GRAB;
    this.hushT = Math.max(0, this.hushT - dt);
    if (this.yank) {
      const Y = this.yank, dx = Y.x - f.pos.x, dz = Y.z - f.pos.z, d = Math.hypot(dx, dz) || 1, step = 4.5 * dt;
      if (this.hollow.walkable(f.pos.x + dx / d * step, f.pos.z + dz / d * step)) { f.pos.x += dx / d * step; f.pos.z += dz / d * step; }
      if ((Y.t -= dt) <= 0) this.yank = null;
    }
    // The first visit: entering the galleries, the nearest Blind comes to smell where you stand.
    if (!this.visited && r >= 18 && r <= 24 && st.grace <= 0 && !st.chasing) {
      this.visited = true; st.summon('B2', f.pos);
    }
    // The parting: in the last row before the way out everything goes quiet, then one long call from behind (scares.md S8).
    if (!this.parting && r >= EXIT[1] - 1) { this.parting = true; this.amb.quiet = 2; this.amb.moan = true; }
  }

  // Is this lesson about the same thing as the warning on the screen?
  agrees(id) { return !!AGREES[this.alarm]?.includes(id); }
  warning() {
    const st = this.stalkers, ch = st.chasing, list = st.list;
    this.alarm = '';   // what kind of warning it is, for the lessons that may stand beside it
    if (st.closest && !ch) return this.voiceOn ? tr('Rör dig inte. Inte ett ljud. Den hör din röst.', 'Do not move. Not a sound. It can hear your voice.') : tr('Rör dig inte. Inte ett ljud.', 'Do not move. Not a sound.');
    if (list.some((e) => e.state === 'sniff' && e.visit && !e.close && e.pathDist < 16)) return tr('Något kommer. Stå helt still.', 'Something is coming. Stand completely still.');
    if (!ch && list.some((e) => e.state === 'sniff' && e.furyT > 0 && !e.close && e.pathDist < TUNE.maze.fury.scent)) return tr('Den har fått upp din lukt. Stå blickstilla.', 'It has your scent. Stand dead still.');
    const light = list.some((e) => e.kind === 'watcher' && (e.sees || (e.spilt && !e.sealed)) && (this.scared || e.id !== 'w0'));   // it must not give the first scare away
    // One went over the edge: the first seconds belong to the howling, unless one of them has you already.
    if (this.furyT > 0 && !ch && !light && !list.some((e) => e.hears)) return tr('De är rasande. Nu kan de till och med lukta dig. Släck och stå still.', 'They are furious. Now they can even smell you. Go dark. Stand still.');
    // `chasing` only counts one that can reach you: a caged one is beaten by the dark or by stillness.
    if (ch) this.alarm = ch.kind === 'watcher' ? 'eye' : this.foot.voice > 0 ? 'voice' : 'ear';
    if (ch && ch.kind === 'blind' && this.foot.voice > 0) return tr('Den följer din röst. Ta dig undan, sedan inte ett ljud.', 'It follows your voice. Get clear, then not a sound.');
    if (ch) return ch.kind === 'watcher' ? tr('Spring! Ta dig sedan ur dess synhåll.', 'Run! Then break its sight.') : tr('Den följer dina steg. Spring undan, stå sedan blickstilla.', 'It follows your steps. Run clear, then freeze.');
    if (light) return this.mobile ? tr('Den ser ditt ljus. Släck facklan.', 'It sees your light. Put out your torch.') : tr('Den ser ditt ljus. Släck facklan (F).', 'It sees your light. Put out your torch (F).');
    if (this.foot.voice > 0 && list.some((e) => e.hears)) return tr('Den hörde din röst. Var tyst.', 'It heard your voice. Be quiet.');
    if (list.some((e) => e.kind === 'blind' && e.hears)) return tr('Den hörde dig. Stå still.', 'It heard you. Be still.');
    if (!list.some((e) => e.pathDist < TUNE.maze.warnDist && (e.state !== 'patrol' || e.sus > 0.1))) return '';
    this.alarm = 'near';
    // A bridge room is bare from bank to bank: there is nothing to hide in.
    return roomRow(rowOf(this.foot.pos.z)) ? tr('Var tyst. Smyg, eller stå still.', 'Stay quiet. Sneak, or stand still.') : tr('Göm dig. Var tyst.', 'Hide. Stay quiet.');
  }
  // Ctrl pressed while it could close the tab (desktop, no keyboard lock): it does not sneak then. Throttled.
  ctrlWarning() {
    const now = performance.now();
    if (this.mobile || now < this.ctrlWarnT) return;
    this.ctrlWarnT = now + 12000; this.hud.toast(tr('Smyg med C. Ctrl+W stänger fliken.', 'Sneak with C. Ctrl+W closes the tab.'));
  }

  // teach(id, desktop, touch, seconds, urgent): each id is shown once.
  lessons(teach) {
    const p = this.foot.pos, r = rowOf(p.z), ch = this.chasing;
    if (ch && ch.kind === 'blind') teach('outrun',
      tr('<b>Skift</b> springer, snabbare än alla här. Kom undan och stå sedan still: då stannar den och vädrar.', '<b>Shift</b> runs faster than any of them. Get clear, then stand still: it stops and sniffs.'),
      tr('Håll <b>Spring</b> och kom undan. Stå sedan still: då stannar den och vädrar.', 'Hold <b>Run</b> and get clear. Then stand still: it stops and sniffs.'), 7, true);
    else if (ch) teach('outsee',
      tr('<b>Skift</b> springer. Ta dig runt ett hörn och släck facklan med <b>F</b>.', '<b>Shift</b> runs. Get round a corner and put the torch out with <b>F</b>.'),
      tr('Håll <b>Spring</b>. Ta dig runt ett hörn och tryck på <b>Fackla</b>.', 'Hold <b>Run</b>. Get round a corner and tap <b>Torch</b>.'), 7, true);
    if (this.relight && !this.foot.torchOn) teach('relight',
      tr('<b>F</b> tänder facklan igen. När den är släckt ser de dig inte.', '<b>F</b> lights the torch again. With it out, eyes cannot find you.'),
      tr('<b>Fackla</b> tänder den igen. När den är släckt ser de dig inte.', '<b>Torch</b> lights it again. With it out, eyes cannot find you.'), 6);
    if ((r <= 5 || r === 14 || r === 15) && this.stones.carried === 0 && this.stones.nearest(p, 10, true)) teach('stone',
      tr('Något glimmar: en sten. Gå fram och tryck <b>E</b>. De följer ljudet av den.', 'A stone that glints. Walk up and press <b>E</b>. They follow the sound of it.'),
      tr('Något glimmar: en sten. Gå fram och tryck på <b>Plocka upp</b>. De följer ljudet av den.', 'A stone that glints. Walk up and tap <b>Pick up</b>. They follow the sound of it.'), 9);
    if (r >= 9 && r <= 10 && this.scared && this.hushT <= 0) teach('scan',
      tr('<b>Q</b> ritar vägen på golvet. De som hör, hör det.', '<b>Q</b> draws the way on the floor. The ones that hear, hear it.'),
      tr('<b>Skanna</b> ritar vägen på golvet. De som hör, hör det.', '<b>Scan</b> draws the way on the floor. The ones that hear, hear it.'), 7);
    if (r >= 10 && r <= 13) teach('sneak',   // by the player's own choice C is held, or switches it on and off
      settings.sneakToggle ? tr('Tryck på <b>C</b> för att smyga, och en gång till för att sluta. Riktigt nära hörs även det.', 'Tap <b>C</b> to sneak, and again to stop. Very close, even that is heard.')
        : tr('Håll in <b>C</b> för att smyga. Riktigt nära hörs även det.', 'Hold <b>C</b> to sneak. Very close, even that is heard.'),
      tr('Tryck på <b>Smyg</b>. Riktigt nära hörs även det.', 'Tap <b>Sneak</b>. Very close, even that is heard.'), 9);
    // The bridge rooms: what the planks do, and what a stone down the drop does.
    const room = ROOMS.find((m) => r >= m.r0 && r <= m.r1);
    if (room && r <= room.pit.r1) {   // on the planks too: after a retry he may be out there before the verdict is gone
      const C = settings.sneakToggle ? { sv: 'tryck <b>C</b>', en: 'tap <b>C</b>' } : { sv: 'håll <b>C</b>', en: 'hold <b>C</b>' };
      if (this.stones.carried > 0 && this.alarm !== 'near') teach('drop',   // with one near, only the quiet way over
        tr(`Varje steg på plankorna hörs långt bort: ${C.sv} och smyg. Eller kasta ner en sten i mörkret bredvid och lyssna.`, `The planks carry every step: ${C.en} and sneak. Or drop a stone into the dark beside them, and listen.`),
        tr('Varje steg på plankorna hörs långt bort: tryck <b>Smyg</b>. Eller kasta ner en sten i mörkret bredvid och lyssna.', 'The planks carry every step: tap <b>Sneak</b>. Or drop a stone into the dark beside them, and listen.'), 9, true);
      else teach('planks',
        tr(`Varje steg på plankorna hörs långt bort. ${C.sv[0].toUpperCase() + C.sv.slice(1)} och smyg över.`, `The planks carry every step. ${C.en[0].toUpperCase() + C.en.slice(1)} and sneak across.`),
        tr('Varje steg på plankorna hörs långt bort. Tryck på <b>Smyg</b> och gå över.', 'The planks carry every step. Tap <b>Sneak</b> and cross.'), 9);
    }
    if (r >= 14 && r <= 15 && this.stones.carried > 0) teach('aim',
      tr('Håll <b>vänster musknapp</b> eller <b>G</b>. Sikta förbi dörren, lite uppåt, och släpp.', 'Hold <b>left click</b> or <b>G</b>. Aim past the door, a little up, and let go.'),
      tr('Håll <b>Kasta</b>. Sikta förbi dörren, lite uppåt, och släpp.', 'Hold <b>Throw</b>. Aim past the door, a little up, and let go.'), 9);
  }
  get reach() { return this.foot.pos.y < 4 && !this.shot.e && this.stones.canPick(this.foot.pos); }   // a stone he could pick up right now
  get learning() { return this.aiming && this.stones.carried > 0 && this.throws < 2; }   // aiming one of his first throws
  // The line for this very moment. Until he has thrown twice, a stone in the hand says what to do with it.
  context() {
    const S = this.stones, m = this.mobile;
    if (this.reach) return m ? tr('Tryck på <b>Plocka upp</b>', 'Tap <b>Pick up</b>') : tr('Tryck <b>E</b> för att plocka upp stenen', 'Press <b>E</b> to pick up the stone');
    if (this.aiming && S.carried > 0 && S.overDrop && !this.downSaid) return tr('Ner i djupet', 'Down the drop');
    if (this.aiming && S.carried > 0 && !this.downSaid && S.ring.visible && tileAtPos(S.ring.position.x, S.ring.position.z) === '+') return tr('På plankorna. Vrid dig åt sidan, ner i djupet', 'On the planks. Turn aside, down the drop');
    if (this.aiming && S.carried > 0) return this.throws < 2 ? tr('Släpp för att kasta. Ringen visar var den landar', 'Let go to throw. The ring shows where it lands') : '';
    if (S.full && S.nearest(this.foot.pos)) return m ? tr('Händerna är fulla. Håll <b>Kasta</b> för att kasta en', 'Hands full. Hold <b>Throw</b> to throw one') : tr('Händerna är fulla. Kasta en först: håll <b>vänster musknapp</b> eller <b>G</b>', 'Hands full. Throw one first: hold <b>left click</b> or <b>G</b>');
    if (S.carried > 0 && this.throws < 2) return m ? tr('Håll <b>Kasta</b> för att sikta, släpp för att kasta', 'Hold <b>Throw</b> to aim, let go to throw') : tr('Håll <b>vänster musknapp</b> eller <b>G</b> för att sikta, släpp för att kasta', 'Hold <b>left click</b> or <b>G</b> to aim, let go to throw');
    return '';
  }

  catchShot(by) {
    this.yank = null; this.foot.held = false; this.shot.start('catch', by); this.hushT = 9;
    this.count(by);
  }
  count(by) { this.caughtRow = by.id === this.caughtId ? this.caughtRow + 1 : 1; this.caughtId = by.id; }
  // What to say after a catch: help against that very one, or what gave you away.
  verdict(by) {
    if (by.why === 'fell') return tr('Du föll med den i hälarna. Då tar den dig. Skaka av dig den innan du går ut på bron.', 'You fell with it at your heels, and it has you. Shake it off before you go out on the bridge.');
    const help = BY_BEAST[by.id];
    return tr(...(help && (this.caughtRow >= 2 || help === SLEEPER) ? help : BY_CUE[by.why] || BY_CUE[by.kind === 'watcher' ? 'light' : 'sound']));
  }
  // Caught: back to the last checkpoint, torch out, a stone in hand, everything as it was, a moment of grace.
  respawn() {
    const [c, r] = this.cp;
    for (this.gate = 0; this.gate < GATES.length && r >= GATES[this.gate][1];) this.gate++;   // the objective too: the last door may be ahead again
    this.foot.place(cellX(c), 0, cellZ(r), faceOut(c, r)); this.foot.torchOn = false; this.darkEye();
    this.stones.carried = Math.max(1, this.stones.carried);
    this.stalkers.reset(TUNE.maze.grace, r);
    this.jolt = 0; this.yank = null; this.shot.stop(); this.hushT = 0; this.foot.held = false; this.relight = true; this.furyT = 0; this.hunter = null;
    Object.assign(this.fear, { panic: Math.min(this.fear.panic, 0.15), throb: 0, pulse: 0 });   // he still pants, but the red at the edges of his eyes stays behind in the black
  }
  // The eye has had the whole black to get used to the dark: the room can be made out as soon as the picture is back.
  darkEye() { const f = this.foot, M = TUNE.maze; f.darkT = M.adaptDelay + M.adaptTime; f.adapt = 1; f.dim.intensity = M.dimLight; }
  // The same one again and again: once the picture is back, the way is shown, without a sound.
  showWay() { if (this.caughtRow >= 4) this.scanRoute(); }

  // Picks a saved run up again at checkpoint (c,r): what lies behind it has already happened.
  resumeAt(c, r) {
    this.cp = [c, r]; this.hollow.setCheckpoint(c, r);
    this.entered = r >= 7; this.scared = this.settled = r >= 8; this.visited = r >= 25; this.sinceEnter = 99;
    this.respawn();
  }

  pickUp() {
    if (!this.reach || !this.stones.pickUp(this.foot.pos)) return false;
    this.audio.stonePick(); this.onPick?.(); return true;
  }
  // From the hand, but never from inside a wall you stand against: then straight from the eye.
  throwOrigin(camera) {
    const o = this.foot.hands.origin(this.origin).applyQuaternion(camera.quaternion).add(camera.position);
    if (blocksBody(tileAtPos(o.x, o.z))) { o.x = camera.position.x; o.z = camera.position.z; }
    return o;
  }
  throwStone(camera) {
    const s = this.stones.throw(this.throwOrigin(camera), this.foot.yaw, this.foot.pitch);
    if (s) { this.throws++; this.foot.hands.thrown(); this.audio.stoneThrow(); }
    return s;
  }
  // A friend's stone struck something at p (or went down a pit): the beasts in your maze hear it too.
  friendNoise(p, down = false) {
    if (!this.foot.inMaze) return;
    this.stalkers.hear(p, 'stone', down);
    this.soundAt(p, (pan, vol) => (down ? this.audio.stoneDrop?.(pan, vol * 0.6) : this.audio.stoneHit(pan, vol * 0.6, false)));   // quieter than yours, as clear: a lure is never muffled
  }
  // Your stone went over the edge: one clear knock and a long rattle down, and whoever hears it goes to the edge.
  stoneFell(p) {
    this.downSaid = true;
    this.stalkers.hear(p, 'stone', true); this.soundAt(p, (pan, vol) => this.audio.stoneDrop?.(pan, vol));
  }
  // One of them went over the edge at `at` and is dead. The others answer.
  fell(e, at) {
    this.furyT = 6; this.fear.scare(0.5);
    this.onFell?.(e.id, at);
  }
  // A furious one near enough to come here.
  get hunted() { return this.stalkers.list.some((e) => !e.dead && !e.off && e.furyT > 0 && e.pathDist < TUNE.maze.fury.range); }
  // A friend made this one fall to its death in his game. Yours hear the howl and are furious too. Your own copy
  // of it lives on: each plays his own beasts, and an empty room would be no danger at all to who comes after.
  friendFell(id, at) {
    const st = this.stalkers, e = st.list.find((e) => e.id === id);
    if (!e || e.dead || e.sealed || e.kind !== 'blind' || !this.foot.inMaze) return;   // only what can fall, and only for who is down here
    const spot = at || e.pos.clone();
    if (!atPit(spot.x, spot.z)) return;   // nothing falls where there is no drop: a friend's word cannot call them to your feet
    const near = Math.hypot(spot.x - this.foot.pos.x, spot.z - this.foot.pos.z) < TUNE.maze.fury.range;
    if (near) this.soundAt(spot, (pan, vol) => this.audio.fallCry?.(pan, vol * 0.6, true));
    if (st.enrage(spot) && this.hunted) this.furyT = 6;
  }
  // You fell into a pit: a scream, black, and you stand on the bank you came from, but it was heard.
  // With one after you the drop is no way out: it counts as taken.
  playerFell(at) {
    if (this.shot.kind === 'catch') return;   // already taken
    const by = this.hunter; this.hunter = null;
    this.audio.playerFall?.(); this.aiming = false; this.yank = null;
    if (by && !by.dead && !by.off) { const why = by.why; by.why = 'fell'; if (this.onTaken?.(by)) return this.count(by); by.why = why; }
    this.onBlack?.(); this.stalkers.hear(at, 'fall');
    this.hud.toast(tr('Du föll. De som är nära hörde det.', 'You fell. Whatever is near heard it.'));
  }
  // Steps on the planks: they creak under a walk (every other step) and under a run (every step), not under a sneak.
  planks(on) {
    const f = this.foot, n = f.steps - this.steps; this.steps = f.steps;
    if (!on || n <= 0 || f.sound === 'sneak' || f.sound === 'still') return;
    if (f.sound === 'run' || (this.creak ^= 1)) this.audio.boardCreak?.((Math.random() - 0.5) * 0.6, f.sound === 'run' ? 1 : 0.7);
  }
  // A loud act of the player: 'scan' | 'sonic' | 'land'. In the caves above and in the climb shaft it does not reach the maze.
  loud(kind) {
    if (!this.foot.inMaze) return;
    const st = this.stalkers, hunting = () => st.list.filter((e) => e.kind === 'blind' && !e.sealed && !e.off && !e.dead && e.state === 'chase'), were = hunting();
    st.hear(this.foot.pos, kind);
    if (kind !== 'scan') return;
    st.reveal(); this.scanRoute();
    // Said once, the first time a scan sets one on you. One that was after you already is not news.
    if (!this.scanHeard && hunting().some((e) => !were.includes(e))) { this.scanHeard = true; this.hud.toast(tr('De hörde skanningen.', 'They heard the scan.')); }
  }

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

  // Drips, far knocks, something dragged or scraping far off now and then, and the wind from the way out.
  // Sparse by the door; the knocks, the drags and the silences come closer together the deeper you are.
  ambience(dt, c, r) {
    const A = this.audio, a = this.amb, f = this.foot, st = this.stalkers, depth = r / (ROWS - 1);
    a.dragged += dt;
    // Silence drops: now and then everything falls away for a few seconds. And while one is at your face.
    if ((a.drop -= dt) <= 0) { a.drop = pace(SILENCE, depth); a.quiet = between(QUIET); }
    const was = a.quiet, quiet = (a.quiet = Math.max(0, was - dt)) > 0;
    A.ambLevel(st.closest ? 0.2 : quiet ? 0.04 : 1);
    if (was > 0 && !quiet) {   // and then something moves, far off (or calls after you, at the very end)
      if (a.moan) { a.moan = false; A.watcherMoan(0, 1, true, true); } else { a.dragged = 0; A.drag(Math.random() < 0.5 ? -0.8 : 0.8, 0.6, true); }
    }
    A.mazeBed(st.closest ? 0.3 : 1, Math.min(1, r / 40));   // the deep sound comes in from the galleries on, whatever is built below them
    if (quiet || this.sinceEnter < ENTER_HUSH) return;   // nothing small moves in the silence at the door
    // The scrape waits until the last drag is well behind it, and holds the next one off: the drag, and the silence that ends in one.
    if ((a.scrape -= dt) <= 0) {
      if (a.dragged >= SAME_REST) {
        a.scrape = between(SCRAPE); a.drag = Math.max(a.drag, SAME_REST); a.drop = Math.max(a.drop, SAME_REST - QUIET[0]);
        A.scrape(Math.random() < 0.5 ? -0.9 : 0.9, 0.5);
      }
    } else if ((a.drag -= dt) <= 0) { a.drag = pace(DRAG, depth); a.dragged = 0; A.drag(Math.random() * 2 - 1, 0.3 + Math.random() * 0.4); }
    if ((a.drip -= dt) <= 0) { a.drip = between(DRIP); A.drip(Math.random() * 2 - 1, 0.4 + Math.random() * 0.6); }
    if ((a.knock -= dt) <= 0) { a.knock = pace(KNOCK, depth); A.knock(Math.random() * 2 - 1, 0.3 + Math.random() * 0.4); }
    const next = stepToExit(c, r) || [EXIT[0], EXIT[1] + 1];
    const dx = cellX(next[0]) - f.pos.x, dz = cellZ(next[1]) - f.pos.z, d = Math.hypot(dx, dz) || 1;
    const near = 1 - Math.min(1, (EXIT_FIELD[idx(c, r)] || 0) / WAY);
    A.wind((dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / d, 0.25 + 0.75 * near);
  }
  soundAt(p, play) {
    const f = this.foot, dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz) || 1;
    play((dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / d, Math.max(0.15, 1 - d / 40));
  }
}
