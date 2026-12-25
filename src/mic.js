// The optional microphone: talk out loud in the maze and the things in the dark hear you, farther the louder.
// Off by default. getUserMedia is called only after the player clicks "Turn on". Only the live loudness
// (RMS, dB) is read from an analyser each frame: no recorder, nothing stored, nothing sent over the network.
// The tracks are stopped when it is turned off, when the page is hidden for good, and on pagehide.
//
// Room noise: two quiet seconds are measured first; the bar is that floor plus a margin (Sensitivity).
// The game's own sound leaking from speakers raises the bar while the game is loud (audio.outLevel()).
import { tr } from './i18n.js';

const $ = (id) => document.getElementById(id);
const SENS_KEY = 'aetheris-mic-sens';

export class Mic {
  constructor(audio) {
    this.audio = audio; this.state = 'off'; this.db = -100; this.floor = -60; this.voice = 0; this.level = 0; this.thr = -48;
    this.sens = 14;   // 1..25: higher = quieter speech is heard (margin = 31 - sens dB over the room)
    try { const s = +localStorage.getItem(SENS_KEY); if (s >= 1 && s <= 25) this.sens = s; } catch (e) { /* storage blocked */ }
    this.onChange = null;
    addEventListener('pagehide', () => this.stop());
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
    this.src = ctx.createMediaStreamSource(stream);
    this.an = ctx.createAnalyser(); this.an.fftSize = 1024; this.buf = new Float32Array(1024);
    this.src.connect(this.an);   // never to the speakers
    for (const t of stream.getAudioTracks()) t.addEventListener('ended', () => this.stop());
    this.cal = []; this.calT = 2; this.set('calibrating');
  }
  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    try { this.src?.disconnect(); } catch (e) { /* already gone */ }
    this.stream = this.src = this.an = null; this.voice = 0; this.level = 0; this.db = -100;
    if (this.state !== 'off') this.set('off');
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
    const leak = this.audio.outLevel() - 22;   // what of the game the mic may still hear after echo cancelling
    this.thr = Math.max(this.floor + this.margin, leak);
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
      case 'denied': return tr('Mikrofonen blev nekad. Spelet fungerar lika bra utan.', 'The microphone was blocked. The game works just as well without it.');
      case 'unsupported': return tr('Den här webbläsaren har ingen mikrofon att ge spelet.', 'This browser has no microphone to offer the game.');
      case 'error': return tr('Ingen mikrofon hittades. Spelet fungerar lika bra utan.', 'No microphone was found. The game works just as well without it.');
      default: return tr('Av. Inget lyssnar.', 'Off. Nothing is listening.');
    }
  }
}

// The panel, the lobby button and the HUD button. openPanel(): from either button.
export function initMicUI(mic, { onOpen } = {}) {
  const panel = $('micpanel'), sens = $('mic-sens');
  const label = () => (mic.on ? tr('Mikrofon på', 'Mic on') : tr('Mikrofon av', 'Mic off'));
  const refresh = () => {
    $('mic-status').textContent = mic.statusText();
    $('mic-on').style.display = mic.on || mic.state === 'asking' ? 'none' : '';
    $('mic-off').style.display = mic.on ? '' : 'none';
    $('mic-cal').style.display = mic.state === 'on' ? '' : 'none';
    for (const b of document.querySelectorAll('.micbtn')) { b.textContent = label(); b.classList.toggle('on', mic.on); b.setAttribute('aria-pressed', mic.on ? 'true' : 'false'); }
    $('micbtn-lobby').textContent = mic.on ? tr('Mikrofon: på', 'Microphone: on') : tr('Mikrofon: av (valfritt)', 'Microphone: off (optional)');
  };
  mic.onChange = refresh;
  sens.value = mic.sens;
  sens.addEventListener('input', () => mic.setSens(+sens.value));
  const open = () => { panel.classList.add('show'); refresh(); onOpen && onOpen(); $('mic-done').focus(); };
  const close = () => panel.classList.remove('show');
  $('micbtn-lobby').addEventListener('click', open);
  for (const b of document.querySelectorAll('.micbtn')) b.addEventListener('click', (e) => { e.stopPropagation(); open(); });
  $('mic-on').addEventListener('click', () => mic.start());
  $('mic-off').addEventListener('click', () => mic.stop());
  $('mic-cal').addEventListener('click', () => mic.recalibrate());
  $('mic-done').addEventListener('click', close);
  // While the panel is up it takes every key, wherever the focus is: the game behind it must not start again.
  addEventListener('keydown', (e) => { if (!panel.classList.contains('show')) return; e.stopPropagation(); if (e.code === 'Escape') close(); }, true);
  refresh();
  // Each frame: the meter in the panel and the level stripe on the HUD button.
  return {
    open, close, refresh, get shown() { return panel.classList.contains('show'); },
    frame() {
      const lvl = mic.on ? mic.level : 0, heard = mic.voice > 0;
      $('mic-level').style.width = (lvl * 100).toFixed(1) + '%';
      $('mic-level').classList.toggle('heard', heard);
      $('mic-thr').style.left = (Math.max(0, Math.min(1, (mic.thr + 80) / 70)) * 100).toFixed(1) + '%';
      $('mic-thr').style.display = mic.state === 'on' ? '' : 'none';
      for (const b of document.querySelectorAll('.micbtn')) { b.style.setProperty('--lvl', lvl.toFixed(3)); b.classList.toggle('heard', heard); }
    },
  };
}
