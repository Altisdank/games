// Auto-detecting multi-touch controls for Android / iPhone / iPad (and touch laptops).
// Left half: floating virtual joystick. Right half: drag to look (on foot), tap to press cockpit switches.
// Buttons: SONIC, SCAN, FLOW/RUN, DRIFT/JUMP, TORCH, EXIT/BOARD, SNEAK, PICK UP and THROW (maze), ROPE, CALL.
import { input } from './input.js';
import { tr, getLang } from './i18n.js';
import { setText } from './hud.js';

// The main pointer decides how the game starts: a laptop with a touch screen still has a mouse. Its first touch turns
// the buttons on (use, below).
export const isTouchDevice = () => new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches;

// on: the buttons are the controls in use from the start (a phone). onMode(on): they came into use or went out of it.
// onCancel(): the system took a finger off Throw (a call, the notification bar); the aim is to be dropped, not thrown.
export function initTouchControls(canvas, root, { on = true, onMode, onCancel } = {}) {
  // body.touch is the style sheet's phone layout: the buttons, and the messages in one column.
  document.body.classList.toggle('touch', on);
  // Every button has its own place in the grid (style.css), so one that hides never moves another.
  root.innerHTML = `
    <div id="stick"><div id="knob"></div></div>
    <div id="tbtns">
      <button data-a="torch" class="tb" id="tb-torch"></button>
      <button data-a="scan"  class="tb" id="tb-scan"></button>
      <button data-t="crouch" class="tb" id="tb-sneak"></button>
      <button data-h="rope"  class="tb" id="tb-rope"></button>
      <button data-h="drift" class="tb" id="tb-drift"></button>
      <button data-h="boost" class="tb" id="tb-boost"></button>
      <button data-a="exit"  class="tb" id="tb-exit"></button>
      <button data-a="call"  class="tb" id="tb-call"></button>
      <button data-h="throw" class="tb hot" id="tb-throw"></button>
      <button data-a="sonic" class="tb big" id="tb-sonic"></button>
      <button data-a="exit"  class="tb big hot" id="tb-pick"></button>
    </div>`;
  const stick = root.querySelector('#stick'), knob = root.querySelector('#knob');
  const R = 58;
  let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0, lookStart = null;
  // Fingers on held buttons: pointerId -> { hold, x, y, climb }. Each of them also turns the view when it is dragged.
  const held = new Map(), B = {};
  for (const b of root.querySelectorAll('.tb')) B[b.id.slice(3)] = b;
  let roping = false;   // on the rope: the Rope thumb can slide onto Jump and climb
  const sync = () => {
    const h = [...held.values()];
    // An aim the game has dropped (pause, lost focus) stays dropped until the button is pressed again.
    for (const f of h) if (f.hold === 'throw') { if (f.on && !input.touch.throw) f.hold = ''; f.on = true; }
    for (const k of ['boost', 'drift', 'rope', 'throw']) input.touch[k] = h.some((f) => f.hold === k || (k === 'drift' && f.climb));
    for (const k of ['boost', 'drift', 'rope', 'throw']) B[k].classList.toggle('on', input.touch[k]);
  };
  const within = (e, el) => { const r = el.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    // In the cockpit there is nothing to steer yet, so every touch is a tap on a switch.
    if (document.body.dataset.phase !== 'cockpit' && e.clientX < innerWidth * 0.45 && stickId === null) {
      stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
      stick.style.display = 'block'; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; knob.style.transform = 'translate(-50%,-50%)';
    } else if (lookId === null) {
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY; lookStart = { x: lx, y: ly, t: performance.now() };
    }
  });
  addEventListener('pointermove', (e) => {
    const f = held.get(e.pointerId);
    if (f) {
      const climb = f.hold === 'rope' && roping && within(e, B.drift);
      if (climb !== f.climb) { f.climb = climb; sync(); }
      if (!climb) input.addLook((e.clientX - f.x) * 0.0052, (e.clientY - f.y) * 0.0052);
      f.x = e.clientX; f.y = e.clientY;
    } else if (e.pointerId === stickId) {
      let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      // A thumb at rest is no step: with a beast at your face the smallest step is heard (playerOnFoot.js: a creep is a sneak).
      const dead = (v) => (Math.abs(v) < 0.2 ? 0 : v);
      input.touch.x = dead(dx / R); input.touch.y = dead(-dy / R);
    } else if (e.pointerId === lookId) {
      input.addLook((e.clientX - lx) * 0.0052, (e.clientY - ly) * 0.0052); lx = e.clientX; ly = e.clientY;
    }
  });
  const end = (e) => {
    const f = held.get(e.pointerId);
    if (f) { held.delete(e.pointerId); if (e.type === 'pointercancel' && f.hold === 'throw') onCancel?.(); sync(); }
    else if (e.pointerId === stickId) { stickId = null; input.touch.x = input.touch.y = 0; stick.style.display = 'none'; }
    else if (e.pointerId === lookId) {
      lookId = null;
      if (lookStart && performance.now() - lookStart.t < 320 && Math.hypot(e.clientX - lookStart.x, e.clientY - lookStart.y) < 14) {
        input.click = { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }; input.press('tap');
      }
    }
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  const unsneak = () => { input.touch.crouch = false; B.sneak.classList.remove('on'); };
  for (const b of Object.values(B)) {
    const hold = b.dataset.h, act = b.dataset.a, toggle = b.dataset.t;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (toggle) { input.touch[toggle] = b.classList.toggle('on'); return; }
      if (!hold) { b.classList.add('on'); input.press(act); return; }
      if (hold === 'boost' && !B.sneak.dataset.fly) unsneak();   // Run means run; tapping Sneak while running sneaks again
      if (hold === 'drift') input.press('jump');
      // The button keeps the finger: sliding off it is aiming or turning, not letting go. Lifted: end(), on the window.
      held.set(e.pointerId, { hold, x: e.clientX, y: e.clientY, climb: false }); b.setPointerCapture?.(e.pointerId); sync();
    });
    // Flying, Sneak is Down: held like Up, not latched.
    const lift = () => { if (toggle) { if (b.dataset.fly) unsneak(); } else if (!hold) b.classList.remove('on'); };
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, lift);
  }
  addEventListener('contextmenu', (e) => { if (on) e.preventDefault(); });   // a long press; with the mouse in use the menu is the browser's
  // The controls in use follow the last input: a touch brings the buttons, a key press or a move of the captured mouse
  // takes them away. A phone has no keys and no mouse to capture, so there they stay. Typing a name is not playing.
  // Out of use, a Sneak left on goes with its button: the keys have their own.
  const use = (now) => { if (now === on) return; on = now; document.body.classList.toggle('touch', on); if (!on) unsneak(); onMode?.(on); };
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') use(true); }, true);
  addEventListener('keydown', (e) => { if (!e.repeat && !/^text/.test(e.target?.type)) use(false); }, true);
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas && (e.movementX || e.movementY)) use(false); }, true);

  const show = (b, on) => { b.style.display = on ? '' : 'none'; };
  let last = '';
  // Relabel buttons to match what the player is doing. Nothing on the page is touched unless something changed.
  return {
    get on() { return on; },
    // hollow: under the city, where the skiff cannot be. maze: the part of it with the beasts.
    setPhase(phase, { nearSkiff, rope, call, flying, pickup, throwable, maze, hollow = maze, stones = 0, onRope = false }) {
      roping = onRope;
      const key = [phase, nearSkiff, rope, call, flying, pickup, throwable, maze, hollow, stones, onRope, getLang()].join();
      if (key === last) return;
      last = key;
      const foot = phase === 'foot';
      setText(B.torch, tr('Fackla', 'Torch')); show(B.torch, foot);
      setText(B.scan, tr('Skanna', 'Scan'));
      setText(B.sneak, flying ? tr('Ner', 'Down') : tr('Smyg', 'Sneak')); show(B.sneak, foot || flying);
      if (!!B.sneak.dataset.fly !== !!flying || (!foot && !flying)) unsneak();
      B.sneak.dataset.fly = flying ? '1' : '';
      setText(B.rope, tr('Rep', 'Rope')); show(B.rope, rope);
      setText(B.drift, onRope ? tr('Klättra', 'Climb') : foot ? tr('Hoppa', 'Jump') : flying ? tr('Upp', 'Up') : tr('Drifta', 'Drift'));
      setText(B.boost, foot ? tr('Spring', 'Run') : tr('Flöde', 'Flow'));
      // In the maze there is no skiff and no cannon: Pick up and Throw have the thumb's own places, side by side.
      setText(B.exit, foot ? tr('Ombord', 'Board') : tr('Kliv ut', 'Exit')); show(B.exit, !hollow);
      B.exit.style.opacity = foot && !nearSkiff ? 0.35 : 1;
      setText(B.call, tr('Kalla', 'Call')); show(B.call, call);
      setText(B.sonic, tr('Ljudstöt', 'Sonic')); show(B.sonic, !maze);
      setText(B.pick, tr('Plocka upp', 'Pick up')); show(B.pick, maze && pickup);
      setText(B.throw, tr('Kasta', 'Throw') + (stones ? ` ${stones}` : '')); show(B.throw, throwable);
      if (!throwable) { for (const [id, f] of held) if (f.hold === 'throw') held.delete(id); sync(); }
      root.style.display = phase === 'lobby' || phase === 'cockpit' ? 'none' : '';
    },
  };
}
