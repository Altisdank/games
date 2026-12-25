// The Comfort panel: shake and flashing, sound, look speed, captions, sneak key, microphone, language, and the keys.
// One set of controls (#cf). It lives on the pause screen and is lent to the dialog #comfort when that is opened from
// the start screen. Also the credits and the end card's keys.
import { settings } from './settings.js';
import { tr, onLang } from './i18n.js';
import { panel, panelOpen } from './panel.js';
import { CREDITS } from './credits.js';

const $ = (id) => document.getElementById(id);

export function initComfort({ audio, hud }) {
  const cf = $('cf'), home = cf.parentNode, next = cf.nextSibling;
  const boxes = { calm: $('cf-calm'), captions: $('cf-captions'), sneakToggle: $('cf-sneak') };
  const refresh = () => {
    for (const k in boxes) boxes[k].checked = settings[k];
    $('cf-volume').value = settings.volume; $('cf-look').value = settings.look;
    $('cf-sound').textContent = audio.muted ? tr('Ljud av', 'Sound off') : tr('Ljud på', 'Sound on');
    $('cf-sound').setAttribute('aria-pressed', !audio.muted);
  };
  for (const k in boxes) boxes[k].addEventListener('change', () => settings.set(k, boxes[k].checked));
  $('cf-volume').addEventListener('input', (e) => settings.set('volume', +e.target.value));
  $('cf-look').addEventListener('input', (e) => settings.set('look', +e.target.value));
  $('cf-sound').addEventListener('click', () => { $('mute').click(); refresh(); });
  $('cf-lang').addEventListener('click', () => $('langbtn').click());
  const volume = () => audio.setVolume?.(settings.volume);
  settings.onChange(() => { volume(); refresh(); }); volume();
  // On the pause screen a click or a key goes on with the game: not from in here.
  for (const t of ['click', 'keydown']) cf.addEventListener(t, (e) => e.stopPropagation());

  const dialog = panel($('comfort'), {
    first: $('comfort-done'), closeKeys: ['KeyP'],
    onOpen: () => { $('comfort-slot').append(cf); refresh(); },
    onClose: () => home.insertBefore(cf, next),
  });
  $('comfort-done').addEventListener('click', dialog.close);
  $('comfort-lobby').addEventListener('click', dialog.open);

  const credits = panel($('credits'), { first: $('credits-done') });
  const names = () => $('credits-list').replaceChildren(...CREDITS.map((c) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = c.name; li.append(b, ` ${[c.by, Array.isArray(c.what) ? tr(...c.what) : c.what, c.licence].filter(Boolean).join(', ')}`); return li;
  }));
  $('credits-open').addEventListener('click', () => credits.open()); $('credits-done').addEventListener('click', credits.close);

  // The end card: Enter or Esc goes on exploring (not space: it is held to climb), and the button starts over.
  const end = $('endcard');
  addEventListener('keydown', (e) => {
    if (e.repeat || !/^(Enter|NumpadEnter|Escape)$/.test(e.code) || !end.classList.contains('show')) return;
    if (panelOpen() || $('pause').classList.contains('show') || e.target?.tagName === 'BUTTON') return;
    e.stopPropagation(); end.classList.remove('show');
  }, true);
  $('again').addEventListener('click', (e) => { e.stopPropagation(); location.reload(); });

  // main.js calls this when the pause screen comes and goes. The mouse is needed there, and Enter goes on.
  hud.pauseChanged = (on) => {
    if (!on) return;
    if (document.pointerLockElement) document.exitPointerLock();
    refresh(); $('pause').scrollTop = 0; if (!panelOpen()) $('resume').focus({ preventScroll: true });
  };

  onLang(() => { refresh(); names(); }); refresh(); names();
  return dialog;   // { open, close, shown }
}
