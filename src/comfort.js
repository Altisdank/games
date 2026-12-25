// The Comfort panel: shake and flashing, sound, look speed, captions, sneak key, microphone, language, fullscreen, and
// the keys. One set of controls (#cf). It lives on the pause screen and is lent to the dialog #comfort when that is
// opened from the start screen. Also the credits and the end card's keys.
import { settings } from './settings.js';
import { tr, onLang } from './i18n.js';
import { panel, panelOpen } from './panel.js';
import { safety } from './input.js';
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
    const full = !!document.fullscreenElement;
    $('cf-full').textContent = full ? tr('Helskärm på', 'Fullscreen on') : tr('Helskärm av', 'Fullscreen off');
    $('cf-full').setAttribute('aria-pressed', full);
  };
  for (const k in boxes) boxes[k].addEventListener('change', () => settings.set(k, boxes[k].checked));
  $('cf-volume').addEventListener('input', (e) => settings.set('volume', +e.target.value));
  $('cf-look').addEventListener('input', (e) => settings.set('look', +e.target.value));
  $('cf-sound').addEventListener('click', () => { $('mute').click(); refresh(); });
  $('cf-lang').addEventListener('click', () => $('langbtn').click());
  // Whoever has left fullscreen is not put back into it: this asks for it again (input.js).
  if (!safety.can) $('cf-fullrow').style.display = 'none';
  $('cf-full').addEventListener('click', () => safety.toggle());
  document.addEventListener('fullscreenchange', () => refresh());
  const volume = () => audio.setVolume?.(settings.volume);
  settings.onChange(() => { volume(); refresh(); }); volume();
  // On the pause screen a click or a key goes on with the game: not from in here. But P does, and so does Enter,
  // unless Tab has put the keyboard on a button: then Enter is that button's.
  let tabbed = false;
  addEventListener('keydown', (e) => { if (e.code === 'Tab') tabbed = true; }, true);
  cf.addEventListener('pointerdown', () => { tabbed = false; }, true);
  cf.addEventListener('click', (e) => e.stopPropagation());
  cf.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !$('pause').classList.contains('show')) return;
    const own = tabbed && /^(BUTTON|SUMMARY)$/.test(e.target.tagName);
    if (e.code === 'KeyP' || (/^(Enter|NumpadEnter)$/.test(e.code) && !own)) { e.preventDefault(); $('resume').click(); }
  });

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
  // body.paused: the HUD and the touch buttons are out of sight and out of the keyboard's reach.
  hud.pauseChanged = (on) => {
    document.body.classList.toggle('paused', on);
    // Going on: nothing on the hidden screen keeps the keyboard, or the game's keys would go to a box or a slider.
    if (!on) { if ($('pause').contains(document.activeElement)) document.activeElement.blur(); return; }
    if (document.pointerLockElement) document.exitPointerLock();
    refresh(); $('pause').scrollTop = 0; if (!panelOpen()) $('resume').focus({ preventScroll: true });
  };

  onLang(() => { refresh(); names(); }); refresh(); names();
  return dialog;   // { open, close, shown }
}
