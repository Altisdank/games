// Two and three players over real WebRTC, with a PeerJS broker on this machine instead of the public one:
// joining, a wrong code, a late joiner, a third player, a reload, a host who closes his tab, and a host that vanishes.
// Needs the npm package 'peer' installed outside this repo and on NODE_PATH; without it the test is skipped.
// It cannot show what two real networks do (routers, firewalls): that takes two people.
import { createRequire } from 'node:module';
import { boot, ev, W, ready, listen, onFoot } from './harness.mjs';

let PeerServer;
try { ({ PeerServer } = createRequire(import.meta.url)('peer')); } catch { console.log("  skipped: the npm package 'peer' is not on NODE_PATH"); process.exit(0); }
const port = await new Promise((r) => { const s = PeerServer({ port: 0, host: '127.0.0.1', path: '/' }, (srv) => r(srv.address().port)); s.on?.('error', () => {}); });
let bad = 0; const errors = [];
const check = (c, msg) => { if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', msg); };
const { browser, base, close } = await boot();
const player = async (name) => {
  const c = await browser.newContext({ viewport: { width: 320, height: 180 } }), p = listen(await c.newPage(), errors);
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.addInitScript((port) => { let real; Object.defineProperty(window, 'Peer', { configurable: true, set(v) { real = v; }, get() { return real && function (id) { const o = { host: '127.0.0.1', port, path: '/', config: { iceServers: [] } }; return id ? new real(id, o) : new real(o); }; } }); }, port);
  await enter(p, name); return p;
};
const enter = async (p, name) => { await p.goto(base); await ready(p); await ev(p, (n) => { document.getElementById('name').value = n; }, name); };
const click = (p, id) => ev(p, (id) => document.getElementById(id).click(), id);
const join = (p, code) => ev(p, (c) => { document.getElementById('code').value = c; document.getElementById('join').click(); }, code);
const until = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const names = (p) => ev(p, () => [...__aetheris.remotes.map.values()].map((r) => r.name).sort().join(','));
const others = (p, n) => until(p, (n) => __aetheris.remotes.count === n && [...__aetheris.remotes.map.values()].every((r) => r.buf.length), n);

try {
  const host = await player('Ada'); await click(host, 'create');
  check(await until(host, () => __aetheris.net.connected), 'the host opens a room');
  const code = await ev(host, () => __aetheris.net.room), guest = await player('Bo');
  await join(guest, code === 'QQQQ' ? 'ZZZZ' : 'QQQQ');
  check(await until(guest, () => /No room/.test(document.getElementById('lobby-msg').textContent)) && await ev(guest, () => !document.getElementById('join').disabled), 'a wrong code says so and lets you try again');
  await join(guest, code);
  check(await others(guest, 1) && await others(host, 1) && await names(guest) === 'Ada' && await names(host) === 'Bo', 'the guest joins and both see each other by name');
  await ev(host, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.skiff.yaw = 0.4; a.doSonic(); });
  check(await until(guest, () => { const r = [...__aetheris.remotes.map.values()][0]; return Math.abs(r.skiff.position.z + 150) < 3; }), 'the guest sees where the host flies');
  await ev(host, () => { const a = __aetheris; a.world.reveal(a.world.hiddens[0]); a.tools.shatterById(0); }); await onFoot(host); await W(host, 300);
  // late, after things have happened
  const late = await player('Cy'); await join(late, code);
  check(await others(late, 2) && await others(host, 2) && await others(guest, 2), 'a third player joins late and everyone sees everyone');
  check(await ev(late, () => { const w = __aetheris.world; return w.relic.taken && w.hiddens[0].revealed && !w.crystals[0].alive; }), 'he gets the shard, the bridge and the broken crystals as they are');
  // a guest reloads: his old self goes, he can come back
  await late.reload(); await ready(late);
  check(await others(host, 1) && await others(guest, 1), 'a guest who reloads is gone for the others');
  await ev(late, () => { document.getElementById('name').value = 'Cy'; }); await join(late, code);
  check(await others(host, 2) && await others(guest, 2) && await others(late, 2), 'and can come back');
  await late.context().close();
  check(await others(guest, 1), 'a guest whose tab closes is gone too');
  // The host closes his tab: his goodbye gets through, and the guest knows at once.
  const alone = (p, ms) => until(p, () => { const a = __aetheris; return !a.net.connected && !a.net.room && !a.net.retrying && a.remotes.count === 0; }, null, ms);
  const toast = (p) => ev(p, () => document.getElementById('toast').textContent);
  let t0 = Date.now(); await host.close({ runBeforeUnload: true });
  check(await alone(guest, 15000) && /host left/i.test(await toast(guest)), `the host closes his tab: the guest is told and plays on alone (${((Date.now() - t0) / 1000).toFixed(0)} s, "${await toast(guest)}")`);
  // A host that is gone without a goodbye (a crash, a dead network): the guest notices, tries for half a minute, then plays on alone.
  await enter(guest, 'Bo'); await click(guest, 'create'); await until(guest, () => __aetheris.net.connected);
  const last = await player('Di'); await join(last, await ev(guest, () => __aetheris.net.room));
  check(await others(last, 1) && await others(guest, 1), 'a guest of before opens a room of his own and a friend joins');
  t0 = Date.now(); await guest.context().close();
  const tried = await until(last, () => __aetheris.net.retrying, null, 30000), noticed = ((Date.now() - t0) / 1000).toFixed(0);
  check(tried && await alone(last, 60000) && /Could not get back/i.test(await toast(last)), `a host that vanishes: the guest tries to get back in (after ${noticed} s), then plays on alone (${((Date.now() - t0) / 1000).toFixed(0)} s, "${await toast(last)}")`);
} catch (e) { bad++; console.log('  FAIL stopped:', String(e.message).split('\n')[0]); }
const real = [...new Set(errors)].filter((e) => !/Could not connect to peer|ERR_CONNECTION|WebSocket/.test(e));
check(!real.length, `no page errors ${real.join(' | ')}`);
await close();
process.exit(bad ? 1 : 0);
