// A broken, old or hostile player must never stop the game, change its rules or take its goals.
// First the gate and the door in Node, then the game: over the local channel, as host and as guest over a made-up Peer.
// Last the start screen and the loop's own small promises, which need a page but no second machine.
// Run: node tests/hostile.mjs   (about two minutes with software rendering)
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { clean, cleanName, Limiter } from '../src/netGuard.js';
let bad = 0;
const check = (c, msg) => { if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', msg); };
const good = {
  hello: { c: 1, n: 'Ada' }, welcome: { mode: 'coop', shattered: [0], revealed: [1], taken: [2], relic: false },
  state: { m: 1, c: 1, n: 'Ada', g: 2, p: [1, 2, 3], r: [0, 20, 0], pw: 1, b: 0.5, f: [1, 2, 3, 9], t: 1, s: 'run', q: 0, w: 'maze', z: 0 },
  scan: { o: [1, 2, 3] }, sonic: { o: [1, 2, 3], d: [0, 0, -4] }, throw: { o: [1, 2, 3], y: 7, p: 0.2 }, shatter: { i: 3 }, take: { i: 3 }, fell: { i: 'w1', o: [1, 2, 3] },
  relic: {}, caught: {}, bye: {}, ping: {}, full: {},
};
const hole = (...at) => { const a = []; at.forEach(([i, v]) => { a[i] = v; }); return a; };   // an array with gaps: the local channel can carry one
const HOLE = hole([0, 1], [2, 3]);   // three long, two numbers
const JUNK = [undefined, null, NaN, Infinity, -1e308, 1e9, -1, 1.5, '', 'x'.repeat(1e5), '__proto__', 'constructor', true, [], {}, [null, null, null], [NaN, 1, 2], ['1', '2', '3'], [1e300, 1e300, 1e300], Array(1e5).fill(7), { length: 3, 0: 1 }, [[1], [2], [3]], { toString: 1, valueOf: 1 }, HOLE];

// ---- the gate
{
  const sane = (v) => (typeof v === 'number' ? Number.isFinite(v) && Math.abs(v) <= 5000 : typeof v === 'string' ? v.length <= 40 : Array.isArray(v) ? v.length <= 200 && Array.from(v).every(sane) : v === null || typeof v === 'boolean');
  let wrong = 0, n = 0;
  const pass = (d) => { n++; const c = clean(d); if (c && !Object.values(c).every(sane)) wrong++; return c; };
  for (const [k, d] of Object.entries(good)) {
    if (!pass({ k, ...d })) { wrong++; console.log('       refused a good', k); }
    for (const f of Object.keys(d)) for (const j of JUNK) { pass({ k, ...d, [f]: j }); if (Array.isArray(d[f])) d[f].forEach((_, i) => pass({ k, ...d, [f]: d[f].with(i, j) })); }
  }
  for (const j of JUNK) { pass(j); pass({ k: j }); }
  check(wrong === 0, `${n} messages, right and wrong: nothing unknown or endless gets through`);
  check(clean({ k: '__proto__' }) === null && clean({ k: 'constructor' }) === null && clean(JSON.parse('{"k":"bye","__proto__":{"x":1},"evil":1}')).evil === undefined, 'odd kinds and extra fields are left out');
  check(Math.abs(clean({ k: 'state', ...good.state }).r[1] - Math.atan2(Math.sin(20), Math.cos(20))) < 1e-9, 'a heading of several turns is wrapped, not cut off');
  check(clean({ k: 'welcome', mode: 'toString' }) === null && clean({ k: 'welcome', mode: 'hunted' }) === null, 'only the modes that exist');
  check(cleanName('a\u202eb\u0000c' + 'd'.repeat(50)) === 'abc' + 'd'.repeat(11) && cleanName('Åsa Öberg') === 'Åsa Öberg' && [...cleanName('a' + '\u0301'.repeat(99))].length <= 3 && cleanName({}) === '', 'names: 14 letters, no control characters');
  check(clean({ k: 'scan', o: HOLE }) === null && clean({ k: 'state', ...good.state, r: HOLE }) === null && clean({ k: 'state', ...good.state, f: hole([0, 1], [2, 3], [3, 0]) }).f === null
    && clean({ k: 'welcome', ...good.welcome, taken: hole([0, 5], [2, 3]) }).taken.join() === '5,3', 'a list with a hole in it is not three numbers, and the hole is no entry');
  const fell = (d) => clean({ k: 'fell', ...d });
  check(['w0', 'b1', 'W2', 'B3'].every((i) => fell({ i })?.i === i) && [' w0', 'x1', 'w', 'w10', 'ww', 'W_', 7, null, 'constructor'].every((i) => fell({ i }) === null), 'a fallen beast is named by one letter and one digit, nothing else');
  const where = (o) => { const d = fell({ i: 'w0', o }); return d && (d.o ? d.o.join() : 'nowhere'); };
  check(where(undefined) === 'nowhere' && where(null) === 'nowhere' && where([1, 2, 3]) === '1,2,3' && where([1, 2]) === null && where('here') === null && where(HOLE) === null && where([1e9, 0, 0]) === '5000,0,0',
    'where it fell: three numbers inside the world, or nothing');
  const L = new Limiter(); let through = 0;
  for (let i = 0; i < 1000; i++) if (L.allow('x', 'sonic', i)) through++;
  check(through <= 3, `1000 sonic pulses in a second: ${through} get in`);
  let lost = 0; for (let i = 0; i < 300; i++) if (!L.allow('y', 'state', 5000 + i * 66)) lost++; for (let i = 0; i < 60; i++) if (!L.allow('y', 'state', 30000)) lost++;
  check(lost === 0, 'an honest friend, also after a stall of four seconds, loses nothing');
}

// ---- the door: src/network.js itself, with a made-up Peer and a clock that is moved by hand
{
  const keep = { setTimeout, setInterval };
  let t = 0; const due = [];
  globalThis.setTimeout = (run, ms = 0) => { due.push({ at: t + ms, run }); return 0; };
  globalThis.setInterval = (run, ms) => { due.push({ at: t + ms, run, every: ms }); return 0; };
  performance.now = () => t;
  Object.assign(globalThis, { location: { search: '' }, addEventListener() {} });
  // ms go by: every timer that falls due runs, in order, and what it started gets its turn
  const pass = async (ms) => {
    for (const end = t + ms; ;) {
      const e = due.filter((d) => d.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!e) { t = end; break; }
      t = e.at; if (e.every) e.at += e.every; else due.splice(due.indexOf(e), 1);
      e.run(); await null;
    }
    await null;
  };
  class Bus { constructor() { this.h = {}; } on(k, f) { (this.h[k] ||= []).push(f); return this; } emit(k, v) { for (const f of this.h[k] || []) f(v); } }
  class Conn extends Bus {
    constructor(peer, serialization = 'json') { super(); Object.assign(this, { peer, serialization, open: false, shut: false, sent: [] }); }
    send(d) { this.sent.push(d.k); }
    close() { const was = this.open; this.open = false; this.shut = true; if (was) this.emit('close'); }
    opens() { this.open = true; this.emit('open'); return this; }
    says(d) { this.emit('data', d); return this; }
  }
  let peer;   // the last Peer the game made; connect() without a format gets PeerJS's own, as in the real library
  globalThis.window = { Peer: class extends Bus { constructor(id) { super(); this.id = id; peer = this; } connect(to, o = {}) { return (this.out = new Conn(to, o.serialization || 'binary')); } reconnect() {} destroy() {} } };
  const { Net } = await import('../src/network.js');
  const room = async () => { const net = new Net(), opened = net.host('ABCD'); peer.emit('open'); await opened; const host = peer; return { net, knock: (id, format) => { const c = new Conn(id, format); host.emit('connection', c); return c; } }; };
  const hello = { k: 'hello', c: 1, n: 'A' };
  try {
    {
      const { net, knock } = await room(), eve = knock('eve', 'binary'), ada = knock('ada').opens().says(hello);
      check(eve.shut && !net.conns.has('eve') && net.conns.get('ada')?.ok === true && !ada.shut, "a link in PeerJS's own packed format is shut at the door, before it can open; one that speaks JSON comes in");
    }
    {
      const { net, knock } = await room(), slow = knock('slow'); await pass(15000);
      const kept = net.conns.has('slow'); slow.opens().says(hello);
      check(kept && net.conns.get('slow')?.ok === true, 'a link that takes fifteen seconds to open is still let in');
      const never = knock('never'); await pass(21000);
      check(!net.conns.has('never') && never.shut, 'one that never opens is given up after twenty');
    }
    {
      const { net, knock } = await room(); for (let i = 0; i < 6; i++) knock('mute' + i).opens();
      const bo = knock('bo').opens().says(hello);
      check(net.conns.get('bo')?.ok === true && !bo.sent.includes('full') && net.conns.size <= 5, `six links that say nothing do not fill the room: a friend still gets in (${net.conns.size} links kept)`);
      knock('cy').opens().says(hello); knock('di').opens().says(hello); const ed = knock('ed').opens().says(hello);
      check(net.guests === 3 && ed.sent.join() === 'full' && !net.conns.has('ed'), 'three friends are in: the fourth is told that the room is full');
    }
    {
      const { net, knock } = await room(); knock('a').opens().says(hello); knock('b').opens().says(hello);
      const c = knock('c').opens(), d = knock('d').opens(); c.says(hello); d.says(hello); await pass(600);
      check(net.guests === 3 && net.conns.get('c')?.ok === true && d.sent.join() === 'full' && d.shut && !net.conns.has('d'), 'two at the door and one place left: the second to say hello is told that the room is full');
    }
    {
      const net = new Net(), joined = net.join('ABCD'); peer.emit('open', 'me-1'); const mine = peer, link = mine.out;
      link.opens().says({ k: 'welcome', id: 'host', mode: 'coop' }); await joined;
      const stray = new Conn('stranger', 'binary'); mine.emit('connection', stray);
      check(link.serialization === 'json' && net.connected && stray.shut, 'a guest asks the host for JSON, and shuts whoever calls him: only the host has reason to');
    }
  } catch (e) { check(false, `the door: stopped, ${String(e.message).split('\n')[0]}`); }
  Object.assign(globalThis, keep); delete performance.now; delete globalThis.window; delete globalThis.location; delete globalThis.addEventListener;
}

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(0), port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const pages = [];
const open = async (query, init, view = { width: 240, height: 135 }) => {
  const page = await browser.newPage({ viewport: view }), errors = []; pages.push(page);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (init) { await page.route('**/peerjs.min.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' })); await page.addInitScript(init); }
  await page.goto(`http://localhost:${port}/${query}`, { timeout: 180000 }); await page.waitForFunction(() => window.__aetheris, null, { timeout: 180000 });
  // the junk, built inside the page: NaN and the like do not survive the way there
  await page.evaluate(([good, junk]) => {
    window.good = good;
    window.junk = (0, eval)(junk);
    window.storm = (send, kinds) => { let n = 0; for (const [k, d] of Object.entries(good)) if (kinds.includes(k)) for (const f of Object.keys(d)) for (const j of window.junk) { send({ k, ...d, [f]: j }); n++; } for (const j of window.junk) { send(j); send({ k: j }); n += 2; } return n; };
    window.look = () => { const a = __aetheris; return JSON.stringify([a.G.mode, a.world.relic.taken, a.G.beacons, a.G.chapter, a.G.won, a.world.hiddens.filter((h) => h.taken).length]); };
    window.sane = () => { const a = __aetheris; return a.camera.matrixWorld.elements.every(Number.isFinite) && a.skiff.pos.toArray().every(Number.isFinite); };
    // seconds of the game's own time, in whole frames
    window.wait = (s) => new Promise((done) => { const t0 = __aetheris.G.time, f = () => (__aetheris.G.time - t0 >= s ? done() : requestAnimationFrame(f)); f(); });
  }, [good, `[${JUNK.map((j) => (typeof j === 'number' ? String(j) : j === HOLE ? '[1,,3]' : Array.isArray(j) && j.length === 3 && Number.isNaN(j[0]) ? '[NaN,1,2]' : typeof j === 'string' && j.length > 1e4 ? '"x".repeat(1e5)' : Array.isArray(j) && j.length > 1e4 ? 'Array(1e5).fill(7)' : j === undefined ? 'undefined' : JSON.stringify(j))).join(',')}]`]);
  const ev = (f, a) => page.evaluate(f, a);
  const alive = async (label) => {   // the game still draws, and time still goes
    const t = await ev(() => __aetheris.G.time); let ok = true;
    await page.waitForFunction((t) => __aetheris.G.time > t + 0.25, t, { timeout: 25000 }).catch(() => { ok = false; });
    check(ok && await ev(() => window.sane()) && errors.length === 0, `${label}: the game goes on, no errors ${[...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300)}`);
  };
  return { page, ev, alive, errors };
};
// One wait that runs out must not take every later check with it: it is written down and the next part starts.
const part = async (name, run) => {
  try { await run(); } catch (e) { check(false, `${name}: stopped, ${String(e.message).split('\n')[0]}`); }
  for (const p of pages.splice(0)) await p.close().catch(() => {});
};
const drive = () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.G.cam = 'chase'; };
const down = () => { const a = __aetheris; a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(1200, 0, 0); a.story.enterHollow(); };   // on foot at the top of the Hollow
const REST = Object.keys(good).filter((k) => k !== 'bye');

// ---- 1. over the local channel, as host
await part('over the local channel', async () => {
  const { page, ev, alive } = await open('?net=local');
  await page.click('#create'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit');
  const told = await ev(() => document.getElementById('toast').textContent);
  check(/the room name at the top to copy/.test(told), `the host is told where the room name is, on a phone as on a computer ("${told}")`);
  await ev(drive);
  const before = await ev(() => window.look());
  // Where the page may not write to the clipboard (plain http on a home network) the invitation is shown instead.
  const invite = await ev(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); document.getElementById('room').click(); return [document.getElementById('toast').textContent, __aetheris.net.room]; });
  check(/^http.*[?&]room=[A-Z]{4}$/.test(invite[0]) && invite[0].endsWith('room=' + invite[1]), `the room name gives the invitation without a clipboard too ("${invite[0].slice(0, 60)}")`);
  await ev(async () => {
    const prefix = /PREFIX = '([^']+)'/.exec(await (await fetch('/src/network.js')).text())[1];
    const ch = window.ch = new BroadcastChannel(prefix + __aetheris.net.room);
    window.say = (id, d) => ch.postMessage({ id, ...d });
    // where a friend says he is: in his skiff at p, or on foot there
    window.at = (id, p, more = {}) => window.say(id, { ...window.good.state, k: 'state', m: 0, f: null, p, w: 'canyon', ...more });
    window.afoot = (id, p, w) => window.at(id, p, { m: 1, f: [...p, 0], w });
    ch.postMessage({ k: 'hello', id: 'p-evil', c: 1, n: 'Eve' });
  });
  await alive('one hello'); check(await ev(() => __aetheris.remotes.map.size) === 1, 'the friend is there');
  await ev((kinds) => { const say = (d) => window.ch.postMessage(d && typeof d === 'object' && !Array.isArray(d) ? { id: 'p-evil', ...d } : d); window.storm(say, kinds); for (const id of ['__proto__', 'constructor', '', 7, null, {}, 'x'.repeat(1e5)]) window.ch.postMessage({ ...window.good.state, k: 'state', id }); }, REST);
  await alive('every field wrong, over the channel');
  check(await ev(() => window.look()) === before, 'mode, shard, beacons and chapter are as they were');
  check(await ev(() => __aetheris.remotes.map.size) === 1, 'no ghosts with odd ids');
  // From afar nobody takes the shard or a beacon; beside it, a friend does.
  await ev(() => { const w = __aetheris.world, s = { ...window.good.state, k: 'state', id: 'p-evil' }; window.ch.postMessage({ ...s, f: [0, 0, 0, 0] }); window.ch.postMessage({ k: 'relic', id: 'p-evil' }); w.hiddens.forEach((h) => window.ch.postMessage({ k: 'take', i: h.id, id: 'p-evil' })); });
  await alive('takes everything from afar'); check(await ev(() => window.look()) === before, 'nothing is taken from afar');
  await ev(() => { const p = __aetheris.world.relic.pos; window.ch.postMessage({ ...window.good.state, k: 'state', id: 'p-evil', f: [p.x + 2, p.y, p.z, 0] }); window.ch.postMessage({ k: 'relic', id: 'p-evil' }); });
  await page.waitForFunction(() => __aetheris.world.relic.taken, null, { timeout: 10000 }).then(() => check(true, 'a friend beside the shard takes it'), () => check(false, 'a friend beside the shard takes it'));

  // ---- two new friends, who play by the rules of the gate and lie about where things happen
  await ev(() => { window.say('p-evil', { k: 'bye' }); window.say('p-far', { k: 'hello', c: 2, n: 'Far' }); window.say('p-bo', { k: 'hello', c: 3, n: 'Bo' }); });
  const lied = await ev(async () => {
    const a = __aetheris, S = a.skiff.pos.toArray(), by = [S[0] + 6, S[1], S[2] - 8];
    const shown = () => ({ scan: a.tools.scans[1].life > 0 || a.tools.scans[2].life > 0, pulse: a.tools.pulses.some((p) => !p.local) });
    await window.wait(1.3); a.tools.scans[1].life = a.tools.scans[2].life = 0;   // what the storm left behind is gone
    window.at('p-far', [S[0], S[1], S[2] + 400]); window.say('p-far', { k: 'scan', o: S }); window.say('p-far', { k: 'sonic', o: S, d: [0, 0, -1] });
    await window.wait(0.15); const far = shown();
    window.at('p-bo', by); window.say('p-bo', { k: 'scan', o: by }); window.say('p-bo', { k: 'sonic', o: by, d: [0, 0, -1] });
    await window.wait(0.15); return { far, near: shown() };
  });
  check(!lied.far.scan && !lied.far.pulse, 'a scan and a pulse that claim to start beside you, from a friend who is 400 m away: neither is shown or heard');
  check(lied.near.scan && lied.near.pulse, 'the same from a friend who is where he says: both are shown');
  const mark = await ev(async () => {
    const a = __aetheris, S = a.skiff.pos.toArray(), shown = () => document.getElementById('marker3').style.display !== 'none';
    window.say('p-far', { k: 'bye' }); window.at('p-bo', [S[0], S[1], S[2] - 60]); await window.wait(0.4); const level = shown();
    window.afoot('p-bo', [1200, 30, -4], 'caves'); await window.wait(0.4); const below = shown();
    window.at('p-bo', [S[0], S[1], S[2] - 60]); await window.wait(0.2);
    return { level, below };
  });
  check(mark.level && !mark.below, `a name marker for a friend in the canyon (${mark.level}), none through the rock for one who is down in the caves (${mark.below})`);
  const lines = await ev(async () => {
    const a = __aetheris, said = [], toast = a.hud.toast.bind(a.hud), S = a.skiff.pos.toArray();
    a.hud.toast = (t) => { said.push(t); toast(t); };
    for (let i = 0; i < 30; i++) window.at('p-bo', [S[0], S[1], S[2] - 60], { z: i % 2 ? 0 : 1 });
    await window.wait(0.3); a.hud.toast = toast;
    return said.filter((t) => /paused|is back/.test(t)).length;
  });
  check(lines === 1, `a friend who flickers between paused and back thirty times is announced once (${lines} lines)`);
  const rise = await ev(() => new Promise((done) => {
    const a = __aetheris, S = a.skiff.pos, y0 = S.y, t0 = a.G.time; let top = y0;
    a.G.mode = 'clash';
    window.at('p-bo', [S.x, S.y - 4, S.z]); for (let i = 0; i < 2; i++) window.say('p-bo', { k: 'sonic', o: [S.x, S.y - 5, S.z], d: [0, 1, 0] });
    const tick = () => { top = Math.max(top, S.y); if (a.G.time - t0 < 2.5) requestAnimationFrame(tick); else { a.G.mode = 'coop'; done(top - y0); } };
    requestAnimationFrame(tick);
  }));
  check(rise < 6, `in Clash two pulses from straight below lift the skiff ${rise.toFixed(1)} m, not tens of metres`);

  // ---- down in the maze: a beast that "fell", and a stone that "was thrown"
  await ev(down);
  const fell = await ev(async () => {
    const a = __aetheris, M = a.mazeLib, here = [M.cellX(8), 0, M.cellZ(5)], ids = M.ENEMIES.map((e) => e.id), got = [];
    a.foot.place(M.cellX(8), 0, M.cellZ(3), 0);
    a.story.maze.friendFell = (id, at) => got.push(id + (at ? ' at ' + at.toArray().join() : ''));
    window.at('p-bo', [0, 0, -900], { w: 'city' }); for (const i of ids) window.say('p-bo', { k: 'fell', i });
    await window.wait(0.2); const away = got.length;
    window.afoot('p-bo', here, 'maze'); for (const i of ids) window.say('p-bo', { k: 'fell', i, o: [1201.26, -3, -203.44] });
    await window.wait(0.2);
    return { away, there: got.slice(away), all: ids.length };
  });
  check(fell.away === 0, `a friend who is not in the maze cannot make your beasts fall (${fell.away} of ${fell.all} got through)`);
  check(fell.there.join() === 'w0 at 1201.26,-3,-203.44', `one who is: one beast in five seconds, with the place of the edge (${fell.there.length} of ${fell.all}: ${fell.there.join('; ').slice(0, 80)})`);
  const sent = await ev(async () => {
    const a = __aetheris, got = []; window.ch.onmessage = (e) => got.push(e.data);
    a.story.maze.onFell('W1', a.foot.pos.clone().set(1201.26, -3.04, -203.449)); a.story.maze.onFell('B2');
    await window.wait(0.1); window.ch.onmessage = null;
    return got.filter((d) => d.k === 'fell').map((d) => JSON.stringify([d.i, d.o ?? 0])).join(' ');
  });
  check(sent === '["W1",[1201.3,-3,-203.4]] ["B2",0]', `a beast of yours that falls is told to the others with the place of the edge, where it is known (${sent})`);
  const thrown = await ev(async () => {
    const a = __aetheris, M = a.mazeLib, me = a.foot.pos.toArray(), far = [M.cellX(8), 0, M.cellZ(25)], by = [me[0] + 2, 0, me[2]];
    const ghosts = () => a.story.maze.stones.flying.filter((s) => s.ghost).length;
    window.afoot('p-bo', far, 'maze'); window.say('p-bo', { k: 'throw', o: [me[0], 1.5, me[2]], y: 0, p: 0.2 });
    await window.wait(0.1); const lie = ghosts();
    window.afoot('p-bo', by, 'maze'); window.say('p-bo', { k: 'throw', o: [by[0], 1.5, by[2]], y: 0, p: 0.2 });
    await window.wait(0.1); return { lie, real: ghosts() };
  });
  check(thrown.lie === 0 && thrown.real === 1, `a stone "thrown beside you" by a friend 88 m away never flies (${thrown.lie}); one thrown where he stands does (${thrown.real})`);
  await alive('after the lies');
});

// ---- a fake PeerJS: window.net_ holds the ends the test talks through
const fakePeer = () => {
  class Bus { constructor() { this.h = {}; } on(k, f) { (this.h[k] ||= []).push(f); return this; } emit(k, v) { for (const f of this.h[k] || []) f(v); } }
  class Conn extends Bus { constructor(peer) { super(); this.peer = peer; this.open = true; this.serialization = 'json'; this.sent = []; } send(d) { this.sent.push(structuredClone(d)); } close() { if (!this.open) return; this.open = false; setTimeout(() => this.emit('close')); } }
  const net_ = window.net_ = { peers: [], Conn };
  Object.defineProperty(window, 'Peer', { writable: false, value: class extends Bus {
    constructor(id) { super(); this.id = id || 'me-1'; net_.peers.push(this); net_.peer = this; if (!net_.down) setTimeout(() => this.emit('open', this.id), 5); }
    connect(to) { const c = net_.toHost = new Conn(to); if (!net_.silent) setTimeout(() => { c.emit('open'); if (!net_.mute) setTimeout(() => c.emit('data', { ...window.good.welcome, k: 'welcome', id: 'host' }), 5); }, 5); return c; }
    reconnect() {} destroy() { this.gone = true; }
  } });
  net_.guest = (id, hello = true) => { const c = new Conn(id); net_.peer.emit('connection', c); c.emit('open'); if (hello) c.emit('data', { k: 'hello', c: 1, n: id }); return c; };
};

// ---- 2. as host
await part('as host', async () => {
  const { page, ev, alive } = await open('', fakePeer);
  await page.click('#create'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit'); await ev(drive);
  const before = await ev(() => window.look());
  await ev((kinds) => { const a = window.A = net_.guest('ada'), e = window.E = net_.guest('eve'); a.sent.length = 0; window.storm((d) => e.emit('data', d), kinds); }, REST);
  await alive('a hostile guest'); check(await ev(() => window.look()) === before, 'a guest cannot set the mode or take the goals');
  const relayed = await ev(() => { const s = window.A.sent; return { n: s.length, ids: [...new Set(s.map((d) => d.id))].sort().join(), kinds: [...new Set(s.map((d) => d.k))], big: Math.max(...s.map((d) => JSON.stringify(d).length)) }; });
  check(!relayed.kinds.includes('welcome') && !relayed.kinds.includes('full') && relayed.ids.split(',').every((i) => ['eve', 'host'].includes(i)) && relayed.big < 2000, `the host passes on checked messages only (${relayed.n}, the longest ${relayed.big} characters)`);
  const r = await ev(() => {
    const out = {}; const s = window.A.sent; s.length = 0;
    window.E.emit('data', { ...window.good.state, k: 'state', id: 'ada' }); out.stamp = s.at(-1)?.id;
    const twin = net_.guest('ada'), fake = net_.guest('host'); out.twin = __aetheris.net.conns.get('ada').conn === window.A && !__aetheris.net.conns.has('host');
    const c = net_.guest('carl'), d = net_.guest('dora'); out.full = d.sent.map((x) => x.k).join(); out.size = __aetheris.net.conns.size;
    c.close(); return out;
  });
  check(r.stamp === 'eve', 'nobody can speak in another name'); check(r.twin, 'nor take over another place, or call himself host'); check(r.full === 'full' && r.size === 3, 'a fourth friend is told that the room is full');
  await page.waitForFunction(() => __aetheris.net.conns.size === 2);
  const q = await ev(async () => { const s = net_.guest('mute', false); s.emit('data', { ...window.good.state, k: 'state' }); const early = __aetheris.remotes.map.has('mute'), heard = s.sent.length; await new Promise((f) => setTimeout(f, 6500)); return { early, heard, gone: !__aetheris.net.conns.has('mute') }; });
  check(!q.early && !q.heard && q.gone, 'without a hello: nothing in, nothing out, and the door shuts');
  const s = await ev(async () => { const keep = setInterval(() => window.A.emit('data', { k: 'ping' }), 1000); await new Promise((f) => setTimeout(f, 12500)); clearInterval(keep); return [...__aetheris.remotes.map.keys()].join(); });
  check(s === 'ada', `silent for ten seconds is gone, one that pings stays (${s})`);
  await alive('after all that');
});

// ---- 3. as guest
await part('as guest', async () => {
  const { page, ev, alive } = await open('?room=ABCD', fakePeer);
  await ev(() => { net_.down = true; }); await page.click('#join');
  check(await ev(() => document.getElementById('join').textContent).then((t) => /Cancel|Avbryt/.test(t)), 'while joining, the button cancels');
  await page.waitForTimeout(800); await page.click('#join'); await page.waitForFunction(() => !document.getElementById('solo').disabled);
  check(await ev(() => __aetheris.G.phase) === 'lobby', 'cancelled, back at the start');
  await ev(() => { net_.down = false; }); await page.click('#join'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit', null, { timeout: 30000 }); await ev(drive);
  const before = await ev(() => window.look());
  await ev(() => { const c = net_.toHost; for (const id of ['eve', undefined]) c.emit('data', { k: 'welcome', id: id ?? 'eve', mode: 'clash', taken: [0, 1, 2, 3], relic: true, shattered: [], revealed: [] }); });
  await ev((kinds) => window.storm((d) => net_.toHost.emit('data', d && typeof d === 'object' && !Array.isArray(d) ? { id: 'eve', ...d } : d), kinds), REST.filter((k) => k !== 'full'));
  await alive('a hostile friend by way of the host'); check(await ev(() => window.look()) === before, 'only the host can say what has been taken');
  await ev(() => net_.toHost.close()); await page.waitForFunction(() => __aetheris.net.retrying, null, { timeout: 5000 });
  check(await ev(() => __aetheris.G.phase) === 'drive', 'the link is lost: the game goes on while it tries again');
  await page.waitForFunction(() => __aetheris.net.connected && !__aetheris.net.retrying, null, { timeout: 15000 }).then(() => check(true, 'and gets back in'), () => check(false, 'and gets back in'));
  // Down in the Hollow with a friend nothing is saved. When the host goes, the one left behind plays a solo game.
  await ev(down); const inRoom = await ev(() => [__aetheris.G.mode, localStorage.getItem('aetheris-run')].join());
  await ev(() => net_.toHost.emit('data', { k: 'bye', id: 'host' }));
  await page.waitForTimeout(1500); check(await ev(() => !__aetheris.net.room && !__aetheris.net.retrying), 'a host that says goodbye is not called back');
  const lone = await ev(() => [__aetheris.G.mode, JSON.parse(localStorage.getItem('aetheris-run') || '{}').chapter].join());
  check(inRoom === 'coop,' && lone === 'solo,2', `left alone, the game is a solo game from then on and the run is saved at once (${inRoom} -> ${lone})`);
  await alive('alone again');
});

// ---- 4. the start screen and the loop
await part('a room that cannot be opened', async () => {
  const { page, ev } = await open('', () => {});   // no network library at all: it fails in the same instant
  const fresh = await ev(() => [document.getElementById('solo').classList.contains('primary'), getComputedStyle(document.getElementById('continue')).display].join());
  check(fresh === 'true,none', `without a saved run, playing solo is the main button (${fresh})`);
  await page.click('#create'); await page.waitForTimeout(1500);
  const after = await ev(() => ({ fullscreen: !!document.fullscreenElement, phase: __aetheris.G.phase, said: document.getElementById('lobby-msg').textContent, locked: document.getElementById('solo').disabled }));
  check(after.phase === 'lobby' && /library/.test(after.said) && !after.locked && !after.fullscreen, `it leaves the start screen as it was, and not in fullscreen (${JSON.stringify(after)})`);
});
await part('a saved run, and on foot alone', async () => {
  const { page, ev, errors } = await open('', () => { try { localStorage.setItem('aetheris-run', JSON.stringify({ v: 1, chapter: 3, cp: null, beacons: 1, gates: 2, caught: 0, elapsed: 60 })); } catch (e) { /* no storage */ } });
  const lobby = await ev(() => { const main = (id) => document.getElementById(id).classList.contains('primary'); return [getComputedStyle(document.getElementById('continue')).display !== 'none', main('continue'), main('solo')].join(); });
  check(lobby === 'true,true,false', `with a saved run Continue is the one main button (shown, main, solo main: ${lobby})`);
  await page.click('#solo'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit');
  await ev(() => { [0, 1, 2].forEach(__aetheris.flipSwitch); __aetheris.renderer.domElement.requestPointerLock = () => Promise.reject(new Error('the browser refused the mouse')); });
  await ev(down); await page.mouse.click(120, 60); await ev(() => window.wait(0.2));
  check(!errors.some((e) => /refused the mouse/.test(e)), `a click the browser will not give the mouse for is no page error (${errors.filter((e) => /refused/.test(e)).length})`);
  const fall = await ev(async () => {
    const a = __aetheris, zone = a.foot.zone, real = zone.fallen, toast = document.getElementById('toast'), got = [], was = a.foot.pos.clone();
    a.story.maze.playerFell = (at) => got.push(at.distanceTo(was) < 3 ? 'the edge' : 'elsewhere');
    const drop = async (kind) => { toast.textContent = ''; let once = true; zone.fallen = (...x) => (once ? (once = false, kind) : real.apply(zone, x)); was.copy(a.foot.pos); await window.wait(0.15); return toast.textContent; };
    const other = await drop('deep'), over = await drop('drop'); zone.fallen = real;
    return { other, over, got: got.join() };
  });
  check(/You fell/.test(fall.other) && fall.over === '' && fall.got === 'the edge', `a fall into a drop is handed to the maze, with the place and without the "You fell" line; any other fall still says so (${JSON.stringify(fall)})`);
});
await part('a phone that opens a room', async () => {
  const { page, ev } = await open('?net=local&touch', null, { width: 180, height: 320 });   // held upright
  await ev(() => { const a = __aetheris, toast = a.hud.toast.bind(a.hud); window.said = []; a.hud.toast = (s) => { window.said.push([performance.now(), s]); toast(s); }; });
  await page.click('#create'); await page.waitForFunction(() => window.said.length >= 2 && performance.now() - window.said[0][0] > 1000, null, { timeout: 30000 }).catch(() => {});
  const said = await ev(() => window.said.map(([t, s]) => [Math.round((t - window.said[0][0]) / 100) / 10, s.slice(0, 24)]));
  check(said.length >= 2 && /^Room/.test(said[0][1]) && /^Turn the phone/.test(said[1][1]) && said[1][0] >= 3, `the host reads the room message first and is asked to turn the phone seconds later (${JSON.stringify(said)})`);
});

await browser.close(); server.close();
console.log(bad ? `\n${bad} problems.` : '\nNothing a player sends can hurt the game.');
process.exit(bad ? 1 : 0);
