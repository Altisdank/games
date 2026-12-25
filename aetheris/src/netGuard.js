// The gate for everything that comes in from other players. clean(d) builds a new message from known fields
// only, or returns null: a broken, old or hostile sender can never put anything else into the game.
// No browser needed, so tests/hostile.mjs can run it in Node. A new kind of message must be added here first.
const LIMIT = 5000;                                   // metres: the whole world fits well inside
const real = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v, lo, hi, d = lo) => (real(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi) => Math.round(num(v, lo, hi));
const index = (v) => (Number.isInteger(v) && v >= 0 && v < 1000 ? v : null);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // headings are never wrapped by the sender
const three = (a) => Array.isArray(a) && a.length === 3 && real(a[0]) && real(a[1]) && real(a[2]);   // each one asked for: every() skips a hole
const vec = (a) => (three(a) ? a.map((v) => num(v, -LIMIT, LIMIT)) : null);
const angles = (a) => (three(a) ? a.map(wrap) : null);
const unit = (a) => { const v = vec(a), l = v && Math.hypot(...v); return l > 1e-3 ? v.map((x) => x / l) : null; };
const list = (a) => (Array.isArray(a) ? [...new Set(Array.from(a.slice(0, 200), index))].filter((v) => v !== null) : []);
const oneOf = (v, all, d) => (typeof v === 'string' && all.includes(v) ? v : d);

export const SOUNDS = ['still', 'sneak', 'walk', 'run', 'rope', 'air'];
export const PLACES = ['canyon', 'city', 'caves', 'maze', 'climb', 'sky', 'won'];

// A name: 14 letters, no control or direction characters, no towers of accents.
export const cleanName = (n) => (typeof n !== 'string' ? '' : [...n.slice(0, 200).replace(/\p{C}/gu, '').replace(/(\p{M}\p{M})\p{M}+/gu, '$1').trim()].slice(0, 14).join(''));
export const cleanId = (id) => (typeof id === 'string' && /^[a-z0-9][\w-]{0,63}$/i.test(id) ? id : null);

const KINDS = {
  hello: (d) => ({ re: d.re ? 1 : 0, c: int(d.c, 0, 99), n: cleanName(d.n) }),
  welcome: (d) => { const mode = oneOf(d.mode, ['coop', 'clash'], null); return mode && { mode, shattered: list(d.shattered), revealed: list(d.revealed), taken: list(d.taken), relic: d.relic === true }; },
  state: (d) => {
    const p = vec(d.p), r = angles(d.r); if (!p || !r) return null;
    const at = Array.isArray(d.f) && d.f.length === 4 && real(d.f[3]) ? vec(d.f.slice(0, 3)) : null;
    return { p, r, f: at && [...at, wrap(d.f[3])], m: at && d.m === 1 ? 1 : 0, c: int(d.c, 0, 99), n: cleanName(d.n), g: int(d.g, 0, 99), pw: num(d.pw, 0, 1), b: num(d.b, 0, 1),
      t: d.t ? 1 : 0, q: d.q ? 1 : 0, z: d.z ? 1 : 0, s: oneOf(d.s, SOUNDS, 'still'), w: oneOf(d.w, PLACES, '') };
  },
  scan: (d) => { const o = vec(d.o); return o && { o }; },
  sonic: (d) => { const o = vec(d.o), u = unit(d.d); return o && u && { o, d: u }; },
  throw: (d) => { const o = vec(d.o); return o && real(d.y) && real(d.p) ? { o, y: wrap(d.y), p: num(d.p, -1.5, 1.5) } : null; },
  shatter: (d) => (index(d.i) === null ? null : { i: d.i }),
  take: (d) => (index(d.i) === null ? null : { i: d.i }),
  // A beast went over an edge: which one (the ids of maze.js: a letter w or b, small or capital, and a digit), and where, if known.
  fell: (d) => { const o = d.o == null ? null : vec(d.o); return typeof d.i === 'string' && /^[wbWB]\d$/.test(d.i) && (o || d.o == null) ? (o ? { i: d.i, o } : { i: d.i }) : null; },
  relic: () => ({}), caught: () => ({}), bye: () => ({}), ping: () => ({}), full: () => ({}),
};

export function clean(d) {
  try {
    if (!d || typeof d !== 'object' || typeof d.k !== 'string' || !Object.hasOwn(KINDS, d.k)) return null;
    const out = KINDS[d.k](d);
    return out && { k: d.k, ...out };
  } catch { return null; }
}

// How much one sender may say: [at once, per second]. The excess is dropped, never the link: after a stall
// a whole second or three of honest messages arrives together. The things that must not get lost share a wide limit.
const BUDGET = { state: [80, 40], scan: [2, 1 / 3], sonic: [2, 1 / 0.8], throw: [4, 2], rest: [300, 20] };
export class Limiter {
  constructor() { this.map = new Map(); }
  allow(id, kind, now) {   // now in ms
    const k = typeof kind === 'string' && kind !== 'rest' && Object.hasOwn(BUDGET, kind) ? kind : 'rest', [size, rate] = BUDGET[k];
    let mine = this.map.get(id); if (!mine) this.map.set(id, mine = {});
    const b = mine[k] || (mine[k] = { n: size, t: now });
    b.n = Math.min(size, b.n + (now - b.t) / 1000 * rate); b.t = now;
    if (b.n < 1) return false;
    b.n--; return true;
  }
  forget(id) { this.map.delete(id); }
}
