// The things in the maze. Watchers see a lit torch; the Blind hear (steps, stones, and your voice if
// the microphone is on). Each one patrols, investigates, chases, loses you, searches the last spot and
// goes back. Sound distances are metres along the floor (sound turns corners and never crosses walls);
// sight is a straight grid line that bars let through.
//
// Near misses (round 3): when one comes close and does not know you are there (you are still, silent
// and, for a Watcher, dark), it does not walk into you. It comes up to you ('sniff'), stops an arm's
// length away, brings its head right up to your face, breathes, sniffs and drools, then goes on.
// Any sound or light while it is that close, and it has you.
import * as THREE from 'three';
import { ENEMIES, cellX, cellZ, colOf, rowOf, idx, idxAt, tileAt, enemyOk, pathCells, sightClear, distanceField, clearAt } from './maze.js';
import { TUNE } from './tuning.js';
import { clamp, lerp, angleLerp } from './util.js';
import { stareBody, listenerBody, setXray } from './creatures.js';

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
  // Everyone back to the start, as they were. grace: seconds before they perceive anything.
  reset(grace = 0) {
    for (const e of this.list) {
      const [c, r] = e.route[0];
      e.pos.set(cellX(c), 0, cellZ(r));
      e.home = e.face ? Math.atan2(-e.face[0], e.face[1]) : 0;
      Object.assign(e, { yaw: e.home, state: 'patrol', sus: 0, leg: 0, path: [], goalKey: -1, repath: 0, lost: 0, t: 0, stride: 0,
        sees: false, hears: false, los: false, blocked: null, unreachable: false, slamT: 0, pathDist: Infinity, voiceT: 1 + Math.random() * 4,
        breathT: Math.random() * 2, lunge: 0, sniffT: 0, sniffCd: 0, linger: 0, close: false, visit: false, stuckT: 0, d: Infinity });
      e.mesh.position.copy(e.pos); e.mesh.rotation.y = e.yaw;
    }
    this.grace = grace; this.panic = 0; this.threat = 0; this.chasing = null; this.nearest = Infinity; this.closest = null; this.holding = false;
  }
  reveal() { this.seen = TUNE.maze.scanShow; }

  // A sound at `at`: 'stone' | 'land' | 'scan' | 'sonic'. Whoever hears it along the floor reacts.
  hear(at, kind) {
    if (this.grace > 0) return;
    const field = distanceField(colOf(at.x), rowOf(at.z));
    for (const e of this.list) {
      const radius = e.S.hear[kind];
      const d = Math.max(Math.hypot(at.x - e.pos.x, at.z - e.pos.z), field[idxAt(e.pos.x, e.pos.z)]);
      if (!radius || d >= radius) continue;
      if (kind === 'stone') {
        if (e.kind === 'watcher' && e.state === 'chase' && e.sees) continue;   // it keeps its eyes on your light
        e.sus = e.state === 'chase' ? 0.5 : clamp(e.sus, TUNE.maze.investigateAt + 0.01, 0.6);
        this.go(e, 'investigate', at);
      } else if (kind === 'land') {
        e.sus = Math.min(0.9, e.sus + 0.5);
        if (e.state !== 'chase') this.go(e, 'investigate', at);
      } else { e.sus = 1; e.lost = 0; this.go(e, 'chase', at); }
    }
  }
  // Something draws it to a spot without knowing you are there (a designed near miss): it comes and smells.
  summon(id, at) {
    const e = this.list.find((e) => e.id === id);
    if (!e || e.state === 'chase') return null;
    e.target.set(at.x, 0, at.z); e.visit = true; e.sniffCd = 0; this.go(e, 'sniff'); e.sniffT = 0; e.linger = 0;
    return e;
  }
  // The first scare: it hurls itself at the bars and reaches through for you (it cannot get out).
  lunge(id, at) {
    const e = this.list.find((e) => e.id === id); if (!e) return null;
    e.sus = 1; e.lunge = 1.6; this.go(e, 'chase', at); e.lost = 0;
    this.sound(e, (pan, vol, m) => this.audio.watcherShriek(pan, 1, false), 60);
    return e;
  }
  go(e, state, at = null) {
    if (e.state !== state) {
      e.t = 0;
      if (state === 'chase') { this.cry(e); this.sound(e, (pan, vol, m) => this.audio.jaw(pan, Math.max(vol, 0.3), 'snap', m)); }
      if (e.state === 'sniff') { e.close = false; e.visit = false; e.sniffCd = TUNE.maze.sniffCooldown; }
    }
    e.state = state;
    if (at) e.target.set(at.x, 0, at.z);
  }

  // p: { pos, lit, sound, niche, voice (0..1 from the microphone, 0 when off) }. Returns the one that caught the player, or null.
  update(dt, p, listener) {
    const M = TUNE.maze;
    this.listener = listener; this.time += dt; this.player.copy(p.pos); this.lit = p.lit;
    this.grace = Math.max(0, this.grace - dt); this.seen = Math.max(0, this.seen - dt);
    const here = idxAt(p.pos.x, p.pos.z);
    if (here !== this.fieldAt) { this.fieldAt = here; this.field = distanceField(colOf(p.pos.x), rowOf(p.pos.z)); }
    const awake = this.grace <= 0 && p.pos.y < 4, muffle = p.niche ? M.nicheMuffle : 1, voice = p.voice || 0;
    const still = p.sound === 'still' && voice <= 0;
    let caught = null, threat = 0, closest = null;
    this.chasing = null; this.nearest = Infinity;
    for (const e of this.list) {
      if (e.off) { e.mesh.visible = false; e.mesh.userData.drool.visible = false; e.d = e.pathDist = Infinity; continue; }   // tests and the dead
      const S = e.S, dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = e.d = Math.hypot(dx, dz);
      const pd = e.pathDist = Math.max(d, this.field[idxAt(e.pos.x, e.pos.z)]);
      e.los = sightClear(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
      // What it can hear of you: the Blind every step, a Watcher only running; both hear your voice.
      const steps = (e.kind === 'blind' ? S.hear[p.sound] : p.sound === 'run' ? S.hear.run : 0) || 0;
      const spoken = voice > 0 ? lerp(M.voice.near, M.voice.far, voice) * S.voiceEar : 0;
      const radius = Math.max(steps, spoken) * muffle;
      e.hears = awake && pd < radius;
      e.sees = awake && e.kind === 'watcher' && p.lit && e.los && d < S.sight && (d < S.near || this.facing(e, dx, dz, d));
      const spill = awake && e.kind === 'watcher' && p.lit && !e.sees ? this.spill(e, p.pos) : null;
      e.spilt = !!spill;
      if (e.sees) e.sus += dt / lerp(S.fillNear, S.fillFar, d / S.sight);
      if (e.hears) e.sus += dt * (0.3 + 1.1 * (1 - pd / radius)) * (spoken > steps ? 1.6 : 1);
      if (spill) e.sus = Math.min(M.spillCap, e.sus + dt / S.fillFar);
      if (!e.sees && !e.hears && !spill) e.sus -= dt * M.decay;
      e.sus = clamp(e.sus, 0, 1);
      if (e.sees || e.hears) { e.target.set(p.pos.x, 0, p.pos.z); e.lost = 0; }
      e.sniffCd = Math.max(0, e.sniffCd - dt); e.lunge = Math.max(0, e.lunge - dt);
      this.think(e, dt, spill, awake, p);
      this.move(e, dt);
      e.close = e.state === 'sniff' && e.d < 3.2;
      this.voice(e, dt);
      this.animate(e, dt);

      // Caught: close while you are lit (Watcher) or making any sound (Blind, or your voice);
      // chased down; or you walk into it. A still, silent, dark player is never simply bumped into.
      const near = d < M.catchLit;
      if (awake && ((d < M.catchAlways && (!still || e.state === 'chase')) || (near && (e.kind === 'watcher' ? p.lit : radius > 0)) || (near && e.state === 'chase' && (e.sees || e.hears)))) caught ||= e;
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

  think(e, dt, spill, awake, p) {
    const M = TUNE.maze, perceive = e.sees || e.hears;
    e.t += dt;
    if (e.state === 'chase') {
      // Lost: run on to the last point, then search there.
      if (!perceive && (e.lost += dt) > e.S.lose) this.go(e, 'investigate');
      return;
    }
    if (e.state === 'sniff') {
      // A sound or your light while its face is at yours: it has you. Further off, it just heard something.
      if (perceive && e.d < M.sniffSnap) { e.sus = 1; this.go(e, 'chase'); return; }
      if (perceive && e.sus > M.investigateAt) { this.go(e, 'investigate'); return; }
      if (!e.visit) e.target.set(p.pos.x, 0, p.pos.z);   // it follows its nose to where you stand
      if (e.t > (e.visit ? M.visitMax : M.sniffMax)) this.go(e, 'return');
      return;
    }
    if (perceive && e.sus >= 1) { this.go(e, 'chase'); return; }
    if (spill && !perceive && e.sus > M.investigateAt) this.go(e, 'investigate', spill);
    else if (perceive && e.sus > M.investigateAt && e.state !== 'investigate') this.go(e, 'investigate');
    // Close, it cannot see or hear you, but it smells something: it comes to find out.
    else if (awake && !perceive && !spill && e.sniffCd <= 0 && e.los && e.pathDist < e.S.scent && !e.blocked) { this.go(e, 'sniff'); e.linger = 0; e.target.set(p.pos.x, 0, p.pos.z); }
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
        e.yaw = angleLerp(e.yaw, Math.atan2(-(this.player.x - e.pos.x), -(this.player.z - e.pos.z)), Math.min(1, dt * 3));
        if (e.linger > M.sniffLinger + (e.id.charCodeAt(1) % 3) * 0.6) this.go(e, 'return');
      }
      return;
    }
    const patrolling = e.state === 'patrol' || e.state === 'return';
    const goal = patrolling ? goalV.set(cellX(e.route[e.leg][0]), 0, cellZ(e.route[e.leg][1])) : e.target;
    const speed = patrolling ? S.patrol : S[e.state];
    if (!this.walk(e, goal, speed, dt)) {
      // You are standing in its way and it has already smelled you: it turns round rather than wait for ever.
      if (patrolling && e.stuckT > 2.5 && e.route.length > 1) { e.leg = (e.leg + e.route.length - 1) % e.route.length; e.stuckT = 0; }
      return;
    }
    if (patrolling) {
      e.state = 'patrol';
      if (e.route.length > 1) e.leg = (e.leg + 1) % e.route.length;
      else e.yaw = angleLerp(e.yaw, e.home, Math.min(1, dt * 3));   // a sleeper settles back into its post
    } else if (e.state === 'investigate') this.go(e, 'search');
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
    if (e.state !== 'chase') {
      // Keep off you: slide round you if there is room, otherwise wait.
      const K = e.S.keepOff, px = e.pos.x - this.player.x, pz = e.pos.z - this.player.z, pd = Math.hypot(px, pz);
      if (pd < K && this.player.y < 4) {
        const nx = this.player.x + px / (pd || 1) * K, nz = this.player.z + pz / (pd || 1) * K;
        if (clearAt(nx, nz, 0.55)) { e.pos.x = nx; e.pos.z = nz; } else { e.pos.copy(prevV); e.stuckT += dt; return false; }
      }
    }
    const moved = Math.hypot(e.pos.x - prevV.x, e.pos.z - prevV.z);
    e.stuckT = moved < step * 0.2 ? e.stuckT + dt : 0;
    e.yaw = angleLerp(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
    e.stride += moved;
    return false;
  }

  cry(e) {
    if (e.kind === 'watcher') this.sound(e, (pan, vol, m) => this.audio.watcherShriek(pan, Math.max(vol, 0.25), m));
    else this.sound(e, (pan, vol, m) => this.audio.blindClick(pan, Math.max(vol, 0.25), true, m));
  }
  // Play from where it stands: panned by direction, quieter by floor distance, muffled without sight.
  // range: metres along the floor at which it fades out; close (0..1) is 1 right at your face.
  sound(e, play, range = 46) {
    const l = this.listener; if (!l) return;
    const dx = e.pos.x - l.pos.x, dz = e.pos.z - l.pos.z, d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d, vol = clamp(1 - e.pathDist / range, 0, 1) ** 1.5;
    if (vol > 0.01) play(pan, vol, !e.los, clamp(1 - (e.pathDist - 1) / 4, 0, 1));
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
      e.breathT = chase ? 0.8 : e.close ? 1.5 + Math.random() * 0.5 : 2.2 + Math.random() * 1.4;
      this.sound(e, e.kind === 'blind' ? (p, v, m, c) => A.blindBreath(p, v, m, c) : (p, v, m, c) => A.watcherBreath(p, v, m, c), TUNE.maze.breathDist);
    }
    if ((e.voiceT -= dt) > 0) return;
    if (e.close) {   // at your face: snorts, the jaw working, saliva
      e.voiceT = 0.9 + Math.random() * 1.1;
      this.sound(e, Math.random() < 0.65 ? (p, v, m) => A.sniff(p, v, m) : (p, v, m) => A.jaw(p, v, 'open', m), 10);
      return;
    }
    if (sniff) { e.voiceT = 2 + Math.random() * 2; this.sound(e, (p, v, m) => A.sniff(p, v * 0.7, m), 16); return; }
    if (e.kind === 'blind') {
      e.voiceT = chase ? 0.9 : 2.5 + Math.random() * 3.5;
      const roll = Math.random();
      this.sound(e, chase || roll < 0.7 ? (p, v, m) => A.blindClick(p, v, chase, m) : (p, v, m) => A.blindCreak(p, v, m));
    } else {
      e.voiceT = chase ? 2.5 : 5 + Math.random() * 4;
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
