// The thread through all three chapters: what to do now, where the marker goes, what to teach,
// what to hint when the player is stuck, the chapter changes, checkpoints and the ending.
import * as THREE from 'three';
import { centerX, STALL_Z, FISSURE_Z } from './world.js';
import { HX, HALL_Z, CLIMB_Z, EXIT_Y, buildHollow, buildHatch, buildFinale } from './hollow.js';
import { MazeRun } from './mazeRun.js';
import { CHECKPOINTS, ROWS } from './maze.js';
import { TUNE } from './tuning.js';
import { settings } from './settings.js';
import { clamp, sstep, damp, angleLerp } from './util.js';
import { tr, onLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const seen = new THREE.Vector3(), away = new THREE.Vector3(), gaze = new THREE.Vector3(), seat = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), caveFog = new THREE.Color(), black = new THREE.Color(0);

// The same nudges for touch screens, where there are no keys to name.
const TOUCH_HINTS = {
  stalled: ['Motorn är död i dimman. Tryck på Kliv ut och gå mot markören.', 'The drive is dead in the fog. Tap Exit and head for the marker.'],
  city: ['Markören är ljuspelaren. Håll in Rep och svinga dig dit.', 'The marker is the pillar of light. Hold Rope and swing there.'],
  swing: ['Vänd dig mot nästa avsats, håll in Rep och släpp när du är på väg upp.', 'Face the next ledge, hold Rope, and let go as you rise.'],
  climb: ['Titta upp mot kroken. Håll Rep och sedan Klättra, så halar du upp dig.', 'Look up at the hook. Hold Rope, then Climb, and you reel yourself up.'],   // on the rope the Jump button reads Climb
  call: ['Tryck på Kalla. Svävaren hittar dig under öppen himmel.', 'Tap Call. The skiff can find you under an open sky.'],
  board: ['Gå fram till svävaren och tryck på Ombord.', 'Walk up to the skiff and tap Board.'],
  reboard: ['Det är för långt att gå. Tryck på Ombord.', 'It is too far to walk. Tap Board.'],
  flight: ['Håll in Upp för att stiga, Ner för att sjunka. Flyg in i ringarna mot ankaret.', 'Hold Up to climb, Down to sink. Fly the rings up to the anchor.'],
};

// Vesper's nudge per situation: [Swedish, English]
const HINTS = {
  drive: ['Följ markören. Portarna visar vägen ner i djupet.', 'Follow the marker. The gates lead the way to the trench.'],
  stalled: ['Motorn är död i dimman. Kliv ut med E och gå mot markören.', 'The drive is dead in the fog. Step out with E and head for the marker.'],
  city: ['Markören är ljuspelaren. Håll R eller höger musknapp och svinga dig dit.', 'The marker is the pillar of light. Hold R or the right mouse button and swing there.'],
  hatch: ['Bakom sockeln, ringen i golvet. Gå rakt in i den.', 'Behind the pedestal, the ring in the floor. Walk straight into it.'],
  swing: ['Vänd dig mot nästa avsats, håll in R och släpp när du är på väg upp.', 'Face the next ledge, hold R, and let go as you rise.'],
  climb: ['Titta upp mot kroken. Håll R och sedan mellanslag, så halar du upp dig.', 'Look up at the hook. Hold R, then space, and you reel yourself up.'],
  call: ['Tryck V. Svävaren hittar dig under öppen himmel.', 'Press V. The skiff can find you under an open sky.'],
  board: ['Gå fram till svävaren och tryck E.', 'Walk up to the skiff and press E.'],
  reboard: ['Det är för långt att gå. Kliv ombord igen med E.', 'It is too far to walk. Get back in with E.'],
  flight: ['Håll mellanslag för att stiga, C för att sjunka. Flyg in i ringarna mot ankaret.', 'Hold space to climb, C to sink. Fly the rings up to the anchor.'],
};

// The last words, each at its moment or as soon after it as the one before has been read:
// [seconds after finish(), speaker, Swedish, English, how it stands (hud.radio)]. The moments are those of design/ending.md.
const ENDING = [
  [5.8, 'VESPER', 'Den är hemma. Håll dig stilla … den vaknar.', 'It is home. Hold still … it is waking.', { secs: 4.2 }],
  [13.4, 'LAMPLIGHTER', 'En av dem klättrade med dig hela vägen upp. Nu är den borta.', 'One of them climbed all the way up with you. It is gone now.', { secs: 3.7 }],
  // nobody speaks while the sky opens
  [21.2, 'VESPER', 'Det finns stjärnor bakom havet. Dem hade jag glömt.', 'There are stars behind the sea. I had forgotten them.', { secs: 4.2 }],
  [25, 'LAMPLIGHTER', 'Fråga henne nu, flygare. Fråga vilket år det är.', 'Ask her now, Drifter. Ask her what year it is.', { secs: 4.2 }],
  [30, 'VESPER', 'Samma vinter som du somnade. Det är alltid … nej. Nu går min klocka.', 'The winter you fell asleep. It is always … no. My clock just moved.', { secs: 5.6 }],
  [35, 'LAMPLIGHTER', 'Klockorna stannade den vintern, och vi med dem. Bara du vaknade. Nu går tiden igen.', 'The clocks stopped that winter, and so did we. Only you woke. Now time runs again.', { secs: 6.7 }],
];
// Only with all four memory beacons: what they remember. The voice nobody knew gets its name.
const BEACONS = [
  [0, 'VESPER', 'Fyrarna minns det jag hade glömt. Året är 2480. Du har sovit i fyrtio vintrar.', 'The beacons remember what I forgot. It is 2480. You slept for forty winters.', { secs: 6.4 }],
  [0, 'LAMPLIGHTER', 'De kallade mig Lykttändaren. Jag tände fyrarna och gick ner före dig. Jag kom aldrig upp.', 'They called me the Lamplighter. I lit the beacons, and went down before you. I never came up.', { secs: 7.2, as: ['Lykttändaren', 'Lamplighter'] }],
];
const CRY_AFTER = 0.5;         // seconds from the drop to the cry: the shape is nearest just after it
const PAUSE = 0.4;             // seconds of quiet between two lines
const FALL = [10.3, 13.3];     // nobody speaks while the thing in the chains falls
const CARD_AT = 36;            // the card never comes before this, unless it is asked for
const SKIP_AFTER = 3, SKIP_WITHIN = 3, CARD_REST = 0.8;   // CARD_REST: a press this soon after the card came was not meant for it
const BERTH = [29, -2], EYE = [50, 8];   // metres from the Core Anchor and above its middle
const NOSE = 3.5;              // metres from the middle of the skiff to its nose
const LOOK_UP = 24;            // metres the gaze lifts from the middle of the anchor as the sky opens (the anchor stays at the foot of the picture)
const DRAW_BACK = { from: 33, secs: 40, out: 36, up: 7 };   // the eye draws slowly away once the sky is open, on under the card
// The black after a catch: down to the retry, and up again (seconds).
const BLACK = 0.7, LIFT = 1.1;
// Seconds a line of advice asks to stay up: a moment to find it, then every word at a calm pace.
const readTime = (text) => Math.min(9, Math.max(4.5, 1.5 + 0.35 * text.split(/\s+/).length));

// ------------------------------------------------------------------ saved run (solo only)
const SAVE = 'aetheris-run';
const count = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
// Written on the way down, at every checkpoint and under the open sky. cp: null = still in the swing cave.
// left: alone since the host went. A game of your own saved earlier is then written over only by one that got further.
const depth = (s) => (s.chapter === 3 ? 1e6 : 0) + (s.cp ? CHECKPOINTS.findIndex(([c, r]) => c === s.cp[0] && r === s.cp[1]) + 1 : 0);
export function saveRun(story) {
  const { G, maze } = story;
  if (G.mode !== 'solo' || G.chapter < 2 || G.won) return;
  const run = { v: 1, rows: ROWS, chapter: G.chapter, cp: G.chapter === 2 && maze.entered ? maze.cp : null, beacons: G.beacons, gates: G.gates, caught: story.caughtCount, elapsed: Math.round(G.time - G.startTime) };
  const own = story.left && !story.leftSaved ? loadRun() : null;
  if (own && depth(own) >= depth(run)) return;
  story.leftSaved = !!story.left;
  try { localStorage.setItem(SAVE, JSON.stringify(run)); } catch (e) { /* storage blocked: no saving */ }
}
export function clearRun() { try { localStorage.removeItem(SAVE); } catch (e) { /* storage blocked */ } }
// The saved run, or null if there is none or it makes no sense.
export function loadRun() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* blocked or broken */ }
  if (!s || s.v !== 1 || (s.chapter !== 2 && s.chapter !== 3)) return null;
  // A checkpoint holds only in the maze it was saved in. After a rebuild the run goes on from the top of the Hollow.
  const cp = s.rows === ROWS && Array.isArray(s.cp) ? CHECKPOINTS.find(([c, r]) => c === s.cp[0] && r === s.cp[1]) : null;
  return { chapter: s.chapter, cp: cp ? [...cp] : null, beacons: count(s.beacons, 4), gates: count(s.gates, 99), caught: count(s.caught, 9999), elapsed: count(s.elapsed, 1e6) };
}
// Call once, right after a solo game has begun (phase 'cockpit'). Returns false if there was nothing to continue.
export function continueRun(story, run = loadRun()) {
  if (!run) return false;
  const { G, world, foot, skiff, hud, maze } = story;
  // Everything chapter 1 leaves behind it: the skiff awake with its door open, the shard taken, the driver on foot.
  for (const sw of skiff.group.userData.switches) if (!sw.userData.on) { sw.userData.on = true; sw.userData.flip?.(); }
  skiff.ignition = 3; skiff.occupied = false; skiff.vel.set(0, 0, 0);
  skiff.group.userData.cockpit.visible = false; skiff.group.userData.spine.visible = true;
  world.openDoor(); world.takeRelic();
  let left = run.beacons;
  for (const h of world.hiddens) if (left > 0 && h.kind === 'beacon' && !h.taken) { world.takeHidden(h); left--; }
  // The gates counted are behind you: flying back through them under the open sky adds nothing.
  const gates = Math.min(run.gates, world.gates.length);
  world.gates.forEach((g, i) => { if (i < gates) g.passed = true; });
  Object.assign(G, { phase: 'foot', cam: 'foot', beacons: run.beacons, gates, startTime: G.time - run.elapsed });
  story.caughtCount = run.caught;
  // What has been said stays said.
  hud.queue.length = 0; hud.radioT = 0;
  const said = ['wake', 'ignite', 'launch', 'gate', 'crystal', 'salt', 'descent', 'trench', 'stall', 'fissure', 'relic'];
  if (run.chapter === 3) said.push('hollow', 'entrance', 'maze', 'climb'); else if (run.cp) { said.push('hollow'); if (run.cp[1] >= 7) said.push('entrance', 'maze'); }
  for (const key of said) hud.fired.add(key);
  foot.enter(world.relic.pos.x, world.relic.pos.z, 0);
  if (run.chapter === 3) { story.enterHollow(true); story.enterSky(); return true; }
  story.enterHollow(true);
  if (run.cp) { if (run.cp[1] >= 7) maze.resumeAt(...run.cp); else { maze.respawn(); foot.torchOn = true; } }   // deeper down he wakes in the dark, as after a retry: a Stare may be looking
  return true;
}

export class Story {
  constructor(d) {
    Object.assign(this, d);   // G, scene, world, foot, skiff, hud, audio, mobile
    this.hollow = buildHollow(this.scene);
    this.hatch = buildHatch(this.scene, this.world.relic.pos);
    this.finale = buildFinale(this.scene, { mend: (k) => this.world.mend?.(k) });
    this.finale.onBeat = (name, i) => this.beat(name, i);
    this.maze = new MazeRun({ hollow: this.hollow, foot: this.foot, audio: this.audio, hud: this.hud, mobile: this.mobile });
    this.scene.add(this.foot.line);
    this.taught = new Set(); this.teachT = 0; this.teachText = '';
    this.best = 1e9; this.stuck = 0; this.key = ''; this.way = 0; this.caughtCount = 0; this.caughtBy = []; this.hintCount = 0;
    this.fade = null; this.teachMin = 0; this.teachId = ''; this.alone = 0;
    this.last = null; this.ending = null; this.lift = 0; this.creaks = 0; this.creakT = 1.5; this.told = false;   // last: the ending as it runs, until its card is closed. ending: the skiff's berth and the eye's place all that time
    onLang(() => { if (this.last?.card) this.cardText(); });
    this.maze.onPick = () => { this.teachT = 0; };             // the next thing to say is how to throw it
    this.maze.onCheckpoint = () => saveRun(this);
    this.maze.onBlack = () => { if (!this.fade && !this.taken) this.fade = { t: 0.7, fn: null }; };   // a fall: black at once, then the light comes back
    this.maze.onTaken = (by) => {   // a fall with one at your heels: no jaws, black at once, then the checkpoint
      if (this.fade || this.taken) return false;
      this.caughtCount++; this.caughtBy.push(by.id); this.respawnAfter(by); this.fade.t = 0.7; return true;
    };
    this.foot.onRope = () => this.audio.rope();
    this.foot.onLand = (vy) => {   // in the maze every landing is heard by the Blind, so you hear it too; a long fall lands harder
      const maze = this.stage === 'maze'; if (maze || vy < -9) this.audio.footstep(vy < -9, maze ? 'land' : undefined);
      if (maze) this.maze.loud('land');
    };
  }

  // How the air looks inside the Hollow (null outside it).
  // Swing cave and climb: cold, open dark. The maze: black, close fog, only your torch (eased at the edges).
  get cave() {
    if (this.G.chapter !== 2) return null;
    const z = this.foot.pos.z, M = TUNE.maze, k = Math.min(sstep(HALL_Z + 4, HALL_Z - 8, z), sstep(CLIMB_Z - 12, CLIMB_Z + 2, z));
    return { fog: caveFog.setHex(0x12121a).lerp(black, k).getHex(), density: 0.009 + (M.fog - 0.009) * k, light: 1.1 + (M.ambient - 1.1) * k };
  }
  get stage() {
    if (this.G.chapter !== 2) return '';
    const p = this.foot.pos;
    return p.z > HALL_Z ? 'swing' : p.z >= CLIMB_Z ? 'maze' : 'climb';
  }
  get inMaze() { return this.stage === 'maze'; }
  // Rope hooks and the skiff call depend on where you stand.
  get openSky() { return this.G.chapter !== 2 && this.foot.pos.z > -780; }

  // fn: in the black. then: when the picture is back, so that what is said then can be read.
  transition(fn, then = null) { if (!this.fade) this.fade = { t: 0, fn, then }; }
  // One at a time: a new lesson waits until the last has been up for four seconds, unless it is urgent.
  teach(id, desktop, touch, secs = 9, urgent = false) {
    if (this.taught.has(id) || (this.teachT > this.teachMin && !urgent)) return;
    this.cutLesson();
    this.taught.add(id); this.teachId = id; this.teachMin = secs - 4; this.teachText = this.mobile ? touch : desktop; this.teachT = secs;
  }

  // Something else needs the place. Up for less than four seconds it was hardly read: it may come again.
  cutLesson() { if (this.teachT > this.teachMin) this.taught.delete(this.teachId); this.teachT = 0; }
  // In the picture, not only within reach: `m` is how much of the half width and height counts.
  inView(p, m = 0.9) { const v = seen.copy(p).project(this.foot.camera); return v.z < 1 && Math.abs(v.x) < m && Math.abs(v.y) < m; }

  // The Hollow is closed in: nothing beyond a few hundred metres needs drawing there.
  reachOf(far) { const c = this.foot.camera; c.far = far; c.updateProjectionMatrix(); }

  enterHollow(resumed = false) {
    this.G.chapter = 2;
    this.hollow.group.visible = true; this.hatch.group.visible = false;
    this.foot.zone = this.hollow; this.foot.place(HX, 30, -4, 0);
    this.maze.reset(); this.alone = 0; this.reachOf(600);
    this.hud.say('hollow');
    if (!resumed) saveRun(this);
  }
  enterSky() {
    this.G.chapter = 3;
    this.hollow.group.visible = false; this.finale.group.visible = true;
    const z = -385, x = centerX(z);
    this.foot.zone = this.world; this.foot.place(x, this.world.groundAt(x, z, 50), z, Math.PI);
    this.finale.reset?.();
    this.foot.torchOn = false; this.way = this.creaks = 0; this.creakT = 1.5; this.alone = this.teachT = 0;   // the caves' lessons stay below
    this.maze.end(); this.reachOf(4000);
    this.audio.mazeBed(0); this.audio.wind(0, 0);   // the caves' sounds stay below
    this.hud.warn(''); this.hud.say('sky'); saveRun(this);
  }
  callSkiff() {
    if (this.G.phase !== 'foot') return;
    if (!this.openSky) { this.hud.toast(tr('Svävaren kan inte nå dig här nere.', 'The skiff cannot reach you down here.')); return; }
    if (this.foot.pos.distanceTo(this.skiff.pos) < 12) return;
    const f = this.foot, x = f.pos.x - Math.sin(f.yaw) * 6, z = f.pos.z - Math.cos(f.yaw) * 6;
    const clear = this.world.wallFactor(x, z) < 0.2;
    this.skiff.call(clear ? x : f.pos.x + 3, clear ? z : f.pos.z, f.yaw);
    this.audio.callSkiff();
  }
  boarded() {
    if (this.G.chapter < 3) return;
    if (this.skiff.flight) return;
    this.skiff.flight = true; this.skiff.alt = this.skiff.pos.y; this.skiff.yaw = Math.PI; this.hud.say('flight');
  }

  caught(by) {
    this.caughtCount++; this.caughtBy.push(by.id);
    this.audio.caught(); this.audio.breath(); this.maze.fear.scare(0.85);
    this.maze.catchShot(by); this.taken = { t: 0.8, by };   // its jaws fill the view, then black
  }
  respawnAfter(by) {
    const text = this.maze.verdict(by);   // read now: the retry wipes what gave you away
    this.transition(() => {
      this.maze.respawn(); this.cutLesson(); saveRun(this);
      this.alone = LIFT + readTime(text); this.hud.radioClear?.(this.alone);   // the verdict has the screen for itself
    }, () => { this.hud.toast(text, readTime(text)); this.maze.showWay(); });
  }

  finish() {
    const { G, skiff, hud, finale } = this, { goal } = finale;
    G.won = true;   // the saved run stays until the card: who loses the page before that flies up again
    this.last = { t: 0, line: 0, free: 0, hush: false, armed: -1, card: false, cardT: 0, cry: Infinity, secs: Math.floor(G.time - G.startTime) };
    hud.toastClear?.(); hud.queue.length = 0; hud.radioT = Math.min(hud.radioT, 1.6);   // what is being said is cut short, and then it is quiet
    // Until the card has been closed: a berth for the skiff before the anchor, on the side it came from, and a place for
    // the eye behind it.
    away.subVectors(skiff.pos, goal).setY(0); if (away.length() < 4) away.set(Math.sin(skiff.yaw || 0), 0, Math.cos(skiff.yaw || 0));
    const flown = G.phase === 'drive', at = { berth: new THREE.Vector3(), eye: new THREE.Vector3(), away: away.clone().normalize() };
    this.settle(at);
    if (flown) this.ending = at;
    finale.start?.({ from: flown ? at.berth.clone().addScaledVector(at.away, -NOSE) : skiff.pos.clone(), calm: settings.calm });
  }
  // A friend who hangs at the berth has it: the next one lies beside it. Two who come side by side turn opposite ways:
  // of any two the same one goes first on both machines (main.js).
  settle(at) {
    const { goal } = this.finale, friends = this.friends?.() || [], turn = friends.some((f) => f.first) ? -0.35 : 0.35;
    const out = (v, [d, up]) => v.copy(goal).addScaledVector(at.away, d).setY(goal.y + up);
    out(at.berth, BERTH);
    for (let k = 0; k < 18 && friends.some((f) => f.pos.distanceTo(at.berth) < 9); k++) { at.away.applyAxisAngle(UP, turn); out(at.berth, BERTH); }
    out(at.eye, EYE);
  }
  // One moment of the ceremony has come (finale.js): its sound, and the jolt it gives the view.
  beat(name, i) {
    if (!this.last || this.last.card) return;
    const a = this.audio;
    if (name === 'leave') a.shardLeave?.();
    else if (name === 'home') a.shardHome?.();
    else if (name === 'ring') { a.ringLock?.(i); this.onJolt?.(0.35 + 0.15 * i); }
    else if (name === 'drop') { this.last.cry = this.last.t + CRY_AFTER; this.onJolt?.(0.7); }
    else if (name === 'beam') a.beamLight?.();
    else if (name === 'sky') a.endTheme?.(true);
  }
  // Which side of the picture a sound comes from, -1..1.
  panTo(p) { if (!p) return 0; seen.copy(p).applyMatrix4(this.foot.camera.matrixWorldInverse); return clamp(seen.x / Math.max(1, seen.length()), -1, 1); }
  // The ending from the last ring to the closed card.
  theEnd(dt) {
    const { last: L, hud, G } = this; L.t += dt;
    if (L.card) {
      if ($('endcard').classList.contains('show')) return;
      this.last = this.ending = null; this.audio.endTheme?.(false); return;   // the card is closed: the skiff is the player's again, and the music of the flight, whether the theme began or not
    }
    if (L.t >= L.cry) { L.cry = Infinity; this.audio.endFall?.(this.panTo(this.finale.look)); }
    if (!L.hush && L.t >= FALL[0]) { L.hush = true; hud.radioClear?.(FALL[1] - FALL[0]); L.free = FALL[1]; }
    if (L.t < L.free) return;
    const n = L.line - ENDING.length, line = ENDING[L.line] || (G.beacons >= 4 && BEACONS[n]);
    if (line) {
      const [at, ...words] = line; if (L.t < at) return;
      if (n >= 0) { this.told = true; L.beacons ??= L.t; }
      L.line++; hud.radio(...words); L.free = L.t + words[3].secs + PAUSE;
    } else if (L.t >= CARD_AT) this.showCard();
  }
  // Enter or a tap while the ending runs: the first one says how, the second goes to the card.
  skip() {
    const L = this.last; if (!L || L.card || L.t < SKIP_AFTER) return;
    if (L.t > L.armed) { L.armed = L.t + SKIP_WITHIN; return; }
    this.finale.end?.(); this.hud.queue.length = 0; this.hud.radioClear?.();
    if (this.G.beacons >= 4) this.told = true;
    this.showCard(); this.audio.endTheme?.(true);
  }
  // Just come: a press that was on its way, or one too many, must not close it unread.
  get cardFresh() { const L = this.last; return !!L?.card && L.t - L.cardT < CARD_REST; }
  showCard() {
    const L = this.last; L.card = true; L.cardT = L.t; this.cardText(); $('endcard').classList.add('show');
    if (this.G.mode === 'solo' && (!this.left || this.leftSaved)) clearRun();
  }
  cardText() {
    const { G, last: { secs } } = this, dark = 4 - G.beacons, why = tr(' Tillsammans vet de fyra vilket år det är.', ' Together the four know what year it is.');
    $('end-time').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    $('end-caught').textContent = this.caughtCount;
    $('end-beacons').textContent = tr(`${G.beacons} av 4`, `${G.beacons} of 4`);
    $('end-dark').textContent = dark <= 0 ? tr('Alla fyra minnesfyrar lyser, och de minns.', 'All four memory beacons are lit, and they remember.')
      : (dark === 1 ? tr('En minnesfyr är fortfarande släckt.', 'One memory beacon is still dark.')
        : tr(`${['', '', 'Två', 'Tre', 'Alla fyra'][dark]} minnesfyrar är fortfarande släckta.`, `${['', '', 'Two', 'Three', 'All four'][dark]} memory beacons are still dark.`)) + why;
  }
  // Where the eye looks while the anchor has the view: at its middle, after what falls (the scene knows where that is),
  // up as the sky opens and again while the beacons speak, and back before the card. Reduced motion: two cuts, for the sky.
  gazeAt(dt, calm) {
    const L = this.last, t = L && !L.card ? L.t : 0;
    const up = calm ? +(t > 14.5 && t < 32) : sstep(14, 18, t) * (1 - sstep(31, 35, t)), b = !calm && t && L.beacons ? t - L.beacons : 0;
    const want = Math.max(up, sstep(0, 4.5, b) * (1 - sstep(10, 14, b))) * LOOK_UP;
    if (!calm && t > 10.6 && t < 14 && this.finale.look) return gaze.copy(this.finale.look);
    this.lift = calm ? want : damp(this.lift, want, 4, dt);
    return gaze.copy(this.finale.goal).setY(this.finale.goal.y + this.lift);
  }
  // Where the eye is: its place behind the berth, drawing very slowly back at the end.
  eyeAt(calm) {
    const { eye, away: d } = this.ending, k = calm || !this.last ? 0 : sstep(DRAW_BACK.from, DRAW_BACK.from + DRAW_BACK.secs, this.last.t);
    return seat.copy(eye).addScaledVector(d, DRAW_BACK.out * k).setY(eye.y + DRAW_BACK.up * k);
  }
  // The skiff glides to its berth and stops there, its nose to the anchor.
  moor(dt) {
    // A friend who goes first may still be on the way in: until the shard leaves, make room.
    if (this.last?.t < 3 && this.friends?.().some((f) => f.first && f.pos.distanceTo(this.ending.berth) < 9)) this.settle(this.ending);
    const { skiff: s, ending: { berth }, finale: { goal } } = this, w = 2.2, vx = s.vel.x, vz = s.vel.z;
    s.vel.x += (w * w * (berth.x - s.pos.x) - 2 * w * vx) * dt; s.vel.z += (w * w * (berth.z - s.pos.z) - 2 * w * vz) * dt;
    s.alt = damp(s.alt, berth.y, 1.5, dt); s.yaw = angleLerp(s.yaw, Math.atan2(s.pos.x - goal.x, s.pos.z - goal.z), 1 - Math.exp(-2 * dt));
  }

  // Where to go now: { key, text, target }
  goal() {
    const { G, world, foot, skiff, mobile } = this;
    if (G.phase === 'cockpit') return { key: 'cockpit', text: tr('Väck svävaren', 'Wake the Aether-Skiff') };
    if (G.chapter === 3) {
      if (G.won && this.ending && !(this.finale.t >= 10)) return { key: 'end', text: tr('Flyg upp till kärnankaret', 'Fly up to the Core Anchor') };   // not whole until the rings have locked
      if (G.won) return { key: 'end', text: tr('Kärnankaret är helt. Utforska fritt.', 'The Core Anchor is whole. Explore freely.') };
      if (G.phase === 'foot') {
        if (skiff.summon || foot.pos.distanceTo(skiff.pos) < 14) return { key: 'board', text: tr('Gå ombord på svävaren', 'Board your skiff'), target: skiff.pos };
        return { key: 'call', text: mobile ? tr('Kalla på svävaren: tryck Kalla', 'Call your skiff: tap Call') : tr('Kalla på svävaren: tryck V', 'Call your skiff: press V') };
      }
      const f = this.finale;
      return { key: 'flight', text: tr('Flyg upp till kärnankaret', 'Fly up to the Core Anchor'), target: f.path[this.way] || f.goal };
    }
    if (G.chapter === 2) {
      const s = this.stage, p = foot.pos;
      if (s === 'swing') return { key: s, text: tr('Kapitel 2, Hålan under staden: svinga dig över djupet', 'Chapter 2, The Hollow Below: swing across the deep'), target: p.z > -52 ? V(HX, 25, -62) : p.z > -106 ? V(HX, 17, -118) : V(HX, 1, -172) };
      if (s === 'maze') return this.maze.goal();
      const target = p.y < 11 ? V(HX, 13, CLIMB_Z - 49) : p.y < 23 ? V(HX, 25, CLIMB_Z - 12) : V(HX, EXIT_Y + 1.5, CLIMB_Z - 56);
      return { key: s, text: tr('Klättra upp mot dagsljuset', 'Climb to the daylight'), target };
    }
    // Stepped out before the fog: the pillar is a long walk away, the skiff is right there.
    if (G.phase === 'foot' && skiff.pos.z > STALL_Z && foot.pos.z > -800) return { key: 'reboard', text: tr('Gå ombord på svävaren igen och flyg ner i djupet', 'Get back in your skiff and drive down into the trench'), target: skiff.pos };
    // The shard may have been taken by a friend while you were still on your way.
    if (world.relic.taken && G.phase === 'foot') return { key: 'hatch', text: G.shard === 'friend' ? tr('Din vän tog ankarskärvan. Gå ner genom ringen i golvet', 'Your friend took the shard. Go down through the ring in the floor') : tr('Ankarskärvan är din. Gå ner genom ringen i golvet', 'The shard is yours. Go down through the ring in the floor'), target: this.hatch.pos };
    if (G.phase === 'foot') return { key: 'city', text: tr('Till fots: hämta ankarskärvan vid ljuspelaren', 'On foot: take the Anchor Shard at the pillar of light'), target: world.relic.pos };
    if (G.cam === 'cockpit') return { key: 'launch', text: tr('Starta svävaren', 'Launch the skiff'), target: V(world.deck.x, world.deck.y + 2, world.deck.minZ - 8) };
    if (skiff.stalled && skiff.speed < 9) return { key: 'stalled', text: tr('Kliv ut och fortsätt till fots', 'Step out and continue on foot'), target: world.relic.taken ? this.hatch.pos : world.relic.pos };
    const gate = world.gates.find((g) => !g.passed && g.z < skiff.pos.z - 8 && skiff.pos.z - g.z < 130);
    const z = Math.max(STALL_Z - 20, skiff.pos.z - 90);
    return { key: 'drive', text: tr('Följ kanjonen ner i djupet', 'Follow the canyon down into the trench'), target: gate ? gate.mesh.position : V(centerX(z), world.terrainHeight(centerX(z), z) + 4, z) };
  }

  // Short line of help for this very moment.
  context(g) {
    const { G, world, foot, skiff, mobile: m } = this;
    if (this.last) return !this.last.card && this.last.t <= this.last.armed ? (m ? tr('Tryck igen för att hoppa över', 'Tap again to skip') : tr('Tryck igen för att hoppa över', 'Press again to skip')) : '';   // the skiff flies itself: no keys to name
    // After the end the marker leads to a beacon still dark (main.js); it is seen only when it has been scanned.
    if (G.won && world.hiddens.some((h) => h.kind === 'beacon' && !h.revealed && !h.taken && h.mesh?.position.distanceTo(G.phase === 'foot' ? foot.pos : skiff.pos) < 60))
      return m ? tr('En släckt fyr är nära. Tryck på <b>Skanna</b>', 'A dark beacon is near. Tap <b>Scan</b>') : tr('En släckt fyr är nära. Tryck <b>Q</b> för att skanna', 'A dark beacon is near. Press <b>Q</b> to scan');
    if (G.phase === 'cockpit') return m ? tr('Tryck på de tre tändspakarna', 'Tap the three ignition levers') : tr('Dra i tändspakarna: klicka på dem eller tryck <b>1</b> <b>2</b> <b>3</b>', 'Pull the ignition levers: click them or press <b>1</b> <b>2</b> <b>3</b>');
    if (G.phase === 'drive') {
      if (G.cam === 'cockpit') return m ? tr('För spaken framåt för att starta', 'Push the stick forward to launch') : tr('Håll in <b>W</b> för att starta', 'Hold <b>W</b> to launch');
      // Told until the first ring of the way up: after it something hangs in the chains, just where these words stand.
      if (g.key === 'flight') return this.way > 0 || skiff.pos.distanceTo(this.finale.goal) < 210 ? '' : m ? tr('<b>Upp</b> och <b>Ner</b> styr höjden', '<b>Up</b> and <b>Down</b> set your height') : tr('<b>WASD</b> flyg, <b>mellanslag</b> stig, <b>C</b> sjunk', '<b>WASD</b> fly, <b>space</b> climb, <b>C</b> sink');
      if (skiff.stalled && skiff.speed < 9) return m ? tr('Magnetdimman har stoppat motorn. Tryck på <b>Kliv ut</b>', 'The EM fog has stalled the drive. Tap <b>Exit</b>') : tr('Magnetdimman har stoppat motorn. Tryck <b>E</b> för att kliva ut', 'The EM fog has stalled the drive. Press <b>E</b> to step out');
      if (world.crystals.some((c) => c.alive && skiff.pos.z - c.pos.z > 0 && skiff.pos.z - c.pos.z < 70 && Math.abs(skiff.pos.x - c.pos.x) < 14))
        return m ? tr('Tryck på <b>Ljudstöt</b> för att krossa glaset', 'Tap <b>Sonic</b> to break the glass') : tr('Tryck <b>X</b> eller klicka för att krossa glaset', 'Press <b>X</b> or click to break the glass');
      if (G.time - G.startTime < 60 && skiff.pos.z > -200) return m ? tr('Drifta i kurvorna, flöde ger fart, ljudstöten krossar kristall', 'Drift through bends, Flow boosts, the sonic pulse breaks crystal') : tr('<b>WASD</b> flyg, <b>mellanslag</b> drifta, <b>skift</b> flöde, <b>Q</b> skanna, <b>klick</b> eller <b>X</b> ljudstöt, <b>E</b> kliv ut', '<b>WASD</b> fly, <b>space</b> drift, <b>shift</b> Flow boost, <b>Q</b> scan, <b>click</b> or <b>X</b> sonic pulse, <b>E</b> step out');
      return '';
    }
    if (foot.pos.distanceTo(skiff.pos) < 7 && !skiff.summon) return m ? tr('Tryck på <b>Ombord</b> för att kliva in', 'Tap <b>Board</b> to get back in') : tr('Tryck <b>E</b> för att kliva ombord', 'Press <b>E</b> to board the skiff');
    if (this.atFissure(g))
      return world.hiddens[0].revealed ? tr('Där är bron. Gå över den.', 'There is the bridge. Walk across it.') : m ? tr('En klyfta. Tryck på <b>Skanna</b> för att se bron, eller svinga över', 'A fissure. Tap <b>Scan</b> to see the bridge, or swing across') : tr('En klyfta. Tryck <b>Q</b> för att se bron, eller svinga över med <b>R</b>', 'A fissure. Press <b>Q</b> to see the bridge, or swing across with <b>R</b>');
    if (this.inMaze) return this.maze.context();
    return '';
  }

  // On the near side of the fissure its own line goes before every lesson, also when a friend has the shard already.
  atFissure(g) { const z = this.foot.pos.z; return this.G.phase === 'foot' && (g.key === 'city' || g.key === 'hatch') && z > FISSURE_Z - 8 && z < FISSURE_Z + 40; }

  lessons(g, warned) {
    const { G, foot } = this;
    if (G.phase !== 'foot') return;
    if (g.key === 'city') this.teach('run', tr('<b>Skift</b> springer, <b>mellanslag</b> hoppar (håll för längre hopp). <b>Piltangenter</b> eller klick för att se dig om', '<b>Shift</b> runs, <b>space</b> jumps (hold for longer). <b>Arrows</b> or click to look around'), tr('<b>Spring</b> och <b>Hoppa</b>. Dra på högra halvan av skärmen för att se dig om', '<b>Run</b> and <b>Jump</b>. Drag on the right to look around'), 7);
    if (foot.aim && this.teachT <= 0 && !this.inMaze && (G.chapter === 2 || this.inView(foot.aim))) this.teach('rope', tr('Krok i sikte. Håll in <b>R</b> eller <b>höger musknapp</b> för att svinga, släpp för att flyga', 'Hook in sight. Hold <b>R</b> or the <b>right mouse button</b> to swing, let go to fly'), tr('Krok i sikte. Håll in <b>Rep</b> för att svinga, släpp för att flyga', 'Hook in sight. Hold <b>Rope</b> to swing, let go to fly'), 12);
    if (this.inMaze) this.maze.lessons((id, ...a) => { if (!warned || this.maze.agrees(id)) this.teach(id, ...a); });
    if (g.key === 'climb') this.teach('climb', tr('Håll <b>R</b> på en krok och sedan <b>mellanslag</b> för att hala upp dig', 'Hold <b>R</b> on a hook, then <b>space</b> to reel yourself up'), tr('Håll <b>Rep</b> och sedan <b>Klättra</b> för att hala upp dig', 'Hold <b>Rope</b>, then <b>Climb</b> to reel yourself up'), 12);
  }

  update(dt) {
    const { G, world, foot, skiff, hud, maze, finale } = this;

    if (this.fade) {
      const f = this.fade; f.t += dt;
      if (f.t >= BLACK && f.fn) { f.fn(); f.fn = null; }
      $('fade').style.opacity = f.t < BLACK ? f.t / BLACK : Math.max(0, 1 - (f.t - 1) / 0.8);
      if (f.t > BLACK + LIFT) { this.fade = null; f.then?.(); }
    }

    if (this.taken && (this.taken.t -= dt) <= 0) { const { by } = this.taken; this.taken = null; this.respawnAfter(by); }

    // ---- chapter changes and triggers
    this.hatch.group.visible = G.chapter === 1 && world.relic.taken;
    if (G.chapter === 1 && world.relic.taken && G.phase === 'foot' && Math.hypot(foot.pos.x - this.hatch.pos.x, foot.pos.z - this.hatch.pos.z) < 4) this.transition(() => this.enterHollow());
    let warn = '';
    if (G.chapter === 2) {
      const s = this.stage, p = foot.pos;
      maze.tick(dt, G.time, foot.camera);
      if (s === 'maze') {
        const r = maze.update(dt, !!this.fade || !!this.taken);
        warn = r.warn;
        if (r.caught) this.caught(r.caught);
      } else maze.idle(dt);
      if (s === 'climb') {
        if (p.z < CLIMB_Z - 4) hud.say('climb');
        if (p.y >= EXIT_Y - 0.1 && foot.grounded && p.z < CLIMB_Z - 42) this.transition(() => this.enterSky());
      }
    }
    if (this.last) this.theEnd(dt);
    if (G.chapter === 3 || G.won) finale.update(G.time, G.won, dt, { skiff, calm: settings.calm });
    if (G.chapter === 3 && !G.won) {
      if (G.phase === 'drive') {
        if (this.way < finale.path.length && skiff.pos.distanceTo(finale.path[this.way]) < 16) { this.way++; skiff.flow = Math.min(1, skiff.flow + 0.3); this.audio.gate(); }
        // From the second ring on something hangs up there. Heard twice at most, and nobody speaks of it.
        if (this.way >= 2 && this.creaks < 2 && (this.creakT -= dt) <= 0) { this.creaks++; this.creakT = 5; this.audio.chainCreak?.(this.panTo(finale.goal), 1); }
        if (skiff.pos.distanceTo(finale.goal) < 26) this.finish();
      }
    }
    // The fourth beacon found after the end: what they remember is told then.
    if (G.won && !this.last && !this.told && G.beacons >= 4) { this.told = true; for (const [, ...words] of BEACONS) hud.radio(...words); }

    // a lesson from the caves above (the rope) does not follow you into the maze
    if (this.inMaze !== this.wasInMaze) { this.wasInMaze = this.inMaze; this.teachT = 0; }

    // ---- objective, marker, hints, lessons
    const playing = G.phase !== 'lobby';
    const g = playing ? this.goal() : { key: 'lobby', text: '' };
    hud.objective(g.text);
    const target = g.target && g.key !== 'cockpit' ? (g.key === 'city' || g.key === 'stalled' ? V(g.target.x, g.target.y + 3, g.target.z) : g.target) : null;
    const dist = target ? target.distanceTo(G.phase === 'foot' ? foot.pos : skiff.pos) : 1e9;
    if (g.key !== this.key) { this.key = g.key; this.best = dist; this.stuck = 0; }
    else if (dist < this.best - 3) { this.best = dist; this.stuck = 0; }
    else if (!maze.busy) this.stuck += dt;
    if (this.stuck > (this.inMaze ? maze.hintAfter(g.key) : TUNE.hintAfter)) {
      const line = this.inMaze ? maze.hint(g.key) : (this.mobile && TOUCH_HINTS[g.key]) || HINTS[g.key];
      if (line) { this.stuck = 0; this.hintCount++; hud.radio(this.inMaze ? 'LAMPLIGHTER' : 'VESPER', ...line); }
    }
    // One thing at a time: the verdict after a catch, then a warning, then the fissure, then the lessons.
    this.alone = Math.max(0, this.alone - dt);
    const first = this.alone > 0 || this.atFissure(g), warned = !!warn;
    if (first || (warned && !maze.agrees(this.teachId))) this.cutLesson();
    if (playing && !first) this.lessons(g, warned);
    this.teachT -= dt;
    // A stone within reach goes before any lesson, and is said loud.
    const reach = this.inMaze && !warned && !maze.chasing && maze.reach, now = reach || (this.inMaze && maze.learning);
    const lesson = this.teachT > 0 && G.phase === 'foot' ? this.teachText : '';
    hud.prompt(!playing || this.alone > 0 ? '' : warned ? lesson : (!now && lesson) || this.context(g), reach);
    hud.warn(warn, !!maze.stalkers.closest);
    // Seen: a Watcher has your light in its eyes, or hunts you until it gives up (the warning says "break its sight" all that time).
    // Heard, or hunted by ear, is Heard.
    const L = maze.stalkers.list;
    hud.threat(maze.threat, this.inMaze, L.some((e) => e.sees || (e.state === 'chase' && e.kind === 'watcher')), L.some((e) => e.hears || (e.state === 'chase' && e.kind === 'blind')));
    return { target: this.fade || G.won || (g.key === 'city' && dist < 15) ? null : target };   // near the shard no mark is drawn over it
  }
}
