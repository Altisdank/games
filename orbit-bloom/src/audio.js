'use strict';

// All sound is synthesised in the browser: no audio files, nothing licensed.
const Sound = (() => {
  const STORE_KEY = 'orbit-bloom-muted';
  const SCALE = [0, 2, 4, 7, 9];           // major pentatonic, in semitones
  const CHORDS = [
    [110.0, 164.81, 246.94],
    [87.31, 130.81, 220.0],
    [130.81, 196.0, 329.63],
    [98.0, 146.83, 246.94],
  ];

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let padVoices = [];
  let chordIndex = 0;
  let muted = false;

  try {
    muted = localStorage.getItem(STORE_KEY) === '1';
  } catch (err) {
    muted = false;
  }

  // Browsers only allow audio after a tap or key press, so the game calls this
  // from its input handler.
  function unlock() {
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      noiseBuffer = makeNoise();
      startPad();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function makeNoise() {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startPad() {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.05, ctx.currentTime, 2.5);
    filter.connect(gain);
    gain.connect(master);

    padVoices = CHORDS[0].map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 1 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1) * 6;
      osc.connect(filter);
      osc.start();
      return osc;
    });

    setInterval(nextChord, 9000);
  }

  function nextChord() {
    if (!ctx || ctx.state !== 'running') return;
    chordIndex = (chordIndex + 1) % CHORDS.length;
    padVoices.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(CHORDS[chordIndex][i], ctx.currentTime, 1.6);
    });
  }

  function tone(freq, { type = 'sine', dur = 0.3, gain = 0.2, slideTo = 0, delay = 0 } = {}) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function hiss({ dur = 0.2, gain = 0.15, from = 900, to = 2400 } = {}) {
    if (!ctx) return;
    const start = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(start);
    src.stop(start + dur + 0.05);
  }

  // The landing chime climbs a pentatonic scale as the run goes on.
  function noteFor(step) {
    const octave = Math.floor(step / SCALE.length) % 2;
    const semitones = SCALE[step % SCALE.length] + octave * 12;
    return 392 * Math.pow(2, semitones / 12);
  }

  function launch() {
    hiss({ dur: 0.22, gain: 0.12, from: 700, to: 2600 });
  }

  function land(score) {
    const freq = noteFor(Math.max(0, score - 1));
    tone(freq, { type: 'sine', dur: 0.5, gain: 0.22 });
    tone(freq * 2, { type: 'triangle', dur: 0.35, gain: 0.08, delay: 0.03 });
    tone(freq * 1.5, { type: 'sine', dur: 0.4, gain: 0.07, delay: 0.09 });
  }

  function settle() {
    tone(294, { type: 'sine', dur: 0.25, gain: 0.1 });
  }

  function mote() {
    tone(1318.5, { type: 'triangle', dur: 0.18, gain: 0.12 });
    tone(1760, { type: 'triangle', dur: 0.3, gain: 0.1, delay: 0.07 });
  }

  // A bright chime for a landing through the middle of the ring; climbs with the combo.
  function perfect(combo) {
    const up = Math.pow(2, Math.min(combo - 1, 7) / 12);
    tone(1568 * up, { type: 'triangle', dur: 0.16, gain: 0.1, delay: 0.05 });
    tone(2093 * up, { type: 'sine', dur: 0.3, gain: 0.08, delay: 0.11 });
  }

  // A world breaking apart: a low crunch and falling grit.
  function crumble() {
    tone(110, { type: 'sawtooth', dur: 0.35, gain: 0.12, slideTo: 60 });
    hiss({ dur: 0.4, gain: 0.12, from: 1400, to: 300 });
  }

  // The first cracks when the astronaut lands on a crumbling world.
  function crack() {
    hiss({ dur: 0.12, gain: 0.1, from: 2400, to: 900 });
    tone(180, { type: 'square', dur: 0.08, gain: 0.05 });
  }

  function lose() {
    tone(220, { type: 'sawtooth', dur: 0.7, gain: 0.14, slideTo: 55 });
    hiss({ dur: 0.5, gain: 0.14, from: 1800, to: 200 });
  }

  function toggle() {
    muted = !muted;
    try {
      localStorage.setItem(STORE_KEY, muted ? '1' : '0');
    } catch (err) {
      // Private browsing can block storage; the choice then lasts for this visit.
    }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
    return muted;
  }

  // A hidden tab goes quiet; the pad would otherwise keep sounding.
  function sleep(on) {
    if (!ctx) return;
    if (on) ctx.suspend();
    else ctx.resume();
  }

  function isMuted() {
    return muted;
  }

  // ---------- music: original 8-bit tunes, played by a small step sequencer ----------
  //
  // Two themes, both written for this game. "flight" is a driving A minor tune
  // whose tempo climbs smoothly from 100 to 172 bpm as the fire gets closer, and
  // which adds drums, hats and an arpeggio as the heat rises. "station" is a slow,
  // swung, slightly seedy bar tune in D with a walking bass. The music runs
  // through its own soft bus under the effects, and through the master gain,
  // so the sound button and a hidden tab silence it too.

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // Flight: Am, F, C, G; a melody per bar as step -> MIDI note (16 steps a bar).
  const FLIGHT_ROOTS = [45, 41, 48, 43];
  const FLIGHT_CHORDS = [[69, 72, 76], [65, 69, 72], [67, 72, 76], [67, 71, 74]];
  const FLIGHT_TUNE = [
    { 0: 76, 3: 74, 6: 72, 8: 69, 12: 72, 14: 74 },
    { 0: 72, 3: 69, 6: 65, 8: 69, 10: 72, 12: 77 },
    { 0: 76, 3: 79, 6: 76, 8: 72, 12: 74, 14: 76 },
    { 0: 74, 4: 71, 8: 67, 10: 71, 12: 74, 14: 79 },
  ];
  // Station: Dm7, G7, Dm7, A7 in swung eighths (8 steps a bar).
  const BAR_BASS = [[38, 41, 45, 48], [43, 47, 50, 53], [38, 45, 41, 45], [45, 49, 52, 55]];
  const BAR_STABS = [[65, 72], [65, 71], [65, 72], [67, 73]];
  const BAR_TUNE = [
    { 0: 69, 3: 72, 4: 74, 6: 72 },
    { 0: 71, 2: 74, 5: 77, 6: 76 },
    { 0: 74, 3: 72, 4: 69, 6: 65 },
    { 0: 67, 2: 69, 4: 73, 6: 76 },
  ];

  let musicBus = null;
  let theme = null;
  let heat = 0;
  let step = 0;
  let nextTime = 0;
  let timer = 0;

  function chip(freq, at, dur, type, gain) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env);
    env.connect(musicBus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  function tick(at, dur, gain, highpass) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(musicBus);
    src.start(at, Math.random() * 0.3);
    src.stop(at + dur + 0.02);
  }

  function kick(at, gain) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(env);
    env.connect(musicBus);
    osc.start(at);
    osc.stop(at + 0.2);
  }

  function flightStep(n, at, len) {
    const bar = Math.floor(n / 16) % 4;
    const s = n % 16;
    // Bass: driving eighths, root and octave.
    if (s % 2 === 0) chip(midi(FLIGHT_ROOTS[bar] + (s % 4 === 2 ? 12 : 0)), at, len * 1.6, 'triangle', 0.09);
    // Melody: soft square.
    const note = FLIGHT_TUNE[bar][s];
    if (note) chip(midi(note), at, len * 2.6, 'square', 0.022);
    // Heat brings in the drums, then hats, then a racing arpeggio.
    if (s % 8 === 0) kick(at, 0.05 + heat * 0.05);
    if (heat > 0.25 && s % 8 === 4) tick(at, 0.1, 0.03 + heat * 0.02, 1500);
    if (heat > 0.45 && (s % 2 === 1 || heat > 0.8)) tick(at, 0.03, 0.012 + heat * 0.01, 6000);
    if (heat > 0.6) {
      const chord = FLIGHT_CHORDS[bar];
      chip(midi(chord[s % 3] + 12), at, len * 0.8, 'square', 0.01 + (heat - 0.6) * 0.02);
    }
  }

  function barStep(n, at, len) {
    const bar = Math.floor(n / 8) % 4;
    const s = n % 8;
    if (s % 2 === 0) chip(midi(BAR_BASS[bar][s / 2]), at, len * 1.8, 'triangle', 0.1);
    if (s === 1 || s === 5) {
      for (const note of BAR_STABS[bar]) chip(midi(note), at, 0.09, 'square', 0.012);
    }
    const note = BAR_TUNE[bar][s];
    if (note) chip(midi(note), at, len * 2.2, 'triangle', 0.05);
    if (s % 2 === 1) tick(at, 0.06, 0.008, 4000);   // brushes
  }

  function schedule() {
    if (!ctx || !theme || ctx.state !== 'running') return;
    if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.15) {
      let len;
      if (theme === 'flight') {
        const bpm = 100 + 72 * heat;
        len = 60 / bpm / 4;
        flightStep(step, nextTime, len);
      } else {
        const beat = 60 / 84;
        len = beat * (step % 2 === 0 ? 0.62 : 0.38);   // swung eighths
        barStep(step, nextTime, len);
      }
      nextTime += len;
      step += 1;
    }
  }

  // name: 'flight', 'station' or null for quiet. level: 0..1, how close the fire is.
  function music(name, level) {
    heat += ((level || 0) - heat) * 0.05;   // smooth, so the tempo glides
    if (name === theme) return;
    theme = name;
    step = 0;
    if (!ctx) return;
    if (!musicBus) {
      musicBus = ctx.createGain();
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 3200;
      musicBus.gain.value = 0.7;
      musicBus.connect(soft);
      soft.connect(master);
    }
    nextTime = ctx.currentTime + 0.08;
    if (!timer) timer = setInterval(schedule, 25);
  }

  // The station's tractor beam: a shimmering chord that rises and trembles.
  function beam() {
    if (!ctx) return;
    const start = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const trem = ctx.createOscillator();
      const tremGain = ctx.createGain();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.5, start);
      osc.frequency.exponentialRampToValueAtTime(f, start + 0.8);
      trem.frequency.value = 14 + i * 3;
      tremGain.gain.value = 0.025;
      trem.connect(tremGain);
      tremGain.connect(env.gain);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.04, start + 0.15 + i * 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      osc.connect(env);
      env.connect(master);
      osc.start(start);
      trem.start(start);
      osc.stop(start + 1.15);
      trem.stop(start + 1.15);
    });
    hiss({ dur: 0.9, gain: 0.05, from: 3000, to: 8000 });
  }

  // The station keeper's voice: a low, grumbling babble, a few syllables long.
  function grunt(syllables = 4) {
    if (!ctx) return;
    let at = ctx.currentTime + 0.02;
    for (let i = 0; i < syllables; i++) {
      const dur = 0.07 + Math.random() * 0.07;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      const f = 85 + Math.random() * 60;
      osc.frequency.setValueAtTime(f, at);
      osc.frequency.exponentialRampToValueAtTime(f * (0.75 + Math.random() * 0.2), at + dur);
      filter.type = 'lowpass';
      filter.frequency.value = 420 + Math.random() * 300;
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(0.12, at + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(filter);
      filter.connect(env);
      env.connect(master);
      osc.start(at);
      osc.stop(at + dur + 0.02);
      at += dur + 0.025;
    }
  }

  return { unlock, launch, land, settle, mote, perfect, crumble, crack, lose, toggle, isMuted, sleep, music, grunt, beam };
})();
