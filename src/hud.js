// DOM HUD + the two radio voices.
const $ = (id) => document.getElementById(id);

export const SPEAKERS = {
  VESPER: { label: 'VESPER · PERCH-9', color: '#ffc987' },
  LAMPLIGHTER: { label: '??? · 4.1 kHz', color: '#8fb3c4' },
};

// Story beats. Each fires once when its condition first becomes true.
export const RADIO_SCRIPT = {
  wake: [['VESPER', 'Thermals rising… there you are. Forty winters asleep and the frost still likes you.'], ['VESPER', 'Three switches on the dash. Left to right. Wake her gently.']],
  ignite: [['VESPER', 'Hover-drive is singing. Door\'s open, Drifter — the canyon has been waiting for you.']],
  launch: [['VESPER', 'Look up. That is the Pacific. What\'s left of it. Don\'t stare — fly.']],
  gate: [['VESPER', 'Resonance gates. Thread them and the skiff starts to sing. We call that Flow — spend it when the road opens.']],
  crystal: [['VESPER', 'Sunder-glass on the path. Your Sonic Cannon will win that argument.']],
  salt: [['VESPER', 'The Mirror Flats. Old seabed. Careful — up and down look the same out here.']],
  descent: [['LAMPLIGHTER', '…don\'t answer her. Kill your noise. The dark below is listening.'], ['VESPER', 'Signal\'s thinning. The trench drinks radio. Use the scanner — sound sees what light can\'t.']],
  trench: [['LAMPLIGHTER', 'They don\'t have eyes down here. They have patience. Keep the needle low.']],
  stall: [['VESPER', 'EM fog — the drive is dead. On foot from here. Take the torch.'], ['LAMPLIGHTER', 'Fire is fine. Fire is quiet.']],
  fissure: [['LAMPLIGHTER', 'The road is still there. It just forgot how to be seen. Ask it with sound.']],
  relic: [['VESPER', 'That\'s it. The Anchor Shard — first key to the Core Anchor. Bring it home and—'], ['LAMPLIGHTER', 'Ask her what year she thinks it is, Drifter.']],
};

export class Hud {
  constructor(audio) {
    this.audio = audio; this.queue = []; this.radioT = 0; this.fired = new Set(); this.promptText = '';
  }
  say(key) {
    if (this.fired.has(key) || !RADIO_SCRIPT[key]) return;
    this.fired.add(key); this.queue.push(...RADIO_SCRIPT[key]);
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
        const [who, text] = next, sp = SPEAKERS[who];
        $('radio').classList.add('show'); $('radio').style.borderColor = sp.color;
        $('radio-who').textContent = sp.label; $('radio-who').style.color = sp.color; $('radio-text').textContent = text;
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
