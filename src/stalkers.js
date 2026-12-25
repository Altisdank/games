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
import * as THREE from 'three';
import { ENEMIES, cellX, cellZ, colOf, rowOf, idx, idxAt, tileAt, enemyOk, pathCells, sightClear, distanceField, clearAt } from './maze.js';
import { TUNE } from './tuning.js';
import { tr } from './i18n.js';
import { clamp, lerp, angleLerp } from './util.js';
import { stareBody, listenerBody, setXray } from './creatures.js';

const GONE = { state: 'patrol', sus: 0, sees: false, hears: false, spilt: false, los: false, close: false, lunge: 0, snapT: 0, d: Infinity, pathDist: Infinity };
const BREATH = { blind: 2.6, watcher: 2.5 };   // seconds, when the audio does not say how long a breath is
const FACE_LEN = 1;      // seconds, when it does not say how long a snort or the working jaw is
const SHRIEK_REST = 6;   // seconds between two shrieks of one Watcher: sooner, only its jaw snaps
// Room for its body, and floor it may walk on: it is never pushed into a niche.
const roomAt = (x, z) => clearAt(x, z, 0.55) && enemyOk(tileAt(colOf(x), rowOf(z)));
const goalV = new THREE.Vector3(), spillV = new THREE.Vector3(), prevV = new THREE.Vector3();

export class Stalkers {
  constructor(group, audio) {
    this.audio = audio; this.onSlam = null;   // onSlam(c, r): bars rattled at that cell
    this.list = ENEMIES.map((d) => {
      const mesh = d.kind === 'watcher' ? stareBody(d.id.length + d.id.charCodeAt(1)) : listenerBody(d.id.charCodeAt(1)); group.add(mesh);
      group.add(mesh.userData.drool);   // saliva lives in world space
      const e = { ...d, S: TUNE.maze[d.kind], mesh, pos: new THREE.Vector3(), target: new THREE.Vector3(), path: [] };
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
      if (fromRow < 0) e.dead = false;
      const [c, r] = e.route[0];
      e.pos.set(cellX(c), 0, cellZ(r));
      e.home = e.face ? Math.atan2(-e.face[0], e.face[1]) : 0;
      Object.assign(e, GONE, { yaw: e.home, leg: 0, dir: 1, path: [], goalKey: -1, repath: 0, lost: 0, t: 0, stride: 0,
        blocked: null, unreachable: false, slamT: 0, voiceT: 1 + Math.random() * 4,
        breathT: Math.random() * 2, sniffCd: grace > 0 ? TUNE.maze.sniffRest : 0, linger: 0, visit: false, stuckT: 0,
        by: '', why: '', lured: false, rush: 0, closeT: 0, moveT: 0, nicheT: 0, cryT: -99, jawed: false });
      e.mesh.position.copy(e.pos); e.mesh.rotation.y = e.yaw;
    }
    this.grace = grace; this.waiting = grace > 0 ? TUNE.maze.graceWait : 0; this.panic = 0; this.threat = 0; this.chasing = null; this.nearest = Infinity; this.closest = null; this.holding = false;
  }
  // Dead, and nothing it saw or heard lives on in the warnings.
  kill(id) {
    const e = this.list.find((e) => e.id === id); if (!e || e.dead) return null;
    e.dead = true; Object.assign(e, GONE); if (this.chasing === e) this.chasing = null; if (this.closest === e) this.closest = null;
    return e;
  }
  reveal() { this.seen = TUNE.maze.scanShow; }

  // A sound at `at`: 'stone' | 'land' | 'scan' | 'sonic'. Whoever hears it along the floor reacts.
  hear(at, kind) {
    // Your own noise starts the clock after a retry. A stone does not (it may have been in the air when it took
    // you, or be a friend's), but a lure thrown early still works.
    if (this.grace > 0 && kind !== 'stone') { this.waiting = 0; return; }
    const field = distanceField(colOf(at.x), rowOf(at.z));
    for (const e of this.list) {
      if (e.off || e.dead) continue;
      const radius = e.S.hear[kind];
      const d = Math.max(Math.hypot(at.x - e.pos.x, at.z - e.pos.z), field[idxAt(e.pos.x, e.pos.z)]);
      if (!radius || d >= radius) continue;
      if (kind === 'stone') {
        if (e.kind === 'watcher' && e.state === 'chase' && e.sees) continue;   // it keeps its eyes on your light
        e.sus = e.state === 'chase' ? 0.5 : clamp(e.sus, TUNE.maze.investigateAt + 0.01, 0.6);
        this.go(e, 'investigate', at); e.lured = true; e.rush = 0;   // the sound beats the smell of you
      } else if (kind === 'land') {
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
      e.t = e.closeT = e.moveT = e.stuckT = e.rush = 0; e.lured = false;
      if (state === 'chase' && !quiet) { this.cry(e); this.sound(e, (pan, vol, m) => this.audio.jaw(pan, Math.max(vol, 0.3), 'snap', m)); }
      if (e.state === 'sniff') { e.close = false; e.visit = false; e.sniffCd = TUNE.maze.sniffCooldown; }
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
    const awake = this.grace <= 0 && p.pos.y < 4, muffle = p.niche ? M.nicheMuffle : 1, voice = p.voice || 0;
    this.safe = p.safe ?? tileAt(colOf(p.pos.x), rowOf(p.pos.z)) === 'C';   // nothing comes to smell you at a checkpoint
    const still = p.sound === 'still' && voice <= 0;
    let caught = null, threat = 0, closest = null;
    this.chasing = null; this.nearest = Infinity;
    for (const e of this.list) {
      if (e.off || e.dead) { e.mesh.visible = false; e.mesh.userData.drool.visible = false; Object.assign(e, GONE); continue; }
      const S = e.S, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = e.d = Math.hypot(dx, dz);
      const pd = e.pathDist = Math.max(d, this.field[idxAt(e.pos.x, e.pos.z)]);
      e.los = sightClear(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
      // What it can hear of you: the Blind every step, a Watcher only running; both hear your voice.
      const steps = (e.kind === 'blind' ? S.hear[p.sound] : p.sound === 'run' ? S.hear.run : 0) || 0;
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
    this.threat = clamp(threat, 0, 1); this.xray();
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
      else if (e.lost > e.S.lose) { this.go(e, 'investigate'); e.rush = M.rush; }
      return;
    }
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
    // Close, it cannot see or hear you, but it smells something: it comes to find out.
    else if (awake && !this.safe && !perceive && !spill && e.sniffCd <= 0 && !(e.state === 'investigate' && e.lured) && e.los && e.pathDist < e.S.scent && !e.blocked) { this.go(e, 'sniff'); e.linger = 0; e.target.set(p.pos.x, 0, p.pos.z); }
    if (e.state === 'search' && e.t > M.search) this.go(e, 'return');
  }

  move(e, dt) {
    const S = e.S, M = TUNE.maze;
    if (e.state === 'search') { e.yaw += Math.sin(e.t * 2.2) * dt * 1.8; return; }   // turns, sniffs
    if (e.state === 'sniff') {
      // Walk up to an arm's length from you, then stand there, facing you, as long as it takes.
      const d = Math.hypot(e.target.x - e.pos.x, e.target.z - e.pos.z);
      if (d > S.sniffStop + 0.05 && e.linger <= 0) {
        if (this.walk(e, e.target, d > 6 ? S.investigate : S.patrol * 0.8, dt, S.sniffStop) || e.stuckT > 1.5) e.linger = 0.001;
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
    const speed = patrolling ? S.patrol : e.rush > 0 ? S.chase : S[e.state];
    e.rush = Math.max(0, e.rush - dt);
    if (!this.walk(e, goal, speed, dt)) {
      // You are standing in its way and it has already smelled you: it walks its round the other way.
      if (patrolling && e.stuckT > 2.5 && e.route.length > 1) { e.dir = -e.dir; this.nextLeg(e, true); e.stuckT = 0; }
      else if (e.state === 'investigate' && e.stuckT > 1) this.go(e, 'search');   // the sound came from right behind you
      return;
    }
    if (patrolling) {
      e.state = 'patrol';
      if (e.route.length > 1) this.nextLeg(e);
      else e.yaw = angleLerp(e.yaw, e.home, Math.min(1, dt * 3));   // a sleeper settles back into its post
    } else if (e.state === 'investigate') this.go(e, 'search');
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
    if (e.path.length) { wx = cellX(e.path[0][0]); wz = cellZ(e.path[0][1]); }
    else if (c === gc && r === gr && enemyOk(tileAt(gc, gr))) { wx = goal.x; wz = goal.z; }
    else {
      // Cannot get there (a niche, or behind bars): lean as far toward it as the walls allow.
      const ax = Math.abs(goal.x - cellX(c)) > Math.abs(goal.z - cellZ(r)), sx = Math.sign(goal.x - cellX(c)), sz = Math.sign(cellZ(r) - goal.z);
      const next = ax ? [c + sx, r] : [c, r + sz], bars = tileAt(...next) === '=';
      const L = (along) => (bars && along ? 1.75 : 1.4);   // never past its own cell: at bars, right up against them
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
      if (pd < K && P.y < 4) {
        const from = Math.hypot(prevV.x - P.x, prevV.z - P.z), past = Math.hypot(goal.x - P.x, goal.z - P.z) > K + 0.3 && e.state !== 'chase';
        if (!(past && from > K - 0.05 && this.slide(e, K, step)) && !this.keepOff(e, K, 5 * dt, from)) { e.pos.copy(prevV); e.stuckT += dt; return false; }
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
  cue(e, sv, en) {
    const l = this.listener; if (!l || !this.onCue || this.time - (e.cueT ?? -9) < 2) return;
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
