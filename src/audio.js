// All sound (Web Audio API). Chapters 1 and 3 are computed. The maze and the ending play recorded clips (sounds.js), and every one of
// those methods still has its computed sound, for when a file is missing or not loaded yet. The plan: design/sound-final.md.
// Solar zones: a D-dorian pad + cello line + arpeggio whose brightness and tempo follow your speed and Flow.
// Abyss: the music drains away into a sub drone, radio static and distant knocks.
import { Sounds, pick, LOOPS, LOOP_RATE, LOOP_GAIN, MUSIC, THEME, RINGS } from './sounds.js';
import { settings } from './settings.js';
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [[50, 57, 60, 64, 65], [46, 53, 57, 62, 65], [53, 57, 60, 64, 69], [48, 55, 59, 62, 64]]; // Dm9 Bbmaj7 Fmaj7 Cmaj9
const CELLO = [[62, 4], [65, 2], [64, 2], [57, 4], [60, 2], [62, 2], [69, 4], [67, 2], [65, 2], [64, 6], [0, 2]];
const GATE_NOTES = [74, 77, 79, 81, 84, 86, 89, 91, 93];
// Vocal-tract formants for the Drifter's own voice: [Hz, Q, gain] (adult male, rough).
const VOWELS = {
  a: [[730, 6, 1], [1090, 8, 0.5], [2440, 10, 0.25]],
  o: [[570, 6, 1], [840, 8, 0.45], [2410, 10, 0.15]],
  u: [[300, 5, 1], [870, 8, 0.3], [2240, 10, 0.1]],
  n: [[250, 4, 1], [2000, 10, 0.08], [2700, 12, 0.05]],   // nasal: a whimper through the nose
  h: [[800, 2, 1], [1800, 3, 0.5], [2600, 4, 0.3]],       // breath through an open mouth
};

export class GameAudio {
  constructor() {
    this.ctx = null; this.started = false; this.muted = false; this.paused = false; this.volume = settings.volume; this.sounds = new Sounds();
    settings.onChange(() => this.setVolume(settings.volume));
    // Timers that stop with the game (see update): [seconds left, what to do].
    this.cues = []; this.hushT = 0; this.air = 1; this.duckT = 0; this.duckK = 1; this.enterT = 0; this.beast = Infinity;
    this.barsT = 0; this.snapT = 0; this.torchT = 0; this.breathN = 0; this.foot = 1; this.limp = 1; this.howls = [];
    this.pebble = { n: 0, wait: 0, still: 99, armed: false }; this.stoneT = 0; this.caughtT = 0; this.droolT = 0;
    this.ending = false; this.th = null; this.clock = null; this.rings = 0; this.stillT = 0;   // the ending: see endTheme
    this.inMaze = false;   // on foot in the maze itself: set by mazeEnter, or by the maze when a saved run is picked up in there
    try { this.muted = localStorage.getItem('aetheris-muted') === '1'; } catch (e) { /* storage blocked */ }
    // A hidden tab goes quiet; the engine and drone would otherwise keep sounding.
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  start() {
    if (this.started) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC(); this.started = true;
    const G = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; };
    // A safety limiter, high enough to leave single steps, snaps and stones alone. The compressor adds gain by itself;
    // the number after it cancels that (tests/sound.mjs measures it with a quiet tone).
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -6; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    this.outG = G(this.paused ? 0 : 1, ctx.destination);   // pause
    lim.connect(G(0.785, this.outG));
    this.master = G(this.masterGain(), lim);
    this.restG = G(1, this.master);   // all but what sounds right at your ear: the silence at the end closes it
    // Feedback delay as a cheap cavernous "reverb".
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.37;
    const fb = G(0.42, delay); const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
    delay.connect(dlp); dlp.connect(fb); dlp.connect(this.restG);
    this.send = G(0.5, delay);
    this.music = G(0, this.restG); this.music.connect(this.send);
    this.sfx = G(0.9, this.restG); this.sfx.connect(this.send);
    // The maze's ambience has its own bus, so it can drop to silence while the creatures stay loud.
    // hushG: the silences; duckG: a moment's dip under a stone. Apart from amb, which the maze sets every frame.
    this.hushG = G(1, this.sfx); this.duckG = G(1, this.hushG); this.amb = G(1, this.duckG);
    this.me = G(1, this.restG);   // the Drifter himself: heart, breath, voice, steps
    this.nearSend = G(0.2, this.send);
    // What the game itself is playing (for the microphone: our own sound must not count as your voice).
    this.outA = ctx.createAnalyser(); this.outA.fftSize = 512; this.master.connect(this.outA); this.outBuf = new Float32Array(512);

    // noise buffer
    const nb = this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // pad: one filtered saw pair per chord voice
    this.padF = ctx.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 500; this.padF.Q.value = 0.7;
    this.padG = G(0.07, this.music); this.padF.connect(this.padG);
    this.pad = CHORDS[0].map((n) => [-6, 7].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det; o.connect(this.padF); o.start(); return o; }));

    // engine: two saws + sub through a lowpass
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 120;
    this.engG = G(0, this.restG); this.engF.connect(this.engG);
    this.eng = [0, 9, -1200].map((det, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = 55; o.detune.value = det; o.connect(this.engF); o.start(); return o; });

    // abyss bed: sub drone + band-passed static
    this.abyG = G(0, this.restG);
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 36.7; const sub2 = ctx.createOscillator(); sub2.type = 'sine'; sub2.frequency.value = 38.2;
    const subG = G(0.2, this.abyG); sub.connect(subG); sub2.connect(subG); sub.start(); sub2.start();
    const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; this.statF = ctx.createBiquadFilter(); this.statF.type = 'bandpass'; this.statF.frequency.value = 1800; this.statF.Q.value = 3;
    this.statG = G(0.05, this.abyG); ns.connect(this.statF); this.statF.connect(this.statG); ns.start();

    this.step = 0; this.nextT = ctx.currentTime + 0.1; this.chord = 0; this.celloI = 0; this.celloNext = 0; this.gateI = 0;
    this.p = { speed: 0, flow: 0, boost: 0, abyss: 0, power: 0 };
    setTimeout(() => this.sounds.load(ctx), 4000);   // not in the moment you press play; the maze is minutes away
  }

  // Loudness of the game's own output, dBFS (-100 when silent or not started).
  outLevel() {
    if (!this.started || this.muted || this.paused) return -100;
    this.outA.getFloatTimeDomainData(this.outBuf); let s = 0;
    for (let i = 0; i < this.outBuf.length; i++) s += this.outBuf[i] * this.outBuf[i];
    return 10 * Math.log10(s / this.outBuf.length + 1e-10);
  }
  setMuted(m) { this.muted = m; try { localStorage.setItem('aetheris-muted', m ? '1' : '0'); } catch (e) { /* storage blocked */ } if (this.master) { const g = this.master.gain; g.cancelScheduledValues(0); g.value = this.masterGain(); } }
  masterGain() { return this.muted ? 0 : 0.8 * this.volume * this.volume; }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); if (this.master) this.master.gain.setTargetAtTime(this.masterGain(), this.ctx.currentTime, 0.03); }
  // The context keeps running (the microphone uses it); only what is heard stops, and the timers with the game.
  setPaused(on) { const was = this.paused; this.paused = !!on; if (this.th && was !== this.paused) this.holdTheme(this.paused); if (this.started) this.outG.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, on ? 0.05 : 0.1); }

  // ---- generic voices ------------------------------------------------
  tone(freq, t, dur, { type = 'sine', vol = 0.2, dest = this.sfx, attack = 0.01, slideTo = 0, lp = 0, vib = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    node.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.1);
  }
  noise(t, dur, { vol = 0.3, type = 'bandpass', freq = 1000, q = 1, slideTo = 0, dest = this.sfx, rise = false } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(rise ? 0.001 : vol, t); g.gain.exponentialRampToValueAtTime(rise ? vol : 0.0001, t + dur); if (rise) g.gain.linearRampToValueAtTime(0, t + dur + 0.03);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // Start a parameter towards a value, once: many of these are asked for again every frame.
  glide(param, v, tc) { if (Math.abs((param.want ?? NaN) - v) < 0.004 * Math.max(0.05, Math.abs(v))) return; param.want = v; param.setTargetAtTime(v, this.ctx.currentTime, tc); }
  after(sec, fn) { this.cues.push([sec, fn]); }

  // ---- recorded clips --------------------------------------------------------
  // One take of an event, k times its gain, a little different every time. Returns its length in seconds, 0 if a clip is missing.
  play(name, dest, k = 1) {
    const [layers, gain] = pick(name); if (!this.sounds.has(layers)) return 0;
    const t = this.ctx.currentTime, v = gain * k * 10 ** ((Math.random() * 3 - 1.5) / 20), sp = 0.94 + Math.random() * 0.12;
    return Math.max(...layers.map((l) => this.clip(l, t, v, sp, dest))) - t;
  }
  clip(l, t0, v, sp, dest) {
    const ctx = this.ctx, b = (l.rev ? this.sounds.rev : this.sounds.buf).get(l.clip), s = ctx.createBufferSource(), g = ctx.createGain();
    const [r0, r1] = (Array.isArray(l.rate) ? l.rate : [l.rate, l.rate]).map((x) => x * sp), t = t0 + (l.at || 0);
    const to = Math.min(l.to ?? b.duration, b.duration), from = Math.min(l.from || 0, to - 0.01), len = (to - from) / ((r0 + r1) / 2), end = t + len;
    s.buffer = b; s.playbackRate.setValueAtTime(r0, t); if (r1 !== r0) s.playbackRate.linearRampToValueAtTime(r1, end);
    v *= 10 ** ((l.db || 0) / 20); const fi = Math.min(l.in || 0, len / 2), fo = Math.min(l.out || 0.008, len / 2);
    if (fi) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + fi); } else g.gain.setValueAtTime(v, t);
    if (l.tc) g.gain.setTargetAtTime(0, t, l.tc); else { g.gain.setValueAtTime(v, end - fo); g.gain.linearRampToValueAtTime(0, end); }
    let n = s;
    for (const type of ['hp', 'lp']) if (l[type]) { const f = ctx.createBiquadFilter(); f.type = type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = l[type]; n.connect(f); n = f; }
    n.connect(g); g.connect(dest); s.start(t, l.rev ? Math.max(0, b.duration - to) : from, to - from);
    return end;
  }
  // A long loop, held at a gain, at the speed its file was filtered for. The file has a little more of itself at both ends,
  // so the silence MP3 adds is never reached.
  loop(name, dest) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = 0; s.buffer = this.sounds.buf.get(name); s.playbackRate.value = LOOP_RATE[name]; s.loop = true; s.loopStart = 0.1; s.loopEnd = 0.1 + LOOPS[name]; s.connect(g); g.connect(dest); s.start(0, 0.1 + Math.random() * LOOPS[name]); return g.gain; }

  // ---- SFX ----------------------------------------------------------------
  click(on = true) { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.04, { vol: 0.25, freq: 3000, q: 2 }); this.tone(on ? 660 : 330, t + 0.02, 0.5, { type: 'triangle', vol: 0.15 }); this.tone(on ? 990 : 220, t + 0.09, 0.6, { vol: 0.1 }); }
  ignite(i) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(40 + i * 12, t, 2.2, { type: 'sawtooth', vol: 0.22, slideTo: 80 + i * 30, lp: 400 }); this.noise(t, 1.4, { vol: 0.12, freq: 300, slideTo: 2500 }); }
  // Full strength inside the maze: the Listener hears it at 60 m, so it must sound as loud as it is.
  scanPing(v = 1) { if (!this.started) return; if (!this.p.maze) v *= 0.56; const t = this.ctx.currentTime; this.tone(1320, t, 1.6, { vol: 0.2 * v, slideTo: 440 }); this.tone(1980, t + 0.06, 1.1, { vol: 0.09 * v, slideTo: 990 }); this.noise(t, 2.2, { vol: 0.07 * v, freq: 6000, slideTo: 300, q: 4 }); }
  sonicBoom(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(190, t, 0.7, { type: 'sine', vol: 0.55 * v, slideTo: 32 }); this.tone(95, t, 0.5, { type: 'square', vol: 0.12 * v, slideTo: 28, lp: 300 }); this.noise(t, 0.6, { vol: 0.35 * v, type: 'lowpass', freq: 4000, slideTo: 150 }); }
  // v: 1 for your own, less for a friend's by distance (pickup too).
  shatter(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.5, { vol: 0.3 * v, type: 'highpass', freq: 3500 }); for (let i = 0; i < 7; i++) this.tone(1500 + Math.random() * 4000, t + Math.random() * 0.3, 0.5 + Math.random() * 0.7, { vol: 0.06 * v }); }
  // mode, in the maze only: 'sneak' | 'walk' | 'run' | 'land' (hard: a long fall); surface: 'stone' | 'wet'.
  footstep(hard, mode, surface) {
    if (!this.started) return; const t = this.ctx.currentTime;
    if (!mode) { this.noise(t, 0.09, { vol: hard ? 0.2 : 0.11, type: 'lowpass', freq: 500 + Math.random() * 300 }); this.tone(70, t, 0.08, { vol: hard ? 0.18 : 0.09, slideTo: 40 }); return; }
    this.pebble.still = 0; this.pebble.armed = true; this.foot = -this.foot;
    const d = this.near(this.foot * 0.08), land = mode === 'land', kind = land || mode === 'run' ? 'Run' : mode === 'sneak' ? 'Sneak' : 'Walk';
    if (this.play((surface === 'wet' ? 'wet' : 'step') + kind, d, land && hard ? 1.26 : 1)) return;
    if (kind === 'Sneak') { this.noise(t, 0.09, { vol: 0.3, type: 'lowpass', freq: 700, dest: d }); return; }
    const k = kind === 'Run' ? 1.8 : 1; this.noise(t, 0.09, { vol: 0.28 * k, type: 'lowpass', freq: 500 + Math.random() * 300, dest: d }); this.tone(70, t, 0.08, { vol: 0.22 * k, slideTo: 40, dest: d }); this.noise(t, 0.03, { vol: 0.12 * k, freq: 1200, q: 1.5, dest: d });
  }
  // A friend's step: echoing and dull, so that it is neither yours nor a beast's.
  friendStep(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan); if (this.play('friendStep', d, vol)) return; this.noise(t, 0.08, { vol: 0.35 * vol, type: 'lowpass', freq: 900, dest: d }); }
  // Lighting and putting out the torch: a scratch and a puff of flame, no notes.
  torch(on) {
    if (!this.started) return; const t = this.ctx.currentTime, d = this.near(0.1); if (t < this.torchT) return; this.torchT = t + 0.15;
    if (on) { this.noise(t, 0.05, { vol: 0.28, type: 'highpass', freq: 2600, dest: d }); this.noise(t + 0.05, 0.25, { vol: 0.55, freq: 400, slideTo: 1800, q: 0.8, dest: d }); }
    else this.noise(t, 0.15, { vol: 0.75, type: 'lowpass', freq: 1100, slideTo: 200, dest: d });
  }
  thud(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(90, t, 0.25, { vol: 0.4 * v, slideTo: 35 }); this.noise(t, 0.2, { vol: 0.2 * v, type: 'lowpass', freq: 700 }); }
  gate() { if (!this.started) return; const t = this.ctx.currentTime, n = GATE_NOTES[this.gateI++ % GATE_NOTES.length]; this.tone(mtof(n), t, 2.2, { type: 'triangle', vol: 0.32, dest: this.music }); this.tone(mtof(n + 7), t + 0.08, 2.0, { vol: 0.16, dest: this.music }); this.tone(mtof(n - 12), t, 1.5, { vol: 0.12 }); }
  pickup(v = 1) { if (!this.started) return; const t = this.ctx.currentTime;[86, 81, 89, 93].forEach((n, i) => this.tone(mtof(n), t + i * 0.11, 1.6, { type: 'triangle', vol: 0.073 * v })); }
  relic() { if (!this.started) return; const t = this.ctx.currentTime;[50, 57, 62, 65, 69, 74, 81].forEach((n, i) => this.tone(mtof(n), t + i * 0.22, 5, { type: 'triangle', vol: 0.079, attack: 0.3 })); }
  // Radio voices: Vesper = warm bell syllables, Lamplighter = low crushed growl in static.
  voice(who, length) {
    if (!this.started) return; const t0 = this.ctx.currentTime, n = Math.min(26, Math.ceil(length / 4));
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.085 + Math.random() * 0.02;
      if (who === 'VESPER') this.tone(mtof([69, 72, 74, 76, 79][Math.floor(Math.random() * 5)]), t, 0.11, { type: 'triangle', vol: 0.05, lp: 2400 });
      else { this.tone(70 + Math.random() * 45, t, 0.13, { type: 'sawtooth', vol: 0.09, lp: 600 }); if (i % 3 === 0) this.noise(t, 0.12, { vol: 0.07, freq: 2500, q: 6 }); }
    }
    this.noise(t0, 0.15, { vol: 0.08, freq: 1800, q: 1 });
  }
  whisper() { if (!this.started) return; const t = this.ctx.currentTime, f = 300 + Math.random() * 900; this.noise(t, 1.8 + Math.random() * 2, { vol: 0.06, freq: f, slideTo: f * (0.5 + Math.random()), q: 9 }); if (Math.random() < 0.4) this.tone(48 + Math.random() * 20, t, 1.4, { vol: 0.14, slideTo: 30 }); }

  // ---- the Hollow maze ------------------------------------------------
  // creatures  blindBreath, watcherBreath, sniff, jaw('open'|'snap'), drool, blindStep, watcherClaws, blindClick, blindCreak,
  //            watcherMoan, watcherShriek, barsRattle, howl, fallCry, bodyFall
  // player     heartbeat, holdBreath, fearVoice, pant, footstep, grab, torch, caught, playerFall
  // place      mazeEnter, hush, mazeBed, wind, caveAmbience (every frame), drip, knock, scrape, drag, boardCreak, stoneDrop
  // The breaths, sniff, jaw, howl, fallCry, bodyFall, boardCreak, stoneDrop and playerFall return their length in seconds
  // (0: not played), so that a caller can wait for the end.
  // pan: -1 left .. 1 right; vol: 0..1 (already scaled by floor distance); muffled: no line of sight
  // (low-passed); close: 0..1, 1 when it is right at your face (no low-pass, no echo, fuller).
  side(pan, muffled = false, dest = this.sfx, hz = 1500) {
    const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    if (muffled) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = 0.5; p.connect(f); f.connect(dest); }
    else p.connect(dest);
    return p;
  }
  // Right at the ear: straight to the master, skipping the cave echo.
  dry(pan, dest = this.master) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); const g = this.ctx.createGain(); g.gain.value = 0.9; p.connect(g); g.connect(dest); return p; }
  // Your own: dry with a fifth of the echo. With all of it each step comes back like somebody walking behind you.
  near(pan) { const p = this.dry(pan, this.me); p.connect(this.nearSend); return p; }
  // Dry when it is at your face, otherwise from its side.
  mouth(pan, muffled, close) { return close > 0.3 ? this.dry(pan) : this.side(pan, muffled); }
  ok(vol) { return this.started && vol >= 0.01; }
  // One wet breath: band-passed noise sweeping f0 -> f1, with a slow gurgle (amplitude wobble) on it.
  wet(t, dur, f0, f1, vol, dest, gurgle = 22, q = 2.5) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), w = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lfo.frequency.value = gurgle * (0.8 + Math.random() * 0.4); lg.gain.value = 0.45; w.gain.value = 0.6; lfo.connect(lg); lg.connect(w.gain);
    s.connect(f); f.connect(w); w.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  blindStep(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.limp = 1.84 - this.limp; if (this.play('blindStep', d, vol * this.limp)) return; this.tone(62, t, 0.22, { vol: 0.5 * vol, slideTo: 30, dest: d }); this.noise(t, 0.16, { vol: 0.6 * vol, type: 'lowpass', freq: 900, dest: d }); this.noise(t + 0.05, 0.12, { vol: 0.1 * vol, freq: 900, q: 3, slideTo: 500, dest: d }); }
  blindClick(pan, vol, hunting, muffled) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled), n = 3 + Math.floor(Math.random() * 5);
    if (this.play(hunting ? 'blindHunt' : 'blindClick', d, vol)) return;
    for (let i = 0; i < n; i++) this.noise(t + i * (hunting ? 0.05 : 0.11), 0.025, { vol: 2.0 * vol, freq: 1900 + Math.random() * 900, q: 9, dest: d });
    this.noise(t + 0.5, 0.9, { vol: (hunting ? 0.3 : 0.12) * vol, freq: hunting ? 900 : 380, q: 5, slideTo: 180, dest: d });
  }
  // How loud a breath is: softer by distance than the rest, nearly twice as loud with the face at yours.
  breathK(vol, close) { return vol ** 0.6 * (1 + 0.9 * close) / 1.9; }
  // A chase: one short breath in and one out, now and then only out. Never longer than the time to the next.
  chaseBreath(name, vol, close, d, f) {
    const len = this.play(this.breathN++ % 3 === 2 ? name + 'Half' : name, d, this.breathK(vol, close)); if (len) return len;
    const t = this.ctx.currentTime, k = 0.7 * vol ** 0.6 * (1 + close * 1.4); this.wet(t, 0.35, f, f * 1.9, 0.9 * k, d, 24, 1.5); this.wet(t + 0.38, 0.35, f * 1.8, f * 0.8, k, d, 26, 1.5); return 0.75;
  }
  // The Listener breathes slow, deep and wet: a long rattling inhale, a gurgling exhale. Returns its length in seconds.
  blindBreath(pan, vol, muffled, close = 0, chase = false) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.mouth(pan, muffled, close);
    if (chase) return this.chaseBreath('blindChase', vol, close, d, 330);
    const len = this.play('blindBreath', d, this.breathK(vol, close)); if (len) return len;
    const k = vol ** 0.6 * (1 + close * 1.4);
    this.wet(t, 1.1, 260, 620, 0.9 * k, d, 18, 1.5); this.wet(t + 1.2, 1.4, 520, 190, 1.1 * k, d, 26, 1.5);
    if (close > 0.3) this.tone(70, t + 1.2, 1.2, { type: 'sawtooth', vol: 0.14 * k, slideTo: 52, lp: 260, attack: 0.3, dest: d });
    return 2.6;
  }
  // The Stare breathes thin and ragged: two short catches in, a long hiss out. Returns its length in seconds.
  watcherBreath(pan, vol, muffled, close = 0, chase = false) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.mouth(pan, muffled, close);
    if (chase) return this.chaseBreath('watcherChase', vol, close, d, 900);
    const len = this.play('watcherBreath', d, this.breathK(vol, close)); if (len) return len;
    const k = vol ** 0.6 * (1 + close * 1.4);
    this.wet(t, 0.35, 900, 1500, 0.55 * k, d, 30, 2); this.wet(t + 0.45, 0.4, 1000, 1700, 0.55 * k, d, 30, 2);
    this.wet(t + 1.0, 1.5, 1600, 600, 0.65 * k, d, 14, 1.2);
    return 2.5;
  }
  // Quick snorts, the last one long, as it smells the air in front of your face. Returns its length in seconds.
  sniff(pan, vol, muffled, close = 0) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.mouth(pan, muffled, close), len = this.play('sniff', d, vol); if (len) return len;
    if (close > 0.3) vol *= 2.5; const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.noise(t + i * (0.14 + Math.random() * 0.12), 0.07, { vol: 1.0 * vol, freq: 2200 + Math.random() * 800, q: 2.5, dest: d });
    this.noise(t + n * 0.2 + 0.1, 0.5, { vol: 0.7 * vol, freq: 1400, q: 1.5, slideTo: 2600, dest: d }); return n * 0.2 + 0.6;
  }
  // The jaw: 'open' wet lips parting and the joint cracking; 'snap' when it lunges. Returns its length in seconds.
  jaw(pan, vol, kind = 'open', muffled = false, close = 0) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.mouth(pan, muffled, close);
    if (kind === 'snap') {
      if (t < this.snapT) return 0; this.snapT = t + 0.5; const len = this.play('jawSnap', d, vol);
      this.noise(t, 0.05, { vol: 0.3 * vol, type: 'highpass', freq: 2500, dest: d }); this.tone(160, t + 0.02, 0.18, { vol: 0.4 * vol, slideTo: 50, dest: d }); return Math.max(len, 0.2);   // the falling tone stays under the clip
    }
    const len = this.play('jawOpen', d, vol); if (len) return len; if (close > 0.3) vol *= 2.5;
    for (let i = 0; i < 5; i++) this.noise(t + i * 0.03 + Math.random() * 0.02, 0.02, { vol: 0.9 * vol, freq: 3000 + Math.random() * 2000, q: 4, dest: d });
    this.tone(120 + Math.random() * 40, t, 0.45, { type: 'sawtooth', vol: 0.22 * vol, slideTo: 70, lp: 700, vib: 40, dest: d });
    this.noise(t + 0.15, 0.35, { vol: 0.45 * vol, freq: 600, q: 3, slideTo: 1400, dest: d }); return 0.5;
  }
  // A thick drop of saliva landing. Asked for at every drop: one sounds at most every 1.8 s, more is a patter.
  drool(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime; if (t < this.droolT) return; this.droolT = t + 1.8; const d = this.dry(pan); if (this.play('drool', d, vol)) return; this.tone(700 + Math.random() * 400, t, 0.09, { vol: 0.48 * vol, slideTo: 240, dest: d }); this.noise(t + 0.01, 0.12, { vol: 0.72 * vol, type: 'lowpass', freq: 1300, dest: d }); }
  // A joint creaking: a slow, rough pitch bend.
  blindCreak(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); if (this.play('blindCreak', d, vol)) return; this.tone(180 + Math.random() * 60, t, 0.5, { type: 'sawtooth', vol: 0.2 * vol, slideTo: 120, lp: 900, vib: 30, dest: d }); }
  // long: twice in the game, sinking into the wind.
  watcherMoan(pan, vol, muffled, long = false) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); if (this.play(long ? 'watcherMoanLong' : 'watcherMoan', d, vol)) return; this.tone(92 + Math.random() * 15, t, long ? 3.8 : 2.2, { type: 'sawtooth', vol: 0.09 * vol, slideTo: 70, lp: 420, attack: 0.6, vib: 4, dest: d }); }
  // Rising shriek when it spots your light.
  watcherShriek(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); if (this.play('watcherShriek', d, vol)) return; vol *= 1.9; this.tone(420, t, 0.9, { type: 'sawtooth', vol: 0.4 * vol, slideTo: 1400, lp: 2600, attack: 0.15, vib: 25, dest: d }); this.noise(t, 0.8, { vol: 0.4 * vol, freq: 2400, q: 4, slideTo: 4200, dest: d }); }
  watcherClaws(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); if (this.play(muffled ? 'watcherClawsFar' : 'watcherClaws', d, vol)) return; if (muffled) this.noise(t, 0.05, { vol: 3 * vol, freq: 600, q: 2, dest: d }); for (let i = 0; i < 3; i++) this.noise(t + i * 0.03, 0.03, { vol: 0.3 * vol, type: 'highpass', freq: 3200 + Math.random() * 1500, dest: d }); }
  // Asked for every 0.7 s while it stands there: one long rattle at most every 2.8 s, short knocks in between.
  barsRattle(pan, vol) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan), full = t >= this.barsT; if (full) this.barsT = t + 2.75;
    if (this.play(full ? 'bars' : 'barsShort', d, vol)) return;
    this.tone(140, t, 0.3, { vol: 0.35 * vol, slideTo: 60, dest: d }); if (full) for (let i = 0; i < 5; i++) this.tone(900 + Math.random() * 900, t + i * 0.04, 0.4, { type: 'square', vol: 0.03 * vol, lp: 2400, dest: d });
  }
  // ---- fury, and a death at the drop. kind: 'blind' | 'watcher'. Four howls at most within 4 s: more is only noise.
  howl(kind, pan, vol, muffled) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime; this.howls = this.howls.filter((x) => t - x < 4); if (this.howls.length >= 4) return 0; this.howls.push(t);
    const d = this.side(pan, muffled), blind = kind === 'blind', len = this.play(blind ? 'howlBlind' : 'howlWatcher', d, vol); if (len) return len;
    this.tone(blind ? 150 : 260, t, 1.5, { type: 'sawtooth', vol: (blind ? 0.9 : 0.6) * vol, slideTo: blind ? 260 : 170, lp: blind ? 1000 : 1800, attack: 0.15, vib: 14, dest: d }); this.noise(t, 1.4, { vol: 0.5 * vol, freq: 900, q: 2, slideTo: blind ? 1800 : 500, dest: d }); return 1.5;
  }
  // A Listener goes over the edge: claws scrabbling, then its cry sinks away. Returns its length in seconds.
  fallCry(pan, vol, muffled) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.duck(0.3, 9);   // quiet until the others have howled
    const len = this.play('fallCry', d, vol); if (len) return len;
    for (let i = 0; i < 4; i++) this.noise(t + i * 0.08, 0.03, { vol: 0.4 * vol, freq: 1100, q: 2, dest: d });
    this.tone(300, t + 0.32, 1.5, { type: 'sawtooth', vol: 0.6 * vol, slideTo: 80, lp: 1500, vib: 18, dest: d }); this.noise(t + 0.32, 1.4, { vol: 0.7 * vol, freq: 1200, q: 2, slideTo: 200, dest: d }); return 1.8;
  }
  // The hit, far below.
  bodyFall(pan, vol) { if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.side(pan), len = this.play('bodyFall', d, vol); if (len) return len; this.tone(75, t, 0.45, { vol: 0.7 * vol, slideTo: 32, dest: d }); this.noise(t, 0.35, { vol: 0.9 * vol, type: 'lowpass', freq: 600, dest: d }); return 0.45; }
  // You fall: his cry, the air rushing up, and then nothing.
  playerFall() {
    if (!this.started) return 0; const t = this.ctx.currentTime;
    this.vox(t, { f0: 430, f1: 190, dur: 0.75, vowel: 'a', vol: 0.3, breath: 0.35, wob: 0.07, attack: 0.02 });
    this.noise(t, 1.2, { vol: 0.75, freq: 500, slideTo: 1600, q: 0.7, rise: true, dest: this.dry(0) }); return 1.2;
  }
  // The bridge rooms: your weight on the boards (they carry to the Listeners), and a stone rattling down the drop.
  boardCreak(pan, vol) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.near(pan); this.boardN = (this.boardN || 0) + 1;
    const len = this.play(this.boardN % 4 ? 'boardCreak' : 'boardKnock', d, vol); if (len) return len;
    this.tone(330 + Math.random() * 120, t, 0.3, { type: 'sawtooth', vol: 0.35 * vol, slideTo: 260, lp: 1600, vib: 35, dest: d }); this.tone(110, t, 0.12, { vol: 0.4 * vol, slideTo: 60, dest: d }); return 0.3;
  }
  stoneDrop(pan, vol) {
    if (!this.ok(vol)) return 0; const t = this.ctx.currentTime, d = this.side(pan); this.stoneT = 0; this.duck(0.5, 2.5);
    const len = this.play('stoneDrop', d, vol); if (len) return len;
    [0, 0.3, 0.65, 1.1, 1.65].forEach((at, i) => this.noise(t + at, 0.07, { vol: 2.4 * vol * 0.68 ** i, freq: 1700 - i * 250, q: 3, dest: d })); this.tone(80, t + 2.5, 0.3, { vol: 0.25 * vol, slideTo: 40, dest: d }); return 2.8;
  }
  // The lure lands. Never muffled, and the air dips for a moment: this is the sound the rules hang on.
  stoneHit(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.stoneT = 0; this.duck(0.5, 0.6); if (this.play('stoneHit', d, vol)) return; this.noise(t, 0.08, { vol: 3 * vol, freq: 1600, q: 3, dest: d }); this.noise(t + 0.12, 0.05, { vol: 1.4 * vol, freq: 2200, q: 3, dest: d }); }
  stoneThrow() { if (!this.started) return; this.stoneT = 4; this.noise(this.ctx.currentTime, 0.18, { vol: 0.5, freq: 700, slideTo: 1800, q: 2 }); }
  stonePick() { if (!this.started) return; const t = this.ctx.currentTime; if (this.play('stonePick', this.near(0.1))) return; this.noise(t, 0.08, { vol: 0.9, freq: 1200, q: 3 }); this.tone(320, t, 0.12, { type: 'triangle', vol: 0.05 }); }
  // A stone settling, his breath let out, and one low D: still the good sound of the maze.
  checkpoint() {
    if (!this.started) return; const t = this.ctx.currentTime;
    if (this.play('checkpoint', this.near(0))) { this.after(0.6, () => this.holdBreath('release')); this.tone(mtof(50), t + 0.1, 1.2, { vol: 0.03, attack: 0.2 }); return; }
    this.tone(mtof(62), t, 1.8, { type: 'triangle', vol: 0.03, attack: 0.2 }); this.tone(mtof(69), t + 0.15, 1.6, { vol: 0.02, attack: 0.2 });
  }
  // The hand through the bars: wet, and a jolt in the body.
  grab() { if (!this.started) return; const t = this.ctx.currentTime, d = this.dry(0.2); if (this.play('grab', d)) return; this.tone(90, t, 0.25, { vol: 0.35, slideTo: 35, dest: d }); this.noise(t, 0.2, { vol: 0.3, type: 'lowpass', freq: 700, dest: d }); }
  // Caught. The world drops away, the jaw opens, snaps, and in the black there is a breath at your ear. It is over before the
  // light comes back (black at 1.5 s, lit again from 1.8 s): in an empty corridor it would be a false beast.
  caught() {
    if (!this.started) return; const g = (p, v, tc) => p.setTargetAtTime(v, this.ctx.currentTime, tc); this.caughtT = 3;
    g(this.sfx.gain, 0.9 * 0.15, 0.035); g(this.me.gain, 0.5, 0.035);
    if (!this.play('caughtOpen', this.dry(0))) this.jaw(0, 0.9, 'open', false, 1);
    this.after(0.85, () => { this.snapT = 0; const d = this.dry(0), t = this.ctx.currentTime; if (!this.play('caughtSnap', d)) this.noise(t, 0.05, { vol: 0.8, freq: 1800, q: 1, dest: d }); this.tone(160, t + 0.02, 0.18, { vol: 0.45, slideTo: 50, dest: d }); });
    this.after(1.2, () => this.earBreath());
    this.after(1.8, () => { g(this.sfx.gain, 0.9, 0.27); g(this.me.gain, 1, 0.27); });
  }
  earBreath() { const t = this.ctx.currentTime, d = this.dry(0.8); if (this.play('caughtBreath', d)) return; this.wet(t, 0.5, 900, 500, 1.0, d, 20, 1.5); this.wet(t + 0.55, 0.35, 420, 600, 0.8, d, 26, 2); }
  breath() { if (this.started && this.caughtT <= 0) this.earBreath(); }   // caught() has its own
  // Your own breath: a short catch when one comes close, a shaky release when it has gone.
  holdBreath(phase) {
    if (!this.started) return; const t = this.ctx.currentTime, d = this.dry(0, this.me);
    if (phase === 'catch') this.noise(t, 0.3, { vol: 0.5, freq: 1500, q: 1.2, slideTo: 2400, dest: d });
    else for (let i = 0; i < 4; i++) this.noise(t + 0.2 + i * 0.17, 0.2, { vol: 0.35 * (1 - i * 0.15), freq: 800 - i * 60, q: 1.5, dest: d });
  }
  // after: the one drip after the landing. Like drag, it does not go through the ambience, which has only begun to open again.
  drip(pan, vol, after = false) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, false, after ? this.sfx : this.amb); if (this.play('drip', d, vol)) return; this.tone(1400 + Math.random() * 900, t, 0.12, { vol: 0.05 * vol, slideTo: 700, dest: d }); }
  knock(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, true, this.amb, 650); if (this.play('knock', d, vol)) return; for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) this.tone(70, t + i * 0.32, 0.2, { vol: 0.25 * vol, slideTo: 45, dest: d }); this.tone(240, t, 0.12, { vol: 0.18 * vol, slideTo: 150, dest: d }); }
  // Stone grinding far off, drifting to one side. Never clear and close: that would be a false claw.
  scrape(pan, vol) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan * 0.4, true, this.amb, 650); d.pan.setValueAtTime(pan * 0.4, t); d.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan)), t + 2.3);
    if (this.play('scrape', d, vol)) return; this.noise(t, 1.6, { vol: 0.6 * vol, freq: 500, q: 4, slideTo: 300, dest: d });
  }
  // Something long dragged over stone, far off. after: it ends a silence, so it does not go through the ambience, which is still closed.
  drag(pan, vol, after = false) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, true, after ? this.sfx : this.amb, 650); if (this.play('drag', d, after ? vol * 1.58 : vol)) return; for (let i = 0; i < 3; i++) this.noise(t + i * 0.9 + Math.random() * 0.3, 0.8, { vol: 0.6 * vol, freq: 300 + Math.random() * 150, q: 2, slideTo: 180, dest: d }); }
  // The maze bed, held every frame (0 silences it): a recorded room over a low beating drone. depth 0..1 (first to last row)
  // turns it into the darker room of the galleries and the bridge rooms.
  mazeBed(level, depth = 0) {
    if (!this.started) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (!this.bedG) {
      this.bedG = ctx.createGain(); this.bedG.gain.value = 0; this.bedG.connect(this.amb);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.connect(this.bedG);
      for (const f of [41.2, 41.9, 61.7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = f > 60 ? 0.06 : 0.12; o.connect(g); g.connect(lp); o.start(); }
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 210; bp.Q.value = 1.4;
      const ng = ctx.createGain(); ng.gain.value = 0.5; s.connect(bp); bp.connect(ng); ng.connect(this.bedG); s.start();
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 70; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    }
    const clips = this.sounds.buf.has('bed') && this.sounds.buf.has('deep'), x = Math.max(0, Math.min(1, (depth - 0.55) / 0.35)), tc = level < 0.1 ? 0.5 : 1.2;
    if (clips && !this.roomG) { this.roomG = ctx.createGain(); this.roomG.gain.value = 0; this.roomG.connect(this.amb); this.rooms = [this.loop('bed', this.roomG), this.loop('deep', this.roomG)]; }
    this.glide(this.bedG.gain, level * 0.28 * (clips ? 0.5 : 1 + 0.41 * x), tc);
    if (clips) { this.glide(this.roomG.gain, level, tc); this.glide(this.rooms[0], LOOP_GAIN.bed * Math.sqrt(1 - x), 2.7); this.glide(this.rooms[1], LOOP_GAIN.deep * Math.sqrt(x), 2.7); }
  }
  // Duck the whole ambience (0..1, 1 = full), e.g. while a creature is at your face.
  ambLevel(k) { if (this.started) this.glide(this.amb.gain, k, k < 0.5 ? 0.4 : 1.5); }
  // A dip under one sound, k for sec seconds. The deeper of two wins.
  duck(k, sec) { if (this.duckT > 0 && this.duckK < k) return; this.duckK = k; this.duckT = sec; this.glide(this.duckG.gain, k, 0.04); }
  // The air stops for sec seconds and comes back to `air`. hush(0) ends it now.
  hush(sec, air = 1) { if (!this.started) return; this.hushT = sec; this.air = air; this.glide(this.hushG.gain, sec > 0 ? 0 : 1, sec > 0 ? 0.08 : 0.4); }
  // Landing in the maze: everything drops away, only your steps are left; then the air creeps back to half,
  // and one drip. Once. The chord, the wail and the breath behind you come after the first scare (fear.js).
  mazeEnter() { if (!this.started) return; this.hush(2.5, 0.5); this.enterT = 2; this.after(3, () => this.drip(0.6, 0.9, true)); Object.assign(this.pebble, { n: 0, wait: 0, armed: false }); this.inMaze = true; }
  // What follows the first scare. behind: from where the caged one really stands.
  wrongChord() { if (!this.started) return; const t = this.ctx.currentTime, d = this.side(0); if (this.play('chord', d)) return; for (const [f, to, vol] of [[110, 98, 0.12], [116.5, 103, 0.1]]) this.tone(f, t, 6.5, { type: 'sawtooth', vol, lp: 600, attack: 3, slideTo: to, dest: d }); }
  wail() { if (!this.started) return; const d = this.side(-0.85); if (this.play('wail', d)) return; this.tone(760, this.ctx.currentTime, 2.4, { type: 'triangle', vol: 0.06, slideTo: 540, vib: 18, attack: 0.5, dest: d }); }
  behind(pan) { if (!this.started) return; const t = this.ctx.currentTime, d = this.side(pan); if (this.play('behind', d)) return; this.wet(t, 0.35, 900, 1500, 0.15, d, 30, 3); this.wet(t + 0.6, 1.2, 1500, 600, 0.2, d, 14, 1.6); }
  // Outside the maze, every frame: 'swing' the cave with the rope, 'climb' the way up (k 0..1: the air gets lighter).
  caveAmbience(dt, kind, k = 0) {
    if (!this.started) return; this.inMaze = false; this.ambLevel(1); if (this.air < 1 || this.hushT > 0) this.hush(0);
    if (kind === 'climb') { this.mazeBed(0.5 * (1 - k)); this.wind(0, 0.3 + 0.9 * k); return; }
    this.mazeBed(0.5); this.wind(0, 0.3);
    if ((this.dripT = (this.dripT ?? 2) - dt) <= 0) { this.dripT = 1.5 + Math.random() * 3.5; this.drip(Math.random() * 1.6 - 0.8, 0.5 + Math.random() * 0.5); }
  }
  // Wind from the way out, held while in the maze: call every frame (vol 0 silences it).
  wind(pan, vol) {
    if (!this.started) return;
    if (!this.windG) {
      const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8;
      this.windP = this.ctx.createStereoPanner(); this.windG = this.ctx.createGain(); this.windG.gain.value = 0;
      s.connect(f); f.connect(this.windG); this.windG.connect(this.windP); this.windP.connect(this.amb); s.start();
    }
    const clip = this.sounds.buf.has('wind'); if (clip && !this.windL) this.windL = this.loop('wind', this.windP);
    this.glide(this.windP.pan, Math.max(-1, Math.min(1, pan)), 0.3); this.glide(this.windG.gain, clip ? 0 : vol * 0.12, 0.5); if (clip) this.glide(this.windL, vol * LOOP_GAIN.wind, 0.5);
  }
  // held: one is right next to you and you are holding your breath: slower, heavier, inside your head.
  // Lub-dub: a deep sine for headphones and a short knock an octave up so laptop speakers carry it.
  heartbeat(v, held = false) {
    if (!this.started) return; const t = this.ctx.currentTime, d = this.dry(0, this.me); v *= 0.7;   // loud, but never over the creatures
    for (const [dt, k] of [[0, 1], [held ? 0.24 : 0.17, 0.6]]) {
      this.tone(held ? 46 : 55, t + dt, held ? 0.24 : 0.16, { vol: (held ? 1.2 : 1.0) * v * k, slideTo: held ? 28 : 32, lp: held ? 140 : 0, dest: d });
      this.tone(230, t + dt, 0.1, { vol: 0.9 * v * k, slideTo: 140, lp: 900, dest: d });
      this.noise(t + dt, 0.05, { vol: 0.3 * v * k, type: 'lowpass', freq: 600, dest: d });
    }
  }
  // ---- the Drifter's own voice (formant synthesis), inside his head: dry and centred.
  // Voiced: a saw with a shaky vibrato, mixed with breath noise, through three formant band-passes.
  vox(t, { f0, f1 = f0, dur, vowel = 'u', vol = 0.1, breath = 0.3, attack = 0.04, wob = 0.02 }) {
    vol *= 0.63;   // his voice stays under the creatures
    const ctx = this.ctx, env = ctx.createGain(), src = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.55)); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(this.dry((Math.random() - 0.5) * 0.15, this.me));
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.type = 'triangle'; l.frequency.value = 5.5 + Math.random() * 3.5; lg.gain.value = f0 * wob; l.connect(lg); lg.connect(o.frequency);
    const og = ctx.createGain(); og.gain.value = (1 - breath) * 3; o.connect(og); og.connect(src);   // the voiced part loses most to the narrow formants
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const ng = ctx.createGain(); ng.gain.value = breath * 1.4; n.connect(ng); ng.connect(src);
    for (const [f, q, g] of VOWELS[vowel]) {
      const bp = ctx.createBiquadFilter(), gg = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = f * (0.96 + Math.random() * 0.08); bp.Q.value = q; gg.gain.value = g * 3;
      src.connect(bp); bp.connect(gg); gg.connect(env);
    }
    o.start(t); o.stop(t + dur + 0.05); l.start(t); l.stop(t + dur + 0.05); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  // He is terrified: 'gasp' | 'cry' | 'sob' | 'whimper' | 'moan' (v 0..1).
  fearVoice(kind, v = 1) {
    if (!this.started || v < 0.05) return; const t = this.ctx.currentTime, r = Math.random;
    if (kind === 'gasp') {
      this.vox(t, { f0: 400, dur: 0.32, vowel: 'h', vol: 0.22 * v, breath: 0.95, attack: 0.02 });
      this.vox(t + 0.2, { f0: 360 + r() * 60, f1: 470, dur: 0.16, vowel: 'u', vol: 0.12 * v, breath: 0.45, wob: 0.05 });
    } else if (kind === 'cry') {
      this.vox(t, { f0: 240 + r() * 40, f1: 420, dur: 0.22, vowel: 'a', vol: 0.16 * v, breath: 0.35, wob: 0.06, attack: 0.02 });
      this.vox(t + 0.2, { f0: 420, f1: 250, dur: 0.6, vowel: 'a', vol: 0.15 * v, breath: 0.4, wob: 0.08 });
    } else if (kind === 'sob') {
      for (let i = 0; i < 2; i++) this.vox(t + i * (0.26 + r() * 0.08), { f0: 330 - i * 30 + r() * 30, f1: 250, dur: 0.2, vowel: i ? 'n' : 'u', vol: 0.1 * v, breath: 0.5, wob: 0.07, attack: 0.015 });
    } else if (kind === 'whimper') {
      this.vox(t, { f0: 420 + r() * 50, f1: 300, dur: 0.5, vowel: 'n', vol: 0.11 * v, breath: 0.3, wob: 0.07 });
      this.vox(t + 0.6, { f0: 360 + r() * 40, f1: 270, dur: 0.42, vowel: 'n', vol: 0.08 * v, breath: 0.35, wob: 0.08 });
    } else if (kind === 'moan') {
      this.vox(t, { f0: 150 + r() * 20, f1: 112, dur: 1.3, vowel: 'o', vol: 0.12 * v, breath: 0.45, wob: 0.035, attack: 0.2 });
    }
  }
  // One panting breath, harder with v: a quick inhale and a shaky exhale, a little voice in it when it is bad.
  pant(v) {
    if (!this.started || v < 0.05) return; const t = this.ctx.currentTime, inh = 0.32 - 0.14 * v;
    this.vox(t, { f0: 300, dur: inh, vowel: 'h', vol: (0.05 + 0.1 * v), breath: 1, attack: inh * 0.6 });
    this.vox(t + inh + 0.04, { f0: 300, dur: 0.42 - 0.12 * v, vowel: 'h', vol: (0.06 + 0.12 * v), breath: 1, attack: 0.03 });
    if (v > 0.65) this.vox(t + inh + 0.06, { f0: 210 + Math.random() * 40, f1: 170, dur: 0.3, vowel: 'u', vol: 0.05 * (v - 0.5), breath: 0.6, wob: 0.06 });
  }
  rope() { if (!this.started) return; const t = this.ctx.currentTime; this.play('rope', this.near(0)); this.noise(t, 0.16, { vol: 0.18, freq: 900, slideTo: 4200, q: 3 }); this.tone(520, t + 0.1, 0.12, { type: 'triangle', vol: 0.08 }); }
  callSkiff() { if (!this.started) return; const t = this.ctx.currentTime; this.tone(440, t, 0.5, { type: 'triangle', vol: 0.18, slideTo: 880 }); this.tone(60, t + 0.3, 2.4, { type: 'sawtooth', vol: 0.2, slideTo: 140, lp: 500, attack: 1.2 }); }

  // ---- the ending (design/ending.md) ------------------------------------
  // shardLeave to beamLight are called once each, on their beats; endTheme(false) ends whatever of it is still going.
  // From the shard on, the music of the flight is silent and the engine low.
  // A bowed string, computed: two saws a little apart (one weaker, or they would cancel in slow beats), a vibrato that comes late, held until `dur` and then let go.
  // m: MIDI note; to: the note it slides to.
  bow(t, dur, m, vol, dest, { to = m, a = 0.5, rel = 0.6, lp = 1100 } = {}) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), end = t + dur + rel;
    a = Math.min(a, dur / 2); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0, end);
    l.frequency.value = 4.6 + Math.random() * 0.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(9, t + Math.min(dur, 1.6)); l.connect(lg); l.start(t); l.stop(end + 0.05);   // 9 cents
    for (const [det, k] of [[-3, 1], [6, 0.45]]) { const o = ctx.createOscillator(), og = ctx.createGain(); og.gain.value = k * 1.3; o.type = 'sawtooth'; o.frequency.setValueAtTime(mtof(m), t); if (to !== m) o.frequency.exponentialRampToValueAtTime(mtof(to), t + dur); o.detune.value = det; lg.connect(o.detune); o.connect(og); og.connect(f); o.start(t); o.stop(end + 0.05); }
    f.connect(g); g.connect(dest);
  }
  // The recorded string (a C2), one bow after another for as long as the note lasts, every other one backwards.
  // Only its first 2.7 s: after that the player's bow nearly stops. Without the file: the computed string.
  cello(t, dur, m, vol, dest, { to = m, a = 0.5, rel = 0.6, lp = 1500 } = {}) {
    if (!this.sounds.buf.has('cello')) { this.bow(t, dur, m, vol * 0.42, dest, { to, a, rel, lp: lp * 0.6 }); return; }
    const all = dur + rel, turn = 0.5, rate = (x) => 2 ** ((m + (to - m) * Math.min(1, x / dur) - 36) / 12), n = Math.ceil((all - turn) / (2.6 / Math.max(rate(0), rate(dur)) - turn)), len = (all + (n - 1) * turn) / n;
    for (let i = 0; i < n; i++) { const s = i * (len - turn), r0 = rate(s), r1 = rate(s + len); this.clip({ clip: 'cello', rate: [r0, r1], from: 0.1, to: 0.1 + len * (r0 + r1) / 2, rev: i % 2, in: i ? turn : a, out: i < n - 1 ? turn : rel, lp }, t + s, vol, 1, dest); }
  }
  // Struck metal. The lasting partials are octaves, fifths and twelfths, so that it is in tune with the theme; the two that are not die at once.
  bell(t, m, vol, dest, len = 5) { for (const [p, v, d] of [[0.5, 0.5, 1], [1, 1, 0.9], [1.5, 0.3, 0.6], [2, 0.55, 0.6], [3, 0.3, 0.4], [4.07, 0.2, 0.12], [5.43, 0.15, 0.06]]) this.tone(mtof(m) * p, t, len * d, { vol: vol * v, attack: 0.004, dest }); }
  // The chains of the anchor, far off.
  chainCreak(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan); if (this.play('chainCreak', d, vol)) return; this.tone(150, t, 0.9, { type: 'sawtooth', vol: 0.09 * vol, slideTo: 105, lp: 800, vib: 22, attack: 0.1, dest: d }); }
  // The shard floats across: one held G, thin and high, for as long as it is on its way.
  shardLeave() { if (!this.started) return; this.ending = true; const t = this.ctx.currentTime; this.bow(t, 1.8, 67, 0.05, this.sfx, { a: 0.7, rel: 0.5, lp: 1800 }); this.tone(mtof(79), t, 2.3, { vol: 0.03, attack: 0.9 }); this.tone(mtof(86), t + 0.3, 2, { vol: 0.012, attack: 0.9 }); }
  // It goes into the keel: stone set in stone, and the deep C of the whole anchor under it.
  shardHome() {
    if (!this.started) return; this.ending = true; const t = this.ctx.currentTime, d = this.side(0);
    if (!this.play('shardHome', d)) this.noise(t, 0.25, { vol: 0.5, type: 'lowpass', freq: 500, slideTo: 120, dest: d });
    this.tone(110, t, 0.5, { vol: 0.4, slideTo: 36, dest: d }); for (const [m, v] of [[36, 0.16], [43, 0.09], [48, 0.06]]) this.tone(mtof(m), t + 0.05, 2.6, { type: 'triangle', vol: v, attack: 0.12, dest: d });
  }
  // A ring locks (0, 1, 2: inner first). The clockwork starts with the first and is a little stronger for each.
  ringLock(i = 0) {
    if (!this.started) return; this.ending = true; const t = this.ctx.currentTime, d = this.side(0); i = Math.max(0, Math.min(2, i | 0));
    if (!this.play('ringLock', d)) this.noise(t, 0.12, { vol: 0.5, type: 'lowpass', freq: 1400, slideTo: 300, dest: d });
    this.tone(120, t, 0.35, { vol: 0.3, slideTo: 40, dest: d }); this.bell(t, RINGS[i], 0.17, d);
    this.rings = Math.max(this.rings, i + 1); if (!this.clock && !this.th) this.startClock(1);
  }
  // One beat of the clockwork a second, until the theme takes it over.
  startClock(sec) { let n = 0; const beat = (late) => { this.tick(this.ctx.currentTime, n++, 0.5 + this.rings / 6, this.restG); this.cues.push(this.clock = [1 + late, beat]); }; this.cues.push(this.clock = [sec, beat]); }
  tick(t, n, k, dest) { const odd = n % 2; this.noise(t, 0.03, { vol: 0.16 * k, freq: odd ? 2100 : 2900, q: 5, dest }); this.tone(odd ? 784 : 1047, t, 0.06, { type: 'triangle', vol: 0.016 * k, attack: 0.002, dest }); }
  // What hung in the chains falls past you: from the side it comes from (pan) over to the other ear, close by. Everything
  // else stops with it, and for a second after it there is nothing at all. Returns its length in seconds.
  endFall(pan = 0) {
    if (!this.started) return 0; this.ending = true; const t = this.ctx.currentTime, len = 1.4, from = pan > 0 ? 0.9 : -0.9, d = this.dry(from), g = this.ctx.createGain(); g.connect(d);
    this.stillT = len + 1; this.glide(this.restG.gain, 0, 0.1);
    d.pan.setValueAtTime(from, t + 0.2); d.pan.linearRampToValueAtTime(-from, t + 1);
    g.gain.setValueAtTime(0.55, t); g.gain.linearRampToValueAtTime(1, t + 0.55); g.gain.setValueAtTime(1, t + 0.7); g.gain.linearRampToValueAtTime(0, t + len);
    if (!this.play('endFall', g)) this.tone(900, t, 1.3, { type: 'sawtooth', vol: 1.1, slideTo: 380, lp: 2600, vib: 28, attack: 0.05, dest: g });
    this.wet(t, 1.35, 1500, 300, 0.8, g, 11, 0.8);   // the air it drags along
    return len;
  }
  // The beam: a swell out of the silence on G and D, open, waiting for the theme.
  beamLight() {
    if (!this.started) return; this.ending = true; const t = this.ctx.currentTime, d = this.side(0); this.stillT = 0; this.glide(this.restG.gain, 1, 0.1);
    for (const [m, v] of [[31, 0.19], [43, 0.13]]) this.cello(t, 2.6, m, v, d, { a: 1.6, rel: 1.6 });
    this.bow(t, 2.6, 50, 0.035, d, { a: 1.6, rel: 1.6, lp: 700 }); this.tone(mtof(31), t, 4.2, { vol: 0.14, attack: 1.7, dest: d }); this.wet(t, 4, 200, 900, 0.12, d, 3, 0.6);
  }
  // The theme (THEME in sounds.js), round and round until told to stop. Each bar is asked for by the one before it, among the
  // cues, so it follows the game's time; its notes are then set on the audio clock. Asking for it twice changes nothing.
  endTheme(on) {
    if (!this.started || (on && this.th)) return;
    this.cues = this.cues.filter((c) => c !== this.clock && c !== this.th?.cue); this.clock = null;
    if (on) { this.ending = true; if (this.stillT <= 0) this.glide(this.restG.gain, 1, 0.1); const file = this.sounds?.buf.get(MUSIC.clip); this.th = { n: 0, cue: null, out: null, file, len: file ? MUSIC.len : THEME.bar }; this.themeBar(0); return; }
    if (this.th) this.closeTheme(1.1);
    this.th = null; this.ending = false; this.rings = 0; this.stillT = 0; this.glide(this.restG.gain, 1, 0.3);
  }
  themeBar(late) { const th = this.th; this.cues.push(th.cue = [th.len + late, (l) => { th.n++; this.themeBar(l); }]); if (!this.paused) this.playBar(-late); }
  // Fades what is sounding. Computed notes end by themselves within a bar.
  closeTheme(sec) { const o = this.th.out, t = this.ctx.currentTime; this.th.out = null; if (!o) return; o.gain.cancelScheduledValues(0); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + sec); this.th.src?.stop(t + sec); this.th.src = null; }
  // A pause: the notes cannot be frozen, so they are let go, and what was left of the bar (or the piece) is played when the game goes on.
  holdTheme(on) { if (on) this.closeTheme(0.2); else this.playBar(this.th.len - this.th.cue[0]); }
  playPiece(skip) {
    const th = this.th, t = this.ctx.currentTime + 0.01, at = Math.max(0, skip); if (at > th.file.duration - 0.1) return;
    const s = th.src = this.ctx.createBufferSource(), o = th.out = this.ctx.createGain(), v = MUSIC.gain * (th.n ? MUSIC.soft : 1);
    s.buffer = th.file; s.connect(o); o.connect(this.restG); o.gain.setValueAtTime(at ? 0 : v, t); o.gain.linearRampToValueAtTime(v, t + 0.3); s.start(t, at);
  }
  // The bar we are in, from `skip` seconds into it.
  playBar(skip) {
    if (this.th.file) { this.playPiece(skip); return; }
    const th = this.th, now = this.ctx.currentTime + 0.01, t0 = now + 0.09 - skip, i = th.n % THEME.bars.length, b = THEME.bars[i], first = th.n < THEME.bars.length;
    if (!th.out) { th.out = this.ctx.createGain(); th.out.gain.value = THEME.gain; th.out.connect(this.restG); th.out.connect(this.nearSend); }
    const out = th.out, k = b.k * (first ? 1 : THEME.soft);
    const each = (list, fn) => { for (const [at, dur, m, v] of list) { const s = Math.max(now, t0 + at), left = t0 + at + dur - s; if (left > 0.25) fn(s, left, m, v * k); } };
    each(b.low, (t, d, m, v) => this.cello(t, d, m, 0.24 * v, out));
    each(b.mid, (t, d, m, v) => this.bow(t, d, m, 0.03 * v, out, { a: 0.9, lp: 700 }));
    each(b.tune, (t, d, m, v) => { this.bow(t, d, m, 0.05 * v, out, { a: 0.35, rel: 0.5, lp: 1500 }); });
    for (const [at, m, v] of b.bell || []) if (t0 + at >= now) this.bell(t0 + at, m, 0.02 * v * k, out, 3.5);
    for (let n = 0; n < THEME.bar; n++) if (t0 + n >= now) this.tick(t0 + n, n, first ? 1 : THEME.soft, out);
    if (th.n) return;
    const { hold, slide, notes } = THEME.wrong;   // held, then the slide down into the G, which it joins and leaves with
    for (const [m, to, v] of notes) {
      each([[0, hold, m, v]], (t, d, m, v) => this.cello(t, d, m, 0.24 * v, out, { rel: 0.3 }));
      each([[hold, slide, m, v]], (t, d, m, v) => this.cello(t, d, m + (to - m) * (1 - d / slide), 0.24 * v, out, { to, a: 0.3 }));
    }
  }

  // Everything timed here stands still while the game is paused.
  timers(dt, p) {
    for (const c of this.cues) c[0] -= dt;
    const due = this.cues.filter((c) => c[0] <= 0); if (due.length) { this.cues = this.cues.filter((c) => c[0] > 0); for (const c of due) c[1](c[0]); }   // each is told how late it is
    this.enterT = Math.max(0, this.enterT - dt); this.stoneT = Math.max(0, this.stoneT - dt); this.caughtT = Math.max(0, this.caughtT - dt);
    if (this.hushT > 0 && (this.hushT -= dt) <= 0) this.glide(this.hushG.gain, this.air, this.air < 1 ? 2 : 1.5);
    if (this.stillT > 0 && (this.stillT -= dt) <= 0) this.glide(this.restG.gain, 1, 0.3);
    if (this.duckT > 0 && (this.duckT -= dt) <= 0) this.glide(this.duckG.gain, 1, 0.25);
    // A pebble you did not touch, 1 to 2 s after you stop: five in the whole maze, never with a beast near or a stone in the air.
    const s = this.pebble; if (!this.inMaze || !p.maze) return;
    s.wait -= dt; const was = s.still; s.still += dt;
    if (s.armed && was < 1.6 && s.still >= 1.6) {
      s.armed = false; if (s.n >= 5 || s.wait > 0 || this.beast < 24 || this.stoneT > 0 || (this.hushT > 0 && this.air === 1) || this.caughtT > 0) return;
      if (this.play('pebble', this.dry(Math.random() < 0.5 ? -0.75 : 0.75))) { s.n++; s.wait = 90 + Math.random() * 90; }
    }
  }

  // ---- per-frame parameter follow + music scheduler ----------------------
  update(dt, p) {
    if (!this.started) return; Object.assign(this.p, p);
    const ctx = this.ctx, t = ctx.currentTime, sp = Math.min(1, p.speed / 60), day = 1 - p.abyss;
    const set = (param, v, tc = 0.15) => param.setTargetAtTime(v, t, tc);
    this.timers(dt, p);
    if (p.maze && this.ending) this.endTheme(false);   // a new game, whoever forgot to say so
    // music and engine low enough that flying is never louder than a scare; no music at all in chapter 2
    set(this.music.gain, p.maze || this.ending ? 0 : 0.33 * (0.25 + 0.75 * Math.min(1, sp * 1.4)) * day * (p.power > 0.2 ? 1 : 0.35), 0.6);
    set(this.padF.frequency, 350 + sp * 2200 + p.flow * 1200 + p.boost * 1500, 0.3);
    set(this.engG.gain, (this.ending ? 0.12 : 0.42) * p.engine * (0.05 + 0.1 * sp + 0.06 * p.boost) * (0.5 + 0.5 * day + p.abyss * 0.6));
    set(this.engF.frequency, 90 + sp * 500 + p.boost * 500);
    for (const o of this.eng) set(o.frequency, 42 + p.engine * 14 + sp * 70 + p.boost * 30, 0.1);
    set(this.abyG.gain, p.maze ? 0 : p.abyss * 0.5, 0.8);   // the maze has its own bed
    set(this.statF.frequency, 900 + 1400 * (0.5 + 0.5 * Math.sin(t * 0.37)) , 0.5);
    if (!p.maze && p.abyss > 0.6 && Math.random() < dt * 0.11) this.whisper();

    if (this.nextT < t - 0.2) this.nextT = t + 0.05;   // after a pause: skip what was missed, do not play it all at once
    // 16th-note lookahead scheduler; tempo rides your speed.
    const bpm = 76 + sp * 44 + p.boost * 14, s16 = 60 / bpm / 4;
    while (this.nextT < t + 0.12) {
      const st = this.step++, nt = this.nextT; this.nextT += s16;
      if (st % 32 === 0) { this.chord = (this.chord + 1) % CHORDS.length; CHORDS[this.chord].forEach((n, i) => this.pad[i].forEach((o) => o.frequency.setTargetAtTime(mtof(n), nt, 0.25))); }
      if (day < 0.05 || p.maze || this.ending) continue;
      const ch = CHORDS[this.chord];
      // arpeggio: denser and higher as Flow builds
      const dens = 0.18 + p.flow * 0.5 + sp * 0.3;
      if (st % 2 === 0 ? Math.random() < dens + 0.2 : Math.random() < dens - 0.25)
        this.tone(mtof(ch[(st * 3) % ch.length] + 12 + (p.flow > 0.5 && st % 4 === 2 ? 12 : 0)), nt, 0.5, { type: 'triangle', vol: 0.05 + 0.05 * sp, dest: this.music });
      if (st % 16 === 0) this.tone(mtof(ch[0] - 12), nt, 1.6, { type: 'sine', vol: 0.16 * (0.3 + sp), dest: this.music });
      if (p.boost > 0.3 && st % 4 === 0) this.noise(nt, 0.05, { vol: 0.05, type: 'highpass', freq: 7000, dest: this.music });
      // cello line (saw + lowpass + vibrato)
      if (st >= this.celloNext) { const [n, len] = CELLO[this.celloI++ % CELLO.length]; this.celloNext = st + len * 2;
        if (n && sp > 0.15) this.tone(mtof(n - 12), nt, len * 2 * s16 * 1.1, { type: 'sawtooth', vol: 0.09 * (0.4 + sp * 0.6), lp: 900 + sp * 600, attack: 0.18, vib: 3, dest: this.music }); }
    }
  }
}
