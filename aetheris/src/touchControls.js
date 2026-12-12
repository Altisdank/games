// Auto-detecting multi-touch controls for Android / iPhone / iPad (and touch laptops).
// Left half: floating virtual joystick. Right half: drag to look (on foot), tap to press cockpit switches.
// Buttons: SONIC, SCAN, FLOW/SPRINT, DRIFT/JUMP, TORCH, EXIT/ENTER.
import { input } from './input.js';
import { tr } from './i18n.js';

export const isTouchDevice = () => new URLSearchParams(location.search).has('touch') || 'ontouchstart' in window || navigator.maxTouchPoints > 0;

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
      <button data-a="sonic" class="tb big" id="tb-sonic">${tr('Ljudstöt', 'Sonic')}</button>
    </div>`;
  const stick = root.querySelector('#stick'), knob = root.querySelector('#knob');
  const R = 58;
  let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0, lookStart = null;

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
    const hold = b.dataset.h, act = b.dataset.a;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); b.classList.add('on');
      if (hold) { input.touch[hold] = true; if (hold === 'drift') input.press('jump'); } else input.press(act);
    });
    const up = (e) => { e.preventDefault(); b.classList.remove('on'); if (hold) input.touch[hold] = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
  addEventListener('contextmenu', (e) => e.preventDefault());

  // Relabel buttons to match what the player is doing.
  return {
    setPhase(phase, nearSkiff) {
      const q = (id) => root.querySelector(id);
      q('#tb-exit').textContent = phase === 'foot' ? tr('Ombord', 'Board') : tr('Kliv ut', 'Exit');
      q('#tb-exit').style.opacity = phase === 'foot' && !nearSkiff ? 0.35 : 1;
      q('#tb-drift').textContent = phase === 'foot' ? tr('Hoppa', 'Jump') : tr('Drifta', 'Drift');
      q('#tb-boost').textContent = phase === 'foot' ? tr('Spring', 'Run') : tr('Flöde', 'Flow');
      q('#tb-torch').style.display = phase === 'foot' ? '' : 'none';
      q('#tb-torch').textContent = tr('Fackla', 'Torch'); q('#tb-scan').textContent = tr('Skanna', 'Scan'); q('#tb-sonic').textContent = tr('Ljudstöt', 'Sonic');
      root.style.display = phase === 'lobby' || phase === 'cockpit' ? 'none' : '';
    },
  };
}
