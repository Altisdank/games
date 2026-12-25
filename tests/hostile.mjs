// A broken, old or hostile player must never stop the game, change its rules or take its goals.
// First the gate itself in Node, then the game: once over the local channel, once as host and once as guest over a fake Peer.
// Run: node tests/hostile.mjs   (about a minute with software rendering)
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
import { clean, cleanName, Limiter } from '../src/netGuard.js';
let bad = 0;
const check = (c, msg) => { if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', msg); };
const good = {
  hello: { c: 1, n: 'Ada' }, welcome: { mode: 'coop', shattered: [0], revealed: [1], taken: [2], relic: false },
  state: { m: 1, c: 1, n: 'Ada', g: 2, p: [1, 2, 3], r: [0, 20, 0], pw: 1, b: 0.5, f: [1, 2, 3, 9], t: 1, s: 'run', q: 0, w: 'maze', z: 0 },
  scan: { o: [1, 2, 3] }, sonic: { o: [1, 2, 3], d: [0, 0, -4] }, throw: { o: [1, 2, 3], y: 7, p: 0.2 }, shatter: { i: 3 }, take: { i: 3 }, fell: { i: 'w1' },
  relic: {}, caught: {}, bye: {}, ping: {}, full: {},
};
const JUNK = [undefined, null, NaN, Infinity, -1e308, 1e9, -1, 1.5, '', 'x'.repeat(1e5), '__proto__', 'constructor', true, [], {}, [null, null, null], [NaN, 1, 2], ['1', '2', '3'], [1e300, 1e300, 1e300], Array(1e5).fill(7), { length: 3, 0: 1 }, [[1], [2], [3]], { toString: 1, valueOf: 1 }];

// ---- the gate
{
  const sane = (v) => (typeof v === 'number' ? Number.isFinite(v) && Math.abs(v) <= 5000 : typeof v === 'string' ? v.length <= 40 : Array.isArray(v) ? v.length <= 200 && v.every(sane) : v === null || typeof v === 'boolean');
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
  const L = new Limiter(); let through = 0;
  for (let i = 0; i < 1000; i++) if (L.allow('x', 'sonic', i)) through++;
  check(through <= 3, `1000 sonic pulses in a second: ${through} get in`);
  let lost = 0; for (let i = 0; i < 300; i++) if (!L.allow('y', 'state', 5000 + i * 66)) lost++; for (let i = 0; i < 60; i++) if (!L.allow('y', 'state', 30000)) lost++;
  check(lost === 0, 'an honest friend, also after a stall of four seconds, loses nothing');
}

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(0), port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const open = async (query, init) => {
  const page = await browser.newPage({ viewport: { width: 240, height: 135 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (init) { await page.route('**/peerjs.min.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' })); await page.addInitScript(init); }
  await page.goto(`http://localhost:${port}/${query}`); await page.waitForFunction(() => window.__aetheris, null, { timeout: 60000 });
  // the junk, built inside the page: NaN and the like do not survive the way there
  await page.evaluate(([good, junk]) => {
    window.good = good;
    window.junk = (0, eval)(junk);
    window.storm = (send, kinds) => { let n = 0; for (const [k, d] of Object.entries(good)) if (kinds.includes(k)) for (const f of Object.keys(d)) for (const j of window.junk) { send({ k, ...d, [f]: j }); n++; } for (const j of window.junk) { send(j); send({ k: j }); n += 2; } return n; };
    window.look = () => { const a = __aetheris; return JSON.stringify([a.G.mode, a.world.relic.taken, a.G.beacons, a.G.chapter, a.G.won, a.world.hiddens.filter((h) => h.taken).length]); };
    window.sane = () => { const a = __aetheris; return a.camera.matrixWorld.elements.every(Number.isFinite) && a.skiff.pos.toArray().every(Number.isFinite); };
  }, [good, `[${JUNK.map((j) => (typeof j === 'number' ? String(j) : Array.isArray(j) && j.length === 3 && Number.isNaN(j[0]) ? '[NaN,1,2]' : typeof j === 'string' && j.length > 1e4 ? '"x".repeat(1e5)' : Array.isArray(j) && j.length > 1e4 ? 'Array(1e5).fill(7)' : j === undefined ? 'undefined' : JSON.stringify(j))).join(',')}]`]);
  const ev = (f, a) => page.evaluate(f, a);
  const alive = async (label) => {   // the game still draws, and time still goes
    const t = await ev(() => __aetheris.G.time); let ok = true;
    await page.waitForFunction((t) => __aetheris.G.time > t + 0.25, t, { timeout: 25000 }).catch(() => { ok = false; });
    check(ok && await ev(() => window.sane()) && errors.length === 0, `${label}: the game goes on, no errors ${[...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300)}`);
  };
  return { page, ev, alive, errors };
};
const drive = () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.G.cam = 'chase'; };
const REST = Object.keys(good).filter((k) => k !== 'bye');

// ---- 1. over the local channel, as host
{
  const { page, ev, alive } = await open('?net=local');
  await page.click('#create'); await page.waitForFunction(() => __aetheris.G.phase === 'cockpit'); await ev(drive);
  const before = await ev(() => window.look());
  await ev(async () => {
    const prefix = /PREFIX = '([^']+)'/.exec(await (await fetch('/src/network.js')).text())[1];
    const ch = window.ch = new BroadcastChannel(prefix + __aetheris.net.room);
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
  await page.close();
}

// ---- a fake PeerJS: window.net_ holds the ends the test talks through
const fakePeer = () => {
  class Bus { constructor() { this.h = {}; } on(k, f) { (this.h[k] ||= []).push(f); return this; } emit(k, v) { for (const f of this.h[k] || []) f(v); } }
  class Conn extends Bus { constructor(peer) { super(); this.peer = peer; this.open = true; this.sent = []; } send(d) { this.sent.push(structuredClone(d)); } close() { if (!this.open) return; this.open = false; setTimeout(() => this.emit('close')); } }
  const net_ = window.net_ = { peers: [], Conn };
  Object.defineProperty(window, 'Peer', { writable: false, value: class extends Bus {
    constructor(id) { super(); this.id = id || 'me-1'; net_.peers.push(this); net_.peer = this; if (!net_.down) setTimeout(() => this.emit('open', this.id), 5); }
    connect(to) { const c = net_.toHost = new Conn(to); if (!net_.silent) setTimeout(() => { c.emit('open'); if (!net_.mute) setTimeout(() => c.emit('data', { ...window.good.welcome, k: 'welcome', id: 'host' }), 5); }, 5); return c; }
    reconnect() {} destroy() { this.gone = true; }
  } });
  net_.guest = (id, hello = true) => { const c = new Conn(id); net_.peer.emit('connection', c); c.emit('open'); if (hello) c.emit('data', { k: 'hello', c: 1, n: id }); return c; };
};

// ---- 2. as host
{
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
  await alive('after all that'); await page.close();
}

// ---- 3. as guest
{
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
  await ev(() => net_.toHost.emit('data', { k: 'bye', id: 'host' }));
  await page.waitForTimeout(1500); check(await ev(() => !__aetheris.net.room && !__aetheris.net.retrying), 'a host that says goodbye is not called back');
  await alive('alone again'); await page.close();
}
await browser.close(); server.close();
console.log(bad ? `\n${bad} problems.` : '\nNothing a player sends can hurt the game.');
process.exit(bad ? 1 : 0);
