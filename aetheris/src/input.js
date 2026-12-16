// Unified input: keyboard + mouse + touch all feed one object the game reads.
const keys = new Set();
const KEY_ACTIONS = { KeyE: 'exit', KeyF: 'torch', KeyQ: 'scan', KeyX: 'sonic', Space: 'jump', Digit1: 'sw0', Digit2: 'sw1', Digit3: 'sw2', KeyM: 'mute' };

export const input = {
  x: 0, y: 0, turn: 0, onFoot: false, boost: false, drift: false, lookX: 0, lookY: 0,
  touch: { x: 0, y: 0, boost: false, drift: false },   // written by touchControls.js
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
    this.drift = k('Space') || this.touch.drift;
    this.lookX = this._mx; this.lookY = this._my; this._mx = this._my = 0;
  },
  endFrame() { this._pressed.clear(); this.click = null; },
  addLook(dx, dy) { this._mx += dx; this._my += dy; },
};

export function initInput(canvas) {
  const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (!e.repeat && KEY_ACTIONS[e.code]) input.press(KEY_ACTIONS[e.code]);
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => keys.clear());
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) input.addLook(e.movementX * 0.0023, e.movementY * 0.0023); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;   // touch is handled in touchControls.js
    input.click = { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 };
    input.press('click');
  });
}
