// Auto-detecting multi-touch controls for Android / iPhone / iPad (and touch laptops).
// Left half: floating virtual joystick. Right half: drag to look (on foot), tap to press cockpit switches.
// Buttons: SONIC, SCAN, FLOW/RUN, DRIFT/JUMP, TORCH, EXIT/BOARD/PICK UP, SNEAK, THROW (maze), ROPE, CALL.
import { input } from './input.js';
import { tr } from './i18n.js';

// The main pointer decides: a laptop with a touch screen still has a mouse. Its first touch turns the buttons on (main.js).
export const isTouchDevice = () => new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches;

export function initTouchControls(canvas, root) {
  document.body.classList.add('touch');
  root.innerHTML = `
    <div id="stick"><div id="knob"></div></div>
    <div id="tbtns">
      <button data-a="exit"  class="tb small" id="tb-exit">${tr('Kliv ut', 'Exit')}</button>
      <button data-a="torch" class="tb small" id="tb-torch">${tr('Fackla', 'Torch')}</button>
      <button data-h="drift" class="tb" id="tb-drift">${tr('Drifta', 'Drift')}</button>
      <button data-a="scan"  class="tb" id="tb-scan">${tr('Skanna', 'Scan')}</button>
      <button data-h="boost" class="tb" id="tb-boost">${tr('Flöde', 'Flow')}</button>
      <button data-t="crouch" class="tb small" id="tb-sneak">${tr('Smyg', 'Sneak')}</button>
      <button data-a="call" class="tb small" id="tb-call">${tr('Kalla', 'Call')}</button>
      <button data-h="rope" class="tb" id="tb-rope">${tr('Rep', 'Rope')}</button>
      <button data-h="throw" class="tb" id="tb-throw">${tr('Kasta', 'Throw')}</button>
      <button data-a="sonic" class="tb big" id="tb-sonic">${tr('Ljudstöt', 'Sonic')}</button>
    </div>`;
  const stick = root.querySelector('#stick'), knob = root.querySelector('#knob');
  const R = 58;
  let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0, lookStart = null;
  let aimId = null, ax = 0, ay = 0;   // the thumb holding Throw (or Rope) also drags to aim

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
    if (e.pointerId === stickId) {
      let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const dead = (v) => (Math.abs(v) < 0.12 ? 0 : v);
      input.touch.x = dead(dx / R); input.touch.y = dead(-dy / R);
    } else if (e.pointerId === aimId) {
      input.addLook((e.clientX - ax) * 0.0052, (e.clientY - ay) * 0.0052); ax = e.clientX; ay = e.clientY;
    } else if (e.pointerId === lookId) {
      input.addLook((e.clientX - lx) * 0.0052, (e.clientY - ly) * 0.0052); lx = e.clientX; ly = e.clientY;
    }
  });
  const end = (e) => {
    if (e.pointerId === stickId) { stickId = null; input.touch.x = input.touch.y = 0; stick.style.display = 'none'; }
    else if (e.pointerId === lookId) {
      lookId = null;
      if (lookStart && performance.now() - lookStart.t < 320 && Math.hypot(e.clientX - lookStart.x, e.clientY - lookStart.y) < 14) {
        input.click = { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }; input.press('tap');
      }
    }
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  for (const b of root.querySelectorAll('.tb')) {
    const hold = b.dataset.h, act = b.dataset.a, toggle = b.dataset.t;
    if (toggle) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.touch[toggle] = b.classList.toggle('on'); });
      // Flying, this button is Down: held like Up, not latched.
      const lift = () => { if (b.dataset.fly) { input.touch[toggle] = false; b.classList.remove('on'); } };
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, lift);
      continue;
    }
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); b.classList.add('on');
      if (hold) { input.touch[hold] = true; if (hold === 'drift') input.press('jump'); } else input.press(act);
      if (hold === 'throw' || hold === 'rope') { aimId = e.pointerId; ax = e.clientX; ay = e.clientY; b.setPointerCapture?.(e.pointerId); }
    });
    const up = (e) => { e.preventDefault(); b.classList.remove('on'); if (hold) input.touch[hold] = false; if (e.pointerId === aimId) aimId = null; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    // Sliding off a held aim button keeps it held: the thumb is aiming, not letting go.
    b.addEventListener('pointerleave', (e) => { if (e.pointerId !== aimId) up(e); });
  }
  addEventListener('contextmenu', (e) => e.preventDefault());

  // Relabel buttons to match what the player is doing.
  return {
    setPhase(phase, { nearSkiff, rope, call, flying, pickup, throwable, maze }) {
      const q = (id) => root.querySelector(id);
      q('#tb-exit').textContent = pickup ? tr('Plocka upp', 'Pick up') : phase === 'foot' ? tr('Ombord', 'Board') : tr('Kliv ut', 'Exit');
      q('#tb-exit').style.opacity = phase === 'foot' && !nearSkiff && !pickup ? 0.35 : 1;
      q('#tb-throw').style.display = throwable ? '' : 'none';
      q('#tb-sonic').style.display = maze ? 'none' : '';   // no sonic blast in the maze
      if (!throwable) input.touch.throw = false;
      q('#tb-throw').textContent = tr('Kasta', 'Throw');
      q('#tb-drift').textContent = phase === 'foot' ? tr('Hoppa', 'Jump') : flying ? tr('Upp', 'Up') : tr('Drifta', 'Drift');
      q('#tb-rope').style.display = rope ? '' : 'none';
      q('#tb-call').style.display = call ? '' : 'none';
      q('#tb-sneak').style.display = phase === 'foot' || flying ? '' : 'none';
      if (!!q('#tb-sneak').dataset.fly !== !!flying) { q('#tb-sneak').dataset.fly = flying ? '1' : ''; input.touch.crouch = false; q('#tb-sneak').classList.remove('on'); }
      q('#tb-sneak').textContent = flying ? tr('Ner', 'Down') : tr('Smyg', 'Sneak');
      if (phase !== 'foot' && !flying) { input.touch.crouch = false; q('#tb-sneak').classList.remove('on'); }
      q('#tb-boost').textContent = phase === 'foot' ? tr('Spring', 'Run') : tr('Flöde', 'Flow');
      q('#tb-torch').style.display = phase === 'foot' ? '' : 'none';
      q('#tb-torch').textContent = tr('Fackla', 'Torch'); q('#tb-scan').textContent = tr('Skanna', 'Scan'); q('#tb-sonic').textContent = tr('Ljudstöt', 'Sonic');
      root.style.display = phase === 'lobby' || phase === 'cockpit' ? 'none' : '';
    },
  };
}
