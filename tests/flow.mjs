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
globalThis.document = { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => any() }), getElementById: node, querySelectorAll: () => [], body: node('body'), documentElement: { lang: 'en' } };
globalThis.matchMedia = () => ({ matches: false });
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const THREE = await import('three');
const M = await import('../src/maze.js');
const { TUNE } = await import('../src/tuning.js');
const { OnFoot } = await import('../src/playerOnFoot.js');
const { Hud, RADIO_SCRIPT } = await import('../src/hud.js');
const { setLang } = await import('../src/i18n.js');
const { settings } = await import('../src/settings.js');
const { Story, loadRun, saveRun } = await import('../src/story.js');
const fs = await import('node:fs');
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

// ================================================================== the ending
// The ceremony itself (finale.js) is a stand-in that keeps its times: design/ending.md, "Beats".
{
  const T = { leave: [3.5], home: [5.5], ring: [7, 8.3, 9.6], drop: [10.6], beam: [13], sky: [14] };
  const card = node('endcard').classList, up = () => card.contains('show'), F = story.finale, sounds = [], calls = [], goal0 = F.goal.clone();
  for (const k of ['shardLeave', 'shardHome', 'ringLock', 'endFall', 'beamLight', 'endTheme', 'chainCreak', 'relic']) audio[k] = (...a) => sounds.push([+(story.last?.t ?? -1).toFixed(1), k, ...a]);
  let t = -1; const fallen = F.goal.clone().add(new THREE.Vector3(4, -9, 6)); F.look = fallen;   // a stand-in for where the falling thing is
  F.update = (time, whole, dt) => { if (t < 0) return; const was = t; t += dt; for (const k in T) T[k].forEach((at, i) => { if (was < at && t >= at) F.onBeat(k, i, F.goal); }); };
  F.start = (o) => { t = 0; calls.push(['start', o]); }; F.end = () => { t = -1; calls.push(['end']); }; F.reset = () => { t = -1; };
  const begin = ({ beacons = 0, lang = 'en', friends = [] } = {}) => {
    setLang(lang); t = -1; card.remove('show'); play(0.1); sounds.length = calls.length = 0; quiet(); hud.promptText = '?'; story.told = false;
    story.friends = () => friends; Object.assign(G, { phase: 'drive', cam: 'chase', chapter: 3, won: false, beacons, startTime: G.time - 754 }); story.caughtCount = 3;
    skiff.flight = true; skiff.pos.copy(F.goal).add(new THREE.Vector3(3, -4, 25)); story.finish();
  };
  // Until the card: every line as [from, to, text], in seconds after finish().
  const watch = (max = 90) => { const lines = []; let on = '', at = 0; play(max, keys(), () => { if (up()) { if (on) { lines.push([at, story.last.cardT, on]); on = ''; } return; } const now = box(), s = story.last?.t; if (now !== on) { if (on) lines.push([at, s, on]); on = now; at = s; } }); return lines; };
  const close = () => { card.remove('show'); play(0.2); };

  for (const lang of ['en', 'sv']) for (const beacons of [0, 4]) {
    begin({ beacons, lang }); const lines = watch(), who = lines.map((l) => l[2]), at = story.last.cardT, name = `${lang}, ${beacons} beacons`;
    const want = (lang === 'en' ? [/^It is home/, /climbed all the way/, /stars behind the sea/, /what year/, /fell asleep.*clock/, /stopped that winter.*Only you woke.*runs again/] : [/^Den är hemma/, /hela vägen upp/, /stjärnor bakom havet/, /vilket år/, /Samma vinter som du somnade.*Nu går min klocka/, /stannade den vintern.*Bara du vaknade.*går tiden/]).concat(beacons === 4 ? [/2480/, lang === 'en' ? /Lamplighter.*never came up/ : /Lykttändaren.*aldrig upp/] : []);
    check(who.length === want.length && want.every((r, i) => r.test(who[i])), `the last words in order (${name}): ${lines.map((l) => `${l[0].toFixed(1)} ${l[2]}`).join(' | ')}`);
    check(lines.every(([a, b, l]) => b - a > 3.9 && l.length / (b - a) < 15), `each stands long enough to be read (${name}: ${lines.map(([a, b]) => (b - a).toFixed(1)).join(', ')} s)`);
    check(lines[0][0] >= 5.5 && !lines.some(([a, b]) => a < 13 && b > 10.65), `nobody speaks before the shard is home, nor while the thing in the chains falls (${name})`);
    check(lines[2][0] - lines[1][1] >= 3 && lines[2][0] - lines[1][1] <= 4.2 && lines[2][0] > 20, `no words while the sky opens (${name}: ${(lines[2][0] - lines[1][1]).toFixed(1)} s)`);
    check(beacons === 4 ? at < 62 : at >= 36 && at <= 44.5, `the card comes when the last line has been read (${name}: ${at.toFixed(1)} s)`);
    const dark = node('end-dark').textContent;
    check(node('end-time').textContent === '12:34' && String(node('end-caught').textContent) === '3' && /^[04] (of|av) 4$/.test(node('end-beacons').textContent) && (beacons ? /All four.*lit|Alla fyra.*lyser/ : /still dark.*what year|fortfarande släckta.*vilket år/).test(dark), `the card tells how it went (${node('end-time').textContent}, ${node('end-caught').textContent}, ${node('end-beacons').textContent}: "${dark}")`);
    close();
  }
  { // the sounds, and what is left when the card is closed
    begin(); const start = calls[0]; watch(60); const got = sounds.map(([s, k, a]) => `${k}${k === 'ringLock' ? a : ''}`).join(), last = sounds.find(([, k]) => k === 'endTheme');
    check(got === 'shardLeave,shardHome,ringLock0,ringLock1,ringLock2,endFall,beamLight,endTheme' && last[2] === true, `every moment has its sound (${sounds.map(([s, k]) => `${s} ${k}`).join(', ')})`);
    const cry = sounds.find(([, k]) => k === 'endFall')[0]; check(cry >= 11 && cry <= 11.2, `it cries half a second after it lets go (${cry} s)`);
    check(start[0] === 'start' && start[1].calm === settings.calm && start[1].from.distanceTo(F.goal) < 27, `the shard leaves from the nose of the skiff at its berth (${start[1].from.distanceTo(F.goal).toFixed(1)} m from the anchor)`);
    const held = !!story.ending; close();
    check(held && !story.last && !story.ending && sounds.at(-1).slice(1).join() === 'endTheme,false' && !box() && !says(), 'the card closed: the theme ends, the skiff is yours, no words are left');
    play(3); check(!up() && !story.ending && F.goal.equals(goal0), 'and it does not come back');
  }
  { // the theme is ended also when it never began, or the music of the flight would stay silent
    begin(); t = -1; watch(60); const began = sounds.some(([, k]) => k === 'endTheme'); close();
    check(!began && sounds.filter(([, k]) => k === 'endTheme').map(([, , on]) => on).join() === 'false', 'a card that comes without the ceremony still ends the theme when it closes');
    check(!sounds.some(([, k]) => k === 'relic'), 'the old chord does not lie over the held note');
  }
  { // skipping, from every moment
    begin(); play(10.8); story.skip(); play(0.1); story.skip(); play(1.5); check(up() && !sounds.some(([, k]) => k === 'endFall'), 'a skip between the fall and the cry: no cry over the card'); close();
    begin(); play(2.5); story.skip(); play(0.1); const early = says(); story.skip(); play(0.1); check(!early && !up(), 'in the first three seconds nothing can be skipped');
    const bad = [];
    for (let s = 3.2; s < 43; s += 1.3) {
      begin(); play(s); story.skip(); play(0.2); const asked = says(), still = !up(); story.skip(); const fresh = story.cardFresh; play(0.6);
      const rest = [box(), says(), hud.queue.length].join(''); play(0.5);
      if (!(/^Press again to skip$/.test(asked) && still && up() && fresh && !story.cardFresh && rest === '0' && calls.at(-1)[0] === 'end' && sounds.at(-1).slice(1).join() === 'endTheme,true')) bad.push(`${s.toFixed(1)}: ${JSON.stringify([asked, still, up(), fresh, rest, calls.at(-1), sounds.at(-1)])}`);
      close(); if (story.last || story.ending || sounds.at(-1).slice(1).join() !== 'endTheme,false') bad.push(`${s.toFixed(1)}: not over`);
    }
    check(!bad.length, `two presses go to the card from any moment, with nothing left on the screen ${bad.slice(0, 3).join(' | ')}`);
    begin(); play(15); story.skip(); play(3.4); const gone = says(); story.skip(); play(0.2);
    check(!gone && !up() && /again/.test(says()), 'a second press after more than three seconds only asks again'); story.skip(); close();
    begin(); play(15); story.mobile = true; story.skip(); play(0.1); check(says() === 'Tap again to skip', `on a phone: "${says()}"`); story.mobile = false; story.skip(); close();
  }
  let path;
  { // the eye: down after the fall, up as the sky opens, back for the card. Reduced motion: cuts
    path = (calm) => { begin(); const ys = [], eyes = []; let leans = 0; play(43, keys(), () => { const g = story.gazeAt(1 / FPS, calm); if (g.equals(fallen)) leans++; else ys.push([story.last.t, g.y - F.goal.y]); eyes.push([story.last.t, story.eyeAt(calm).distanceTo(F.goal)]); }); close(); const y = (s) => ys.find(([a]) => a >= s)[1]; const e = (s) => eyes.find(([a]) => a >= s)[1]; return { start: y(5), leans: leans / FPS, back: +(e(42.8) - e(30)).toFixed(1), haste: +(Math.max(...eyes.map((v, i) => (i ? v[1] - eyes[i - 1][1] : 0))) * FPS).toFixed(2), sky: y(24), card: y(40), step: Math.max(...ys.map((v, i) => (i ? Math.abs(v[1] - ys[i - 1][1]) : 0))), stops: new Set(ys.map((v) => v[1])).size }; };
    const a = path(false), b = path(true);
    check(!a.start && a.leans > 3 && a.sky > 20 && Math.abs(a.card) < 0.5 && a.step < 1 && F.goal.equals(goal0), `the eye follows the fall and the sky and comes back (${JSON.stringify(a)})`);
    check(b.leans === 0 && b.back === 0 && b.sky > 20 && b.card === 0 && b.stops === 2, `with reduced motion it cuts, and does not lean (${JSON.stringify(b)})`);
  }
  { // the end does not stand still; with the beacons the eye goes back to the stars. Reduced motion: none of it
    const go = (calm) => { begin({ beacons: 4 }); let top = 0, end = 0, far = 0; play(58, keys(), () => { if (story.last.t < 43 || up()) return; end = story.gazeAt(1 / FPS, calm).y - F.goal.y; top = Math.max(top, end); far = story.eyeAt(calm).distanceTo(story.ending.eye); }); play(2); const on = up(); close(); return { on, top: +top.toFixed(1), end: +end.toFixed(1), far: +far.toFixed(1) }; };
    const one = path(false), a = go(false), b = go(true);
    check(one.back > 3 && one.haste < 1.4, `from 33 s the eye draws slowly back (${one.back} m before the card, at most ${one.haste} m a second)`);
    check(a.on && a.top > 20 && a.end < 1.5 && a.far > 8 && b.top === 0 && b.far === 0, `while the beacons speak it rises to the stars again, and is back for the card (${JSON.stringify(a)}); with reduced motion it stays (${JSON.stringify(b)})`);
  }
  { // who the voice was
    begin({ beacons: 4 }); const who = []; play(57, keys(), () => { const w = box() && node('radio-who').textContent; if (w && who.at(-1) !== w) who.push(w); }); play(3); close();
    check(/^Unknown voice/.test(who[1]) && who.at(-1) === 'Lamplighter' && who.filter((w) => w === 'Lamplighter').length === 1, `the unknown voice gets its name with the last line (${who.join(' | ')})`);
  }
  { // the keys of the flight are told before the first ring only: after it something hangs where the words stand
    G.won = false; Object.assign(G, { phase: 'drive', cam: 'chase', chapter: 3 }); Object.assign(story, { last: null, ending: null, way: 0 }); skiff.pos.copy(F.path[0]).setZ(F.path[0].z - 60); play(0.2); const before = says();
    story.way = 1; play(0.2); const after = says(); story.way = 0; skiff.pos.copy(F.goal).setZ(F.goal.z - 120); play(0.2);
    check(/WASD/.test(before) && !after && !says(), `the keys of the flight go with the first ring, flown through or past ("${before}" -> "${after}" and "${says()}")`);
  }
  { // the page lost in the middle of the ceremony: the saved run is still there. With the card it is done with
    begin(); G.won = false; G.chapter = 3; saveRun(story); G.won = true; play(20); const mid = loadRun(); watch(60); const done = loadRun(); close();
    check(mid?.chapter === 3 && done === null, `the saved run stays until the card comes (in the ceremony: ${JSON.stringify(mid)}, after: ${JSON.stringify(done)})`);
  }
  { // a friend finds a beacon while the card is up
    begin({ beacons: 1 }); watch(60); const was = node('end-beacons').textContent; G.beacons = 2; story.cardText(); check(was === '1 of 4' && node('end-beacons').textContent === '2 of 4' && /^Two/.test(node('end-dark').textContent), 'the card can be told anew while it is up'); close();
  }
  { // two arrive side by side at the same moment, from any side and any distance: never the same berth
    const bad = []; let least = 99;
    for (let side = 0; side < 6.28; side += 0.4) for (const gap of [0, 0.02, 0.1, 0.2, 0.3, 0.4]) {
      const at = (a) => F.goal.clone().add(new THREE.Vector3(Math.sin(a) * 25.5, -4, Math.cos(a) * 25.5)), two = [side, side + gap].map(at);
      // each finishes seeing the other where he is; then both glide in, and until the shard leaves the second makes room
      const ends = [0, 1].map((k) => { begin({ friends: [{ pos: two[1 - k], first: k === 1 }] }); story.ending = null; skiff.pos.copy(two[k]); story.finish(); const e = story.ending; close(); return e; });
      for (let i = 0; i < 80; i++) { [0, 1].forEach((k) => two[k].lerp(ends[k].berth, 0.08)); const b = ends[1]; story.friends = () => [{ pos: two[0], first: true }]; if (b.berth.distanceTo(two[0]) < 9) story.settle?.(b); }
      const d = ends[0].berth.distanceTo(ends[1].berth); least = Math.min(least, d); if (d < 8) bad.push(`${side.toFixed(1)}/${gap}: ${d.toFixed(1)}`);
    }
    check(!bad.length, `two who arrive side by side get a berth each (never nearer than ${least.toFixed(1)} m) ${bad.slice(0, 4).join(', ')}`);
  }
  { // after the end: near a beacon still dark the scan is told
    world.hiddens.push({ id: 1, kind: 'beacon', revealed: false, taken: false, mesh: { position: skiff.pos.clone().add(new THREE.Vector3(20, 0, 0)) } });
    begin(); story.skip(); play(4); story.skip(); play(0.1); story.skip(); play(1); close(); world.hiddens.at(-1).mesh.position.copy(skiff.pos); play(0.3); const near = says(); world.hiddens.at(-1).revealed = true; play(0.3);
    check(/dark beacon is near.*Q/.test(near) && !says(), `near a beacon still dark: "${near}"`); world.hiddens.pop();
  }
  { // nothing before the end gives the year away
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    check(!/2480/.test(html) && !/2480/.test(readme) && !/2480/.test(JSON.stringify([RADIO_SCRIPT, MAZE_HINTS])), 'the year is told by the beacons and nowhere before');
  }
  { // a friend already lies at the berth
    begin(); const one = story.ending.berth.clone(); close(); begin({ friends: [{ pos: one, first: false }] }); const two = story.ending.berth.clone(); close();
    check(one.distanceTo(two) >= 9 && Math.abs(two.distanceTo(F.goal) - one.distanceTo(F.goal)) < 0.1, `a friend at the berth: yours is beside it, as near the anchor (${one.distanceTo(two).toFixed(1)} m apart)`);
  }
  { // the fourth beacon found after the end is not for nothing, and is told once
    begin({ beacons: 3 }); watch(60); const dark = node('end-dark').textContent; close(); G.beacons = 4; const said = []; play(20, keys(), () => { if (box() && said.at(-1) !== box()) said.push(box()); });
    check(/^One memory beacon is still dark/.test(dark) && said.length === 2 && /2480/.test(said[0]) && /Lamplighter/.test(said[1]), `three beacons: "${dark}"; the fourth found afterwards: ${said.join(' | ')}`);
  }
  { // before it: the chains, and the thread through the other lines
    G.won = false; Object.assign(G, { phase: 'drive', chapter: 3 }); Object.assign(story, { last: null, ending: null, way: 1, creaks: 0, creakT: 1.5 }); skiff.pos.copy(F.goal).setZ(F.goal.z - 300); sounds.length = 0; play(8); const before = sounds.length; story.way = 2; play(30);
    check(!before && sounds.length === 2 && sounds.every(([, k, pan, vol]) => k === 'chainCreak' && Math.abs(pan) <= 1 && vol === 1), `from the second ring the chains creak, twice (${sounds.length})`);
    const all = Object.values(RADIO_SCRIPT).flat(), vesper = all.filter(([w]) => w === 'VESPER').map((l) => l.slice(1).join(' ')).join(' ');
    check(!/first key|första nyckeln/i.test(vesper) && /missing/.test(RADIO_SCRIPT.relic[0][2]) && !/2480|forty|fyrtio|winters|vintrar/i.test(vesper), 'the shard is the missing piece, and Vesper never knows how long it has been');
  }
  setLang('en');
}

console.log(failed ? `\n${failed} FAILED` : '\none thing at a time');
process.exit(failed ? 1 : 0);
