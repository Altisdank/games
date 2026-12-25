// Pictures for judging by eye how the creatures, the close-ups, the hands and the fear look, and one measure:
// how much of the screen flashes red on a heartbeat. No pass or fail beyond page errors and a group that stops.
//   node tests/looks-shots.mjs               every group
//   node tests/looks-shots.mjs heads,poses   only these; each has its own page (--list: the names)
// SHOTS: the picture folder (default tests/shots/looks). More settings: tests/harness.mjs.
import * as H from './harness.mjs';
const groups = {}, NAMES = ['heads', 'range', 'scare', 'catch', 'views', 'phone', 'poses', 'pulse', 'flame', 'hands', 'city'];
const pick = process.argv[2] && process.argv[2] !== '--list' ? process.argv[2].split(',') : NAMES, unknown = pick.filter((n) => !NAMES.includes(n));
if (process.argv[2] === '--list' || unknown.length) { console.log(unknown.length ? `No such group: ${unknown}. There are: ${NAMES}` : NAMES.join('\n')); process.exit(unknown.length ? 2 : 0); }
const { browser, base, close } = await H.boot(), out = H.pictureDir('tests/shots/looks');
let page;
const ev = (fn, arg) => page.evaluate(fn, arg), W = (ms) => H.W(page, ms), shot = (name) => H.picture(page, `${out}/${name}.png`);

// In the page: L puts beasts and the player where a picture needs them, and can take the picture from somewhere
// else than the player's eye.
function kit() {
  const a = __aetheris, m = a.story.maze, st = m.stalkers, f = a.foot, S = m.shot, cam = a.camera, M = a.mazeLib;
  m.entered = m.scared = m.visited = true; st.reset(0);
  for (const e of st.list) e.off = true;
  const update = st.update.bind(st), hold = S.update.bind(S);
  window.L = {
    eye: null, t: 99,
    // Nothing thinks, walks or catches: a beast stays where it is put. L.eye: where its head believes you are.
    still() { st.think = st.move = () => {}; st.update = (dt, p, l) => { update(dt, p, L.eye ? { pos: l.pos, yaw: l.yaw, camera: { position: L.eye } } : l); return null; }; },
    beast(id, x, z, yaw, more = {}) { const e = st.list.find((e) => e.id === id); e.off = false; e.pos.set(x, 0, z); e.yaw = yaw; return Object.assign(e, { state: 'patrol', sus: 0 }, more); },
    clear() { S.stop(); for (const e of st.list) { e.off = true; e.pos.y = 0; e.reach = e.fall = e.howl = e.fury = 0; } },
    stand(c, r, yaw, dx = 0, dz = 0, torch = true) { f.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); f.torchOn = torch; return f.pos; },
    // A close-up stops at L.t seconds, so a slow screenshot does not miss the moment.
    held() { S.update = (dt) => hold(Math.max(0, Math.min(dt, L.t - S.t))); },
    // The picture leaves the player's eye: he, his lights and the close-up stay as they are.
    free() {
      L.kept = [S.update, S.camera, f.update]; S.update = S.camera = f.update = () => {}; m.yank = null;
      L.home = [cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, cam.rotation.x];
      for (const l of [f.light, f.dim]) m.hollow.group.attach(l);
      f.hands.rig.visible = S.hand.visible = false;
    },
    back() { [S.update, S.camera, f.update] = L.kept; cam.add(f.light, f.dim); f.hands.rig.visible = true; },
    view(x, y, z, yaw, pitch = 0) { cam.position.set(x, y, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); },
    // Look at point p from `dist` metres: turned `turn` round it from the player's side, `rise` above it (radians).
    orbit(p, turn, rise, dist) {
      const [hx, , hz] = L.home, d = Math.hypot(hx - p.x, hz - p.z) || 1, ux = (hx - p.x) / d, uz = (hz - p.z) / d;
      const c = Math.cos(turn), s = Math.sin(turn), x = p.x + (ux * c + uz * s) * dist * Math.cos(rise), z = p.z + (uz * c - ux * s) * dist * Math.cos(rise), y = p.y + dist * Math.sin(rise);
      L.view(x, y, z, Math.atan2(-(p.x - x), -(p.z - z)), Math.atan2(p.y - y, Math.hypot(p.x - x, p.z - z)));
    },
    // The middle of a head in a close-up: between its neck joint and the tip of its snout.
    head(e) { const F = e.shot.face, k = 0.3 / (F.pos.distanceTo(F.look) || 1); return { x: F.pos.x + (F.look.x - F.pos.x) * k, y: F.pos.y + (F.look.y - F.pos.y) * k, z: F.pos.z + (F.look.z - F.pos.z) * k }; },
  };
}
const KINDS = [['W1', 'stare'], ['B2', 'listener']];

// Both heads as the catch shows them (the real shot, with reduced motion so that nothing shakes), then the same pose
// and light seen from both sides and from below, and with the jaw half open.
groups.heads = async () => {
  for (const [id, name] of KINDS) {
    await ev((id) => { const a = __aetheris; a.settings.set('calm', true); L.clear(); L.still(); const p = L.stand(8, 3, 0); a.story.maze.shot.start('catch', L.beast(id, p.x, p.z - 6, Math.PI), ['side', 1]); }, id);
    await W(900); await shot(`h-${name}-1-caught`);
    await ev(() => L.free());
    for (const [tag, turn, rise, jaw] of [['2-from-the-left', 0.65, 0.05, 0], ['3-from-the-right', -0.9, 0.05, 0], ['4-from-below', 0.2, -0.55, 0], ['5-jaw-half-open', 0, 0.02, 0.5], ['6-jaw-half-open-from-the-right', -0.9, 0.05, 0.5]]) {
      await ev(([id, turn, rise, jaw]) => { const e = __aetheris.story.maze.stalkers.list.find((e) => e.id === id); if (jaw) e.shot.face.jaw = jaw; L.orbit(L.head(e), turn, rise, jaw && !turn ? 1.25 : 1.15); }, [id, turn, rise, jaw]);
      await W(350); await shot(`h-${name}-${tag}`);
    }
    await ev(() => L.back());
  }
};

// Each kind in front of the hall's west wall by torchlight, side-on and unaware, at 3 to 12 m; then facing you.
groups.range = async () => {
  await ev(() => L.still());
  const stage = (list, d, torch = true, awake = false) => ev(([list, d, torch, awake]) => {
    const a = __aetheris, M = a.mazeLib, x = M.cellX(1) - 0.4;
    L.clear(); a.story.maze.stalkers.grace = awake ? 0 : 1e9;
    for (const [id, dz, yaw, more] of list) L.beast(id, x, M.cellZ(3) + dz, yaw, more);
    a.foot.place(x + d, 0, M.cellZ(3), Math.PI / 2); a.foot.torchOn = torch;
  }, [list, d, torch, awake]);
  for (const [id, name] of KINDS) for (const d of [3, 6, 9, 12]) { await stage([[id, name === 'stare' ? 0.3 : -0.3, 0]], d); await W(900); await shot(`r-${name}-side-${d}`); }
  await stage([['W1', 0, -Math.PI / 2]], 6, true, true); await W(1500); await shot('r-stare-sees-6');
  await stage([['W1', 0, -Math.PI / 2]], 9, true, true); await W(1500); await shot('r-stare-sees-9');
  await stage([['W1', 0, -Math.PI / 2, { state: 'chase' }]], 5, true, true); await W(1200); await shot('r-stare-chase-5');
  await stage([['B2', 0, -Math.PI / 2, { state: 'chase' }]], 5, true, true); await W(1200); await shot('r-listener-chase-5');
  await stage([['W1', 1.3, -Math.PI / 2], ['B2', -1.3, -Math.PI / 2]], 8); await W(900); await shot('r-both-8');
  await stage([['W1', 1.3, -Math.PI / 2], ['B2', -1.3, -Math.PI / 2]], 4, false); await W(6000); await shot('r-both-dark-4');
  // a scan: both kinds show through a wall as whole outlines, the Listener's ears too
  await ev(() => { const a = __aetheris, M = a.mazeLib; L.clear(); a.story.maze.stalkers.grace = 1e9; L.stand(8, 5, 0, 0, 1.2); L.beast('B2', M.cellX(7), M.cellZ(8) + 0.5, Math.PI, { state: 'investigate' }); a.tools.scanCd = 0; a.doScan(); });
  await W(700); await shot('r-scan-listener-behind-wall');
};

// The first scare from the eye at four moments, then at 0.3 s from the side (through the wall) and from above,
// first as it is and then with reduced motion, mirrored.
groups.scare = async () => {
  // as staged, and turned over left to right in the runs with reduced motion
  await ev(() => { const S = __aetheris.story.maze.shot, go = S.start.bind(S); S.start = (kind, e) => go(kind, e, ['side', __aetheris.settings.calm ? -1 : 1]); });
  const run = async (calm, times, tag) => {
    await ev((calm) => {
      const a = __aetheris, m = a.story.maze; a.settings.set('calm', calm);
      m.shot.stop(); m.stalkers.reset(0); m.fear.reset(); m.yank = null;
      for (const e of m.stalkers.list) e.off = e.id !== 'w0';
      L.held(); L.t = 0; L.stand(8, 7, Math.PI); m.scared = false;
    }, calm);
    await W(300); await ev(() => L.stand(8, 8, Math.PI));
    for (const t of times) {
      // he is dragged toward the bars until the fallen stones stop him: put him where that moment has him, however long the picture takes
      await ev(([t, calm]) => { const a = __aetheris, m = a.story.maze; L.t = t; if (!calm) { m.yank = null; a.foot.pos.x = a.mazeLib.cellX(8) + Math.min(1.5, 4.5 * t); } }, [t, calm]);
      await page.waitForFunction((t) => __aetheris.story.maze.shot.t >= t - 0.001, t, { timeout: 60000, polling: 50 });
      await W(250); await shot(`s-${tag}-eye-${t}`);
    }
  };
  for (const [calm, tag] of [[false, 'full'], [true, 'calm']]) {
    await run(calm, [0.14, 0.3, 0.5, 0.76], tag);
    await ev(() => { L.t = 99; }); await W(1500);
    await run(calm, [0.3], tag + '-again');
    await ev(() => { const a = __aetheris, M = a.mazeLib; L.free(); a.foot.light.intensity = 34; L.view(M.cellX(8) + 3.4, 2.0, M.cellZ(8) + 7.5, 0, -0.03); });
    await W(350); await shot(`s-${tag}-side-0.3`);
    await ev(() => { const M = __aetheris.mazeLib; L.view(M.cellX(8) + 0.2, 3.9, M.cellZ(8) + 1.3, -1.25, -0.42); });
    await W(350); await shot(`s-${tag}-above-0.3`);
    await ev(() => { L.back(); L.t = 99; }); await W(1500);
  }
};

// Being caught by each kind: 0.4 and 0.8 s in; then with reduced motion looking level, at the floor, and with a
// wall close in front.
groups.catch = async () => {
  const start = (id, calm, how = 'level', torch = true) => ev(([id, calm, how, torch]) => {
    const a = __aetheris, f = a.foot, M = a.mazeLib; a.settings.set('calm', calm);
    L.clear(); L.still(); L.held(); L.t = 0;
    const p = how === 'wall' ? L.stand(1, 3, Math.PI / 2, -1.1, 0, torch) : L.stand(8, 3, 0, 0, 0, torch);
    if (how === 'down') f.pitch = -1.1;
    a.story.maze.shot.start('catch', L.beast(id, how === 'wall' ? p.x + 0.3 : p.x, how === 'wall' ? p.z + 1.2 : p.z - 1.2, 0), ['side', 1]);
  }, [id, calm, how, torch]);
  const at = async (t, name) => {
    await ev((t) => { L.t = t; }, t);
    await page.waitForFunction((t) => __aetheris.story.maze.shot.t >= t - 0.001, t, { timeout: 60000, polling: 50 });
    await W(250); await shot(name);
  };
  for (const [id, name] of KINDS) {
    await start(id, false); await at(0.4, `c-${name}-0.4`); await at(0.8, `c-${name}-0.8`);
    await start(id, false, 'level', false); await at(0.8, `c-${name}-dark-0.8`);
    for (const how of ['level', 'down', 'wall']) { await start(id, true, how); await at(0.8, `c-${name}-calm-${how}`); }
  }
};

// The four views of a catch, each mirrored too, on both kinds, in a passage, with reduced motion so that nothing shakes:
// torch on, then out; then the fall to the floor in motion. `phone`: the same on an upright phone, and the hands after it.
const VIEWS = ['side', 'above', 'low', 'near'], SCREEN = { phone: { width: 414, height: 896 } };
const take = async (id, view, mirror, torch, name, t = 0.6, calm = true) => {
  await ev(([id, view, mirror, torch, t, calm]) => {
    const a = __aetheris; a.settings.set('calm', calm); L.clear(); L.still(); L.held(); L.t = t; a.story.maze.stones.carried = 1;
    const p = L.stand(8, 13, -Math.PI / 2, 0, 0, torch); a.story.maze.shot.start('catch', L.beast(id, p.x + 1.2, p.z, 0), [view, mirror]);
  }, [id, view, mirror, torch, t, calm]);
  await page.waitForFunction((t) => __aetheris.story.maze.shot.t >= t - 0.001, t, { timeout: 60000, polling: 50 }); await W(400); await shot(name);
};
groups.views = async () => {
  for (const [id, name] of KINDS) for (const view of VIEWS) {
    await take(id, view, 1, true, `v-${name}-${view}`); await take(id, view, -1, true, `v-${name}-${view}-mirrored`); await take(id, view, 1, false, `v-${name}-${view}-dark`);
  }
  for (const [id, name] of KINDS) for (const t of [0.12, 0.25, 0.75]) await take(id, 'low', 1, true, `v-motion-${name}-low-${t}`, t, false);
};
groups.phone = async () => {
  for (const [id, name] of KINDS) for (const view of VIEWS) await take(id, view, 1, true, `v-phone-${name}-${view}`);
  await ev(() => L.clear()); await W(1200); await shot('v-phone-hands-after');
};

// The four poses the bridge rooms set by hand: reach, fall, howl and fury, on both kinds.
groups.poses = async () => {
  await ev(() => L.still());
  // side: 1 = seen from its flank, 0 = it faces you. more: the fields. lift: metres above the floor (a ledge that is not there).
  const pose = async (id, name, more, { side = 1, d = 4.6, lift = 0, torch = true, wait = 1400, up = lift ? 0.14 : 0 } = {}) => {
    await ev(([id, more, side, d, lift, torch, up]) => {
      const a = __aetheris, M = a.mazeLib, x = M.cellX(1) - 0.4, z = M.cellZ(3);
      L.clear(); a.story.maze.stalkers.grace = 1e9;
      L.beast(id, x, z, side ? 0 : -Math.PI / 2, more).pos.y = lift;
      a.foot.place(x + d, 0, z + (side ? -0.8 : 0), Math.PI / 2); a.foot.torchOn = torch; a.foot.pitch = up;
    }, [id, more, side, d, lift, torch, up]);
    await W(wait); await shot(`p-${name}`);
  };
  await pose('B2', 'listener-reach-1-floor', { reach: 1 });
  await pose('B2', 'listener-reach-1-ledge', { reach: 1 }, { lift: 1.2, d: 5.6 });
  for (const t of [0.2, 0.6, 1.2]) await pose('B2', `listener-fall-${t}`, { fall: t }, { lift: 1.4, d: 5.6, wait: 500 });
  await pose('B2', 'listener-howl-1', { howl: 1 });
  await pose('B2', 'listener-howl-1-front', { howl: 1 }, { side: 0, d: 3.6, up: -0.12 });
  await pose('B2', 'listener-fury-0', { fury: 0 }, { side: 0, d: 4.6, up: -0.3 });
  await pose('B2', 'listener-fury-1', { fury: 1 }, { side: 0, d: 4.6, up: -0.3 });
  await pose('W1', 'stare-reach-1-ledge', { reach: 1 }, { lift: 1.2, d: 5.6 });
  await pose('W1', 'stare-howl-1', { howl: 1 }, { d: 5.4, up: 0.3 });
  await pose('W1', 'stare-howl-1-front', { howl: 1 }, { side: 0, d: 5.4, up: 0.3 });
  await pose('W1', 'stare-fury-0', { fury: 0 }, { side: 0, d: 3.6, up: 0.32 });
  await pose('W1', 'stare-fury-1', { fury: 1 }, { side: 0, d: 3.6, up: 0.32 });
  await pose('W1', 'stare-fury-0-dark', { fury: 0 }, { side: 0, d: 3.6, up: 0.32, torch: false, wait: 5000 });
  await pose('W1', 'stare-fury-1-dark', { fury: 1 }, { side: 0, d: 3.6, up: 0.32, torch: false, wait: 5000 });
};

// The red pulse at the edges of the eyes, and how much of the screen it flashes (WCAG 2.3.1: a flash counts when it
// fills a quarter of any tenth-of-the-view window; here a window is a third of the picture each way).
groups.pulse = async () => {
  await ev(() => { L.still(); L.stand(8, 13, -Math.PI / 2); window.P = { throb: 1, ring: 1, pulse: 0, shake: 0, bpm: 170 }; __aetheris.story.maze.fear.update = () => window.P; });
  // One frame of the game picture, as numbers.
  const grab = (pulse) => ev((pulse) => new Promise((done) => {
    window.P.pulse = pulse; window.__draw = true; const n = window.__drawn;
    const wait = () => { if (window.__drawn < n + 3) return requestAnimationFrame(wait); const s = __aetheris.renderer.domElement, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'); g.drawImage(s, 0, 0); window.__draw = false; (window.frames_ ||= {})[pulse] = g.getImageData(0, 0, c.width, c.height); done(); };
    requestAnimationFrame(wait);
  }), pulse);
  const flash = (a, b) => ev(([a, b]) => {
    const A = window.frames_[a], B = window.frames_[b], w = A.width, h = A.height, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const red = new Uint8Array(w * h), lum = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const [r1, g1, b1, r2, g2, b2] = [A.data[i * 4], A.data[i * 4 + 1], A.data[i * 4 + 2], B.data[i * 4], B.data[i * 4 + 1], B.data[i * 4 + 2]].map(lin);
      const sat = r1 / (r1 + g1 + b1 || 1) >= 0.8 || r2 / (r2 + g2 + b2 || 1) >= 0.8;
      red[i] = sat && Math.abs(Math.max(0, (r1 - g1 - b1) * 320) - Math.max(0, (r2 - g2 - b2) * 320)) > 20 ? 1 : 0;
      const l1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1, l2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
      lum[i] = Math.abs(l1 - l2) >= 0.1 && Math.min(l1, l2) < 0.8 ? 1 : 0;
    }
    const worst = (m) => { let all = 0, top = 0; const ww = Math.round(w / 3), wh = Math.round(h / 3); for (let i = 0; i < w * h; i++) all += m[i]; for (let y = 0; y + wh <= h; y += 6) for (let x = 0; x + ww <= w; x += 6) { let n = 0; for (let j = y; j < y + wh; j += 2) for (let i = x; i < x + ww; i += 2) n += m[j * w + i]; top = Math.max(top, n * 4 / (ww * wh)); } return [all / (w * h), top]; };
    return [...worst(red), ...worst(lum)].map((v) => +(v * 100).toFixed(1));
  }, [a, b]);
  const row = async (name) => {
    for (const p of [0, 0.15, 0.6, 1]) await grab(p);
    const beat = await flash(0, 1), dub = await flash(0.15, 0.6);
    console.log(`  pulse ${name}: the beat (0 to 1) red ${beat[0]} % of the screen, worst window ${beat[1]} % (limit 25), brightness ${beat[2]} % / ${beat[3]} %; the second thump (0.15 to 0.6) red ${dub[0]} % / ${dub[1]} %`);
  };
  await W(1200); await row('torch on');
  await ev(() => { window.P.pulse = 1; }); await shot('u-pulse-1-torch'); await ev(() => { window.P.pulse = 0; }); await shot('u-pulse-0-torch');
  await ev(() => { __aetheris.foot.torchOn = false; }); await W(6000); await row('torch out');
  await ev(() => { window.P.pulse = 1; }); await shot('u-pulse-1-dark');
  await ev(() => { __aetheris.settings.set('calm', true); }); await W(600); await shot('u-pulse-calm-dark');
};

// The torch flame out in the blurred edge of the tunnel, calm and while chased (the tunnel closes).
groups.flame = async () => {
  await ev(() => { L.still(); L.stand(8, 13, -Math.PI / 2); });
  await W(1500); await shot('f-flame-calm');
  await ev(() => { const M = __aetheris.mazeLib; L.beast('W1', M.cellX(8) + 30, M.cellZ(13), Math.PI / 2, { state: 'chase' }); });
  await W(3000); await shot('f-flame-chased');
};

// The player's own hands: at rest, while the view turns right and left, looking down, and against a wall.
groups.hands = async () => {
  await ev(() => { L.still(); L.stand(8, 3, 0); __aetheris.story.maze.stones.carried = 1; });
  const sway = () => ev(() => { const h = __aetheris.foot.hands; return `torch x ${h.torch.position.x.toFixed(3)}, y ${h.torch.position.y.toFixed(3)}; stone hand x ${h.left.position.x.toFixed(3)}; sx ${h.sx.toFixed(3)}, sy ${h.sy.toFixed(3)}`; });
  await W(1200); await shot('n-hands-rest'); console.log('  hands at rest:', await sway());
  for (const [key, name] of [['ArrowRight', 'right'], ['ArrowLeft', 'left']]) {
    await page.keyboard.down(key); await W(400); console.log(`  hands turning ${name}:`, await sway()); await shot(`n-hands-turn-${name}`); await page.keyboard.up(key); await W(600);
  }
  await ev(() => { __aetheris.foot.pitch = -0.7; }); await W(500); await shot('n-hands-down');
  await ev(() => { L.stand(1, 3, Math.PI / 2, -1.25); __aetheris.story.maze.stones.carried = 2; }); await W(900); await shot('n-hands-wall');
  await ev(() => { L.stand(8, 3, 0, 0, 0, false); }); await W(5000); await shot('n-hands-dark');
};

// Outdoors: the strip of sky over the trench just before and after the dark dome is put away (it must not jump), the
// crystal barrier in the dark, then the drowned city on foot, where the skiff stalls: ahead, to both sides, further in.
const start = {
  city: async () => { await page.click('#solo'); await W(200); await ev(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.G.cam = 'chase'; }); },
};
groups.city = async () => {
  for (const [z, name] of [[-722, 'before'], [-734, 'after']]) { await ev((z) => { const a = __aetheris; a.warp(z); a.skiff.vel.set(0, 0, 0); a.skiff.pitch = 0.5; }, z); await W(1200); await shot(`y-trench-sky-${name}`); }
  // the salt-glass barrier down in the dark: first with the daylight sky still mirrored in it (forced), then as the game draws it
  const glass = (sky) => ev((sky) => { const m = __aetheris.world.crystals.at(-1).group.children[0].material; if (sky) Object.defineProperty(m, 'envMapIntensity', { get: () => 1.4, set() {}, configurable: true }); else delete m.envMapIntensity; }, sky);
  await ev(() => { const a = __aetheris; a.warp(-812); a.skiff.vel.set(0, 0, 0); }); await W(1200);
  await glass(true); await W(300); await shot('y-trench-crystals-with-the-sky-in-them'); await glass(false); await W(300); await shot('y-trench-crystals');
  await ev(() => __aetheris.warp(-925)); await W(2500); await page.keyboard.press('e'); await W(800);
  if (await ev(() => __aetheris.G.phase) !== 'foot') throw new Error('not on foot');
  await shot('y-city-ahead');
  for (const [yaw, name] of [[0.9, 'left'], [-0.9, 'right']]) { await ev((yaw) => { __aetheris.foot.yaw = yaw; }, yaw); await W(400); await shot(`y-city-${name}`); }
  await ev(() => { const a = __aetheris, p = a.foot.pos; a.foot.place(p.x, a.world.groundAt(p.x, -1010, 1e3), -1010, 0); a.foot.pitch = 0.25; }); await W(600); await shot('y-city-further-up');
  await ev(() => { __aetheris.foot.torchOn = false; }); await W(1500); await shot('y-city-torch-out');
};

let bad = 0;
try {
  for (const n of pick) {
    let note; const t0 = Date.now(), errors = [], ctx = await browser.newContext({ viewport: SCREEN[n] || H.VIEW });
    try {
      page = H.listen(await ctx.newPage(), errors); await page.goto(base); await H.ready(page);
      if (start[n]) await start[n](); else { await H.toHollow(page); await ev(kit); }
      note = await groups[n]();
    } catch (e) { errors.push('stopped: ' + String(e.message).split('\n')[0]); }
    await ctx.close().catch(() => {});
    if (errors.length) bad++;
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${n} (${Math.round((Date.now() - t0) / 1000)} s) ${[note, ...new Set(errors)].filter(Boolean).join(' | ')}`);
  }
} finally { await close(); }
console.log('shots in', out); process.exit(bad ? 1 : 0);
