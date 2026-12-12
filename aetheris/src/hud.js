// DOM HUD + the two radio voices.
import { tr } from './i18n.js';
const $ = (id) => document.getElementById(id);

export const SPEAKERS = {
  VESPER: { sv: 'Vesper på Perch-9', en: 'Vesper at Perch-9', color: '#ffc987' },
  LAMPLIGHTER: { sv: 'Okänd röst, 4,1 kHz', en: 'Unknown voice, 4.1 kHz', color: '#8fb3c4' },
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
  relic: [['VESPER', 'Där är den. Ankarskärvan, den första nyckeln till kärnankaret. Ta hem den och …', 'That\'s it. The Anchor Shard, first key to the Core Anchor. Bring it home and …'], ['LAMPLIGHTER', 'Fråga henne vilket år hon tror att det är, flygare.', 'Ask her what year she thinks it is, Drifter.']],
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
  prompt(t) { if (t !== this.promptText) { this.promptText = t; $('prompt').innerHTML = t; $('prompt').style.opacity = t ? 1 : 0; } }
  toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
  objective(t) { $('objective').textContent = t; }

  update(dt, s) {
    // radio queue
    this.radioT -= dt;
    if (this.radioT <= 0) {
      const next = this.queue.shift();
      if (next) {
        const [who, sv, en] = next, sp = SPEAKERS[who], text = tr(sv, en);
        $('radio').classList.add('show'); $('radio').style.borderColor = sp.color;
        $('radio-who').textContent = tr(sp.sv, sp.en); $('radio-who').style.color = sp.color; $('radio-text').textContent = text;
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
