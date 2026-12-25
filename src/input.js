// Unified input: keyboard + mouse + touch all feed one object the game reads.
import { settings } from './settings.js';
const keys = new Set();
let mouseRope = false, mouseThrow = false, sneak = false;   // sneak: switched on by a tap (settings.sneakToggle)
const CTRL_GUARD = ['KeyR', 'KeyS', 'KeyD', 'KeyA', 'KeyF', 'KeyW', 'KeyE', 'KeyG', 'KeyQ'];
const sneakKeys = ['KeyC', 'ControlLeft', 'ControlRight'];
const KEY_ACTIONS = { KeyE: 'exit', KeyF: 'torch', KeyQ: 'scan', KeyX: 'sonic', Space: 'jump', Digit1: 'sw0', Digit2: 'sw1', Digit3: 'sw2', KeyM: 'mute', KeyV: 'call' };

const canSneak = (code) => sneakKeys.includes(code) && (code === 'KeyC' || safety.locked);

export const input = {
  x: 0, y: 0, turn: 0, onFoot: false, boost: false, drift: false, rope: false, crouch: false, jumpHeld: false, throwHeld: false, lookX: 0, lookY: 0,
  playing: false, onWarn: null,                        // set by main.js: guards against Ctrl+W while playing
  touch: { x: 0, y: 0, boost: false, drift: false, rope: false, crouch: false, throw: false },   // written by touchControls.js
  click: null,                                         // {x,y} in NDC for cockpit switch raycasts
  _pressed: new Set(), _mx: 0, _my: 0,
  press(a) { this._pressed.add(a); },
  consume(a) { return this._pressed.delete(a); },
  poll() {
    const k = (c) => keys.has(c);
    // On foot the arrow keys turn, so the game can be played without capturing the mouse.
    this.turn = this.onFoot ? (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0) : 0;
    const kx = (k('KeyD') || (!this.onFoot && k('ArrowRight')) ? 1 : 0) - (k('KeyA') || (!this.onFoot && k('ArrowLeft')) ? 1 : 0);
    const ky = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    this.x = Math.max(-1, Math.min(1, kx + this.touch.x));
    this.y = Math.max(-1, Math.min(1, ky + this.touch.y));
    this.boost = k('ShiftLeft') || k('ShiftRight') || this.touch.boost;
    this.drift = this.jumpHeld = k('Space') || this.touch.drift;
    this.rope = k('KeyR') || mouseRope || this.touch.rope;
    // Sneak: hold C. Ctrl too, but only while the browser has handed us the keyboard: otherwise Ctrl+W closes the tab.
    // Or a tap switches it (the player's choice), on foot only: in the air C is held to sink.
    if (!this.onFoot || !settings.sneakToggle) sneak = false;
    this.crouch = (this.onFoot && settings.sneakToggle ? sneak : sneakKeys.some((c) => k(c) && canSneak(c))) || this.touch.crouch;
    this.throwHeld = k('KeyG') || mouseThrow || this.touch.throw;
    this.lookX = this._mx; this.lookY = this._my; this._mx = this._my = 0;
  },
  endFrame() { this._pressed.clear(); this.click = null; },
  addLook(dx, dy) { this._mx += dx * settings.look; this._my += dy * settings.look; },
  // Let go of everything held (focus or the mouse was lost, or the game resumes): nothing goes on by itself.
  // The sneak switch is not held, so it stays as it is. A look gathered meanwhile is dropped: the view must not jump.
  release() { keys.clear(); mouseRope = mouseThrow = false; this.touch.throw = false; this._mx = this._my = 0; },
};

export function initInput(canvas) {
  const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (input.playing && e.ctrlKey && CTRL_GUARD.includes(e.code)) e.preventDefault();   // Ctrl held to sneak must not reload, save or bookmark
    if (input.playing && !e.repeat && (e.code === 'ControlLeft' || e.code === 'ControlRight') && !safety.locked) input.onWarn?.();
    if (!e.repeat && KEY_ACTIONS[e.code]) input.press(KEY_ACTIONS[e.code]);
    if (!e.repeat && input.onFoot && canSneak(e.code) && !document.body.classList.contains('paused')) sneak = !sneak;   // not from the pause screen
    if (e.code.startsWith('Shift')) sneak = false;   // running wins over a sneak left on
    keys.add(e.code);
    if (e.code === 'Space' && e.target.tagName === 'BUTTON') return;   // Space presses a focused button
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => input.release());
  // Right button holds the rope. Mouse events, so it also registers while the left button is down.
  // Left button held with the mouse captured: aim a throw (released: throw).
  canvas.addEventListener('mousedown', (e) => { if (e.button === 2) mouseRope = true; if (e.button === 0 && document.pointerLockElement === canvas) mouseThrow = true; });
  addEventListener('mouseup', (e) => { if (e.button === 2) mouseRope = false; if (e.button === 0) mouseThrow = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => input.release());
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) input.release(); });
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) input.addLook(e.movementX * 0.0023, e.movementY * 0.0023); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;   // touch is handled in touchControls.js
    input.click = { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 };
    input.press('click');
  });
}

// Ctrl+W closes a browser tab and cannot be blocked in a normal window. On the click that starts play:
// go fullscreen and lock W and Ctrl where the browser allows it; while playing, leaving asks first.
export const safety = {
  locked: false, wanted: false,   // wanted: play is in fullscreen until the player leaves it, so go back to it after a pause
  start() {
    const el = document.documentElement;
    const lock = () => { safety.wanted = true; navigator.keyboard?.lock?.(['KeyW', 'ControlLeft', 'ControlRight']).then(() => { safety.locked = !!document.fullscreenElement; }, () => {}); };
    if (document.fullscreenElement) { lock(); return; }
    try { el.requestFullscreen?.().then(lock, () => {}); } catch (e) { /* not allowed here */ }
  },
  // On a click or key press, after asking for the mouse (fullscreen uses the click up, the mouse does not).
  restore() { if (safety.wanted && !document.fullscreenElement) safety.start(); },
  // The player's own switch (the pause screen): into fullscreen, or out of it.
  get can() { return !!document.documentElement.requestFullscreen; },
  toggle() { if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {}); else safety.start(); },
};
addEventListener('beforeunload', (e) => { if (input.playing) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) return;
  safety.locked = false;
  if (document.hasFocus()) safety.wanted = false;   // left on purpose (Esc, F11, the switch): a window it is, until the player asks
});
