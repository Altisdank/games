// Headless smoke test: boots the game, plays the opening, checks core systems, saves screenshots.
// Run: npm test
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.env.SHOTS || 'tests/shots'; fs.mkdirSync(out, { recursive: true });
const server = await serve(8123);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const open = async (url, vp = { width: 1280, height: 720 }, extra = {}) => {
  const ctx = await browser.newContext({ viewport: vp, ...extra }); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (/THREE\./.test(m.text()) && !/ReadPixels/.test(m.text()))) errors.push(`console.${m.type()}: ${m.text()}`); });
  await page.goto(url); await page.waitForFunction(() => window.__aetheris, null, { timeout: 30000 });
  return page;
};
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const assert = (c, msg) => { if (!c) { errors.push('ASSERT: ' + msg); console.log('  FAIL', msg); } else console.log('  ok  ', msg); };
// The CI software renderer is slow, so waits are measured in *game* time, not wall time.
const W = async (p, ms) => { const t0 = await p.evaluate(() => __aetheris.G.time); await p.waitForFunction(([t, d]) => __aetheris.G.time - t >= d, [t0, ms / 1000], { timeout: 180000, polling: 100 }); };
const B = 'http://localhost:8123/';

const page = await open(B);
await W(page, 1500); await shot(page, '01-lobby');
const h2a = await page.textContent('#card h2'); await page.click('#langbtn'); const h2b = await page.textContent('#card h2');
assert(h2a && h2b && h2a !== h2b && /Tidsdriften|Chrono-Drift/.test(h2a + h2b), `language switch changes the lobby text (${h2a} -> ${h2b})`);
await page.click('#langbtn');
await page.click('#solo'); await W(page, 1200); await shot(page, '02-cockpit-frost');
for (const k of ['1', '2', '3']) { await page.keyboard.press(k); await W(page, 500); }
assert(await ev(page, () => __aetheris.skiff.ignition) === 3, 'three switches ignite the skiff');
await W(page, 2500); await shot(page, '03-cockpit-ready');
await page.keyboard.down('w'); await W(page, 4000); await shot(page, '04-launch');
await W(page, 5000); await shot(page, '05-canyon');
const s1 = await ev(page, () => ({ z: __aetheris.skiff.pos.z, y: __aetheris.skiff.pos.y, sp: __aetheris.skiff.speed, cam: __aetheris.G.cam }));
console.log('  after 9s throttle', s1);
assert(s1.z < -40 && s1.cam === 'chase', 'skiff launched out of the station into chase cam');
assert(s1.sp > 20, 'skiff reaches speed');
// drift + boost
await page.keyboard.down('Space'); await page.keyboard.down('d'); await W(page, 700); await page.keyboard.up('d'); await page.keyboard.down('a'); await W(page, 700); await page.keyboard.up('a'); await page.keyboard.up('Space');
const flow = await ev(page, () => { __aetheris.skiff.flow = Math.max(__aetheris.skiff.flow, 0.6); return __aetheris.skiff.flow; });
await page.keyboard.down('Shift'); await W(page, 900); await shot(page, '06-boost');
assert(await ev(page, () => __aetheris.skiff.boostT) > 0.5, 'Flow boost engages');
await page.keyboard.up('Shift'); await page.keyboard.up('w');
// sonic vs crystals
await ev(page, () => { const a = __aetheris; a.warp(-180); a.skiff.vel.set(0, 0, 0); });
await W(page, 600); await page.keyboard.press('x'); await W(page, 250); await shot(page, '07-sonic');
await W(page, 900);
assert(await ev(page, () => __aetheris.world.crystals.filter((c) => !c.alive).length) >= 1, 'sonic pulse shatters crystal');
await ev(page, () => __aetheris.warp(-340)); await W(page, 800); await shot(page, '08-mirror-flats');
// abyss
await ev(page, () => __aetheris.warp(-800)); await W(page, 1500); await shot(page, '09-trench');
await page.keyboard.press('q'); await W(page, 900); await shot(page, '10-trench-scan');
assert(await ev(page, () => __aetheris.world.state.abyss) > 0.95, 'abyss atmosphere active in trench');
// stall + on foot
await ev(page, () => { __aetheris.world.crystals.forEach((c) => __aetheris.tools.shatterById(c.id)); __aetheris.warp(-925); });
await W(page, 2500);
assert(await ev(page, () => __aetheris.skiff.stalled && __aetheris.skiff.power < 0.2), 'EM fog stalls the hover-drive');
await page.keyboard.press('e'); await W(page, 800);
assert(await ev(page, () => __aetheris.G.phase) === 'foot', 'exit vehicle on foot');
await shot(page, '11-foot-torch');
await page.keyboard.down('w'); await W(page, 2500); await page.keyboard.up('w');
const f1 = await ev(page, () => ({ z: __aetheris.foot.pos.z, li: __aetheris.foot.torch.children[4].intensity }));
assert(f1.z < -930 && f1.li > 30, 'walking with a lit torch');
await ev(page, () => { const a = __aetheris; a.foot.pos.set(a.world.hiddens[0].mesh.position.x, 0, -975); a.foot.pos.y = a.world.groundAt(a.foot.pos.x, -975, 1e3); a.foot.yaw = 0; });
await W(page, 400); await shot(page, '12-fissure-dark');
await page.keyboard.press('q'); await W(page, 1400); await shot(page, '13-fissure-scan');
assert(await ev(page, () => __aetheris.world.hiddens[0].revealed), 'scanner reveals the hidden bridge');
await page.keyboard.down('w'); await page.keyboard.down('Shift'); await W(page, 5000); await page.keyboard.up('w'); await page.keyboard.up('Shift');
const f2 = await ev(page, () => ({ z: __aetheris.foot.pos.z, y: __aetheris.foot.pos.y }));
console.log('  after bridge', f2);
assert(f2.z < -1012, 'crossed the fissure on the revealed bridge');
await ev(page, () => { const a = __aetheris, r = a.world.relic.pos; a.foot.pos.set(r.x, r.y - 2, r.z + 12); a.foot.yaw = 0; });
await W(page, 500); await shot(page, '14-relic');
await page.keyboard.down('w'); await W(page, 2200); await page.keyboard.up('w');
assert(await ev(page, () => __aetheris.world.relic.taken), 'Anchor Shard collected');
await ev(page, () => { const a = __aetheris; a.foot.pos.copy(a.skiff.pos); a.foot.pos.x += 3; });
await W(page, 200); await page.keyboard.press('e'); await W(page, 500);
assert(await ev(page, () => __aetheris.G.phase) === 'drive', 're-board the skiff');
await page.context().close();

// ---- multiplayer sync (BroadcastChannel transport: same code path as WebRTC above the wire)
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
const mk = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); await p.goto(B + '?net=local'); await p.waitForFunction(() => window.__aetheris); return p; };
const host = await mk(); await host.click('#create'); await W(host, 500);
const code = await ev(host, () => __aetheris.net.room);
const guest = await mk(); await guest.fill('#code', code); await guest.click('#join'); await W(guest, 1500);
assert(await ev(host, () => __aetheris.remotes.count) === 1 && await ev(guest, () => __aetheris.remotes.count) === 1, `room ${code}: both players see each other`);
await ev(host, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.skiff.yaw = 0.4; });
await guest.bringToFront(); await W(guest, 1200);
const rp = await ev(guest, () => { const r = [...__aetheris.remotes.map.values()][0]; return { z: r.skiff.position.z, yaw: r.skiff.rotation.y }; });
assert(Math.abs(rp.z + 150) < 3 && Math.abs(rp.yaw - 0.4) < 0.05, 'guest sees host skiff position + heading (interpolated)');
await ev(host, () => { const a = __aetheris; a.warp(-190); a.doSonic(); a.doScan(); });
await W(guest, 1800);
assert(await ev(guest, () => __aetheris.world.crystals.filter((c) => !c.alive).length) >= 1, 'host sonic shatter replicates to guest');
await ev(guest, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-160); a.skiff.yaw = Math.PI; });
await W(guest, 700); await shot(guest, '15-multiplayer-guest-view');
await ctx.close();

// ---- mobile layout
const m = await open(B + '?touch', { width: 844, height: 390 }, { hasTouch: true, isMobile: true });
await m.tap('#solo'); await W(m, 800);
await ev(m, () => { [0, 1, 2].forEach(__aetheris.flipSwitch); __aetheris.warp(-120); __aetheris.G.cam = 'chase'; });
await W(m, 1200); await shot(m, '16-mobile-drive');
assert(await m.isVisible('#tb-sonic') && await m.isVisible('#tb-scan') && await m.isVisible('#tb-exit'), 'touch buttons visible on mobile');
await m.tap('#tb-exit'); await W(m, 600);
assert(await ev(m, () => __aetheris.G.phase) === 'foot' && await m.isVisible('#tb-torch'), 'touch EXIT works, TORCH button appears');
await shot(m, '17-mobile-foot');

await browser.close(); server.close();
if (errors.length) { console.log('\nPROBLEMS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nAll smoke checks passed.');
