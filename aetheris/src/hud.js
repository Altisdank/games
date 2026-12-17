// DOM HUD + the two radio voices.
import * as THREE from 'three';
import { tr } from './i18n.js';
const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

export const SPEAKERS = {
  VESPER: { sv: 'Vesper på Perch-9', en: 'Vesper at Perch-9', color: '#e7b77a' },
  LAMPLIGHTER: { sv: 'Okänd röst, 4,1 kHz', en: 'Unknown voice, 4.1 kHz', color: '#9fb7ad' },
};

// Story beats. Each fires once when its condition first becomes true. [speaker, Swedish, English]
export const RADIO_SCRIPT = {
  wake: [['VESPER', 'Termikvindarna stiger … där är du. Fyrtio vintrar i dvala, och frosten tycker fortfarande om dig.', 'Thermals rising … there you are. Forty winters asleep and the frost still likes you.'], ['VESPER', 'Tre knappar på panelen. Från vänster till höger. Väck henne varsamt.', 'Three switches on the dash. Left to right. Wake her gently.']],
  ignite: [['VESPER', 'Svävmotorn sjunger. Porten är öppen, flygare. Kanjonen har väntat på dig.', 'Hover-drive is singing. The door is open, Drifter. The canyon has been waiting for you.']],
  launch: [['VESPER', 'Titta upp. Där är Stilla havet, det som finns kvar av det. Stirra inte, flyg.', 'Look up. That is the Pacific, what is left of it. Don\'t stare. Fly.']],
  gate: [['VESPER', 'Resonansportar. Flyg igenom dem så börjar farkosten sjunga. Vi kallar det flöde. Spara det tills vägen öppnar sig.', 'Resonance gates. Thread them and the skiff starts to sing. We call that Flow. Spend it when the road opens.']],
  crystal: [['VESPER', 'Klyvningsglas i vägen. Din ljudkanon vinner den diskussionen.', 'Sunder-glass on the path. Your Sonic Cannon will win that argument.']],
  salt: [['VESPER', 'Spegelslätten. Gammal havsbotten. Var försiktig, här ute ser upp och ner likadana ut.', 'The Mirror Flats. Old seabed. Careful, up and down look the same out here.']],
  descent: [['LAMPLIGHTER', '… svara henne inte. Stäng av ditt oljud. Mörkret där nere lyssnar.', '… don\'t answer her. Kill your noise. The dark below is listening.'], ['VESPER', 'Signalen tunnas ut. Graven dricker radio. Använd skannern, ljud ser det som ljus inte ser.', 'Signal is thinning. The trench drinks radio. Use the scanner. Sound sees what light can\'t.']],
  trench: [['LAMPLIGHTER', 'De har inga ögon här nere. De har tålamod. Håll nålen låg.', 'They don\'t have eyes down here. They have patience. Keep the needle low.']],
  stall: [['VESPER', 'Magnetdimma, motorn är död. Härifrån går du. Ta facklan.', 'EM fog, the drive is dead. On foot from here. Take the torch.'], ['LAMPLIGHTER', 'Eld går bra. Eld är tyst.', 'Fire is fine. Fire is quiet.']],
  fissure: [['LAMPLIGHTER', 'Vägen finns kvar. Den har bara glömt hur man syns. Fråga den med ljud.', 'The road is still there. It just forgot how to be seen. Ask it with sound.']],
  relic: [['VESPER', 'Där är den. Ankarskärvan, den första nyckeln till kärnankaret. Ta hem den och …', 'That\'s it. The Anchor Shard, first key to the Core Anchor. Bring it home and …'], ['LAMPLIGHTER', 'Fråga henne vilket år hon tror att det är, flygare.', 'Ask her what year she thinks it is, Drifter.'], ['VESPER', 'Golvet bakom ljuset har öppnat sig. Det är enda vägen ut. Följ markören ner.', 'The floor behind the light has opened. It is the only way out. Follow the marker down.']],
  hollow: [['VESPER', 'Du är under staden. Håll in repet och svinga över. Jag ser krokar ovanför dig.', 'You are under the city. Hold the rope and swing across. I see hooks above you.']],
  entrance: [['LAMPLIGHTER', 'Stanna. Lyssna. Något här nere andas.', 'Stop. Listen. Something down here is breathing.']],
  maze: [['LAMPLIGHTER', 'Två sorter här nere. De med ögon ser eld. De utan hör fötter.', 'Two kinds down here. The ones with eyes see fire. The ones without hear feet.'], ['LAMPLIGHTER', 'Ljus syns. Ljud hörs. En sten kan prata åt dig.', 'Light is seen. Noise is heard. A stone can talk for you.']],
  climb: [['VESPER', 'Du klarade det. Luften rör sig. Klättra: fäst repet högt och hala dig upp.', 'You made it. The air is moving. Climb: catch a hook high up and reel yourself in.']],
  sky: [['VESPER', 'Öppen himmel! Skärvan har väckt något i din svävare. Kalla på den.', 'Open sky! The shard has woken something in your skiff. Call it.']],
  flight: [['VESPER', 'Hon kan lyfta nu, på riktigt. Flyg upp till kärnankaret och sätt skärvan på plats.', 'She can truly fly now. Take her up to the Core Anchor and set the shard home.']],
};

export class Hud {
  constructor(audio) {
    this.audio = audio; this.queue = []; this.radioT = 0; this.fired = new Set(); this.promptText = '';
  }
  say(key) {
    if (this.fired.has(key) || !RADIO_SCRIPT[key]) return;
    this.fired.add(key); this.queue = [...RADIO_SCRIPT[key]];
    this.radioT = Math.min(this.radioT, 1.6);
  }
  // A single extra line (hints); never cuts off a story beat.
  radio(who, sv, en) { this.queue.push([who, sv, en]); this.radioT = Math.min(this.radioT, 1); }
  // Diamond on the goal with its distance; an arrow on the screen edge when it is out of view.
  mark(id, pos, camera) {
    const e = $(id);
    if (!pos) { e.style.display = 'none'; return; }
    const behind = v.copy(pos).applyMatrix4(camera.matrixWorldInverse).z > 0;
    const dist = camera.position.distanceTo(pos);
    v.copy(pos).project(camera);
    let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
    const off = behind || Math.abs(x) > 0.86 || Math.abs(y) > 0.8;
    if (off) { if (Math.abs(x) + Math.abs(y) < 1e-3) y = -1; const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.74); x /= k; y /= k; }
    e.style.display = 'block';
    e.style.left = ((x + 1) * 50).toFixed(2) + '%'; e.style.top = ((1 - y) * 50).toFixed(2) + '%';
    e.classList.toggle('off', off);
    e.firstElementChild.style.transform = off ? `rotate(${Math.atan2(x * innerWidth, y * innerHeight)}rad)` : '';
    e.lastElementChild.textContent = Math.round(dist) + ' m';
  }
  warn(t) { if (t !== this.warnText) { this.warnText = t; $('warn').textContent = t; $('warn').classList.toggle('show', !!t); } }
  // The state mark (art.md 9): closed eye = hidden, half open with sound arcs = heard, wide open = seen.
  threat(v01, on, seen = false) {
    const e = $('threat');
    e.style.display = on ? 'flex' : 'none';
    $('threat-fill').style.width = (v01 * 100).toFixed(1) + '%';
    if (!on) return;
    if (!this.eye) {
      e.insertAdjacentHTML('afterbegin', `<svg viewBox="-32 -20 64 40" aria-hidden="true"><path class="lid" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
        <path class="low" d="M-26 0 Q0 14 26 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
        <circle class="pupil" r="6" fill="currentColor"/><g class="arcs" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <path d="M-36 -8 Q-41 0 -36 8"/><path d="M36 -8 Q41 0 36 8"/><path d="M-43 -12 Q-50 0 -43 12"/><path d="M43 -12 Q50 0 43 12"/></g></svg>`);
      this.eye = { lid: e.querySelector('.lid'), pupil: e.querySelector('.pupil'), arcs: e.querySelector('.arcs') };
    }
    const state = seen ? 'seen' : v01 > 0.3 ? 'heard' : 'hidden';   // a Blind on your trail is Heard, never Seen
    const open = state === 'seen' ? 16 : state === 'heard' ? 4 + v01 * 6 : -6;
    const key = state + Math.round(open);
    if (key === this.eyeKey) return;
    this.eyeKey = key; e.dataset.state = state;
    this.eye.lid.setAttribute('d', `M-26 0 Q0 ${-open * 1.6} 26 0`);
    this.eye.pupil.setAttribute('r', state === 'seen' ? 8 : 5); this.eye.pupil.style.opacity = state === 'hidden' ? 0 : 1;
    this.eye.pupil.setAttribute('cy', state === 'seen' ? -3 : 0);
    this.eye.arcs.style.opacity = state === 'heard' ? 1 : 0;
    e.querySelector('label').textContent = state === 'seen' ? tr('Sedd', 'Seen') : state === 'heard' ? tr('Hörd', 'Heard') : tr('Gömd', 'Hidden');
  }
  // Tunnel vision: radii in % of screen height (null hides it).
  tunnel(clear, black) {
    const e = $('tunnel'), key = clear == null ? '' : `${clear.toFixed(1)}/${black.toFixed(1)}`;
    if (key === this.tunnelKey) return;
    this.tunnelKey = key; e.style.display = key ? 'block' : 'none';
    if (key) { e.style.setProperty('--clear', clear.toFixed(1) + 'vh'); e.style.setProperty('--black', black.toFixed(1) + 'vh'); }
  }
  prompt(t) { if (t !== this.promptText) { this.promptText = t; $('prompt').innerHTML = t; $('prompt').style.opacity = t ? 1 : 0; } }
  toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
  objective(t) { if (t !== this.objectiveText) { this.objectiveText = t; $('objective').textContent = t; } }

  update(dt, s) {
    // radio queue
    this.radioT -= dt;
    if (this.radioT <= 0) {
      const next = this.queue.shift();
      if (next) {
        const [who, sv, en] = next, sp = SPEAKERS[who], text = tr(sv, en);
        $('radio').classList.add('show'); $('radio').style.color = sp.color;
        $('radio-who').textContent = tr(sp.sv, sp.en); $('radio-text').textContent = text;
        this.audio.voice(who, text.length); this.radioT = 2.2 + text.length * 0.055;
      } else if (this.radioT < -0.5) $('radio').classList.remove('show');
    }
    $('speed').textContent = Math.round(s.speed * 3.6);
    $('flow-fill').style.width = (s.flow * 100).toFixed(1) + '%';
    $('flow').classList.toggle('boost', s.boost > 0.3);
    $('noise-fill').style.width = (s.noise * 100).toFixed(1) + '%';
    $('noise').style.opacity = s.abyss > 0.3 ? 1 : 0;
    $('noise').classList.toggle('loud', s.noise > 0.6);
    $('cd-scan').style.transform = `scaleX(${1 - s.scanCd})`;
    $('cd-sonic').style.transform = `scaleX(${1 - s.sonicCd})`;
    $('frost').style.opacity = s.frost;
    $('vitals').style.opacity = s.phase === 'foot' ? 0.25 : 1;
    $('room').textContent = s.room || '';
    $('stats').textContent = s.stats;
  }
}
