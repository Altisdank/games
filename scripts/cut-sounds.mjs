// Makes assets/audio/game/*.mp3 from assets/audio/raw/. Run: node scripts/cut-sounds.mjs [name ...]   (needs ffmpeg in the PATH)
// Cut list and reasons: design/sound-final.md. Rate, filters and reversal are done when played (src/sounds.js).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOP_RATE as RATE } from '../src/sounds.js';
const audio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/audio'), out = path.join(audio, 'game'), SR = 48000;
const A = 'alvana-sfx/', L = 'free-sfx/lavender-cc0-sounds/', E = 'free-sfx/redeclipse-ambience/';
const C1 = L + '80-CC0-creature-SFX/', C2 = L + '80-CC0-creature-sfx-2/', B = A + 'break/rock-falling-', H = L + 'BB_2HTC Samples Vol 4/', W = L + '100-CC0-wood-metal-SFX/', CELLO = L + 'bb - Novice Cello (Nov 2021)/';
const heavy = H + 'Weird/2022-04-16 Triple-C THICCC - Heavy Breathing.wav', tongue = H + 'Drums/2023-08-02 What Will Remain - Tongue Click.wav';
const SOFT = [0.02, 0.03], STEP = [0.003, 0.01];   // fades for a cut inside a sound, and for the steps (kinder over a thousand of them)

// name: [source, from, to, [fade in, fade out]]. Default fades 0.5 ms and 10 ms: a hit has its peak 1 to 20 ms in.
const CUTS = {
  snore: [C2 + 'snore_02.ogg', 0, 0.74], breath: [A + 'body/breath.wav', 0, 0.42],
  'heavy-a': [heavy, 0, 0.28], 'heavy-b': [heavy, 0.30, 0.58], nose: [C1 + 'nose.ogg', 0, 0.28],
  'mud-a': [L + '25-CC0-mud-sfx/mud_18.ogg', 0.02, 0.42], 'mud-b': [L + '25-CC0-mud-sfx/mud_02.ogg', 0.01, 0.45],
  bones: ['free-sfx/stargate-sample-pack/karoryfer/percussion/bones_down.wav', 0, 0.30], crack: [W + 'wood_cracking_03.ogg', 0.01, 0.17],
  'slime-a': [L + '40-cc0-water-splash-slime-sfx/slime_09.ogg', 0.05, 0.58], 'slime-b': [A + 'water/slime-04.wav', 0, 0.28],
  'slime-c': [C1 + 'eat_02.ogg', 0.02, 0.27], 'slime-d': [C2 + 'slime_07.ogg', 0.01, 0.23],
  'tongue-1': [tongue, 0, 0.08], 'tongue-2': [tongue, 0.54, 0.62], 'tongue-3': [tongue, 0.995, 1.075], tick: [C1 + 'eat_03.ogg', 0.02, 0.10],
  moan: [L + 'BB_Retail Therapy Sample Pack/Monster Noise 7.wav', 0.18, 1.94, [0.03, 0.04]],
  scream: [C1 + 'scream_02.ogg', 0, 0.83], monster: [C2 + 'monster_17.ogg', 0.03, 0.80],
  stab: [CELLO + 'A3 - Sforzando 1.wav', 0.03, 1.20, SOFT], cello: [CELLO + 'C2 - Sustain 1.wav', 10, 15, SOFT],
  'bars-a': [W + 'metal_falling_01.ogg', 0.10, 1.43], 'bars-b': [A + 'impact/metal-hit-03.wav', 0, 0.29],
  'step-1': [A + 'footsteps/concrete-000.wav', 0, 0.10, STEP], 'step-2': [A + 'footsteps/concrete-001.wav', 0, 0.10, STEP], 'step-3': [A + 'footsteps/concrete-002.wav', 0, 0.10, STEP],
  grit: [A + 'foley/stones-02.wav', 0, 0.34],
  'wet-1': [A + 'footsteps/wet-01.wav', 0, 0.24, STEP], 'wet-2': [A + 'footsteps/wet-02.wav', 0.05, 0.34, STEP], 'wet-3': [A + 'footsteps/wet-03.wav', 0.03, 0.33, STEP],
  stone: [A + 'impact/rock-hit-01.wav', 0, 0.07], 'rock-1': [B + '01.wav', 0, 0.77], 'rock-4': [B + '04.wav', 0, 0.16], 'rock-5': [B + '05.wav', 0, 0.28],
  'rock-6': [B + '06.wav', 0, 0.16], 'rock-7': [B + '07.wav', 0, 0.24], knock: [L + '75-cc0-breaking-falling-hit-sfx/bfh1_rock_falling_02.ogg', 0, 0.30],
  'creak-1': [A + 'foley/creak-1.wav', 0.08, 0.50], 'creak-2': [A + 'foley/creak-2.wav', 0.48, 0.70], 'creak-2b': [A + 'foley/creak-2.wav', 0, 0.20], 'creak-3': [A + 'foley/creak-3.wav', 0.03, 0.22],
  saw: [L + 'bb - Japanese Pull Saw (Oct 2021)/Scrape 02.wav', 0.25, 1.40, SOFT],
  'drip-1': [E + 'water_drops.ogg', 0.70, 1.35], 'drip-2': [E + 'water_drops.ogg', 1.445, 2.145], 'drip-3': [E + 'water_drops.ogg', 2.795, 3.495],
  'drip-4': [E + 'water_drops.ogg', 4.745, 5.345], 'drip-5': [E + 'water_drops.ogg', 7.655, 8.355], 'drip-6': [E + 'water_drops.ogg', 10.145, 10.75],
};
// name: [source, from, to, high-pass, low-pass]. The last 2 s are laid over the first 2, so it goes round without a seam.
// The filters are set for how it sounds at the speed the game plays it (src/sounds.js: bed 0.8, deep 0.85).
const LOOPS = { bed: [E + 'eerie_ambience.ogg', 2, 24, 60 / RATE.bed, 1400 / RATE.bed], deep: [E + 'ominous.ogg', 4, 22, 45 / RATE.deep, 0], wind: [E + 'eerie_wind.ogg', 4, 26, 200 / RATE.wind, 0] };
const OVER = 2, PAD = 0.15;

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr || r.error}`);
  return r.stdout;
}
// Float all the way: twelve of the sources pass full scale when mixed to mono.
const cache = new Map();
function decode(src) {
  if (!cache.has(src)) { const b = ffmpeg(['-i', path.join(audio, 'raw', src), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']); cache.set(src, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); }
  return cache.get(src);
}
// Fourth-order Butterworth, 'hp' or 'lp'.
function filter(x, type, hz) {
  for (const q of [0.5412, 1.3066]) {
    const w = 2 * Math.PI * hz / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al, s = type === 'hp' ? 1 + c : 1 - c;
    const b0 = s / 2 / a0, b1 = (type === 'hp' ? -s : s) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  }
  return x;
}
function level(x) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); const g = 10 ** (-3 / 20) / p; return x.map((v) => v * g); }
function write(name, x, kbps) {
  const f = path.join(out, `${name}.mp3`);
  ffmpeg(['-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, f], Buffer.from(x.buffer, x.byteOffset, x.byteLength));
  const size = fs.statSync(f).size; console.log(`${name.padEnd(10)} ${(x.length / SR).toFixed(2).padStart(6)} s  ${(size / 1024).toFixed(1).padStart(6)} kB`); return size;
}

fs.mkdirSync(out, { recursive: true });
const only = process.argv.slice(2), want = (n) => !only.length || only.includes(n); let total = 0;
for (const [name, [src, from, to, [fi, fo] = [0.0005, 0.01]]] of Object.entries(CUTS)) {
  if (!want(name)) continue;
  const all = decode(src), a = Math.round(from * SR), b = Math.min(all.length, Math.round(to * SR));
  const x = filter(all.slice(a, b), 'hp', 30), ni = Math.max(1, Math.round(fi * SR)), no = Math.round(fo * SR);
  for (let i = 0; i < ni; i++) x[i] *= i / ni;
  for (let i = 0; i < no; i++) x[x.length - 1 - i] *= i / no;
  total += write(name, level(x), 96);
}
for (const [name, [src, from, to, hp, lp]] of Object.entries(LOOPS)) {
  if (!want(name)) continue;
  const lead = Math.min(from, 1), x0 = decode(src).slice(Math.round((from - lead) * SR), Math.round(to * SR)); filter(x0, 'hp', hp); if (lp) filter(x0, 'lp', lp);
  const x = x0.slice(Math.round(lead * SR)), n = x.length - OVER * SR, loop = x.slice(0, n), pad = Math.round(PAD * SR);   // the filter has settled in the second before
  for (let i = 0; i < OVER * SR; i++) { const k = i / (OVER * SR) * Math.PI / 2; loop[i] = x[i] * Math.sin(k) + x[n + i] * Math.cos(k); }
  const y = new Float32Array(n + 2 * pad);
  for (let i = 0; i < y.length; i++) y[i] = loop[(i - pad + n) % n];
  total += write(name, level(y), 64);
}
console.log(`total ${(total / 1024).toFixed(0)} kB`);
