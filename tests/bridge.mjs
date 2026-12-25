// The bridge rooms (design/bridge.md), without a browser: node tests/bridge.mjs (some seconds).
// Steps the real maze.js, hollow.js, playerOnFoot.js, stones.js, stalkers.js and mazeRun.js. The creatures' bodies
// and the sound are stubs. It proves the rules of the rooms (where you can stand, where you fall and come back,
// what a stone over the edge does, the lure, the fall and the fury), not how any of it looks or sounds.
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
const { TUNE } = await import('../src/tuning.js');
const { buildHollow } = await import('../src/hollow.js');
const { OnFoot } = await import('../src/playerOnFoot.js');
const { Stones } = await import('../src/stones.js');
const { cellX, cellZ, colOf, rowOf, tileAt, tileAtPos, PITS, ROOMS } = M;

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
const keys = (o = {}) => ({ x: 0, y: 0, turn: 0, lookX: 0, lookY: 0, boost: false, crouch: false, rope: false, jumpHeld: false, tap: false, consume(k) { const hit = k === 'jump' && this.tap; if (hit) this.tap = false; return hit; }, ...o });
const tile = (p) => tileAtPos(p.x, p.z);

// ---- the grid
{
  check(M.checkMaze().length === 0, `the maze passes its design checks ${M.checkMaze().join('; ')}`);
  check(PITS.length === 2 && ROOMS.length === 2, `two bridge rooms (pits at rows ${PITS.map((p) => `${p.r0}-${p.r1}`).join(', ')})`);
  const route = []; for (let at = M.START; at; at = M.stepToExit(...at)) route.push(at);
  const last = route[route.length - 1], planks = route.filter(([c, r]) => tileAt(c, r) === '+').length;
  check(last[0] === M.EXIT[0] && last[1] === M.EXIT[1] + 1 && !route.some(([c, r]) => tileAt(c, r) === '~') && planks > 0, `the way out is drawn over ${planks} bridge cells and never over a drop`);
  check(M.ENEMIES.every((e) => e.route.every(([c, r]) => M.enemyOk(tileAt(c, r)))) && !M.enemyOk('~') && M.enemyOk('+'), 'no beast stands or walks on air; a bridge carries them');
  const far = (pit) => M.ENEMIES.filter((e) => e.route.every(([, r]) => r > pit.r1 && r <= pit.r1 + 2));
  check(far(PITS[0]).length === 1 && far(PITS[0])[0].kind === 'blind' && far(PITS[1]).map((e) => e.kind).sort().join() === 'blind,watcher', 'far banks: one Listener in the first room, a Listener and a Stare in the second');
  // the checkpoint behind each far bank: nothing stands or turns within three cells of it
  const close = M.CHECKPOINTS.filter(([c, r]) => ROOMS.some((m) => r === m.r1 + 1) && M.ENEMIES.some((e) => !e.sealed && e.route.some(([ec, er]) => Math.hypot(ec - c, er - r) < 3)));
  check(M.CHECKPOINTS.filter(([, r]) => ROOMS.some((m) => r === m.r1 + 1)).length === 2 && !close.length, `a checkpoint behind each far bank, and no beast stands or turns within three cells of it ${close.join(' ')}`);
  check(M.CLIMB_Z === cellZ(M.ROWS - 1) - M.CELL && M.roofAt(cellZ(PITS[0].r0)) === M.ROOM_ROOF && M.roofAt(cellZ(ROOMS[0].r1 + 1)) === 5, 'the climb shaft follows the number of rows; the rooms have their high roof');
}

// ---- the body on the planks
const scene = new THREE.Scene(), zone = buildHollow(scene), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 600);
const foot = new OnFoot(zone, camera, false); foot.active = true;
let clock = 0;
const step = (i, secs, fps = 60, until = () => false) => { for (let t = 0; t < secs; t += 1 / fps) { clock += 1 / fps; foot.update(1 / fps, clock, i); if (foot.fell || until()) return true; } return false; };
const bridges = PITS.map((pit) => { const cells = []; for (let r = pit.r0; r <= pit.r1; r++) for (let c = pit.c0; c <= pit.c1; c++) if (tileAt(c, r) === '+') cells.push([c, r]); return cells; });
const [b1c, b1r] = bridges[0][0];   // the first plank cell of the first room
{
  for (const fps of [20, 60, 144]) for (const mode of ['sneak', 'walk', 'run']) {
    foot.place(cellX(b1c), 0, cellZ(b1r - 1), 0);
    const i = keys({ y: 1, crouch: mode === 'sneak', boost: mode === 'run' });
    const fell = step(i, 40, fps, () => rowOf(foot.pos.z) > PITS[0].r1) && foot.fell;
    check(!fell && rowOf(foot.pos.z) === PITS[0].r1 + 1 && Math.abs(foot.pos.y) < 0.01 && foot.grounded, `straight over the first bridge at a ${mode}, ${fps} frames a second (row ${rowOf(foot.pos.z)}, height ${foot.pos.y.toFixed(2)})`);
  }
  // narrow enough to fall from: half a metre to the side of the middle is on, a metre is off
  const on = (dx) => zone.groundAt(cellX(b1c) + dx, cellZ(b1r + 1), 0);
  check(on(0) === 0 && on(0.7) === 0 && on(-0.7) === 0 && on(0.9) < -100 && on(-0.9) < -100, 'the planks are 1.6 m wide: 0.7 m off the middle is wood, 0.9 m is air');
  check(zone.groundAt(cellX(b1c) + 0.5, cellZ(b1r + 1), -0.6) < -100 && zone.groundAt(cellX(b1c), cellZ(b1r - 1), -0.6) === 0, 'half a metre below the planks they no longer lift you back; a bank edge still catches you');
}
{
  // off the side: a fall, then back on the bank you came from, standing, not in the air
  // stand on the bank first (that is where a fall puts you back), then on the second plank cell, facing west
  foot.place(cellX(b1c), 0, cellZ(b1r - 1), 0); foot.update(1 / 60, clock, keys());
  foot.pos.set(cellX(b1c), 0, cellZ(b1r + 1)); foot.yaw = Math.PI / 2;
  const i = keys({ y: 1 }); let low = 0, drift = false;
  const fell = step(i, 6, 60, () => { low = Math.min(low, foot.pos.y); if (foot.pos.y < -0.5 && !['~', '+'].includes(tile(foot.pos))) drift = true; return false; });
  const p = foot.pos, bank = rowOf(p.z);
  check(fell && foot.fell === 'drop' && low < -TUNE.maze.bridge.fall + 0.5 && low > -TUNE.maze.bridge.fall - 2, `a step off the side is a fall that ends ${(-low).toFixed(1)} m down ("${foot.fell}")`);
  check(Math.abs(p.y) < 0.01 && foot.grounded && bank < PITS[0].r0 && tile(p) !== '+' && zone.groundAt(p.x, p.z, p.y) === 0, `and puts you back on the near bank, on floor (row ${bank}, tile "${tile(p)}")`);
  check(['~', '+'].includes(tile(foot.fellAt)) && foot.fellAt.y < -TUNE.maze.bridge.fall, 'the place of the fall is remembered');
  check(!drift, 'while falling nobody drifts in under a bank');
  // again, steering hard for the far bank from the last plank: still the pit, then back
  foot.pos.set(cellX(b1c) + 0.7, 0, cellZ(PITS[0].r1)); foot.yaw = Math.PI / 2; foot.fell = '';
  foot.update(1 / 60, clock, keys({ y: 1 }));
  let under = false;
  step(keys({ y: 0, x: -1 }), 6, 60, () => { if (foot.pos.y < -0.5 && !['~', '+'].includes(tile(foot.pos))) under = true; return false; });
  check(foot.fell === 'drop' || !under, 'steering at the bank while falling does not get you under it');
}
{
  // the second room: past the island a fall brings you back to the island, not all the way
  const pit = PITS[1]; let isle = null;
  for (let r = pit.r0; r <= pit.r1; r++) for (let c = pit.c0; c <= pit.c1; c++) if (!'~+#'.includes(tileAt(c, r))) isle = [c, r];
  check(!!isle && M.STONES.some(([c, r]) => c === isle[0] && r === isle[1]), `the second room has an island with a stone (${isle})`);
  foot.place(cellX(isle[0]), 0, cellZ(isle[1]), 0); foot.update(1 / 60, clock, keys());   // stand on the island
  foot.pos.set(cellX(isle[0] + 2), 0, cellZ(isle[1])); foot.yaw = 0;                       // two planks on, then off the side
  step(keys({ y: 1 }), 6);
  check(foot.fell === 'drop' && colOf(foot.pos.x) === isle[0] && rowOf(foot.pos.z) === isle[1], 'a fall after the island brings you back to the island');
  // every plank cell of both rooms can be stood on, and standing on planks never becomes the place to come back to
  let bad = 0, safeOnPlank = 0;
  for (const [c, r] of bridges.flat()) { foot.place(cellX(c), 0, cellZ(r), 0); foot.safe.set(0, 0, 0); foot.update(1 / 60, clock, keys()); if (!foot.grounded || Math.abs(foot.pos.y) > 0.01) bad++; if (foot.safe.x !== 0) safeOnPlank++; }
  check(!bad && !safeOnPlank && zone.onBoards(foot.pos), `all ${bridges.flat().length} plank cells carry you, and none of them is where a fall puts you back`);
}

// ---- stones
{
  const stones = new Stones(zone.group, zone), heard = [];
  stones.onNoise = (p, how) => heard.push({ how, c: colOf(p.x), r: rowOf(p.z), y: p.y });
  const fly = (secs = 6) => { for (let t = 0; t < secs; t += 1 / 60) stones.update(1 / 60, null, null); };
  const from = new THREE.Vector3(cellX(4), 1.5, cellZ(PITS[0].r0 - 1)), piles = stones.pickups.length;
  stones.carried = 1; stones.throw(from, 0, 0.1); fly();
  check(heard.length === 1 && heard[0].how === 'drop' && tileAt(heard[0].c, heard[0].r) === '~' && heard[0].y < -1 && heard[0].y > -3, `a stone over the edge is heard once, as it goes down (${JSON.stringify(heard)})`);
  check(stones.flying.length === 0 && stones.pickups.length === piles, 'and it is gone: nothing to pick up, nothing left in the air');
  // aiming over the drop: the ring lies in the pit and says so
  stones.carried = 1; stones.update(1 / 60, { origin: from, yaw: 0, pitch: 0.1 }, null);
  const over = stones.overDrop && stones.ring.visible && stones.ring.position.y < 0;
  stones.update(1 / 60, { origin: from, yaw: Math.PI, pitch: 0.1 }, null);
  check(over && !stones.overDrop, 'aiming over the drop marks the throw as one that goes down; aiming at the floor does not');
  // onto the planks and onto the island: it lies there and can be taken again
  heard.length = 0; stones.carried = 1;
  stones.throw(new THREE.Vector3(cellX(b1c), 1.5, cellZ(b1r - 1)), 0, -0.2); fly();
  const lies = stones.pickups.find((s) => !s.home && tileAtPos(s.mesh.position.x, s.mesh.position.z) === '+');
  check(heard.length === 1 && heard[0].how !== 'drop' && !!lies && Math.abs(lies.mesh.position.y - 0.1) < 0.01, `a stone thrown along the bridge lands on the planks and lies there (${JSON.stringify(heard)})`);
  // the piles on the bank grow back
  const pile = stones.pickups.find((s) => s.home && rowOf(s.mesh.position.z) === PITS[0].r0 - 1);
  stones.carried = 0; const took = stones.pickUp(pile.mesh.position); fly(TUNE.maze.stone.regrow + 1);
  check(took && !pile.taken, 'the stones on the bank grow back');
}

// ---- the beasts at the edge
const { Stalkers } = await import('../src/stalkers.js');
const DT = 1 / 60, SPEED = { sneak: TUNE.maze.sneak, walk: TUNE.maze.walk, run: TUNE.maze.run };
const V = (c, r, dx = 0, dz = 0) => new THREE.Vector3(cellX(c) + dx, 0, cellZ(r) + dz);
// A stage with only the named creatures on it (none named: all of them). calls: every sound played.
function stage(...ids) {
  const calls = [], audio = new Proxy({}, { get: (t, k) => (...a) => { calls.push([k, ...a]); return k === 'fallCry' ? 1.8 : t[k]; }, set: (t, k, v) => { t[k] = v; return true; } });
  const st = new Stalkers(new THREE.Group(), audio);
  if (ids.length) for (const e of st.list) e.off = !ids.includes(e.id);
  return Object.assign(st, { calls, by: (id) => st.list.find((e) => e.id === id), heard: (k) => calls.filter(([n]) => n === k).length });
}
// Step for `secs`, or until caught or until `done()`. act(t): what the player is just now; it may move `pos`.
function run(st, pos, secs, act = () => ({}), done = () => false) {
  for (let t = 0; t < secs; t += DT) {
    const p = { pos, lit: false, sound: 'still', voice: 0, niche: false, boards: tileAtPos(pos.x, pos.z) === '+', ...act(t) };
    const by = st.update(DT, p, { pos, yaw: 0 });
    if (by) return { by, t, why: by.why };
    if (done()) return { by: null, t, done: true };
  }
  return { by: null, t: secs };
}
const pit1 = PITS[0], pit2 = PITS[1], near1 = pit1.r0 - 1, far1 = pit1.r1 + 1;
const who = (pit, kind) => M.ENEMIES.find((e) => e.kind === kind && e.route.every(([, r]) => r > pit.r1 && r <= pit.r1 + 2)).id;
const L1 = who(pit1, 'blind'), L2 = who(pit2, 'blind'), S2 = who(pit2, 'watcher');
const down = (c, r) => new THREE.Vector3(cellX(c), -1.1, cellZ(r));   // where a stone is heard as it goes down
{
  // The lure works wherever the stone goes down and wherever the Listener is on its walk: it goes to the edge nearest itself.
  const spots = [['the far half', 6, pit1.r1 - 1], ['the middle', 11, pit1.r0 + 2], ['right below your own bank', 4, pit1.r0]];
  for (const [name, c, r] of spots) {
    let died = 0, tries = 0, slow = 0, onBank = 0;
    for (let wait = 0; wait < 24; wait += 2) {
      const st = stage(L1), e = st.by(L1), you = V(8, near1); tries++;
      run(st, you, wait);                                   // let it walk some of its round first
      st.hear(down(c, r), 'stone', true);
      const res = run(st, you, 40, () => ({}), () => e.dead);
      if (e.dead) { died++; slow = Math.max(slow, res.t); }
      if (rowOf(e.pos.z) >= far1 || e.dead) onBank++;
    }
    check(died === tries, `a stone down ${name}: the Listener goes over the edge ${died} of ${tries} times (at most ${slow.toFixed(1)} s)`);
  }
}
{
  // What it looks like in time: to the edge, leaning out, the cry, the body, then it is gone from the list of the living.
  const st = stage(L1), e = st.by(L1), you = V(8, near1), seen = [];
  let fellAt = null, told = 0; st.onFell = (x, at) => { told++; fellAt = at.clone(); };
  st.hear(down(6, pit1.r1 - 1), 'stone', true);
  const lip = e.edge && e.edge.at.clone();
  run(st, you, 40, () => { if (seen[seen.length - 1] !== e.state) seen.push(e.state); return {}; }, () => e.dead);
  check(seen.join(' > ').includes('investigate > reach > fall') && told === 1, `it walks to the edge, gropes, steps out (${seen.join(' > ')}), and its death is told once`);
  check(lip && rowOf(lip.z) === far1 && tileAtPos(lip.x, lip.z) !== '~' && Math.abs(lip.z - (cellZ(far1) + 1.5)) < 0.01 && fellAt.distanceTo(lip) < 0.01, 'the edge it chose is on its own bank, half a metre from the lip');
  check(st.heard('fallCry') === 1 && st.heard('bodyFall') === 1 && st.heard('sniff') >= 1, `one falling cry, one body far below (sounds: ${[...new Set(st.calls.map((c) => c[0]))].join(' ')})`);
  check(e.dead && !e.mesh.visible && e.pos.y === 0 && !st.chasing && !st.closest, 'afterwards it is dead and gone, and no warning of it lives on');
}
{
  // In the air it takes nobody, however near and loud you are.
  const st = stage(L1), e = st.by(L1), you = V(8, far1);
  st.hear(down(8 - 3, pit1.r1), 'stone', true); run(st, V(8, near1), 40, () => ({}), () => e.state === 'fall');
  you.copy(e.pos); you.x += 0.5;
  const res = run(st, you, 4, () => ({ sound: 'run', lit: true }), () => e.dead);
  check(e.dead && !res.by, 'a falling one catches nobody, even with you beside it, running, lit');
}
{
  // Something else catches its ear while it gropes: it does not step out.
  const st = stage(L1), e = st.by(L1);
  st.hear(down(6, pit1.r1), 'stone', true); run(st, V(8, near1), 40, () => ({}), () => e.state === 'reach');
  const you = e.pos.clone(); you.z -= 4; you.x += 6;   // on the bank behind it, seven metres off
  const res = run(st, you, 6, () => ({ sound: 'run' }), () => e.state === 'fall');
  check(e.state !== 'fall' && !e.dead && !e.edge && (res.by || e.state === 'chase'), `you run past while it leans out: it turns on you instead ("${res.by ? 'caught' : e.state}")`);
}
{
  // Walking on the planks in the last moments of its groping: it steps out or turns on you, and the game goes on.
  let broke = '', fell = 0, turned = 0;
  for (let k = 0; k < 24; k++) {
    const st = stage(L1), e = st.by(L1), you = V(8, near1);
    st.hear(down(6, pit1.r1), 'stone', true); run(st, you, 40, () => ({}), () => e.state === 'reach' && e.t > TUNE.maze.bridge.reach - 0.35 + k * 0.015);
    you.copy(V(8, pit1.r0 + 1));
    try { run(st, you, 6, () => ({ sound: 'walk' }), () => e.dead); } catch (err) { broke = err.message; }
    if (e.dead) fell++; else turned++;
  }
  check(!broke && fell + turned === 24, `walking on the planks as it steps out never stops the game (${fell} fell, ${turned} turned on you) ${broke}`);
}
{
  // Still on the planks after a kill, or on the island: nothing stands in your face for ever.
  let worst = 0, taken = 0;
  for (const [pit, id, c, r] of [[pit1, L1, 8, pit1.r0 + 1], [pit1, L1, 8, pit1.r1], [pit2, L2, 5, pit2.r0 + 2], [pit2, L2, 8, pit2.r0 + 3]]) for (let k = 0; k < 6; k++) {
    const st = stage(), you = V(c, r); run(st, you, k * 5);
    st.hear(down(pit.c0 + 1 + k, pit.r1 - 1), 'stone', true); let near = 0;
    const res = run(st, you, 100, () => { near = st.list.some((e) => !e.dead && !e.off && e.state !== 'fall' && e.pos.distanceTo(you) < 2.2) ? near + DT : 0; worst = Math.max(worst, near); return {}; });
    if (res.by) taken++;
  }
  check(worst < 40 && !taken, `still on the planks or the island after a stone: the longest one stands before you is ${worst.toFixed(0)} s, taken ${taken} of 24`);
}
{
  // One with eyes goes to the lip and looks down; it does not fall.
  const st = stage(S2), e = st.by(S2), you = V(8, pit2.r0 - 1), seen = [];
  st.hear(down(8, pit2.r1 - 1), 'stone', true);
  const edge = e.edge && e.edge.at.clone();
  run(st, you, 45, () => { if (seen[seen.length - 1] !== e.state) seen.push(e.state); return {}; });
  check(!!edge && rowOf(edge.z) === pit2.r1 + 1 && !e.dead && seen.includes('search') && !seen.includes('reach') && !seen.includes('fall'), `the Stare comes to the lip, looks, and goes back (${seen.join(' > ')})`);
  // a caged one hears it too, and can go nowhere
  const caged = stage('w0'), w = caged.by('w0'); caged.hear(down(6, pit1.r0), 'stone', true);
  check(!w.edge, 'a caged one finds no edge to go to');
}
{
  // The planks: a sneak is no louder than on stone, a walk is heard twice as far.
  // Sound goes by cells (4 m): the beast on the far bank, you so many cells from it along the bridge's line.
  const hears = (mode, boards, cells) => { const st = stage(L1), e = st.by(L1); e.pos.copy(V(8, far1 + 1)); const you = V(8, far1 + 1 - cells); st.update(DT, { pos: you, lit: false, sound: mode, voice: 0, niche: false, boards }, { pos: you, yaw: 0 }); return e.hears; };
  const H = TUNE.maze.blind.hear, B = TUNE.maze.bridge.boards;
  check(H.sneak < 4 && H.walk === 14 && B === 2 && !hears('sneak', true, 1) && !hears('walk', false, 4) && hears('walk', true, 4) && hears('walk', true, 6) && !hears('walk', true, 7) && hears('walk', false, 3), `on the planks a walk is heard ${B} times as far (${H.walk * B} m, not ${H.walk}); a sneak no further than on stone`);
}
{
  // Crossing the first room without a lure. Sneaking, and standing still whenever it is near: through every time.
  // Walking: it hears the planks and comes.
  let through = 0, tries = 0, chased = 0;
  for (let wait = 0; wait < 20; wait += 2) {
    for (const mode of ['sneak', 'walk']) {
      const st = stage(L1), e = st.by(L1), you = V(8, near1); run(st, you, wait);
      const goal = V(8, far1 + 2); let hunted = false;
      const res = run(st, you, 120, () => {
        if (st.chasing) hunted = true;
        const dz = goal.z - you.z, d = Math.hypot(goal.x - you.x, dz);
        if (d < 0.2 || (mode === 'sneak' && e.pathDist < 7)) return {};          // there, or frozen while it is near
        const k = Math.min(1, SPEED[mode] * DT / d); you.x += (goal.x - you.x) * k; you.z += dz * k; return { sound: mode };
      }, () => Math.abs(you.z - goal.z) < 0.2);
      if (mode === 'sneak') { tries++; if (!res.by && res.done) through++; } else if (hunted || res.by) chased++;
    }
  }
  check(through === tries, `sneaking over, still whenever it is near: through ${through} of ${tries}`);
  check(chased === tries, `walking over: it hears the planks and comes, ${chased} of ${tries}`);
}
{
  // Your own fall: a scream that is heard. It comes to look; still and dark on the bank, you are not taken.
  const st = stage(L1), e = st.by(L1), you = V(8, near1, 0, 1), at = new THREE.Vector3(cellX(8) + 1.5, -6, cellZ(pit1.r0 + 2));
  st.hear(at, 'fall');
  const went = e.state;
  const res = run(st, you, 60);
  check(went === 'investigate' && !e.edge && !res.by && !e.dead, `it hears you fall and comes to look ("${went}"); still and dark on the bank you are not taken`);
}

// ---- the fury
{
  const F = TUNE.maze.fury;
  const st = stage(L2, S2), dead = st.by(L2), other = st.by(S2), you = V(5, pit2.r0 - 1);
  st.hear(down(8, pit2.r1 - 1), 'stone', true);
  run(st, you, 40, () => ({}), () => dead.dead);
  const t0 = st.time; let howled = false, stood = true, ranTo = null, top = 0, fast = 0, last = other.pos.clone();
  const res = run(st, you, F.time + 20, () => {
    const moved = other.pos.distanceTo(last) / DT; last.copy(other.pos);
    if (other.howlT > 0) { howled = true; if (moved > 0.01) stood = false; }
    if (other.furyT > 0 && other.state === 'investigate' && !ranTo) ranTo = other.target.clone();
    top = Math.max(top, other.fury); fast = Math.max(fast, moved);
    return {};
  });
  check(dead.dead && howled && stood && st.heard('howl') === 1, 'one dies: the other stands and howls');
  check(ranTo && rowOf(ranTo.z) === pit2.r1 + 1 && tileAtPos(ranTo.x, ranTo.z) !== '~', 'then it runs to the edge where the other went, not to you');
  check(top === 1 && Math.abs(fast - TUNE.maze.watcher.chase * F.speed) < 0.2 && fast < TUNE.maze.run, `furious, it runs ${fast.toFixed(1)} m/s: faster than its chase (${TUNE.maze.watcher.chase}), slower than your run (${TUNE.maze.run})`);
  check(!res.by && other.furyT === 0 && other.fury === 0 && st.fury === 0 && st.time - t0 > F.time, `after ${F.time} s it is calm again, and you, still and dark, were not taken`);
}
{
  // Furious, but the rules you learned hold: still, silent and dark you are never taken, wherever you stand.
  let taken = 0, tries = 0; const spots = [];
  for (const room of ROOMS) for (let r = room.r0; r <= room.r1; r++) for (let c = room.c0; c <= room.c1; c++) if (!'~#'.includes(tileAt(c, r))) spots.push([c, r]);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const [c, r] = spots[Math.floor(rnd() * spots.length)], st = stage(), you = V(c, r, (rnd() - 0.5) * (tileAt(c, r) === '+' ? 1 : 3), (rnd() - 0.5) * (tileAt(c, r) === '+' ? 1 : 3));
    run(st, you, rnd() * 20);
    const pit = r <= ROOMS[0].r1 ? pit1 : pit2, id = pit === pit1 ? L1 : L2;
    st.hear(down(pit.c0 + 1 + Math.floor(rnd() * 11), pit.r0 + Math.floor(rnd() * (pit.r1 - pit.r0 + 1))), 'stone', true);
    const res = run(st, you, 90); tries++;
    if (res.by) { taken++; console.log(`     taken at ${c},${r} by ${res.by.id} (${res.by.why}) after ${res.t.toFixed(1)} s, ${id} dead: ${st.by(id).dead}`); }
  }
  check(taken === 0, `furious beasts all around and you still, silent and dark: taken ${taken} of ${tries}`);
}
{
  // The nose: furious, it finds you still, silent, dark and out of sight, comes right up to you, and does not take you.
  const F = TUNE.maze.fury, find = (mad, c, r, place = {}) => {
    const st = stage(L1), e = st.by(L1), you = V(c, r); run(st, you, 0.1, () => place);
    if (mad) st.enrage(new THREE.Vector3(cellX(8), 0, cellZ(far1)));
    let from = 0, face = false, blind = false, visits = 0, was = '';
    const res = run(st, you, 40, () => { if (e.state === 'sniff' && was !== 'sniff') { visits++; from = Math.max(from, e.pathDist); if (!e.los) blind = true; } was = e.state; face ||= !!e.close; return place; });
    return { from, face, blind, visits, by: res.by };
  };
  const spots = []; for (let r = far1; r < far1 + 8; r++) for (let c = 1; c < M.COLS - 1; c++) if (tileAt(c, r) === '.' && M.distanceField(8, far1)[M.idx(c, r)] < F.scent - 4 && M.distanceField(8, far1)[M.idx(c, r)] > 8) spots.push([c, r]);
  const mad = spots.map((s) => find(true, ...s)), calm = spots.map((s) => find(false, ...s));
  check(spots.length > 3 && mad.every((m) => m.visits && m.face && !m.by) && Math.max(...mad.map((m) => m.from)) > 9 && mad.some((m) => m.blind), `furious, it smells you from up to ${Math.max(...mad.map((m) => m.from)).toFixed(0)} m, also with no sight of you: ${mad.filter((m) => m.face).length} of ${spots.length} times at your face, taken ${mad.filter((m) => m.by).length}`);
  check(calm.every((m) => m.from <= TUNE.maze.blind.scent), `calm, it smells you no further than ${TUNE.maze.blind.scent} m, as before`);
  check(find(true, ...spots[0], { safe: true }).visits === 0, 'at a checkpoint nothing comes to smell you, furious or not');
}
{
  // Sneaking under fury is heard no further than before; walking is.
  const F = TUNE.maze.fury, H = TUNE.maze.blind.hear;
  // along the far bank of the first room, so many cells from it
  const hears = (mode, cells, mad) => { const st = stage(L1), e = st.by(L1); e.pos.copy(V(3, far1)); e.furyT = mad ? 30 : 0; const you = V(3 + cells, far1); st.update(DT, { pos: you, lit: false, sound: mode, voice: 0, niche: false }, { pos: you, yaw: 0 }); return e.hears; };
  check(H.walk * F.hear > 16 && H.walk < 16 && !hears('sneak', 1, true) && hears('walk', 4, true) && !hears('walk', 4, false) && !hears('walk', 5, true), `a furious one hears a walk further (${(H.walk * F.hear).toFixed(1)} m, not ${H.walk}); a sneak no further than before`);
}
{
  // Caught afterwards: the dead stay dead and the fury is over. A new run brings everyone back.
  const st = stage(L2, S2), dead = st.by(L2), other = st.by(S2), you = V(5, pit2.r0 - 1);
  st.hear(down(8, pit2.r1 - 1), 'stone', true); run(st, you, 40, () => ({}), () => dead.dead); run(st, you, 6);
  const was = other.furyT > 0;
  st.reset(TUNE.maze.grace, pit2.r0 - 1);
  const retry = dead.dead && other.furyT === 0 && other.fury === 0 && other.howlT === 0 && st.fury === 0;
  st.reset();
  check(was && retry && !dead.dead, 'a retry keeps the dead dead and ends the fury; a new run brings everyone back');
}

// ---- the run through the rooms: the real story and maze run, everything around them a stub
{
  const { Story } = await import('../src/story.js');
  const camera2 = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 4000), sounds = [], toasts = [];
  const surface = { anchors: [], groundAt: () => 0, walkable: () => true, collide: () => null, safeSpot() {}, fallen: () => '', openDoor() {}, terrainHeight: () => 0, wallFactor: () => 0,
    relic: { pos: new THREE.Vector3(0, 0, -1085), taken: true }, takeRelic() {}, takeHidden() {}, gates: [], crystals: [], deck: { x: 0, y: 0, minZ: 0 }, hiddens: [] };
  const walker = new OnFoot(surface, camera2, false);
  const skiff = { pos: new THREE.Vector3(0, 2, -900), vel: new THREE.Vector3(), ignition: 3, occupied: false, speed: 0, flow: 0, group: { userData: { switches: [], cockpit: {}, spine: {} } } };
  const hud = { queue: [], radioT: 0, fired: new Set(), say() {}, radio() {}, toast(t) { toasts.push(t); }, warn(t) { this.warned = t; }, prompt(t) { this.text = t; }, objective(t) { this.goal = t; }, threat() {}, caption() {} };
  const audio = new Proxy({}, { get: (t, k) => (...a) => { sounds.push(k); return k === 'fallCry' ? 1.8 : undefined; } });
  const G = { phase: 'foot', cam: 'foot', mode: 'solo', chapter: 1, time: 0, startTime: 0, gates: 0, beacons: 0, won: false };
  const story = new Story({ G, scene: new THREE.Scene(), world: surface, foot: walker, skiff, hud, audio, mobile: false });
  story.enterHollow(); walker.active = true;
  const maze = story.maze, st = maze.stalkers; Object.assign(maze, { entered: true, scared: true, visited: true, sinceEnter: 99 });
  let t = 0; const tick = (secs, i = keys()) => { for (let n = Math.round(secs * 60); n > 0; n--) { t += 1 / 60; G.time = t; walker.update(1 / 60, t, i); if (walker.fell === 'drop') maze.playerFell(walker.fellAt); story.update(1 / 60); } };
  const heardN = (k) => sounds.filter((n) => n === k).length;
  const at = (c, r, yaw = 0) => { walker.place(cellX(c), 0, cellZ(r), yaw); st.reset(1e9); walker.torchOn = false; };

  // what the objective says on the way through
  const goals = [];
  for (const [c, r] of [[8, 3], [8, 10], [9, 17], [8, near1], [8, far1 + 3], [8, pit2.r0 - 1], [8, pit2.r1 + 4]]) { at(c, r); maze.gate = 0; tick(0.1); goals.push(hud.goal); }
  check(new Set(goals).size === goals.length && /bridge/i.test(goals[3]) && /chasm/i.test(goals[5]) && /Get out/.test(goals[6]), `the objective names each stretch in turn, the two rooms too (${goals.slice(3).join(' | ')})`);

  // a kill hundreds of metres away is no business of yours
  { maze.reset(); st.reset(0); walker.place(cellX(8), 0, cellZ(3), 0); tick(0.2); maze.furyT = 0; maze.friendFell(L2, new THREE.Vector3(cellX(8), 0, cellZ(pit2.r1 + 1))); check(!/smell you/.test(maze.warning()), 'a friend\'s kill far below says nothing to you by the entrance'); Object.assign(maze, { entered: true, scared: true, visited: true, sinceEnter: 99 }); }
  // the first bank teaches the planks, and with a stone in the hand, the drop
  at(8, near1); story.taught.clear(); story.teachT = 0; maze.stones.carried = 0; tick(0.2);
  const first = story.teachText; story.teachT = 0; maze.stones.carried = 1; tick(0.2);
  check(/planks/i.test(first) && /drop a stone into the dark/.test(story.teachText), `at the first bank: "${first.replace(/<[^>]+>/g, '')}", then with a stone "${story.teachText}"`);

  // walking on the planks creaks, sneaking does not
  at(b1c, b1r); sounds.length = 0; tick(4, keys({ y: 1 })); const walked = heardN('boardCreak');
  at(b1c, b1r); sounds.length = 0; tick(4, keys({ y: 1, crouch: true })); const crept = heardN('boardCreak');
  at(b1c, b1r); sounds.length = 0; tick(2, keys({ y: 1, boost: true })); const ran = heardN('boardCreak');
  check(walked >= 2 && crept === 0 && ran > walked / 2, `the planks creak under a walk (${walked} in 4 s) and a run (${ran} in 2 s), not under a sneak (${crept})`);

  // your own fall: the scream, black, the bank, the message, and the beasts are told
  at(b1c, near1); tick(0.05); walker.pos.set(cellX(b1c), 0, cellZ(b1r + 1)); walker.yaw = Math.PI / 2; st.reset(0);
  sounds.length = 0; toasts.length = 0; story.fade = null; const L = st.list.find((e) => e.id === L1);
  tick(3, keys({ y: 1 }));
  check(heardN('playerFall') === 1 && /You fell/.test(toasts.join(' ')) && rowOf(walker.pos.z) < pit1.r0 && walker.grounded && story.caughtCount === 0, `a fall: one scream, "${toasts[toasts.length - 1]}", back on the bank, not counted as caught`);
  check(L.state === 'investigate' || L.state === 'search', `and the Listener across the pit comes to look ("${L.state}")`);

  // chased, the drop is no way out: over the side with one after you counts as taken, and you are back at the checkpoint
  const off = (chased) => {
    at(b1c, near1); tick(0.05); st.reset(0); story.fade = story.taken = null; story.caughtCount = 0; toasts.length = 0; sounds.length = 0;
    walker.pos.set(cellX(b1c), 0, cellZ(b1r + 1)); walker.yaw = Math.PI / 2; const B = st.list.find((e) => e.id === L1);
    if (chased) { B.pos.set(cellX(b1c), 0, cellZ(near1 - 3)); B.sus = 1; st.go(B, 'chase', walker.pos); }
    for (let k = 0; k < 240 && !heardN('playerFall'); k++) tick(1 / 60, keys({ y: 1 }));
    const jaws = maze.shot.kind === 'catch'; tick(3); return { screams: heardN('playerFall'), count: story.caughtCount, jaws, row: rowOf(walker.pos.z), said: toasts.join(' / '), stuck: !!story.fade || !!story.taken };
  };
  const cp = maze.cp[1], over = off(true), alone = off(false);
  check(over.screams === 1 && over.count === 1 && !over.jaws && over.row === cp && /at your heels/.test(over.said) && !/Whatever is near/.test(over.said) && !over.stuck, `over the side with one after you: taken, back at the checkpoint (row ${over.row}), "${over.said}"`);
  check(alone.screams === 1 && alone.count === 0 && alone.row !== cp && /You fell\. /.test(alone.said), `over the side with nobody after you: the bank, as before (row ${alone.row}), "${alone.said}"`);

  // the key still held: one fall, not two
  at(b1c, near1); tick(0.05); walker.pos.set(cellX(b1c), 0, cellZ(b1r + 1)); walker.yaw = Math.PI / 2; story.fade = null; sounds.length = 0;
  for (let k = 0; k < 600 && !heardN('playerFall'); k++) tick(1 / 60, keys({ y: 1 }));
  walker.yaw = 0; tick(1, keys({ y: 1 })); const stay = Math.abs(walker.vel.z) < 0.01 && heardN('playerFall') === 1; tick(0.5);
  check(stay, 'a key still held in the black does not walk you over the edge again');

  // a stone over the edge through the real throw: the knock and the rattle, the Listener, its death told once, the screen
  at(4, near1); tick(0.05); st.reset(0); maze.stones.carried = 1; walker.pitch = 0.1; sounds.length = 0; let told = [];
  maze.onFell = (id, where) => told.push([id, rowOf(where.z)]);
  const stone = maze.throwStone(camera2);
  tick(9);
  check(!!stone && heardN('stoneDrop') === 1 && heardN('stoneHit') === 0 && told.length === 1 && told[0][0] === L1 && told[0][1] === far1 && L.dead, `a thrown stone goes down the drop (one long rattle), and ${L1} follows it: told once, at the far edge (${JSON.stringify(told)})`);
  tick(0.5); const warn = maze.warning();
  check(/smell you/.test(warn) && heardN('fallCry') === 1 && heardN('bodyFall') === 1, `the screen says "${warn}"`);
  // a retry: the dead stay dead, the warning is gone
  maze.respawn(); tick(0.2);
  check(L.dead && !/smell you/.test(maze.warning()) && st.fury === 0, 'after a retry it is still dead, and nothing says they can smell you');

  // a friend's beast fell in his game: yours hear it and are furious; your own copy goes only if it is nowhere near
  maze.reset(); Object.assign(maze, { entered: true, scared: true, visited: true, sinceEnter: 99 }); st.reset(0);
  walker.place(cellX(8), 0, cellZ(pit2.r0 - 1), 0); tick(0.2);
  const mine = st.list.find((e) => e.id === L2), other = st.list.find((e) => e.id === S2), edge = new THREE.Vector3(cellX(8), 0, cellZ(pit2.r1 + 1) + 1.5);
  const far = mine.pathDist; maze.friendFell(L2, edge); const gone = mine.dead; tick(3);
  { const was = st.list.map((e) => e.fury); maze.friendFell(L1, new THREE.Vector3(cellX(8), 0, cellZ(20))); check(st.list.every((e, i) => e.fury <= was[i]) && !st.list.find((e) => e.id === L1).dead, 'a friend says it fell where there is no drop: nobody comes'); }
  maze.friendFell('w0', edge); maze.friendFell('W1', edge); maze.friendFell('nobody', edge);
  check(far > 30 && !gone && other.furyT > 0 && !st.list.find((e) => e.id === 'w0').dead && !st.list.find((e) => e.id === 'W1').dead, `a friend's Listener fell: yours lives on (${far.toFixed(0)} m off), and the Stare is furious; nothing that cannot fall is ever removed`);
  maze.reset(); Object.assign(maze, { entered: true, scared: true, visited: true, sinceEnter: 99 }); st.reset(0);
  walker.place(cellX(8), 0, cellZ(far1), 0); tick(0.2);
  const near = st.list.find((e) => e.id === L1); maze.friendFell(L1, new THREE.Vector3(cellX(6), 0, cellZ(far1) + 1.5));
  check(near.pathDist < 30 && !near.dead && near.furyT > 0, `but one that stands ${near.pathDist.toFixed(0)} m from you does not drop dead in front of you: it howls`);
}

console.log(failed ? `\n${failed} FAILED` : '\nthe bridge rooms hold');
process.exit(failed ? 1 : 0);
