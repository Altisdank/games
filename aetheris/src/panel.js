// A dialog over the game: takes every key while it is on top, keeps Tab inside, closes on Esc and gives the focus back.
import { input } from './input.js';
const open = [];   // the last one is on top (the microphone panel can lie over the comfort panel)

// closeKeys: more keys that close it. first: the element that gets the focus.
export function panel(el, { first, closeKeys = [], onOpen, onClose } = {}) {
  let from = null;
  const p = {
    get shown() { return open.includes(p); },
    open() {
      if (p.shown) return;
      from = document.activeElement; open.push(p);
      input.release();   // nothing held goes on by itself behind the panel
      if (document.pointerLockElement) document.exitPointerLock();
      el.classList.add('show'); onOpen?.(); first?.focus({ preventScroll: true }); el.scrollTop = 0;
    },
    close() {
      if (!p.shown) return;
      open.splice(open.indexOf(p), 1); el.classList.remove('show'); onClose?.();
      // Back to where the keyboard was. Under the pause screen that is Go on, never a button of the HUD behind it.
      const pause = document.getElementById('pause'), back = pause.classList.contains('show') && !pause.contains(from) ? document.getElementById('resume') : from;
      if (back?.isConnected && back !== document.body) back.focus();
    },
    key(e) {
      e.stopImmediatePropagation();
      if (e.code === 'Escape' || (closeKeys.includes(e.code) && !e.repeat)) { e.preventDefault(); p.close(); return; }
      if (e.code !== 'Tab') return;
      const f = [...el.querySelectorAll('button, input, summary, a[href]')].filter((n) => !n.disabled && n.getClientRects().length);
      const i = f.indexOf(document.activeElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); }
    },
  };
  return p;
}
export const panelOpen = () => open.length > 0;
// On the window and before everything else: it holds wherever the focus is, so the game behind cannot start again.
addEventListener('keydown', (e) => { open[open.length - 1]?.key(e); }, true);
