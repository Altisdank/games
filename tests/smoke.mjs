// Headless end-to-end test in named sections. Each section sets up its own start on its own page, so one can run
// alone, and one that fails or hangs does not stop the others.
//   node tests/run.mjs                        everything, two at a time (npm test)
//   SMOKE_ONLY=maze,coop node tests/smoke.mjs   only these, one after the other
//   SMOKE_QUICK=1                             skip the chapter 1 sections
//   node tests/smoke.mjs --list               the names
// More settings (port, graphics card, browser): tests/harness.mjs. SMOKE_LIMIT: seconds one section may take (600).
import { boot, ev, W, until, shown, ready, listen, picture, pictureDir, onFoot, toHollow, cell, radioQuiet, VIEW } from './harness.mjs';

const sections = [];
const section = (name, fn, opt = {}) => sections.push({ name, fn, ...opt });
const CH1 = { chapter1: true };

let B, browser, out, errors, checks, contexts;
const check = (c, msg) => { checks++; if (!c) { errors.push('ASSERT: ' + msg); console.log('  FAIL', msg); } else console.log('  ok  ', msg); return !!c; };
const context = async (opt = {}) => { const c = await browser.newContext({ viewport: VIEW, ...opt }); contexts.push(c); return c; };
const open = async (query = '', opt = {}, before) => {
  const page = listen(await (await context(opt)).newPage(), errors);
  if (before) await page.addInitScript(before);
  await page.goto(B + query); return ready(page);
};
const shot = (page, name) => picture(page, `${out}/${name}.png`);
const text = (page, id) => page.textContent('#' + id);
const isPaused = (page) => ev(page, () => document.getElementById('pause').classList.contains('show'));
const state = (page) => ev(page, () => { const a = __aetheris, f = a.foot; return { chapter: a.G.chapter, stage: a.story.stage, x: +(f.pos.x - 1200).toFixed(1), y: +f.pos.y.toFixed(1), z: +f.pos.z.toFixed(1), grounded: f.grounded, objective: document.getElementById('objective').textContent, warn: document.getElementById('warn').textContent }; });

// ---- starts
const driving = async (z) => { const p = await open(); await p.click('#solo'); await W(p, 200); await ev(p, (z) => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); if (z) { a.warp(z); a.G.cam = 'chase'; } }, z); return p; };
const hollow = async (query, opt, before) => { const p = await open(query, opt, before); await toHollow(p); await radioQuiet(p); return p; };
// In the maze with the scripted moments behind you (they have their own pictures in maze-shots.mjs) unless told otherwise.
const behind = async (p) => { await ev(p, () => Object.assign(__aetheris.story.maze, { entered: true, scared: true, visited: true })); await radioQuiet(p, ['entrance', 'maze']); };
const maze = async (...a) => { const p = await hollow(...a); await behind(p); return p; };

// ---- maze helpers
const foe = (page, id) => ev(page, (id) => { const a = __aetheris, M = a.mazeLib, e = a.story.maze.stalkers.list.find((e) => e.id === id); return { state: e.state, sus: +e.sus.toFixed(2), c: M.colOf(e.pos.x), r: M.rowOf(e.pos.z), x: e.pos.x, z: e.pos.z }; }, id);
const moved = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const fresh = (page) => ev(page, () => { __aetheris.story.maze.stalkers.reset(); __aetheris.foot.torchOn = false; });
const only = (page, id) => ev(page, (id) => { for (const e of __aetheris.story.maze.stalkers.list) e.off = !!id && e.id !== id; }, id);
const caughtN = (page) => ev(page, () => __aetheris.story.caughtCount);
const homeRow = (page, id) => ev(page, (id) => __aetheris.mazeLib.ENEMIES.find((e) => e.id === id).route[0], id);   // rooms put into the maze move the rows below them
// Walk through cell centres with the real keys (sneaking or running if asked), steering at each in turn.
// The loops that run in the page go through __frames (harness.mjs): a game that stands still ends them at once.
const walkCells = (page, pts, mode = 'sneak', limit = 40) => ev(page, ([pts, mode, limit]) => {
  const a = __aetheris, f = a.foot, M = a.mazeLib, key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }));
  const hold = { sneak: 'KeyC', run: 'ShiftLeft' }[mode], t0 = a.G.time, n0 = a.story.caughtCount; let i = 0;
  if (hold) key('keydown', hold); key('keydown', 'KeyW');
  return __frames(() => {
    if (i < pts.length && Math.hypot(M.cellX(pts[i][0]) - f.pos.x, M.cellZ(pts[i][1]) - f.pos.z) < 0.6) i++;
    if (i >= pts.length || a.story.caughtCount > n0 || a.G.time - t0 > limit) return { reached: i >= pts.length, caught: a.story.caughtCount > n0, c: M.colOf(f.pos.x), r: M.rowOf(f.pos.z), t: +(a.G.time - t0).toFixed(1) };
    f.yaw = Math.atan2(-(M.cellX(pts[i][0]) - f.pos.x), -(M.cellZ(pts[i][1]) - f.pos.z));
  }, () => { key('keyup', 'KeyW'); if (hold) key('keyup', hold); });
}, [pts, mode, limit]);
// name: a picture of the aim, before the stone leaves the hand.
const throwWest = async (page, c, r, name) => {
  await ev(page, ([c, r]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c), 0, M.cellZ(r), Math.PI / 2); a.foot.pitch = 0.44; a.story.maze.stones.carried = Math.max(1, a.story.maze.stones.carried); }, [c, r]);
  await W(page, 300); await page.keyboard.down('g'); await W(page, 350);
  const arc = await ev(page, () => __aetheris.story.maze.stones.arc.visible);
  if (name) await shot(page, name);
  await page.keyboard.up('g');
  return arc;
};

// ================================================================== chapter 1
section('lobby', async () => {
  const page = await open();
  await W(page, 1500); await shot(page, '01-lobby');
  const h2a = await page.textContent('#card h2'); await page.click('#langbtn'); const h2b = await page.textContent('#card h2');
  check(h2a && h2b && h2a !== h2b && /Tidsdriften|Chrono-Drift/.test(h2a + h2b), `language switch changes the lobby text (${h2a} -> ${h2b})`);
  await page.click('#langbtn');
  check(await page.textContent('#card h2') === h2a, 'and back again');
  await page.click('#solo'); await W(page, 1200); await shot(page, '02-cockpit-frost');
  check(await ev(page, () => __aetheris.G.phase) === 'cockpit' && await ev(page, () => document.getElementById('lobby').classList.contains('hide')), 'Play solo puts you in the cockpit');
});

section('drive', async () => {
  const page = await open(); await page.click('#solo'); await W(page, 1200);
  for (const k of ['1', '2', '3']) { await page.keyboard.press(k); await W(page, 500); }
  check(await ev(page, () => __aetheris.skiff.ignition) === 3, 'three switches ignite the skiff');
  await W(page, 2500); await shot(page, '03-cockpit-ready');
  await page.keyboard.down('w'); await W(page, 3000); const early = await ev(page, () => __aetheris.skiff.speed); await W(page, 1000); await shot(page, '04-launch');
  await W(page, 5000); await shot(page, '05-canyon');
  const s1 = await ev(page, () => ({ z: __aetheris.skiff.pos.z, y: __aetheris.skiff.pos.y, sp: __aetheris.skiff.speed, cam: __aetheris.G.cam }));
  console.log('  after 9s throttle', s1);
  check(s1.z < -40 && s1.cam === 'chase', 'skiff launched out of the station into chase cam');
  check(early > 20, `skiff reaches speed (${early.toFixed(0)} m/s)`);
  // drift + boost
  await page.keyboard.down('Space'); await page.keyboard.down('d'); await W(page, 700); await page.keyboard.up('d'); await page.keyboard.down('a'); await W(page, 700); await page.keyboard.up('a'); await page.keyboard.up('Space');
  await ev(page, () => { __aetheris.skiff.flow = Math.max(__aetheris.skiff.flow, 0.6); });
  await page.keyboard.down('Shift'); await W(page, 900); await shot(page, '06-boost');
  check(await ev(page, () => __aetheris.skiff.boostT) > 0.5, 'Flow boost engages');
  await page.keyboard.up('Shift'); await page.keyboard.up('w');
  // sonic vs crystals
  await ev(page, () => { const a = __aetheris; a.warp(-180); a.skiff.vel.set(0, 0, 0); });
  await W(page, 600); await page.keyboard.press('x'); await W(page, 250); await shot(page, '07-sonic');
  await W(page, 900);
  check(await ev(page, () => __aetheris.world.crystals.filter((c) => !c.alive).length) >= 1, 'sonic pulse shatters crystal');
  await ev(page, () => __aetheris.warp(-340)); await W(page, 800); await shot(page, '08-mirror-flats');
}, CH1);

section('trench', async () => {
  const page = await driving(-800);
  await W(page, 1500); await shot(page, '09-trench');
  await page.keyboard.press('q'); await W(page, 900); await shot(page, '10-trench-scan');
  check(await ev(page, () => __aetheris.world.state.abyss) > 0.95, 'abyss atmosphere active in trench');
  // stall + on foot
  await ev(page, () => { __aetheris.world.crystals.forEach((c) => __aetheris.tools.shatterById(c.id)); __aetheris.warp(-925); });
  await W(page, 2500);
  check(await ev(page, () => __aetheris.skiff.stalled && __aetheris.skiff.power < 0.2), 'EM fog stalls the hover-drive');
  await page.keyboard.press('e'); await W(page, 800);
  check(await ev(page, () => __aetheris.G.phase) === 'foot', 'exit vehicle on foot');
  await shot(page, '11-foot-torch');
  await page.keyboard.down('w'); await W(page, 2500); await page.keyboard.up('w');
  const f1 = await ev(page, () => ({ z: __aetheris.foot.pos.z, li: __aetheris.foot.light.intensity }));
  check(f1.z < -930 && f1.li > 30, 'walking with a lit torch');
}, CH1);

section('fissure', async () => {
  const page = await driving(-925); await W(page, 1500); await page.keyboard.press('e'); await W(page, 500);
  // sixteen metres from the middle of the gap, looking down a little: its lip and the dark beyond are in the torch light
  await ev(page, () => { const a = __aetheris, b = a.world.hiddens[0].mesh.position; a.foot.place(b.x, a.world.terrainHeight(b.x, b.z + 16), b.z + 16, 0); a.foot.pitch = -0.3; });
  await W(page, 400); await shot(page, '12-fissure-dark');
  // running at it away from the bridge drops you, a running jump clears it
  const atFissure = () => ev(page, () => { const a = __aetheris, x = a.world.hiddens[0].mesh.position.x - 14; a.foot.place(x, a.world.terrainHeight(x, -978), -978, 0); });
  // the dead skiff slid out over the gap: you step out on firm ground, not into a fall that never ends
  const out = await ev(page, () => { const a = __aetheris, b = a.world.hiddens[0].mesh.position, was = a.skiff.pos.clone(), all = []; for (const dx of [0, -14, 9]) for (const dz of [-3, 0, 4]) { a.skiff.pos.set(b.x + dx, -160, b.z + dz); a.skiff.vel.set(0, 0, 0); a.exitSkiff(); const p = a.foot.pos; all.push([Math.round(p.z - b.z), a.world.terrainHeight(p.x, p.z) > -165]); } a.skiff.pos.copy(was); return all; });
  check(out.every(([z, firm]) => firm && z > 8), `stepping out of a skiff that lies over the fissure puts you on the near side (${JSON.stringify(out)})`);
  await atFissure();
  await page.keyboard.down('w'); await page.keyboard.down('Shift');
  const told = await until(page, () => /run across/.test(document.getElementById('toast').textContent), null, 20, 'raf');
  await page.keyboard.up('w'); await page.keyboard.up('Shift'); await W(page, 500);
  const fz = await ev(page, () => __aetheris.foot.pos.z);
  check(told && fz > -998, `running into the fissure returns you and says what to do (z ${fz.toFixed(0)}${told ? '' : ', nothing said within 20 s'})`);
  await atFissure(); await page.keyboard.down('w'); await page.keyboard.down('Shift');
  await until(page, () => __aetheris.foot.pos.z < -995, null, 20, 'raf'); await page.keyboard.down('Space'); await W(page, 1800);
  for (const k of ['w', 'Shift', 'Space']) await page.keyboard.up(k);
  check(await ev(page, () => __aetheris.foot.pos.z) < -1012, 'a running jump clears the fissure');
  await ev(page, () => { const a = __aetheris, x = a.world.hiddens[0].mesh.position.x; a.foot.place(x, a.world.terrainHeight(x, -975), -975, 0); });
  await page.keyboard.press('q'); await W(page, 1400); await shot(page, '13-fissure-scan');
  check(await ev(page, () => __aetheris.world.hiddens[0].revealed), 'scanner reveals the hidden bridge');
  await page.keyboard.down('w'); await page.keyboard.down('Shift'); await W(page, 5000); await page.keyboard.up('w'); await page.keyboard.up('Shift');
  const f2 = await ev(page, () => ({ z: __aetheris.foot.pos.z, y: __aetheris.foot.pos.y }));
  console.log('  after bridge', f2);
  check(f2.z < -1012, 'crossed the fissure on the revealed bridge');
}, CH1);

section('relic', async () => {
  const page = await driving(-925); await W(page, 1500); await page.keyboard.press('e'); await W(page, 500);
  await ev(page, () => { const a = __aetheris, r = a.world.relic.pos; a.foot.pos.set(r.x, r.y - 2, r.z + 12); a.foot.yaw = 0; });
  await W(page, 500); await shot(page, '14-relic');
  await page.keyboard.down('w'); await W(page, 2200); await page.keyboard.up('w');
  check(await ev(page, () => __aetheris.world.relic.taken), 'Anchor Shard collected');
  // after the relic the game goes on
  await W(page, 600);
  check(!(await ev(page, () => document.getElementById('endcard').classList.contains('show'))), 'no end card after the relic');
  check(/ring in the floor/.test((await state(page)).objective) && await shown(page, 'marker'), 'objective and marker point to the hatch');
  await shot(page, '15-hatch');
  // open sky has no hooks; the drowned city does
  check(await ev(page, () => { const a = __aetheris; return a.world.anchors.every((p) => p.z < -780) && a.world.anchors.length > 10; }), 'no rope hooks under the open sky');
  await ev(page, () => { const a = __aetheris, h = a.world.anchors[3]; a.foot.place(h.x, a.world.terrainHeight(h.x, h.z + 18), h.z + 18, 0); });
  await W(page, 300);
  check(await shown(page, 'reticle'), 'reticle shows the hook in the drowned city');
  await page.keyboard.down('r');
  // The rope eases in at 6 m/s (design/maze.md rope fixes), so watch the highest point over two seconds.
  const sw = await ev(page, () => {
    const a = __aetheris, f = a.foot, t0 = a.G.time; let up = 0, rope = false;
    return __frames(() => { rope ||= !!f.rope; up = Math.max(up, f.pos.y - a.world.terrainHeight(f.pos.x, f.pos.z)); if (a.G.time - t0 > 2) return { rope, up }; });
  });
  await shot(page, '16-city-swing');
  check(sw.rope && sw.up > 2, `rope lifts you off the ground (peak ${sw.up.toFixed(1)} m)`);
  await page.keyboard.up('r'); await W(page, 1500);
  // hint when stuck
  await ev(page, () => { __aetheris.story.stuck = 24.8; }); await W(page, 700);
  check(await ev(page, () => __aetheris.story.hintCount) >= 1, 'a radio hint after 25 s without progress');
}, CH1);

// ================================================================== chapter 2
section('swing', async () => {
  const page = await open(); await page.click('#solo'); await W(page, 200); await onFoot(page);
  await ev(page, () => { const a = __aetheris, h = a.story.hatch.pos; a.foot.enter(h.x, h.z + 2, 0); });
  await W(page, 2600);
  let s = await state(page);
  check(s.chapter === 2 && s.stage === 'swing', `the hatch leads to the Hollow (chapter ${s.chapter}, ${s.stage})`);
  await shot(page, '17-hollow-swing');
  // swing across all three gaps with the real keys: walk to the edge, hold R, let go past the hook
  const autoSwing = (edgeZ, landZ) => ev(page, ([edgeZ, landZ]) => {
    const a = __aetheris, f = a.foot, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    const t0 = a.G.time; let phase = 0, fell = false; f.yaw = 0; key('keydown', 'KeyW');
    return __frames(() => {
      if (phase === 0 && f.pos.z < edgeZ) { key('keydown', 'KeyR'); phase = 1; }
      else if (phase === 1 && f.rope && (f.pos.z < f.rope.anchor.z - 11 || (f.vel.z > -1 && f.pos.z < f.rope.anchor.z))) { key('keyup', 'KeyR'); key('keyup', 'KeyW'); phase = 2; }
      // brake over the far ledge, as a player would
      if (phase === 2) key(!f.grounded && f.pos.z < landZ && f.vel.z < -4 ? 'keydown' : 'keyup', 'KeyS');
      fell ||= f.fell;
      if ((phase === 2 && f.grounded) || fell || a.G.time - t0 > 9) return { ok: phase === 2 && f.grounded && !fell, z: f.pos.z, y: f.pos.y };
    }, () => { for (const c of ['KeyW', 'KeyS', 'KeyR']) key('keyup', c); });
  }, [edgeZ, landZ]);
  for (const [n, edge, land, far] of [[1, -13, -56, -52], [2, -73, -110, -106], [3, -127, -170, -164]]) {
    const r = await autoSwing(edge, land);
    check(r.ok && r.z < far + 0.5, `swing gap ${n} (landed z ${r.z.toFixed(0)}, y ${r.y.toFixed(0)})`);
    await W(page, 500);
  }
  // falling returns you to the last ledge
  await ev(page, () => __aetheris.foot.place(1200, 24, -63, 0)); await W(page, 200);
  await ev(page, () => { const f = __aetheris.foot; f.pos.z = -90; f.pos.y = -10; f.grounded = false; }); await W(page, 2500);
  s = await state(page);
  check(s.y > 10, `a fall returns you to a ledge (y ${s.y})`);
});

section('maze', async () => {
  const { checkMaze } = await import('../src/maze.js');
  const problems = checkMaze();
  check(problems.length === 0, `maze grid: start reaches the exit, every C/o/n reachable, patrol legs clear${problems.length ? ' (' + problems.join('; ') + ')' : ''}`);
  const page = await hollow(); await fresh(page); await cell(page, 8, 2); await W(page, 900);
  const s = await state(page);
  check(s.stage === 'maze' && /Cross to the door/.test(s.objective) && !(await shown(page, 'marker')), `in the maze: the objective names the next gate ("${s.objective}")`);
  const look = await ev(page, () => ({ fov: __aetheris.camera.fov, tunnel: getComputedStyle(document.getElementById('tunnel')).display }));
  check(look.fov < 60 && look.tunnel === 'block', `tunnel vision (FOV ${look.fov.toFixed(0)}, vignette ${look.tunnel})`);
  // the picture as a player lands: with the torch he came down with
  await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 900); await shot(page, '18-maze-landing'); await ev(page, () => { __aetheris.foot.torchOn = false; });
  // rope: allowed under the high roof of the landing, never under the low roof
  await cell(page, 8, 1, Math.PI); await W(page, 300);
  const ropeHigh = await ev(page, () => !!__aetheris.foot.aim);
  await cell(page, 8, 7, Math.PI); await W(page, 300);
  check(ropeHigh && !(await ev(page, () => __aetheris.foot.aim || __aetheris.foot.aimFar)) && !(await shown(page, 'reticle')), 'rope hook in reach from the landing, none under the low roof');
  // a jump in the maze cannot clear anything
  const apex = await ev(page, () => {
    const a = __aetheris, f = a.foot, t0 = a.G.time; let top = 0;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    return __frames(() => { top = Math.max(top, f.pos.y); if (a.G.time - t0 > 1.2) return top; }, () => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })));
  });
  check(apex > 0.5 && apex < 1, `maze jump apex ${apex.toFixed(2)} m`);
  // C sneaks. Ctrl does not, and warns, unless the browser has handed us the keyboard (Ctrl+W closes a tab)
  const sneakKey = async (key, locked) => {
    await ev(page, async (on) => { (await import('/src/input.js')).safety.locked = on; __aetheris.story.maze.ctrlWarnT = 0; document.getElementById('toast').textContent = ''; }, locked);
    await page.keyboard.down(key); await W(page, 200);
    const r = await ev(page, () => ({ crouch: __aetheris.input.crouch, toast: document.getElementById('toast').textContent }));
    await page.keyboard.up(key); await W(page, 100); return r;
  };
  const kC = await sneakKey('c', false), kCtrl = await sneakKey('Control', false), kLocked = await sneakKey('Control', true);
  check(kC.crouch && !kC.toast, 'C sneaks, with no warning');
  check(!kCtrl.crouch && /Sneak with C\. Ctrl\+W closes the tab/.test(kCtrl.toast), `Ctrl alone does not sneak and warns ("${kCtrl.toast}")`);
  check(kLocked.crouch && !kLocked.toast, 'with the keyboard locked Ctrl sneaks too');
  check(await ev(page, () => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; }), 'leaving during play asks first');
});

section('pause', async () => {
  const page = await maze(); await cell(page, 8, 2);
  const watch = () => ev(page, () => { const e = __aetheris.story.maze.stalkers.list.find((e) => e.id === 'W1'); return { x: e.pos.x, z: e.pos.z, t: __aetheris.G.time }; });
  // the key that resumes does nothing else, and an aimed stone stays in the hand
  await ev(page, () => { window.__allowPause = true; __aetheris.story.maze.stones.carried = 1; __aetheris.foot.torchOn = true; });
  await page.keyboard.down('g'); await W(page, 200);
  const aimed = await ev(page, () => __aetheris.story.maze.aiming);
  await ev(page, () => dispatchEvent(new Event('blur')));
  const p1 = await isPaused(page); await page.keyboard.press('f'); const p2 = await isPaused(page);
  // A key that fails to resume is recorded by its check; then the game is made to go on, so that the rest still runs.
  const goOn = () => ev(page, () => __pause(false));
  await page.keyboard.press('p'); const p3 = await isPaused(page); await goOn(); await W(page, 300); await page.keyboard.up('g');
  const after = await ev(page, () => ({ carried: __aetheris.story.maze.stones.carried, torch: __aetheris.foot.torchOn }));
  check(aimed && p1 && p2 && !p3 && after.carried === 1 && after.torch, `pause drops the aim, F does not resume, P does (${JSON.stringify({ aimed, p1, p2, p3, ...after })})`);
  await page.keyboard.press('p'); const p4 = await isPaused(page);
  const a = await watch(); await page.waitForTimeout(1200); const b = await watch();
  await page.keyboard.press('Enter'); const p5 = await isPaused(page); await goOn(); await W(page, 1500); const c = await watch();
  check(p4 && !p5, 'P pauses, Enter goes on');
  check(a.t === b.t && moved(a, b) === 0 && moved(b, c) > 0.5, `the creatures hold still while paused and walk on after (${moved(a, b).toFixed(2)} m, then ${moved(b, c).toFixed(1)} m)`);
  await page.keyboard.press('Escape'); const p6 = await isPaused(page);
  await ev(page, () => document.getElementById('pause').click());
  check(p6 && !(await isPaused(page)), 'Esc pauses, a click on the panel goes on');
  // A window that loses focus pauses only a game without a room. A pause that is asked for never looks at the room,
  // so it is the lost focus that shows whether a closed room is really gone.
  await goOn();
  const blur = async () => { await ev(page, () => dispatchEvent(new Event('blur'))); return isPaused(page); };
  await ev(page, () => { __aetheris.net.room = 'TEST'; });
  const inRoom = await blur();
  await ev(page, () => __aetheris.net.close());
  check(!inRoom && await blur(), `in a room a lost focus does not pause; after the room is closed it does again (paused in the room: ${inRoom})`);
});

section('watcher', async () => {
  // teach torch: the sealed Watcher sees a lit torch through the bars, then loses you in the dark (the first scare plays here)
  const page = await hollow(); await fresh(page); await cell(page, 8, 8, -Math.PI / 2); await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 1600);
  let w0 = await foe(page, 'w0'); const s = await state(page);
  check(w0.state === 'chase' && /sees your light/.test(s.warn), `Watcher sees the lit torch (${w0.state}, "${s.warn}")`);
  check(await ev(page, () => __aetheris.story.maze.scared), 'the first scare has played');
  await shot(page, '19-maze-watcher');
  await page.keyboard.press('f'); await W(page, 2000);
  w0 = await foe(page, 'w0');
  check(w0.state !== 'chase' && await caughtN(page) === 0, `torch out: it loses you (${w0.state}, caught by ${await ev(page, () => __aetheris.story.caughtBy.join(',') || 'none')})`);
  await W(page, 2500); await shot(page, '20-maze-dark');   // once the eye has got used to the dark
});

section('sneak', async () => {
  // teach sneak: sneaking under the bars is not heard; walking is
  const page = await maze(); await fresh(page); await cell(page, 13, 13, Math.PI / 2);
  await walkCells(page, [[11, 13]], 'sneak', 2);
  let b0 = await foe(page, 'b0');
  check(b0.state === 'patrol' && b0.sus === 0, `sneaking is not heard at a distance (b0 ${b0.state}, ${b0.sus})`);
  await walkCells(page, [[4, 13]], 'walk', 2.5);
  b0 = await foe(page, 'b0');
  check(b0.state !== 'patrol', `walking under the bars is heard (b0 ${b0.state})`);
  await cell(page, 2, 13, -Math.PI / 2); await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 600); await shot(page, '20b-maze-torch');
});

section('stones', async () => {
  const page = await maze();
  // first stone: pick it up with E
  await cell(page, 8, 4, 0, 1, 0); await W(page, 300);
  await page.keyboard.press('e'); await W(page, 300);
  check(await ev(page, () => __aetheris.story.maze.stones.carried) === 1, 'E picks up a stone');
  // teach throw: a stone thrown west lures the sleeper out of the only door; sneak through behind it
  await fresh(page);
  // a second one from the pile by the door: with full hands the line under the aim is about the throw
  await cell(page, 12, 15, Math.PI / 2); await W(page, 300); await page.keyboard.press('e'); await W(page, 300);
  check(await ev(page, () => __aetheris.story.maze.stones.full), 'a second stone fills the hands');
  const b1a = await foe(page, 'b1');
  await ev(page, () => { __aetheris.foot.torchOn = true; });   // for the picture: the Blind do not see it
  const arc = await throwWest(page, 12, 15, '21-maze-throw');
  await ev(page, () => { __aetheris.foot.torchOn = false; });
  await W(page, 3000);
  const b1b = await foe(page, 'b1');
  check(arc && b1b.state === 'investigate' && moved(b1a, b1b) > 3, `the Blind follows a thrown stone (b1 ${b1b.state}, at ${b1b.c},${b1b.r}, arc ${arc})`);
  const r = await walkCells(page, [[9, 15], [9, 16], [9, 17], [9, 18]], 'sneak', 20);
  const cp = await ev(page, () => __aetheris.story.maze.cp.join(','));
  check(r.reached && !r.caught && cp === '9,17', `sneaked past the lured sleeper to the checkpoint (${JSON.stringify(r)}, checkpoint ${cp})`);
  // climax lure: a stone along the row outside draws the last sleeper off the door
  await fresh(page);
  const b4a = await foe(page, 'b4'), [, row] = await homeRow(page, 'b4');
  await throwWest(page, 12, row - 1); await W(page, 3000);
  const b4b = await foe(page, 'b4');
  check(b4b.state === 'investigate' && moved(b4a, b4b) > 2, `the last sleeper leaves the door for a stone (b4 ${b4b.state})`);
});

section('caught', async () => {
  const page = await maze(); await fresh(page); await cell(page, 9, 17); await W(page, 300);
  // retry at the checkpoint, torch out, a stone in hand, everyone back where they started
  const n1 = await caughtN(page);
  await ev(page, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'W1'); a.story.maze.stones.carried = 0; a.foot.place(e.pos.x + 0.7, 0, e.pos.z); a.foot.torchOn = true; });
  await W(page, 2200);
  const back = await ev(page, () => { const a = __aetheris, M = a.mazeLib, st = a.story.maze.stalkers.list; return { c: M.colOf(a.foot.pos.x), r: M.rowOf(a.foot.pos.z), torch: a.foot.torchOn, stones: a.story.maze.stones.carried, home: st.every((e) => M.colOf(e.pos.x) === e.route[0][0] && M.rowOf(e.pos.z) === e.route[0][1]) }; });
  check(await caughtN(page) === n1 + 1 && back.c === 9 && back.r === 17 && !back.torch && back.stones >= 1 && back.home, `caught: retry at the checkpoint (${JSON.stringify(back)})`);
  await W(page, 3000);
  check(await caughtN(page) === n1 + 1, 'a still, dark player at the checkpoint is safe after the retry');
  // near miss: one comes right up to a still, silent player to smell him and goes; a step while it is at his face and it has him
  await fresh(page); await only(page, 'B2'); await cell(page, 14, 23); await W(page, 300);
  const n2 = await caughtN(page);
  await ev(page, () => { const a = __aetheris; a.story.maze.stalkers.summon('B2', a.foot.pos); });
  const came = await until(page, () => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').close, null, 30);
  // Turning the head is no movement: look it in the face, a little down, where its head hangs.
  await ev(page, () => { const a = __aetheris, f = a.foot, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); f.yaw = Math.atan2(-(e.pos.x - f.pos.x), -(e.pos.z - f.pos.z)); f.pitch = -0.25; });
  await W(page, 2500);
  const nm = await ev(page, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); return { d: +e.d.toFixed(2), state: e.state, hold: a.story.maze.stalkers.holding, throb: +a.story.maze.look.throb.toFixed(2), warn: document.getElementById('warn').textContent }; });
  await shot(page, '20c-maze-near-miss');
  check(came && await caughtN(page) === n2 && nm.d > 1.8 && nm.hold && nm.throb > 0.5, `near miss: it smells a still player from ${nm.d} m and does not take him (${JSON.stringify({ came, ...nm })})`);
  // Backwards, away from it: walking into it would end the same way whatever it had noticed.
  await page.keyboard.down('s'); await W(page, 2500); await page.keyboard.up('s');
  check(await caughtN(page) === n2 + 1, 'near miss: walking while it is at your face gets you caught');
});

section('run', async () => {
  // one full run through the whole maze with the real keys (enemies held still: this checks the way, not the stealth)
  const page = await maze(); await ev(page, () => __aetheris.story.maze.stalkers.reset(1e9)); await cell(page, 8, 2);
  const run = await ev(page, () => {
    const a = __aetheris, f = a.foot, M = a.mazeLib, key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c })), t0 = a.G.time; let next = null, fell = 0;
    key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
    return __frames(() => {
      // aim at the middle of the next cell until you are there: a corner cut on a bridge is a fall
      const c = M.colOf(f.pos.x), r = M.rowOf(f.pos.z);
      if (f.fell) { fell++; next = null; }
      if (!next || Math.hypot(M.cellX(next[0]) - f.pos.x, M.cellZ(next[1]) - f.pos.z) < 0.6 || Math.abs(next[0] - c) + Math.abs(next[1] - r) > 1) next = M.stepToExit(c, r);
      f.yaw = next ? Math.atan2(-(M.cellX(next[0]) - f.pos.x), -(M.cellZ(next[1]) - f.pos.z)) : 0;
      if (f.pos.z < M.CLIMB_Z - 6 || a.G.time - t0 > 180) return { z: f.pos.z, t: +(a.G.time - t0).toFixed(1), fell };
    }, () => { key('keyup', 'KeyW'); key('keyup', 'ShiftLeft'); });
  });
  console.log('  full run', run);
  check((await state(page)).stage === 'climb', `ran the whole maze to the climb shaft (${run.t} s)`);
  check(run.fell === 0, 'without a fall');
  await shot(page, '22-climb');
});

section('climb', async () => {
  const page = await hollow(), Z = await ev(page, () => __aetheris.mazeLib.CLIMB_Z);
  // hook, reel up, let go, three times. Facing the way you mean to go from the start: the aim holds on to the hook it had.
  const climb = (z, yaw, target) => ev(page, ([z, yaw, target]) => {
    const a = __aetheris, f = a.foot, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
    f.place(1200, f.pos.y, z, yaw);
    const t0 = a.G.time; let phase = 0, hook = null, best = -1; key('keydown', 'KeyR');
    return __frames(() => {
      if (phase === 0 && f.rope) { key('keydown', 'Space'); phase = 1; hook = Math.round(f.rope.anchor.y); }
      else if (phase === 1 && f.rope && f.pos.distanceTo(f.rope.anchor) < 4.5) { key('keyup', 'Space'); key('keyup', 'KeyR'); phase = 2; }
      if (a.G.chapter === 2 && f.grounded && phase) best = Math.max(best, f.pos.y);
      if ((phase === 2 && f.grounded) || f.fell || a.G.chapter === 3 || a.G.time - t0 > 10) return { y: a.G.chapter === 3 ? best : f.pos.y, z: f.pos.z, hook, ok: Math.abs(best - target) < 1 };
    }, () => { key('keyup', 'Space'); key('keyup', 'KeyR'); });
  }, [z, yaw, target]);
  await ev(page, (z) => __aetheris.foot.place(1200, 0, z, 0), Z - 26); await W(page, 300);
  for (const [n, z, yaw, y] of [[1, Z - 26, 0, 12], [2, Z - 46, Math.PI, 24], [3, Z - 16, 0, 36]]) {
    const r = await climb(z, yaw, y);
    if (!check(r.ok, `climb ledge ${n} (y ${r.y.toFixed(0)}, z ${r.z.toFixed(0)}, by the hook at ${r.hook})`)) await ev(page, ([y, z]) => __aetheris.foot.place(1200, y, z, 0), [y, n === 2 ? Z - 9 : Z - 53]);   // recorded; go on from the right ledge
    if (n < 3) await W(page, 400);
  }
  await W(page, 2500);
  const s = await state(page);
  check(s.chapter === 3 && /Call your skiff/.test(s.objective), 'daylight: chapter 3, call your skiff');
  await shot(page, '22-sky');
});

section('sky', async () => {
  { // an upright phone is asked to be turned, but not in the ending
    const m = await open('?touch', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await m.tap('#solo'); await W(m, 300);
    const hint = () => ev(m, () => { const t = document.getElementById('toast'); return t.classList.contains('show') && /sideways/.test(t.textContent) && getComputedStyle(t).visibility === 'visible' && getComputedStyle(t).display !== 'none'; });
    const asked = await hint();
    await ev(m, () => { const a = __aetheris, g = a.story.finale.goal; a.story.enterHollow(); a.story.enterSky(); a.foot.leave(); a.skiff.occupied = true; a.G.phase = 'drive'; a.G.cam = 'chase'; a.story.boarded(); a.skiff.pos.set(g.x, g.y - 4, g.z - 30); a.skiff.alt = g.y - 4; a.skiff.vel.set(0, 0, 25); });
    await until(m, () => __aetheris.G.won, null, 5, 'raf'); await W(m, 100);
    check(asked && !(await hint()), `"Turn the phone sideways" is said at the start and gone in the ending`); await m.context().close();
  }
  const page = await hollow(); await ev(page, () => { __aetheris.story.enterSky(); __aetheris.story.teachT = 0; }); await W(page, 500);   // the cave's rope lesson stays below
  await page.keyboard.press('v'); await W(page, 3200);
  check(await ev(page, () => __aetheris.skiff.pos.distanceTo(__aetheris.foot.pos)) < 8, 'the skiff flies to you');
  await shot(page, '23-skiff-called');
  await page.keyboard.press('e'); await W(page, 600);
  check(await ev(page, () => __aetheris.G.phase === 'drive' && __aetheris.skiff.flight), 'board it: true flight');
  // fly to the Core Anchor with the real keys, steering at the marker's goal
  await page.keyboard.down('w');
  await ev(page, () => {
    const a = __aetheris, key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })); const t0 = a.G.time;
    return __frames(() => {
      const s = a.skiff, f = a.story.finale, t = f.path[a.story.way] || f.goal;
      let d = Math.atan2(s.pos.x - t.x, s.pos.z - t.z) - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      key(d > 0.08 ? 'keydown' : 'keyup', 'KeyA'); key(d < -0.08 ? 'keydown' : 'keyup', 'KeyD');
      key(t.y - s.pos.y > 2 ? 'keydown' : 'keyup', 'Space'); key(t.y - s.pos.y < -2 ? 'keydown' : 'keyup', 'KeyC');
      if (a.G.won || a.G.time - t0 > 60) return a.G.won;
    }, () => { for (const c of ['KeyA', 'KeyD', 'Space', 'KeyC']) key('keyup', c); });
  });
  await page.keyboard.up('w');
  // The ending: the voices, a pause in the middle that holds it, then the card (44 s of game time at most).
  const seen = await ev(page, () => {
    const a = __aetheris, line = document.getElementById('radio-text'), box = document.getElementById('radio').classList, t0 = a.G.time, lines = window.__lines = new Set(); window.__t0 = t0;
    return __frames(() => { if (line.textContent && box.contains('show')) lines.add(line.textContent); if (a.G.time - t0 > 16) return { ending: document.body.classList.contains('ending'), hidden: getComputedStyle(document.getElementById('vitals')).visibility }; });
  });
  check(seen.ending && seen.hidden === 'hidden', `the ending has the screen: speed and marks are gone (${JSON.stringify(seen)})`);
  await shot(page, '24-ending-sky');
  await ev(page, () => { window.__allowPause = true; }); await page.keyboard.press('p');
  const held = await ev(page, () => __aetheris.story.last.t); await page.waitForTimeout(1500);
  check(await isPaused(page) && await ev(page, () => __aetheris.story.last.t) === held, 'a pause holds the ending');
  await page.keyboard.press('Enter'); await W(page, 200);
  check(!(await isPaused(page)) && !(await text(page, 'prompt')).includes('again') && !(await shown(page, 'endcard') && await ev(page, () => document.getElementById('endcard').classList.contains('show'))), 'the Enter that goes on does not count as a skip');
  const end = await ev(page, () => {
    const a = __aetheris, card = document.getElementById('endcard'), line = document.getElementById('radio-text'), box = document.getElementById('radio').classList, lines = window.__lines;
    return __frames(() => {
      if (line.textContent && box.contains('show')) lines.add(line.textContent);
      if (card.classList.contains('show')) dispatchEvent(new Event('blur'));   // the window loses the player the moment the card comes
      if (card.classList.contains('show') || a.G.time - window.__t0 > 60) return { won: a.G.won, card: card.classList.contains('show'), secs: +(a.G.time - window.__t0).toFixed(1), lines: [...lines] };
    });
  });
  const last = ['It is home', 'climbed all the way up', 'stars behind the sea', 'what year it is', 'My clock just moved', 'Now time runs again'].filter((t) => end.lines.some((l) => l.includes(t)));
  check(end.won && end.card && end.secs >= 36 && end.secs <= 45.5 && last.length === 6, `reached the Core Anchor: the last words, then the card (${last.length} of 6 lines heard, card after ${end.secs} s)`);
  const lost = await isPaused(page); await page.click('#resume'); await page.waitForTimeout(300);
  check(lost && !(await isPaused(page)) && await ev(page, () => document.getElementById('endcard').classList.contains('show')), 'a pause the moment the card comes lets go again, and the card stays');
  if (await isPaused(page)) await ev(page, () => { __aetheris.story.last.cardT = -9; document.getElementById('resume').click(); });
  await W(page, 1800);
  await shot(page, '24-ending');
  console.log('  ending:', (await text(page, 'end-stats')).replace(/\s+/g, ' '));
  // the credits lie over the card and give it back; a press closes it, and the skiff flies on with nothing left behind
  await page.click('#end-credits'); const thanks = await ev(page, () => document.getElementById('credits').classList.contains('show'));
  const card = () => ev(page, () => document.getElementById('endcard').classList.contains('show'));
  await page.keyboard.press('Escape'); await W(page, 300); const back = await card(); await page.keyboard.press('Enter'); await W(page, 300);
  check(thanks && back && !(await card()), 'the credits open from the card and close back to it; Enter closes the card');
  await page.keyboard.down('w'); await W(page, 1500); await page.keyboard.up('w');
  const on = await ev(page, () => ({ kmh: Math.round(__aetheris.skiff.speed * 3.6), left: document.body.classList.contains('ending') || document.body.classList.contains('ended') || !!__aetheris.story.last, vitals: getComputedStyle(document.getElementById('vitals')).visibility, whole: document.getElementById('objective').textContent }));
  check(on.kmh > 20 && !on.left && on.vitals === 'visible' && /whole/.test(on.whole), `and you fly on (${JSON.stringify(on)})`);
  await W(page, 1500); await shot(page, '24-after');
  const lead = () => ev(page, () => { const a = __aetheris, m = document.getElementById('marker2'), near = Math.min(...a.world.hiddens.filter((h) => h.kind === 'beacon' && !h.taken).map((h) => h.mesh.position.distanceTo(a.camera.position))); return { seen: getComputedStyle(m).display !== 'none' && getComputedStyle(m).visibility === 'visible', says: m.textContent, near: Math.round(near) }; });
  const mark = await lead(); check(mark.seen && Math.abs(parseInt(mark.says.replace(/\D/g, ''), 10) - mark.near) <= 3, `a mark leads to the nearest beacon still dark (${JSON.stringify(mark)})`);
});

// The rooms of design/bridge.md. The rules asserted here are the ones agreed there.
section('bridge', async () => {
  const lib = await import('../src/maze.js');
  const drops = lib.GRID.flatMap((row, r) => [...row].flatMap((t, c) => (t === '~' ? [[c, r]] : []))), planks = lib.GRID.flatMap((row, r) => [...row].flatMap((t, c) => (t === '+' ? [[c, r]] : [])));
  if (!drops.length || !planks.length) { console.log('  skipped: there are no bridge rooms yet'); return; }
  const at = (c, r) => lib.tileAt(c, r), [bc, br] = planks[0];
  const page = await maze(), hold = () => ev(page, () => { __aetheris.story.maze.stalkers.reset(1e9); __aetheris.foot.torchOn = false; });
  const floorY = () => ev(page, () => __aetheris.foot.pos.y);
  await hold(); await cell(page, bc, br - 1); await W(page, 300); await shot(page, '30-bridge-room');
  let end = br; while (at(bc, end) === '+') end++;
  let r = await walkCells(page, Array.from({ length: end - br + 1 }, (_, i) => [bc, br + i]), 'sneak', 40);
  check(r.reached && Math.abs(await floorY()) < 0.5, `the first bridge can be sneaked across (${JSON.stringify(r)})`);
  // off the side: no fall for ever, and back on the bank, not in the air
  await cell(page, bc, br - 1); await W(page, 300);
  const side = at(bc - 1, br) === '~' ? -1 : 1, n = await caughtN(page);
  await walkCells(page, [[bc, br + 1], [bc + side, br + 1]], 'walk', 4); await W(page, 4500);
  const back = await ev(page, () => { const a = __aetheris, M = a.mazeLib, f = a.foot; return { y: +f.pos.y.toFixed(1), grounded: f.grounded, tile: M.tileAtPos(f.pos.x, f.pos.z) }; });
  check(Math.abs(back.y) < 0.5 && back.grounded && back.tile !== '~' && back.tile !== '+' && await caughtN(page) === n && /You fell/.test(await text(page, 'toast')), `a step off the side puts you back on the bank, not caught, and you are told (${JSON.stringify(back)})`);
  // a stone down the drop: a Blind goes to the edge, steps out and dies; the others are furious; the player, still and dark, is not caught
  await ev(page, () => __aetheris.story.maze.stalkers.reset(0));
  const foes = () => ev(page, () => __aetheris.story.maze.stalkers.list.map((e) => ({ id: e.id, kind: e.kind, dead: !!e.dead, fury: e.fury || 0, sealed: !!e.sealed, y: e.pos.y })));
  const before = (await foes()).filter((e) => e.dead).length;
  await ev(page, ([c, r]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c), 0, M.cellZ(r), 0); a.foot.torchOn = false; a.story.maze.stones.carried = 1; }, [bc + side * 2, br - 1]);
  await W(page, 200); await page.keyboard.down('g'); await W(page, 300); await page.keyboard.up('g');
  await W(page, 400); const left = await ev(page, () => __aetheris.story.maze.stones.carried);
  await until(page, (n) => __aetheris.story.maze.stalkers.list.filter((e) => e.dead).length > n, before, 60);
  let f = await foes(); const dead = f.filter((e) => e.dead);
  check(left === 0 && dead.length === before + 1 && dead.every((e) => e.kind === 'blind'), `a stone down the drop brings one Blind over the edge (dead: ${dead.map((e) => e.id).join(',') || 'none'})`);
  // they answer one after another, from about a second after the body lands
  await until(page, () => __aetheris.story.maze.stalkers.list.some((e) => !e.dead && e.fury > 0), null, 20);
  f = await foes(); const warn = await text(page, 'warn');
  check(f.some((e) => !e.dead && e.fury > 0) && /smell you/.test(warn), `the others are furious, and the screen says so (${f.filter((e) => e.fury > 0).map((e) => e.id).join(',') || 'none'}; "${warn}")`);
  await shot(page, '31-bridge-fury');
  // caught: the dead stay dead, the fury is over, the warning is gone
  const st = await ev(page, () => { const a = __aetheris; a.story.maze.respawn(); return a.story.maze.stalkers.list.map((e) => ({ dead: !!e.dead, fury: e.fury || 0 })); });
  await W(page, 1500);
  check(st.filter((e) => e.dead).length === dead.length && st.every((e) => !e.fury) && !(await text(page, 'warn')), 'a retry keeps the dead dead and ends the fury');
});

section('swedish', async () => {
  const page = await open(); await page.click('#langbtn'); await toHollow(page); await radioQuiet(page);
  await ev(page, () => Object.assign(__aetheris.story.maze, { scared: true, visited: true }));   // he lands now: the voice at the landing is still to come
  await fresh(page); await cell(page, 8, 4, 0, 1, 0); await W(page, 500);
  const s = await state(page), prompt = await text(page, 'prompt'), stats = await ev(page, () => document.body.innerText);
  check(/dörren/i.test(s.objective), `the objective is in Swedish ("${s.objective}")`);
  check(/plocka upp/i.test(prompt) && !/press|pick up/i.test(prompt), `so is the prompt at a stone ("${prompt}")`);
  await cell(page, 8, 8, -Math.PI / 2); await ev(page, () => { __aetheris.foot.torchOn = true; }); await W(page, 1200);
  const warn = await text(page, 'warn');
  check(/ljus|fackla/i.test(warn) && !/light|torch/i.test(warn), `and the warning ("${warn}")`);
  check(!/\b(Stones|Press|Hold|Checkpoint)\b/.test(stats), 'no English line is left on the screen');
  await shot(page, '28-swedish');
});

// ================================================================== around the game
section('broken', async () => {
  // a start screen that cannot start says so, with its English labels intact
  const p = await (await context()).newPage();
  await p.route('**/src/main.js', (r) => r.abort());
  await p.goto(B); await p.waitForTimeout(1500);
  check(/failed to start/.test(await p.textContent('#lobby-msg')) && /play solo/i.test(await p.textContent('#solo')), 'broken start: readable message, labels in the HTML');
});

// The waits themselves (harness.mjs). A game that stands still must end a wait at once and say why: otherwise one
// stop costs a section its whole limit and names nothing.
section('waits', async () => {
  const page = await maze(); await cell(page, 8, 2);
  // what a wait ends with, and how soon: ten seconds is not "at once" any more
  const quick = (wait) => { const t0 = Date.now(); return Promise.race([wait.then(() => 'went on', (e) => String(e.message).split('\n')[0]), new Promise((r) => setTimeout(() => r('still waiting after 10 s'), 10000))]).then((said) => ({ said, secs: (Date.now() - t0) / 1000 })); };
  const loop = () => ev(page, () => { window.__keys = 1; return __frames(() => {}, () => { window.__keys = 0; }); });
  const t0 = await ev(page, () => __aetheris.G.time); await W(page, 400);
  const went = await ev(page, () => __aetheris.G.time) - t0, yes = await until(page, () => true, null, 5), no = await until(page, () => false, null, 0.3);
  check(went >= 0.4 && yes && !no, `a running game: W waits in game time (${went.toFixed(2)} s for 0.4), until answers yes and no`);
  await ev(page, () => { window.__allowPause = true; __pause(true); });
  const paused = [['W', await quick(W(page, 100))], ['until', await quick(until(page, () => false, null, 1))], ['a picture', await quick(shot(page, 'paused'))], ['a loop in the page', await quick(loop())]];
  for (const [name, r] of paused) check(/the game is paused/.test(r.said), `paused: ${name} fails at once and says so ("${r.said}", ${r.secs.toFixed(1)} s)`);
  check(await ev(page, () => window.__keys) === 0, 'and the loop lets go of its keys');
  await ev(page, () => __pause(false));
  const on = await quick(W(page, 100));
  check(on.said === 'went on', `going on again, W waits as before (${on.said})`);
  // No frame at all (a page in the background, a game loop that died): not paused, but game time stands still.
  await ev(page, () => { window.__stall = 2000; __aetheris.renderer.setAnimationLoop(null); });
  const still = await quick(W(page, 100)), stuck = await quick(loop());
  check(/stood still/.test(still.said) && /stood still/.test(stuck.said), `no frames: W and a loop give up at the stall limit, here 2 s ("${still.said}", ${still.secs.toFixed(1)} s)`);
});

section('mic', async () => {
  // the microphone: off by default, asked for only after a click, hears a voice, survives a refusal
  const mk = (mode) => open('', {}, { content: `(${((mode) => {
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
  }).toString()})(${JSON.stringify(mode)})` });
  let p = await mk('ok');
  await W(p, 500);
  check(await ev(p, () => window.__gum === 0 && __aetheris.mic.state === 'off'), 'microphone is off on load and nothing asked for it');
  await toHollow(p); await W(p, 600);
  check(await ev(p, () => window.__gum === 0), 'still not asked for after starting to play');
  await p.click('#mic'); await p.waitForSelector('#micpanel.show');
  const priv = await p.textContent('#micpanel');
  check(/Nothing is recorded, stored or sent/.test(priv) && /headphones/.test(priv), 'the panel says nothing is recorded or sent and suggests headphones');
  await p.click('#mic-on');
  const on = await until(p, () => __aetheris.mic.state === 'on', null, 10);
  check(on, `the microphone is on once it has measured the room (${await ev(p, () => __aetheris.mic.state)})`);
  await shot(p, '27b-mic-panel');
  await p.click('#mic-done');
  // a voice 8 m from a Blind along the floor: it hears it
  await ev(p, async () => { const a = __aetheris, M = a.mazeLib, Z = await import('./src/maze.js'), st = a.story.maze.stalkers; st.reset(0); for (const e of st.list) e.off = e.id !== 'B2'; const e = st.list.find((e) => e.id === 'B2');
    // a cell about 8 m away along the floor (a straight line may go through walls)
    const f = Z.distanceField(M.colOf(e.pos.x), M.rowOf(e.pos.z)); let best;
    for (let r = 0; r < Z.ROWS; r++) for (let c = 0; c < Z.COLS; c++) { const x = M.cellX(c), z = M.cellZ(r), off = Math.abs(f[Z.idxAt(x, z)] - 8); if (!best || off < best.off) best = { x, z, off }; }
    a.foot.place(best.x, 0, best.z, 0); a.foot.torchOn = false; Object.assign(a.story.maze, { entered: true, scared: true, visited: true }); });
  await W(p, 600);
  const quiet = await ev(p, () => __aetheris.story.maze.stalkers.list.find((e) => e.id === 'B2').sus);
  await ev(p, () => window.__setMic(0.3)); await W(p, 1500);
  const heard = await ev(p, () => { const a = __aetheris, e = a.story.maze.stalkers.list.find((e) => e.id === 'B2'); return { voice: +a.mic.voice.toFixed(2), sus: +e.sus.toFixed(2), state: e.state, warn: document.getElementById('warn').textContent }; });
  check(quiet === 0 && heard.voice > 0.5 && (heard.sus > 0.3 || heard.state !== 'patrol'), `talking out loud is heard by a Blind 8 m away (${JSON.stringify(heard)})`);
  await ev(p, () => window.__setMic(0.0005));
  await p.click('#mic'); await p.click('#mic-off');
  check(await ev(p, () => __aetheris.mic.state === 'off' && window.__micStream.getTracks().every((t) => t.readyState === 'ended')), 'turning the microphone off stops its tracks');
  await p.click('#mic-done');
  await p.context().close();
  p = await mk('deny');
  await p.click('#micbtn-lobby'); await p.click('#mic-on');
  await p.waitForFunction(() => __aetheris.mic.state === 'denied', null, { timeout: 10000 }).catch(() => {});   // the check below says so
  const denied = await p.textContent('#mic-status');
  await p.click('#mic-done'); await p.click('#solo'); await W(p, 500);
  check(/blocked/.test(denied) && await ev(p, () => __aetheris.G.phase === 'cockpit'), `a refused microphone is explained and the game still starts ("${denied}")`);
});

// ================================================================== two players
// BroadcastChannel transport: same code path as WebRTC above the wire (tests/net.mjs has the wire).
const pair = async () => {
  const ctx = await context();
  const mk = async () => { const p = listen(await ctx.newPage(), errors); await p.goto(B + '?net=local'); return ready(p); };
  const host = await mk(); await host.click('#create'); await W(host, 500);
  const code = await ev(host, () => __aetheris.net.room);
  const guest = await mk(); await guest.fill('#code', code); await guest.click('#join'); await W(guest, 1500);
  return { host, guest, code };
};
const count = (p) => ev(p, () => __aetheris.remotes.count);

section('coop', async () => {
  const { host, guest, code } = await pair();
  check(await count(host) === 1 && await count(guest) === 1, `room ${code}: both players see each other`);
  await ev(host, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.skiff.yaw = 0.4; });
  await guest.bringToFront(); await W(guest, 1200);
  const rp = await ev(guest, () => { const r = [...__aetheris.remotes.map.values()][0]; return { z: r.skiff.position.z, yaw: r.skiff.rotation.y }; });
  check(Math.abs(rp.z + 150) < 3 && Math.abs(rp.yaw - 0.4) < 0.05, 'guest sees host skiff position + heading (interpolated)');
  await ev(host, () => { const a = __aetheris; a.warp(-190); a.doSonic(); a.doScan(); });
  await W(guest, 1800);
  check(await ev(guest, () => __aetheris.world.crystals.filter((c) => !c.alive).length) >= 1, 'host sonic shatter replicates to guest');
  await ev(guest, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-168); });   // behind the host, looking his way
  await W(guest, 700); await shot(guest, '25-multiplayer-guest-view');
  // The ending is each one's own: the host's runs while the guest plays on, then the guest's, beside the host's skiff.
  const arrive = (p) => ev(p, () => { const a = __aetheris, g = a.story.finale.goal; a.world.takeRelic(); a.story.enterSky(); a.foot.leave(); a.skiff.occupied = true; a.G.phase = 'drive'; a.G.cam = 'chase'; a.story.boarded(); a.skiff.pos.set(g.x, g.y - 4, g.z - 30); a.skiff.alt = g.y - 4; a.skiff.vel.set(0, 0, 25); });
  await arrive(host); await until(host, () => __aetheris.G.won, null, 5, 'raf'); await W(host, 5000); await W(guest, 500);
  const alone = await ev(guest, () => ({ won: __aetheris.G.won, last: !!__aetheris.story.last }));
  await arrive(guest); await until(guest, () => __aetheris.G.won, null, 5, 'raf'); await W(guest, 5000);
  const two = await ev(guest, () => { const a = __aetheris, r = [...a.remotes.map.values()][0], g = a.story.finale.goal; return { apart: +r.skiff.position.distanceTo(a.skiff.pos).toFixed(1), mine: +a.skiff.pos.distanceTo(g).toFixed(1), marker: getComputedStyle(document.getElementById('marker3')).visibility }; });
  check(!alone.won && !alone.last && two.apart > 6 && two.mine < 35 && two.marker === 'hidden', `each has his own ending, the skiffs side by side (${JSON.stringify(two)})`);
  await shot(guest, '25-ending-together');
  for (const p of [host, guest]) { await p.bringToFront(); await p.keyboard.press('Enter'); await W(p, 200); await p.keyboard.press('Enter'); await W(p, 1500); }
  check(await ev(guest, () => document.getElementById('endcard').classList.contains('show') && getComputedStyle(document.querySelector('#endcard .inroom')).display === 'block') && await ev(host, () => document.getElementById('endcard').classList.contains('show')), 'both skip to their cards, and in a room the card says what Play again does');
});

section('coopmaze', async () => {
  const { host, guest, code } = await pair();
  for (const p of [host, guest]) { await onFoot(p); await ev(p, () => { const a = __aetheris; a.story.enterHollow(); a.story.maze.stalkers.reset(1e9); }); await behind(p); }
  await cell(host, 8, 3); await cell(guest, 10, 3, Math.PI / 2); await ev(host, () => { __aetheris.foot.torchOn = true; }); await W(guest, 1200);
  const seen = (p) => ev(p, () => { const a = __aetheris, r = [...a.remotes.map.values()][0]; return { on: r.avatar.visible, x: r.avatar.position.x, z: r.avatar.position.z, t: r.buf.at(-1).s.t }; });
  const at = (c, r) => ev(guest, ([c, r]) => ({ x: __aetheris.mazeLib.cellX(c), z: __aetheris.mazeLib.cellZ(r) }), [c, r]);
  const h = await seen(guest), g = await seen(host);
  check(h.on && g.on && moved(h, await at(8, 3)) < 0.5 && moved(g, await at(10, 3)) < 0.5 && h.t === 1, 'below ground each sees the other where he stands, torch lit');
  await guest.bringToFront(); await shot(guest, '29-coop-maze');
  // a friend's stone: seen, not yours to pick up; if it makes a noise here, it does so once, where it lands
  await ev(guest, () => { const m = __aetheris.story.maze, w = window.__heard = { mine: 0, friend: 0, flew: 0 }; const n = m.stones.onNoise; m.stones.onNoise = (p) => { w.mine++; n?.(p); }; if (m.friendNoise) { const f = m.friendNoise.bind(m); m.friendNoise = (...a) => { w.friend++; return f(...a); }; }
    window.__piles = m.stones.pickups.length; setInterval(() => { w.flew = Math.max(w.flew, m.stones.flying.length); }, 20); });
  await ev(host, () => { const a = __aetheris; a.story.maze.stones.carried = 1; a.foot.yaw = 0; a.foot.pitch = 0.2; });
  await host.keyboard.down('g'); await W(host, 300); await host.keyboard.up('g'); await W(host, 300); await W(guest, 5000);
  const got = await ev(guest, () => { const m = __aetheris.story.maze; return { ...window.__heard, extra: m.stones.pickups.length - window.__piles, left: m.stones.flying.length, rule: !!m.friendNoise }; });
  check(await ev(host, () => __aetheris.story.maze.stones.carried) === 0 && got.flew === 1 && got.left === 0 && got.extra === 0 && got.mine === 0 && got.friend === (got.rule ? 1 : 0), `a friend's stone is seen flying, lies a moment and is not yours (${JSON.stringify(got)})`);
  // each goes his own way: being caught is yours alone
  await ev(guest, () => { const a = __aetheris; a.story.caught(a.story.maze.stalkers.list.find((e) => e.id === 'W1')); }); await W(guest, 2500);
  check(await caughtN(guest) === 1 && await caughtN(host) === 0 && await count(host) === 1, 'when one is caught the other plays on');
  // A pause in a room: only one you ask for (P, Esc, the microphone panel), never a window that lost focus. Your own
  // beasts stand still, the friend plays on and is told.
  await ev(guest, () => { window.__allowPause = true; dispatchEvent(new Event('blur')); });
  const blurred = await isPaused(guest);
  await ev(guest, () => __pause(true)); await W(host, 800);
  const told = await ev(host, () => { const r = [...__aetheris.remotes.map.values()][0]; return { paused: !!r.paused, line: document.getElementById('room').textContent }; });
  const stood = await ev(guest, () => __aetheris.G.time); await W(host, 500);
  check(!blurred && await isPaused(guest) && told.paused && /paused/.test(told.line) && await ev(guest, () => __aetheris.G.time) === stood, `in a room only a pause you ask for holds, and the friend is told (${JSON.stringify(told)})`);
  await ev(guest, () => __pause(false)); await W(host, 800);
  check(!(await isPaused(guest)) && !(await ev(host, () => [...__aetheris.remotes.map.values()][0].paused)), 'he goes on, and the friend sees that too');
  // leaving for real (closing the page asks first; the answer is yes), coming back, and the host leaving
  for (const p of [host, guest]) p.on('dialog', (d) => d.accept().catch(() => {}));
  await guest.goto('about:blank'); await W(host, 600);
  check(await count(host) === 0 && /left/.test(await text(host, 'toast')), `a guest who leaves is gone from the host's game ("${await text(host, 'toast')}")`);
  await guest.goto(`${B}?net=local&room=${code}`); await ready(guest); await guest.click('#join'); await W(guest, 1000);
  check(await count(host) === 1 && await count(guest) === 1, 'he can come back by the invite link');
  await host.goto('about:blank'); await W(guest, 600);
  check(await count(guest) === 0, 'a host who leaves is gone from the guest\'s game');
});

section('hostleft', async () => {
  // The local transport never closes, so PeerJS is played by a small stand-in: a join that fails, a link that drops
  // and comes back, a host who says goodbye, and a link that never comes back.
  const standIn = () => {
    window.__allowPause = true; window.__peers = 0;
    const events = () => ({ h: {}, on(k, f) { (this.h[k] ||= []).push(f); return this; }, once(k, f) { return this.on(k, f); }, off() { return this; }, emit(k, d) { for (const f of this.h[k] || []) f(d); } });
    window.Peer = function () { window.__peers++; return window.__peer = Object.assign(events(), { open: false, destroyed: false, destroy() { this.destroyed = true; }, disconnect() {}, reconnect() {}, connect(peer) { return window.__conn = Object.assign(events(), { peer, open: false, sent: [], send(d) { this.sent.push(d); }, close() { this.open = false; } }); } }); };
  };
  // The host answers: the broker, the link, his hello and his welcome.
  const answer = (page) => ev(page, () => { __peer.emit('open', 'me'); __conn.open = true; __conn.emit('open'); __conn.emit('data', { k: 'hello', id: 'host', c: 1, n: 'Ada' }); __conn.emit('data', { k: 'welcome', id: 'host', mode: 'coop', shattered: [], revealed: [], taken: [], relic: false }); });
  const link = (page) => ev(page, () => { const a = __aetheris; return { toast: document.getElementById('toast').textContent, line: document.getElementById('room').textContent, room: a.net.room, retrying: a.net.retrying, others: a.remotes.count, connected: a.net.connected, chapter: a.G.chapter }; });
  const drop = (page) => ev(page, () => { __conn.open = false; __conn.emit('close'); });
  const blur = async (page) => { await ev(page, () => dispatchEvent(new Event('blur'))); return isPaused(page); };
  const page = await open(); await ev(page, standIn);
  await page.fill('#code', 'ABCD'); await page.click('#join'); await page.waitForTimeout(100);
  await ev(page, () => __peer.emit('error', { type: 'peer-unavailable' })); await page.waitForTimeout(200);
  const f = await ev(page, () => ({ msg: document.getElementById('lobby-msg').textContent, room: __aetheris.net.room, phase: __aetheris.G.phase, stuck: ['solo', 'create', 'join'].filter((id) => document.getElementById(id).disabled) }));
  check(/No room ABCD/.test(f.msg) && !f.room && f.phase === 'lobby' && !f.stuck.length, `a join that fails says why and gives the buttons back (${JSON.stringify(f)})`);
  const joinIn = async (page) => { await page.click('#join'); await page.waitForTimeout(100); await answer(page); await W(page, 300); await onFoot(page); await ev(page, () => __aetheris.story.enterHollow()); await W(page, 300); };
  await joinIn(page);
  check(await count(page) === 1 && await ev(page, () => __aetheris.G.chapter === 2 && __conn.sent.some((d) => d.k === 'hello')), 'joined: the host is there');
  // The link drops without a goodbye (his network, a sleeping laptop): the game goes on and tries to get back in.
  const tries = await ev(page, () => __peers);
  await drop(page); await W(page, 300);
  let g = await link(page);
  check(/Lost contact/i.test(g.toast) && /trying again/i.test(g.line) && g.retrying && !g.others && !g.connected && g.chapter === 2 && !(await blur(page)), `the link drops: you are told, play on, and it tries again (${JSON.stringify(g)})`);
  await page.waitForFunction((n) => __peers > n, tries, { timeout: 15000, polling: 50 });   // the first try comes after a second
  await answer(page); await W(page, 300);
  g = await link(page);
  check(/Back in contact/i.test(g.toast) && !g.retrying && g.connected && g.others === 1 && await ev(page, () => __conn.sent.some((d) => d.k === 'hello')), `the host answers again: back in the room (${JSON.stringify(g)})`);
  // He has a game of his own saved, further on than this one, and came by the invitation link.
  await ev(page, () => { localStorage.setItem('aetheris-run', JSON.stringify({ v: 1, chapter: 3, cp: null, beacons: 4, gates: 12, caught: 0, elapsed: 900 })); history.replaceState(null, '', location.search + (location.search ? '&' : '?') + 'room=ABCD'); });
  // A host who says goodbye is gone at once, with no tries.
  await ev(page, () => __conn.emit('data', { k: 'bye', id: 'host' })); await W(page, 300);
  g = await link(page);
  check(/host left/i.test(g.toast) && !g.room && !g.retrying && !g.others && !g.connected && g.chapter === 2, `the host leaves: you are told and play on where you were (${JSON.stringify(g)})`);
  check(await blur(page), 'and the game can pause again');
  const kept = await ev(page, () => [JSON.parse(localStorage.getItem('aetheris-run')).gates, new URL(location.href).searchParams.get('room')].join());
  check(kept === '12,', `his own saved game, further on, is still there, and the dead invitation is out of the address (${kept})`);
  // A link that never comes back: every try fails (about half a minute), then you are on your own and can pause.
  const lone = await open(); await ev(lone, standIn);
  await lone.fill('#code', 'ABCD'); await joinIn(lone);
  await ev(lone, () => { const real = window.Peer; window.Peer = function () { const p = real(); setTimeout(() => p.emit('error', { type: 'peer-unavailable' }), 20); return p; }; });
  await drop(lone);
  await lone.waitForFunction(() => !__aetheris.net.retrying && !__aetheris.net.room, null, { timeout: 90000, polling: 200 }).catch(() => {});
  g = await link(lone);
  check(/Could not get back/i.test(g.toast) && !g.room && !g.retrying && !g.connected && g.chapter === 2 && await blur(lone), `a link that never comes back: after the tries you are on your own, and can pause (${JSON.stringify(g)})`);
  check(await ev(lone, () => JSON.parse(localStorage.getItem('aetheris-run') || '{}').chapter) === 2, 'and with nothing saved before, this game is saved like one of your own');
});

// ================================================================== phone
const PHONE = [{ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }];
section('phone', async () => {
  const m = await open('?touch', ...PHONE);
  await m.tap('#solo'); await W(m, 800);
  // Not on a line of the terrain's grid: with the eye exactly on one, looking straight along it, two corners of a
  // triangle lie in the camera's own plane, and the software renderer draws that triangle black.
  await ev(m, () => { [0, 1, 2].forEach(__aetheris.flipSwitch); __aetheris.warp(-121.5); __aetheris.G.cam = 'chase'; });
  await W(m, 1200); await shot(m, '26-mobile-drive');
  check(await m.isVisible('#tb-sonic') && await m.isVisible('#tb-scan') && await m.isVisible('#tb-exit'), 'touch buttons visible on mobile');
  await m.tap('#tb-exit'); await W(m, 600);
  check(await ev(m, () => __aetheris.G.phase) === 'foot' && await m.isVisible('#tb-torch'), 'touch EXIT works, TORCH button appears');
  await shot(m, '27-mobile-foot');
});

section('phonemaze', async () => {
  const m = await open('?touch', ...PHONE), cdp = await m.context().newCDPSession(m);
  await m.tap('#solo'); await W(m, 200); await onFoot(m); await ev(m, () => { const a = __aetheris; a.story.enterHollow(); a.story.maze.stalkers.reset(1e9); }); await behind(m); await W(m, 300);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const mid = async (id) => { const b = await m.locator('#' + id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await cell(m, 8, 4, 0, 1, 0); await W(m, 400);
  const label = await text(m, 'tb-pick'), hint = await text(m, 'prompt'), board = await m.isVisible('#tb-exit'); await shot(m, '27c-mobile-stone');
  await m.tap('#tb-pick'); await W(m, 300);
  check(/pick up/i.test(label) && !board && /tap/i.test(hint) && await ev(m, () => __aetheris.story.maze.stones.carried) === 1, `at a stone there is a "${label}" button (and no Board), and one tap takes it ("${hint}")`);
  // hold Throw, drag to aim, let go to throw
  const [tx, ty] = await mid('tb-throw'), yaw = () => ev(m, () => __aetheris.foot.yaw), y0 = await yaw();
  await finger('touchStart', tx, ty); await W(m, 250);
  await finger('touchMove', tx - 40, ty - 20); await finger('touchMove', tx - 80, ty - 30); await W(m, 200);
  const aim = await ev(m, () => ({ arc: __aetheris.story.maze.stones.arc.visible, carried: __aetheris.story.maze.stones.carried })), y1 = await yaw(); await shot(m, '27d-mobile-aim');
  await finger('touchEnd'); await W(m, 200);
  const thrown = await ev(m, () => __aetheris.story.maze.stones.carried);
  check(aim.arc && aim.carried === 1 && Math.abs(y1 - y0) > 0.1 && thrown === 0, `hold Throw, drag to aim, let go: thrown (turned ${(y1 - y0).toFixed(2)})`);
  await W(m, 300);
  check(!(await m.isVisible('#tb-throw')) && !(await m.isVisible('#tb-sonic')), 'no Throw button with an empty hand, no Sonic in the maze');
  // Sneak stays down, the stick walks, Torch puts the light out
  await m.tap('#tb-sneak'); await W(m, 200); await cell(m, 8, 2);
  const start = await ev(m, () => ({ x: __aetheris.foot.pos.x, z: __aetheris.foot.pos.z })), walk = async () => { await finger('touchStart', 150, 250); await finger('touchMove', 150, 220); await finger('touchMove', 150, 190); await W(m, 1000); const r = await ev(m, () => ({ x: __aetheris.foot.pos.x, z: __aetheris.foot.pos.z, sound: __aetheris.foot.sound, crouch: __aetheris.input.crouch })); await finger('touchEnd'); return r; };
  const slow = await walk(); await m.tap('#tb-sneak'); await cell(m, 8, 2); await W(m, 200); const fast = await walk();
  check(slow.crouch && slow.sound === 'sneak' && moved(start, slow) > 1 && !fast.crouch && moved(start, fast) > moved(start, slow) * 1.4, `Sneak holds until tapped again (${moved(start, slow).toFixed(1)} m against ${moved(start, fast).toFixed(1)} m in a second, "${slow.sound}")`);
  const lit = await ev(m, () => __aetheris.foot.torchOn); await m.tap('#tb-torch'); await W(m, 200);
  check(lit !== await ev(m, () => __aetheris.foot.torchOn), 'the Torch button works');
});

// ================================================================== run them
if (process.argv.includes('--list')) { console.log(sections.map((s) => s.name).join('\n')); process.exit(0); }
const pick = (process.env.SMOKE_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean), unknown = pick.filter((n) => !sections.some((s) => s.name === n));
if (unknown.length) { console.log(`No such section: ${unknown.join(', ')}. There are: ${sections.map((s) => s.name).join(', ')}`); process.exit(2); }
const todo = sections.filter((s) => (pick.length ? pick.includes(s.name) : !(process.env.SMOKE_QUICK && s.chapter1)));

const env = await boot(), limit = (+process.env.SMOKE_LIMIT || 600) * 1000, result = [];
B = env.base; browser = env.browser; out = pictureDir('tests/shots');
try {
  for (const s of todo) {
    console.log(`== ${s.name}`); errors = []; checks = 0; contexts = [];
    const mine = errors, t0 = Date.now(); let timer;
    const work = s.fn(); work.catch(() => {});   // after the limit nobody waits for it any more
    try { await Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`took more than ${limit / 1000} s`)), limit); })]); }
    catch (e) { const m = String(e.message || e).split('\n')[0]; mine.push('STOPPED: ' + m); console.log('  STOPPED', m, (e.stack || '').split('\n').find((l) => /smoke\.mjs:\d+/.test(l))?.trim() || ''); }
    clearTimeout(timer);
    for (const c of contexts) await c.close().catch(() => {});
    result.push({ name: s.name, checks, secs: Math.round((Date.now() - t0) / 1000), errors: [...new Set(mine)] });
    console.log(`-- ${s.name}: ${checks} checks, ${result.at(-1).errors.length} problems, ${result.at(-1).secs} s`);
  }
} finally { await env.close(); }
const bad = result.filter((r) => r.errors.length), total = result.reduce((n, r) => n + r.checks, 0);
if (bad.length) { console.log('\nPROBLEMS:\n' + bad.map((r) => r.errors.map((e) => `[${r.name}] ${e}`).join('\n')).join('\n')); process.exit(1); }
console.log(`\nAll ${total} smoke checks passed.`);
process.exit(0);
