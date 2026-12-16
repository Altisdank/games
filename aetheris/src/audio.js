// Fully procedural audio (Web Audio API, zero asset files).
// Solar zones: a D-dorian pad + cello line + arpeggio whose brightness and tempo follow your speed and Flow.
// Abyss: the music drains away into a sub drone, radio static and distant knocks.
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [[50, 57, 60, 64, 65], [46, 53, 57, 62, 65], [53, 57, 60, 64, 69], [48, 55, 59, 62, 64]]; // Dm9 Bbmaj7 Fmaj7 Cmaj9
const CELLO = [[62, 4], [65, 2], [64, 2], [57, 4], [60, 2], [62, 2], [69, 4], [67, 2], [65, 2], [64, 6], [0, 2]];
const GATE_NOTES = [74, 77, 79, 81, 84, 86, 89, 91, 93];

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
    this.master = G(this.muted ? 0 : 0.8, ctx.destination);
    // Feedback delay as a cheap cavernous "reverb".
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.37;
    const fb = G(0.42, delay); const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
    delay.connect(dlp); dlp.connect(fb); dlp.connect(this.master);
    this.send = G(0.5, delay);
    this.music = G(0, this.master); this.music.connect(this.send);
    this.sfx = G(0.9, this.master); this.sfx.connect(this.send);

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
    const subG = G(0.5, this.abyG); sub.connect(subG); sub2.connect(subG); sub.start(); sub2.start();
    const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; this.statF = ctx.createBiquadFilter(); this.statF.type = 'bandpass'; this.statF.frequency.value = 1800; this.statF.Q.value = 3;
    this.statG = G(0.05, this.abyG); ns.connect(this.statF); this.statF.connect(this.statG); ns.start();

    this.step = 0; this.nextT = ctx.currentTime + 0.1; this.chord = 0; this.celloI = 0; this.celloNext = 0; this.gateI = 0;
    this.p = { speed: 0, flow: 0, boost: 0, abyss: 0, power: 0 };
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
    set(this.abyG.gain, p.abyss * 0.5, 0.8);
    set(this.statF.frequency, 900 + 1400 * (0.5 + 0.5 * Math.sin(t * 0.37)) , 0.5);
    if (p.abyss > 0.6 && Math.random() < dt * 0.11) this.whisper();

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
