// Fully procedural audio (Web Audio API, zero asset files).
// Solar zones: a D-dorian pad + cello line + arpeggio whose brightness and tempo follow your speed and Flow.
// Abyss: the music drains away into a sub drone, radio static and distant knocks.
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
    this.ctx = null; this.started = false; this.muted = false;
    try { this.muted = localStorage.getItem('aetheris-muted') === '1'; } catch (e) { /* storage blocked */ }
    // A hidden tab goes quiet; the engine and drone would otherwise keep sounding.
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  start() {
    if (this.started) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC(); this.started = true;
    const G = (v, dest) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; };
    // a safety limiter; the 0.6 cancels the makeup gain the compressor adds by itself
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    lim.connect(G(0.6, ctx.destination));
    this.master = G(this.muted ? 0 : 0.8, lim);
    // Feedback delay as a cheap cavernous "reverb".
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.37;
    const fb = G(0.42, delay); const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
    delay.connect(dlp); dlp.connect(fb); dlp.connect(this.master);
    this.send = G(0.5, delay);
    this.music = G(0, this.master); this.music.connect(this.send);
    this.sfx = G(0.9, this.master); this.sfx.connect(this.send);
    // The maze's ambience has its own bus, so it can drop to silence while the creatures stay loud.
    this.amb = G(1, this.sfx);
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
    this.engG = G(0, this.master); this.engF.connect(this.engG);
    this.eng = [0, 9, -1200].map((det, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = 55; o.detune.value = det; o.connect(this.engF); o.start(); return o; });

    // abyss bed: sub drone + band-passed static
    this.abyG = G(0, this.master);
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 36.7; const sub2 = ctx.createOscillator(); sub2.type = 'sine'; sub2.frequency.value = 38.2;
    const subG = G(0.2, this.abyG); sub.connect(subG); sub2.connect(subG); sub.start(); sub2.start();
    const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; this.statF = ctx.createBiquadFilter(); this.statF.type = 'bandpass'; this.statF.frequency.value = 1800; this.statF.Q.value = 3;
    this.statG = G(0.05, this.abyG); ns.connect(this.statF); this.statF.connect(this.statG); ns.start();

    this.step = 0; this.nextT = ctx.currentTime + 0.1; this.chord = 0; this.celloI = 0; this.celloNext = 0; this.gateI = 0;
    this.p = { speed: 0, flow: 0, boost: 0, abyss: 0, power: 0 };
  }

  // Loudness of the game's own output, dBFS (-100 when silent or not started).
  outLevel() {
    if (!this.started || this.muted) return -100;
    this.outA.getFloatTimeDomainData(this.outBuf); let s = 0;
    for (let i = 0; i < this.outBuf.length; i++) s += this.outBuf[i] * this.outBuf[i];
    return 10 * Math.log10(s / this.outBuf.length + 1e-10);
  }
  setMuted(m) { this.muted = m; try { localStorage.setItem('aetheris-muted', m ? '1' : '0'); } catch (e) { /* storage blocked */ } if (this.master) this.master.gain.value = m ? 0 : 0.8; }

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
  noise(t, dur, { vol = 0.3, type = 'bandpass', freq = 1000, q = 1, slideTo = 0, dest = this.sfx } = {}) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---- SFX ----------------------------------------------------------------
  click(on = true) { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.04, { vol: 0.25, freq: 3000, q: 2 }); this.tone(on ? 660 : 330, t + 0.02, 0.5, { type: 'triangle', vol: 0.15 }); this.tone(on ? 990 : 220, t + 0.09, 0.6, { vol: 0.1 }); }
  ignite(i) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(40 + i * 12, t, 2.2, { type: 'sawtooth', vol: 0.22, slideTo: 80 + i * 30, lp: 400 }); this.noise(t, 1.4, { vol: 0.12, freq: 300, slideTo: 2500 }); }
  scanPing(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(1320, t, 1.6, { vol: 0.2 * v, slideTo: 440 }); this.tone(1980, t + 0.06, 1.1, { vol: 0.09 * v, slideTo: 990 }); this.noise(t, 2.2, { vol: 0.07 * v, freq: 6000, slideTo: 300, q: 4 }); }
  sonicBoom(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(190, t, 0.7, { type: 'sine', vol: 0.55 * v, slideTo: 32 }); this.tone(95, t, 0.5, { type: 'square', vol: 0.12 * v, slideTo: 28, lp: 300 }); this.noise(t, 0.6, { vol: 0.35 * v, type: 'lowpass', freq: 4000, slideTo: 150 }); }
  shatter() { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.5, { vol: 0.3, type: 'highpass', freq: 3500 }); for (let i = 0; i < 7; i++) this.tone(1500 + Math.random() * 4000, t + Math.random() * 0.3, 0.5 + Math.random() * 0.7, { vol: 0.06 }); }
  footstep(hard) { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.09, { vol: hard ? 0.2 : 0.11, type: 'lowpass', freq: 500 + Math.random() * 300 }); this.tone(70, t, 0.08, { vol: hard ? 0.18 : 0.09, slideTo: 40 }); }
  thud(v = 1) { if (!this.started) return; const t = this.ctx.currentTime; this.tone(90, t, 0.25, { vol: 0.4 * v, slideTo: 35 }); this.noise(t, 0.2, { vol: 0.2 * v, type: 'lowpass', freq: 700 }); }
  gate() { if (!this.started) return; const t = this.ctx.currentTime, n = GATE_NOTES[this.gateI++ % GATE_NOTES.length]; this.tone(mtof(n), t, 2.2, { type: 'triangle', vol: 0.2, dest: this.music }); this.tone(mtof(n + 7), t + 0.08, 2.0, { vol: 0.1, dest: this.music }); this.tone(mtof(n - 12), t, 1.5, { vol: 0.12 }); }
  pickup() { if (!this.started) return; const t = this.ctx.currentTime;[86, 81, 89, 93].forEach((n, i) => this.tone(mtof(n), t + i * 0.11, 1.6, { type: 'triangle', vol: 0.13 })); }
  relic() { if (!this.started) return; const t = this.ctx.currentTime;[50, 57, 62, 65, 69, 74, 81].forEach((n, i) => this.tone(mtof(n), t + i * 0.22, 5, { type: 'triangle', vol: 0.14, attack: 0.3 })); }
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
  // Placeholder procedural voices: design/sound.md picks real CC0 recordings for these; when they are
  // wired, replace the bodies and keep the signatures. Hooks:
  //   creatures  blindBreath, watcherBreath, sniff, jaw('open'|'snap'), drool, blindStep, watcherClaws,
  //              blindClick, blindCreak, watcherMoan, watcherShriek, barsRattle
  //   player     heartbeat(v, held), holdBreath('catch'|'release'), breath (caught), caught
  //   place      mazeEnter (once, at the door), mazeBed(level) (the drone, every frame), drip, knock,
  //              scrape, drag, wind
  // pan: -1 left .. 1 right; vol: 0..1 (already scaled by floor distance); muffled: no line of sight
  // (low-passed); close: 0..1, 1 when it is right at your face (no low-pass, no echo, fuller).
  side(pan, muffled = false, dest = this.sfx) {
    const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    if (muffled) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650; p.connect(f); f.connect(dest); }
    else p.connect(dest);
    return p;
  }
  // Right at the ear: straight to the master, skipping the cave echo.
  dry(pan) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); const g = this.ctx.createGain(); g.gain.value = 0.9; p.connect(g); g.connect(this.master); return p; }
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
  blindStep(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.tone(62, t, 0.22, { vol: 0.5 * vol, slideTo: 30, dest: d }); this.noise(t, 0.16, { vol: 0.6 * vol, type: 'lowpass', freq: 900, dest: d }); this.noise(t + 0.05, 0.12, { vol: 0.1 * vol, freq: 900, q: 3, slideTo: 500, dest: d }); }
  blindClick(pan, vol, hunting, muffled) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled), n = 3 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) this.noise(t + i * (hunting ? 0.05 : 0.11), 0.025, { vol: 2.0 * vol, freq: 1900 + Math.random() * 900, q: 9, dest: d });
    this.noise(t + 0.5, 0.9, { vol: (hunting ? 0.3 : 0.12) * vol, freq: hunting ? 900 : 380, q: 5, slideTo: 180, dest: d });
  }
  // The Blind breathes slow, deep and wet: a long rattling inhale, a gurgling exhale.
  blindBreath(pan, vol, muffled, close = 0) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = close > 0.3 ? this.dry(pan) : this.side(pan, muffled), k = vol ** 0.6 * (1 + close * 1.4);
    this.wet(t, 1.1, 260, 620, 0.9 * k, d, 18, 1.5); this.wet(t + 1.2, 1.4, 520, 190, 1.1 * k, d, 26, 1.5);
    if (close > 0.3) this.tone(70, t + 1.2, 1.2, { type: 'sawtooth', vol: 0.14 * k, slideTo: 52, lp: 260, attack: 0.3, dest: d });
  }
  // The Watcher breathes thin and ragged: two short catches in, a long hiss out.
  watcherBreath(pan, vol, muffled, close = 0) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = close > 0.3 ? this.dry(pan) : this.side(pan, muffled), k = vol ** 0.6 * (1 + close * 1.4);
    this.wet(t, 0.35, 900, 1500, 0.55 * k, d, 30, 2); this.wet(t + 0.45, 0.4, 1000, 1700, 0.55 * k, d, 30, 2);
    this.wet(t + 1.0, 1.5, 1600, 600, 0.65 * k, d, 14, 1.2);
  }
  // Quick snorts, the last one long, as it smells the air in front of your face.
  sniff(pan, vol, muffled) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled), n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.noise(t + i * (0.14 + Math.random() * 0.12), 0.07, { vol: 1.0 * vol, freq: 2200 + Math.random() * 800, q: 2.5, dest: d });
    this.noise(t + n * 0.2 + 0.1, 0.5, { vol: 0.7 * vol, freq: 1400, q: 1.5, slideTo: 2600, dest: d });
  }
  // The jaw: 'open' wet lips parting and the joint cracking; 'snap' when it lunges.
  jaw(pan, vol, kind = 'open', muffled = false) {
    if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled);
    if (kind === 'snap') { this.noise(t, 0.05, { vol: 0.3 * vol, type: 'highpass', freq: 2500, dest: d }); this.tone(160, t + 0.02, 0.18, { vol: 0.4 * vol, slideTo: 50, dest: d }); return; }
    for (let i = 0; i < 5; i++) this.noise(t + i * 0.03 + Math.random() * 0.02, 0.02, { vol: 0.9 * vol, freq: 3000 + Math.random() * 2000, q: 4, dest: d });
    this.tone(120 + Math.random() * 40, t, 0.45, { type: 'sawtooth', vol: 0.22 * vol, slideTo: 70, lp: 700, vib: 40, dest: d });
    this.noise(t + 0.15, 0.35, { vol: 0.45 * vol, freq: 600, q: 3, slideTo: 1400, dest: d });
  }
  // A thick drop of saliva landing.
  drool(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan); this.tone(700 + Math.random() * 400, t, 0.09, { vol: 0.08 * vol, slideTo: 240, dest: d }); this.noise(t + 0.01, 0.12, { vol: 0.12 * vol, type: 'lowpass', freq: 1300, dest: d }); }
  // A joint creaking: a slow, rough pitch bend.
  blindCreak(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.tone(180 + Math.random() * 60, t, 0.5, { type: 'sawtooth', vol: 0.2 * vol, slideTo: 120, lp: 900, vib: 30, dest: d }); }
  watcherMoan(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.tone(92 + Math.random() * 15, t, 2.2, { type: 'sawtooth', vol: 0.09 * vol, slideTo: 70, lp: 420, attack: 0.6, vib: 4, dest: d }); }
  // Rising shriek when it spots your light.
  watcherShriek(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.tone(420, t, 0.9, { type: 'sawtooth', vol: 0.4 * vol, slideTo: 1400, lp: 2600, attack: 0.15, vib: 25, dest: d }); this.noise(t, 0.8, { vol: 0.4 * vol, freq: 2400, q: 4, slideTo: 4200, dest: d }); }
  watcherClaws(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); for (let i = 0; i < 3; i++) this.noise(t + i * 0.03, 0.03, { vol: 0.3 * vol, type: 'highpass', freq: 3200 + Math.random() * 1500, dest: d }); }
  barsRattle(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan); this.tone(140, t, 0.3, { vol: 0.35 * vol, slideTo: 60, dest: d }); for (let i = 0; i < 5; i++) this.tone(900 + Math.random() * 900, t + i * 0.04, 0.4, { type: 'square', vol: 0.03 * vol, lp: 2400, dest: d }); }
  stoneHit(pan, vol, muffled) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, muffled); this.noise(t, 0.08, { vol: 1.2 * vol, freq: 1600, q: 3, dest: d }); this.noise(t + 0.12, 0.05, { vol: 0.55 * vol, freq: 2200, q: 3, dest: d }); }
  stoneThrow() { if (!this.started) return; this.noise(this.ctx.currentTime, 0.18, { vol: 0.25, freq: 700, slideTo: 1800, q: 2 }); }
  stonePick() { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.06, { vol: 0.12, freq: 1200, q: 3 }); this.tone(320, t, 0.12, { type: 'triangle', vol: 0.05 }); }
  checkpoint() { if (!this.started) return; const t = this.ctx.currentTime; this.tone(mtof(62), t, 1.8, { type: 'triangle', vol: 0.06, attack: 0.2 }); this.tone(mtof(69), t + 0.15, 1.6, { vol: 0.04, attack: 0.2 }); }
  // Caught: a breath right at your ear in the dark (no gore).
  breath() { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.7, { vol: 0.22, freq: 700, q: 2, slideTo: 380 }); this.noise(t + 0.75, 0.5, { vol: 0.14, freq: 420, q: 3, slideTo: 700 }); }
  // Your own breath: a short catch when one comes close, a shaky release when it has gone.
  holdBreath(phase) {
    if (!this.started) return; const t = this.ctx.currentTime, d = this.dry(0);
    if (phase === 'catch') this.noise(t, 0.3, { vol: 0.5, freq: 1500, q: 1.2, slideTo: 2400, dest: d });
    else for (let i = 0; i < 4; i++) this.noise(t + 0.2 + i * 0.17, 0.2, { vol: 0.35 * (1 - i * 0.15), freq: 800 - i * 60, q: 1.5, dest: d });
  }
  // Your own fast, shaky breathing after a fright (v 0..1). Call once per breath.
  panic(v) {
    if (!this.started || v < 0.05) return; const t = this.ctx.currentTime, d = this.dry((Math.random() - 0.5) * 0.2);
    this.noise(t, 0.22, { vol: 0.08 * v, freq: 1300, q: 1.3, slideTo: 1900, dest: d });
    this.noise(t + 0.28, 0.3, { vol: 0.07 * v, freq: 900, q: 1.3, slideTo: 600, dest: d });
  }
  drip(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, false, this.amb); this.tone(1400 + Math.random() * 900, t, 0.12, { vol: 0.05 * vol, slideTo: 700, dest: d }); }
  knock(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, true, this.amb); for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) this.tone(70, t + i * 0.32, 0.2, { vol: 0.25 * vol, slideTo: 45, dest: d }); this.tone(240, t, 0.12, { vol: 0.18 * vol, slideTo: 150, dest: d }); }
  scrape(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, false, this.amb); this.noise(t, 1.2, { vol: 0.5 * vol, freq: 900, q: 6, slideTo: 500, dest: d }); }
  // Something long dragged over stone, far off.
  drag(pan, vol) { if (!this.ok(vol)) return; const t = this.ctx.currentTime, d = this.side(pan, true, this.amb); for (let i = 0; i < 3; i++) this.noise(t + i * 0.9 + Math.random() * 0.3, 0.8, { vol: 0.6 * vol, freq: 300 + Math.random() * 150, q: 2, slideTo: 180, dest: d }); }
  // The maze bed: a low beating drone and moving air, held every frame (0 silences it).
  mazeBed(level) {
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
    const quiet = this.enterUntil && t < this.enterUntil ? 0 : 1;
    this.bedG.gain.setTargetAtTime(level * 0.35 * quiet, t, level < 0.1 ? 0.5 : 1.2);
  }
  // Duck the whole ambience (0..1, 1 = full), e.g. while a creature is at your face.
  ambLevel(k) { if (this.started) this.amb.gain.setTargetAtTime(k, this.ctx.currentTime, k < 0.5 ? 0.4 : 1.5); }
  // Crossing into the maze: everything drops away, then a slow wrong chord, a drip, a far thin wail,
  // and one breath behind you. Once.
  mazeEnter() {
    if (!this.started) return; const t = this.ctx.currentTime;
    this.enterUntil = t + 9;
    this.amb.gain.cancelScheduledValues(t); this.amb.gain.setTargetAtTime(0.0001, t, 0.15); this.amb.gain.setTargetAtTime(1, t + 9, 2);
    const far = this.side(-0.85, true), mid = this.side(0, false);
    this.tone(55, t + 2, 7, { type: 'sawtooth', vol: 0.12, lp: 300, attack: 4, slideTo: 49, dest: mid });
    this.tone(58.3, t + 2, 7, { type: 'sawtooth', vol: 0.1, lp: 300, attack: 4, slideTo: 51.5, dest: mid });
    this.tone(1600, t + 4.5, 0.12, { vol: 0.07, slideTo: 800, dest: this.side(0.6) });
    this.tone(760, t + 6, 2.4, { type: 'triangle', vol: 0.06, slideTo: 540, vib: 18, attack: 0.5, dest: far });
    this.wet(t + 8.5, 0.35, 900, 1500, 0.05, mid, 30, 3); this.wet(t + 9.1, 1.4, 1500, 600, 0.07, mid, 14, 1.6);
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
    const t = this.ctx.currentTime;
    this.windP.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.3); this.windG.gain.setTargetAtTime(vol * 0.12, t, 0.5);
  }
  // held: one is right next to you and you are holding your breath: slower, heavier, inside your head.
  // Lub-dub: a deep sine for headphones and a short knock an octave up so laptop speakers carry it.
  heartbeat(v, held = false) {
    if (!this.started) return; const t = this.ctx.currentTime, d = this.dry(0); v *= 0.7;   // loud, but never over the creatures
    for (const [dt, k] of [[0, 1], [held ? 0.24 : 0.17, 0.6]]) {
      this.tone(held ? 46 : 55, t + dt, held ? 0.24 : 0.16, { vol: (held ? 1.2 : 1.0) * v * k, slideTo: held ? 28 : 32, lp: held ? 140 : 0, dest: d });
      this.tone(230, t + dt, 0.07, { vol: 0.4 * v * k, slideTo: 140, lp: 900, dest: d });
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
    env.connect(this.dry((Math.random() - 0.5) * 0.15));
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
  caught() { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.9, { vol: 0.35, freq: 1200, slideTo: 90, q: 2 }); this.tone(220, t, 1.1, { type: 'sawtooth', vol: 0.18, slideTo: 36, lp: 900 }); }
  rope() { if (!this.started) return; const t = this.ctx.currentTime; this.noise(t, 0.16, { vol: 0.18, freq: 900, slideTo: 4200, q: 3 }); this.tone(520, t + 0.1, 0.12, { type: 'triangle', vol: 0.08 }); }
  callSkiff() { if (!this.started) return; const t = this.ctx.currentTime; this.tone(440, t, 0.5, { type: 'triangle', vol: 0.18, slideTo: 880 }); this.tone(60, t + 0.3, 2.4, { type: 'sawtooth', vol: 0.2, slideTo: 140, lp: 500, attack: 1.2 }); }

  // ---- per-frame parameter follow + music scheduler ----------------------
  update(dt, p) {
    if (!this.started) return; Object.assign(this.p, p);
    const ctx = this.ctx, t = ctx.currentTime, sp = Math.min(1, p.speed / 60), day = 1 - p.abyss;
    const set = (param, v, tc = 0.15) => param.setTargetAtTime(v, t, tc);
    set(this.music.gain, (0.25 + 0.75 * Math.min(1, sp * 1.4)) * day * (p.power > 0.2 ? 1 : 0.35), 0.6);
    set(this.padF.frequency, 350 + sp * 2200 + p.flow * 1200 + p.boost * 1500, 0.3);
    set(this.engG.gain, p.engine * (0.05 + 0.1 * sp + 0.06 * p.boost) * (0.5 + 0.5 * day + p.abyss * 0.6));
    set(this.engF.frequency, 90 + sp * 500 + p.boost * 500);
    for (const o of this.eng) set(o.frequency, 42 + p.engine * 14 + sp * 70 + p.boost * 30, 0.1);
    set(this.abyG.gain, p.maze ? 0 : p.abyss * 0.5, 0.8);   // the maze has its own bed
    set(this.statF.frequency, 900 + 1400 * (0.5 + 0.5 * Math.sin(t * 0.37)) , 0.5);
    if (!p.maze && p.abyss > 0.6 && Math.random() < dt * 0.11) this.whisper();

    // 16th-note lookahead scheduler; tempo rides your speed.
    const bpm = 76 + sp * 44 + p.boost * 14, s16 = 60 / bpm / 4;
    while (this.nextT < t + 0.12) {
      const st = this.step++, nt = this.nextT; this.nextT += s16;
      if (st % 32 === 0) { this.chord = (this.chord + 1) % CHORDS.length; CHORDS[this.chord].forEach((n, i) => this.pad[i].forEach((o) => o.frequency.setTargetAtTime(mtof(n), nt, 0.25))); }
      if (day < 0.05) continue;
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
