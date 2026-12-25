// The rules of the maze, without a browser: node tests/rules.mjs (some seconds).
// Steps the real stalkers.js, maze.js, stones.js and playerOnFoot.js at 60 frames a second. The bodies
// (creatures.js) and the sound are stubs, so this proves what the beasts sense and do, not how it looks.
//   node tests/rules.mjs random 400 150 300   only the pass at random, long: 400 still spots for 150 s each
//                                             and 300 wild players (about a minute). Run it after any change to the senses.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
const bodies = `data:text/javascript,${encodeURIComponent(`import { Group } from '${three}';
const body = () => { const g = new Group(); g.userData = { drool: new Group(), pose() {} }; return g; };
export const stareBody = body, listenerBody = body, setXray = () => {};`)}`;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) =>
  s === 'three' ? { url: '${three}', shortCircuit: true } : s.endsWith('/creatures.js') ? { url: ${JSON.stringify(bodies)}, shortCircuit: true } : next(s, c);`)}`);
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(262144) : ['width', 'height'].includes(k) ? 64 : any()), apply: () => any(), set: () => true });
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }) };
globalThis.matchMedia = () => ({ matches: false });

const THREE = await import('three');
const M = await import('../src/maze.js');
const { TUNE } = await import('../src/tuning.js');
const { Stalkers } = await import('../src/stalkers.js');
const { Stones } = await import('../src/stones.js');
const { OnFoot } = await import('../src/playerOnFoot.js');

let failed = 0;
const assert = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const DT = 1 / 60, SPEED = { sneak: TUNE.maze.sneak, walk: TUNE.maze.walk, run: TUNE.maze.run };
const V = (c, r, dx = 0, dz = 0) => new THREE.Vector3(M.cellX(c) + dx, 0, M.cellZ(r) + dz);
const zone = { anchors: [], ropeOk: () => false, inMaze: () => true, walkable: (x, z) => M.clearAt(x, z, 0.5), groundAt: () => 0, collide: () => null, safeSpot() {}, fallen: () => '' };

// A stage with only the named creatures on it (none named: all of them). calls: every sound played.
function stage(...ids) {
  const calls = [], audio = new Proxy({}, { get: (t, k) => (...a) => { calls.push([k, ...a]); return t[k]; }, set: (t, k, v) => { t[k] = v; return true; } });
  const st = new Stalkers(new THREE.Group(), audio);
  if (ids.length) for (const e of st.list) e.off = !ids.includes(e.id);
  return Object.assign(st, { calls, by: (id) => st.list.find((e) => e.id === id) });
}
// Step for `secs` or until caught. act(t): what the player is just now ({ sound, lit, voice }); it may move `pos`.
function run(st, pos, secs, act = () => ({})) {
  for (let t = 0; t < secs; t += DT) {
    const p = { pos, lit: false, sound: 'still', voice: 0, niche: M.tileAtPos(pos.x, pos.z) === 'n', ...act(t) };
    const by = st.update(DT, p, { pos, yaw: 0 });
    if (by) return { by, t, why: by.why };
  }
  return { by: null, t: secs };
}
// Walks `pos` through cells at a pace; reports 'still' once there.
function walker(pos, cells, mode, delay = 0) {
  const pts = cells.map(([c, r]) => V(c, r));
  return (t) => {
    while (pts.length && Math.hypot(pts[0].x - pos.x, pts[0].z - pos.z) < 0.1) pts.shift();
    if (t < delay || !pts.length) return {};
    const dx = pts[0].x - pos.x, dz = pts[0].z - pos.z, d = Math.hypot(dx, dz), k = Math.min(1, SPEED[mode] * DT / d);
    pos.x += dx * k; pos.z += dz * k; return { sound: mode };
  };
}
const chase = (st, id, from, at) => { const e = st.by(id); e.pos.copy(from); e.sus = 1; st.go(e, 'chase', at); return e; };
// Rooms put into the maze move every row below the first galleries, so those rows are counted from the grid:
// DEEP is the top row of the last gallery (B3 starts its round there), LAST the last sleeper's door.
const home = (id) => M.ENEMIES.find((e) => e.id === id).route[0];
const DEEP = home('B3')[1], LAST = home('b4')[1];
// Every sound a stage has asked for since the last look, stamped with the time: [t, name, ...arguments].
const heard = (st, t, log) => { for (const c of st.calls.splice(0)) log.push([t, ...c]); };
const gaps = (times) => times.slice(1).map((t, i) => t - times[i]);


// ---- at random. The one rule that must never break: a still, silent, dark player is never taken, wherever he stands,
// whoever comes by and wherever stones land. And a player who moves, shines or speaks is taken for a cause that can be
// told. The same spots and players every time (a seeded draw); the beasts themselves never roll dice for what they do.
function atRandom(spots, secs, players) {
  let seed = 12345;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const reach = M.distanceField(M.START[0], M.START[1], (t) => !M.blocksBody(t), false), floor = [];   // where a player can stand: not in the cages
  for (let r = 0; r < M.ROWS; r++) for (let c = 0; c < M.COLS; c++) if (reach[M.idx(c, r)] < Infinity) floor.push([c, r]);
  const tile = (p) => M.tileAtPos(p.x, p.z);
  const spot = () => { for (;;) { const p = V(...floor[Math.floor(rnd() * floor.length)], (rnd() - 0.5) * 3.6, (rnd() - 0.5) * 3.6); if (M.clearAt(p.x, p.z, 0.5) && M.inMaze(p.z)) return p; } };
  // In a niche, in a wall, out of the grid, or a number that is none: a beast that has gone astray.
  const astray = (st) => st.list.filter((e) => !e.off && !e.dead && (tile(e.pos) === 'n' || M.blocksBody(tile(e.pos)) || !M.inMaze(e.pos.z) || !Number.isFinite(e.pos.x + e.pos.z + e.sus + e.voiceT + e.breathT))).length;
  const R = { taken: [], faces: 0, astray: 0, catches: 0, causes: {}, causeless: 0 };
  for (let k = 0; k < spots; k++) {
    const st = stage(), pos = spot(); let next = 3 + rnd() * 8;
    run(st, V(8, 2), rnd() * 40);   // their rounds are somewhere else every time
    const r = run(st, pos, secs, () => {
      if ((next -= DT) <= 0) { next = 4 + rnd() * 10; const a = rnd() * 6.283, d = rnd() * 20, q = new THREE.Vector3(pos.x + Math.cos(a) * d, 0, pos.z + Math.sin(a) * d); if (M.inMaze(q.z) && !M.blocksBody(tile(q))) st.hear(q, 'stone'); }
      if (st.list.some((e) => e.close)) R.faces += DT;
      R.astray += astray(st); return {};
    });
    if (r.by) R.taken.push(`by ${r.by.id} at ${M.colOf(pos.x)},${M.rowOf(pos.z)} after ${r.t.toFixed(0)} s`);
  }
  for (let k = 0; k < players; k++) {
    const st = stage(), pos = spot(); let cell = [M.colOf(pos.x), M.rowOf(pos.z)], goal = V(...cell), mode = 'walk', lit = false, rest = 0, voice = 0;
    for (let t = 0; t < 90; t += DT) {
      if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 0.1) {   // at a cell's middle: where next, and how
        const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => [cell[0] + dc, cell[1] + dr]).filter(([c, r]) => r >= 0 && !M.blocksBody(M.tileAt(c, r)));
        cell = open[Math.floor(rnd() * open.length)] || cell; goal = V(...cell);
        if (rnd() < 0.3) mode = ['sneak', 'walk', 'run'][Math.floor(rnd() * 3)];
        if (rnd() < 0.15) lit = !lit;
        if (rnd() < 0.1) rest = rnd() * 4;
        if (rnd() < 0.03) st.hear(pos, 'scan');
        if (rnd() < 0.08) st.hear(spot(), 'stone');
        voice = rnd() < 0.05 ? rnd() : 0;
      }
      let sound = 'still';
      if ((rest -= DT) <= 0) { const dx = goal.x - pos.x, dz = goal.z - pos.z, k = Math.min(1, SPEED[mode] * DT / (Math.hypot(dx, dz) || 1)); pos.x += dx * k; pos.z += dz * k; sound = mode; }
      const by = st.update(DT, { pos, lit, sound, voice, niche: tile(pos) === 'n' }, { pos, yaw: 0 });
      R.astray += astray(st);
      if (by) { R.catches++; R.causes[by.why] = (R.causes[by.why] || 0) + 1; if (!['light', 'sound', 'voice', 'touch'].includes(by.why)) R.causeless++; st.reset(TUNE.maze.grace, cell[1]); }
    }
  }
  return R;
}
const atRandomSays = (R, spots, secs, players) => [
  [!R.taken.length && R.faces > 5, `${spots} random spots, ${secs} s each, still, silent and dark, stones landing about: never taken (a face at yours ${R.faces.toFixed(0)} s in all) ${R.taken.join('; ')}`],
  [R.catches > players && !R.causeless && !R.astray, `${players} wild players (sneak, walk, run, light, voice, scan): taken ${R.catches} times, always for a cause that can be told (${Object.entries(R.causes).map(([k, n]) => `${k} ${n}`).join(', ')}); no beast in a niche, a wall or off the grid (${R.astray})`]];
if (process.argv[2] === 'random') {
  const [spots, secs, players] = [3, 4, 5].map((i, k) => +process.argv[i] || [400, 150, 300][k]);
  for (const [ok, text] of atRandomSays(atRandom(spots, secs, players), spots, secs, players)) assert(ok, text);
  process.exit(failed ? 1 : 0);
}

{ const bad = M.checkMaze(); assert(!bad.length, `the grid holds together ${bad.join('; ')}`); }
assert(M.STONES.some(([c, r]) => c === M.START[0] && r > M.START[1] && r < 6), 'the first stone lies on the straight way to the door');

// ---- a chase and the freeze
for (const d of [4, 8, 12, 15]) {
  const st = stage('B3'), pos = V(14, DEEP + 1), e = chase(st, 'B3', V(14, DEEP + 1, 0, -d), pos); let sniffed = false, near = 99, far = 0;
  const r = run(st, pos, 60, () => { if (e.state === 'sniff') sniffed = true; near = Math.min(near, e.d); if (sniffed) far = Math.max(far, e.d); return {}; });
  assert(!r.by && sniffed && far > 15, `chased from ${d} m, freeze: it runs up (${near.toFixed(1)} m), smells, leaves (${far.toFixed(0)} m)`);
}
{ const st = stage('B3'), pos = V(14, DEEP); chase(st, 'B3', V(14, DEEP + 7), pos); const r = run(st, pos, 12, () => ({ sound: 'walk' })); assert(r.by && r.why === 'sound', 'keep walking on the spot instead: caught, by the sound'); }
{ const st = stage('W1'), pos = V(6, 24), e = chase(st, 'W1', V(10, 24), pos); e.yaw = Math.PI / 2; const r = run(st, pos, 15, (t) => ({ lit: t < 0.4 })); assert(!r.by, 'a Watcher charging: torch out and still, it does not take you'); }

// ---- hopping is heard
{
  const trek = (hop) => {
    let chased = 0;
    for (let k = 0; k < 12; k++) {
      const st = stage('B2'), e = st.by('B2'); e.route = [[8, 24]]; e.pos.copy(V(8, 24)); e.sniffCd = 99;
      const f = new OnFoot(zone, new THREE.PerspectiveCamera(), false); f.onLand = () => st.hear(f.pos, 'land');
      const s = V(14, 24); f.place(s.x, 0, s.z, Math.PI / 2); f.torchOn = false;
      let press = false, next = k * 0.02;
      const input = { x: 0, y: 1, turn: 0, lookX: 0, lookY: 0, boost: true, crouch: false, rope: false, jumpHeld: false, consume: (a) => a === 'jump' && press };
      for (let t = 0; t < 5; t += DT) {
        press = hop && t >= next; if (press) next = t + 0.16 + (k % 4) * 0.03; input.jumpHeld = hop && t < next - 0.08;
        f.update(DT, t, input); st.update(DT, { pos: f.pos, lit: false, sound: f.sound, voice: 0 }, f);
        if (e.state === 'chase') { chased++; break; }
        if (e.d < 5) break;
      }
    }
    return chased;
  };
  const a = trek(false), b = trek(true);
  assert(a === 12 && b === 12, `running at a Listener starts a chase ${a}/12, hopping at it ${b}/12`);
}

// ---- the face
for (const id of ['B3', 'W2']) for (const [mode, want] of [['still', false], ['sneak', true], ['walk', true]]) {
  let caught = 0, came = 0, why = '';
  for (const c of [0, 0.7, -0.7]) {
    const st = stage(id), e = st.by(id), pos = V(14, DEEP + 4, c); e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon(id, pos);
    let since = 0; const go = walker(pos, [[14, DEEP + 1]], mode === 'still' ? 'sneak' : mode);
    const r = run(st, pos, 20, (t) => { if (e.close) { came = 1; since ||= t; } return mode !== 'still' && since && t > since + 1.2 ? go(t) : {}; });
    if (r.by) { caught++; why = r.why; }
  }
  assert(came && caught === (want ? 3 : 0), `${id} at your face, you ${mode === 'still' ? 'stand still' : mode + ' away'}: caught ${caught}/3 ${why}`);
}
{
  const st = stage('B3'), e = st.by('B3'), pos = V(14, DEEP + 4); e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon('B3', pos);
  let since = 0; const go = walker(pos, [[14, DEEP + 2]], 'sneak');
  const r = run(st, pos, 20, (t) => { if (e.close) since ||= t; return since && t < since + 0.7 ? go(t) : {}; });
  assert(!r.by, 'sneaking past as it comes, and stopping within 0.7 s: not caught');
}
{ const st = stage('B3'), e = st.by('B3'), pos = V(14, DEEP + 4); e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon('B3', pos); const r = run(st, pos, 20, () => ({ voice: e.close ? 0.4 : 0 })); assert(r.by && r.why === 'voice', `speaking at its face: ${r.why}`); }

for (const id of ['B3', 'W2']) {
  const st = stage(id), e = st.by(id), pos = V(14, DEEP + 4); e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon(id, pos);
  let since = 0; const go = walker(pos, [[14, DEEP], [2, DEEP], [2, DEEP + 7]], 'run');
  assert(!run(st, pos, 20, (t) => { if (e.close) since ||= t; return since && t > since + 1.2 ? go(t) : {}; }).by, `${id} at your face: running for your life still works`);
}

// ---- what gave you away
{ const st = stage('W1'), pos = V(7, 21), e = st.by('W1'); e.yaw = -Math.PI / 2; const r = run(st, pos, 10, () => ({ lit: true, sound: 'walk' })); assert(r.why === 'light', `lit in front of a Watcher: ${r.why}`); }
{ const st = stage('W1'), pos = V(9, 21), e = chase(st, 'W1', V(6, 21), pos); e.yaw = -Math.PI / 2; const r = run(st, pos, 5, () => ({ lit: e.d > 2.2, sound: 'walk' })); assert(r.why === 'light', `torch put out at the last moment: still ${r.why}`); }
{ const st = stage('W1'), pos = V(9, 21), e = st.by('W1'); e.yaw = -Math.PI / 2; const r = run(st, pos, 10, () => ({ sound: 'run' })); assert(r.why === 'sound', `running in the dark: ${r.why}`); }
{ const st = stage('W1'), pos = V(9, 21), e = st.by('W1'); st.go(e, 'search'); const r = run(st, pos, 3.9, walker(pos, [[7, 21], [6, 21]], 'walk')); assert(r.why === 'touch', `walking into one in the dark: ${r.why}`); }

// ---- a niche hides you, unless you are lit or loud
for (const dx of [-1.3, 0]) for (const [id, p, want] of [['W1', { lit: true }, true], ['B2', { sound: 'run' }, true], ['W1', {}, false], ['B2', {}, false]]) {
  const st = stage(id), pos = V(1, 23, dx); chase(st, id, V(2, 20), pos); const r = run(st, pos, 30, () => p);
  assert(!!r.by === want, `niche${dx ? ', at the back' : ''}: ${id}, ${p.lit ? 'lit' : p.sound || 'dark and still'}: ${r.by ? 'caught by the ' + r.why : 'safe'}`);
}

// ---- losing it: it runs on to where it lost you
{ const st = stage('W1'), pos = V(2, 24), e = chase(st, 'W1', V(6, 19), V(6, 24)); let fast = 0, last = e.pos.clone(); run(st, pos, 3, () => { if (e.state === 'investigate') fast = Math.max(fast, e.pos.distanceTo(last) / DT); last.copy(e.pos); return {}; }); assert(fast > 5.5, `a Watcher that lost you runs on (${fast.toFixed(1)} m/s)`); }

// ---- stones: a lure from close and from afar, one at your own feet, one over your shoulder
for (const id of ['B2', 'W1']) for (const d of [3, 5, 7, 12, 20]) {
  const st = stage(id), e = st.by(id), pos = V(2, 24); e.pos.copy(V(2, 24, d)); e.route = [[14, 24]]; e.yaw = Math.PI / 2;
  const at = V(2, 24, Math.min(d + 14, 46)); st.hear(at, 'stone'); let best = 99;
  const r = run(st, pos, 12, () => { best = Math.min(best, Math.hypot(e.pos.x - at.x, e.pos.z - at.z)); return {}; });
  assert(!r.by && best < 2, `${id} ${d} m from you follows the stone (${best.toFixed(1)} m from it)`);
}
for (const id of ['B2', 'W1', 'B3', 'W2']) for (const [c, r, dz] of [[14, 22, 0], [14, DEEP + 4, 0], [8, 24, 0]]) for (const off of [0, 4]) {
  const st = stage(id), e = st.by(id), pos = V(c, r); let beside = 0, long = 0;
  e.pos.copy(V(c, r, c === 8 ? 4 : 0, c === 8 ? 0 : -4)); e.route = [c === 8 ? [13, 24] : [14, r + 2]]; e.sniffCd = 14;
  st.hear(V(c, r, c === 8 ? -off : 0, c === 8 ? 0 : off), 'stone');
  const res = run(st, pos, 40, () => { beside = e.d < 4 ? beside + DT : 0; long = Math.max(long, beside); return {}; });
  if (res.by || long > 16) assert(false, `${id} at ${c},${r}, a stone ${off ? 'behind you' : 'at your feet'}: ${res.by ? 'caught' : `stays ${long.toFixed(0)} s`}`);
  else if (id === 'B2' && c === 14 && r === 22) assert(true, `a stone ${off ? 'just behind you' : 'at your own feet'}: it comes, searches, leaves (${long.toFixed(0)} s)`);
}
// Standing in the middle of its corridor: after it has met you it does not stay for ever.
for (const [id, c, r] of [['W1', 8, 24], ['W2', 4, DEEP + 4], ['B2', 14, 22], ['B3', 14, DEEP + 4], ['B3', 8, DEEP + 7]]) for (const off of [0, 0.3]) {
  if (M.tileAt(c, r) === '#') continue;
  const st = stage(id), e = st.by(id), pos = V(c, r, off, off); let met = 0, near = 0, stay = 0, long = 0;
  const res = run(st, pos, 240, () => { if (e.d < 4) met ||= DT; if (met) { met += DT; if (e.d < 8) { near += DT; stay += DT; } else stay = 0; long = Math.max(long, stay); } return {}; });
  assert(!res.by && near / met < 0.6 && long < 45, `${id}, still in the corridor at ${c},${r}: near ${(100 * near / met).toFixed(0)} % of the time, at most ${long.toFixed(0)} s in a row`);
}

// Still and dark on every corner of every round: whoever finds you in the way turns round, it does not stand in your face.
{
  let worst = 0, at = '', n = 0;
  for (const d of M.ENEMIES) if (d.route.length > 1) for (const [c, r] of d.route) for (const [dx, dz] of [[0, 0], [0.5, 0], [-0.5, 0.5]]) {
    if ('+~C'.includes(M.tileAt(c, r))) continue;   // the bridge rooms have their own check (bridge.mjs)
    const st = stage(d.id), e = st.by(d.id); let face = 0; n++;
    run(st, V(c, r, dx, dz), 150, () => { face = e.d < 2.2 ? face + DT : 0; if (face > worst) { worst = face; at = `${d.id} at ${c},${r}`; } return {}; });
  }
  assert(worst < 30, `still in the dark on a corner of its round (${n} places): the longest one stands in your face is ${worst.toFixed(0)} s${worst < 30 ? '' : ` (${at})`}`);
}

// You at the mouth of a niche, one squeezing past: it is never pushed in there.
{
  let inside = 0;
  for (const [id, c, r, side] of [['B2', 14, 23, 1], ['W1', 2, 23, -1]]) for (let k = 0; k < 8; k++) {
    const st = stage(id), e = st.by(id); e.route = [[c, 21], [c, 24]]; e.pos.copy(V(c, 21)); e.sniffCd = 99;
    run(st, V(c, 23, side * (k / 4 - 1), 0.4), 40, () => { if (M.tileAtPos(e.pos.x, e.pos.z) === 'n') inside++; return {}; });
  }
  assert(!inside, 'squeezing past you, it never steps into a niche');
}

// ---- the throw at each door: from the stones' own cells the sleeper goes the right way at many angles
for (const [c, r, id, yaw] of [[11, 15, 'b1', Math.PI / 2], [12, 15, 'b1', Math.PI / 2], [11, LAST - 1, 'b4', Math.PI / 2], [5, LAST - 1, 'b4', -Math.PI / 2]]) {
  assert(M.tileAt(c, r) === 'o', `a stone lies at ${c},${r}`); let works = 0;
  for (let deg = 0; deg <= 35; deg += 5) {
    const st = stage(id), e = st.by(id), stones = new Stones(new THREE.Group(), zone), pos = V(c, r), door = e.route[0];
    stones.onNoise = (p) => st.hear(p, 'stone'); stones.carried = 1; stones.throw(pos.clone().setY(1.5), yaw, deg * Math.PI / 180);
    const go = walker(pos, [[door[0], door[1] - 1], door, [door[0], door[1] + 1]], 'sneak', 2.5);
    const res = run(st, pos, 12, (t) => { stones.update(DT, null); return go(t); });
    if (!res.by && M.rowOf(pos.z) > door[1]) works++;
  }
  assert(works >= 3, `${id}: thrown from ${c},${r} the way is free at ${works} of 8 angles`);
}

// ---- a retry at every checkpoint, all of them awake
for (const [c, r] of M.CHECKPOINTS.filter(([, r]) => r > 6)) {
  const ahead = [[c, r]]; while (ahead.length < 6) { const n = M.stepToExit(...ahead.at(-1)); if (!n || M.tileAt(...n) === 'E' || M.ENEMIES.some((e) => e.route.length === 1 && e.route[0][1] - n[1] <= 1 && e.route[0][1] >= n[1])) break; ahead.push(n); }
  let still = 0, faces = 0;
  { const st = stage(), pos = V(c, r); st.reset(TUNE.maze.grace, r); still = run(st, pos, 60, () => { faces += st.list.some((e) => e.close) ? DT : 0; return {}; }).by; }
  assert(!still && !faces, `checkpoint ${c},${r}: 60 s still, nobody comes to smell you`);
  for (const mode of ['walk', 'sneak']) {
    const lost = [];
    for (const wait of [0, 1, 2, 3, 4, 6, 8, 10, 14, 20]) {
      const st = stage(), pos = V(c, r); st.reset(TUNE.maze.grace, r);
      const res = run(st, pos, wait + 6, walker(pos, ahead.slice(1, 5), mode, wait));
      if (res.by) lost.push(`${res.by.id} after ${wait} s`);
    }
    assert(!lost.length, `checkpoint ${c},${r}: ${mode} off, any pause: ${lost.join(', ') || 'free'}`);
  }
}
// The way through, all of them awake: sneak in the dark and freeze when one is near. Both lanes of the last
// gallery and the two of the first must be passable whenever you set out.
for (const [name, ways] of [['first gallery', [[[9, 17], [9, 18], [6, 18], [6, 24], [8, 24], [8, 25]], [[9, 17], [9, 18], [10, 18], [10, 24], [8, 24], [8, 25]]]],
  ['last gallery', [[[8, DEEP - 1], [8, DEEP], [14, DEEP], [14, DEEP + 7], [12, DEEP + 7], [12, DEEP + 8]], [[8, DEEP - 1], [8, DEEP], [2, DEEP], [2, DEEP + 7], [4, DEEP + 7], [4, DEEP + 8]]]]]) {
  let free = 0; const N = 5;
  for (const way of ways) for (let k = 0; k < N; k++) {
    const st = stage(), pos = V(...way[0]), go = walker(pos, way.slice(1), 'sneak'), goal = V(...way.at(-1)); st.reset(0, way[0][1]); run(st, V(8, 2), k * 13);
    const near = (e) => !e.off && e.los && e.pathDist < 7 && (!['patrol', 'return'].includes(e.state) || e.d < 4);
    const res = run(st, pos, 120, () => (pos.distanceTo(goal) < 0.2 || st.list.some(near) ? {} : go(0)));
    if (!res.by && pos.distanceTo(goal) < 0.3) free++;
  }
  assert(free === 2 * N, `${name}: sneaking, still when one is near: through ${free} of ${2 * N}`);
}
{ // the grace waits for you, but not for ever, and a stone thrown in it still lures
  const st = stage('B3'), pos = V(14, 14); st.reset(3); run(st, pos, 10); const a = st.grace; run(st, pos, 2, () => ({ sound: 'sneak' })); const b = st.grace;
  st.reset(3); run(st, pos, 15.5); assert(a === 3 && Math.abs(b - 1) < 0.05 && st.grace === 0, `grace waits for the first step (${a}, then ${b.toFixed(1)}), at most 12 s`);
  st.reset(3); st.hear(V(9, 15), 'stone'); assert(st.by('b1').state === 'investigate' && st.waiting > 0, 'a stone thrown during the grace is heard, and does not start the clock');
  st.hear(V(9, 14), 'land'); assert(st.waiting === 0, 'a jump does');
}

// ---- sleepers behind you, the dead, a new run
{
  const st = stage(), away = () => st.list.filter((e) => e.off || e.dead).map((e) => e.id).join();
  st.reset(3, 17); const a = away(); st.reset(3, LAST - 2); const b = away(); st.reset(3, LAST + 1); const c = away(); st.reset(3, 14); const d = away();
  assert(a === 'b1' && b === 'b1' && c === 'b1,b4' && d === '', `sleepers behind the checkpoint stay away (17: ${a}, ${LAST - 2}: ${b}, ${LAST + 1}: ${c}, 14: ${d || 'none'})`);
  const pos = V(8, 21), w = chase(st, 'W1', V(6, 21), pos); w.yaw = -Math.PI / 2; st.grace = 0; st.update(DT, { pos, lit: true, sound: 'still' }, { pos, yaw: 0 }); const hot = w.sees && st.chasing === w;
  st.kill('W1'); const cold = !w.sees && !w.hears && !w.spilt && w.sus === 0 && !st.chasing;
  st.hear(pos, 'stone'); assert(hot && cold && w.state === 'patrol' && st.summon('W1', pos) === null, 'killed while it sees you: no warning lives on, it hears and comes no more');
  st.reset(3, 17); const e = w.dead; st.reset(); assert(e && !away(), 'dead after a retry, everyone back in a new run');
}

// ---- sound: one shriek at the first scare, breaths never overlap
{
  const st = stage('w0'), pos = V(8, 8); run(st, V(8, DEEP + 4), 0.1); st.calls.length = 0; st.lunge('w0', pos);   // set down there in one step: the distance it knows is stale
  const n = (k) => st.calls.filter((c) => c[0] === k).length;
  assert(n('watcherShriek') === 1 && n('jaw') === 0, `the first scare: ${n('watcherShriek')} shriek`);
}
{ // walking in, the cage is on your right; the view turns to it, so its shriek is straight ahead. And it is the only one.
  const st = stage('w0'), pos = V(8, 8), log = []; run(st, pos, 0.1); st.calls.length = 0; st.lunge('w0', pos);
  run(st, pos, 5, (t) => { heard(st, t, log); return { lit: t < 0.3 || t > 1.5 }; });
  const cries = log.filter((c) => c[1] === 'watcherShriek');
  assert(cries.length === 1 && cries[0][2] === 0 && cries[0][3] === 1, `the first scare, torch flickering: ${cries.length} shriek, from ${cries[0]?.[2] === 0 ? 'straight ahead' : 'the side (' + cries[0]?.[2].toFixed(2) + ')'}`);
}
// ---- sound at your face: dry at the ear on either side of a cell line, one thing at a time, the jaw never twice
for (const id of ['B3', 'W2']) for (const len of [undefined, 1.6]) {
  const st = stage(id), e = st.by(id), pos = V(14, DEEP + 4), log = []; if (len) st.audio.sniff = len;
  e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon(id, pos);
  const r = run(st, pos, 240, (t) => { if (e.close) { e.linger = 0.5; e.t = 1; heard(st, t, log); } else st.calls.length = 0; return {}; });   // held at your face
  const face = log.filter((c) => c[1] === 'sniff' || (c[1] === 'jaw' && c[4] === 'open')).map((c) => ({ t: c[0], jaw: c[1] === 'jaw', close: c[1] === 'jaw' ? c[6] : c[5] }));
  const dry = face.filter((f) => f.close > 0.3).length, jaws = face.filter((f) => f.jaw).length, twice = face.filter((f, i) => i && f.jaw && face[i - 1].jaw).length;
  const early = face.filter((f, i) => i && f.t - face[i - 1].t < (face[i - 1].jaw ? 1 : len || 1) + 1 - 0.02).length;
  assert(!r.by && face.length > 40 && dry === face.length, `${id} at your face: ${dry} of ${face.length} snorts and jaw sounds are played dry at the ear`);
  assert(!early && Number.isFinite(e.voiceT), `${id}, a snort of ${len ? len + ' s' : 'unknown length'}: the next sound waits for the last one and a second more (${early} came early)`);
  if (len) assert(!twice && jaws > face.length * 0.18 && jaws < face.length * 0.47, `${id}: the jaw is one sound in three and never comes twice running (${jaws} of ${face.length}, ${twice} twice)`);
}
for (const id of ['B3', 'W2']) {
  const close = [1.5, 0, -1.5].map((dz) => {   // it stops in your own cell, or in the next one
    const st = stage(id), e = st.by(id), pos = V(14, DEEP + 4, 0, dz), log = [];
    e.route = [[14, DEEP + 7]]; e.pos.copy(V(14, DEEP + 6)); st.summon(id, pos);
    run(st, pos, 40, (t) => { if (e.close && e.linger > 1) { e.linger = 1.5; e.t = 1; heard(st, t, log); } else st.calls.length = 0; return {}; });   // settled, and held there
    return Math.min(...log.filter((c) => /Breath$/.test(c[1])).map((c) => c[5]));
  });
  assert(close.every((c) => c > 0.5 && Math.abs(c - close[0]) < 0.1), `${id} breathing at arm's length is as close whichever side of a cell line you stand (${close.map((c) => c.toFixed(2)).join(', ')})`);
}

// ---- wearing out: a shriek at most every six seconds, moans, snorts and clicks at the pace of the sound plan
{
  const st = stage('W1'), pos = V(9, 21), e = st.by('W1'), log = []; e.yaw = -Math.PI / 2;
  const r = run(st, pos, 14, (t) => { heard(st, t, log); if (e.d < 6) e.pos.copy(V(6, 21)); return { lit: t % 2.4 < 1.5 }; });   // the torch flicked off and on
  const cries = log.filter((c) => c[1] === 'watcherShriek').map((c) => c[0]), snaps = log.filter((c) => c[1] === 'jaw' && c[4] === 'snap').length;
  assert(!r.by && cries.length >= 2 && Math.min(...gaps(cries)) > 5.95 && snaps > cries.length, `a Watcher that finds your light again and again: ${cries.length} shrieks, ${Math.min(...gaps(cries)).toFixed(1)} s apart at least, ${snaps} snaps of the jaw`);
}
{
  const st = stage('W1'), pos = V(8, 25), log = []; run(st, pos, 150, (t) => { heard(st, t, log); return {}; });   // on the plate below its round: always in earshot
  const g = gaps(log.filter((c) => c[1] === 'watcherMoan').map((c) => c[0]));
  assert(g.length > 5 && Math.min(...g) > 8.95 && Math.max(...g) < 16.05, `a Watcher on its round moans every ${Math.min(...g).toFixed(0)} to ${Math.max(...g).toFixed(0)} s (${g.length + 1} moans)`);
}
{
  const st = stage('B3'), pos = V(14, DEEP + 1), e = st.by('B3'), log = []; e.pos.copy(V(14, DEEP + 4)); st.summon('B3', pos);
  run(st, pos, 80, (t) => { heard(st, t, log); e.t = 1; if (e.d < 8) e.pos.copy(V(14, DEEP + 4)); return {}; });   // kept on its way to you
  const g = gaps(log.filter((c) => c[1] === 'sniff').map((c) => c[0]));
  assert(g.length > 10 && Math.min(...g) > 2.95 && Math.max(...g) < 5.05, `coming to smell you, it snorts every ${Math.min(...g).toFixed(1)} to ${Math.max(...g).toFixed(1)} s`);
}
{
  const st = stage('B3'), pos = V(14, DEEP + 1), e = chase(st, 'B3', V(14, DEEP + 5), pos), log = [];
  run(st, pos, 40, (t) => { heard(st, t, log); if (e.d < 6) e.pos.copy(V(14, DEEP + 5)); return { sound: 'walk' }; });   // kept behind you
  const g = gaps(log.filter((c) => c[1] === 'blindClick' && c[4] === true).map((c) => c[0]));
  assert(e.state === 'chase' && g.length > 15 && Math.min(...g) > 0.88 && Math.max(...g) < 1.65 && Math.max(...g) > 1.2, `a Listener on your heels clicks every ${Math.min(...g).toFixed(1)} to ${Math.max(...g).toFixed(1)} s, not like a clock`);
}

for (const len of [undefined, 1.2]) {
  const st = stage('B3'), pos = V(14, DEEP + 4), starts = []; let now = 0; chase(st, 'B3', V(14, DEEP + 7), pos); if (len) st.audio.blindBreath = len;
  run(st, pos, 20, (t) => { now = t; while (st.calls.length) if (st.calls.pop()[0] === 'blindBreath') starts.push(now); if (st.by('B3').d < 2.6) st.by('B3').pos.copy(V(14, DEEP + 7)); return { sound: 'sneak' }; });
  const gap = Math.min(...starts.slice(1).map((t, i) => t - starts[i]));
  assert(starts.length > 3 && gap >= (len || 2.6) - 0.02, `breaths ${len ? 'of a given length' : 'of unknown length'} do not overlap (shortest gap ${gap.toFixed(1)} s)`);
}

for (const [ok, text] of atRandomSays(atRandom(16, 40, 8), 16, 40, 8)) assert(ok, text);

console.log(failed ? `${failed} failed` : 'all rules hold');
process.exit(failed ? 1 : 0);
