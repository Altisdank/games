// The player's own choices, kept between visits. Read `settings.calm` and the rest live: they can change in play.
// calm: less shake and flashing (follows the system's reduced-motion setting until the player chooses).
const KEY = 'aetheris-settings';
const system = matchMedia('(prefers-reduced-motion: reduce)');
let saved = {};
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') saved = s; } catch (e) { /* storage blocked */ }
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const listeners = new Set();

export const settings = {
  get calm() { return typeof saved.calm === 'boolean' ? saved.calm : system.matches; },
  get volume() { return num(saved.volume, 0, 1, 1); },      // 0..1
  get look() { return num(saved.look, 0.3, 3, 1); },        // look speed, times the normal
  get captions() { return saved.captions === true; },       // creature sounds written out (hud.caption)
  get sneakToggle() { return saved.sneakToggle === true; }, // C switches sneaking on and off instead of being held
  set(key, value) {
    saved[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* storage blocked */ }
    for (const fn of listeners) fn(settings);
  },
  onChange(fn) { listeners.add(fn); },
};
system.addEventListener?.('change', () => { for (const fn of listeners) fn(settings); });
// The style sheet follows the same choice (body.calm), also when the system setting is off and the game's is on.
const mark = () => document.body?.classList.toggle('calm', settings.calm);
settings.onChange(mark); mark();
