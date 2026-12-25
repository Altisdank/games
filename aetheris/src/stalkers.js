// The things in the maze. Watchers see a lit torch; the Blind hear (steps, stones, and your voice if
// the microphone is on). Each one patrols, investigates, chases, loses you, searches the last spot and
// goes back. Sound distances are metres along the floor (sound turns corners and never crosses walls);
// sight is a straight grid line that bars let through.
//
// Near misses (round 3): when one comes close and does not know you are there (you are still, silent
// and, for a Watcher, dark), it does not walk into you. It comes up to you ('sniff'), stops an arm's
// length away, brings its head right up to your face, breathes, sniffs and drools, then goes on.
// Any sound, light or step while it is that close, and it has you (a moment to read the warning first).
// The same when it charges at the last sound and you freeze: it runs up, stops at your face and smells.
//
// Per creature: off = left out (tests, sleepers behind your checkpoint), dead = killed (until a new run),
// why = what gave you away when it caught you ('light' | 'sound' | 'voice' | 'touch'; story.js says it).
//
// The bridge rooms (design/bridge.md): a stone that goes down a pit draws whoever hears it to the edge nearest
// itself. A Watcher looks down and goes back. A Blind one leans out, gropes ('reach'), and if nothing else catches
// its ear it steps into the air ('fall') and is dead. The others within earshot howl, run to that edge and are
// furious for a while: faster, sharper of hearing, slower to give up. Stillness, silence and darkness work as ever.
import * as THREE from 'three';
import { ENEMIES, CELL, COLS, ROWS, BRIDGE_W, cellX, cellZ, colOf, rowOf, idx, idxAt, tileAt, enemyOk, pathCells, sightClear, distanceField, clearAt, floorAt, pitAt, PITS, ROOMS, DROP } from './maze.js';
import { TUNE } from './tuning.js';
import { tr } from './i18n.js';
import { clamp, lerp, angleLerp } from './util.js';
import { stareBody, listenerBody, setXray } from './creatures.js';

const GONE = { state: 'patrol', sus: 0, sees: false, hears: false, spilt: false, los: false, close: false, lunge: 0, snapT: 0, d: Infinity, pathDist: Infinity };
// What the pits and a death do to one of them: nothing of it outlives a retry.
const CALM = { slideT: 0, edge: null, reach: 0, fall: 0, howl: 0, fury: 0, furyT: 0, furyAt: null, howlT: 0, howlIn: 0, cried: false };
const GRAVITY = 13;        // a body in the air (the player's own falls use the same)
const BREATH = { blind: 2.6, watcher: 2.5 };   // seconds, when the audio does not say how long a breath is
const FACE_LEN = 1;      // seconds, when it does not say how long a snort or the working jaw is
const SHRIEK_REST = 6;   // seconds between two shrieks of one Watcher: sooner, only its jaw snaps
// Room for its body, and floor it may walk on: it is never pushed into a niche, nor off a bank or a bridge.
const roomAt = (x, z) => clearAt(x, z, 0.55) && enemyOk(tileAt(colOf(x), rowOf(z))) && floorAt(x, z, 0.3);
const NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const goalV = new THREE.Vector3(), spillV = new THREE.Vector3(), prevV = new THREE.Vector3();

export class Stalkers {
  constructor(group, audio) {
    this.audio = audio; this.onSlam = null;   // onSlam(c, r): bars rattled at that cell
    this.onFell = null;                       // onFell(e, at): one of them went over an edge at `at` and is dead
    this.list = ENEMIES.map((d) => {
      const mesh = d.kind === 'watcher' ? stareBody(d.id.length + d.id.charCodeAt(1)) : listenerBody(d.id.charCodeAt(1)); group.add(mesh);
      group.add(mesh.userData.drool);   // saliva lives in world space
      const e = { ...d, S: TUNE.maze[d.kind], floor: (x, z) => (floorAt(x, z) ? 0 : -DROP), mesh, pos: new THREE.Vector3(), target: new THREE.Vector3(), path: [] };
      mesh.userData.onDrip = (p) => { if (p.distanceTo(this.player) < 4.5) this.soundAt(p, 4.5, (pan, vol) => audio.drool(pan, vol)); };
      return e;
    });
    this.seen = 0; this.beat = 0; this.field = null; this.fieldAt = -1; this.listener = null; this.time = 0; this.player = new THREE.Vector3(); this.lit = false;
    this.reset();
  }
  // Everyone back to the start, as they were. grace: seconds before they perceive anything; after a
  // retry it does not run out until you move or light the torch.
  // fromRow: the checkpoint's row on a retry. A sleeper you already got past stays away, and the dead
  // stay dead. Without it (a new run) everyone is back.
  reset(grace = 0, fromRow = -1) {
    for (const e of this.list) {
      e.off = e.route.length === 1 && !e.sealed && e.route[0][1] < fromRow;
      if (fromRow < 0) e.dead = false; else if (e.state === 'fall') e.dead = true;   // it was already over the edge when you were taken
      const [c, r] = e.route[0];
      e.pos.set(cellX(c), 0, cellZ(r));
      e.home = e.face ? Math.atan2(-e.face[0], e.face[1]) : 0;
      Object.assign(e, GONE, CALM, { yaw: e.home, leg: 0, dir: 1, path: [], goalKey: -1, repath: 0, lost: 0, t: 0, stride: 0,
        blocked: null, unreachable: false, slamT: 0, voiceT: 1 + Math.random() * 4,
        breathT: Math.random() * 2, sniffCd: grace > 0 ? TUNE.maze.sniffRest : 0, linger: 0, visit: false, stuckT: 0,
        by: '', why: '', lured: false, rush: 0, closeT: 0, moveT: 0, nicheT: 0, cryT: -99, jawed: false });
      e.mesh.position.copy(e.pos); e.mesh.rotation.y = e.yaw;
    }
    this.grace = grace; this.waiting = grace > 0 ? TUNE.maze.graceWait : 0; this.panic = 0; this.threat = 0; this.chasing = null; this.nearest = Infinity; this.closest = null; this.holding = false;
    this.fury = 0;   // 0..1: how furious the angriest one alive is
  }
  // Dead, and nothing it saw or heard lives on in the warnings.
  kill(id) {
    const e = this.list.find((e) => e.id === id); if (!e || e.dead) return null;
    e.dead = true; e.pos.y = 0; Object.assign(e, GONE, CALM); if (this.chasing === e) this.chasing = null; if (this.closest === e) this.closest = null;
    return e;
  }
  reveal() { this.seen = TUNE.maze.scanShow; }

  // A sound at `at`: 'stone' | 'land' | 'fall' (your own scream as you go down a pit) | 'scan' | 'sonic'.
  // Whoever hears it along the floor reacts. down: the stone went over the edge of a pit.
  hear(at, kind, down = false) {
    // Your own noise starts the clock after a retry. A stone does not (it may have been in the air when it took
    // you, or be a friend's), but a lure thrown early still works.
    if (this.grace > 0 && kind !== 'stone') { this.waiting = 0; return; }
    const field = distanceField(colOf(at.x), rowOf(at.z)), pit = down ? pitAt(colOf(at.x), rowOf(at.z)) : -1;
    for (const e of this.list) {
      if (e.off || e.dead || e.state === 'fall') continue;
      const radius = e.S.hear[kind];
      const d = Math.max(Math.hypot(at.x - e.pos.x, at.z - e.pos.z), field[idxAt(e.pos.x, e.pos.z)]);
      // The long rattle down a pit fills its room: whoever is in that room hears it, wherever it stands.
      const row = rowOf(e.pos.z), inRoom = pit >= 0 && row >= ROOMS[pit].r0 && row <= ROOMS[pit].r1;
      if (!radius || (d >= radius && !inRoom)) continue;
      if (kind === 'stone') {
        if (e.kind === 'watcher' && e.state === 'chase' && e.sees) continue;   // it keeps its eyes on your light
        e.sus = e.state === 'chase' ? 0.5 : clamp(e.sus, TUNE.maze.investigateAt + 0.01, 0.6);
        // Down a pit: it goes to the edge nearest itself, not round to where the sound seemed to come from.
        const edge = pit >= 0 ? this.edgeFor(e, pit, at) : null;
        this.go(e, 'investigate', edge ? edge.at : at); e.lured = true; e.rush = 0;   // the sound beats the smell of you
        e.edge = edge;
      } else if (kind === 'land' || kind === 'fall') {
        e.by = 'sound'; e.sus = Math.min(0.9, e.sus + 0.5);
        if (e.state !== 'chase') { this.go(e, 'investigate', at); e.lured = false; }
      } else { e.by = 'sound'; e.sus = 1; e.lost = 0; this.go(e, 'chase', at); }
    }
  }
  // Something draws it to a spot without knowing you are there (a designed near miss): it comes and smells.
  summon(id, at) {
    const e = this.list.find((e) => e.id === id);
    if (!e || e.off || e.dead || e.state === 'chase') return null;
    e.target.set(at.x, 0, at.z); e.visit = true; e.sniffCd = 0; this.go(e, 'sniff'); e.linger = 0;
    return e;
  }
  // The first scare: it hurls itself at the bars and reaches through for you (it cannot get out).
  lunge(id, at) {
    const e = this.list.find((e) => e.id === id); if (!e || e.off || e.dead) return null;
    e.sus = 1; e.lunge = 1.6; this.go(e, 'chase', at, true); e.lost = 0;   // quiet: this one shriek is the scare
    // Always at full strength, whatever the last distance was, and straight ahead: the view turns to it.
    e.cryT = this.time; this.audio.watcherShriek(0, 1, false);
    return e;
  }
  go(e, state, at = null, quiet = false) {
    if (e.state !== state) {
      e.t = e.closeT = e.moveT = e.stuckT = e.rush = 0; e.lured = false; e.edge = null; e.reach = 0;
      if (state === 'chase' && !quiet) { this.cry(e); this.sound(e, (pan, vol, m) => this.audio.jaw(pan, Math.max(vol, 0.3), 'snap', m)); }
      if (e.state === 'sniff') { e.close = false; e.visit = false; e.sniffCd = e.furyT > 0 ? TUNE.maze.fury.sniffCooldown : TUNE.maze.sniffCooldown; }
    }
    e.state = state;
    if (at) e.target.set(at.x, 0, at.z);
  }

  // p: { pos, lit, sound, niche, safe (standing on a checkpoint), voice (0..1 from the microphone, 0 when off) }. Returns the one that caught the player, or null.
  update(dt, p, listener) {
    const M = TUNE.maze;
    this.listener = listener; this.time += dt; this.player.copy(p.pos); this.lit = p.lit;
    // After a retry the clock starts with your first step or light, so there is time to read and look round.
    if (this.waiting > 0 && p.sound === 'still' && !p.lit) this.waiting -= dt;
    else { this.waiting = 0; this.grace = Math.max(0, this.grace - dt); }
    this.seen = Math.max(0, this.seen - dt);
    const here = idxAt(p.pos.x, p.pos.z);
    if (here !== this.fieldAt) { this.fieldAt = here; this.field = distanceField(colOf(p.pos.x), rowOf(p.pos.z)); }
    const awake = this.grace <= 0 && p.pos.y < 4 && p.pos.y > -1, muffle = p.niche ? M.nicheMuffle : 1, voice = p.voice || 0;
    this.safe = p.safe ?? tileAt(colOf(p.pos.x), rowOf(p.pos.z)) === 'C';   // nothing comes to smell you at a checkpoint
    const still = p.sound === 'still' && voice <= 0;
    // Planks carry every step that is not a sneak: heard that much further.
    const loud = p.sound === 'walk' || p.sound === 'run' || p.sound === 'air', boards = p.boards && loud ? M.bridge.boards : 1;
    let caught = null, threat = 0, closest = null, fury = 0;
    this.chasing = null; this.nearest = Infinity;
    for (const e of this.list) {
      if (e.off || e.dead) { e.mesh.visible = false; e.mesh.userData.drool.visible = false; Object.assign(e, GONE); continue; }
      const S = e.S, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = e.d = Math.hypot(dx, dz);
      const pd = e.pathDist = Math.max(d, this.field[idxAt(e.pos.x, e.pos.z)]);
      e.los = sightClear(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
      // In the air over a pit it knows nothing and takes nobody.
      if (e.state === 'fall') { e.sees = e.hears = e.spilt = e.close = false; this.plunge(e, dt); if (e.dead) e.mesh.visible = e.mesh.userData.drool.visible = false; else this.animate(e, dt); continue; }
      this.rage(e, dt); fury = Math.max(fury, e.fury);
      const mad = e.furyT > 0 && loud ? M.fury.hear : 1;
      // What it can hear of you: the Blind every step, a Watcher only running; both hear your voice.
      const steps = ((e.kind === 'blind' ? S.hear[p.sound] : p.sound === 'run' || (e.furyT > 0 && p.sound === 'walk') ? S.hear.run : 0) || 0) * boards * mad;   // a furious Watcher hears a walk too
      const spoken = voice > 0 ? lerp(M.voice.near, M.voice.far, voice) * S.voiceEar : 0;
      const radius = Math.max(steps, spoken) * muffle;
      // It snapped at you a moment ago: right beside you even a careful step is heard, and stopping comes too late.
      e.snapT = Math.max(0, e.snapT - dt);
      const snapped = awake && e.snapT > 0 && e.los && d < M.snapHear && !(still && p.niche);
      e.hears = (awake && pd < radius) || snapped;
      e.sees = awake && e.kind === 'watcher' && p.lit && e.los && d < S.sight && (d < S.near || this.facing(e, dx, dz, d));
      const spill = awake && e.kind === 'watcher' && p.lit && !e.sees ? this.spill(e, p.pos) : null;
      e.spilt = !!spill;
      if (e.sees) e.sus += dt / lerp(S.fillNear, S.fillFar, d / S.sight);
      if (e.hears) e.sus += dt * (0.3 + 1.1 * (1 - Math.min(1, pd / (radius || 1)))) * (spoken > steps ? 1.6 : 1);
      if (spill) e.sus = Math.min(M.spillCap, e.sus + dt / S.fillFar);
      if (!e.sees && !e.hears && !spill) e.sus -= dt * M.decay;
      e.sus = clamp(e.sus, 0, 1);
      if (e.sees || e.hears) { e.target.set(p.pos.x, 0, p.pos.z); e.lost = 0; e.lured = false; }
      if (e.sees || spill) e.by = 'light'; else if (awake && pd < radius) e.by = spoken > steps ? 'voice' : 'sound';
      if (this.waiting <= 0) e.sniffCd = Math.max(0, e.sniffCd - dt);
      e.lunge = Math.max(0, e.lunge - dt);
      this.think(e, dt, spill, awake, p, still);
      this.move(e, dt);
      e.close = e.state === 'sniff' && e.d < 3.2;
      this.voice(e, dt);
      this.animate(e, dt);

      // Caught: close while you are lit (Watcher) or making any sound (Blind, or your voice);
      // chased down; or you walk into it. A still, silent, dark player is never simply bumped into.
      // In a niche the body does not fit, but the arm does: lit or loud with it right outside, and it has you.
      const near = d < M.catchLit, chase = e.state === 'chase';
      e.nicheT = p.niche && chase && e.unreachable && (e.sees || e.hears) && pd < M.nicheReach ? e.nicheT + dt : 0;
      if (awake && ((d < M.catchAlways && (!still || (chase && e.lost < M.freeze))) || e.nicheT > M.nicheHold || (near && (e.kind === 'watcher' ? p.lit : radius > 0)) || (near && chase && (e.sees || e.hears)))) {
        // What gave you away: the light now, else the cue that was driving it. Nothing drove it: you walked into it.
        if (!caught) e.why = e.kind === 'watcher' && p.lit ? 'light' : (chase || e.hears || (e.state === 'investigate' && !e.lured)) && e.by || 'touch';
        caught ||= e;
      }
      threat = Math.max(threat, e.sus, e.state === 'chase' ? 1 : 0, (1 - pd / M.threatDist) * 0.6, e.close ? 0.75 : 0);
      if (e.state === 'chase' && !e.unreachable) this.chasing ||= e;
      if (e.state !== 'chase' && d < M.holdDist && e.los && (!closest || d < closest.d)) closest = e;
      this.nearest = Math.min(this.nearest, pd);
    }
    this.threat = clamp(threat, 0, 1); this.fury = fury; this.xray();
    // One close and you hold your breath; it leaves and you let it out.
    const hold = !!closest && awake;
    if (hold !== this.holding) { this.holding = hold; this.audio.holdBreath(hold ? 'catch' : 'release'); }
    this.closest = hold ? closest : null;
    return caught;   // the heartbeat, breath and voice of the player are in fear.js
  }

  facing(e, dx, dz, d) {
    return (-Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz) / d > Math.cos(e.S.cone * Math.PI / 360);
  }
  // Light spill: it cannot see you, but it sees torch-lit floor near you.
  spill(e, at) {
    const S = e.S, R = TUNE.maze.spill * 0.75;
    if (Math.hypot(at.x - e.pos.x, at.z - e.pos.z) > S.sight + R) return null;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, x = at.x + Math.cos(a) * R, z = at.z + Math.sin(a) * R, dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < S.sight && this.facing(e, dx, dz, d) && sightClear(at.x, at.z, x, z) && sightClear(e.pos.x, e.pos.z, x, z)) return spillV.set(x, 0, z);
    }
    return null;
  }

  think(e, dt, spill, awake, p, still) {
    const M = TUNE.maze, perceive = e.sees || e.hears;
    e.t += dt;
    if (e.state === 'chase') {
      if (perceive) return;
      e.lost += dt;
      // You froze and it is at your face: it stops, and smells for what it was chasing.
      if (e.lost >= M.freeze && e.los && !e.unreachable && e.d < e.S.sniffStop + 0.2) { this.go(e, this.safe ? 'search' : 'sniff'); e.linger = 0; }
      // Lost: run on to the last point, then search there.
      else if (e.lost > e.S.lose * (e.furyT > 0 ? M.fury.lose : 1)) { this.go(e, 'investigate'); e.rush = M.rush; }
      return;
    }
    if (e.howlT > 0) return;   // it stands and howls: nothing else until that is over
    if (e.state === 'sniff') {
      // A sound or your light while its face is at yours: it has you. Further off, it just heard something.
      // Neither kind hears a careful step, but this close it feels you move. First a moment to read the warning.
      if (e.close) e.closeT += dt;
      e.moveT = e.closeT > M.faceWarn && !still ? e.moveT + dt : 0;
      if (e.moveT > M.faceMove) e.by = p.sound === 'still' ? 'voice' : 'sound';
      if ((perceive && e.d < M.sniffSnap) || e.moveT > M.faceMove) { e.sus = 1; e.lost = 0; e.target.set(p.pos.x, 0, p.pos.z); this.go(e, 'chase'); e.snapT = M.snapTime; return; }
      if (perceive && e.sus > M.investigateAt) { this.go(e, 'investigate'); return; }
      if (!e.visit) e.target.set(p.pos.x, 0, p.pos.z);   // it follows its nose to where you stand
      if (e.t > (e.visit ? M.visitMax : M.sniffMax)) this.go(e, 'return');
      return;
    }
    if (perceive && e.sus >= 1) { this.go(e, 'chase'); return; }
    if (spill && !perceive && e.sus > M.investigateAt) { this.go(e, 'investigate', spill); e.lured = false; }
    else if (perceive && e.sus > M.investigateAt && e.state !== 'investigate') this.go(e, 'investigate');
    // Furious, it has your scent from far off: no wall and no dark hides that.
    else if (e.furyT > 0 && awake && !this.safe && !perceive && !spill && e.sniffCd <= 0 && !(e.state === 'investigate' && e.lured) && e.state !== 'reach' && !e.sealed && !e.blocked && e.pathDist < M.fury.scent) {
      this.go(e, 'sniff', p.pos); e.linger = 0; this.sound(e, (pan, vol, m) => this.audio.sniff(pan, vol, m));
    }
    // Close, it cannot see or hear you, but it smells something: it comes to find out.
    else if (awake && !this.safe && !perceive && !spill && e.sniffCd <= 0 && !(e.state === 'investigate' && e.lured) && e.state !== 'reach' && e.los && e.pathDist < e.S.scent && !e.blocked) { this.go(e, 'sniff'); e.linger = 0; e.target.set(p.pos.x, 0, p.pos.z); }
    if (e.state === 'search' && e.t > (e.furyT > 0 ? M.fury.search : M.search)) this.go(e, 'return');
    // At the edge, groping for what fell: nothing else caught its ear (that would have changed its mind above), so out it steps.
    if (e.state === 'reach' && e.t > M.bridge.reach) this.stepOut(e);
  }

  move(e, dt) {
    const S = e.S, M = TUNE.maze;
    if (e.howlT > 0 || e.state === 'fall') return;   // in the air it does not walk (plunge)
    if (e.state === 'search') { e.yaw += Math.sin(e.t * 2.2) * dt * 1.8; return; }   // turns, sniffs
    if (e.state === 'reach') {   // at the lip, leaning out over the dark, one arm feeling for it
      e.reach = Math.min(1, e.reach + dt / 0.45);
      if (e.edge) e.yaw = angleLerp(e.yaw, Math.atan2(-e.edge.dx, -e.edge.dz), Math.min(1, dt * 5));
      return;
    }
    if (e.state === 'sniff') {
      // Walk up to an arm's length from you, then stand there, facing you, as long as it takes.
      const d = Math.hypot(e.target.x - e.pos.x, e.target.z - e.pos.z);
      if (d > S.sniffStop + 0.05 && e.linger <= 0) {
        if (this.walk(e, e.target, d > 6 ? (e.furyT > 0 ? S.chase * M.fury.nose : S.investigate) : S.patrol * 0.8, dt, S.sniffStop) || e.stuckT > 1.5) e.linger = 0.001;
      } else {
        e.linger += dt;
        if (e.d < M.faceMin) this.keepOff(e, M.faceMin, 2 * dt);   // it ran right up to you: the head needs room
        e.yaw = angleLerp(e.yaw, Math.atan2(-(this.player.x - e.pos.x), -(this.player.z - e.pos.z)), Math.min(1, dt * 3));
        if (e.linger > M.sniffLinger + (e.id.charCodeAt(1) % 3) * 0.6) this.go(e, 'return');
      }
      return;
    }
    const patrolling = e.state === 'patrol' || e.state === 'return';
    const goal = patrolling ? goalV.set(cellX(e.route[e.leg][0]), 0, cellZ(e.route[e.leg][1])) : e.target;
    const speed = (patrolling ? S.patrol : e.rush > 0 ? S.chase : S[e.state]) * (e.furyT > 0 && !patrolling ? M.fury.speed : 1);
    e.rush = Math.max(0, e.rush - dt);
    if (!this.walk(e, goal, speed, dt)) {
      // You are standing in its way and it has already smelled you: it walks its round the other way.
      if (patrolling && e.stuckT > 1 && !this.wayHome(e) && this.backOff(e)) return;   // no such place in a plain corridor: the next line turns it round
      if (patrolling && e.stuckT > 2.5 && e.route.length > 1) { e.dir = -e.dir; this.nextLeg(e, true); e.stuckT = 0; }
      else if (e.state === 'investigate' && e.stuckT > 1) this.go(e, 'search');   // the sound came from right behind you
      return;
    }
    if (patrolling) {
      e.state = 'patrol';
      if (e.route.length > 1) this.nextLeg(e);
      else e.yaw = angleLerp(e.yaw, e.home, Math.min(1, dt * 3));   // a sleeper settles back into its post
    } else if (e.state === 'investigate') {
      // What it heard went down the pit: one with eyes looks down from the lip, one without leans out after it.
      if (e.edge && e.lured && e.kind === 'blind') { const edge = e.edge; this.go(e, 'reach'); e.edge = edge; this.sound(e, (p, v, m) => this.audio.sniff(p, v, m)); }
      else this.go(e, 'search');
    }
  }

  // ---- the pits
  // The edge of pit number `pit` nearest this one by its own walking: { at: where it stands, dx, dz: out over the drop }.
  // Null if it cannot get to any (a caged one).
  edgeFor(e, pit, noise) {
    const from = distanceField(colOf(e.pos.x), rowOf(e.pos.z), enemyOk, false);
    let best = null, bd = Infinity;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const d = from[idx(c, r)]; if (!(d < Infinity)) continue;
      for (const [dc, dr] of NB4) {
        if (tileAt(c + dc, r + dr) !== '~' || pitAt(c + dc, r + dr) !== pit) continue;
        // of two edges equally near, the one that faces the sound
        const k = d + 0.02 * Math.hypot(cellX(c + dc) - noise.x, cellZ(r + dr) - noise.z);
        if (k < bd) { bd = k; best = { c, r, dc, dr }; }
      }
    }
    if (!best) return null;
    const { c, r, dc, dr } = best, out = (tileAt(c, r) === '+' ? BRIDGE_W / 2 : CELL / 2) - 0.5;   // half a metre from the lip
    return { at: new THREE.Vector3(cellX(c) + dc * out, 0, cellZ(r) - dr * out), dx: dc, dz: -dr, c, r };
  }
  // Out over the edge: it claws at the lip for a moment, then there is only air.
  stepOut(e) {
    const edge = e.edge; this.go(e, 'fall'); e.edge = edge; e.reach = 1; e.fall = 0.001; e.cried = false;
    e.fallLen = this.sound(e, (pan, vol, m) => this.audio.fallCry?.(pan, Math.max(vol, 0.5), m), 80) || 1.8;
    this.cue(e, 'skriker, faller', 'screaming, falling', true);
  }
  plunge(e, dt) {
    const B = TUNE.maze.bridge, edge = e.edge || { dx: 0, dz: 0 };
    e.fall += dt; e.reach = Math.max(0, e.reach - dt * 2);
    // Out over the lip while it claws (clear of the rock below), then down, still drifting out a little.
    const out = (e.fall <= B.claw ? 2.2 / B.claw : 0.8) * dt;
    e.pos.x += edge.dx * out; e.pos.z += edge.dz * out;
    if (e.fall > B.claw) e.pos.y = -0.5 * GRAVITY * (e.fall - B.claw) ** 2;
    if (e.fall >= B.plunge) {
      const at = e.edge ? e.edge.at.clone() : new THREE.Vector3(e.pos.x, 0, e.pos.z);   // the edge it went over: where the others gather
      this.soundAt(at, 80, (pan, vol) => this.audio.bodyFall?.(pan, Math.max(vol, 0.35)));
      this.kill(e.id); this.enrage(at, e); this.onFell?.(e, at);
    }
  }
  // One of them is dead at `at`: every living one that can hear it along the floor howls, runs there and is furious.
  // friend: it died in a friend's game (no body here): the same fury.
  enrage(at, dead = null) {
    const F = TUNE.maze.fury, field = distanceField(colOf(at.x), rowOf(at.z));
    const near = this.list.filter((e) => !e.off && !e.dead && e !== dead && e.state !== 'fall' && field[idxAt(e.pos.x, e.pos.z)] < F.range)
      .sort((a, b) => field[idxAt(a.pos.x, a.pos.z)] - field[idxAt(b.pos.x, b.pos.z)]);
    // Each gets its own place along the bank, the nearest takes the edge itself.
    const c0 = colOf(at.x), rd = rowOf(at.z), P = PITS[pitAt(c0, rd)], r0 = !P ? rd : rd - P.r0 < P.r1 - rd ? P.r0 - 1 : P.r1 + 1, spots = [[c0, r0]];
    for (let k = 1; k < COLS && spots.length < near.length; k++) for (const s of [-1, 1]) if (enemyOk(tileAt(c0 + s * k, r0)) && tileAt(c0 + s * k, r0) !== '+') spots.push([c0 + s * k, r0]);
    let wait = 1;
    near.forEach((e, i) => {
      const [c, r] = spots[Math.min(i, spots.length - 1)];
      e.howlIn = wait; wait += 0.4 + Math.random() * 0.8;   // they answer one after another, the nearest first
      e.howlT = 0; e.furyT = F.time + e.howlIn + F.howl; e.cried = i >= 4;   // four voices at most
      e.furyAt = new THREE.Vector3(cellX(c), 0, cellZ(r));
    });
    return near.length;
  }
  // Its fury, each frame: the wait for its turn, the howl, then the run to where the other died.
  rage(e, dt) {
    const F = TUNE.maze.fury;
    if (e.furyT <= 0) { e.fury = Math.max(0, e.fury - dt / 3); e.howl = Math.max(0, e.howl - dt * 3); return; }
    e.furyT -= dt;
    if (e.howlIn > 0) {
      if ((e.howlIn -= dt) > 0) return;
      e.howlT = F.howl; this.cue(e, 'ylar', 'howling', true);
      if (!e.cried) { e.cried = true; this.sound(e, (pan, vol, m) => this.audio.howl?.(e.kind, pan, Math.max(vol, 0.3), m), 90); }
    }
    if (e.howlT > 0) {
      e.howlT -= dt; e.howl = Math.min(1, e.howl + dt * 5);
      // Then to the edge at a run, unless it is already after you (a chase needs no telling).
      if (e.howlT <= 0 && e.state !== 'chase' && e.furyAt) { this.go(e, 'investigate', e.furyAt); e.edge = null; e.rush = 30; e.lured = true; e.sniffCd = Math.min(e.sniffCd, F.sniffCooldown); }
    } else e.howl = Math.max(0, e.howl - dt * 3);
    e.fury = e.furyT > 3 ? Math.min(1, e.fury + dt * 2) : Math.min(e.fury, e.furyT / 3);
    if (e.furyT <= 0) { e.furyT = 0; e.furyAt = null; }
  }

  // The cell it stands in, as seen from you: in your own cell it counts as the next one on its side of you.
  side(e) { const P = this.player, c = colOf(e.pos.x), r = rowOf(e.pos.z); if (c !== colOf(P.x) || r !== rowOf(P.z)) return [c, r]; const dx = e.pos.x - P.x, dz = e.pos.z - P.z; return Math.abs(dx) > Math.abs(dz) ? [c + Math.sign(dx), r] : [c, r - Math.sign(dz)]; }
  clear(e, q) { const c = colOf(this.player.x), r = rowOf(this.player.z), p = pathCells(this.side(e), q); return !(q[0] === c && q[1] === r) && p.every(([a, b]) => a !== c || b !== r); }
  wayHome(e) { return e.route.some((q) => this.clear(e, q)); }
  // You stand where only one can pass: it goes back to the bank it came from, listens there, and tries again.
  backOff(e) {
    const from = distanceField(...this.side(e), enemyOk, false), pc = colOf(this.player.x), pr = rowOf(this.player.z); let best = null, bd = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const d = from[idx(c, r)]; if (!(d < 36) || '+C'.includes(tileAt(c, r))) continue; const away = Math.hypot(c - pc, r - pr); if (away > bd && this.clear(e, [c, r])) { bd = away; best = [c, r]; } }
    if (!best) return false;
    this.go(e, 'investigate', new THREE.Vector3(cellX(best[0]), 0, cellZ(best[1]))); e.lured = true; e.slideT = 0; e.stuckT = 0; return true;
  }

  // around: skip the points it can only reach through the cell you stand in.
  nextLeg(e, around = false) {
    const n = e.route.length, c = colOf(this.player.x), r = rowOf(this.player.z), from = [colOf(e.pos.x), rowOf(e.pos.z)];
    for (let i = 0; i < n; i++) {
      e.leg = (e.leg + e.dir + n) % n;
      if (!around || !pathCells(from, e.route[e.leg]).some(([a, b]) => a === c && b === r)) return;
    }
  }
  // Squeeze past you: along the circle K metres from you, on the side where there is room.
  slide(e, K, step) {
    const P = this.player, a = Math.atan2(prevV.z - P.z, prevV.x - P.x), s = e.side || 1;
    for (const k of [s, -s]) {
      const x = P.x + Math.cos(a + k * step / K) * K, z = P.z + Math.sin(a + k * step / K) * K;
      if (roomAt(x, z)) { e.pos.x = x; e.pos.z = z; e.side = k; return true; }
    }
    return false;
  }

  // Back off from you to K metres, at most `step` further per call. False if a wall is in the way.
  keepOff(e, K, step, from = e.d) {
    const px = e.pos.x - this.player.x, pz = e.pos.z - this.player.z, pd = Math.hypot(px, pz) || 1, k = Math.min(K, from + step) / pd;
    const nx = this.player.x + px * k, nz = this.player.z + pz * k;
    if (!roomAt(nx, nz)) return false;
    e.pos.x = nx; e.pos.z = nz; return true;
  }
  // Step along the floor toward goal. Returns true once there (or as close as it can get).
  // stop: arrive this far short of the goal. Unless chasing, it never steps closer than keepOff to you.
  walk(e, goal, speed, dt, stop = 0) {
    const c = colOf(e.pos.x), r = rowOf(e.pos.z), gc = colOf(goal.x), gr = rowOf(goal.z), key = idx(gc, gr);
    e.repath -= dt;
    if (key !== e.goalKey || e.repath <= 0) {
      e.goalKey = key; e.repath = 0.6; e.path = pathCells([c, r], [gc, gr]);
      const [ec, er] = e.path.length ? e.path[e.path.length - 1] : [c, r];
      e.unreachable = ec !== gc || er !== gr;   // caged, or you are in a niche
    }
    let wx, wz; e.blocked = null;
    if (e.path.length) {
      const [nc, nr] = e.path[0]; wx = cellX(nc); wz = cellZ(nr);
      // Onto, along or off the planks: in line with them first, or it cuts the corner through the air.
      if (e.d > 3.5 && (tileAt(c, r) === '+' || tileAt(nc, nr) === '+') && Math.abs(nc !== c ? e.pos.z - cellZ(r) : e.pos.x - cellX(c)) > 0.5) { wx = cellX(c); wz = cellZ(r); }
    }
    else if (c === gc && r === gr && enemyOk(tileAt(gc, gr))) { wx = goal.x; wz = goal.z; }
    else {
      // Cannot get there (a niche, or behind bars): lean as far toward it as the walls allow.
      const ax = Math.abs(goal.x - cellX(c)) > Math.abs(goal.z - cellZ(r)), sx = Math.sign(goal.x - cellX(c)), sz = Math.sign(cellZ(r) - goal.z);
      const next = ax ? [c + sx, r] : [c, r + sz], bars = tileAt(...next) === '=';
      const L = (along) => (tileAt(c, r) === '+' ? 0.5 : bars && along ? 1.1 : 1.4);   // never past its own cell: at bars, right up against them
      wx = cellX(c) + clamp(goal.x - cellX(c), -L(ax), L(ax)); wz = cellZ(r) + clamp(goal.z - cellZ(r), -L(!ax), L(!ax));
      if (bars) e.blocked = next;
    }
    if (stop && Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) <= stop + 0.05) return true;
    const dx = wx - e.pos.x, dz = wz - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.15) {
      if (e.path.length) { e.path.shift(); return false; }
      if (e.blocked && (e.slamT -= dt) <= 0 && e.state !== 'sniff') {   // at the bars: hurl itself at them
        e.slamT = 0.7; this.onSlam && this.onSlam(...e.blocked); this.sound(e, (pan, vol) => this.audio.barsRattle(pan, vol));
      }
      return true;
    }
    const step = Math.min(d, speed * dt);
    prevV.copy(e.pos);
    e.pos.x += dx / d * step; e.pos.z += dz / d * step;
    if (e.state !== 'chase' || e.lost >= TUNE.maze.freeze) {
      // Keep off you: slide round you if there is room, otherwise wait. Eased, so it never jumps outward.
      const K = e.S.keepOff, P = this.player, pd = Math.hypot(e.pos.x - P.x, e.pos.z - P.z);
      if (pd > K + 1.5) e.slideT = 0;
      if (pd < K && P.y < 4) {
        const from = Math.hypot(prevV.x - P.x, prevV.z - P.z), past = Math.hypot(goal.x - P.x, goal.z - P.z) > K + 0.3 && e.state !== 'chase';
        // Sliding for longer than it takes to get round you: there is no way past here (a bridge). It counts as stuck.
        const slid = past && from > K - 0.05 && e.slideT < 4 && this.slide(e, K, step);
        if (slid) e.slideT += dt;
        if (!slid && !this.keepOff(e, K, 5 * dt, from)) { e.pos.copy(prevV); e.stuckT += dt; return false; }
      }
    }
    const moved = Math.hypot(e.pos.x - prevV.x, e.pos.z - prevV.z);
    e.stuckT = moved < step * 0.2 ? e.stuckT + dt : 0;
    e.yaw = angleLerp(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
    e.stride += moved;
    return false;
  }

  cry(e) {
    if (e.kind === 'blind') { this.cue(e, 'klickar snabbt', 'clicking fast'); this.sound(e, (pan, vol, m) => this.audio.blindClick(pan, Math.max(vol, 0.25), true, m)); return; }
    // A shriek that comes again at every corner wears out: one that finds you again soon only snaps its jaw (go() plays that).
    if (this.time - e.cryT < SHRIEK_REST) return;
    e.cryT = this.time; this.cue(e, 'skriker', 'shrieking');
    this.sound(e, (pan, vol, m) => this.audio.watcherShriek(pan, Math.max(vol, 0.25), m));
  }
  // Play from where it stands: panned by direction, quieter by distance, muffled without sight.
  // The distance is along the floor; in sight it is the straight one, so a cell line between you changes nothing.
  // range: metres at which it fades out; close (0..1) is 1 right at your face.
  // Returns what play returned (a breath, a snort: its length), or undefined when too far off to hear.
  sound(e, play, range = 46) {
    const l = this.listener; if (!l) return;
    const dx = e.pos.x - l.pos.x, dz = e.pos.z - l.pos.z, d = Math.hypot(dx, dz) || 1, far = e.los ? e.d : e.pathDist;
    const pan = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d, vol = clamp(1 - far / range, 0, 1) ** 1.5;
    if (vol > 0.01) return play(pan, vol, !e.los, clamp(1 - (far - 1) / 4, 0, 1));
  }
  // The same in words, for those who cannot hear it: at most one per creature every 2 s. mazeRun.js hands it to hud.caption.
  cue(e, sv, en, rare = false) {   // rare: said however recently it last spoke
    const l = this.listener; if (!l || !this.onCue || (!rare && this.time - (e.cueT ?? -9) < 2)) return;
    e.cueT = this.time;
    const dx = e.pos.x - l.pos.x, dz = e.pos.z - l.pos.z, d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d, front = (-dx * Math.sin(l.yaw) - dz * Math.cos(l.yaw)) / d;
    this.onCue(tr(sv, en), Math.abs(pan) > 0.6 ? (pan < 0 ? 'left' : 'right') : front < 0 ? 'behind' : 'ahead');
  }
  soundAt(p, range, play) {
    const l = this.listener; if (!l) return;
    const dx = p.x - l.pos.x, dz = p.z - l.pos.z, d = Math.hypot(dx, dz) || 1;
    play((dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d, clamp(1 - d / range, 0, 1));
  }
  voice(e, dt) {
    const A = this.audio, chase = e.state === 'chase', sniff = e.state === 'sniff';
    if (e.stride > 1.9) {
      e.stride = 0;
      this.sound(e, e.kind === 'blind' ? (p, v, m) => A.blindStep(p, v, m) : (p, v, m) => A.watcherClaws(p, chase ? v : v * 0.5, m));
    }
    // Breathing: wet, slow, heard from 14 m along the floor and very loud at your face.
    if ((e.breathT -= dt) <= 0 && e.pathDist < TUNE.maze.breathDist) {
      this.cue(e, 'blöta andetag', 'wet breathing');
      const len = this.sound(e, e.kind === 'blind' ? (p, v, m, c) => A.blindBreath(p, v, m, c, chase) : (p, v, m, c) => A.watcherBreath(p, v, m, c, chase), TUNE.maze.breathDist);
      // The next one never starts before this one has ended.
      e.breathT = (len > 0 ? len : BREATH[e.kind]) + (chase ? 0.1 : e.close ? 0.6 + Math.random() * 0.6 : 1 + Math.random());
    }
    if ((e.voiceT -= dt) > 0) return;
    if (e.close) {   // at your face: snorts and the jaw working, one after the other; the jaw one time in three, never twice running
      e.jawed = !e.jawed && Math.random() < 0.5;
      const len = this.sound(e, e.jawed ? (p, v, m, c) => A.jaw(p, v, 'open', m, c) : (p, v, m, c) => A.sniff(p, v, m, c), 10);
      e.voiceT = (len > 0 ? len : FACE_LEN) + 1 + Math.random() * 1.2;
      return;
    }
    if (e.pathDist < 46) { if (sniff) this.cue(e, 'vädrar', 'sniffing'); else if (e.kind === 'blind') this.cue(e, 'klickar', 'clicking'); else if (!chase) this.cue(e, 'stönar', 'moaning'); }
    if (sniff) { e.voiceT = 3 + Math.random() * 2; this.sound(e, (p, v, m, c) => A.sniff(p, v * 0.7, m, c), 16); return; }
    if (e.kind === 'blind') {
      e.voiceT = chase ? 0.9 + Math.random() * 0.7 : 2.5 + Math.random() * 3.5;
      const roll = Math.random();
      this.sound(e, chase || roll < 0.7 ? (p, v, m) => A.blindClick(p, v, chase, m) : (p, v, m) => A.blindCreak(p, v, m));
    } else {
      e.voiceT = chase ? 2.5 : 9 + Math.random() * 7;   // two of them walk the same quarter: any oftener and there is always a moan
      if (!chase) this.sound(e, (p, v, m) => A.watcherMoan(p, v, m));
    }
  }
  animate(e, dt) {
    const l = this.listener, d = Math.hypot(e.pos.x - this.player.x, e.pos.z - this.player.z);
    // Beyond the fog nothing is drawn (a scan shows outlines further off).
    const s = e.shot;   // borrowed for a close-up (shots.js)
    e.mesh.visible = !!s || d < (this.seen > 0 ? 44 : 26);
    e.mesh.position.copy(s ? s.pos : e.pos); e.mesh.rotation.y = s ? s.yaw : e.yaw;
    if (!e.mesh.visible) { e.mesh.userData.drool.visible = false; return; }
    e.mesh.userData.pose(e, dt, { t: this.time, player: this.player, torch: this.lit, eye: l?.camera?.position || this.player, xray: this.seen, face: s?.face });
  }
  // Called once a frame after every update: the scan outline for both kinds.
  xray() { const k = Math.min(1, this.seen / 1.2); setXray('watcher', k); setXray('blind', k); }
}
