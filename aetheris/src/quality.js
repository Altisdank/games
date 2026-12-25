// The automatic step-down: when the picture is slow for a while, give up what is seen the least first.
// Order: edge smoothing, then the blur at the edge of the tunnel, then resolution (two steps at most).
// It never touches lights, shadows or materials: that would rebuild every shader, a freeze worse than the lag.
// Pure logic, no browser: tests/shaders.mjs runs it in Node.
const WINDOW = 2000, SLOW = 24, HITCH = 250, UP_AFTER = 30000, GAIN = 0.92;

// The levels for one machine. full: its normal pixel ratio.
export function ladder(full, mobile) {
  const L = [{ samples: mobile ? 0 : 2, blur: mobile ? 0 : 1, ratio: full }];
  if (!mobile) L.push({ samples: 0, blur: 1, ratio: full }, { samples: 0, blur: 0, ratio: full });
  for (const r of [Math.max(1, full * 0.75), 0.8]) if (r < L[L.length - 1].ratio - 0.05) L.push({ samples: 0, blur: 0, ratio: r });
  return L;
}

export class Quality {
  constructor(levels, apply, auto = true) {
    this.levels = levels; this.apply = apply; this.auto = auto;
    this.level = 0; this.ups = 0; this.floor = 0;      // floor: the best level still allowed
    this.screen = 1000 / 30; this.done = false;
    this.spell = null; this.step = null;               // { level, mid }: where this slow spell began, and the last step
    this.clear();
  }
  clear() { this.t = 0; this.frames = []; this.slow = 0; this.fast = 0; }
  // By hand (tests, tests/perf.mjs): stays there.
  force(level) { this.auto = false; this.set(level); }
  set(level) { this.level = Math.max(0, Math.min(this.levels.length - 1, level)); this.apply(this.levels[this.level]); this.clear(); }

  // Each frame of play. ms: the real frame time; hold: a chase, a scare, a fade, the first seconds of a chapter.
  frame(ms, hold) {
    if (!this.auto) return;
    if (hold) { this.clear(); this.step = null; return; }   // the next frames show another scene: they cannot judge the last step
    // One long frame is a hitch, not a slow machine: it fills no window by itself. Eight of them in a row do.
    this.frames.push(ms); this.t += Math.min(ms, HITCH);
    if (this.t < WINDOW) return;
    const f = this.frames.sort((a, b) => a - b), mid = f[f.length >> 1];
    this.screen = Math.min(this.screen, Math.max(4, f[Math.floor(f.length / 10)]));   // the screen's own interval, as far as we have seen it
    this.t = 0; this.frames = [];
    if (this.step && this.judge(mid)) return;
    if (mid > SLOW) this.slow++; else { this.slow = 0; this.spell = null; }
    this.fast = mid < 20 && mid <= this.screen + 1 ? this.fast + WINDOW : 0;
    if (this.slow >= 2) this.down(mid);
    else if (this.fast >= UP_AFTER && this.level > this.floor && this.ups < 2) { this.ups++; this.set(this.level - 1); }
  }
  // Resolution is what does the work. If less of it brought nothing, the brake is elsewhere (a browser held at 30,
  // a busy processor): give the picture back and leave it alone.
  judge(mid) {
    const { step, spell, levels } = this; this.step = null;
    if (levels[this.level].ratio === levels[step.level].ratio || mid <= step.mid * GAIN) return false;
    this.done = true; this.set(spell && mid > spell.mid * GAIN ? spell.level : step.level);
    return true;
  }
  down(mid) {
    if (this.done || this.level >= this.levels.length - 1) { this.slow = 0; return; }
    if (this.ups) this.floor = this.level + 1;   // it was given back once, and it was too much again
    this.spell ||= { level: this.level, mid }; this.step = { level: this.level, mid };
    this.set(this.level + 1);
  }
}
