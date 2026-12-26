// DOM HUD + the two radio voices.
import * as THREE from 'three';
import { tr, getLang } from './i18n.js';
import { settings } from './settings.js';
const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

export const SPEAKERS = {
  VESPER: { sv: 'Vesper på Perch-9', en: 'Vesper at Perch-9', color: '#e7b77a' },
  LAMPLIGHTER: { sv: 'Okänd röst, 4,1 kHz', en: 'Unknown voice, 4.1 kHz', color: '#9fb7ad' },
};

// Vesper's clock stopped the winter the player fell asleep: she never speaks of the years since. The ending says it.
// Story beats. Each fires once when its condition first becomes true. [speaker, Swedish, English]
export const RADIO_SCRIPT = {
  wake: [['VESPER', 'Nu stiger vindarna … där är du ju. En enda natts sömn, och frosten har redan fått fäste.', 'Thermals rising … there you are. One night asleep, and the frost already likes you.'], ['VESPER', 'Tre spakar på panelen, från vänster till höger. Väck svävaren försiktigt.', 'Three switches on the dash. Left to right. Wake her gently.']],
  ignite: [['VESPER', 'Svävmotorn sjunger. Porten är öppen, flygare. Kanjonen har väntat på dig.', 'Hover-drive is singing. The door is open, Drifter. The canyon has been waiting for you.']],
  launch: [['VESPER', 'Titta upp. Där har du Stilla havet, eller det som är kvar av det. Stirra inte. Flyg.', 'Look up. That is the Pacific, what is left of it. Don\'t stare. Fly.']],
  gate: [['VESPER', 'Resonansportar. Flyg igenom dem så börjar svävaren sjunga. Vi kallar det flöde. Spara det tills vägen är fri.', 'Resonance gates. Thread them and the skiff starts to sing. We call that Flow. Spend it when the road opens.']],
  crystal: [['VESPER', 'Klyvningsglas i vägen. Skjut sönder det med ljudkanonen.', 'Sunder-glass on the path. Your Sonic Cannon will win that argument.']],
  salt: [['VESPER', 'Spegelslätten, en gammal havsbotten. Var försiktig, här ute ser upp och ner likadant ut.', 'The Mirror Flats. Old seabed. Careful, up and down look the same out here.']],
  // the scanner first: at full speed the trench cuts off whatever comes second. Nothing in the trench listens yet,
  // so the unknown voice tells what waits farther down and asks for no silence here.
  descent: [['VESPER', 'Signalen blir svagare. Radion når knappt ner hit. Använd skannern, med ljud ser du det som ljuset missar.', 'Signal is thinning. The trench drinks radio. Use the scanner. Sound sees what light can\'t.'], ['LAMPLIGHTER', '… svara henne inte. Längre ner lyssnar mörkret.', '… don\'t answer her. Farther down, the dark listens.']],
  trench: [['LAMPLIGHTER', 'De flesta här nere har inga ögon. Men de har tålamod. De väntar under staden.', 'Most of them have no eyes down here. They have patience. They wait under the city.']],
  stall: [['VESPER', 'Magnetdimma, motorn är död. Härifrån får du gå. Ta facklan.', 'EM fog, the drive is dead. On foot from here. Take the torch.'], ['LAMPLIGHTER', 'Eld är tyst. Men den syns.', 'Fire is quiet. But it can be seen.']],
  fissure: [['LAMPLIGHTER', 'Vägen finns kvar, den syns bara inte. Skicka ut ett ljud, så svarar den.', 'The road is still there. It just forgot how to be seen. Ask it with sound.']],
  relic: [['VESPER', 'Där är den. Ankarskärvan, biten som fattas i kärnankaret. Ta med den hem, så …', 'That\'s it. The Anchor Shard, the piece the Core Anchor is missing. Bring it home and …'], ['LAMPLIGHTER', 'Fråga henne vilket år hon tror att det är, flygare.', 'Ask her what year she thinks it is, Drifter.']],
  hollow: [['VESPER', 'Du är under staden. Håll i repet och svinga dig över. Det sitter krokar ovanför dig.', 'You are under the city. Hold the rope and swing across. I see hooks above you.']],
  entrance: [['LAMPLIGHTER', 'Stanna. Lyssna. Något här nere andas.', 'Stop. Listen. Something down here is breathing.']],
  maze: [['LAMPLIGHTER', 'Det finns två sorter här nere. De som har ögon ser din eld. De andra hör dina steg.', 'Two kinds down here. The ones with eyes see fire. The ones without hear feet.'], ['LAMPLIGHTER', 'Ljus syns. Ljud hörs. Kasta en sten, så går de dit i stället.', 'Light is seen. Noise is heard. A stone can talk for you.']],
  climb: [['VESPER', 'Du klarade det. Här kommer det frisk luft. Fäst repet högt upp och hala dig uppåt.', 'You made it. The air is moving. Climb: catch a hook high up and reel yourself in.']],
  sky: [['VESPER', 'Öppen himmel! Skärvan har väckt något i din svävare. Kalla på den.', 'Open sky! The shard has woken something in your skiff. Call it.']],
  flight: [['VESPER', 'Nu kan den flyga på riktigt. Flyg upp till kärnankaret och sätt skärvan på plats.', 'She can truly fly now. Take her up to the Core Anchor and set the shard home.']],
};
// A new beat drops what is still waiting, or the voices would lag behind the flight. Except these: [goes first, says what
// is left of] so that 'Stop. Listen.' comes in time and the maze rules (and the question about the year) are still said.
const KEEP = { entrance: 'maze', hollow: 'relic' };
const STORY = new Set(Object.values(RADIO_SCRIPT).flat());

// Writes a text only when it changed: setting the same text again still costs the browser a new layout.
export function setText(e, t) { if (e.shownText !== t) { e.shownText = t; e.textContent = t; } }

export class Hud {
  constructor(audio) {
    $('toast').addEventListener('animationend', (e) => e.target.classList.remove('show'));   // read: its place in the column is free
    this.audio = audio; this.queue = []; this.radioT = 0; this.fired = new Set(); this.promptText = ''; this.cues = {}; this.restT = 0;
  }
  say(key) {
    if (this.fired.has(key) || !RADIO_SCRIPT[key]) return;
    this.fired.add(key);
    const waiting = (k) => this.queue.filter((l) => RADIO_SCRIPT[k]?.includes(l));
    this.queue = [...(key === 'maze' ? waiting('entrance') : []), ...RADIO_SCRIPT[key], ...waiting(KEEP[key])];
    this.radioT = Math.min(this.radioT, 1.6);
  }
  // A single extra line (hints); never cuts off a story beat.
  // how: { secs: how long it stands, as: [Swedish, English] another name for who speaks }.
  radio(who, sv, en, how) { this.queue.push([who, sv, en, how]); }
  // A new try: the box goes, and hints given before it with it. Story lines not yet said are kept. Nobody speaks for `secs` seconds.
  radioClear(secs = 0) {
    this.queue = [...(this.radioT > 0 ? [this.line] : []), ...this.queue].filter((l) => STORY.has(l));   // one cut off in the middle is said again
    this.radioT = 0; this.restT = secs; $('radio').classList.remove('show');
  }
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
    setText(e.lastElementChild, Math.round(dist) + ' m');
  }
  // close: one of them is at your face. Unless the caller says, every warning counts as that. On a touch screen the
  // lesson then stands under the warning, off the lower half of the picture, where the open mouth is (style.css).
  warn(t, close = true) {
    if (t !== this.warnText) { this.warnText = t; setText($('warn'), t); $('warn').classList.toggle('show', !!t); }
    if ((close = !!t && !!close) !== this.warnClose) { this.warnClose = close; $('warn').classList.toggle('close', close); }
  }
  // The state mark (art.md 9): closed eye = hidden, a slit = one is near but has not noticed you,
  // half open with sound arcs = heard, wide open = seen.
  threat(v01, on, seen = false, heard = false) {
    const e = $('threat');
    e.style.display = on ? 'flex' : 'none';
    if (!on) return;
    if (!this.eye) {
      e.insertAdjacentHTML('afterbegin', `<svg viewBox="-32 -20 64 40" aria-hidden="true"><path class="lid" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
        <path class="low" d="M-26 0 Q0 14 26 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
        <circle class="pupil" r="6" fill="currentColor"/><g class="arcs" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <path d="M-36 -8 Q-41 0 -36 8"/><path d="M36 -8 Q41 0 36 8"/><path d="M-43 -12 Q-50 0 -43 12"/><path d="M43 -12 Q50 0 43 12"/></g></svg>`);
      this.eye = { lid: e.querySelector('.lid'), pupil: e.querySelector('.pupil'), arcs: e.querySelector('.arcs') };
    }
    const state = seen ? 'seen' : heard ? 'heard' : v01 > 0.3 ? 'near' : 'hidden';   // a Blind on your trail is Heard, never Seen
    const open = state === 'seen' ? 16 : state === 'heard' ? 4 + v01 * 6 : state === 'near' ? 3 : -6;
    const key = state + Math.round(open) + getLang();
    if (key === this.eyeKey) return;
    this.eyeKey = key; e.dataset.state = state;
    this.eye.lid.setAttribute('d', `M-26 0 Q0 ${-open * 1.6} 26 0`);
    this.eye.pupil.setAttribute('r', state === 'seen' ? 8 : 5); this.eye.pupil.style.opacity = state === 'hidden' ? 0 : 1;
    this.eye.pupil.setAttribute('cy', state === 'seen' ? -3 : 0);
    this.eye.arcs.style.opacity = state === 'heard' ? 1 : 0;
    e.querySelector('label').textContent = state === 'seen' ? tr('Sedd', 'Seen') : state === 'heard' ? tr('Hörd', 'Heard') : state === 'near' ? tr('Nära', 'Near') : tr('Gömd', 'Hidden');
  }
  // Tunnel vision: radii in % of screen height (null hides it).
  tunnel(clear, black) {
    const e = $('tunnel'), key = clear == null ? '' : `${clear.toFixed(1)}/${black.toFixed(1)}`;
    if (key === this.tunnelKey) return;
    this.tunnelKey = key; e.style.display = key ? 'block' : 'none';
    if (key) { e.style.setProperty('--clear', clear.toFixed(1) + 'vh'); e.style.setProperty('--black', black.toFixed(1) + 'vh'); }
  }
  // big: in the middle of the picture, for what is right in front of you (pick up).
  prompt(t, big = false) {
    if (t === this.promptText) return;
    this.promptText = t; const e = $('prompt');
    e.style.opacity = t ? 1 : 0; e.classList.toggle('show', !!t);
    if (t) { e.innerHTML = t; e.classList.toggle('big', !!big); }
  }
  // A sound in words, at the side it comes from: 'left' | 'right' | 'behind' | 'ahead'. Only if the player asked for it.
  caption(text, side = 'ahead') {
    if (!settings.captions || document.body.classList.contains('hush')) return;
    const id = side === 'left' || side === 'right' ? 'cap-' + side : 'cap-mid', e = $(id);
    setText(e, side === 'left' ? '← ' + text : side === 'right' ? text + ' →' : side === 'behind' ? text + tr(', bakom dig', ', behind you') : text);
    e.classList.add('show'); this.cues[id] = 2; $('caps').classList.add('on');
  }
  // secs: a long line asks for more time.
  toast(t, secs = 4.5) { const e = $('toast'); e.textContent = t; e.style.animationDuration = secs + 's'; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
  toastClear() { $('toast').classList.remove('show'); }
  objective(t) { if (t !== this.objectiveText) { this.objectiveText = t; setText($('objective'), t); } }

  update(dt, s) {
    // radio queue
    const hush = document.body.classList.contains('hush');   // nobody reads while a scare has the picture: the voices wait
    const wait = !!this.warnText || this.restT > 0;   // beside a warning, or a verdict, no new voice begins. One that speaks already ends as usual
    this.restT -= dt;
    if (!hush) this.radioT -= dt;
    if (!hush && this.radioT <= 0) {
      const next = wait ? null : this.queue.shift();
      if (next) {
        this.line = next; const [who, sv, en, how = {}] = next, sp = SPEAKERS[who], text = tr(sv, en);
        $('radio').classList.add('show'); $('radio').style.color = sp.color;
        setText($('radio-who'), tr(...(how.as || [sp.sv, sp.en]))); setText($('radio-text'), text);
        this.audio.voice(who, text.length); this.radioT = how.secs || 2.2 + text.length * 0.055;
      } else if (this.radioT < -0.5) $('radio').classList.remove('show');
    }
    for (const id in this.cues) if ((this.cues[id] -= dt) <= 0) {
      $(id).classList.remove('show'); delete this.cues[id];
      $('caps').classList.toggle('on', Object.keys(this.cues).length > 0);   // empty, the row gives its place back (touch)
    }
    setText($('speed'), Math.round(s.speed * 3.6));
    $('flow-fill').style.width = (s.flow * 100).toFixed(1) + '%';
    $('flow').classList.toggle('boost', s.boost > 0.3);
    $('cd-scan').style.transform = `scaleX(${1 - s.scanCd})`;
    $('cd-sonic').style.transform = `scaleX(${1 - s.sonicCd})`;
    $('frost').style.opacity = s.frost;
    // body.inroom: the pause screen and the end card have a line of their own for whoever is in a room
    const room = s.room || '';
    if (room !== this.roomText) { this.roomText = room; setText($('room'), room); document.body.classList.toggle('inroom', !!room); }
    setText($('stats'), s.stats);
  }
}
