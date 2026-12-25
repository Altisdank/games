// Headless smoke test: boots the game, plays the opening, checks core systems, saves screenshots.
// Run: npm test
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.env.SHOTS || 'tests/shots'; fs.mkdirSync(out, { recursive: true });
const server = await serve(8123);
// Software rendering by default; SMOKE_GPU=1 uses the machine's GPU (much faster).
const gl = process.env.SMOKE_GPU ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: [...gl, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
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
const shown = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== 'none', id);
const assert = (c, msg) => { if (!c) { errors.push('ASSERT: ' + msg); console.log('  FAIL', msg); } else console.log('  ok  ', msg); };
// The CI software renderer is slow, so waits are measured in *game* time, not wall time.
const W = async (p, ms) => { const t0 = await p.evaluate(() => __aetheris.G.time); await p.waitForFunction(([t, d]) => __aetheris.G.time - t >= d, [t0, ms / 1000], { timeout: 180000, polling: 100 }); };
const B = 'http://localhost:8123/';
const QUICK = !!process.env.SMOKE_QUICK;   // 1: skip chapter 1 and start at the hatch

const page = await open(B);
await W(page, 1500); await shot(page, '01-lobby');
const h2a = await page.textContent('#card h2'); await page.click('#langbtn'); const h2b = await page.textContent('#card h2');
assert(h2a && h2b && h2a !== h2b && /Tidsdriften|Chrono-Drift/.test(h2a + h2b), `language switch changes the lobby text (${h2a} -> ${h2b})`);
await page.click('#langbtn');
await page.click('#solo'); await W(page, 1200); await shot(page, '02-cockpit-frost');
const state = () => ev(page, () => { const a = __aetheris, f = a.foot; return { chapter: a.G.chapter, stage: a.story.stage, x: +(f.pos.x - 1200).toFixed(1), y: +f.pos.y.toFixed(1), z: +f.pos.z.toFixed(1), grounded: f.grounded, objective: document.getElementById('objective').textContent, warn: document.getElementById('warn').textContent }; });
const put = (x, y, z, yaw = 0) => ev(page, ([x, y, z, yaw]) => { const a = __aetheris; a.foot.place(x, y, z, yaw); }, [x, y, z, yaw]);
if (!QUICK) {
for (const k of ['1', '2', '3']) { await page.keyboard.press(k); await W(page, 500); }
assert(await ev(page, () => __aetheris.skiff.ignition) === 3, 'three switches ignite the skiff');
await W(page, 2500); await shot(page, '03-cockpit-ready');
await page.keyboard.down('w'); await W(page, 3000); const early = await ev(page, () => __aetheris.skiff.speed); await W(page, 1000); await shot(page, '04-launch');
await W(page, 5000); await shot(page, '05-canyon');
const s1 = await ev(page, () => ({ z: __aetheris.skiff.pos.z, y: __aetheris.skiff.pos.y, sp: __aetheris.skiff.speed, cam: __aetheris.G.cam }));
console.log('  after 9s throttle', s1);
assert(s1.z < -40 && s1.cam === 'chase', 'skiff launched out of the station into chase cam');
assert(early > 20, `skiff reaches speed (${early.toFixed(0)} m/s)`);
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
const f1 = await ev(page, () => ({ z: __aetheris.foot.pos.z, li: __aetheris.foot.light.intensity }));
assert(f1.z < -930 && f1.li > 30, 'walking with a lit torch');
await ev(page, () => { const a = __aetheris; a.foot.pos.set(a.world.hiddens[0].mesh.position.x, 0, -975); a.foot.pos.y = a.world.groundAt(a.foot.pos.x, -975, 1e3); a.foot.yaw = 0; });
await W(page, 400); await shot(page, '12-fissure-dark');
// the fissure: running at it away from the bridge drops you, a running jump clears it
const atFissure = () => ev(page, () => { const a = __aetheris, x = a.world.hiddens[0].mesh.position.x - 14; a.foot.place(x, a.world.terrainHeight(x, -978), -978, 0); });
await atFissure();
await page.keyboard.down('w'); await page.keyboard.down('Shift');
await page.waitForFunction(() => /run across/.test(document.getElementById('toast').textContent), null, { timeout: 60000, polling: 'raf' });
await page.keyboard.up('w'); await page.keyboard.up('Shift'); await W(page, 500);
const fz = await ev(page, () => __aetheris.foot.pos.z);
assert(fz > -998, `running into the fissure returns you and says what to do (z ${fz.toFixed(0)})`);
await atFissure(); await page.keyboard.down('w'); await page.keyboard.down('Shift');
await page.waitForFunction(() => __aetheris.foot.pos.z < -995, null, { polling: 'raf' }); await page.keyboard.down('Space'); await W(page, 1800);
for (const k of ['w', 'Shift', 'Space']) await page.keyboard.up(k);
assert(await ev(page, () => __aetheris.foot.pos.z) < -1012, 'a running jump clears the fissure');
await ev(page, () => { const a = __aetheris, x = a.world.hiddens[0].mesh.position.x; a.foot.place(x, a.world.terrainHeight(x, -975), -975, 0); });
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
// ---- after the relic: the game goes on
await W(page, 600);
assert(!(await ev(page, () => document.getElementById('endcard').classList.contains('show'))), 'no end card after the relic');
assert(/ring in the floor/.test((await state()).objective) && await shown(page, 'marker'), 'objective and marker point to the hatch');
await shot(page, '15-hatch');
// open sky has no hooks; the drowned city does
assert(await ev(page, () => { const a = __aetheris; return a.world.anchors.every((p) => p.z < -780) && a.world.anchors.length > 10; }), 'no rope hooks under the open sky');
await ev(page, () => { const a = __aetheris, h = a.world.anchors[3]; a.foot.place(h.x, a.world.terrainHeight(h.x, h.z + 18), h.z + 18, 0); });
await W(page, 300);
assert(await shown(page, 'reticle'), 'reticle shows the hook in the drowned city');
await page.keyboard.down('r');
// The rope eases in at 6 m/s (design/maze.md rope fixes), so watch the highest point over two seconds.
const sw = await ev(page, () => new Promise((done) => {
  const a = __aetheris, f = a.foot, t0 = a.G.time; let up = 0, rope = false;
  const tick = () => { rope ||= !!f.rope; up = Math.max(up, f.pos.y - a.world.terrainHeight(f.pos.x, f.pos.z)); if (a.G.time - t0 > 2) return done({ rope, up }); requestAnimationFrame(tick); };
  tick();
}));
await shot(page, '16-city-swing');
assert(sw.rope && sw.up > 2, `rope lifts you off the ground (peak ${sw.up.toFixed(1)} m)`);
await page.keyboard.up('r'); await W(page, 1500);
// hint when stuck
await ev(page, () => { __aetheris.story.stuck = 24.8; }); await W(page, 700);
assert(await ev(page, () => __aetheris.story.hintCount) >= 1, 'a radio hint after 25 s without progress');
} else {
  await ev(page, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; });
}
let s;
// down the hatch
await ev(page, () => { const a = __aetheris, h = a.story.hatch.pos; a.foot.enter(h.x, h.z + 2, 0); });
await W(page, 2600);
s = await state();
assert(s.chapter === 2 && s.stage === 'swing', `the hatch leads to the Hollow (chapter ${s.chapter}, ${s.stage})`);
await shot(page, '17-hollow-swing');
// swing across all three gaps with the real keys: walk to the edge, hold R, let go past the hook
const autoSwing = (edgeZ, landZ) => ev(page, ([edgeZ, landZ]) => new Promise((done) => {
  const a = __aetheris, f = a.foot, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const t0 = a.G.time; let phase = 0, fell = false; f.yaw = 0; key('keydown', 'KeyW');
  const tick = () => {
    if (phase === 0 && f.pos.z < edgeZ) { key('keydown', 'KeyR'); phase = 1; }
    else if (phase === 1 && f.rope && (f.pos.z < f.rope.anchor.z - 11 || (f.vel.z > -1 && f.pos.z < f.rope.anchor.z))) { key('keyup', 'KeyR'); key('keyup', 'KeyW'); phase = 2; }
    // brake over the far ledge, as a player would
    if (phase === 2) key(!f.grounded && f.pos.z < landZ && f.vel.z < -4 ? 'keydown' : 'keyup', 'KeyS');
    fell ||= f.fell;
    if ((phase === 2 && f.grounded) || fell || a.G.time - t0 > 9) { for (const c of ['KeyW', 'KeyS', 'KeyR']) key('keyup', c); return done({ ok: phase === 2 && f.grounded && !fell, z: f.pos.z, y: f.pos.y }); }
    requestAnimationFrame(tick);
  };
  tick();
}), [edgeZ, landZ]);
for (const [n, edge, land, far] of [[1, -13, -56, -52], [2, -73, -110, -106], [3, -127, -170, -164]]) {
  const r = await autoSwing(edge, land);
  assert(r.ok && r.z < far + 0.5, `swing gap ${n} (landed z ${r.z.toFixed(0)}, y ${r.y.toFixed(0)})`);
  await W(page, 500);
}
// falling returns you to the last ledge
await put(1200, 24, -63); await W(page, 200); await ev(page, () => { __aetheris.foot.pos.z = -90; __aetheris.foot.pos.y = -10; __aetheris.foot.grounded = false; }); await W(page, 2500);
s = await state();
assert(s.y > 10, `a fall returns you to a ledge (y ${s.y})`);
// ---- the maze (design/maze.md): grid checks, each lesson, both lures, retry, one full run
{
  const { checkMaze } = await import('../src/maze.js');
  const problems = checkMaze();
  assert(problems.length === 0, `maze grid: start reaches the exit, every C/o/n reachable, patrol legs clear${problems.length ? ' (' + problems.join('; ') + ')' : ''}`);
}
const cell = (c, r, yaw = 0, dx = 0, dz = 0) => ev(page, ([c, r, yaw, dx, dz]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); }, [c, r, yaw, dx, dz]);
const foe = (id) => ev(page, (id) => { const a = __aetheris, M = a.mazeLib, e = a.story.maze.stalkers.list.find((e) => e.id === id); return { state: e.state, sus: +e.sus.toFixed(2), c: M.colOf(e.pos.x), r: M.rowOf(e.pos.z), x: e.pos.x, z: e.pos.z }; }, id);
const fresh = () => ev(page, () => { __aetheris.story.maze.stalkers.reset(); __aetheris.foot.torchOn = false; });
const caughtN = () => ev(page, () => __aetheris.story.caughtCount);
// Walk through cell centres with the real keys (sneaking or running if asked), steering at each in turn.
const walkCells = (pts, mode = 'sneak', limit = 40) => ev(page, ([pts, mode, limit]) => new Promise((done) => {
  const a = __aetheris, f = a.foot, M = a.mazeLib, key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }));
  const hold = { sneak: 'KeyC', run: 'ShiftLeft' }[mode], t0 = a.G.time, n0 = a.story.caughtCount; let i = 0;
  if (hold) key('keydown', hold); key('keydown', 'KeyW');
  const tick = () => {
    if (i < pts.length && Math.hypot(M.cellX(pts[i][0]) - f.pos.x, M.cellZ(pts[i][1]) - f.pos.z) < 0.6) i++;
    if (i >= pts.length || a.story.caughtCount > n0 || a.G.time - t0 > limit) {
      key('keyup', 'KeyW'); if (hold) key('keyup', hold);
      return done({ reached: i >= pts.length, caught: a.story.caughtCount > n0, c: M.colOf(f.pos.x), r: M.rowOf(f.pos.z), t: +(a.G.time - t0).toFixed(1) });
    }
    f.yaw = Math.atan2(-(M.cellX(pts[i][0]) - f.pos.x), -(M.cellZ(pts[i][1]) - f.pos.z));
    requestAnimationFrame(tick);
  };
  tick();
}), [pts, mode, limit]);
const throwWest = async (c, r) => {
  await ev(page, ([c, r]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c), 0, M.cellZ(r), Math.PI / 2); a.foot.pitch = 0.44; a.story.maze.stones.carried = Math.max(1, a.story.maze.stones.carried); }, [c, r]);
  await W(page, 300); await page.keyboard.down('g'); await W(page, 350);
  const arc = await ev(page, () => __aetheris.story.maze.stones.arc.visible);
  await page.keyboard.up('g');
  return arc;
};

await fresh(); await cell(8, 2); await W(page, 900);
s = await state();
assert(s.stage === 'maze' && /Cross to the door/.test(s.objective) && !(await shown(page, 'marker')), `in the maze: the objective names the next gate ("${s.objective}")`);
const look = await ev(page, () => ({ fov: __aetheris.camera.fov, tunnel: getComputedStyle(document.getElementById('tunnel')).display }));
assert(look.fov < 60 && look.tunnel === 'block', `tunnel vision (FOV ${look.fov.toFixed(0)}, vignette ${look.tunnel})`);
await shot(page, '18-maze-landing');
// rope: allowed under the high roof of the landing, never under the low roof
await cell(8, 1, Math.PI); await W(page, 300);
const ropeHigh = await ev(page, () => !!__aetheris.foot.aim);
await cell(8, 7, Math.PI); await W(page, 300);
assert(ropeHigh && !(await ev(page, () => __aetheris.foot.aim || __aetheris.foot.aimFar)) && !(await shown(page, 'reticle')), 'rope hook in reach from the landing, none under the low roof');
// a jump in the maze cannot clear anything
const apex = await ev(page, () => new Promise((done) => {
  const a = __aetheris, f = a.foot, t0 = a.G.time; let top = 0;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  const tick = () => { top = Math.max(top, f.pos.y); if (a.G.time - t0 > 1.2) { dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); return done(top); } requestAnimationFrame(tick); };
  tick();
}));
assert(apex > 0.5 && apex < 1, `maze jump apex ${apex.toFixed(2)} m`);
// C sneaks. Ctrl does not, and warns, unless the browser has handed us the keyboard (Ctrl+W closes a tab)
const sneakKey = async (key, locked) => {
  await ev(page, async (on) => { (await import('/src/input.js')).safety.locked = on; __aetheris.story.maze.ctrlWarnT = 0; document.getElementById('toast').textContent = ''; }, locked);
  await page.keyboard.down(key); await W(page, 200);
  const r = await ev(page, () => ({ crouch: __aetheris.input.crouch, toast: document.getElementById('toast').textContent }));
  await page.keyboard.up(key); await W(page, 100); return r;
};
const kC = await sneakKey('c', false), kCtrl = await sneakKey('Control', false), kLocked = await sneakKey('Control', true);
assert(kC.crouch && !kC.toast, 'C sneaks, with no warning');
assert(!kCtrl.crouch && /Sneak with C\. Ctrl\+W closes the tab/.test(kCtrl.toast), `Ctrl alone does not sneak and warns ("${kCtrl.toast}")`);
assert(kLocked.crouch && !kLocked.toast, 'with the keyboard locked Ctrl sneaks too');
assert(await ev(page, () => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; }), 'leaving during play asks first');
// pause: the key that resumes does nothing else, and an aimed stone stays in the hand
await ev(page, () => { window.__allowPause = true; __aetheris.story.maze.stones.carried = 1; __aetheris.foot.torchOn = true; });
await page.keyboard.down('g'); await W(page, 200);
const aimed = await ev(page, () => __aetheris.story.maze.aiming);
await ev(page, () => dispatchEvent(new Event('blur')));
const isPaused = () => ev(page, () => document.getElementById('pause').classList.contains('show'));
const p1 = await isPaused(); await page.keyboard.press('f'); const p2 = await isPaused();
await page.keyboard.press('p'); const p3 = await isPaused(); await W(page, 300); await page.keyboard.up('g');
const after = await ev(page, () => ({ carried: __aetheris.story.maze.stones.carried, torch: __aetheris.foot.torchOn }));
assert(aimed && p1 && p2 && !p3 && after.carried === 1 && after.torch, `pause drops the aim, F does not resume, P does (${JSON.stringify({ aimed, p1, p2, p3, ...after })})`);
await page.keyboard.press('p'); const p4 = await isPaused(); await page.keyboard.press('Enter'); const p5 = await isPaused();
assert(p4 && !p5, 'P pauses, Enter goes on');
await ev(page, () => { __aetheris.net.room = 'TEST'; __aetheris.net.close(); __pause(true); });
assert(await isPaused(), 'after a failed or closed room the game can pause again');
await ev(page, () => { __pause(false); window.__allowPause = false; __aetheris.story.maze.stones.carried = 0; });
// first stone: pick it up with E
await cell(5, 4, 0, 1, 0); await W(page, 300);
await page.keyboard.press('e'); await W(page, 300);
assert(await ev(page, () => __aetheris.story.maze.stones.carried) === 1, 'E picks up a stone');
// teach torch: the sealed Watcher sees a lit torch through the bars, then loses you in the dark
await fresh(); await cell(8, 8, -Math.PI / 2); await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 1600);
let w0 = await foe('w0'); s = await state();
assert(w0.state === 'chase' && /sees your light/.test(s.warn), `Watcher sees the lit torch (${w0.state}, "${s.warn}")`);
await shot(page, '19-maze-watcher');
await page.keyboard.press('f'); await W(page, 2000);
w0 = await foe('w0');
const n0 = await caughtN();
assert(w0.state !== 'chase' && n0 === 0, `torch out: it loses you (${w0.state}, caught by ${await ev(page, () => __aetheris.story.caughtBy.join(',') || 'none')})`);
await shot(page, '20-maze-dark');
// teach sneak: sneaking under the bars is not heard; walking is
await fresh(); await cell(13, 13, Math.PI / 2);
let r = await walkCells([[11, 13]], 'sneak', 2);
let b0 = await foe('b0');
assert(b0.state === 'patrol' && b0.sus === 0, `sneaking is not heard at a distance (b0 ${b0.state}, ${b0.sus})`);
r = await walkCells([[4, 13]], 'walk', 2.5);
b0 = await foe('b0');
assert(b0.state !== 'patrol', `walking under the bars is heard (b0 ${b0.state})`);
await cell(2, 13, -Math.PI / 2); await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 600); await shot(page, '20b-maze-torch');
// teach throw: a stone thrown west lures the sleeper out of the only door; sneak through behind it
await fresh();
const b1a = await foe('b1');
const arc = await throwWest(12, 15);
await shot(page, '21-maze-throw');
await W(page, 3000);
const b1b = await foe('b1');
assert(arc && b1b.state === 'investigate' && Math.hypot(b1b.x - b1a.x, b1b.z - b1a.z) > 3, `the Blind follows a thrown stone (b1 ${b1b.state}, at ${b1b.c},${b1b.r}, arc ${arc})`);
r = await walkCells([[9, 15], [9, 16], [9, 17], [9, 18]], 'sneak', 20);
const cp = await ev(page, () => __aetheris.story.maze.cp.join(','));
assert(r.reached && !r.caught && cp === '9,17', `sneaked past the lured sleeper to the checkpoint (${JSON.stringify(r)}, checkpoint ${cp})`);
// caught: retry at the checkpoint, torch out, a stone in hand, everyone back where they started
const n1 = await caughtN();
await ev(page, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); a.story.maze.stones.carried = 0; a.foot.place(e.pos.x + 0.7, 0, e.pos.z); a.foot.torchOn = true; });
await W(page, 2200);
const back = await ev(page, () => { const a = __aetheris, M = a.mazeLib, st = a.story.maze.stalkers.list; return { c: M.colOf(a.foot.pos.x), r: M.rowOf(a.foot.pos.z), torch: a.foot.torchOn, stones: a.story.maze.stones.carried, home: st.every((e) => M.colOf(e.pos.x) === e.route[0][0] && M.rowOf(e.pos.z) === e.route[0][1]) }; });
assert(await caughtN() === n1 + 1 && back.c === 9 && back.r === 17 && !back.torch && back.stones >= 1 && back.home, `caught: retry at the checkpoint (${JSON.stringify(back)})`);
await W(page, 3000);
assert(await caughtN() === n1 + 1, 'a still, dark player at the checkpoint is safe after the retry');
// near miss: one comes right up to a still, silent player to smell him and goes; a step while it is at his face and it has him
{
  const only = (id) => ev(page, (id) => { for (const e of __aetheris.story.maze.stalkers.list) e.off = !!id && e.id !== id; }, id);
  await fresh(); await only('B2'); await cell(14, 23, 0); await W(page, 300);
  const n2 = await caughtN();
  await ev(page, () => { const a = __aetheris; a.story.maze.stalkers.summon('B2', a.foot.pos); });
  await page.waitForFunction(() => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').close, null, { timeout: 90000, polling: 200 });
  await W(page, 2500);
  const nm = await ev(page, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); return { d: +e.d.toFixed(2), state: e.state, hold: a.story.maze.stalkers.holding, throb: +a.story.maze.look.throb.toFixed(2), warn: document.getElementById('warn').textContent }; });
  await shot(page, '20c-maze-near-miss');
  assert(await caughtN() === n2 && nm.d > 1.8 && nm.hold && nm.throb > 0.5, `near miss: it smells a still player from ${nm.d} m and does not take him (${JSON.stringify(nm)})`);
  await page.keyboard.down('w'); await W(page, 2500); await page.keyboard.up('w');
  assert(await caughtN() === n2 + 1, 'near miss: walking while it is at your face gets you caught');
  await W(page, 2000); await only(''); await fresh();
}
// climax lure: a stone along row 35 draws the last sleeper off the door
await fresh();
const b4a = await foe('b4');
await throwWest(12, 35); await W(page, 3000);
const b4b = await foe('b4');
assert(b4b.state === 'investigate' && Math.hypot(b4b.x - b4a.x, b4b.z - b4a.z) > 2, `the last sleeper leaves the door for a stone (b4 ${b4b.state})`);
// one full run through the whole maze with the real keys (enemies held still: this checks the way, not the stealth)
await ev(page, () => __aetheris.story.maze.stalkers.reset(1e9)); await cell(8, 2, 0);
const run = await ev(page, () => new Promise((done) => {
  const a = __aetheris, f = a.foot, M = a.mazeLib, key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c })), t0 = a.G.time;
  key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
  const tick = () => {
    const next = M.stepToExit(M.colOf(f.pos.x), M.rowOf(f.pos.z));
    f.yaw = next ? Math.atan2(-(M.cellX(next[0]) - f.pos.x), -(M.cellZ(next[1]) - f.pos.z)) : 0;
    if (f.pos.z < -336 || a.G.time - t0 > 120) { key('keyup', 'KeyW'); key('keyup', 'ShiftLeft'); return done({ z: f.pos.z, t: +(a.G.time - t0).toFixed(1) }); }
    requestAnimationFrame(tick);
  };
  tick();
}));
s = await state();
console.log('  full run', run);
assert(s.stage === 'climb', `ran the whole maze to the climb shaft (${run.t} s)`);
await ev(page, () => __aetheris.story.maze.stalkers.reset());
await shot(page, '22-climb');
// climb: hook, reel up, let go, three times
const climb = (yaw) => ev(page, (yaw) => new Promise((done) => {
  const a = __aetheris, f = a.foot, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const t0 = a.G.time, start = f.pos.y; let phase = 0; f.yaw = yaw; key('keydown', 'KeyR');
  const tick = () => {
    if (phase === 0 && f.rope) { key('keydown', 'Space'); phase = 1; }
    else if (phase === 1 && f.rope && f.pos.distanceTo(f.rope.anchor) < 4.5) { key('keyup', 'Space'); key('keyup', 'KeyR'); phase = 2; }
    if ((phase === 2 && f.grounded) || f.fell || a.G.chapter === 3 || a.G.time - t0 > 10) { key('keyup', 'Space'); key('keyup', 'KeyR'); return done({ y: f.pos.y, z: f.pos.z, phase, rose: f.pos.y - start }); }
    requestAnimationFrame(tick);
  };
  tick();
}), yaw);
await put(1200, 0, -356, 0); await W(page, 300);
for (const [n, yaw, y] of [[1, 0, 12], [2, Math.PI, 24], [3, 0, 36]]) {
  if (n > 1) await ev(page, (n) => { const a = __aetheris; a.foot.place(1200, a.foot.pos.y, n === 2 ? -376 : -346); }, n);
  const r = await climb(yaw);
  assert(Math.abs(r.y - y) < 1 || (await ev(page, () => __aetheris.G.chapter)) === 3, `climb ledge ${n} (y ${r.y.toFixed(0)}, z ${r.z.toFixed(0)})`);
  await W(page, 400);
}
if ((await state()).chapter !== 3) await put(1200, 36, -378);
await W(page, 2500);
s = await state();
assert(s.chapter === 3 && /Call your skiff/.test(s.objective), 'daylight: chapter 3, call your skiff');
await shot(page, '22-sky');
await page.keyboard.press('v'); await W(page, 3200);
assert(await ev(page, () => __aetheris.skiff.pos.distanceTo(__aetheris.foot.pos)) < 8, 'the skiff flies to you');
await shot(page, '23-skiff-called');
await page.keyboard.press('e'); await W(page, 600);
assert(await ev(page, () => __aetheris.G.phase === 'drive' && __aetheris.skiff.flight), 'board it: true flight');
// fly to the Core Anchor with the real keys, steering at the marker's goal
await page.keyboard.down('w');
await ev(page, () => new Promise((done) => {
  const a = __aetheris, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })); const t0 = a.G.time;
  const tick = () => {
    const s = a.skiff, f = a.story.finale, t = f.path[a.story.way] || f.goal;
    let d = Math.atan2(s.pos.x - t.x, s.pos.z - t.z) - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    key(d > 0.08 ? 'keydown' : 'keyup', 'KeyA'); key(d < -0.08 ? 'keydown' : 'keyup', 'KeyD');
    key(t.y - s.pos.y > 2 ? 'keydown' : 'keyup', 'Space'); key(t.y - s.pos.y < -2 ? 'keydown' : 'keyup', 'KeyC');
    if (a.G.won || a.G.time - t0 > 60) { for (const c of ['KeyA', 'KeyD', 'Space', 'KeyC']) key('keyup', c); return done(); }
    requestAnimationFrame(tick);
  };
  tick();
}));
await page.keyboard.up('w'); await W(page, 1200);
assert(await ev(page, () => __aetheris.G.won && document.getElementById('endcard').classList.contains('show')), 'reached the Core Anchor: ending card');
await shot(page, '24-ending');
console.log('  ending:', await page.textContent('#end-stats'));
await page.click('#endcard'); 
await page.context().close();

// ---- a start screen that cannot start says so, with its English labels intact
{
  const c = await browser.newContext(); const p = await c.newPage();
  await p.route('**/src/main.js', (r) => r.abort());
  await p.goto(B); await p.waitForTimeout(1500);
  assert(/failed to start/.test(await p.textContent('#lobby-msg')) && /play solo/i.test(await p.textContent('#solo')), 'broken start: readable message, labels in the HTML');
  await c.close();
}

// ---- the microphone: off by default, asked for only after a click, hears a voice, survives a refusal
{
  const mk = async (mode) => {
    const c = await browser.newContext({ viewport: { width: 960, height: 540 } }); const p = await c.newPage();
    p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await p.addInitScript((mode) => {
      window.__gum = 0;
      const md = navigator.mediaDevices || Object.defineProperty(navigator, 'mediaDevices', { value: {} }).mediaDevices;
      md.getUserMedia = async () => {
        window.__gum++;
        if (mode === 'deny') throw new DOMException('denied', 'NotAllowedError');
        const ac = new AudioContext(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination();
        o.frequency.value = 220; o.connect(g); g.connect(d); o.start(); g.gain.value = 0.0005;
        window.__setMic = (v) => { g.gain.value = v; }; window.__micStream = d.stream;
        return d.stream;
      };
    }, mode);
    await p.goto(B); await p.waitForFunction(() => window.__aetheris);
    return { c, p };
  };
  let { c, p } = await mk('ok');
  await W(p, 500);
  assert(await ev(p, () => window.__gum === 0 && __aetheris.mic.state === 'off'), 'microphone is off on load and nothing asked for it');
  await p.click('#solo'); await W(p, 400);
  await ev(p, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(1200, 0, 0); a.story.enterHollow(); });
  await W(p, 600);
  assert(await ev(p, () => window.__gum === 0), 'still not asked for after starting to play');
  await p.click('#mic'); await p.waitForSelector('#micpanel.show');
  const priv = await p.textContent('#micpanel');
  assert(/Nothing is recorded, stored or sent/.test(priv) && /headphones/.test(priv), 'the panel says nothing is recorded or sent and suggests headphones');
  await p.click('#mic-on');
  await p.waitForFunction(() => __aetheris.mic.state === 'on', null, { timeout: 30000, polling: 100 });
  await shot(p, '27b-mic-panel');
  await p.click('#mic-done');
  // a voice 8 m from a Blind along the floor: it hears it
  await ev(p, async () => { const a = __aetheris, M = a.mazeLib, Z = await import('./src/maze.js'), st = a.story.maze.stalkers; st.reset(0); for (const e of st.list) e.off = e.id !== 'B2'; const e = st.list.find((e) => e.id === 'B2');
    // a cell about 8 m away along the floor (a straight line may go through walls)
    const f = Z.distanceField(M.colOf(e.pos.x), M.rowOf(e.pos.z)); let best;
    for (let r = 0; r < 40; r++) for (let c = 0; c < 20; c++) { const x = M.cellX(c), z = M.cellZ(r), off = Math.abs(f[Z.idxAt(x, z)] - 8); if (!best || off < best.off) best = { x, z, off }; }
    a.foot.place(best.x, 0, best.z, 0); a.foot.torchOn = false; Object.assign(a.story.maze, { entered: true, scared: true, visited: true }); });
  await W(p, 600);
  const quiet = await ev(p, () => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').sus);
  await ev(p, () => window.__setMic(0.3)); await W(p, 1500);
  const heard = await ev(p, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); return { voice: +a.mic.voice.toFixed(2), sus: +e.sus.toFixed(2), state: e.state, warn: document.getElementById('warn').textContent }; });
  assert(quiet === 0 && heard.voice > 0.5 && (heard.sus > 0.3 || heard.state !== 'patrol'), `talking out loud is heard by a Blind 8 m away (${JSON.stringify(heard)})`);
  await ev(p, () => window.__setMic(0.0005));
  await p.click('#mic'); await p.click('#mic-off');
  assert(await ev(p, () => __aetheris.mic.state === 'off' && window.__micStream.getTracks().every((t) => t.readyState === 'ended')), 'turning the microphone off stops its tracks');
  await p.click('#mic-done');
  await c.close();
  ({ c, p } = await mk('deny'));
  await p.click('#micbtn-lobby'); await p.click('#mic-on');
  await p.waitForFunction(() => __aetheris.mic.state === 'denied', null, { timeout: 10000 });
  const denied = await p.textContent('#mic-status');
  await p.click('#mic-done'); await p.click('#solo'); await W(p, 500);
  assert(/blocked/.test(denied) && await ev(p, () => __aetheris.G.phase === 'cockpit'), `a refused microphone is explained and the game still starts ("${denied}")`);
  await c.close();
}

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
await W(guest, 700); await shot(guest, '25-multiplayer-guest-view');
await ctx.close();

// ---- mobile layout
const m = await open(B + '?touch', { width: 844, height: 390 }, { hasTouch: true, isMobile: true });
await m.tap('#solo'); await W(m, 800);
await ev(m, () => { [0, 1, 2].forEach(__aetheris.flipSwitch); __aetheris.warp(-120); __aetheris.G.cam = 'chase'; });
await W(m, 1200); await shot(m, '26-mobile-drive');
assert(await m.isVisible('#tb-sonic') && await m.isVisible('#tb-scan') && await m.isVisible('#tb-exit'), 'touch buttons visible on mobile');
await m.tap('#tb-exit'); await W(m, 600);
assert(await ev(m, () => __aetheris.G.phase) === 'foot' && await m.isVisible('#tb-torch'), 'touch EXIT works, TORCH button appears');
await shot(m, '27-mobile-foot');

await browser.close(); server.close();
if (errors.length) { console.log('\nPROBLEMS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nAll smoke checks passed.');
