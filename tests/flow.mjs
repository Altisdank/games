// What the screen says and when, without a browser: node tests/flow.mjs (some seconds).
// The real story.js, mazeRun.js, hud.js and playerOnFoot.js; the world above, the creatures' bodies and the sound are stubs.
// It proves which words stand on the screen together and in what order, not how any of it looks.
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
const classes = () => { const set = new Set(); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle(c, on = !set.has(c)) { if (on) set.add(c); else set.delete(c); return on; } }; };
const nodes = {}, node = (id) => (nodes[id] ||= { id, style: {}, dataset: {}, textContent: '', innerHTML: '', classList: classes(), addEventListener() {}, setAttribute() {}, insertAdjacentHTML() {}, querySelector: () => node(id + '>') });
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }), getElementById: node, body: node('body'), documentElement: { lang: 'en' } };
globalThis.matchMedia = () => ({ matches: false });
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const THREE = await import('three');
const M = await import('../src/maze.js');
const { TUNE } = await import('../src/tuning.js');
const { OnFoot } = await import('../src/playerOnFoot.js');
const { Hud } = await import('../src/hud.js');
const { Story } = await import('../src/story.js');
const { MAZE_HINTS } = await import('../src/mazeRun.js');
const { FISSURE_Z } = await import('../src/world.js');
const { cellX, cellZ } = M;

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${text}`); if (!ok) failed++; };
const plain = (t) => t.replace(/<[^>]+>/g, '');
const keys = (o = {}) => ({ x: 0, y: 0, turn: 0, lookX: 0, lookY: 0, boost: false, crouch: false, rope: false, jumpHeld: false, consume: () => false, ...o });
const RADIO = { speed: 0, flow: 0, boost: 0, scanCd: 0, sonicCd: 0, frost: 0, room: '', stats: '' };

const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 4000);
const world = { anchors: [], groundAt: () => 0, walkable: () => true, collide: () => null, safeSpot() {}, fallen: () => '', openDoor() {}, terrainHeight: () => 0, wallFactor: () => 0,
  relic: { pos: new THREE.Vector3(0, 0, -1085), taken: false }, takeRelic() { this.relic.taken = true; }, takeHidden() {}, gates: [], crystals: [], deck: { x: 0, y: 0, minZ: 0 }, hiddens: [{ id: 0, kind: 'bridge', revealed: false }] };
const foot = new OnFoot(world, camera, false), hud = new Hud(new Proxy({}, { get: () => () => {} }));
const skiff = { pos: new THREE.Vector3(0, 2, -900), vel: new THREE.Vector3(), ignition: 3, occupied: false, speed: 0, flow: 0, group: { userData: { switches: [], cockpit: {}, spine: {} } } };
const audio = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}) });
const G = { phase: 'foot', cam: 'foot', mode: 'solo', chapter: 1, time: 0, startTime: 0, gates: 0, beacons: 0, won: false };
const story = new Story({ G, scene: new THREE.Scene(), world, foot, skiff, hud, audio, mobile: false }), maze = story.maze, st = maze.stalkers;
foot.active = true;

const FPS = 30, says = () => (node('prompt').classList.contains('show') ? plain(node('prompt').innerHTML) : ''), warn = () => (node('warn').classList.contains('show') ? node('warn').textContent : '');
const box = () => (node('radio').classList.contains('show') ? node('radio-text').textContent : ''), goal = () => node('objective').textContent;
// each: called after every frame
const play = (secs, i = keys(), each = null) => { for (let t = 0; t < secs; t += 1 / FPS) { G.time += 1 / FPS; foot.update(1 / FPS, G.time, i); camera.updateMatrixWorld(); story.update(1 / FPS); hud.update(1 / FPS, RADIO); each?.(t); } };
const at = (c, r, yaw = 0) => foot.place(cellX(c), 0, cellZ(r), yaw);
const foe = (id) => st.list.find((e) => e.id === id);
const only = (...ids) => { for (const e of st.list) e.off = !ids.includes(e.id); };
const quiet = () => { hud.queue.length = 0; hud.radioT = 0; node('radio').classList.remove('show'); };
// A run of its own: down in the maze, the scripted moments behind you, everything unsaid.
const fresh = (seen = true) => {
  story.taught.clear(); story.teachT = 0; story.teachMin = 0; story.fade = story.taken = null; story.enterHollow(); foot.torchOn = true; maze.stones.carried = 0; maze.throws = 0;
  if (seen) Object.assign(maze, { entered: true, scared: true, visited: true, sinceEnter: 99 }); only(); for (const k of ['hollow', 'entrance', 'maze']) hud.fired.add(k); quiet();
};

// ================================================================== the fissure
{
  world.hiddens[0].revealed = false; foot.place(0, 0, FISSURE_Z + 60, 0);
  const hook = new THREE.Vector3(3, 9, FISSURE_Z + 20); world.anchors.push(hook);
  play(1); const before = says();
  const other = new Set(); foot.place(0, 0, FISSURE_Z + 30, 0); play(0.1);
  play(20, keys(), () => { if (!/fissure/.test(says())) other.add(says() || '(nothing)'); });
  check(/runs/.test(before) && !other.size, `at the fissure its own line stands alone, whatever lesson was up ("${before}" -> "${says()}")${other.size ? `, but also: ${[...other].join(' | ')}` : ''}`);
  world.hiddens[0].revealed = true; play(0.2); const shown = says();
  check(/bridge/.test(shown) && !/Hook/.test(shown), `scanned: the line is about the bridge, not about a hook ("${shown}")`);
  // a friend took the shard while you are still on the near side: how to cross is said all the same
  world.relic.taken = true; world.hiddens[0].revealed = false; foot.place(0, 0, FISSURE_Z + 30, 0); play(0.5);
  check(/fissure/.test(says()), `the shard already taken by a friend: the fissure's line still stands ("${says()}")`); world.relic.taken = false; world.hiddens[0].revealed = true;
  foot.place(0, 0, FISSURE_Z - 30, 0); play(0.5);
  check(/runs/.test(says()), `on the other side the lesson that was cut short is given again ("${says()}")`);
  // the lesson about the hook speaks of one that can be seen
  const taught = (y) => { story.taught.delete('rope'); story.teachT = 0; story.taught.add('run'); foot.place(0, 0, FISSURE_Z - 60, 0); hook.set(0, y, FISSURE_Z - 72); foot.pitch = 0; play(0.2); return [!!foot.aim, /Hook in sight/.test(says())].join(); };
  const high = taught(20), ahead = taught(6);
  check(high === 'true,false' && ahead === 'true,true', `"Hook in sight" is said of a hook in the picture, not of one over your head (in reach and said: ${high}; ${ahead})`);
  world.anchors.length = 0;
}

// ================================================================== a warning goes alone
{
  // one hunts you: only the lesson about that very hunt, whatever was up before
  const hunt = (id) => { fresh(); at(9, 21); st.reset(0); only(id); play(0.1); maze.relight = true; foot.torchOn = false; maze.stones.carried = 1; story.taught.clear(); play(0.2); const was = says();
    const e = foe(id); e.pos.set(cellX(6), 0, cellZ(21)); e.sus = 1; st.go(e, 'chase', foot.pos); play(0.1); return [was, warn(), says()]; };
  const ear = hunt('B2'), eye = hunt('W1');
  check(/lights the torch/.test(ear[0]) && /follows your steps/.test(ear[1]) && /Get clear, then stand still/.test(ear[2]), `hunted by ear: "${ear[1]}" with "${ear[2]}"`);
  check(/break its sight/.test(eye[1]) && /Get round a corner/.test(eye[2]), `hunted by eye: "${eye[1]}" with "${eye[2]}"`);
  // it comes to smell you: nothing beside the warning, not even how to throw, and no new voice
  fresh(); at(9, 21); st.reset(0); only('B2'); foot.torchOn = false; maze.stones.carried = 1; story.taught.clear(); play(0.3); const throwing = says();
  hud.radio('LAMPLIGHTER', 'a', 'A line that waited.');
  st.go(foe('B2'), 'sniff'); foe('B2').visit = true; foe('B2').pos.set(cellX(9) - 6, 0, cellZ(21));
  const lines = new Set(), warns = new Set(); let voice = false;
  const stop = maze.warning; maze.warning = function () { const t = stop.call(this); if (t) warns.add(t); return t; };
  quiet(); hud.radio('LAMPLIGHTER', 'a', 'A line that waited.');
  play(4, keys(), () => { if (warn()) { if (says()) lines.add(says()); if (/waited/.test(box())) voice = true; } }); maze.warning = stop;
  check(throwing && warns.size && !lines.size && !voice, `it comes for you ("${[...warns].join('" "')}"): no lesson and no new voice beside it ${[...lines].join(' | ')}${voice ? ' (the voice began)' : ''}`);
  only(); st.reset(1e9); play(1); check(!warn() && /waited/.test(box()), `when it has gone, the voice that waited speaks ("${box()}")`);
  // a voice already speaking when the warning comes ends as usual, and the next one waits
  fresh(); at(9, 21); hud.radio('VESPER', 'a', 'First.'); hud.radio('VESPER', 'b', 'Second.'); play(0.1); const first = box(); maze.warning = () => 'Hide.'; play(8); const during = box(); delete maze.warning; play(0.2);
  check(first === 'First.' && during === '' && box() === 'Second.', `a voice that speaks as the warning comes finishes, the next one waits ("${first}", "${during}", "${box()}")`);
}
{ // back after a catch and straight on: out on the planks before the verdict is gone, he still learns what they do
  const [one] = M.ROOMS; fresh(); st.reset(0); story.alone = 5.6; at(8, one.pit.r0 + 1); play(5); const early = says(); play(1.5);
  check(!/planks/.test(early) && /planks/.test(says()), `on the planks when the verdict goes: "${says()}"`);
}
{ // the red at the edges of the eyes belongs to the catch, not to the try after it
  fresh(); at(9, 21); st.reset(0); maze.fear.scare(0.85); play(1); const was = maze.look.throb; maze.respawn(); play(0.5);
  check(was > 0.4 && maze.look.throb < 0.2, `a retry starts without the red veins (${was.toFixed(2)} -> ${maze.look.throb.toFixed(2)})`);
}
{ // a bridge room has nothing to hide in, and the lesson about the planks agrees with what is said there
  const [, two] = M.ROOMS; fresh(); at(8, two.r0); st.reset(0); only('B6'); foot.torchOn = false; const e = foe('B6'); play(0.1);
  const near = (c, r) => { at(c, r); e.pos.set(cellX(c) + 8, 0, cellZ(r) + 0.1); st.go(e, 'search', foot.pos); e.sus = 0.2; Object.defineProperty(e, 'pathDist', { configurable: true, get: () => 8, set() {} }); story.taught.clear(); story.teachT = 0; const t = [maze.warning(), (play(1 / FPS), says())]; delete e.pathDist; e.pathDist = 8; return t; };
  const room = near(8, two.r0), hall = near(9, 21);
  check(room[0] && !/hide/i.test(room[0]) && /still/.test(room[0]) && /sneak across/.test(room[1]), `in a bridge room: "${room[0]}" with "${room[1]}"`);
  check(/Hide/.test(hall[0]), `in the galleries, where there are niches: "${hall[0]}"`);
}
{ // only keys and buttons are drawn as keys
  const bold = []; const grab = (id, ...t) => { for (const s of t.slice(0, 2)) for (const [, k] of String(s).matchAll(/<b>(.*?)<\/b>/g)) bold.push(k); };
  const lang = document.documentElement;
  for (const l of ['en', 'sv']) { lang.lang = l; for (const id of ['B2', 'W1']) { st.chasing = foe(id); maze.lessons(grab); } } st.chasing = null; lang.lang = 'en';
  check(bold.length && !bold.some((k) => /still/i.test(k)), `"stand still" is not drawn as a key (${[...new Set(bold)].join(', ')})`);
}

// ================================================================== the retry
{
  fresh(); at(8, 24); play(0.3); const W1 = foe('W1'); W1.why = 'light'; maze.relight = false; foot.torchOn = true;
  hud.radio('LAMPLIGHTER', 'a', 'An old line, before you were taken.'); play(0.2); hud.radio('LAMPLIGHTER', 'a', 'An old hint in the queue.');
  maze.caughtId = ''; maze.catchShot(W1); story.respawnAfter(W1);
  const seen = []; let light = null, last = '';
  play(16, keys(), (t) => {
    const f = +node('fade').style.opacity || 0, now = [f < 0.99 ? says() : '', box()].join('|');
    if (t > 0.75 && now !== last) { last = now; seen.push([+t.toFixed(1), ...now.split('|')]); }
    if (t > 1.05 && light === null) light = { adapt: foot.adapt, glow: foot.dim.intensity / TUNE.maze.dimLight };
  });
  const lesson = seen.find(([, p]) => p), voices = seen.filter(([, , b]) => b), toast = node('toast').textContent;
  check(/saw your light/.test(toast) && lesson && lesson[0] > 1.8 + 4.4, `the verdict ("${toast}") stands alone, the lesson comes after it (${lesson ? `at ${lesson[0]} s: "${lesson[1]}"` : 'never'})`);
  check(!voices.length, `what the radio was saying before is gone (${JSON.stringify(voices)})`);
  check(light.adapt === 1 && light.glow > 0.7, `as the black lifts the eye is already used to the dark (${JSON.stringify(light)})`);
}
{ // a story line not yet said is not lost with the old radio: it comes after the verdict
  fresh(); at(8, 24); hud.fired.delete('maze'); hud.radio('VESPER', 'x', 'A hint.'); hud.say('maze'); const W1 = foe('W1'); maze.catchShot(W1); story.respawnAfter(W1);
  const order = []; let on = ''; play(30, keys(), (t) => { if (box() !== on && (on = box())) order.push([+t.toFixed(1), on]); });
  const after = order.filter(([t]) => t > 0.8);
  check(after.length === 2 && after[0][0] > 6 && /Two kinds|Light is seen/.test(after[0][1]) && !order.some(([t, l]) => t > 0.8 && /hint/.test(l)), `the rules not yet heard come after the verdict (${JSON.stringify(after)})`);
}

// ================================================================== the objectives
{
  fresh(); const names = [];
  for (let k = 0; k < M.GATES.length; k++) { at(M.GATES[k][0], M.GATES[k][1] - 2); maze.gate = 0; play(0.1); names.push([M.GATES.length - k, goal()]); }
  check(!names.some(([left, t]) => left > 1 && /last/.test(t)) && names.some(([left, t]) => left === 2 && /handprints to the next door/.test(t)), `no door but the last is called the last (${names.map(([, t]) => t).join(' | ')})`);
  const hints = [...MAZE_HINTS.deep, ...MAZE_HINTS.lure].flat();
  check(!hints.some((t) => /last door|sista dörren|the last one|den sista/i.test(t)), `nor in what the voice says there (${hints.filter((t) => /last|sista/i.test(t)).join(' | ')})`);
}
{
  fresh(false); st.reset(0); only('w0'); maze.entered = true; maze.sinceEnter = 99; at(8, 5); play(0.2);
  const heard = []; let over = 0, named = 0, t0 = 0;
  play(20, keys({ y: 0.6 }), (t) => { if (M.rowOf(foot.pos.z) > 9) foot.pos.z = cellZ(9); if (heard.at(-1) !== goal()) heard.push(goal()); if (maze.scared) { t0 ||= t; if (!over && !maze.fear.busy) over = t; if (!named && /sleeper/.test(goal())) named = t; } });
  check(over > t0 && named >= over && heard.at(-1) === 'Get past the sleeper', `"Get past the sleeper" waits until the first scare is over (scare at ${t0.toFixed(1)} s, over at ${over.toFixed(1)}, named at ${named.toFixed(1)}: ${heard.join(' | ')})`);
}
{ // the climb's lesson stays in the caves
  fresh(); story.taught.clear(); story.taught.add('rope'); foot.place(M.HX, 0, M.CLIMB_Z - 20, 0); play(0.5); const below = says(); story.enterSky(); play(0.3);
  check(/reel yourself up/.test(below) && !/reel/.test(says()), `under the open sky nothing is said about the climb ("${below}" -> "${says()}")`);
}

console.log(failed ? `\n${failed} FAILED` : '\none thing at a time');
process.exit(failed ? 1 : 0);
