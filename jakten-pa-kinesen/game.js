/* Jakten – side-scrolling chase with a boss at the end of each level.
   Sprites are cut out of the sheets in assets/ at load time by slicer.js. */
'use strict';

const W = 1280, H = 720, GROUND = 664;
// Double jump: part of the game. index.html?enkelhopp turns it off (for comparing while testing).
const DOUBLE = !new URLSearchParams(location.search).has('enkelhopp');
// The start: the plain link opens with the TerraForma Studios a.k.a. AltisDank title pulsing to the bass (intro.js),
// ?utanintro goes straight to the title screen. ?barn is the older opening; its files are only in the local copy.
const START = (q => q.has('barn') ? 'barn' : q.has('utanintro') || q.has('utanbarn') ? '' : 'tagg')(new URLSearchParams(location.search));
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- assets ---------- */
const IMAGES = {
  eddieRun: '01-eddie-run.webp?v=2', kinRun: '02-kinesen-run.webp', pose: '03-eddie-poses.webp?v=2',
  forms: '04-kinesen-boss-forms.webp', boss2: '05a-boss-form2-anim.webp', boss3: '11-boss3-giant.webp', mut: '12-boss3-mutation.webp',
  tuk: '07-tuktuk.webp?v=2', bg1: '08a-bg-soi1.webp', bg2: '08b-bg-soi2.webp', bg3: '08c-bg-soi3.webp',
  obs1: '09a-obstacles-night-market.webp', obs2: '09b-obstacles-chinatown.webp', obs3: '09c-obstacles-canal.webp',
  fx: '10a-effects.webp', ui: '10b-title-ui.webp',
  gf: '13-girlfriend.webp', emut: '14-eddie-mutation.webp?v=2', gpose: '15-eddie-giant.webp?v=2',
  end: '16-end-walking-street.webp?v=2',   // tools/exotics_sign.py
  lady: '06-ladyboy.webp',   // the owner's sheet: 8 poses, 4 x 2, facing left
};
// Eddie's cap print for when he faces left: patches on the same sheet coordinates, so the text still reads right after the flip. Optional.
const LEFT = { eddieRun: '01-eddie-run-left.webp?v=2', pose: '03-eddie-poses-left.webp?v=2', gpose: '15-eddie-giant-left.webp?v=2' };
const LADY_GRID = [4, 2];
// shown on the title screen: the CC BY clips need their makers named
const CREDITS = [
  '© Created by Terraforma Studios a.k.a. AltisDank',
  'Musik: "Le Grand Chase" av Kevin MacLeod (incompetech.com), förkortad, CC BY 4.0 (creativecommons.org/licenses/by/4.0)  ·  "muay thai hard fight" av madmakingmistery (itch.io), CC0',
  'Ljud: "Muay Thai.wav" av RTB45 (freesound.org), bearbetad, CC BY 4.0 (creativecommons.org/licenses/by/4.0)  ·  "city_16" av garsipal, CC0',
];
const VOICES = { gf: 'vo-gf.mp3?v=2', lyssna: 'vo-lyssna.mp3', hordu: 'vo-hor-du.mp3', bord: 'vo-leo-bord.mp3', mamma: 'vo-leo-mamma.mp3' };   // the last two are the boss's own lines: now and then when he throws, and before he jumps
//   // Eddie K's own lines: "Lyssna!" when he gets hurt and when the boss comes in, the long one every time he lands a hit on the boss
const SOUNDS = { boss: 'music-boss.mp3', crowd: 'amb-crowd.mp3', run: 'music-run.mp3', street: 'amb-street.mp3' }; // a missing file is skipped

// where each effect sits on 10a-effects (1914 x 822)
const FX_RECTS = {
  BAM: [20, 12, 300, 146], POW: [340, 12, 284, 152], KRASCH: [632, 12, 324, 152], SMACK: [964, 12, 324, 152],
  BOOM: [1292, 12, 300, 160], NASTAN: [1596, 12, 316, 148],
  burst: [68, 164, 352, 200], dust: [1576, 192, 236, 116], ring: [1024, 196, 488, 136], speed: [476, 204, 492, 120],
  fire: [1584, 328, 292, 188], bird: [940, 332, 320, 180], bomb: [1340, 336, 192, 184], bigDust: [23, 373, 486, 133],
  spark: [177, 511, 335, 174], log: [564, 380, 352, 124], star: [1464, 508, 188, 168],
  heartHalf: [828, 528, 188, 148], heartFull: [508, 532, 180, 144], heartEmpty: [1156, 532, 180, 144],
  ask: [832, 680, 188, 136], alert: [1140, 680, 188, 136], puff: [524, 688, 184, 120],
};
const UI_NAMES = [['title'], ['button', 'buttonHi', 'panel'], ['knockout', 'cleared', 'bubble']];
// pose order on the sheets
const EP = { up: 0, apex: 1, fall: 2, land: 3, duck: 4, hurt: 5, stumble: 6, stomp: 7, point: 8, tired: 9, win: 10, knees: 11 };
const LP = { idle: 0, wave: 1, kiss: 2, hip: 3, laugh: 4, walk: 5, lamp: 6, surprise: 7 };   // 06-ladyboy, in sheet order
const BP = { idle: 0, crouch: 1, jump: 2, slam: 3, log: 4, bomb: 5, fire: 6, dash: 7, hurt: 8, dizzy: 9, panic: 10, dead: 11 };

const S = {};          // sprites
const SND = {};        // audio elements
const diag = [];       // notes from slicing

// the whole file as a blob, or an error: a download that stands still for `ms` is given up instead of waited for for ever
async function getFile(file, ms = 20000) {
  const stop = new AbortController();
  let timer = 0;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), ms); };
  alive();
  try {
    const r = await fetch('assets/' + file, { signal: stop.signal });
    if (!r.ok) throw new Error(file + ' saknas');
    if (!r.body) return await r.blob();
    const parts = [], reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); alive(); }
    return new Blob(parts, { type: r.headers.get('content-type') || '' });
  } catch (e) { throw stop.signal.aborted ? new Error(file + ' svarar inte') : e; } finally { clearTimeout(timer); }
}
async function loadImage(file, tries = 3) {
  let blob;
  for (let i = 1; !blob; i++) try { blob = await getFile(file, 10000); } catch (e) { if (i >= tries) throw e; }
  // createImageBitmap also works while the tab is in the background (Image.decode can wait there for ever)
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* fall back below */ } }
  const im = new Image();
  im.src = URL.createObjectURL(blob);
  await im.decode();
  return im;
}

// A cut-out box can overlap its neighbour's box and catch a sliver of it. Rub out small
// separate shapes that touch the left or right edge of the frame.
function rubEdges(f) {
  const x = f.c.getContext('2d'), d = x.getImageData(0, 0, f.w, f.h), p = d.data, n = f.w * f.h;
  const lab = new Int32Array(n), q = new Int32Array(n), sizes = [0], edge = [false];
  for (let s0 = 0; s0 < n; s0++) {
    if (lab[s0] || p[s0 * 4 + 3] < 40) continue;
    const id = sizes.length; let qh = 0, qt = 0, touch = false; q[qt++] = s0; lab[s0] = id;
    while (qh < qt) {
      const c = q[qh++], cx = c % f.w;
      if (cx === 0 || cx === f.w - 1) touch = true;
      for (const nb of [c - 1, c + 1, c - f.w, c + f.w]) {
        if (nb < 0 || nb >= n || lab[nb] || p[nb * 4 + 3] < 40) continue;
        if ((nb === c - 1 && cx === 0) || (nb === c + 1 && cx === f.w - 1)) continue;
        lab[nb] = id; q[qt++] = nb;
      }
    }
    sizes.push(qt); edge.push(touch);
  }
  const big = Math.max(...sizes);
  for (let i = 0; i < n; i++) { const l = lab[i]; if (l && edge[l] && sizes[l] < big * 0.05) p[i * 4 + 3] = 0; }
  x.putImageData(d, 0, 0);
}

function gridSheet(name, im, cols, rows, opt = {}) {
  const k = Slicer.keyImage(im);
  const cells = Slicer.sliceGrid(k, cols, rows);
  const found = cells.filter(Boolean).length;
  if (found !== cols * rows) diag.push(`${name}: ${found}/${cols * rows} figurer hittade`);
  let frames = cells.map(r => (r ? Slicer.crop(k, r) : null));
  for (const i of opt.clean || []) if (frames[i]) rubEdges(frames[i]);
  const first = frames.find(Boolean);
  frames = frames.map(f => f || first);
  frames.forEach(f => { f.lift = 0; });
  if (opt.lift) for (let ri = 0; ri < rows; ri++) {
    const row = frames.slice(ri * cols, ri * cols + cols);
    const ground = Math.max(...row.map(f => f.bottom));
    row.forEach(f => { f.lift = Math.min(ground - f.bottom, f.h * 0.18); });
  }
  const hs = frames.map(f => f.h).sort((a, b) => a - b);
  const ref = opt.ref != null ? frames[opt.ref].h : hs[(hs.length * 0.6) | 0];
  if (opt.left) for (const f of new Set(frames)) {   // the whole frame again with the print for facing left
    const c = f.left = document.createElement('canvas'), x = (c.width = f.w, c.height = f.h, c.getContext('2d', { willReadFrequently: true }));
    x.drawImage(f.c, 0, 0); x.drawImage(opt.left, -f.sx, -f.sy);
  }
  return { frames, ref };
}

// The graphics card can drop what it holds (little memory, a driver restart, the computer waking up), and a canvas is then
// empty for good: the title, the buttons and every figure vanished while the street stayed. An ImageBitmap made from a canvas
// in ordinary memory (willReadFrequently) can always be sent to the card again, just like the street pictures.
async function keepSprites(o) {
  if (!o || typeof o !== 'object' || !window.createImageBitmap) return;
  if (Array.isArray(o) || !(o.c instanceof HTMLCanvasElement)) { await Promise.all(Object.values(o).filter(v => v && !(v instanceof Node) && !(v instanceof ImageBitmap)).map(keepSprites)); return; }
  for (const k of ['c', 'left']) if (o[k] instanceof HTMLCanvasElement) { const c = o[k]; try { o[k] = await createImageBitmap(c); c.width = c.height = 0; } catch (e) { /* the canvas stays */ } }
}

async function loadAll(onStep) {
  const keys = Object.keys(IMAGES), raw = {};
  let done = 0;
  await Promise.all(keys.map(async k => { raw[k] = await loadImage(IMAGES[k]); onStep(++done / (keys.length + 4), 'Hämtar bilder'); }));
  const left = {};
  await Promise.all(Object.keys(LEFT).map(async k => { try { left[k] = await loadImage(LEFT[k], 1); } catch (e) { /* optional: the ordinary print is mirrored then */ } }));
  const step = async (label, fn) => { onStep(Math.min(0.98, ++done / (keys.length + 4)), label); await new Promise(r => setTimeout(r, 0)); fn(); };
  await step('Skär ut Eddie', () => {
    S.eddieRun = gridSheet('eddieRun', raw.eddieRun, 4, 2, { lift: true, left: left.eddieRun });
    S.pose = gridSheet('pose', raw.pose, 4, 3, { ref: EP.tired, left: left.pose });
  });
  await step('Skär ut Kinesen', () => {
    S.kinRun = gridSheet('kinRun', raw.kinRun, 4, 2, { lift: true });
    const k = Slicer.keyImage(raw.forms), rows = Slicer.sliceRows(k, [3], 1);
    S.forms = (rows[0] || []).map(r => Object.assign(Slicer.crop(k, r), { lift: 0 }));
    if (S.forms.length !== 3) diag.push(`forms: ${S.forms.length}/3`);
    S.boss2 = gridSheet('boss2', raw.boss2, 4, 3, { ref: BP.idle, clean: [BP.bomb, BP.dead] });
    S.boss3 = gridSheet('boss3', raw.boss3, 4, 3, { ref: BP.idle, clean: [BP.bomb, BP.dead] });
    S.mut = gridSheet('mut', raw.mut, 4, 2, { ref: 7 });   // level 3: the Kinesen grows into the giant, 8 frames, shown when you catch up to him
  });
  await step('Skär ut hinder', () => {
    S.tuk = gridSheet('tuk', raw.tuk, 3, 2, { ref: 0 });
    S.gf = gridSheet('gf', raw.gf, 4, 2, { ref: 0, clean: [4, 5] });          // level 3 intro: Eddie's girlfriend comes in, kisses him
    S.emut = gridSheet('emut', raw.emut, 4, 2, { ref: 7 });   // ... and Eddie grows into the giant
    S.gpose = gridSheet('gpose', raw.gpose, 4, 3, { ref: EP.tired, left: left.gpose });   // the giant Eddie, same poses as S.pose
    S.lady = gridSheet('lady', raw.lady, LADY_GRID[0], LADY_GRID[1], { ref: 0 });
    S.obs1 = gridSheet('obs1', raw.obs1, 4, 2); S.obs2 = gridSheet('obs2', raw.obs2, 4, 2); S.obs3 = gridSheet('obs3', raw.obs3, 4, 2);
  });
  await step('Skär ut effekter', () => {
    const k = Slicer.keyImage(raw.fx), sx = k.w / 1914, sy = k.h / 822;
    S.fx = {};
    const comps = Slicer.components(k, 0, 3);
    for (const n in FX_RECTS) {
      const [x, y, w, h] = FX_RECTS[n], r = { x: x * sx, y: y * sy, w: w * sx, h: h * sy };
      r.cx = r.x + r.w / 2; r.cy = r.y + r.h / 2;
      // the listed box only says roughly where the effect is: take the shapes whose centre is in it,
      // so bits of the neighbours do not come along
      const own = comps.filter(c => c.cx >= r.x && c.cx <= r.x + r.w && c.cy >= r.y && c.cy <= r.y + r.h);
      let box = r;
      if (own.length) {                       // never reach outside the listed box: some neighbours touch
        const u = own.reduce(Slicer.union), x0 = Math.max(u.x, r.x), y0 = Math.max(u.y, r.y);
        box = { x: x0, y: y0, w: Math.min(u.x + u.w, r.x + r.w) - x0, h: Math.min(u.y + u.h, r.y + r.h) - y0 };
        box.cx = box.x + box.w / 2; box.cy = box.y + box.h / 2;
      }
      S.fx[n] = Object.assign(Slicer.crop(k, box, 0), { lift: 0 });
    }
    const u = Slicer.keyImage(raw.ui), rows = Slicer.sliceRows(u, [1, 3, 3], 1);
    S.ui = {};
    UI_NAMES.forEach((names, ri) => names.forEach((n, i) => { const r = rows[ri] && rows[ri][i]; if (r) S.ui[n] = Object.assign(Slicer.crop(u, r), { lift: 0 }); else diag.push('ui: ' + n + ' saknas'); }));
  });
  for (const k in S) await keepSprites(S[k]);
  for (const im of [...Object.keys(raw).filter(k => !['bg1', 'bg2', 'bg3', 'end'].includes(k)).map(k => raw[k]), ...Object.values(left)]) if (im && im.close) im.close();   // the whole sheets are not needed any more: about 150 MB back
  S.opening = START && await Opening.load(loadImage, START === 'tagg');   // intro.js
  S.bg1 = raw.bg1; S.bg2 = raw.bg2; S.bg3 = raw.bg3;
  S.end = raw.end;
  if (S.end) { const c = S.endSmall = document.createElement('canvas'), k = (c.width = W, c.height = H, c.getContext('2d', { willReadFrequently: true })); k.imageSmoothingQuality = 'high'; k.drawImage(S.end, 0, 0, W, H); }
  onStep(1, 'Klart');
}

// Music and voices come in behind the game: they are big and optional, so the loading screen never waits for them.
function loadSounds() {
  for (const k of Object.keys(SOUNDS)) getFile(SOUNDS[k]).then(blob => {
    const a = new Audio(URL.createObjectURL(blob)); a.loop = true; a.preload = 'auto'; SND[k] = a;
    if (music && !document.hidden) setMusic(music);         // it was already asked for: start it now
  }).catch(() => { /* optional */ });
  for (const k of Object.keys(VOICES)) getFile(VOICES[k]).then(blob => {
    const a = new Audio(URL.createObjectURL(blob)); a.preload = 'auto'; VO[k] = a;
    if (k === 'gf') a.addEventListener('pause', () => { if (music && !document.hidden) setMusic(music); });   // also fires when the line ends: music back up
  }).catch(() => { /* optional */ });
}

/* ---------- sound ---------- */
let AC = null, OUT = null, muted = false;   // OUT: all made-in-code sounds go through one gain and a limiter
function audioOn() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && !OUT) {
    OUT = AC.createGain(); OUT.gain.value = 0.7;
    const lim = AC.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
    OUT.connect(lim).connect(AC.destination);
  }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}
function tone(f0, f1, dur, type = 'square', vol = 0.12) {
  if (!AC || !OUT || muted) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(OUT); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.25, freq = 900) {
  if (!AC || !OUT || muted) return;
  const n = (AC.sampleRate * dur) | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol; s.buffer = b;
  s.connect(f).connect(g).connect(OUT); s.start();
}
const sfx = {
  jump: () => tone(360, 760, 0.14, 'square', 0.08),
  hit: () => { tone(220, 60, 0.28, 'sawtooth', 0.16); noise(0.18, 0.2, 700); },
  stomp: () => { tone(300, 900, 0.12, 'triangle', 0.2); noise(0.12, 0.25, 1400); },
  boom: () => { noise(0.5, 0.45, 380); tone(120, 40, 0.4, 'sine', 0.3); },
  crash: () => { noise(0.3, 0.35, 1800); tone(500, 120, 0.2, 'square', 0.1); },
  near: () => tone(900, 1300, 0.1, 'triangle', 0.08),
  pickup: () => { tone(520, 520, 0.08, 'square', 0.08); setTimeout(() => tone(780, 780, 0.12, 'square', 0.08), 80); },
  warn: () => tone(700, 700, 0.09, 'square', 0.06),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.18, 'square', 0.1), i * 120)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, f, 0.22, 'triangle', 0.14), i * 160)),
};
const VO = {};
let voFree = 0;        // no shouted line before this time, so they never pile up or wear thin
// the boss's two lines are also written out above him, the girlfriend's in the middle (the sound buttons cover the bottom in small windows); with the sound off too
const CAPTION = { bord: 'JAG KASTADE INGET BORD!', mamma: 'KN***A DIN M***A!', gf: 'LEO CHINESE! LOOK OUT WHEN I FIND YOU!' };
let caption = null;
function say(k) {
  const a = VO[k];
  caption = CAPTION[k] ? { k, text: CAPTION[k], t: 0, life: k === 'gf' ? 8.7 : 1.8 } : null;
  if (!a || muted) { if (caption) voFree = performance.now() + 1500; return; }
  for (const o in VO) if (o !== k) VO[o].pause(); a.currentTime = 0; a.volume = 1; a.play().catch(() => {}); if (k === 'gf' && music) setMusic(music); voFree = performance.now() + ((a.duration || 2) + 0.4) * 1000;
}
// a line as a sound effect: only when no other line is running, after a pause, and not every time
function shout(k, chance, pause) { if (performance.now() < voFree || Math.random() > chance) return; say(k); voFree += pause * 1000; }
let music = '';
function setMusic(mode) {
  music = mode;
  const want = muted ? {} : mode === 'boss' ? { boss: 0.5, crowd: 0.35 } : mode === 'run' ? { run: 0.5, street: 0.3 } : {};
  const duck = VO.gf && !VO.gf.paused ? 0.35 : 1;      // the girlfriend is talking: music steps back
  for (const k in SND) {
    const a = SND[k];
    if (want[k]) { a.volume = want[k] * duck; if (a.paused) a.play().catch(() => {}); }
    else if (!a.paused) { a.pause(); if (k === 'boss') a.currentTime = 0; }
  }
}

/* ---------- drawing helpers ---------- */
function draw(f, x, footY, sc, o = {}) {
  if (!f) return;
  ctx.save();
  ctx.translate(x, footY - (f.lift || 0) * sc);
  if (o.rot) { ctx.translate(0, -f.h * sc / 2); ctx.rotate(o.rot); ctx.translate(0, f.h * sc / 2); }
  ctx.scale((o.flip ? -1 : 1) * sc * (o.sx || 1), sc * (o.sy || 1));
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.drawImage(o.white ? whiteOf(f) : (o.flip && f.left) || f.c, -f.ax, -f.h);
  ctx.restore();
}
// the same cut-out filled white, made once: the two shapes the boss flickers between while he mutates
function whiteOf(f) {
  if (!f.wc) {
    const c = document.createElement('canvas'); c.width = f.c.width; c.height = f.c.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(f.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    f.wc = c;
  }
  return f.wc;
}
function drawC(f, x, y, width, o = {}) { // centred on x,y
  if (!f) return;
  const sc = width / f.w;
  ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot);
  ctx.scale((o.flip ? -1 : 1) * sc, sc * (o.sy || 1));
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.drawImage(f.c, -f.w / 2, -f.h / 2);
  ctx.restore();
}
function text(str, x, y, size, o = {}) {
  ctx.save();
  ctx.font = `${size}px Impact, Anton, "Arial Narrow Bold", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.shadow !== false) { ctx.fillStyle = o.shadowCol || '#e11d1d'; ctx.fillText(str, x + size * 0.06, y + size * 0.07); }
  ctx.strokeStyle = '#0b0708'; ctx.lineWidth = Math.max(4, size * 0.16); ctx.strokeText(str, x, y);
  ctx.fillStyle = o.color || '#f4efe6'; ctx.fillText(str, x, y);
  ctx.restore();
}
// arrows are drawn as shapes: the ▲ ▼ ◀ ▶ characters turn into coloured emoji on phones
function arrow(x, y, dir, size, color) {   // dir: 0 right, 1 down, 2 left, 3 up
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir * Math.PI / 2); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, -size * 0.85); ctx.lineTo(-size * 0.7, size * 0.85); ctx.closePath(); ctx.fill(); ctx.restore();
}
// Level 3 ends outside Walking Street in Pattaya: a neon gate drawn in code, slides in with the boss intro
function drawWalkingStreet() {
  const k = G.scene === 'intro' ? Math.min(1, G.t / 1.0) : 1, e = 1 - Math.pow(1 - k, 3);
  const cx = 640 + (1 - e) * 900, half = 360, top = 92, foot = 600, flick = 0.85 + 0.15 * Math.sin(G.t * 9) * Math.sin(G.t * 23);
  ctx.save();
  ctx.fillStyle = 'rgba(11,7,8,.35)'; ctx.fillRect(0, 0, W, 566);
  for (const sx of [-1, 1]) {   // the two posts
    const x = cx + sx * half;
    ctx.fillStyle = '#1b1416'; ctx.fillRect(x - 26, top + 60, 52, foot - top - 60);
    ctx.strokeStyle = '#e11d1d'; ctx.lineWidth = 3; ctx.strokeRect(x - 26, top + 60, 52, foot - top - 60);
    ctx.shadowColor = '#3fd2ff'; ctx.shadowBlur = 18 * flick; ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 14, top + 80); ctx.lineTo(x - 14, foot - 20); ctx.moveTo(x + 14, top + 80); ctx.lineTo(x + 14, foot - 20); ctx.stroke(); ctx.shadowBlur = 0;
  }
  ctx.fillStyle = '#0b0708'; ctx.fillRect(cx - half - 60, top, half * 2 + 120, 118);   // the sign
  ctx.shadowColor = '#ff2fb0'; ctx.shadowBlur = 24 * flick; ctx.strokeStyle = '#ff5fc8'; ctx.lineWidth = 5;
  ctx.strokeRect(cx - half - 48, top + 12, half * 2 + 96, 94);
  ctx.font = `bold 74px Impact, Anton, "Arial Narrow Bold", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = flick; ctx.fillStyle = '#fff2fb'; ctx.fillText('WALKING STREET', cx, top + 62);
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  for (let i = 0; i < 26; i++) {   // string lights hanging between the posts
    const t = i / 25, x = cx - half + t * half * 2, y = top + 150 + Math.sin(t * Math.PI) * 60;
    ctx.fillStyle = ['#ff5fc8', '#ffd84a', '#7fe3ff'][(i + ((G.t * 4) | 0)) % 3]; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawBg(img, scroll) {
  const bw = img.width * H / img.height;
  let x = -(((scroll % bw) + bw) % bw);
  for (; x < W; x += bw) ctx.drawImage(img, Math.floor(x), 0, Math.ceil(bw) + 1, H);
}

/* ---------- game state ---------- */
const LV = [null,
  { name: 'SOI 1', bg: 'bg1', obs: 'obs1', len: 19000, speed: 430, bossHp: 3, bossH: 250, form: 0, sheet: null, atk: ['table', 'bomb'] },
  { name: 'SOI 7', bg: 'bg2', obs: 'obs2', len: 22000, speed: 470, bossHp: 4, bossH: 290, form: 1, sheet: 'boss2', atk: ['table', 'bomb', 'fire'] },
  { name: 'SOI 15', bg: 'bg3', obs: 'obs3', len: 25000, speed: 510, bossHp: 5, bossH: 440, form: 2, sheet: 'boss3', atk: ['table', 'bomb', 'fire'], double: true },
];
// medium is the game as it was. run: street speed, gap: room between obstacles, dmg: hearts per hit, heal: hearts before a boss,
// boss: extra hits he takes, wait / tele / daze: his pauses, his warning before the jump, how long he can be boxed,
// shot: speed of what he throws, throws: attacks before he jumps, stomps: jumps in a row (0 = as the level says), bombs: extra ones
const DIFF = {
  easy:   { label: 'EASY',   info: 'Lugnt tempo och snälla bossar. Du tål dubbelt så mycket.', run: 0.8, gap: 1.4, dmg: 0.5, heal: 6, boss: -1, wait: 1.6, tele: 1.35, daze: 1.5, shot: 0.8, throws: 2, stomps: 1, bombs: 0 },
  medium: { label: 'MEDIUM', info: 'Lagom svårt.', run: 1, gap: 1, dmg: 1, heal: 2, boss: 0, wait: 1, tele: 1, daze: 1, shot: 1, throws: 2, stomps: 0, bombs: 0 },
  hard:   { label: 'HARD',   info: 'Svåra bossar. Bara HARD räknas på topplistan!', run: 1.1, gap: 0.93, dmg: 1, heal: 1, boss: 1, wait: 0.6, tele: 0.8, daze: 0.8, shot: 1.18, throws: 3, stomps: 2, bombs: 1 },
};
const D = () => DIFF[G.diff];
// ground obstacles, in sheet order: crate, jug, cart, moped, dog, stools, sign, rider
const OB = [{ h: 84 }, { h: 90 }, { h: 128 }, { h: 98 }, { h: 80, vx: 40 }, { h: 94 }, { h: 132 }, { h: 122, vx: 100 }];

const G = { scene: 'load', level: 1, score: 0, t: 0, scroll: 0, speed: 0, dist: 0, shake: 0, obs: [], shots: [], pops: [], parts: [], nextObs: 0, tukAt: [], kx: 1100, touch: false, flash: 0, diff: 'medium', run: null, sel: 1, name: '', next: null, mine: '' };
const P = { x: 250, y: 0, vy: 0, ground: true, duck: false, hurt: 0, inv: 0, hp: 6, tuk: 0, boost: 0, ram: 0, land: 0, face: 1, bounced: false, moving: false };
const B = {};
const K = { jump: false, duck: false, left: false, right: false, jumpBuf: 0, any: false, tap: null, nav: 0 };

function resetPlayer(full) {
  Object.assign(P, { x: 250, y: 0, vy: 0, ground: true, duck: false, hurt: 0, inv: 0, tuk: 0, boost: 0, ram: 0, land: 0, face: 1, bounced: false, kb: 0, kbT: 0, dbl: false });
  if (full) P.hp = 6;
}
function startLevel(n, atBoss) {
  G.level = n; const L = LV[n];
  Object.assign(G, { scene: 'run', t: 0, dist: 0, speed: L.speed * D().run * 0.6, obs: [], shots: [], pops: [], parts: [], nextObs: 900, tukAt: [0.35, 0.75], spawned: 0, kx: 1120, shake: 0, wasBoss: false, lady: null, bossMade: false, guest: { x: 1700, visit: 0 } });
  if (atBoss) Object.assign(G, { dist: L.len, speed: L.speed, tukAt: [], kx: 930 });   // straight to the boss
  P.win = false; P.giant = false; G.rescue = null; G.rescueDue = false; G.rescued = false; B.max = 0; clearInput();
  resetPlayer(true);
  setMusic('run');
}
function pop(name, x, y, size = 230) { G.pops.push({ name, x: clamp(x, 140, W - 140), y: clamp(y, 90, H - 120), size, t: 0, life: 0.75, rot: rand(-0.12, 0.12) }); }
function puff(x, y, n = 3, big = false) {
  for (let i = 0; i < n; i++) G.parts.push({ x: x + rand(-18, 18), y: y + rand(-6, 6), vx: rand(-90, 90), vy: rand(-70, -10), t: 0, life: rand(0.35, 0.6), size: big ? rand(70, 120) : rand(34, 60) });
}

function hurtPlayer(pushDir) {
  if (P.inv > 0 || P.tuk > 0 || G.scene === 'over') return false;
  P.hp -= D().dmg; P.hurt = 0.6; P.inv = 1.5; G.shake = 10; G.flash = 0.12;
  sfx.hit(); pop(pick(['BAM', 'SMACK', 'POW']), P.x + 40, GROUND - P.y - 150, 210); shout('lyssna', 1, 2);
  if (G.scene === 'boss') { P.vy = 520; P.ground = false; P.kb = (pushDir || -1) * 420; P.kbT = 0.35; }
  else G.dist = Math.max(0, G.dist - 260);
  if (P.hp <= 0) { G.wasBoss = G.scene === 'boss'; G.scene = 'over'; G.t = 0; G.sel = 0; P.y = 0; P.vy = 0; P.ground = true; P.kbT = 0; setMusic(''); sfx.lose(); }
  askRescue();
  return true;
}

/* ---------- player ---------- */
function playerBox() {
  if (P.giant && P.tuk <= 0) return { x: P.x, w: 96, y: P.y, h: 250 };
  if (P.tuk > 0) return { x: P.x, w: 170, y: P.y, h: 140 };
  if (P.duck) return { x: P.x + 10, w: 96, y: P.y, h: 66 };
  return { x: P.x, w: 54, y: P.y, h: 140 };
}
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y < b.y + b.h && b.y < a.y + a.h;

function physics(dt, bossMode) {
  const g = 2500;
  K.jumpBuf -= dt;
  if (DOUBLE && K.jumpBuf > 0 && !P.ground && !P.dbl && P.tuk <= 0 && P.hurt < 0.3 && (P.air || 0) > 0.1) {   // second jump in the air
    P.vy = bossMode ? 760 : 800; P.dbl = true; P.bounced = false; P.air = 0; K.jumpBuf = 0;
    tone(520, 1040, 0.12, 'square', 0.08); puff(P.x, GROUND - P.y, 2);
  }
  if (K.jumpBuf > 0 && P.ground && P.hurt < 0.3) {
    P.vy = P.tuk > 0 ? 760 : bossMode ? 1120 : 900; P.ground = false; P.bounced = false; P.dbl = false; P.air = 0; K.jumpBuf = 0;
    sfx.jump(); puff(P.x, GROUND, 2);
  }
  if (!P.ground) {
    P.air = (P.air || 0) + dt;
    if (!K.jump && P.vy > 320 && !P.bounced && P.air > 0.07) P.vy = 320;      // short hop when the button is let go
    P.vy -= g * dt * (K.duck && P.vy < 200 ? 2 : 1);
    P.y += P.vy * dt;
    if (P.y <= 0) { P.y = 0; P.vy = 0; P.ground = true; P.land = 0.12; P.bounced = false; P.dbl = false; puff(P.x, GROUND, 2); }
  }
  P.duck = K.duck && P.ground && P.tuk <= 0;
  P.hurt = Math.max(0, P.hurt - dt); P.inv = Math.max(0, P.inv - dt); P.land = Math.max(0, P.land - dt);
}

function drawPlayer() {
  if (P.inv > 0 && P.tuk <= 0 && ((G.t * 14) | 0) % 2 === 0 && G.scene !== 'over') return;
  const footY = GROUND - P.y, flip = P.face < 0;
  if (P.tuk > 0) {
    const f = S.tuk.frames[P.ram > 0 ? 5 : P.boost > 0 ? 4 : 3];
    const bob = P.ground ? Math.sin(G.t * 30) * 2 : 0;
    draw(f, P.x, footY + bob, 178 / S.tuk.ref, { rot: P.ground ? 0 : -0.06 });
    return;
  }
  if (G.rescue && G.rescue.t >= EM_START && G.rescue.t < EM_END) { const i = Math.min(7, ((G.rescue.t - EM_START) / EM_F) | 0); return draw(S.emut.frames[i], P.x + (i < 7 ? Math.sin(G.t * 55) * (2 + i) : 0), footY, 172 * GIANT_K / S.emut.ref * 0.93); }
  const gs = P.giant && S.gpose;
  const ps = 172 * (gs ? GIANT_K : 1) / (gs ? S.gpose.ref : S.pose.ref), rs = 176 / S.eddieRun.ref, pf = gs ? S.gpose.frames : S.pose.frames;
  if (G.scene === 'over') return draw(pf[EP.knees], P.x, footY, ps, { flip });
  if (P.win) return draw(pf[EP.win], P.x, footY + Math.abs(Math.sin(G.t * 8)) * -10, ps, { flip });
  if (P.hurt > 0.3) return draw(pf[EP.hurt], P.x, footY, ps, { flip });
  if (P.hurt > 0 && P.ground) return draw(pf[EP.stumble], P.x, footY, ps, { flip });
  if (!P.ground) {
    const stomping = G.scene === 'boss' && B.st === 'dizzy' && P.vy < 0 && Math.abs(P.x - B.x) < 150;
    return draw(pf[stomping ? EP.stomp : P.vy > 280 ? EP.up : P.vy > -280 ? EP.apex : EP.fall], P.x, footY, ps, { flip });
  }
  if (P.duck) return draw(pf[EP.duck], P.x, footY, ps, { flip });
  if (P.land > 0) return draw(pf[EP.land], P.x, footY, ps, { flip });
  if (G.scene === 'boss' && !P.moving) return draw(pf[EP.tired], P.x, footY + Math.sin(G.t * 6) * 1.5, ps, { flip });
  if (gs) return draw(pf[P.moving ? EP.stumble : EP.tired], P.x, footY + (P.moving ? Math.abs(Math.sin(G.t * 12)) * -8 : 0), ps, { flip });
  const fr = S.eddieRun.frames[((P.runT || 0) | 0) % 8];
  draw(fr, P.x, footY, rs, { flip });
}


// The secret of the last fight: down to half a heart, Eddie's girlfriend runs in and kisses him, his hearts fill up and he
// grows into a giant for the rest of the fight. Once per fight; whoever never gets that close to losing never sees it.
function askRescue() {
  if (G.level === 3 && G.scene === 'boss' && P.hp === 1 && !G.rescued && S.gf && S.emut && S.gpose) { G.rescued = true; G.rescueDue = true; }
}
function tryRescue() {      // wait until both stand on the ground, nothing can hurt him meanwhile
  if (!G.rescueDue) return false;
  P.inv = Math.max(P.inv, 0.3);
  if (!P.ground || P.hurt > 0 || B.y > 0 || B.st === 'hurt' || B.st === 'dead' || B.st === 'back') return false;
  G.rescueDue = false; G.shots = []; P.inv = 0; P.kbT = 0; P.moving = false;
  G.rescue = { t: 0, x0: P.x, x: clamp(P.x, 260, 700), bx: B.x, fi: -1, said: false, kissed: false };
  B.love = false; B.pose = BP.idle; go('idle');
  return true;
}
function updateRescue(dt) {
  const r = G.rescue; r.t += dt; K.jumpBuf = 0;
  const m = clamp(r.t / 0.6, 0, 1); P.x = lerp(r.x0, r.x, m); B.x = lerp(r.bx, B.home, m);      // both step back to make room for her
  P.face = r.t > 0.9 && r.t < EM_START ? -1 : 1;
  if (!r.said && r.t > GF_T[0]) { r.said = true; say('gf'); }
  if (!r.kissed && r.t > GF_T[0] + GF_T[1] + 0.6) { r.kissed = true; P.hp = 6; tone(900, 1500, 0.12, 'sine', 0.1); }
  if (r.t >= EM_START) {
    const fi = Math.min(8, ((r.t - EM_START) / EM_F) | 0);
    if (fi !== r.fi) { r.fi = fi; if (fi < 8) { tone(240 + fi * 80, 300 + fi * 100, 0.14, 'square', 0.08); G.shake = Math.max(G.shake, 3 + fi); puff(P.x + rand(-50, 50), GROUND - rand(30, 260), 2); } else { P.giant = true; G.shake = 18; G.flash = 0.1; sfx.boom(); sfx.win(); puff(P.x, GROUND - 150, 10, true); } }
  }
  if (r.t >= RESCUE_END) { G.rescue = null; P.inv = 1.5; B.x = B.home; B.hop = false; B.count = 0; B.second = false; B.wait = 0.9; go('idle'); }
}
function gfState() {      // where she is and which frame
  const r = G.rescue, t = r.t, w = GF_T[0], h = GF_T[1], c = GF_T[2], at = r.x - 95;
  if (t >= EM_END) return { x: at + 22 - (t - EM_END) * 620, f: ((t * 10) | 0) % 2, flip: false };
  if (t < w) return { x: lerp(-90, at, t / w), f: ((t * 10) | 0) % 2, flip: true };
  if (t < w + h) return { x: at, f: ((t * 5) | 0) % 2 ? 3 : 2, flip: true };
  if (t < w + h + c) return { x: at + Math.min(1, (t - w - h) / 0.5) * 22, f: t - w - h < 0.6 ? 4 : 5, flip: true };
  return { x: at + 22 - Math.min(1, (t - EM_START) / 0.8) * 70, f: 6, flip: true };
}
function drawGF() {
  const r = G.rescue; if (!r) return;
  const g = gfState();
  draw(S.gf.frames[g.f], g.x, GROUND, 172 / S.gf.ref, { flip: g.flip });
  if (r.kissed && r.t < EM_START + 0.9) { const k = r.t - (GF_T[0] + GF_T[1] + 0.6); for (let n = 0; n < 5; n++) kissHeart(r.x + Math.sin(n * 2.3 + k * 3) * 60, GROUND - 170 - n * 22 - k * 70, 15, Math.sin(k * 5 + n) * 0.3); }
}

// The win screen: she runs in from the right, hugs Eddie, blows him a kiss and then cheers beside him.
const WIN_RUN = 1.1, WIN_HUG = 0.7, WIN_KISS = 0.9, WIN_WAIT = 2.2;   // seconds; WIN_WAIT: when a press starts over, so nobody skips her by accident
function toWin() { G.scene = 'win'; G.t = 0; G.winSaid = G.winKissed = false; }

// The end picture, between the last boss and the win screen: starts close to the EXOTICS PATTAYA shop, then pulls back to all of Walking Street.
const STREET_CLOSE = 2.6, STREET_PULL = 1.8, STREET_SKIP = 4.6, STREET_END = 9;   // seconds: close-up, pulling back, when a press goes on, when it goes on by itself
const STREET_SIGN = [170 / 1672, 326 / 941], STREET_LOOK = 428 / 941, STREET_ZOOM = 2.6;                  // the middle of the sign, as parts of the picture; LOOK: how far down the close-up aims, so the whole shop front shows
function drawStreet() {
  const t = G.t, im = S.end, u = clamp((t - STREET_CLOSE) / STREET_PULL, 0, 1), e = u * u * (3 - 2 * u);
  const z = Math.pow(STREET_ZOOM, 1 - e) * (1 + 0.04 * Math.min(1, t / STREET_CLOSE) * (1 - e)), w = im.width / z, h = im.height / z;
  const x = clamp(STREET_SIGN[0] * im.width - w / 2, 0, im.width - w), y = clamp(STREET_LOOK * im.height - h / 2, 0, im.height - h);
  if (e >= 1) ctx.drawImage(S.endSmall, 0, 0); else ctx.drawImage(im, x, y, w, h, 0, 0, W, H);
  const sx = (STREET_SIGN[0] * im.width - x) / w * W, sy = (STREET_SIGN[1] * im.height - y) / h * H, rad = 150 * z;   // the neon's light breathes
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad), a = 0.13 + 0.07 * Math.sin(t * 5);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  g.addColorStop(0, `rgba(40,150,255,${a})`); g.addColorStop(1, 'rgba(40,150,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (t < 0.5) { ctx.fillStyle = `rgba(11,7,8,${1 - t / 0.5})`; ctx.fillRect(0, 0, W, H); }
  if (t > STREET_SKIP) text('Tryck för att fortsätta', W / 2, 694, 28);
}
function updateWinGF() {
  if (!S.gf) return;
  if (!G.winSaid && G.t > 0.2) { G.winSaid = true; say('gf'); }
  if (!G.winKissed && G.t > WIN_RUN + WIN_HUG) { G.winKissed = true; tone(900, 1500, 0.12, 'sine', 0.1); }
}
function drawWinGF() {
  if (!S.gf) return;
  const t = G.t, hug = WIN_RUN + WIN_HUG, kiss = hug + WIN_KISS, near = W / 2 + 105, side = W / 2 + 150;
  let x = side, f = 6, y = 620;
  if (t < WIN_RUN) { x = lerp(W + 120, near, t / WIN_RUN); f = ((t * 10) | 0) % 2; }
  else if (t < hug) { x = near; f = 4; }
  else if (t < kiss) { x = lerp(near, side, Math.min(1, (t - hug) / 0.25)); f = 5; }
  else y += Math.abs(Math.sin(t * 8 + 1)) * -12;
  draw(S.gf.frames[f], x, y, 200 / S.gf.ref);
  if (t > WIN_RUN) for (let n = 0; n < 6; n++) {      // hearts rising around them, one after another
    const k = (t - WIN_RUN) * 0.55 - n * 0.17; if (k < 0) continue;
    const u = k % 1; kissHeart(W / 2 + 60 + Math.sin(n * 2.4) * 190 + Math.sin(t * 3 + n) * 8, 560 - u * 150, 15 * Math.min(1, u * 6, (1 - u) * 5), Math.sin(t * 4 + n) * 0.25);
  }
}

/* ---------- run scene ---------- */
// The ladyboy (Kinesen's alter ego) stands on the pavement in the background of every run.
// Scenery only: she is outside collisions and scoring.
const GUEST_Y = 577, GUEST_H = 157;
function updateGuest(dt) {
  const a = G.guest; if (!a) return;
  a.x -= G.speed * dt;
  if (G.scene === 'intro') a.x -= 420 * dt;                          // walks off before the boss turns up
  else if (a.x < -160 && G.dist < LV[G.level].len - 3200) { a.visit++; a.x = W + rand(1500, 3400); }
}
function drawGuest() {
  const a = G.guest; if (!a || !S.lady || S.lady.frames.length < 8 || a.x < -110 || a.x > W + 120) return;
  const dx = a.x - P.x, v = a.visit % 4, t = G.t, leaving = G.scene === 'intro';
  let pose;
  if (leaving) pose = LP.walk;
  else if (v === 3) pose = LP.lamp;
  else if (dx > 550) pose = v === 2 ? LP.walk : LP.idle;
  else if (dx > 300) pose = v === 1 ? LP.hip : LP.wave;
  else if (P.tuk > 0 || P.hurt > 0) pose = LP.surprise;
  else if (dx < -90) pose = LP.hip;
  else pose = v === 2 || P.y > 55 ? LP.laugh : LP.kiss;
  const walking = pose === LP.walk, at = walking && !leaving ? (550 - dx) * 0.09 : 0;
  const sway = pose === LP.lamp ? 0 : Math.sin(t * (pose === LP.laugh ? 15 : 4));
  const x = a.x + at, y = GUEST_Y - (walking ? Math.abs(Math.sin((leaving ? t * 60 : at) / 6)) * 3 : 0);
  const alpha = leaving ? clamp((2.6 - t) * 2.5, 0, 1) : 1;
  ctx.save(); ctx.globalAlpha = 0.35 * alpha; ctx.fillStyle = '#0b0708'; ctx.beginPath(); ctx.ellipse(x, GUEST_Y + 2, GUEST_H * 0.27, 7, 0, 0, 7); ctx.fill(); ctx.restore();
  draw(S.lady.frames[pose], x, y, GUEST_H / S.lady.ref, { rot: walking ? 0.035 : 0.015 * sway, sy: 1 + sway * (pose === LP.laugh ? 0.022 : 0.009), alpha });
}
function spawnObstacle() {
  const sheet = S[LV[G.level].obs], n = G.spawned++;
  // level 1 opens with one of each, with a word over it, so jump and duck are learnt at once
  if (G.level === 1 && n === 0) { const f = sheet.frames[0]; return G.obs.push({ kind: 'ground', i: 0, f, x: W + 140, y: 0, h: OB[0].h, w: OB[0].h * f.w / f.h, vx: 0, min: 999, tut: 'HOPPA!' }); }
  if (G.level === 1 && n === 1) return G.obs.push({ kind: 'bird', x: W + 120, y: 96, w: 130, h: 56, vx: 150, min: 999, tut: 'DUCKA!' });
  // two crates on top of each other: too high for one jump, needs the double jump
  const stack = tut => { const f = sheet.frames[0]; return G.obs.push({ kind: 'ground', i: 0, f, stack: true, x: W + 140, y: 0, h: OB[0].h, w: OB[0].h * f.w / f.h, vx: 0, min: 999, tut }); };
  if (DOUBLE && G.level === 1 && n === 2) return stack('DUBBELHOPP!');
  const prev = G.obs[G.obs.length - 1];
  let r = Math.random(); if (r < 0.16 && prev && prev.stack) r = 0.5;   // no bird right after a double jump: you would still be in the air
  if (DOUBLE && r > 0.86) return stack();
  if (r < 0.16) return G.obs.push({ kind: 'bird', x: W + 380, y: 96, w: 130, h: 56, vx: 150, min: 999 });
  if (r < 0.30) return G.obs.push({ kind: 'log', x: W + 120, y: 16, w: 130, h: 44, vx: 210, rot: 0, min: 999 });
  const i = (Math.random() * 8) | 0, d = OB[i], f = sheet.frames[i];
  G.obs.push({ kind: 'ground', i, f, x: W + 140, y: 0, h: d.h, w: d.h * f.w / f.h, vx: d.vx || 0, min: 999 });
}
function obsBox(o) {
  if (o.kind === 'ground') return { x: o.x, w: o.w * 0.66, y: 0, h: o.stack ? 160 : o.h * 0.8 };
  if (o.kind === 'tuk') return { x: o.x, w: 170, y: 0, h: 120 };
  if (o.kind === 'bird') return { x: o.x, w: o.w * 0.7, y: o.y, h: 300 };   // higher than a double jump: it has to be ducked
  return { x: o.x, w: o.w * 0.7, y: o.y, h: o.h };
}
function updateRun(dt) {
  const L = LV[G.level], prog = G.dist / L.len;
  let target = L.speed * D().run * (1 + 0.3 * prog);
  if (P.tuk > 0) target *= P.boost > 0 ? 1.8 : 1.5;
  if (P.hurt > 0) target *= 0.5;
  G.speed += (target - G.speed) * Math.min(1, dt * 4);
  G.scroll += G.speed * dt; G.dist += G.speed * dt;
  P.runT = (P.runT || 0) + G.speed * dt / 36;
  P.moving = true; P.face = 1;
  updateGuest(dt);
  physics(dt, false);
  if (P.tuk > 0) {
    P.tuk -= dt; P.boost -= dt; P.ram -= dt;
    if (Math.random() < dt * 14) puff(P.x - 90, GROUND - 6, 1);
    if (P.tuk <= 0) { P.vy = 620; P.ground = false; P.bounced = true; P.inv = 1.2; puff(P.x, GROUND, 5, true); }
  }
  G.nextObs -= G.speed * dt;
  if (G.nextObs <= 0 && G.dist < L.len - 1500) { spawnObstacle(); G.nextObs = (rand(680, 1040) - G.level * 40) * D().gap + (G.obs[G.obs.length - 1].vx || 0) * 1.8; }   // a mover gets more room behind it
  if (G.tukAt.length && prog > G.tukAt[0]) { G.tukAt.shift(); G.obs.push({ kind: 'tuk', x: W + 220, y: 0, w: 190, h: 150, min: 999 }); G.nextObs = Math.max(G.nextObs, 520); }

  const pb = playerBox();
  for (const o of G.obs) {
    if (o.fly) { o.x += o.fvx * dt; o.fy = (o.fy || 0) + o.fvy * dt; o.fvy -= 1800 * dt; o.rot = (o.rot || 0) + 9 * dt; continue; }
    o.x -= (G.speed + (o.vx || 0)) * dt;
    if (o.kind === 'log') o.rot -= 7 * dt;
    if (o.kind === 'bird') o.lift = lerp(o.lift || 0, !P.ground && P.tuk <= 0 && o.x - P.x < 420 && o.x > P.x - 60 ? clamp(P.y - 40, 0, 230) : 0, Math.min(1, dt * 12));   // it flies up at someone who jumps
    const ob = obsBox(o);
    if (Math.abs(ob.x - pb.x) < (ob.w + pb.w) / 2) o.min = Math.min(o.min, o.kind === 'bird' ? ob.y - (pb.y + pb.h) : pb.y - (ob.y + ob.h));
    if (!o.done && overlap(pb, ob)) {
      if (o.kind === 'tuk') {
        if (P.tuk <= 0) { o.gone = true; P.tuk = 4.5; P.boost = 1.6; P.y = 0; P.vy = 0; P.ground = true; P.inv = 0; P.hurt = 0; sfx.pickup(); pop('POW', P.x + 60, GROUND - 230, 240); puff(P.x, GROUND, 6, true); G.score += 100; }
      } else if (P.tuk > 0) {
        o.fly = true; o.done = true; o.fvx = rand(500, 800); o.fvy = rand(600, 900); P.ram = 0.3; G.shake = 8; G.score += 50;
        sfx.crash(); pop(pick(['KRASCH', 'BAM', 'POW']), o.x + 40, GROUND - 190, 250);
      } else if (hurtPlayer()) o.done = true;
    }
    if (!o.done && o.kind !== 'tuk' && ob.x + ob.w / 2 < pb.x - pb.w / 2) {
      o.done = true;
      if (o.min < 36 && P.tuk <= 0) { pop('NASTAN', P.x + 90, GROUND - P.y - 210, 200); sfx.near(); G.score += 25; }
      else G.score += 10;
    }
  }
  G.obs = G.obs.filter(o => !o.gone && o.x > -260 && o.x < W + 600 && (o.fy || 0) > -900);
  G.kx = lerp(1140, 930, clamp(prog, 0, 1)) + Math.sin(G.t * 2.2) * 14;
  G.score += G.speed * dt * 0.02;
  if (G.dist >= L.len) { G.scene = 'intro'; G.t = 0; G.mutFi = -1; G.mutSwap = false; say('lyssna'); G.obs.forEach(o => { if (!o.fly && o.kind !== 'tuk') { o.fly = true; o.done = true; o.fvx = 600; o.fvy = 700; } }); P.tuk = 0; }
}
function drawObstacles() {
  for (const o of G.obs) {
    const y = GROUND - (o.fy || 0);
    if (o.kind === 'ground') { draw(o.f, o.x, y, o.h / o.f.h, { rot: o.fly ? o.rot : 0 }); if (o.stack) draw(o.f, o.x + 5, y - o.h * 0.9, o.h / o.f.h * 0.96, { rot: o.fly ? -o.rot : 0 }); }
    else if (o.kind === 'tuk') draw(S.tuk.frames[0], o.x, GROUND, 178 / S.tuk.ref);
    else if (o.kind === 'bird') drawC(S.fx.bird, o.x, y - o.y - (o.lift || 0) - o.h / 2 + Math.sin(G.t * 10 + o.x * 0.01) * 8, 150, { flip: true, rot: o.fly ? o.rot : 0 });
    else drawC(tableSprite(), o.x, y - o.y - o.h / 2 - Math.abs(Math.sin(o.rot)) * 8, 150, { rot: o.fly ? o.rot : Math.sin(o.rot) * 0.3 });   // the tables he throws behind him
  }
}

/* ---------- boss ---------- */
const GF_T = [1.2, 0.9, 1.0], EM_F = 0.26, GIANT_K = 2.3;   // girlfriend: seconds walking in, calling out, kissing; seconds per frame of Eddie's growing; giant size relative to normal Eddie
const MUT_PRE = 0.7, MUT_START = 1.0 + 2 * MUT_PRE, MUT_FRAME = 0.42, MUT_END = MUT_START + 8 * MUT_FRAME + 0.9;
const EM_START = GF_T[0] + GF_T[1] + GF_T[2], EM_END = EM_START + 8 * EM_F, RESCUE_END = EM_END + 1.0;   // the rescue's clock: Eddie starts growing, is a giant, the fight goes on
const LADY_ATK = ['kiss', 'fire'], LADY_H = 330, MUT = 1.9;   // the mutated boss: her attacks, her height, seconds of flicker before she appears
function newBoss() {
  const L = LV[G.level];
  Object.assign(B, { x: 1040, y: 0, vy: 0, vx: 0, hp: L.bossHp + D().boss, max: L.bossHp + D().boss, h: L.bossH, st: 'idle', t: 0, wait: 1.5, count: 0, pose: BP.idle, flash: 0, home: 1040, last: '', second: false, kind: '', fired: false, hop: false, scared: G.level === 3, form: '', beep: 0 });
  G.lady = null;
}
function bossBox() { const low = B.st === 'dizzy' || B.st === 'slam'; return { x: B.x, w: B.h * 0.5, y: B.y, h: B.h * (low ? 0.72 : 0.84) }; }
function go(st) { B.st = st; B.t = 0; }
function bossAttack(kind) {
  const lv = G.level, sp = D().shot;       // faster shots also fly further apart, so the rhythm stays the same
  if (kind === 'kiss') {                                           // the ladyboy's own: three blown kisses along the ground, jump them
    for (let i = 0; i < 3; i++) G.shots.push({ kind: 'kiss', x: B.x - B.h * 0.3 + i * 430 * sp, y: 20, vx: -640 * sp, w: 64, h: 56, t: 0, ph: i * 1.7 });
    tone(900, 1500, 0.14, 'sine', 0.12); setTimeout(() => tone(1100, 1700, 0.14, 'sine', 0.1), 130);
  } else if (kind === 'table') {
    G.shots.push({ kind: 'table', x: B.x - B.h * 0.3, y: 18, vx: -(520 + lv * 70) * sp, w: 110, h: 44, rot: 0, t: 0 });
    if (lv >= 2) G.shots.push({ kind: 'table', x: B.x - B.h * 0.3 + 520 * sp, y: 18, vx: -(520 + lv * 70) * sp, w: 110, h: 44, rot: 0, t: 0 });
  } else if (kind === 'bomb') {
    const n = (lv >= 3 ? 2 : 1) + D().bombs;
    for (let i = 0; i < n; i++) {
      const T = 0.95 + i * 0.25, x0 = B.x - B.h * 0.25, y0 = B.h * 0.75, tx = clamp(P.x + (i ? rand(-220, 220) : 0), 80, B.x - 160);
      G.shots.push({ kind: 'bomb', x: x0, y: y0, vx: (tx - x0) / T, vy: (0.5 * 1800 * T * T - y0) / T, phase: 'fly', t: 0 });
    }
  } else if (kind === 'fire') {
    const xs = [P.x, P.x - 240, P.x + 240].map(x => clamp(x, 70, B.x - 170));
    [...new Set(xs.map(x => Math.round(x / 60) * 60))].forEach(x => G.shots.push({ kind: 'fire', x, t: 0 }));
    sfx.warn();
  }
}
function updateBoss(dt) {
  if (G.rescue || tryRescue()) return updateRescue(dt);
  const L = LV[G.level];
  B.t += dt; B.flash = Math.max(0, B.flash - dt);
  // player
  let mv = (K.right ? 1 : 0) - (K.left ? 1 : 0);
  if (P.kbT > 0) { P.kbT -= dt; P.x += P.kb * dt; mv = 0; }
  if (P.hurt > 0.3) mv = 0;
  // no hiding behind him while he stands at his spot throwing things
  const wall = (B.st === 'idle' || B.st === 'throw' || B.st === 'tele' || B.st === 'mutate') && B.y <= 0 ? Math.min(W - 60, B.x + 70) : W - 60;
  P.x = clamp(P.x + mv * 420 * dt, 60, wall);
  P.moving = mv !== 0; if (mv) { P.runT = (P.runT || 0) + dt * 13; }
  P.face = B.st === 'dead' ? 1 : (P.x <= B.x ? 1 : -1);
  physics(dt, true);

  if (B.st === 'idle') {
    B.pose = BP.idle;
    if (B.t > B.wait) {
      if (!B.scared && G.level === 3 && B.hp <= Math.ceil(B.max / 2)) {   // last level: he mutates into his alter ego instead
        B.scared = true; B.beep = 0; G.shots = []; go('mutate');
      }
      else if (!B.scared && B.hp <= Math.ceil(B.max / 2)) {      // once per fight: the ladyboy turns up behind him
        B.scared = true; G.lady = { x: W + 130, t: 0 }; G.shots = G.shots.filter(s => s.kind === 'bomb'); go('panic');
        tone(520, 1250, 0.3, 'sine', 0.14); setTimeout(() => tone(1250, 700, 0.25, 'sine', 0.12), 300);
      }
      else if (B.count >= D().throws) { go('tele'); sfx.warn(); shout('mamma', 1, 0); }
      else { B.kind = pick((B.form === 'lady' ? LADY_ATK : L.atk).filter(a => a !== B.last)); B.last = B.kind; B.fired = false; go('throw'); shout('bord', 1, 0); }
    }
  } else if (B.st === 'throw') {
    B.pose = BP[B.kind] ?? BP.idle;
    if (!B.fired && B.t > 0.35) { B.fired = true; bossAttack(B.kind); }
    if (B.t > 0.85) { B.count++; B.wait = (rand(0.8, 1.2) - G.level * 0.12) * D().wait; go('idle'); }
  } else if (B.st === 'tele') {
    B.pose = BP.crouch;
    if (B.t > 0.55 * D().tele) { const T = 2 * 1250 / 2600; B.vy = 1250; B.tx = clamp(P.x, 170, W - 170); B.vx = (B.tx - B.x) / T; go('air'); sfx.jump(); }
  } else if (B.st === 'air') {
    B.pose = BP.jump; B.x += B.vx * dt; B.y += B.vy * dt; B.vy -= 2600 * dt;
    if (B.y <= 0 && B.vy < 0) {
      B.y = 0; G.shake = 16; sfx.boom(); pop('BOOM', B.x, GROUND - B.h - 30, 300); puff(B.x, GROUND, 8, true);
      G.shots.push({ kind: 'ring', x: B.x, vx: -600 * D().shot, t: 0 }, { kind: 'ring', x: B.x, vx: 600 * D().shot, t: 0 });
      go('slam');
    }
  } else if (B.st === 'slam') {
    B.pose = BP.slam;
    const more = (B.second || 0) < (D().stomps || (L.double ? 2 : 1)) - 1;   // jumps again before he gets dizzy
    if (B.t > (more ? 0.7 : 0.45)) { if (more) { B.second = (B.second || 0) + 1; go('tele'); sfx.warn(); } else go('dizzy'); }
  } else if (B.st === 'panic') {                                 // smitten: he sees her, goes weak at the knees and walks over to her
    B.love = true;
    B.pose = B.t < 0.6 ? BP.idle : BP.panic;                   // she is seen first, then his eyes go wide
    if (B.t >= 0.6 && B.t < 1.7) { if (!B.oh) { B.oh = true; tone(380, 980, 0.55, 'sine', 0.14); } B.x = B.home + Math.sin(B.t * 14) * 4; }
    else if (B.t >= 1.7) { B.x += (1090 - B.x) * Math.min(1, dt * 3.5); if (B.t > 2.7) { B.oh = false; puff(B.x, GROUND, 4, true); go('dizzy'); } }   // head over heels: now he can be boxed
  } else if (B.st === 'mutate') {                                // shakes, flickers between the two shapes, bursts: the ladyboy stands there
    B.pose = BP.panic; B.x = B.home + (B.t < MUT ? Math.sin(B.t * 60) * (3 + B.t * 4) : 0);
    if (B.t < MUT) {
      if (B.t > B.beep) { B.beep += 0.16; tone(300 + B.t * 500, 360 + B.t * 560, 0.1, 'square', 0.07); G.shake = Math.max(G.shake, 2 + B.t * 3); if (B.t > 0.5) puff(B.x + rand(-70, 70), GROUND - rand(20, B.h * 0.8), 1); }
    } else if (B.form !== 'lady') {
      B.form = 'lady'; B.h = LADY_H; B.x = B.home; G.shake = 18; G.flash = 0.1; sfx.boom(); sfx.win();
      pop('BOOM', B.x, GROUND - B.h - 30, 320); puff(B.x, GROUND - B.h * 0.4, 10, true);
      G.parts.push({ burst: true, x: B.x, y: GROUND - B.h * 0.5, t: 0, life: 0.4, size: 520 });
    }
    if (B.t > MUT + 1.4) { B.count = 0; B.second = false; B.last = ''; B.wait = 0.7; go('idle'); }
  } else if (B.st === 'dizzy') {
    B.pose = BP.dizzy;
    if (B.t > (2.6 - G.level * 0.1) * D().daze) go('back');
  } else if (B.st === 'hurt') {
    B.pose = BP.hurt;
    if (B.t > 0.7) { if (B.hp <= 0) { if (B.form === 'lady') { B.form = ''; B.h = L.bossH; puff(B.x, GROUND - 120, 10, true); G.parts.push({ burst: true, x: B.x, y: GROUND - 130, t: 0, life: 0.35, size: 440 }); } go('dead'); P.win = true; sfx.win(); setMusic(''); G.shots = []; } else go('back'); }
  } else if (B.st === 'back') {
    if (B.t === dt || !B.hop) { B.hop = true; const T = 2 * 820 / 2600; B.vy = 820; B.vx = (B.home - B.x) / T; }
    B.pose = BP.dash; B.x += B.vx * dt; B.y += B.vy * dt; B.vy -= 2600 * dt;
    if (B.y <= 0 && B.vy < 0) { B.y = 0; B.x = B.home; B.hop = false; B.count = 0; B.second = false; B.wait = 0.9; go('idle'); puff(B.x, GROUND, 3); }
  } else if (B.st === 'dead') {
    B.pose = BP.dead;
    if (B.t > 2.8) { G.scene = 'clear'; G.t = 0; G.score += 500 * G.level + P.hp * 50; }
  }

  if (B.st !== 'panic' && B.st !== 'dizzy') B.love = false;
  if (G.lady) {                                                  // walks in, stays a while, walks out again
    const l = G.lady; l.t += dt;
    if (l.t < 4.2 && B.st !== 'dead') l.x += (1195 - l.x) * Math.min(1, dt * 5); else l.x += 330 * dt;
    if (l.x > W + 160) G.lady = null;
  }

  // player vs boss
  const pb = playerBox(), bb = bossBox();
  if (B.st === 'dizzy' && !P.ground && P.vy < 0 && Math.abs(P.x - B.x) < bb.w / 2 + 45 && P.y > bb.h * 0.5 && P.y < bb.h + 40) {
    B.hp--; B.flash = 0.5; go('hurt'); say('hordu'); P.vy = 900; P.bounced = true; P.inv = Math.max(P.inv, 0.6); G.shake = 12; G.score += 200;
    sfx.stomp(); pop(pick(['SMACK', 'POW', 'BAM']), B.x, GROUND - bb.h - 60, 300); puff(B.x, GROUND - bb.h, 5);
    if (B.hp <= 0) { G.shots = []; P.inv = 3; }                // nothing may hurt him after the last hit
    if (B.hp <= 0) pop('KRASCH', B.x - 60, GROUND - bb.h - 150, 320);
  } else if (overlap(pb, bb) && B.st !== 'dead') {
    const dir = P.x < B.x || wall < W - 60 ? -1 : 1;          // from behind him you are thrown back to the front
    if (B.st === 'dizzy' || B.st === 'hurt' || B.st === 'back' || B.st === 'panic' || B.st === 'mutate') { if (P.ground) P.x = clamp(B.x + dir * (bb.w / 2 + pb.w / 2 + 2), 60, W - 60); }
    else hurtPlayer(dir);
  }

  // projectiles
  for (const s of G.shots) {
    s.t += dt;
    if (s.kind === 'kiss') {
      s.x += s.vx * dt; s.y = 22 + Math.sin(s.t * 6 + s.ph) * 12;
      if (overlap(pb, { x: s.x, w: s.w * 0.7, y: s.y, h: s.h })) hurtPlayer(-1);
      if (s.x < -120) s.gone = true;
    } else if (s.kind === 'table') {
      s.x += s.vx * dt; s.rot -= 8 * dt;
      if (overlap(pb, { x: s.x, w: s.w * 0.7, y: s.y, h: s.h })) hurtPlayer(-1);
      if (s.x < -120) s.gone = true;
    } else if (s.kind === 'ring') {
      s.x += s.vx * dt;
      if (overlap(pb, { x: s.x, w: 64, y: 0, h: 38 })) hurtPlayer(Math.sign(s.vx));
      if (s.x < -200 || s.x > W + 200) s.gone = true;
    } else if (s.kind === 'bomb') {
      if (s.phase === 'fly') { s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 1800 * dt; if (s.y <= 0) { s.y = 0; s.phase = 'fuse'; s.t = 0; } }
      else if (s.t > 0.6) {
        s.gone = true; sfx.boom(); G.shake = 12; pop('BOOM', s.x, GROUND - 150, 260); puff(s.x, GROUND, 6, true);
        G.parts.push({ burst: true, x: s.x, y: GROUND - 60, t: 0, life: 0.3, size: 300 });
        if (Math.abs(P.x - s.x) < 125 && P.y < 120) hurtPlayer(P.x < s.x ? -1 : 1);
      }
    } else if (s.kind === 'fire') {
      if (s.t > 0.85 && s.t < 1.55 && overlap(pb, { x: s.x, w: 84, y: 0, h: 230 })) hurtPlayer(P.x < s.x ? -1 : 1);
      if (s.t > 0.85 && !s.lit) { s.lit = true; noise(0.5, 0.2, 600); }
      if (s.t > 1.6) s.gone = true;
    }
  }
  G.shots = G.shots.filter(s => !s.gone);
}
function drawBoss(scaleIn = 1) {
  const L = LV[G.level], x = B.x, y = GROUND - B.y, t = G.t;
  const blink = B.flash > 0 && ((t * 20) | 0) % 2 === 0;
  if (blink) return;
  if (B.st === 'mutate' && B.t < MUT && S.lady && L.sheet) {       // the two shapes, white, swapping faster and faster
    const k = B.t / MUT, lady = B.t > 0.45 && ((B.t * (5 + k * 22)) | 0) % 2 === 1, pulse = 1 + Math.sin(B.t * 40) * 0.03 * k;
    if (lady) draw(S.lady.frames[LP.idle], x, y, LADY_H / S.lady.ref * pulse, { white: true });
    else draw(S[L.sheet].frames[BP.panic], x, y, B.h / S[L.sheet].ref * pulse, { white: B.t > 0.45 });
    return;
  }
  if (B.form === 'lady' && S.lady) {
    const sh = S.lady, sc = B.h / sh.ref * scaleIn, o = {};
    let i = LP.hip;
    switch (B.st) {
      case 'idle': o.sy = 1 + Math.sin(t * 6) * 0.02; break;
      case 'throw': i = B.kind === 'kiss' ? LP.kiss : LP.wave; break;
      case 'tele': i = LP.laugh; o.sy = 1 + Math.sin(t * 30) * 0.02; break;
      case 'air': i = LP.walk; o.rot = -0.12; break;
      case 'slam': o.sy = 0.84; o.sx = 1.1; break;
      case 'dizzy': i = LP.surprise; o.rot = Math.sin(t * 7) * 0.06; break;
      case 'hurt': i = LP.surprise; o.rot = 0.25; break;
      case 'back': i = LP.walk; o.flip = true; break;
      case 'mutate': i = LP.laugh; o.sy = 1 + Math.sin(t * 30) * 0.025; break;
    }
    draw(sh.frames[i], x, y, sc, o);
    if (B.st === 'dizzy' && !B.love) for (let n = 0; n < 3; n++) { const a = t * 5 + n * 2.1; drawC(S.fx.star, x + Math.cos(a) * B.h * 0.2, y - B.h * 0.98 + Math.sin(a) * 12, 34); }
  } else if (L.sheet && S[L.sheet]) {
    const sh = S[L.sheet], f = sh.frames[B.pose], sc = B.h / sh.ref * scaleIn;
    const o = {};
    if (B.pose === BP.idle) o.sy = 1 + Math.sin(t * 6) * 0.025;
    if (B.pose === BP.dizzy) o.rot = Math.sin(t * 7) * 0.05;
    draw(f, x, y, sc, o);
  } else {
    const f = S.forms[L.form], sc = B.h / f.h * scaleIn, o = { flip: true };
    switch (B.pose) {
      case BP.idle: o.sy = 1 + Math.sin(t * 6) * 0.03; break;
      case BP.crouch: o.sy = 0.8; o.sx = 1.14; break;
      case BP.jump: o.sy = 1.1; o.sx = 0.93; break;
      case BP.slam: o.sy = 0.74; o.sx = 1.2; break;
      case BP.log: case BP.bomb: case BP.fire: o.rot = -0.14; break;
      case BP.dash: o.rot = 0.12; break;
      case BP.hurt: o.rot = 0.3; break;
      case BP.dizzy: o.sy = 0.84; o.rot = Math.sin(t * 6) * 0.09; break;
      case BP.dead: o.rot = Math.PI / 2; break;
    }
    draw(f, x, B.pose === BP.dead ? y + B.h * 0.28 : y, sc, o);
    if (B.pose === BP.dizzy && !B.love) for (let i = 0; i < 3; i++) {
      const a = t * 5 + i * 2.1;
      drawC(S.fx.star, x + Math.cos(a) * B.h * 0.26, y - B.h * 0.86 + Math.sin(a) * 14, 34);
    }
  }
  if (B.st === 'throw' && B.kind === 'table' && !B.fired) {        // lifts it over his head before he throws
    const k = clamp(B.t / 0.2, 0, 1), w = 110 + B.h * 0.22;
    drawC(tableSprite(), x - B.h * 0.06, y - B.h * (0.55 + 0.45 * k) - w * 0.2, w, { rot: 0.22 * k });
  }
  if (B.st === 'tele') drawC(S.fx.alert, x - B.h * 0.3, y - B.h - 30, 90);
  if (B.st === 'air') { ctx.save(); ctx.globalAlpha = 0.3 + 0.3 * Math.sin(t * 30); ctx.fillStyle = '#e11d1d'; ctx.beginPath(); ctx.ellipse(B.tx, GROUND + 6, B.h * 0.32, 13, 0, 0, 7); ctx.fill(); ctx.restore(); }   // where he lands
  if (B.st === 'dizzy') { const ay = y - B.h - 50 + Math.abs(Math.sin(t * 7)) * -16; arrow(x, ay + 3, 1, 30, '#0b0708'); arrow(x, ay, 1, 24, '#e11d1d'); }
  if (B.love && (B.st === 'panic' ? B.t > 0.6 : true)) {            // in love: hearts circle his head, and he says so
    for (let n = 0; n < 4; n++) { const a = t * 3 + n * 1.57; kissHeart(x + Math.cos(a) * B.h * 0.24, y - B.h * 0.98 + Math.sin(a) * 14 - (B.st === 'panic' ? (B.t - 0.6) * 14 : 0), 15, Math.sin(a * 2) * 0.3); }
    if (B.st === 'panic' && B.t < 2.7) text('OOOOH… EN LADYBOY!', clamp(x - 60, 300, W - 300), Math.max(120, y - B.h - 70), 44 * clamp((B.t - 0.6) * 5, 0, 1), { color: '#ff5fa2', shadowCol: '#0b0708' });
  }
}
function drawLady() {
  const l = G.lady; if (!l || !S.lady) return;
  const fr = S.lady.frames, n = fr.length, walking = Math.abs(1195 - l.x) > 12;
  // sheet order: 0 standing, 1 waving, 2 blowing a kiss, 3 hands on hips, 4 laughing, 5 walking, 6 by a lamp post, 7 startled
  const leaving = l.t >= 4.2, i = n < 8 ? 0 : leaving || walking ? 5 : [1, 2, 3, 4][(((l.t - 0.6) * 1.3) | 0) % 4];
  draw(fr[i], l.x, GROUND + Math.abs(Math.sin(l.t * (walking || leaving ? 12 : 5))) * -6, 240 / S.lady.ref, { flip: n >= 8 && leaving });
}
// a blown kiss: drawn, not a letter, so it looks the same on every phone (pink, the life hearts are red)
function kissHeart(x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 16, r / 16);
  ctx.beginPath(); ctx.moveTo(0, 14); ctx.bezierCurveTo(-22, -2, -14, -18, 0, -7); ctx.bezierCurveTo(14, -18, 22, -2, 0, 14); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#f4efe6'; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#0b0708'; ctx.stroke();
  ctx.fillStyle = '#ff5fa2'; ctx.fill();
  ctx.restore();
}
// the boss's table, drawn once in the look of the sheets: red top, cream legs, black outline, white sticker edge
let tableS = null;
function tableSprite() {
  if (tableS) return tableS;
  const c = document.createElement('canvas'); c.width = 340; c.height = 200;
  const x = c.getContext('2d', { willReadFrequently: true }); x.lineJoin = x.lineCap = 'round';
  const poly = p => { const q = new Path2D(); p.forEach(([a, d], i) => i ? q.lineTo(a, d) : q.moveTo(a, d)); q.closePath(); return q; };
  const back = [poly([[84, 60], [102, 60], [98, 148], [86, 148]]), poly([[238, 60], [256, 60], [254, 148], [242, 148]])];
  const front = [poly([[34, 70], [62, 70], [54, 186], [36, 186]]), poly([[278, 70], [306, 70], [304, 186], [286, 186]])];
  const apron = poly([[34, 70], [306, 70], [302, 102], [38, 102]]), edge = poly([[14, 54], [326, 54], [326, 74], [14, 74]]), top = poly([[58, 16], [282, 16], [326, 54], [14, 54]]);
  const all = [...back, ...front, apron, edge, top];
  x.strokeStyle = '#f4efe6'; x.lineWidth = 20; all.forEach(q => x.stroke(q));
  const part = (q, col) => { x.fillStyle = col; x.fill(q); x.strokeStyle = '#0b0708'; x.lineWidth = 7; x.stroke(q); };
  back.forEach(q => part(q, '#b9ad94')); front.forEach(q => part(q, '#f1e2c0')); part(apron, '#a31414');
  x.save(); x.clip(apron); x.fillStyle = '#0b0708'; for (let i = 0; i < 60; i++) for (let j = 0; j < 3; j++) { x.beginPath(); x.arc(36 + i * 7 + (j % 2) * 3.5, 79 + j * 6, 2 - j * 0.5, 0, 7); x.fill(); } x.restore();
  part(edge, '#c81818'); part(top, '#e11d1d');
  x.strokeStyle = '#0b0708'; x.lineWidth = 3; [[112, 18, 88, 52], [170, 18, 170, 52], [228, 18, 252, 52]].forEach(l => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); });
  x.strokeStyle = '#ff8a7a'; x.lineWidth = 4; x.beginPath(); x.moveTo(66, 24); x.lineTo(100, 24); x.moveTo(124, 24); x.lineTo(156, 24); x.stroke();
  x.strokeStyle = '#0b0708'; x.lineWidth = 2; [[46, 112, 45, 168], [294, 112, 295, 168]].forEach(l => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); });
  return tableS = { c, w: c.width, h: c.height };
}
function drawShots() {
  for (const s of G.shots) {
    if (s.kind === 'kiss') kissHeart(s.x, GROUND - s.y - s.h / 2, 30 * (1 + Math.sin(s.t * 14 + s.ph) * 0.1), Math.sin(s.t * 6 + s.ph) * 0.2);
    else if (s.kind === 'table') drawC(tableSprite(), s.x, GROUND - s.y - s.h / 2 - Math.abs(Math.sin(s.t * 9)) * 8, 150, { rot: Math.sin(s.t * 9) * 0.3 });
    else if (s.kind === 'ring') drawC(S.fx.ring, s.x, GROUND - 16, 150 + s.t * 60, { alpha: clamp(1.4 - s.t * 0.6, 0.3, 1) });
    else if (s.kind === 'bomb') { const sc = s.phase === 'fuse' ? 1 + Math.sin(s.t * 40) * 0.12 : 1; drawC(S.fx.bomb, s.x, GROUND - s.y - 34, 78 * sc, { rot: s.phase === 'fly' ? s.t * 6 : 0 }); }
    else if (s.kind === 'fire') {
      if (s.t < 0.85) { ctx.save(); ctx.globalAlpha = 0.35 + 0.35 * Math.sin(s.t * 30); ctx.fillStyle = '#e11d1d'; ctx.beginPath(); ctx.ellipse(s.x, GROUND + 6, 62, 12, 0, 0, 7); ctx.fill(); ctx.restore(); drawC(S.fx.alert, s.x, GROUND - 70, 60); }
      else { const k = Math.min(1, (s.t - 0.85) * 8) * (s.t > 1.4 ? (1.6 - s.t) * 5 : 1), f = S.fx.fire, sc = 240 / f.h; draw(f, s.x, GROUND + 8, sc, { sx: (130 / f.w) / sc, sy: clamp(k, 0.05, 1) * (1 + Math.sin(s.t * 40) * 0.05), flip: ((s.t * 12) | 0) % 2 === 0 }); }
    }
  }
}

/* ---------- menus and top list ---------- */
// phones have no Impact: they get Anton (SIL Open Font License)
if (window.FontFace) new FontFace('Anton', 'url(assets/anton.woff2)').load().then(f => document.fonts.add(f)).catch(() => { /* the next font in the line */ });
// the world's 20 best runs on hard. They live in the owner's Google Sheet; server/topplista.gs answers for it (GET: the list, POST: a run).
// This browser keeps the last list it saw, and a run that could not be sent, which goes off the next time the game opens.
const Top = {
  URL: 'https://script.google.com/macros/s/AKfycbxTWetdM50nj3_v3a5VIG5DlCEbFb5pQNeWfgHAfTQce4H3SuHecFBoo7LIllTMnhjL0Q/exec',
  KEY: 'jakten.world.v1', rows: [], state: 'wait', place: 0, unsent: {}, asked: 0, shown: 0,   // unsent: run id -> run
  stored() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  load() { const o = this.stored(); this.rows = this.clean(o.rows); this.unsent = Object.assign({}, o.unsent); this.fetch(); },
  keep(done) {                                                    // another tab may have runs of its own waiting
    const all = Object.assign({}, this.stored().unsent, this.unsent); if (done) delete all[done]; this.unsent = all;
    try { localStorage.setItem(this.KEY, JSON.stringify({ rows: this.rows, unsent: all })); } catch (e) { /* private window: nothing kept */ }
  },
  clean(a) { return Array.isArray(a) ? a.filter(o => o && typeof o.n === 'string' && Number.isFinite(o.s)).map(o => ({ n: o.n.slice(0, 10), s: o.s })).slice(0, 20) : []; },
  async ask(body) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000), no = ++this.asked;
    try {                                                         // a plain text body: no extra question to the server first
      const a = await fetch(this.URL, body ? { method: 'POST', body: JSON.stringify(body), signal: stop.signal } : { signal: stop.signal, cache: 'no-store' });
      const o = await a.json();
      if (o.ok) { this.state = 'ok'; if (no > this.shown) { this.shown = no; this.rows = this.clean(o.rows); this.keep(); } }   // a late answer never replaces a newer one
      return o;
    } finally { clearTimeout(timer); }
  },
  async fetch() {
    if (this.state !== 'ok') this.state = 'wait';
    try { const o = await this.ask(); if (!o.ok) this.state = 'off'; } catch (e) { this.state = 'off'; }
    if (this.state === 'ok' && !this.resending) { this.resending = true; for (const run of Object.values(this.unsent)) if (await this.send(run, true) === 'off') break; this.resending = false; }
  },
  async send(run, quiet) {                                        // '' when it is on the list, else why not
    try {
      const o = await this.ask(run);
      if (o.ok) { if (!quiet) this.place = o.place; this.keep(run.id); return ''; }
      if (o.why !== 'busy') { this.keep(run.id); return o.why || 'format'; }
    } catch (e) { /* no contact */ }
    if (!quiet) this.state = 'off'; const old = this.unsent[run.id]; if (!old || old.s < run.s) this.unsent[run.id] = run; this.keep(); return 'off';
  },
  fits(s) { return s > 0 && (this.rows.length < 20 || s > this.rows[19].s); },
};
Top.load(); try { G.name = (localStorage.getItem('jakten.name') || '').slice(0, 10); } catch (e) { /* no storage */ }
const MENU = {
  title: [{ id: 'easy', label: 'EASY', x: 320, y: 318, w: 290 }, { id: 'medium', label: 'MEDIUM', x: 640, y: 318, w: 290 }, { id: 'hard', label: 'HARD', x: 960, y: 318, w: 290 }, { id: 'top', label: 'TOPPLISTA', x: 640, y: 448, w: 250 }],
  over: [{ id: 'retry', label: 'FÖRSÖK IGEN', x: 480, y: 470, w: 310 }, { id: 'menu', label: 'MENY', x: 800, y: 470, w: 310 }],
  top: [{ id: 'back', label: 'VIDARE', x: 640, y: 662, w: 220 }],
  name: [{ id: 'del', label: 'SUDDA', x: 400, y: 636, w: 220 }, { id: 'ok', label: 'KLAR', x: 640, y: 636, w: 220 }, { id: 'skip', label: 'HOPPA ÖVER', x: 880, y: 636, w: 220 }],
};
const KEYS = [...'1234567890QWERTYUIOPASDFGHJKLÖZXCVBNMÅÄ '], keyAt = i => ({ x: 136 + (i % 10) * 112, y: 264 + ((i / 10) | 0) * 80 });
// what was chosen: a tap has to land on a button, the keyboard moves the mark with left / right and takes the marked one
function choose(list, any, tap, nav) {
  if (nav) { G.sel = (G.sel + nav + list.length) % list.length; tone(500, 620, 0.05, 'square', 0.05); }
  if (!any) return '';
  if (!tap) return (list[G.sel] || list[0]).id;
  const i = list.findIndex(b => Math.abs(tap.x - b.x) < b.w / 2 + 6 && Math.abs(tap.y - b.y) < Math.max(40, b.w * 0.17));
  if (i < 0) return '';
  G.sel = i; return list[i].id;
}
function drawMenu(list) { list.forEach((b, i) => button(b.label, b.x, b.y, b.w, i === G.sel)); }
function toTitle() { G.placed = false; G.scene = 'title'; G.t = 0; G.score = 0; G.level = 1; G.sel = Object.keys(DIFF).indexOf(G.diff); setMusic(''); }
function toTop(next) { G.scene = 'top'; G.t = 0; G.sel = 0; G.next = next; if (!G.placed && !G.sending) Top.fetch(); }
// the end of a run, or of a try: on hard it may go on the list first, then next() carries on
function finish(next, show) {
  const s = Math.floor(G.score), run = G.run;
  if (G.diff !== 'hard' || !run) return next();               // run is missing when a level was opened with ?level=
  if (run.saved) { if (s > run.best) { run.best = s; G.mine = run.name + '|' + s; G.placed = false; G.sending = true; Top.send({ id: run.id, n: run.name, s }).then(why => { G.sending = false; if (G.run === run) G.placed = !why; }); } return show ? toTop(next) : next(); }
  if (!Top.fits(s) || (run.skip && !show)) return next();   // said no once: not asked again at every lost try
  G.scene = 'name'; G.t = 0; G.sel = 1; G.next = next; G.busy = false; G.note = '';
}
async function nameKey(k) {
  if (G.scene !== 'name' || G.t < 0.3 || G.busy) return;
  G.note = '';
  if (k === 'del') G.name = G.name.slice(0, -1);
  else if (k === 'skip') { const n = G.next; G.run.skip = true; n(); return; }
  else if (k === 'ok') {
    const n = G.name.replace(/ +/g, ' ').trim(), s = Math.floor(G.score), run = G.run; if (!n) { G.note = 'Skriv ett namn först'; return; }
    G.busy = true; const why = await Top.send({ id: run.id, n, s }); G.busy = false;
    if (why === 'word' || why === 'name') { G.note = 'Det namnet går inte. Välj ett annat'; return; }
    Object.assign(run, { saved: true, name: n, best: s }); G.mine = n + '|' + s; G.placed = !why;
    try { localStorage.setItem('jakten.name', n); } catch (e) { /* no storage */ }
    sfx.pickup(); toTop(G.next); return;
  } else if (G.name.length < 10 && (k !== ' ' || G.name)) G.name += k;
  tone(700, 800, 0.04, 'square', 0.05);
}
// the hand lettering of the merch: red letters in a thick white edge, on an arc, every letter a little crooked
const RED = '#e11d1d', INK = '#0b0708', PAPER = '#f4efe6', GOLD = '#ffd34d';
function lettering(str, x, y, size, arc = 26, fill = RED) {
  ctx.save(); ctx.font = `${size}px Impact, Anton, "Arial Narrow Bold", "Helvetica Neue", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const gap = size * 0.06, ws = [...str].map(c => ctx.measureText(c).width + gap), all = ws.reduce((a, b) => a + b, 0);
  const each = f => { let at = -all / 2; [...str].forEach((c, i) => { const m = at + ws[i] / 2, k = m / (all / 2); at += ws[i]; ctx.save(); ctx.translate(x + m, y + arc * k * k + (i % 2 ? 3 : -3)); ctx.rotate(k * arc / all * 3.2 + (i % 2 ? 0.035 : -0.035)); f(c); ctx.restore(); }); };
  for (const [w, col] of [[0.42, INK], [0.24, PAPER]]) { ctx.strokeStyle = col; ctx.lineWidth = size * w; each(c => ctx.strokeText(c, 0, 0)); }
  ctx.fillStyle = INK; each(c => ctx.fillText(c, size * 0.04, size * 0.05)); ctx.fillStyle = fill; each(c => ctx.fillText(c, 0, 0)); ctx.restore();
}
// the painted crown with running paint from the Eddie K logo
function crown(x, y, w) {
  const k = w / 100; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = ctx.lineCap = 'round';
  for (const [lw, col] of [[17, INK], [9, RED]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-38, 22); ctx.lineTo(-48, -18); ctx.lineTo(-20, 2); ctx.lineTo(1, -34); ctx.lineTo(21, 1); ctx.lineTo(49, -21); ctx.lineTo(39, 20); ctx.quadraticCurveTo(0, 12, -38, 22); ctx.stroke();
    ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(-24, 20); ctx.lineTo(-24, 36); ctx.moveTo(12, 17); ctx.lineTo(12, 30); ctx.moveTo(30, 19); ctx.lineTo(30, 42); ctx.stroke();
  }
  ctx.restore();
}
function swoosh(x, y, w) {                                     // one stroke with a dry brush
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(-w / 2, 5); ctx.quadraticCurveTo(0, -13, w / 2, -3); ctx.lineTo(w / 2 - 34, 1); ctx.lineTo(w / 2 - 12, 4); ctx.quadraticCurveTo(0, -3, -w / 2 + 26, 10); ctx.closePath(); ctx.fill(); ctx.restore();
}
function ribbon(str, x, y, w) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK;
  for (const m of [-1, 1]) { ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(m * (w / 2 - 22), -11); ctx.lineTo(m * (w / 2 + 34), -11); ctx.lineTo(m * (w / 2 + 18), 8); ctx.lineTo(m * (w / 2 + 34), 27); ctx.lineTo(m * (w / 2 - 22), 27); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.rect(-w / 2, -19, w, 38); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '25px Impact, Anton, "Arial Narrow Bold", "Helvetica Neue", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, 0, 2, w - 24); ctx.restore();
}
function rays(x, y, m) { ctx.save(); ctx.translate(x, y); ctx.fillStyle = PAPER; for (const a of [-0.5, 0, 0.5]) { ctx.save(); ctx.rotate((m > 0 ? 0 : Math.PI) + a * m); ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(48, -6); ctx.lineTo(48, 6); ctx.lineTo(8, 2); ctx.closePath(); ctx.fill(); ctx.restore(); } ctx.restore(); }
function plain(str, x, y, size, col, align = 'left', max) { ctx.fillStyle = col; ctx.font = `${size}px Impact, Anton, "Arial Narrow Bold", "Helvetica Neue", Arial, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y + size * 0.05, max); }
const points = n => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
function stage() {                                             // black as the shirts, the street only just there
  ctx.fillStyle = 'rgba(11,7,8,.88)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = RED; ctx.fillRect(0, H - 8, W, 8);
}
function renderName() {
  stage(); lettering('DU ÄR MED!', W / 2, 48, 64, 14); rays(W / 2 - 195, 50, -1); rays(W / 2 + 195, 50, 1);
  ribbon(points(Math.floor(G.score)) + ' POÄNG PÅ HARD', W / 2, 122, 400);
  ctx.fillStyle = PAPER; ctx.fillRect(W / 2 - 230, 158, 460, 58); ctx.fillStyle = INK; ctx.fillRect(W / 2 - 225, 163, 450, 48);
  plain(G.name + (((G.t * 2) | 0) % 2 && !G.busy && G.name.length < 10 ? '_' : ''), W / 2, 187, 42, GOLD, 'center');
  KEYS.forEach((k, i) => { const p = keyAt(i); ctx.fillStyle = PAPER; ctx.fillRect(p.x - 52, p.y - 36, 104, 72); ctx.fillStyle = G.busy ? '#3a3032' : INK; ctx.fillRect(p.x - 49, p.y - 33, 98, 66); plain(k === ' ' ? 'MELLAN' : k, p.x, p.y, k === ' ' ? 27 : 42, PAPER, 'center'); });
  plain(G.busy ? 'Skickar...' : G.note || 'Namnet syns för alla i hela världen', W / 2, 566, 26, G.note ? '#ff8a6b' : PAPER, 'center');
  drawMenu(MENU.name);
}
function renderTop() {
  stage(); const R = Top.rows, ok = Top.state === 'ok', at = G.placed && Top.place ? Top.place - 1 : R.findIndex(o => o.n + '|' + o.s === G.mine);
  lettering('TOPPLISTAN', W / 2, 48, 58, 12); rays(W / 2 - 205, 48, -1); rays(W / 2 + 205, 48, 1);
  const last = R[19], say = G.placed && Top.place ? (Top.place <= 20 ? 'DU ÄR NUMMER ' + Top.place + ' I VÄRLDEN!' : 'DU BLEV NUMMER ' + Top.place + '. TOPP 20 KRÄVER ' + points((last ? last.s : 0) + 1))
    : G.sending ? 'SKICKAR DIN POÄNG...' : Top.state === 'wait' && !R.length ? 'HÄMTAR LISTAN...' : Top.state === 'off' ? (Object.keys(Top.unsent).length ? 'INGEN KONTAKT. DIN POÄNG SKICKAS SENARE' : 'INGEN KONTAKT MED LISTAN JUST NU') : R.length ? 'DE 20 BÄSTA I VÄRLDEN PÅ HARD' : 'TOMT! KLARA HARD OCH BLI NUMMER 1';
  ribbon(say, W / 2, 116, 500);
  [[1, 350, 78], [2, 930, 54], [0, 640, 112]].forEach(([i, x, h]) => {          // the steps: 2 to the left, 3 to the right, 1 highest in the middle
    const o = R[i], me = i === at && !!o, y = 384 - h, w = 290;
    ctx.fillStyle = PAPER; ctx.fillRect(x - w / 2, y, w, h); ctx.fillStyle = i ? INK : RED; ctx.fillRect(x - w / 2 + 5, y + 5, w - 10, h - 5);
    ctx.fillStyle = PAPER; ctx.fillRect(x - w / 2 - 8, y - 4, w + 16, 12); plain(String(i + 1), x, y + 8 + (h - 8) / 2, [92, 62, 42][i], PAPER, 'center');
    if (me) { ctx.fillStyle = PAPER; ctx.fillRect(x - w / 2 + 12, y - 84, w - 24, 76); }
    plain(o ? o.n : ok ? 'LEDIG' : '...', x, y - 60, o ? 42 : 32, me ? INK : o ? PAPER : '#a39896', 'center', w - 30); if (o) plain(points(o.s), x, y - 24, 32, me ? RED : GOLD, 'center');
    if (!i && o) crown(x, y - 110, 62);
  });
  for (let i = 3; i < 20; i++) {                                                 // then across: 4 5 6, next line 7 8 9
    const o = R[i], x = 60 + ((i - 3) % 3) * 394, y = 396 + (((i - 3) / 3) | 0) * 38, mid = y + 17, me = i === at && !!o;
    ctx.fillStyle = me ? PAPER : '#1e1518'; ctx.fillRect(x, y, 372, 34); ctx.fillStyle = RED; ctx.fillRect(x, y, 50, 34);
    plain(String(i + 1), x + 25, mid, 26, PAPER, 'center'); if (!o) continue;
    plain(o.n, x + 64, mid, 28, me ? INK : PAPER, 'left', 205); plain(points(o.s), x + 360, mid, 28, me ? RED : GOLD, 'right');
  }
  draw(S.eddieRun.frames[((G.t * 12) | 0) % 8], 108, 384, 170 / S.eddieRun.ref); draw(S.kinRun.frames[((G.t * 12) | 0) % 8], 1178, 384, 164 / S.kinRun.ref);
  drawMenu(MENU.top);
}

/* ---------- frame update ---------- */
function update(dt) {
  if (caption && (caption.t += dt) > caption.life) caption = null;
  G.t += dt; G.shake = Math.max(0, G.shake - dt * 40); G.flash = Math.max(0, G.flash - dt);
  for (const p of G.pops) p.t += dt; G.pops = G.pops.filter(p => p.t < p.life);
  for (const p of G.parts) { p.t += dt; if (!p.burst) { p.x += (p.vx - (G.scene === 'run' ? G.speed : 0)) * dt; p.y += p.vy * dt; } } G.parts = G.parts.filter(p => p.t < p.life);
  const any = K.any, tap = K.tap, nav = K.nav; K.any = false; K.tap = null; K.nav = 0;
  switch (G.scene) {
    case 'tap': if (any) { G.scene = 'opening'; G.t = 0; Opening.start(); } break;   // a press first: browsers hold back sound until then
    case 'opening': if (Opening.update(any)) { toTitle(); G.shake = 0; } break;
    case 'title': {
      G.scroll += 120 * dt; const c = choose(MENU.title, any && G.t > 0.25, tap, nav);
      if (c === 'top') toTop(toTitle);
      else if (c) { G.diff = c; G.score = 0; G.run = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 10), saved: false, name: '', best: 0 }; startLevel(1); }
      break;
    }
    case 'top': G.scroll += 60 * dt; if (choose(MENU.top, any && G.t > 0.4, tap, nav)) G.next(); break;
    case 'name': {
      G.scroll += 60 * dt; if (!any || !tap) break;             // the keyboard types straight into nameKey
      const i = KEYS.findIndex((k, j) => { const p = keyAt(j); return Math.abs(tap.x - p.x) < 56 && Math.abs(tap.y - p.y) < 40; });
      nameKey(i >= 0 ? KEYS[i] : choose(MENU.name, true, tap, 0)); break;
    }
    case 'run': updateRun(dt); break;
    case 'intro': {
      G.speed *= Math.pow(0.02, dt); G.scroll += G.speed * dt;
      P.runT = (P.runT || 0) + G.speed * dt / 36; physics(dt, false); P.x += (250 - P.x) * dt * 3;
      G.kx += (1040 - G.kx) * Math.min(1, dt * 4); updateGuest(dt);
      for (const o of G.obs) if (o.fly) { o.x += o.fvx * dt; o.fy = (o.fy || 0) + o.fvy * dt; o.fvy -= 1800 * dt; o.rot = (o.rot || 0) + 9 * dt; } else o.x -= G.speed * dt;
      if (!G.bossMade && G.t > 1.0) { G.bossMade = true; newBoss(); G.shake = 14; sfx.boom(); puff(1040, GROUND, 8, true); G.parts.push({ burst: true, x: 1040, y: GROUND - 120, t: 0, life: 0.35, size: 420 }); setMusic('boss'); }
      if (G.level === 3 && G.t > 1.0 + MUT_PRE && !G.mutSwap) { G.mutSwap = true; tone(300, 900, 0.2, 'square', 0.1); G.shake = 8; puff(1040, GROUND - 120, 4, true); }
      if (G.level === 3 && G.t > MUT_START) { const fi = Math.min(8, ((G.t - MUT_START) / MUT_FRAME) | 0); if (fi !== G.mutFi) { G.mutFi = fi; if (fi < 8) { tone(260 + fi * 90, 320 + fi * 110, 0.14, 'square', 0.08); G.shake = Math.max(G.shake, 3 + fi); puff(1040 + rand(-80, 80), GROUND - rand(30, 300), 2); } else { G.shake = 18; G.flash = 0.1; sfx.boom(); sfx.win(); puff(1040, GROUND - 150, 10, true); } } }
      if (G.t > (G.level === 3 ? MUT_END : 2.7)) { G.scene = 'boss'; G.t = 0; G.bossMade = false; G.obs = []; clearInput(); P.hp = Math.min(6, P.hp + D().heal); P.win = false; }
      break;
    }
    case 'boss': updateBoss(dt); break;
    case 'clear': if (any && G.t > 0.8) { P.win = false; if (G.level < 3) startLevel(G.level + 1); else if (S.end) { G.scene = 'street'; G.t = 0; clearInput(); } else toWin(); } break;
    case 'street': if ((any && G.t > STREET_SKIP) || G.t > STREET_END) toWin(); break;
    case 'over': {
      const c = choose(MENU.over, any && G.t > 0.9, tap, nav), lv = G.level, boss = G.wasBoss;
      if (c) finish(c === 'menu' ? toTitle : () => { G.score = Math.floor(G.score * 0.5); startLevel(lv, boss); }, c === 'menu');
      break;
    }
    case 'win': updateWinGF(); if (any && G.t > WIN_WAIT) finish(toTitle, true); break;
  }
}

/* ---------- frame render ---------- */
function heart(i, x, y) {
  const v = clamp(P.hp - i * 2, 0, 2), f = S.fx[v > 1 ? 'heartFull' : v > 0 ? 'heartHalf' : 'heartEmpty'];
  drawC(f, x, y, 54);
}
function button(label, x, y, w, hi) {
  const f = S.ui[hi ? 'buttonHi' : 'button'];
  if (f) drawC(f, x, y, w); else { ctx.fillStyle = '#e11d1d'; ctx.fillRect(x - w / 2, y - 34, w, 68); }
  text(label, x, y + 2, w * 0.13, { shadowCol: '#0b0708' });
}
// the street's name as a sign. Impact's SOI reads as 'S01', so the I gets serifs, the O is wide and round, and the number has a box of its own
function soiSign(num, x, y) {
  const w = 190, h = 50, x0 = x - w / 2, y0 = y - h / 2, ink = '#0b0708', paper = '#f4efe6';
  ctx.save(); ctx.lineJoin = 'round';
  ctx.fillStyle = ink; ctx.fillRect(x0 - 5, y0 - 5, w + 10, h + 10); ctx.fillStyle = '#e11d1d'; ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = paper; ctx.lineWidth = 2; ctx.strokeRect(x0 + 4, y0 + 4, w - 8, h - 8);
  ctx.fillStyle = paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '36px Impact, Anton, "Arial Narrow Bold", Arial, sans-serif';
  ctx.save(); ctx.translate(x0 + 27, y + 2); ctx.scale(1.2, 1); ctx.fillText('S', 0, 0); ctx.restore();
  ctx.strokeStyle = paper; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(x0 + 62, y, 13.5, 11.5, 0, 0, 7); ctx.stroke();
  ctx.fillRect(x0 + 91, y - 15, 8, 30); ctx.fillRect(x0 + 84, y - 15, 22, 7); ctx.fillRect(x0 + 84, y + 8, 22, 7);
  ctx.fillRect(x0 + 124, y0 + 4, w - 128, h - 8); ctx.fillStyle = ink; ctx.font = '40px Impact, Anton, "Arial Narrow Bold", Arial, sans-serif'; ctx.fillText(num, x0 + 155, y + 2);
  ctx.restore();
}
function hud() {
  for (let i = 0; i < 3; i++) heart(i, 44 + i * 58, 42);
  const L = LV[G.level];
  if (G.level === 3 && G.scene !== 'run') text('WALKING STREET, PATTAYA', W / 2, 34, 34); else soiSign(L.name.split(' ')[1], W / 2, 29);
  if (G.scene === 'run' || G.scene === 'intro') {
    const x0 = W / 2 - 210, w = 420, p = clamp(G.dist / L.len, 0, 1);
    ctx.fillStyle = '#0b0708'; ctx.fillRect(x0 - 4, 60, w + 8, 18); ctx.fillStyle = '#f4efe6'; ctx.fillRect(x0, 64, w, 10); ctx.fillStyle = '#e11d1d'; ctx.fillRect(x0, 64, w * p, 10);
    text(String(Math.floor(G.score)), W - 30, 36, 34, { align: 'right' }); text(D().label, W - 30, 70, 20, { align: 'right', shadow: false });
    if (P.tuk > 0) { ctx.fillStyle = '#0b0708'; ctx.fillRect(28, 78, 168, 14); ctx.fillStyle = '#f4efe6'; if (P.tuk > 1.2 || ((G.t * 10) | 0) % 2) ctx.fillRect(31, 81, 162 * clamp(P.tuk / 4.5, 0, 1), 8); }
  } else if (G.scene === 'boss' && B.max) {
    const w = 300, x0 = W - 30 - w;
    text(B.form === 'lady' ? 'LADYBOYEN' : 'KINESEN', x0 + w, 30, 28, { align: 'right' });
    ctx.fillStyle = '#0b0708'; ctx.fillRect(x0 - 4, 50, w + 8, 24);
    for (let i = 0; i < B.max; i++) { ctx.fillStyle = i < B.hp ? '#e11d1d' : '#3a3033'; ctx.fillRect(x0 + i * (w / B.max) + 2, 54, w / B.max - 4, 16); }
  }
  if (G.touch && (G.scene === 'run' || G.scene === 'boss')) {
    ctx.save();
    // Skybound's look: cream paper discs with a rope ring and an ink edge; the stick has four arrow notches, and the knob sits under the thumb
    const disc = (x, y, r, held) => {
      const al = T_ALPHA * (held ? 1.7 : 1);
      ctx.globalAlpha = Math.min(1, al * 0.8); ctx.fillStyle = held ? '#ffdb73' : '#f3e9d2'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.globalAlpha = Math.min(1, al * 1.4); ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, r - 3, 0, 7); ctx.stroke();
      ctx.globalAlpha = Math.min(1, al * 1.6); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    };
    const on = STICK.id !== null, ink = Math.min(1, T_ALPHA * 2);
    disc(STICK.bx, STICK.by, STICK_R, false);
    ctx.fillStyle = '#1e1b2e'; ctx.globalAlpha = ink;
    for (let d = 0; d < 4; d++) { ctx.save(); ctx.translate(STICK.bx, STICK.by); ctx.rotate(d * Math.PI / 2); ctx.beginPath(); ctx.moveTo(STICK_R - 14, 0); ctx.lineTo(STICK_R - 28, -9); ctx.lineTo(STICK_R - 28, 9); ctx.closePath(); ctx.fill(); ctx.restore(); }
    disc(STICK.kx, STICK.ky, STICK_R * 0.46, on);
    const jx = W - 112, jy = 470, jr = 74 * (K.jump ? 1.08 : 1);   // the jump disc: the whole right side answers
    disc(jx, jy, jr, K.jump);
    ctx.globalAlpha = ink; text('HOPPA', jx, jy + 2, 24, { shadow: false, color: '#1e1b2e' });
    ctx.restore();
  }
}
function render() {
  document.body.classList.toggle('list', G.scene === 'top' || G.scene === 'name');   // the sound buttons would lie on top of the list
  const L = LV[G.level] || LV[1];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake) * 0.6);
  if (G.scene === 'tap') { Opening.renderTap(G.t); ctx.restore(); return; }
  if (G.scene === 'opening') { Opening.render(G.t); ctx.restore(); return; }
  if (G.scene === 'street') { drawStreet(); ctx.restore(); return; }
  drawBg(S[G.scene === 'title' || G.scene === 'top' ? 'bg1' : L.bg], G.scroll);
  if (G.scene === 'top' || G.scene === 'name') { if (G.scene === 'top') renderTop(); else renderName(); ctx.restore(); return; }
  ctx.fillStyle = 'rgba(11,7,8,.34)'; ctx.fillRect(0, 0, W, 566);
  if (G.level === 3 && (G.scene === 'intro' || G.scene === 'boss' || G.scene === 'clear' || G.scene === 'win' || (G.scene === 'over' && G.wasBoss))) drawWalkingStreet();

  if (G.scene === 'title') {
    ctx.fillStyle = 'rgba(11,7,8,.45)'; ctx.fillRect(0, 0, W, H);
    draw(S.kinRun.frames[((G.t * 12) | 0) % 8], 1130, GROUND, 168 / S.kinRun.ref);
    draw(S.eddieRun.frames[((G.t * 12) | 0) % 8], 150, GROUND, 176 / S.eddieRun.ref);
    if (S.ui.title) drawC(S.ui.title, W / 2, 142 + Math.sin(G.t * 2) * 6, 760); else text('JAKTEN', W / 2, 142, 110);
    drawMenu(MENU.title);
    text(G.sel < 3 ? DIFF[MENU.title[G.sel].id].info : 'De 20 bästa i världen', W / 2, 384, 26, { shadow: false, color: '#ffd34d' });
    text(G.touch ? 'Hoppa: tryck till höger    Ducka: dra ratten nedåt    Mot bossen: dra åt sidan' : 'Hoppa: mellanslag eller ↑    Ducka: ↓    Mot bossen: ← →', W / 2, 524, 24, { shadow: false });
    if (DOUBLE) text('Dubbelhopp: hoppa en gång till i luften', W / 2, 556, 24, { shadow: false });
    if (diag.length) text(diag.join(' · '), W / 2, H - 20, 16, { shadow: false, color: '#e11d1d' });
    else CREDITS.forEach((line, i) => text(line, W / 2, H - 8 - (CREDITS.length - i) * 22, 15, { shadow: false, alpha: 0.8 }));
    ctx.restore(); return;
  }

  // world
  const behind = G.scene === 'run' || G.scene === 'intro';
  if (behind) {
    drawGuest();
    if (!(G.scene === 'intro' && G.t > 1.0)) draw(S.kinRun.frames[((G.scroll / 40) | 0) % 8], G.kx, GROUND, 168 / S.kinRun.ref);
    if (P.tuk > 0 || G.speed > 620) drawC(S.fx.speed, P.x - 190, GROUND - 90, 300, { alpha: 0.7 });
  }
  if (G.scene === 'intro' && G.t > 1.0) {
    if (G.level === 3 && S.mut && G.t < MUT_START) {   // first Leo Kinesen himself, then the second boss, then the growing starts
      const k = G.t - 1.0, leo = k < MUT_PRE, wob = Math.sin(k * 55) * 3, w = (k % MUT_PRE) > MUT_PRE - 0.12;
      if (leo) { const f = S.forms[0]; draw(f, 1040 + wob, GROUND, LV[1].bossH / f.h, { flip: true, white: w }); }
      else { const sh = S.boss2; draw(sh.frames[BP.idle], 1040 + wob, GROUND, LV[2].bossH / sh.ref, { white: w }); }
    } else if (G.level === 3 && S.mut) { const i = Math.min(7, ((G.t - MUT_START) / MUT_FRAME) | 0), k = G.t - MUT_START; draw(S.mut.frames[i], 1040 + (i < 7 ? Math.sin(k * 55) * (2 + i) : 0), GROUND, LV[3].bossH / S.mut.ref); }
    else drawBoss(Math.min(1, 0.45 + (G.t - 1.0) * 1.6));
  }
  if (G.scene === 'boss' || G.scene === 'clear' || G.scene === 'win' || (G.scene === 'over' && B.max && G.wasBoss)) drawBoss();
  if (G.scene === 'boss' || G.scene === 'over') drawLady();
  drawObstacles();
  drawShots();
  drawPlayer();
  drawGF();
  for (const p of G.parts) {
    const k = p.t / p.life;
    if (p.burst) drawC(S.fx.burst, p.x, p.y, p.size * (0.5 + k * 0.8), { alpha: 1 - k });
    else drawC(S.fx.puff, p.x, p.y, p.size * (0.6 + k * 0.7), { alpha: (1 - k) * 0.85 });
  }
  for (const p of G.pops) {
    const k = p.t / p.life, sc = k < 0.15 ? 0.4 + k * 4.4 : 1.06 - Math.min(0.06, (k - 0.15) * 0.3);
    drawC(S.fx[p.name], p.x, p.y - k * 30, p.size * sc, { rot: p.rot, alpha: k > 0.75 ? (1 - k) * 4 : 1 });
  }
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(225,29,29,${G.flash * 2.5})`; ctx.fillRect(0, 0, W, H); }
  hud();

  if (G.scene === 'intro' && G.level === 3 && G.t > 1.1 && G.t < MUT_END - 0.9) text('KINESEN MUTERAR!', W / 2, 190, 78 * Math.min(1, (G.t - 1.1) * 5), { alpha: 0.75 + 0.25 * Math.sin(G.t * 24) });
  else if (G.scene === 'intro' && G.t > (G.level === 3 ? MUT_END - 0.9 : 1.1)) text(G.level === 3 ? 'LADYBOYEN!' : 'BOSS!', W / 2, 250, 130 * Math.min(1, (G.t - (G.level === 3 ? MUT_END - 0.9 : 1.1)) * 4));
  if (G.rescue) {
    const t = G.rescue.t;
    if (t >= EM_START && t < EM_END) text('EDDIE MUTERAR!', W / 2, 256, 72, { alpha: 0.75 + 0.25 * Math.sin(G.t * 24) });
    else if (t >= EM_END) text('LADYBOY-KILLER!', W / 2, 256, 76 * Math.min(1, (t - EM_END) * 4));
  }
  if (G.scene === 'boss' && !G.rescue && !(caption && caption.k === 'gf') && B.hp === B.max && B.st !== 'dead') text('Hoppa på honom när han är yr!', W / 2, G.level === 3 ? 340 : 150, 34, { alpha: B.st === 'dizzy' ? 1 : 0.75 });   // stays until the first hit
  if (caption && caption.k === 'gf') {
    if (G.scene === 'boss') text(caption.text, 590, 340, 38 * Math.min(1, 0.4 + caption.t * 6), { alpha: clamp((caption.life - caption.t) * 4, 0, 1) });
  } else if (caption && G.scene === 'boss' && !G.rescue && B.st !== 'dead') {
    const size = 46, half = caption.text.length * size * 0.25, high = B.h > 400;     // beside the giant's head, above the others
    text(caption.text, clamp(high ? B.x - B.h * 0.36 - half : B.x - 60, half + 20, W - half - 20), high ? 255 : Math.max(125, GROUND - B.y - B.h - 130), size * Math.min(1, 0.4 + caption.t * 6), { alpha: clamp((caption.life - caption.t) * 4, 0, 1) });
  }
  if (G.scene === 'boss' && B.st === 'mutate') {
    if (B.t < MUT) text('KINESEN MUTERAR!', W / 2, 190, 78 * Math.min(1, B.t * 5), { alpha: 0.75 + 0.25 * Math.sin(B.t * 24) });
    else text('LADYBOYEN!', W / 2, 190, 120 * Math.min(1, (B.t - MUT) * 6));
  }
  if (G.scene === 'run') for (const o of G.obs) {
    if (o.tut && !o.done && !o.fly && o.x < W - 60) text(o.tut + (o.stack ? '  hoppa igen i luften' : G.touch ? '' : o.kind === 'bird' ? '  ↓' : '  mellanslag'), clamp(o.x, 160, W - 160), GROUND - 270, 44);
    if (o.kind === 'tuk' && P.tuk <= 0 && o.x < W - 60) text('KÖR PÅ DEN!', clamp(o.x, 160, W - 160), GROUND - 215, 34);
  }
  if (G.scene === 'boss' && B.st === 'dead' && B.t > 0.4) { if (S.ui.knockout) drawC(S.ui.knockout, W / 2, 230, 620 * Math.min(1, (B.t - 0.4) * 5)); else text('KNOCKOUT!', W / 2, 230, 120); }
  if (G.scene === 'clear') {
    ctx.fillStyle = 'rgba(11,7,8,.5)'; ctx.fillRect(0, 0, W, H);
    if (S.ui.cleared) drawC(S.ui.cleared, W / 2, 220, 700 * Math.min(1, G.t * 4)); else text('NIVÅ KLARAD!', W / 2, 220, 110);
    text('Poäng: ' + Math.floor(G.score), W / 2, 390, 48);
    if (G.t > 0.8) button(G.level < 3 ? 'NÄSTA NIVÅ' : 'FORTSÄTT', W / 2, 500, 330, ((G.t * 2) | 0) % 2 === 0);
  }
  if (G.scene === 'over') {
    ctx.fillStyle = 'rgba(11,7,8,.6)'; ctx.fillRect(0, 0, W, H);
    text('HAN KOM UNDAN!', W / 2, 240, 110);
    text('Poäng: ' + Math.floor(G.score), W / 2, 350, 42);
    if (G.t > 0.9) drawMenu(MENU.over);
  }
  if (G.scene === 'win') {
    ctx.fillStyle = 'rgba(11,7,8,.6)'; ctx.fillRect(0, 0, W, H);
    text('DU FICK HONOM!', W / 2, 220, 120);
    text('Slutpoäng: ' + Math.floor(G.score), W / 2, 350, 50);
    draw(S.pose.frames[EP.win], W / 2, 620 + Math.abs(Math.sin(G.t * 8)) * -14, 220 / S.pose.ref);
    drawWinGF();
    if (caption && caption.k === 'gf') text(caption.text, W / 2, 298, 36, { color: '#ff9cc6', shadowCol: '#0b0708', alpha: clamp((caption.life - caption.t) * 4, 0, 1) });
    if (G.t > WIN_WAIT) text(G.diff === 'hard' ? 'Tryck för att fortsätta' : 'Tryck för att fortsätta. Klarar du HARD kan du komma med på topplistan!', W / 2, 640, 28, { shadow: false });
  }
}

/* ---------- input ---------- */
const KEYMAP = { Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', ArrowDown: 'duck', KeyS: 'duck', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', e => {
  if (G.scene === 'name' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = e.key.toUpperCase(); let c = '';
    if (e.key === 'Enter') c = e.repeat ? '' : 'ok'; else if (e.key === 'Backspace') c = 'del'; else if (e.key === 'Escape') c = 'skip'; else if (KEYS.includes(k)) c = k;
    if (c) { e.preventDefault(); audioOn(); nameKey(c); }
    return;
  }
  const a = KEYMAP[e.code];
  if (a === 'left' || a === 'right') K.nav = a === 'left' ? -1 : 1;
  if (a) { e.preventDefault(); if (!e.repeat) { if (a === 'jump') K.jumpBuf = 0.14; K[a] = true; } }
  if (!e.repeat && (a === 'jump' || e.code === 'Enter')) { K.any = true; audioOn(); if (music) setMusic(music); }
  if (e.code === 'KeyM') toggleMute();
});
addEventListener('keyup', e => { const a = KEYMAP[e.code]; if (a) K[a] = false; });
const pointers = new Map();
// let go of everything: a held key or finger must not carry over into the next scene or survive a lost window
function clearInput() { K.jump = K.duck = K.left = K.right = false; K.jumpBuf = 0; pointers.clear(); if (typeof stickEnd === 'function') stickEnd(); }
addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  clearInput();
  if (document.hidden) { for (const k in SND) SND[k].pause(); for (const k in VO) VO[k].pause(); } else if (music) setMusic(music);
});
// touch: the stick from Skybound (its touch.gd / tuning.gd, same numbers): a floating base that trails the thumb, closely sideways
// and at the rim up and down, so it never slips off and turning round is a short flick. Left thumb: left / right, down = duck.
// Right thumb: the whole right side jumps, the big disc shows where.
const T_ALPHA = 0.42, STICK_R = 82, STICK_SIDE = 0.2, STICK_KEEP = 0.1, STICK_LEAD = 0.45, STICK_DOWN = 0.7, STICK_STEEP = 1.2;
const STICK_HOME = { x: 180, y: 470 };   // high up on the screen, clear of the browser's bars
const STICK = { id: null, bx: STICK_HOME.x, by: STICK_HOME.y, kx: STICK_HOME.x, ky: STICK_HOME.y };
const stick = STICK;
function toGame(e) {
  const r = cv.getBoundingClientRect(), turned = document.body.classList.contains('turn');
  return { x: (turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width) * W, y: (turned ? (r.right - e.clientX) / r.width : (e.clientY - r.top) / r.height) * H };
}
function stickSet(p) {
  const r = STICK_R, lx = r * STICK_LEAD, ly = r, mvx = p.x - STICK.kx, mvy = p.y - STICK.ky;
  if (Math.abs(mvx) > Math.abs(mvy) * 1.5) STICK.by += mvy;   // a thumb sagging or rising while it runs is not ducking
  STICK.bx = clamp(STICK.bx, p.x - lx, p.x + lx); STICK.by = clamp(STICK.by, p.y - ly, p.y + ly);
  const ox = p.x - STICK.bx, oy = p.y - STICK.by; STICK.kx = p.x; STICK.ky = p.y;
  K.left = ox < -r * (K.left ? STICK_KEEP : STICK_SIDE);
  K.right = !K.left && ox > r * (K.right ? STICK_KEEP : STICK_SIDE);
  K.duck = oy > r * STICK_DOWN && oy > Math.abs(ox) * STICK_STEEP;
}
function stickEnd() { STICK.id = null; STICK.bx = STICK.kx = STICK_HOME.x; STICK.by = STICK.ky = STICK_HOME.y; K.left = K.right = K.duck = false; }
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); audioOn(); if (music) setMusic(music);
  if (e.pointerType === 'touch') G.touch = true;
  K.any = true; K.tap = toGame(e);
  if (G.scene !== 'run' && G.scene !== 'boss') return;
  const p = toGame(e);
  if (e.pointerType === 'touch' && p.x < W * 0.47 && p.y > 200) {
    if (STICK.id === null) { STICK.id = e.pointerId; STICK.bx = Math.max(p.x, STICK_R * 0.35); STICK.by = Math.min(p.y, H - STICK_R * 0.75); STICK.kx = p.x; STICK.ky = p.y; stickSet(p); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } }
  } else { pointers.set(e.pointerId, 'jump'); K.jump = true; K.jumpBuf = 0.14; }
});
cv.addEventListener('pointermove', e => { if (e.pointerId === STICK.id) stickSet(toGame(e)); });
const release = e => {
  if (e.pointerId === STICK.id) stickEnd();
  if (pointers.has(e.pointerId)) { pointers.delete(e.pointerId); if (![...pointers.values()].includes('jump')) K.jump = false; }
};
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
cv.addEventListener('contextmenu', e => e.preventDefault());
// iPhone: a long press starts text selection or the copy / paste bubble, and pinching zooms the page; none of that belongs in a game
for (const t of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
for (const t of ['touchstart', 'touchmove']) document.addEventListener(t, e => { if (e.target.tagName !== 'BUTTON') e.preventDefault(); }, { passive: false });

function toggleMute() { muted = !muted; $('btnMute').textContent = muted ? 'Ljud: av' : 'Ljud: på'; $('btnMute').setAttribute('aria-pressed', String(muted)); setMusic(music); }
$('btnMute').addEventListener('click', e => { audioOn(); toggleMute(); e.currentTarget.blur(); });
// full screen: not every browser has it (Safari on iPhone has none), so the button only shows where it works
const root = document.documentElement, fsOn = root.requestFullscreen || root.webkitRequestFullscreen, fsOff = document.exitFullscreen || document.webkitExitFullscreen;
const noFs = !fsOn || !(document.fullscreenEnabled || document.webkitFullscreenEnabled), framed = window.top !== window;
// no full screen here (iPhone): inside a shop page the button opens the game on a page of its own, which turns itself to fill the phone; on a page of its own it is hidden
if (noFs && !framed) $('btnFull').hidden = true;
$('btnFull').addEventListener('click', e => {
  e.currentTarget.blur();
  if (noFs) { window.open(location.href.split('?')[0], '_blank'); return; }
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) { const p = fsOff.call(document); if (p && p.catch) p.catch(() => {}); return; }
    const p = fsOn.call(root), lock = () => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch (e) { /* no lock here */ } };
    if (p && p.then) p.then(lock).catch(() => {}); else lock();
  } catch (e) { /* not allowed here */ }
});
// size and turn come from the real window size, measured again after every rotation: phones report the new size late and
// browser bars come and go, so CSS units alone left the game at the wrong size after turning the phone back and forth
const coarse = matchMedia('(pointer: coarse)');
if (coarse.matches) G.touch = true;   // a touch screen: show the touch hints and controls from the start
function fit() {
  const vv = window.visualViewport, w = Math.round((vv && vv.width) || innerWidth), h = Math.round((vv && vv.height) || innerHeight);
  const st = document.documentElement.style; st.setProperty('--vw', w + 'px'); st.setProperty('--vh', h + 'px');
  const turn = coarse.matches && h > w;   // a touch screen held upright: turn the game a quarter instead of asking the player to
  if (turn !== document.body.classList.contains('turn')) { document.body.classList.toggle('turn', turn); clearInput(); }
}
let fitTimers = [];
function refit() { fit(); fitTimers.forEach(clearTimeout); fitTimers = [120, 400, 900].map(t => setTimeout(fit, t)); }
addEventListener('resize', refit); addEventListener('orientationchange', refit);
if (window.visualViewport) visualViewport.addEventListener('resize', refit);
fit();

/* ---------- boot ---------- */
let last = 0;
function frame(ts) {
  const dt = Math.min(0.033, (ts - last) / 1000 || 0.016); last = ts;
  if (!document.hidden) { update(dt); render(); }
  requestAnimationFrame(frame);
}
function boot() {
  loadAll((p, label) => { $('bar').firstElementChild.style.width = Math.round(p * 100) + '%'; $('status').textContent = label; })
    .then(() => {
      $('loader').remove();
      loadSounds();
      G.scene = S.opening ? 'tap' : 'title'; G.t = 0;
      // testing only: index.html?level=2 starts on level 2, index.html?level=3&boss goes straight to that boss
      const q = new URLSearchParams(location.search), dl = Number(q.get('level'));
      if (dl >= 1 && dl <= 3) startLevel(dl, q.has('boss'));
      requestAnimationFrame(frame);
    })
    .catch(err => { $('status').textContent = 'Kunde inte ladda spelet: ' + err.message; console.error(err); });
}
window.__game = { G, P, B, K, S, diag, update, render, startLevel };
boot();
