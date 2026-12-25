// The player's body, hands and saved run, without a browser: node tests/movement.mjs (some seconds).
// Steps the real playerOnFoot.js, hollow.js, stones.js, mazeRun.js and story.js at 20, 60 and 144 frames a second.
// The creatures' bodies and the sound are stubs. It proves where you can get and what the game answers, not how it looks.
import { register } from 'node:module';

const root = new URL('../', import.meta.url).href;
const bodies = `data:text/javascript,${encodeURIComponent(`import { Group } from '${root}vendor/three.module.js';
const body = () => { const g = new Group(); g.userData = { drool: new Group(), pose() {} }; return g; };
export const stareBody = body, listenerBody = body, setXray = () => {};
export const grabHand = () => { const g = new Group(); g.userData.clench = () => {}; return g; };`)}`;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => {
  const url = s === 'three' ? '${root}vendor/three.module.js' : s.startsWith('three/addons/') ? '${root}vendor/addons/' + s.slice(13) : s.endsWith('/creatures.js') ? ${JSON.stringify(bodies)} : null;
  return url ? { url, shortCircuit: true } : next(s, c); };`)}`);
const pixels = new Uint8ClampedArray(1 << 20);
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? pixels : ['width', 'height'].includes(k) ? 64 : any()), apply: () => any(), set: () => true });
const nodes = {}, node = (id) => (nodes[id] ||= { style: {}, textContent: '', classList: { set: new Set(), add(c) { this.set.add(c); }, contains(c) { return this.set.has(c); } } });
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }), getElementById: node, documentElement: { lang: 'en' } };
globalThis.matchMedia = () => ({ matches: false });
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const THREE = await import('three');
const M = await import('../src/maze.js');
const { settings } = await import('../src/settings.js');
const { EXIT_Y } = await import('../src/hollow.js');
const { OnFoot } = await import('../src/playerOnFoot.js');
const { Story, saveRun, loadRun, continueRun } = await import('../src/story.js');
const { HX, HALL_Z, CLIMB_Z, cellX, cellZ, rowOf } = M;

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };

// One game with the real story in it, everything around it a stub.
function game() {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 4000), said = [], radio = [], sounds = [];
  const surface = { anchors: [], groundAt: () => 0, walkable: () => true, collide: () => null, safeSpot() {}, fallen: () => '', openDoor() { this.door = true; }, terrainHeight: () => 0, wallFactor: () => 0,
    relic: { pos: new THREE.Vector3(0, 0, -1085), taken: false }, takeRelic() { this.relic.taken = true; }, takeHidden(h) { h.taken = true; }, gates: [], crystals: [], deck: { x: 0, y: 0, minZ: 0 },
    hiddens: [0, 1, 2, 3].map((id) => ({ id, kind: 'beacon', taken: false, revealed: false })) };
  const foot = new OnFoot(surface, camera, false);
  const skiff = { pos: new THREE.Vector3(0, 2, -900), vel: new THREE.Vector3(), ignition: 0, occupied: true, speed: 0, flow: 0, group: { userData: { switches: [0, 1, 2].map(() => ({ userData: {} })), cockpit: {}, spine: {} } } };
  const hud = { queue: [], radioT: 0, fired: new Set(), text: '', big: false, say(k) { if (!this.fired.has(k)) { this.fired.add(k); said.push(k); } }, radio(w, sv, en) { radio.push(en); }, toast(t) { this.last = t; }, warn(t) { this.warned = t; }, prompt(t, big) { this.text = t; this.big = big; }, objective(t) { this.goal = t; }, threat() {} };
  const audio = new Proxy({}, { get: (t, k) => (...a) => { sounds.push([k, ...a]); } });
  const G = { phase: 'cockpit', cam: 'cockpit', mode: 'solo', chapter: 1, time: 0, startTime: 0, gates: 0, beacons: 0, won: false };
  const story = new Story({ G, scene: new THREE.Scene(), world: surface, foot, skiff, hud, audio, mobile: false });
  return { G, story, foot, skiff, hud, world: surface, camera, said, radio, sounds, maze: story.maze };
}
const keys = (o = {}) => ({ x: 0, y: 0, turn: 0, lookX: 0, lookY: 0, boost: false, crouch: false, rope: false, jumpHeld: false, tap: false, consume(k) { const hit = k === 'jump' && this.tap; if (hit) this.tap = false; return hit; }, ...o });

const g = game(), { foot, story, maze, hud } = g, zone = story.hollow;
foot.zone = zone; foot.active = true;
let clock = 0;
const step = (dt, i) => { clock += dt; foot.update(dt, clock, i); };
const outside = (p) => Math.abs(p.x - HX) > 34 || p.y > 66 || p.z > 9 || p.z < CLIMB_Z - 66;
const V = (c, r) => [cellX(c), 0, cellZ(r)];

// ---- the swing cave: hold forward and the rope, let go anywhere on the way up. No wall is ever crossed.
{
  let bad = [], reached = 0, runs = 0;
  for (const fps of [20, 60, 144]) for (const past of [0, 3, 6, 10, 99]) for (const side of [-0.5, 0, 0.5]) for (const jump of [false, true]) {
    foot.place(HX, 30, -4, side * 0.6); runs++;
    const i = keys({ y: 1, x: side }); let gone = false;
    for (let t = 0; t < 30 && !gone; t += 1 / fps) {
      const a = foot.rope?.anchor;
      i.rope = !(a && foot.vel.y > 1 && foot.pos.z < a.z - past); i.jumpHeld = jump && t % 1 > 0.5;
      step(1 / fps, i); const p = foot.pos;
      if (outside(p) || (p.z < cellZ(6) + 1.9 && p.y > 5)) { bad.push([fps, past, side, jump, p.x - HX, p.y, p.z].map((v) => +(+v).toFixed(1)).join('/')); break; }
      if (p.z < HALL_Z && p.y < 1) { reached++; gone = true; }
    }
  }
  assert(!bad.length, `swinging never carries you over the tall wall (${runs} runs) ${bad.slice(0, 3).join('  ')}`);
  assert(reached > runs / 4, `and the maze is reached by swinging (${reached} of ${runs})`);
}

// ---- the climb
{
  let bad = [], tops = 0, runs = 0, best = 0;
  for (const fps of [20, 60, 144]) for (const z0 of [-4, -12, -20]) for (const yaw of [0, 0.4, 2.6, Math.PI]) for (const cut of [0.6, 1.4, 3, 99]) {
    foot.place(HX, 0, CLIMB_Z + z0, yaw); runs++;
    const i = keys({ y: 1 }); let held = 0;
    for (let t = 0; t < 14; t += 1 / fps) {
      held = foot.rope ? held + 1 / fps : 0; i.rope = held < cut; i.jumpHeld = held > 0.1;
      step(1 / fps, i); const p = foot.pos;
      if (p.z > CLIMB_Z - 0.4 && p.y > 5) { bad.push([fps, z0, yaw, cut, p.y, p.z].map((v) => +v.toFixed(1)).join('/')); break; }
      if (outside(p)) { bad.push(`out ${p.y.toFixed(1)}/${p.z.toFixed(1)}`); break; }
      best = Math.max(best, p.y);
    }
  }
  assert(!bad.length, `climbing never takes you back over the face above the exit, or out through the roof (${runs} runs, highest ${best.toFixed(0)} m) ${bad.slice(0, 3).join('  ')}`);
  // One sane climb, as a player does it: look at the hook, hold the rope and jump, let go above the ledge.
  for (const fps of [20, 60, 144]) {
    foot.place(HX, 0, CLIMB_Z - 40, 0); let t = 0;
    for (const [top, yaw] of [[12, 0], [24, Math.PI], [EXIT_Y, 0]]) {
      foot.yaw = yaw; const i = keys({ y: 0.4 });
      for (let k = 0; k < 9 && !(foot.grounded && foot.pos.y > top - 0.2); k += 1 / fps, t += 1 / fps) {
        i.rope = foot.pos.y < top + 1.2 && !foot.spent; i.jumpHeld = foot.rope && k > 0.3; i.y = foot.rope ? 0 : 1; step(1 / fps, i);
      }
      step(1 / fps, keys());
      // walk to the side of the ledge the next hook is over
      foot.yaw = yaw + Math.PI; for (let k = 0; k < 2.2 && top < EXIT_Y; k += 1 / fps) { const edge = zone.groundAt(foot.pos.x - Math.sin(foot.yaw) * 1.2, foot.pos.z - Math.cos(foot.yaw) * 1.2, foot.pos.y) < top - 0.5; step(1 / fps, keys({ y: edge ? 0 : 0.5 })); }
    }
    if (foot.pos.y >= EXIT_Y - 0.1) tops++;
  }
  assert(tops === 3, `hook by hook you reach the daylight (${tops} of 3 frame rates, last at ${foot.pos.y.toFixed(1)} m)`);
}
{
  foot.place(HX, 0, CLIMB_Z - 46, 0); const i = keys({ rope: true, jumpHeld: false }); let let_go = 0, up = 0, again = false;
  for (let t = 0; t < 6; t += 1 / 60) { i.jumpHeld = t > 0.2; const had = !!foot.rope; step(1 / 60, i); if (had && !foot.rope && !let_go) { let_go = t; up = foot.vel.y; } if (let_go && foot.rope && !foot.grounded && foot.spent) again = true; if (let_go && foot.grounded) break; }
  assert(let_go && up <= 4 && !again, `reeled all the way up, the rope lets go once and does not fling you (${up.toFixed(1)} m/s)`);
  const near = (y) => { foot.place(HX, y, CLIMB_Z - 26, 0); foot.pitch = 0.8; const seen = []; for (const yaw of [0, 1.5, Math.PI, 4.5]) { foot.yaw = yaw; foot.aim = null; const a = foot.findAnchor(); if (a) seen.push(a.y); } return seen; };
  assert(near(0).every((y) => y === 27) && near(12).includes(39) && !near(12).includes(51), 'from below only the hook over the next ledge is offered');
}

// ---- walls and floors
{
  let fell = 0;
  for (const x of [28.5, -28.5, 25, -25]) { foot.place(HX + x, 0, HALL_Z - 3, Math.PI); for (let k = 0; k < 400; k++) { step(1 / 60, keys({ y: 1 })); if (foot.fell || foot.pos.y < -1) fell++; } }
  assert(!fell, 'walking back out of the landing beside the cave does not drop you behind its walls');
  foot.place(...V(8, 10), -Math.PI / 2); for (let k = 0; k < 100; k++) step(1 / 60, keys({ y: 1 }));
  let kept = 0;
  for (const p of [0, 0.3, -0.3, -0.6, -0.9]) {
    foot.pitch = p; step(1 / 60, keys()); g.camera.updateMatrixWorld(); maze.stones.carried = 1; maze.stones.flying.length = 0;
    const n = maze.stones.pickups.length; maze.throwStone(g.camera); for (let k = 0; k < 400; k++) maze.stones.update(1 / 60, null);
    if (maze.stones.pickups.length === n + 1 && !M.blocksBody(M.tileAtPos(maze.stones.pickups.at(-1).mesh.position.x, maze.stones.pickups.at(-1).mesh.position.z))) kept++;
  }
  assert(kept === 5, `a stone thrown with your nose to the wall stays on this side of it (${kept} of 5)`);
  maze.throws = 0;
}

// ---- what is heard of you
{
  const run = (o, secs = 1.5, mash = false) => { foot.place(...V(8, 24), Math.PI / 2); const heard = {}, i = keys(o); for (let k = 0; k < secs * 60; k++) { if (mash && k % 12 === 0) i.tap = true; step(1 / 60, i); if (k > 20) heard[foot.sound] = (heard[foot.sound] || 0) + 1; } return heard; };
  const top = (h) => Object.entries(h).sort((a, b) => b[1] - a[1])[0][0];
  assert(top(run({ y: 1 })) === 'walk' && top(run({ y: 1, boost: true })) === 'run' && top(run({ y: 1, crouch: true })) === 'sneak' && top(run({})) === 'still', 'still, sneak, walk and run are heard as what they are');
  assert(top(run({ y: 1, boost: true }, 1.5, true)) === 'run', 'hopping at a run is as loud as running');
  assert(top(run({ y: 0.25 })) === 'sneak' && top(run({ y: 0.12 })) === 'sneak', 'a creep on the stick is a sneak, never silence');
  const steps = []; foot.onStep = (hard, mode) => steps.push(mode); run({ y: 1 }); run({ y: 1, crouch: true }); run({ y: 1, boost: true }); foot.onStep = null;
  assert(steps.includes('walk') && steps.includes('sneak') && steps.includes('run'), 'each pace has its own footstep');
}
{
  foot.enter(...[0, 2].map((k) => V(8, 24)[k]), 0); const light = foot.light, n = light.visible; foot.leave();
  assert(n && light.visible && foot.dim.visible && light.intensity === 0, 'stepping out and in never hides a light, only turns it down');
  foot.enter(...[0, 2].map((k) => V(8, 24)[k]), 0);
}

// ---- the story of one run, driven like a player
const play = (secs, i = keys(), fps = 30) => { for (let t = 0; t < secs; t += 1 / fps) { g.G.time += 1 / fps; foot.update(1 / fps, g.G.time, i); foot.camera.updateMatrixWorld(); story.update(1 / fps); } };
{
  g.G.phase = 'foot'; g.G.cam = 'foot'; story.enterHollow(); const far = g.camera.far;
  assert(far === 600 && loadRun()?.chapter === 2 && loadRun().cp === null, 'down in the Hollow: a short view, and the run is saved');
  foot.place(...V(8, 0), 0); play(0.3);
  assert(maze.entered && g.said.includes('entrance') && !maze.scared, 'the dread starts when you land, before the bars');
  const [c, r] = M.STONES.find(([, r]) => r < 6); foot.place(cellX(c), 0, cellZ(r) + 1, 0); play(0.2);
  assert(/Press <b>E<\/b>/.test(hud.text) && hud.big, 'a stone in reach: a big line says which key');
  assert(maze.stones.mark.visible, 'and a mark floats over it');
  assert(maze.pickUp(), 'picked up'); play(0.4);
  assert(/left click<\/b> or <b>G<\/b> to aim, let go to throw/.test(hud.text) && foot.hands.left.visible, 'in the hand, and the line says how to throw');
  maze.aiming = true; play(0.3); assert(maze.stones.arc.visible && maze.stones.ring.visible, 'aiming shows the arc and a ring where it lands');
  maze.aiming = false; maze.throwStone(g.camera); play(0.1); assert(maze.throws === 1 && foot.hands.flick > 0, 'the hand flicks');
  play(2); maze.aiming = true; play(0.1); maze.aiming = false; assert(/No stone in your hand/.test(hud.last), 'throwing with an empty hand gets an answer');
  maze.stones.carried = 1; play(0.2); assert(/to throw/.test(hud.text), 'a stone given back after a catch: the line is there again');
  maze.throwStone(g.camera); maze.stones.carried = 1; play(0.2); assert(!/to throw/.test(hud.text), 'thrown twice: the line is gone');
}
{
  foot.place(...V(8, 7), 0); const i = keys({ y: 1, boost: true }); let t = 0; for (; t < 2 && !maze.scared; t += 1 / 30) play(0.03, i);
  const z0 = foot.pos.z; assert(maze.scared && rowOf(z0) === 8, 'the first scare on row 8');
  play(0.6, i); assert(foot.held && foot.pos.x > HX + 1 && foot.pos.z > z0 - 1.5, `it drags you to the bars, and you cannot run off (${(foot.pos.x - HX).toFixed(1)} m)`);
  play(0.6, i); assert(!foot.held && foot.pos.z < z0 - 1.5, 'then it lets go');
}
{
  foot.place(...V(8, 9), 0); play(0.2); assert(maze.cp.join() === '8,9' && loadRun().cp.join() === '8,9', 'a checkpoint saves');
  foot.place(...V(9, 17), 0); play(0.2); foot.place(...V(8, 9), 0); play(0.2); assert(maze.cp.join() === '9,17', 'an old checkpoint does not take you back');
  const b1 = maze.stalkers.list.find((e) => e.id === 'b1'), W1 = maze.stalkers.list.find((e) => e.id === 'W1'); maze.throws = 0;
  maze.catchShot(b1); assert(/Throw a stone past the door/.test(maze.verdict(b1)), 'taken by the sleeper: told to throw, not to be quieter');
  W1.why = 'light'; maze.catchShot(W1); assert(/saw your light/.test(maze.verdict(W1)), 'taken by its eyes: told so');
  W1.why = 'touch'; assert(/too close/.test(maze.verdict(W1)), 'walked into it: told so');
  maze.catchShot(W1); assert(/It circles/.test(maze.verdict(W1)), 'twice by the same one: help against that one');
  maze.stones.carried = 0; story.respawnAfter(W1); play(1.5); assert(/lights the torch/.test(hud.text) && maze.stones.carried === 1, 'after the retry: how to light the torch, and a stone in the hand');
}
{
  const at = (c, r) => { foot.place(...V(c, r), 0); maze.gate = 0; while (maze.gate < M.GATES.length && r > M.GATES[maze.gate][1]) maze.gate++; return maze.goal().key; };
  assert(at(8, 30) === 'deep' && at(4, 35) === 'lure' && at(8, 38) === 'wind' && maze.hint('wind') === null, 'the help fits the place: the halls, the last door, the way out');
  assert(at(8, 37) === 'wind', 'past the last sleeper it no longer talks about him'); maze.cp = [8, 25]; at(8, 38); maze.respawn();
  play(0.1); assert(maze.goal().key === 'galleries', 'caught beyond the last door: the objective goes back with you'); maze.cp = [9, 17];
  maze.hints = {}; assert(maze.hint('sleeper') && maze.hint('sleeper') && !maze.hint('sleeper'), 'no hint more than twice');
}

{
  const loud = (name) => g.sounds.filter(([k]) => k === name).length; g.sounds.length = 0;
  foot.place(...V(8, 38), Math.PI); maze.parting = false; play(0.2); foot.place(HX, 0, CLIMB_Z - 4, 0); play(0.2);
  assert(loud('watcherMoan') === 1, 'run straight out past the last door: the parting call still comes');
  foot.place(...V(8, 24), 0); g.sounds.length = 0; const i = keys({ jumpHeld: true, tap: true }); play(1.5, i);
  assert(g.sounds.some(([k, hard, mode]) => k === 'footstep' && hard && mode === 'run'), 'a landing the Blind hear is heard by you too');
  const [c, r] = [12, 15], S = maze.stones; assert(S.nearest({ x: cellX(c), y: 0, z: cellZ(r + 2) }, 10) && !S.nearest({ x: cellX(c), y: 0, z: cellZ(r + 2) }, 10, true), 'no mark and no lesson for a stone behind a wall');
}

// ---- save and continue
{
  g.G.beacons = 2; story.caughtCount = 3; g.G.time = 500; g.G.startTime = 100; saveRun(story);
  const n = game(); assert(continueRun(n.story), 'a saved run can be continued');
  const p = n.foot.pos;
  assert(n.G.chapter === 2 && n.G.phase === 'foot' && rowOf(p.z) === 17 && n.foot.torchOn && n.maze.scared && n.maze.stones.carried === 1, `at the same checkpoint, torch lit, a stone in hand (row ${rowOf(p.z)})`);
  assert(n.skiff.ignition === 3 && !n.skiff.occupied && n.world.relic.taken && n.world.door && n.G.beacons === 2 && n.story.caughtCount === 3 && Math.round(n.G.time - n.G.startTime) === 400, 'with the skiff awake, the shard, the beacons, the count and the clock');
  n.story.enterSky(); assert(loadRun().chapter === 3 && n.camera.far === 4000, 'under the open sky it saves again');
  const m = game(); continueRun(m.story); assert(m.G.chapter === 3 && m.story.goal().key === 'call', 'and continues there');
  m.story.finish(); assert(loadRun() === null && m.radio.length === 4 && !node('endcard').classList.contains('show'), 'the end: voices first, and nothing left to continue');
  m.story.update(0.05); assert(node('endcard').classList.contains('show'), 'then the card');
  store.set('aetheris-run', JSON.stringify({ v: 1, rows: M.ROWS + 10, chapter: 2, cp: [8, 25] })); assert(loadRun() === null, 'a run saved in a differently built maze is not continued');
  for (const bad of ['', '{', '{"v":2,"chapter":2}', '{"v":1,"chapter":9}', '{"v":1,"chapter":2,"cp":[1,1]}', '[]', 'null']) { store.set('aetheris-run', bad); if (loadRun() !== null) assert(false, `a broken save is ignored: ${bad}`); }
  const c = game(); c.G.mode = 'coop'; store.clear(); c.story.enterHollow(); assert(loadRun() === null, 'with friends nothing is saved');
}
{
  settings.set('calm', true); foot.place(...V(8, 24), 0); let bob = 0; const i = keys({ y: 1 });
  for (let k = 0; k < 90; k++) { step(1 / 60, i); if (k > 40) bob = Math.max(bob, Math.abs(foot.camera.position.y - foot.pos.y - foot.eye)); }
  assert(bob < 0.002, 'calm, chosen in play: no head bob'); settings.set('calm', false);
}

console.log(failed ? `\n${failed} FAILED` : '\nall good');
process.exit(failed ? 1 : 0);
