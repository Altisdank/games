// The rules of the maze, without a browser: node tests/rules.mjs (some seconds).
// Steps the real stalkers.js, maze.js, stones.js and playerOnFoot.js at 60 frames a second. The bodies
// (creatures.js) and the sound are stubs, so this proves what the beasts sense and do, not how it looks.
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

{ const bad = M.checkMaze(); assert(!bad.length, `the grid holds together ${bad.join('; ')}`); }
assert(M.STONES.some(([c, r]) => c === M.START[0] && r > M.START[1] && r < 6), 'the first stone lies on the straight way to the door');

// ---- a chase and the freeze
for (const d of [4, 8, 12, 15]) {
  const st = stage('B3'), pos = V(14, 27), e = chase(st, 'B3', V(14, 27, 0, -d), pos); let sniffed = false, near = 99, far = 0;
  const r = run(st, pos, 60, () => { if (e.state === 'sniff') sniffed = true; near = Math.min(near, e.d); if (sniffed) far = Math.max(far, e.d); return {}; });
  assert(!r.by && sniffed && far > 15, `chased from ${d} m, freeze: it runs up (${near.toFixed(1)} m), smells, leaves (${far.toFixed(0)} m)`);
}
{ const st = stage('B3'), pos = V(14, 26); chase(st, 'B3', V(14, 33), pos); const r = run(st, pos, 12, () => ({ sound: 'walk' })); assert(r.by && r.why === 'sound', 'keep walking on the spot instead: caught, by the sound'); }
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
    const st = stage(id), e = st.by(id), pos = V(14, 30, c); e.route = [[14, 33]]; e.pos.copy(V(14, 32)); st.summon(id, pos);
    let since = 0; const go = walker(pos, [[14, 27]], mode === 'still' ? 'sneak' : mode);
    const r = run(st, pos, 20, (t) => { if (e.close) { came = 1; since ||= t; } return mode !== 'still' && since && t > since + 1.2 ? go(t) : {}; });
    if (r.by) { caught++; why = r.why; }
  }
  assert(came && caught === (want ? 3 : 0), `${id} at your face, you ${mode === 'still' ? 'stand still' : mode + ' away'}: caught ${caught}/3 ${why}`);
}
{
  const st = stage('B3'), e = st.by('B3'), pos = V(14, 30); e.route = [[14, 33]]; e.pos.copy(V(14, 32)); st.summon('B3', pos);
  let since = 0; const go = walker(pos, [[14, 28]], 'sneak');
  const r = run(st, pos, 20, (t) => { if (e.close) since ||= t; return since && t < since + 0.7 ? go(t) : {}; });
  assert(!r.by, 'sneaking past as it comes, and stopping within 0.7 s: not caught');
}
{ const st = stage('B3'), e = st.by('B3'), pos = V(14, 30); e.route = [[14, 33]]; e.pos.copy(V(14, 32)); st.summon('B3', pos); const r = run(st, pos, 20, () => ({ voice: e.close ? 0.4 : 0 })); assert(r.by && r.why === 'voice', `speaking at its face: ${r.why}`); }

for (const id of ['B3', 'W2']) {
  const st = stage(id), e = st.by(id), pos = V(14, 30); e.route = [[14, 33]]; e.pos.copy(V(14, 32)); st.summon(id, pos);
  let since = 0; const go = walker(pos, [[14, 26], [2, 26], [2, 33]], 'run');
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
for (const id of ['B2', 'W1', 'B3', 'W2']) for (const [c, r, dz] of [[14, 22, 0], [14, 30, 0], [8, 24, 0]]) for (const off of [0, 4]) {
  const st = stage(id), e = st.by(id), pos = V(c, r); let beside = 0, long = 0;
  e.pos.copy(V(c, r, c === 8 ? 4 : 0, c === 8 ? 0 : -4)); e.route = [c === 8 ? [13, 24] : [14, r + 2]]; e.sniffCd = 14;
  st.hear(V(c, r, c === 8 ? -off : 0, c === 8 ? 0 : off), 'stone');
  const res = run(st, pos, 40, () => { beside = e.d < 4 ? beside + DT : 0; long = Math.max(long, beside); return {}; });
  if (res.by || long > 16) assert(false, `${id} at ${c},${r}, a stone ${off ? 'behind you' : 'at your feet'}: ${res.by ? 'caught' : `stays ${long.toFixed(0)} s`}`);
  else if (id === 'B2' && c === 14 && r === 22) assert(true, `a stone ${off ? 'just behind you' : 'at your own feet'}: it comes, searches, leaves (${long.toFixed(0)} s)`);
}
// Standing in the middle of its corridor: after it has met you it does not stay for ever.
for (const [id, c, r] of [['W1', 8, 24], ['W2', 4, 30], ['B2', 14, 22], ['B3', 14, 30], ['B3', 8, 33]]) for (const off of [0, 0.3]) {
  if (M.tileAt(c, r) === '#') continue;
  const st = stage(id), e = st.by(id), pos = V(c, r, off, off); let met = 0, near = 0, stay = 0, long = 0;
  const res = run(st, pos, 240, () => { if (e.d < 4) met ||= DT; if (met) { met += DT; if (e.d < 8) { near += DT; stay += DT; } else stay = 0; long = Math.max(long, stay); } return {}; });
  assert(!res.by && near / met < 0.6 && long < 45, `${id}, still in the corridor at ${c},${r}: near ${(100 * near / met).toFixed(0)} % of the time, at most ${long.toFixed(0)} s in a row`);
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
for (const [c, r, id, yaw] of [[11, 15, 'b1', Math.PI / 2], [12, 15, 'b1', Math.PI / 2], [11, 35, 'b4', Math.PI / 2], [5, 35, 'b4', -Math.PI / 2]]) {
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
  ['last gallery', [[[8, 25], [8, 26], [14, 26], [14, 33], [12, 33], [12, 34]], [[8, 25], [8, 26], [2, 26], [2, 33], [4, 33], [4, 34]]]]]) {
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
  st.reset(3, 17); const a = away(); st.reset(3, 34); const b = away(); st.reset(3, 37); const c = away(); st.reset(3, 14); const d = away();
  assert(a === 'b1' && b === 'b1' && c === 'b1,b4' && d === '', `sleepers behind the checkpoint stay away (17: ${a}, 34: ${b}, 37: ${c}, 14: ${d || 'none'})`);
  const pos = V(8, 21), w = chase(st, 'W1', V(6, 21), pos); w.yaw = -Math.PI / 2; st.grace = 0; st.update(DT, { pos, lit: true, sound: 'still' }, { pos, yaw: 0 }); const hot = w.sees && st.chasing === w;
  st.kill('W1'); const cold = !w.sees && !w.hears && !w.spilt && w.sus === 0 && !st.chasing;
  st.hear(pos, 'stone'); assert(hot && cold && w.state === 'patrol' && st.summon('W1', pos) === null, 'killed while it sees you: no warning lives on, it hears and comes no more');
  st.reset(3, 17); const e = w.dead; st.reset(); assert(e && !away(), 'dead after a retry, everyone back in a new run');
}

// ---- sound: one shriek at the first scare, breaths never overlap
{
  const st = stage('w0'), pos = V(8, 8); run(st, V(8, 30), 0.1); st.calls.length = 0; st.lunge('w0', pos);   // set down there in one step: the distance it knows is stale
  const n = (k) => st.calls.filter((c) => c[0] === k).length;
  assert(n('watcherShriek') === 1 && n('jaw') === 0, `the first scare: ${n('watcherShriek')} shriek`);
}
for (const len of [undefined, 1.2]) {
  const st = stage('B3'), pos = V(14, 30), starts = []; let now = 0; chase(st, 'B3', V(14, 33), pos); if (len) st.audio.blindBreath = len;
  run(st, pos, 20, (t) => { now = t; while (st.calls.length) if (st.calls.pop()[0] === 'blindBreath') starts.push(now); if (st.by('B3').d < 2.6) st.by('B3').pos.copy(V(14, 33)); return { sound: 'sneak' }; });
  const gap = Math.min(...starts.slice(1).map((t, i) => t - starts[i]));
  assert(starts.length > 3 && gap >= (len || 2.6) - 0.02, `breaths ${len ? 'of a given length' : 'of unknown length'} do not overlap (shortest gap ${gap.toFixed(1)} s)`);
}

console.log(failed ? `${failed} failed` : 'all rules hold');
process.exit(failed ? 1 : 0);
