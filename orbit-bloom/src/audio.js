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

  return { unlock, launch, land, settle, mote, lose, toggle, isMuted, sleep };
})();
