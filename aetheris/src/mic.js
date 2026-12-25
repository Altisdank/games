// The optional microphone: talk out loud in the maze and the things in the dark hear you, farther the louder.
// Off by default. getUserMedia is called only after the player clicks "Turn on". Only the live loudness
// (RMS, dB) is read from an analyser each frame: no recorder, nothing stored, nothing sent over the network.
// The tracks are stopped when it is turned off, when the page is hidden for good, and on pagehide.
//
// Room noise: two quiet seconds are measured first; the bar is that floor plus a margin (Sensitivity).
// The game's own sound leaking from speakers raises the bar while the game is loud (audio.outLevel()).
import { tr, onLang } from './i18n.js';
import { panel as makePanel } from './panel.js';

const $ = (id) => document.getElementById(id);
const SENS_KEY = 'aetheris-mic-sens';

export class Mic {
  constructor(audio) {
    this.audio = audio; this.state = 'off'; this.db = -100; this.floor = -60; this.voice = 0; this.level = 0; this.thr = -48;
    this.sens = 14;   // 1..25: higher = quieter speech is heard (margin = 31 - sens dB over the room)
    try { const s = +localStorage.getItem(SENS_KEY); if (s >= 1 && s <= 25) this.sens = s; } catch (e) { /* storage blocked */ }
    this.onChange = null; this.wanted = true; this.leak = -100;
    addEventListener('pagehide', () => this.stop());
    document.addEventListener('visibilitychange', () => this.gate());
  }
  get on() { return this.state === 'on' || this.state === 'calibrating'; }
  get margin() { return 31 - this.sens; }

  async start() {
    if (this.on || this.state === 'asking') return;
    if (!navigator.mediaDevices?.getUserMedia) { this.set('unsupported'); return; }
    this.audio.start();
    this.set('asking');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }, video: false }); }
    catch (e) { this.set(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'error'); return; }
    if (this.state !== 'asking') { stream.getTracks().forEach((t) => t.stop()); return; }   // turned off while asking
    const ctx = this.audio.ctx;
    if (!ctx) { stream.getTracks().forEach((t) => t.stop()); this.set('error'); return; }
    this.stream = stream;
    try {
      this.src = ctx.createMediaStreamSource(stream);   // a browser may refuse, e.g. when the sample rates differ
      this.an = ctx.createAnalyser(); this.an.fftSize = 1024; this.buf = new Float32Array(1024);
      this.src.connect(this.an);   // never to the speakers
    } catch (e) { this.stop(); this.set('refused'); return; }
    for (const t of stream.getAudioTracks()) t.addEventListener('ended', () => this.stop());
    this.cal = []; this.calT = 2; this.set('calibrating');
  }
  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    try { this.src?.disconnect(); } catch (e) { /* already gone */ }
    this.stream = this.src = this.an = null; this.voice = 0; this.level = 0; this.db = -100;
    if (this.state !== 'off') this.set('off');
  }
  // Muted while nothing listens: hidden tab, or outside the maze (main.js says so through frame()). Never while the
  // room is being measured, or the bar would be set from silence.
  gate() {
    const on = this.state !== 'on' || (this.wanted && !document.hidden);
    if (this.stream) for (const t of this.stream.getAudioTracks()) if (t.enabled !== on) t.enabled = on;
  }
  recalibrate() { if (this.an) { this.cal = []; this.calT = 2; this.set('calibrating'); } }
  setSens(s) { this.sens = Math.max(1, Math.min(25, Math.round(s))); try { localStorage.setItem(SENS_KEY, this.sens); } catch (e) { /* storage blocked */ } }
  set(s) { this.state = s; this.onChange && this.onChange(this); }

  // Each frame: returns the voice level 0..1 (0 below the bar). Also fills level (0..1 for the meter) and thr.
  update(dt) {
    if (!this.an) { this.voice = 0; return 0; }
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    this.db = 10 * Math.log10(s / this.buf.length + 1e-10);
    if (this.state === 'calibrating') {
      this.cal.push(this.db);
      if ((this.calT -= dt) <= 0) {
        const sorted = this.cal.sort((a, b) => a - b);
        this.floor = Math.max(-80, Math.min(-30, sorted[Math.floor(sorted.length * 0.8)] ?? -60));   // most of the room, not its peaks
        this.set('on');
      }
    }
    // What of the game the mic may still hear after echo cancelling. The peak is held: the room answers late.
    this.leak = Math.max(this.audio.outLevel(), this.leak - 30 * dt);
    this.thr = Math.max(this.floor + this.margin, this.leak - 22);
    this.level = Math.max(0, Math.min(1, (this.db + 80) / 70));
    const over = this.state === 'on' ? this.db - this.thr : -1;
    const want = over > 0 ? Math.min(1, 0.08 + over / 30) : 0;   // just over the bar: a few metres; shouting: far
    this.voice = want >= this.voice ? want : Math.max(want, this.voice - dt * 2.5);
    return this.voice;
  }
  statusText() {
    switch (this.state) {
      case 'asking': return tr('Väntar på att du tillåter mikrofonen i webbläsaren …', 'Waiting for you to allow the microphone in the browser …');
      case 'calibrating': return tr('Var tyst i två sekunder: jag mäter rummet …', 'Stay quiet for two seconds: measuring the room …');
      case 'on': return tr('På. Tala för att se mätaren. Över strecket hörs du.', 'On. Speak to see the meter. Above the line, you are heard.');
      case 'denied': return tr('Mikrofonen är blockerad. Spelet fungerar lika bra utan.', 'The microphone was blocked. The game works just as well without it.');
      case 'unsupported': return tr('Den här webbläsaren kan inte använda mikrofonen.', 'This browser has no microphone to offer the game.');
      case 'error': return tr('Ingen mikrofon hittades. Spelet fungerar lika bra utan.', 'No microphone was found. The game works just as well without it.');
      case 'refused': return tr('Mikrofonen gick inte att koppla till spelet. Den är av igen.', 'The microphone could not be connected to the game. It is off again.');
      default: return tr('Av. Inget lyssnar.', 'Off. Nothing is listening.');
    }
  }
}

// The panel, the lobby button and the HUD button. openPanel(): from either button.
export function initMicUI(mic, { onOpen } = {}) {
  const dlg = makePanel($('micpanel'), { first: $('mic-done'), onOpen: () => { refresh(); onOpen && onOpen(); } }), sens = $('mic-sens');
  const { open, close } = dlg;
  const label = () => (mic.on ? tr('Mikrofon på', 'Mic on') : tr('Mikrofon av', 'Mic off'));
  const refresh = () => {
    const had = document.activeElement;
    $('mic-status').textContent = mic.statusText();
    $('mic-on').style.display = mic.on || mic.state === 'asking' ? 'none' : '';
    $('mic-off').style.display = mic.on || mic.state === 'asking' ? '' : 'none';
    $('mic-cal').style.display = mic.state === 'on' ? '' : 'none';
    for (const b of document.querySelectorAll('.micbtn')) { b.textContent = label(); b.classList.toggle('on', mic.on); b.setAttribute('aria-pressed', mic.on ? 'true' : 'false'); }
    $('micbtn-lobby').textContent = mic.on ? tr('Mikrofon: på', 'Microphone: on') : tr('Mikrofon: av (valfritt)', 'Microphone: off (optional)');
    if (dlg.shown && had?.style.display === 'none') $('mic-done').focus();   // the button just used is gone: keep the keyboard here
  };
  mic.onChange = refresh;
  sens.value = mic.sens;
  sens.addEventListener('input', () => mic.setSens(+sens.value));
  $('micbtn-lobby').addEventListener('click', open);
  for (const b of document.querySelectorAll('.micbtn')) b.addEventListener('click', (e) => { e.stopPropagation(); open(); });
  $('mic-on').addEventListener('click', () => mic.start());
  $('mic-off').addEventListener('click', () => mic.stop());
  $('mic-cal').addEventListener('click', () => mic.recalibrate());
  $('mic-done').addEventListener('click', close);
  onLang(refresh); refresh();
  // Each frame: the meter in the panel and the level stripe on the HUD button. wanted: the game is listening (the maze).
  let idle = false;
  return {
    open, close, refresh, get shown() { return dlg.shown; },
    frame(wanted = true) {
      mic.wanted = wanted || dlg.shown; mic.gate();
      if (idle && !mic.on) return;   // off: nothing on the page changes
      idle = !mic.on;
      const lvl = mic.on ? mic.level : 0, heard = mic.voice > 0;
      $('mic-level').style.width = (lvl * 100).toFixed(1) + '%';
      $('mic-level').classList.toggle('heard', heard);
      $('mic-thr').style.left = (Math.max(0, Math.min(1, (mic.thr + 80) / 70)) * 100).toFixed(1) + '%';
      $('mic-thr').style.display = mic.state === 'on' ? '' : 'none';
      for (const b of document.querySelectorAll('.micbtn')) { b.style.setProperty('--lvl', lvl.toFixed(3)); b.classList.toggle('heard', heard); }
    },
  };
}
