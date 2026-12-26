// The recorded sounds: which clips there are, how each event is built from them, and the loader.
// The files are cut by scripts/cut-sounds.mjs; why each clip and level: design/sound-final.md. audio.js plays them.
// Nothing here may stop the game: a missing or broken file only means that audio.js plays its computed sound instead.
const BASE = new URL('../assets/audio/game/', import.meta.url);
export const CLIPS = ['step-1', 'step-2', 'step-3', 'grit', 'stone', 'rock-1', 'rock-4', 'rock-5', 'rock-6', 'rock-7', 'knock',
  'snore', 'breath', 'heavy-a', 'heavy-b', 'nose', 'mud-a', 'mud-b', 'bones', 'crack', 'slime-a', 'slime-b', 'slime-c', 'slime-d', 'tongue-1', 'tongue-2', 'tongue-3', 'tick',
  'scream', 'monster', 'stab', 'moan', 'bars-a', 'bars-b', 'cello', 'wet-1', 'wet-2', 'wet-3', 'creak-1', 'creak-2', 'creak-2b', 'creak-3', 'saw',
  'drip-1', 'drip-2', 'drip-3', 'drip-4', 'drip-5', 'drip-6'];
export const LOOPS = { bed: 20, deep: 16, wind: 20 };   // seconds; each file has 0.15 s more of itself at both ends
export const LOOP_RATE = { bed: 0.8, deep: 0.85, wind: 1 };   // the speed each is played at: slower is darker. The cutter filters for it.

const R = Math.random, r = (a, b) => a + R() * (b - a);
const SOFT = { in: 0.02, out: 0.03 };   // a cut that starts inside the sound
// One layer: clip, rate ([from, to] glides) and
//   from, to  seconds in the clip      at  seconds after the start    db  against the first layer    rev  backwards
//   hp, lp    filters, Hz              in, out  fades, s              tc  falls away with this time constant, s
const L = (clip, rate = 1, o = {}) => ({ clip, rate, ...o });

// Event: lufs = the loudest 400 ms it should have at volume 1, straight ahead (tests/sound.mjs measures it);
// gain = what gives that level (a list: one per take); takes = lists of layers, never the same twice in a row.
// A function builds a new take every time.
export const EVENTS = {
  // ---- the Listener
  blindBreath: { lufs: -22, gain: 1.19, takes: [[L('snore', 0.6, { rev: 1 }), L('snore', 0.55, { at: 1.33, lp: 1800 }), L('snore', 0.42, { at: 1.33, lp: 320, db: -6 })]] },
  blindChase: { lufs: -22, gain: 1.33, takes: [[L('snore', 1, { from: 0.2, to: 0.55, rev: 1, ...SOFT }), L('snore', 0.95, { at: 0.38, from: 0.05, to: 0.4, ...SOFT })]] },
  blindChaseHalf: { lufs: -22, gain: 1.48, takes: [[L('snore', 0.95, { from: 0.05, to: 0.4, ...SOFT })]] },
  blindStep: { lufs: -25, gain: 1.16, takes: [[L('step-1', 0.5, { lp: 450 }), L('mud-b', 0.8, { at: 0.03, to: 0.24, db: -9 })]] },
  blindClick: { lufs: -25, gain: 0.99, takes: () => clicks(0.55, 0.8, 0.11, 0.03) },
  blindHunt: { lufs: -25, gain: 2.13, takes: () => clicks(0.8, 1, 0.05, 0.012) },
  blindCreak: { lufs: -30, gain: [0.21, 0.17], takes: [[L('creak-3', 0.52, { lp: 1200 })], [L('creak-2b', 0.52, { lp: 1200 })]] },
  howlBlind: { lufs: -19, gain: 1.08, takes: [[L('monster', [0.45, 0.62]), L('snore', 0.5, { lp: 900, db: -6 })]] },
  fallCry: { lufs: -20, gain: 0.84, takes: [[...[0, 0.09, 0.17, 0.26].map((at, i) => L(i % 2 ? 'rock-6' : 'rock-4', 0.5 + i * 0.06, { at, lp: 1500, db: -10 })),
    L('monster', [0.75, 0.55], { at: 0.32, lp: 2600 }), L('monster', [0.5, 0.28], { at: 0.77, to: 0.42, lp: 1600, db: -3 }), L('snore', [0.8, 0.35], { at: 0.32, lp: 1200, db: -8, out: 0.8 })]] },
  // ---- the Stare
  watcherBreath: { lufs: -21, gain: 0.79, takes: [[L('heavy-b', 0.9, { to: 0.25, rev: 1, hp: 400 }), L('breath', 0.75, { at: 0.36, to: 0.4, rev: 1, hp: 400 }), L('heavy-a', 0.42, { at: 1, hp: 400 })]] },
  watcherChase: { lufs: -22, gain: 0.67, takes: [[L('breath', 1.05, { to: 0.3, rev: 1, hp: 500, ...SOFT }), L('heavy-b', 0.8, { at: 0.33, to: 0.25, hp: 500, ...SOFT })]] },
  watcherChaseHalf: { lufs: -22, gain: 0.9, takes: [[L('heavy-b', 0.8, { to: 0.25, hp: 500, ...SOFT })]] },
  watcherClaws: { lufs: -28, gain: 0.97, takes: () => [L('rock-4', r(1, 1.3), { to: 0.12 }), L('rock-6', r(1, 1.3), { at: 0.035, to: 0.12 }), L('rock-7', r(1, 1.3), { at: 0.075, from: 0.03, to: 0.15 })] },
  // round a corner: nearly all of the claws lies above the muffling, so a short knock carries them
  watcherClawsFar: { lufs: -34, gain: 1.04, takes: () => [L('rock-4', r(1, 1.3), { to: 0.12 }), L('rock-6', r(1, 1.3), { at: 0.035, to: 0.12 }), L('step-3', 1.3, { db: -6 })] },
  watcherMoan: { lufs: -27, gain: [0.49, 0.84], takes: [[L('moan', 0.55, { to: 1.52, lp: 700, in: 0.3, out: 0.1 })], [L('moan', 0.48, { from: 0.44, lp: 700, in: 0.3, out: 0.1 })]] },
  watcherMoanLong: { lufs: -27, gain: 0.44, takes: [[L('moan', 0.4, { to: 1.52, lp: 700, in: 0.3, out: 1.2 })]] },
  watcherShriek: { lufs: -17, gain: 0.94, takes: [[L('scream', 0.7), L('stab', 1.6, { db: -6 })]] },
  howlWatcher: { lufs: -18, gain: 0.8, takes: [[L('scream', [0.6, 0.48]), L('stab', 0.8, { db: -10 })]] },
  bars: { lufs: -20, gain: 0.83, takes: [[L('bars-a', 0.6), L('bars-b', 0.8)]] },
  barsShort: { lufs: -26, gain: 1.09, takes: () => [L('bars-b', r(0.75, 0.9))] },
  // ---- both
  sniff: { lufs: -23, gain: 1.12, takes: () => {
    const hits = [], n = 1 + Math.floor(R() * 3); let at = 0;
    for (let i = 0; i < n; i++) { hits.push(L('nose', r(0.8, 1.05), { at, hp: 250, db: i ? -r(0, 4) : 0 })); at += r(0.2, 0.3); }
    if (R() < 0.67) hits.push(L('nose', 0.5, { at, rev: 1, hp: 250, db: -2 }));
    return hits;
  } },
  jawOpen: { lufs: -24, gain: 0.61, takes: [[L('mud-a', 0.6), L('bones', 0.7, { at: 0.1, db: -3 })]] },
  jawSnap: { lufs: -23, gain: 0.95, takes: [[L('crack', 0.8), L('mud-b', 1.2, { at: 0.02, to: 0.24, db: -4 })]] },
  drool: { lufs: -30, gain: [0.62, 0.94, 0.5], takes: [[L('slime-a', 0.65, { lp: 2400 })], [L('slime-b', 0.7, { lp: 2400 })], [L('slime-c', 0.6, { lp: 2400 })]] },
  // ---- stones
  stoneHit: { lufs: -32, gain: [0.57, 0.58], takes: [
    [L('stone', 1), L('rock-5', 0.95, { at: 0.15, db: -3 }), L('step-1', 0.7, { lp: 500, db: -4 })],
    [L('rock-5', 0.9), L('stone', 0.85, { at: 0.17, db: -9 }), L('step-1', 0.7, { lp: 500, db: -4 })]] },
  stonePick: { lufs: -32, gain: 0.61, takes: [[L('grit', 0.9)]] },
  stoneDrop: { lufs: -31, gain: 0.89, takes: [[L('stone', 1), L('rock-4', 0.95, { at: 0.3, db: -4 }), L('rock-5', 0.85, { at: 0.65, db: -7, lp: 4000 }), L('rock-6', 0.75, { at: 1.1, db: -10, lp: 2500 }), L('rock-7', 0.65, { at: 1.65, db: -14, lp: 1500 }), L('knock', 0.55, { at: 2.5, db: -8, lp: 700 })]] },
  // ---- you, and a friend
  stepWalk: { lufs: -35, gain: 0.54, takes: () => step(0.95, 0.1, 0.9, -14) },
  stepRun: { lufs: -31, gain: 0.93, takes: () => step(0.88, 0.2, 0.85, -9) },
  stepSneak: { lufs: -42, gain: 0.24, takes: [[L('step-3', 0.8, { lp: 900 })]] },
  wetWalk: { lufs: -34, gain: [0.43, 0.32, 0.33], takes: [1, 2, 3].map((i) => [L(`wet-${i}`, 0.9, { to: 0.25 })]) },
  wetRun: { lufs: -30, gain: [0.56, 0.42, 0.52], takes: [1, 2, 3].map((i) => [L(`wet-${i}`, 0.9, { to: 0.25 }), L('step-1', 0.9, { db: -3 })]) },
  wetSneak: { lufs: -42, gain: [0.41, 0.32, 0.38], takes: [1, 2, 3].map((i) => [L(`wet-${i}`, 0.9, { to: 0.25, lp: 900 })]) },
  friendStep: { lufs: -41, gain: [0.28, 0.27, 0.24], takes: [1, 2, 3].map((i) => [L(`step-${i}`, 0.9, { lp: 2500 })]) },
  grab: { lufs: -24, gain: 0.61, takes: [[L('mud-b', 0.7), L('step-1', 0.5, { lp: 450 })]] },
  rope: { lufs: -38, gain: 0.13, takes: [[L('creak-2', 0.9)]] },
  checkpoint: { lufs: -34, gain: 0.82, takes: [[L('rock-1', 0.5, { lp: 600 })]] },
  // ---- caught
  caughtOpen: { lufs: -20, gain: 1.1, takes: [[L('mud-a', 0.6), L('bones', 0.7, { at: 0.1, db: -3 })]] },
  caughtSnap: { lufs: -22, gain: 1.17, takes: [[L('crack', 0.8), L('mud-b', 1.2, { at: 0.02, to: 0.24, db: -4 })]] },
  caughtBreath: { lufs: -24, gain: 0.79, takes: [[L('breath', 0.6, { to: 0.4, lp: 1400 }), L('slime-d', 0.7, { at: 0.62, db: -8 })]] },
  // ---- after the first scare
  chord: { lufs: -30, gain: 0.11, takes: [[L('cello', 0.75, { rev: 1, lp: 1000, in: 0.4, out: 0.5 }), L('cello', 0.795, { rev: 1, lp: 1000, in: 0.4, out: 0.5 })]] },
  wail: { lufs: -36, gain: 0.16, takes: [[L('moan', 0.5, { from: 0.27, to: 1.52, lp: 900, in: 0.06, out: 0.1 })]] },
  behind: { lufs: -34, gain: 0.18, takes: [[L('heavy-b', 0.9, { to: 0.25, rev: 1, hp: 400 }), L('breath', 0.6, { at: 0.45, to: 0.4, lp: 2500 })]] },
  // ---- the place
  drip: { lufs: -40, gain: [0.17, 0.2, 0.19, 0.18, 0.17, 0.2], takes: [1, 2, 3, 4, 5, 6].map((i) => () => [L(`drip-${i}`, r(0.7, 1.1))]) },
  knock: { lufs: -34, gain: 0.88, takes: [[L('knock', 0.5, { lp: 500 }), L('knock', 0.42, { at: 0.75, lp: 500, db: -3 })]] },
  scrape: { lufs: -36, gain: 0.22, takes: [[L('saw', 0.5, { hp: 150, lp: 700 })]] },
  drag: { lufs: -36, gain: 0.2, takes: [[L('saw', 0.36, { lp: 450 })]] },
  pebble: { lufs: -40, gain: 0.31, takes: [[L('rock-1', 1.3, { from: 0.18, to: 0.5, lp: 3000 })]] },
  // ---- the bridge rooms
  boardCreak: { lufs: -28, gain: [0.38, 0.43], takes: [[L('creak-1', 0.87), L('step-1', 0.7, { lp: 500, db: -4 })], [L('creak-2', 0.87), L('step-1', 0.7, { lp: 500, db: -4 })]] },
  boardKnock: { lufs: -32, gain: 0.76, takes: [[L('step-1', 0.7, { lp: 500 })]] },
  bodyFall: { lufs: -26, gain: 0.62, takes: [[L('mud-b', 0.45, { lp: 700 }), L('rock-1', 0.5, { at: 0.05, lp: 600 }), L('bones', 0.6, { at: 0.08, lp: 1500, db: -10 })]] },
  // ---- the ending: what is struck. The rest of each sound is computed on top of it (audio.js)
  chainCreak: { lufs: -27, gain: [0.33, 0.35], takes: [
    [L('creak-1', 0.42, { lp: 1100 }), L('bars-b', 0.5, { at: 0.5, lp: 900, db: -14 })],
    [L('creak-2', 0.36, { lp: 1100 }), L('creak-1', 0.36, { at: 0.55, lp: 900, db: -5 })]] },
  shardHome: { lufs: -23, gain: 0.6, takes: [[L('rock-1', 0.42, { lp: 900 }), L('step-1', 0.4, { at: 0.02, lp: 400 }), L('knock', 0.4, { at: 0.1, lp: 600, db: -4 })]] },
  ringLock: { lufs: -20, gain: 0.6, takes: [[L('knock', 0.6, { lp: 1800 }), L('step-1', 0.45, { lp: 500 }), L('rock-6', 0.5, { at: 0.03, lp: 2200, db: -8 })]] },
  // the Stare's own cry: over within 1.4 s at any speed play() draws, so that the silence after it is a whole second
  endFall: { lufs: -17, gain: 1.3, takes: [[L('scream', [0.8, 0.52], { out: 0.3 }), L('stab', 1.15, { to: 1.2, db: -9, out: 0.3 })]] },
};
export const LOOP_GAIN = { bed: 0.0864, deep: 0.11, wind: 0.11 };

// The music of the ending, as notes: ten bars of 4 s in C, one crotchet a second, in step with the clockwork.
// The wrong chord of the maze is a G and an A flat of the same low string, rubbing. `wrong` is that chord, on the first pass
// only: its A flat slides down into the G, and what was wrong turns out to be the way home to C (bar 8).
// A note: [seconds into the bar, seconds, MIDI note, strength]. low: the recorded string, whose loudest partial is the twelfth,
// so it goes in octaves on the root and never on the fifth (that would ring a second); mid and tune: computed strings;
// bell: the clocks strike. k: how strong the bar is; soft: all of it from the second pass on, under the card.
// The music of the ending is a finished piece (scripts/make-theme.py), in stereo and with its own hall. len: seconds from one
// round to the next. THEME below is what plays if the file is missing.
export const MUSIC = { clip: 'theme', len: 60, gain: 0.75, soft: 0.7 };
export const THEME = { bar: 4, gain: 1, soft: 0.7,
  wrong: { hold: 2.2, slide: 1.8, notes: [[32, 31, 0.8], [44, 43, 0.5]] },   // [from, to, strength]
  bars: [
    { k: 0.55, low: [[0, 4, 31, 1], [0, 4, 43, 0.6]], mid: [], tune: [] },
    { k: 0.6, low: [[0, 4, 36, 1], [0, 4, 48, 0.4]], mid: [[0, 4, 52, 0.5]], tune: [[0, 3, 55, 1], [3, 1, 60, 0.8]] },
    { k: 0.7, low: [[0, 4, 33, 1], [0, 4, 45, 0.5]], mid: [[0, 4, 52, 0.6], [0, 4, 57, 0.6]], tune: [[0, 3, 64, 1], [3, 1, 62, 0.8]] },
    { k: 0.82, low: [[0, 4, 29, 1], [0, 4, 41, 0.7]], mid: [[0, 4, 53, 0.7], [0, 4, 60, 0.7]], tune: [[0, 3, 69, 1], [3, 1, 67, 0.8]] },
    { k: 0.92, low: [[0, 4, 36, 1], [0, 4, 48, 0.6]], mid: [[0, 4, 55, 0.8], [0, 4, 60, 0.7]], tune: [[0, 3, 67, 1], [3, 1, 72, 0.9]] },
    { k: 1, low: [[0, 4, 29, 1], [0, 4, 41, 0.8]], mid: [[0, 4, 57, 0.8], [0, 4, 60, 0.8], [0, 4, 65, 0.6]], tune: [[0, 2, 72, 1], [2, 2, 76, 1]] },
    { k: 0.95, low: [[0, 4, 31, 1], [0, 4, 43, 0.8]], mid: [[0, 4, 55, 0.8], [0, 2, 60, 0.9], [2, 2, 59, 0.8]], tune: [[0, 3, 74, 1], [3, 1, 71, 0.8]] },
    { k: 0.9, low: [[0, 4, 36, 1], [0, 4, 48, 0.6]], mid: [[0, 4, 55, 0.7], [0, 4, 60, 0.7], [0, 4, 64, 0.8]], tune: [[0, 4, 72, 1]], bell: [[0, 72, 1], [1, 79, 0.6]] },
    { k: 0.72, low: [[0, 4, 29, 1], [0, 4, 41, 0.6]], mid: [[0, 4, 57, 0.7], [0, 4, 60, 0.6]], tune: [[0, 2, 69, 1], [2, 2, 65, 0.9]] },
    { k: 0.6, low: [[0, 4, 36, 1], [0, 4, 48, 0.4]], mid: [[0, 4, 55, 0.7], [0, 4, 60, 0.5]], tune: [[0, 4, 64, 0.9]], bell: [[0, 72, 0.6]] },
  ] };
export const RINGS = [43, 48, 52];   // the three rings lock on G, C and E, the chord the theme comes home to

// The clicks of the Listener: only the first take is a clean click, the others ring on, so each gets its own falling envelope.
function clicks(a, b, gap, tc) {
  const n = 3 + Math.floor(R() * 5), out = [];
  for (let i = 0; i < n; i++) out.push(L(`tongue-${i % 3 + 1}`, r(a, b), { at: i * gap, hp: 400, tc }));
  if (tc > 0.02) out.push(L('tick', 0.7, { db: -12 }));
  return out;
}
// There is only one real step in the kit, so the grit under it (another place and strength every time) gives the variation.
let last = 0;
function step(rate, len, gritRate, db) {
  last = (last + 1 + Math.floor(R() * 2)) % 3; const from = r(0, 0.34 - len);
  return [L(`step-${last + 1}`, rate), L('grit', gritRate, { from, to: from + len, hp: 1200, db: db + r(-2, 2), in: from > 0.01 ? 0.004 : 0 })];
}
const again = new Map();
// A take of an event: never the same twice in a row. Returns [layers, gain].
export function pick(name) {
  const e = EVENTS[name], n = Array.isArray(e.takes) ? e.takes.length : 1; let i = 0;
  if (n > 1) { i = Math.floor(R() * (n - 1)); if (i >= (again.get(name) ?? n)) i++; again.set(name, i); }
  const t = Array.isArray(e.takes) ? e.takes[i] : e.takes;
  return [typeof t === 'function' ? t() : t, Array.isArray(e.gain) ? e.gain[i] : e.gain];
}

async function read(url) {
  try { const res = await fetch(url); if (!res.ok) throw new Error(res.status); return await res.arrayBuffer(); }
  catch (e) {   // the desktop build opens the page from disk, where fetch may be refused
    if (url.protocol !== 'file:') throw e;
    return new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => (x.response?.byteLength ? ok(x.response) : no(e)); x.onerror = () => no(e); x.send(); });
  }
}
const decode = (ctx, data) => new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); p?.catch?.(no); });   // older Safari has only the callbacks

export class Sounds {
  constructor() { this.buf = new Map(); this.rev = new Map(); this.failed = []; this.done = null; }
  // One file at a time, so that it never disturbs the game. Never rejects.
  load(ctx) {
    return this.done ||= (async () => {
      for (const name of [...CLIPS, ...Object.keys(LOOPS), MUSIC.clip]) {
        try { const b = await decode(ctx, await read(new URL(`${name}.mp3`, BASE))); this.add(ctx, name, b); }
        catch (e) { this.failed.push(name); }
      }
      if (this.failed.length) console.warn(`sound: ${this.failed.length} files not loaded, computed sounds play instead`);
    })();
  }
  // MP3 adds silence at the start and end, and not every browser takes it away: steps and snaps would come late.
  add(ctx, name, b) {
    const d = b.getChannelData(0), lim = 10 ** (-50 / 20); let a = 0, z = d.length - 1;
    while (a < z && Math.abs(d[a]) < lim) a++; while (z > a && Math.abs(d[z]) < lim) z--;
    if (z - a < 100) throw new Error('silent');
    if (LOOPS[name] || name === MUSIC.clip) { this.buf.set(name, b); return; }   // a loop is played from inside itself, music from where it was: nothing to trim
    a = Math.max(0, a - Math.round(b.sampleRate * 0.001)); z = Math.min(d.length, z + Math.round(b.sampleRate * 0.005));
    const f = ctx.createBuffer(1, z - a, b.sampleRate), g = ctx.createBuffer(1, z - a, b.sampleRate), x = f.getChannelData(0), y = g.getChannelData(0);
    x.set(d.subarray(a, z)); for (let i = 0; i < x.length; i++) y[i] = x[x.length - 1 - i];
    this.buf.set(name, f); this.rev.set(name, g);
  }
  has(layers) { return layers.every((l) => this.buf.has(l.clip)); }
}
