// The Comfort panel: shake and flashing, sound, look speed, captions, sneak key, microphone, language, and the keys.
// One set of controls (#cf). It lives on the pause screen and is lent to the dialog #comfort when that is opened from
// the start screen, or in co-op, where nothing can pause and the dialog says so. Also the credits and the end card's keys.
import { settings } from './settings.js';
import { tr, onLang } from './i18n.js';
import { panel, panelOpen } from './panel.js';
import { CREDITS } from './credits.js';

const $ = (id) => document.getElementById(id);

export function initComfort({ audio }) {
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

  const box = $('comfort');
  const dialog = panel(box, {
    first: $('comfort-done'), closeKeys: ['KeyP'],
    onOpen: () => { $('comfort-slot').append(cf); refresh(); },
    onClose: () => home.insertBefore(cf, next),
  });
  $('comfort-done').addEventListener('click', dialog.close);
  $('comfort-lobby').addEventListener('click', () => api.open());

  const credits = panel($('credits'), { first: $('credits-done') });
  const names = () => $('credits-list').replaceChildren(...CREDITS.map((c) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = c.name; li.append(b, ` ${[c.by, tr(...c.what), c.licence].filter(Boolean).join(', ')}`); return li;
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

  onLang(() => { refresh(); names(); }); refresh(); names();
  const api = {
    refresh,
    // live: the game goes on behind it (co-op)
    open(live = false) { box.classList.toggle('live', live); dialog.open(); },
    close: dialog.close, get shown() { return dialog.shown; },
  };
  return api;
}
