// The start screen's painted title plate (design/art.md section 9): an engraving coloured by hand.
// A canyon under a floating sea, the mouth of the Hollow at its foot, one torch, and in it the
// two that live there. Drawn once on a canvas (and again on resize); no image files.
import { mulberry } from './util.js';
import { getLang, tr, onLang } from './i18n.js';
const $ = (id) => document.getElementById(id);

// Once, before applyLang(). code: the room from an invite link, already cleaned; then joining is the main thing.
export function setupLobby(code) {
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) $('join').click(); });   // held down, it would join and cancel in turns
  // While a room is being opened or joined every other start button is locked and the pressed one cancels (main.js).
  // A new language puts every label back, so say it again.
  onLang(() => { if ($('solo').disabled) for (const id of ['create', 'join']) if (!$(id).disabled) $(id).textContent = tr('Avbryt', 'Cancel'); });
  // The desktop and phone builds have no page of games to go back to, and no tab that Ctrl+W could close.
  if (location.protocol === 'file:' || window.Capacitor) { $('back')?.remove(); $('cf-fullnote')?.remove(); }
  if (!code) return;
  $('code').value = code;
  const plain = { ...$('join').dataset }, named = { sv: `Gå med i rum ${code}`, en: `Join room ${code}` };
  Object.assign($('join').dataset, named);
  $('code').addEventListener('input', () => {   // another code: the button must not name the old room
    Object.assign($('join').dataset, $('code').value.trim().toUpperCase() === code ? named : plain); $('join').textContent = $('join').dataset[getLang()];
  });
  $('join').classList.add('primary'); $('solo').classList.remove('primary');
  $('solo').before($('joinrow')); $('joinrow').classList.add('invited');
}

export function paintTitlePlate(canvas) {
  if (!canvas) return;
  const draw = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (canvas.width === W && canvas.height === H) return;
    canvas.width = W; canvas.height = H;
    paint(canvas.getContext('2d'), W, H);
  };
  draw();
  let t = 0; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 150); });
}

function paint(g, W, H) {
  const r = mulberry(2480), S = Math.min(W, H * 1.6) / 1000;   // S: one "plate unit"
  const portrait = H > W;
  // Where the mouth of the Hollow sits: right of centre on wide screens, low centre on tall ones.
  const mx = portrait ? W * 0.5 : W * 0.66, my = portrait ? H * 0.68 : H * 0.66, mw = (portrait ? W * 0.34 : W * 0.15), mh = mw * 1.25;

  // ---- sky: painted bands with hard noisy edges
  const bands = [['#263038', 0], ['#4e5f69', 0.16], ['#7c93a0', 0.3], ['#c7b48f', 0.44], ['#dcd3bc', 0.52]];
  for (let i = 0; i < bands.length; i++) {
    const [c, y0] = bands[i], y1 = i + 1 < bands.length ? bands[i + 1][1] : 1;
    g.fillStyle = c; g.beginPath(); g.moveTo(0, y0 * H);
    for (let x = 0; x <= W; x += 18 * S) g.lineTo(x, y0 * H + (r() - 0.5) * 6 * S + Math.sin(x * 0.01) * 4 * S);
    g.lineTo(W, H); g.lineTo(0, H); g.fill();
    if (y1 <= 0.52) void 0;
  }
  // long ink-edged clouds
  for (let k = 0; k < 9; k++) {
    const y = H * (0.08 + r() * 0.36), x = r() * W, len = (180 + r() * 380) * S, th = (5 + r() * 9) * S;
    g.fillStyle = `rgba(220,211,188,${0.25 + r() * 0.3})`; g.strokeStyle = 'rgba(20,16,14,.35)'; g.lineWidth = 1.2 * S;
    g.beginPath(); g.ellipse(x, y, len / 2, th, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  // sun: a flat disc with engraved rays
  const sx = portrait ? W * 0.8 : W * 0.88, sy = H * (portrait ? 0.3 : 0.34), sr = 30 * S;
  g.strokeStyle = 'rgba(255,240,205,.35)'; g.lineWidth = 1.4 * S;
  for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2, l = (a % 2 ? 90 : 160) * S; g.beginPath(); g.moveTo(sx + Math.cos(t) * sr * 1.3, sy + Math.sin(t) * sr * 1.3); g.lineTo(sx + Math.cos(t) * l, sy + Math.sin(t) * l); g.stroke(); }
  g.fillStyle = '#f6ecd2'; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
  g.strokeStyle = 'rgba(20,16,14,.4)'; g.lineWidth = 1.5 * S; g.stroke();

  // ---- the floating sea: a heavy lens of sea ink with bone foam and dripping threads
  const ox = portrait ? W * 0.62 : W * 0.58, oy = H * 0.13, ow = (portrait ? W * 0.7 : W * 0.5), oh = 46 * S;
  g.fillStyle = '#1e4a50'; g.beginPath(); g.ellipse(ox, oy, ow / 2, oh, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#163a40'; g.beginPath(); g.ellipse(ox, oy + oh * 0.35, ow / 2 * 0.97, oh * 0.65, 0, 0, Math.PI); g.fill();
  g.strokeStyle = 'rgba(220,211,188,.75)'; g.lineWidth = 2 * S;
  g.beginPath(); g.ellipse(ox, oy, ow / 2, oh, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(220,211,188,${0.2 + r() * 0.3})`; g.beginPath(); g.ellipse(ox + (r() - 0.5) * ow * 0.3, oy - oh * 0.3, ow * (0.15 + r() * 0.2), oh * 0.25, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  for (let k = 0; k < 14; k++) {   // threads of water falling back to earth
    const x = ox + (r() - 0.5) * ow * 0.85, y0 = oy + oh * 0.8, len = (80 + r() * 260) * S;
    g.strokeStyle = `rgba(30,74,80,${0.35 + r() * 0.4})`; g.lineWidth = (1 + r() * 3) * S;
    g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + 6 * S, y0 + len * 0.3, x - 6 * S, y0 + len * 0.6, x + (r() - 0.5) * 10 * S, y0 + len); g.stroke();
  }

  // ---- far mesas, each ring paler
  const ridge = (y, amp, col, step) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    let h = y;
    for (let x = 0; x <= W + step; x += step) { if (r() < 0.25) h = y - r() * amp; g.lineTo(x, h); g.lineTo(x + step * (0.3 + r() * 0.4), h); }
    g.lineTo(W, H); g.fill();
  };
  ridge(H * 0.5, 40 * S, '#b39c7c', 40 * S);
  ridge(H * 0.55, 60 * S, '#8c6d4c', 55 * S);

  // ---- canyon walls: strata in ochre and rust, dark lines at each boundary, framing the mouth
  const wall = (side) => {
    const x0 = side < 0 ? 0 : W, inner = side < 0 ? mx - mw * (portrait ? 1.1 : 2.6) : mx + mw * (portrait ? 1.1 : 1.9);
    const cols = ['#9c5a32', '#b9823f', '#8e4f2c', '#c79a62', '#7a4127', '#a86c3c'];
    let y = H * 0.2;
    const pts = [];
    for (let k = 0; k <= 14; k++) { const t = k / 14, yy = H * 0.16 + t * H * 0.84; pts.push([inner + side * (Math.pow(1 - t, 1.6) * W * 0.12 + (r() - 0.5) * 14 * S), yy]); }
    g.save(); g.beginPath(); g.moveTo(x0, 0); g.lineTo(pts[0][0], 0); for (const [x, yy] of pts) g.lineTo(x, yy); g.lineTo(x0, H); g.closePath(); g.clip();
    for (let i = 0; y < H; i++) {
      const hh = (30 + r() * 60) * S;
      g.fillStyle = cols[i % cols.length]; g.fillRect(0, y, W, hh + 2);
      g.strokeStyle = 'rgba(20,16,14,.55)'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 30 * S) g.lineTo(x, y + (r() - 0.5) * 4 * S); g.stroke();
      y += hh;
    }
    g.fillStyle = 'rgba(20,16,14,.18)'; g.fillRect(0, 0, W, H);
    // hatch the shade side
    hatch(g, r, 0, 0, W, H, 9 * S, side < 0 ? 0.9 : -0.9, 'rgba(20,16,14,.28)', S);
    // a column of light on the sun side
    g.restore();
    g.strokeStyle = 'rgba(20,16,14,.8)'; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(pts[0][0], 0); for (const [x, yy] of pts) g.lineTo(x, yy); g.stroke();
  };
  // canyon floor
  const fl = g.createLinearGradient(0, H * 0.55, 0, H);
  fl.addColorStop(0, '#a88a62'); fl.addColorStop(1, '#4a3424');
  g.fillStyle = fl; g.fillRect(0, H * 0.58, W, H);
  hatch(g, r, 0, H * 0.75, W, H * 0.25, 10 * S, 0.15, 'rgba(20,16,14,.22)', S);
  // the cliff the mouth is cut into: a jagged face of strata, lit from the torch side
  const cliff = [];
  const cpts = [[-2.3, 1.6], [-2.0, -1.0], [-1.6, -1.2], [-1.2, -1.5], [-0.7, -1.45], [-0.3, -1.75], [0.2, -1.6], [0.7, -1.68], [1.2, -1.35], [1.6, -1.1], [1.9, -0.6], [2.2, 1.6]];
  for (const [u, v] of cpts) cliff.push([mx + u * mw + (r() - 0.5) * 10 * S, v > 1 ? H : my + v * mh + (r() - 0.5) * 8 * S]);
  g.save(); g.beginPath(); g.moveTo(cliff[0][0], cliff[0][1]); for (const [x, y] of cliff) g.lineTo(x, y); g.closePath(); g.clip();
  { let y = my - mh * 1.9; const cc = ['#5e3c28', '#6e4630', '#4e3122', '#7a5034', '#553626'];
    for (let i = 0; y < H; i++) { const hh = (14 + r() * 26) * S; g.fillStyle = cc[i % cc.length]; g.fillRect(0, y, W, hh + 2);
      g.strokeStyle = 'rgba(20,16,14,.5)'; g.lineWidth = 1.6 * S; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 24 * S) g.lineTo(x, y + (r() - 0.5) * 5 * S); g.stroke(); y += hh; } }
  const side = g.createLinearGradient(mx - mw * 2.3, 0, mx + mw * 2.2, 0);
  side.addColorStop(0, 'rgba(14,11,10,.85)'); side.addColorStop(0.55, 'rgba(14,11,10,.35)'); side.addColorStop(0.8, 'rgba(255,150,70,.06)'); side.addColorStop(1, 'rgba(14,11,10,.5)');
  g.fillStyle = side; g.fillRect(0, 0, W, H);
  hatch(g, r, mx - mw * 2.4, my - mh * 1.9, mw * 2.6, H, 6 * S, 1.1, 'rgba(14,11,10,.45)', S);
  hatch(g, r, mx - mw * 2.4, my - mh * 1.9, mw * 1.6, H, 6 * S, -1.1, 'rgba(14,11,10,.35)', S);
  g.strokeStyle = 'rgba(14,11,10,.75)'; g.lineWidth = 2 * S;   // cracks
  for (let k = 0; k < 9; k++) { let x = mx + (r() - 0.5) * mw * 3.6, y = my - mh * (0.6 + r() * 1.1); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (r() - 0.5) * 22 * S; y += (10 + r() * 22) * S; g.lineTo(x, y); } g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(14,11,10,.9)'; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(cliff[0][0], cliff[0][1]); for (const [x, y] of cliff) g.lineTo(x, y); g.stroke();
  // roots hanging over the lip
  g.strokeStyle = 'rgba(30,22,16,.85)';
  for (let k = 0; k < 16; k++) { const x = mx + (r() - 0.6) * mw * 2.6, y = my - mh * (1.15 + r() * 0.3), l = (30 + r() * 90) * S; g.lineWidth = (0.8 + r() * 1.8) * S; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 6 * S, y + l * 0.4, x - 8 * S, y + l * 0.7, x + (r() - 0.5) * 12 * S, y + l); g.stroke(); }
  wall(-1); wall(1);

  // ---- the mouth of the Hollow: ragged, black, teeth of stone along the top
  const mouth = [];
  for (let k = 0; k <= 40; k++) {
    const t = k / 40, a = Math.PI * (1 - t);
    const rx = mw * (1 + (r() - 0.5) * 0.08), ry = mh * (1.05 + (r() - 0.5) * 0.1);
    mouth.push([mx + Math.cos(a) * rx, my + mh * 0.1 - Math.sin(a) * ry * (0.75 + 0.25 * Math.sin(t * Math.PI))]);
  }
  mouth.push([mx + mw * 1.05, my + mh * 0.55], [mx - mw * 1.02, my + mh * 0.55]);
  g.fillStyle = '#0b0a0e'; g.beginPath(); g.moveTo(mouth[0][0], mouth[0][1]); for (const [x, y] of mouth) g.lineTo(x, y); g.closePath(); g.fill();
  const depth = g.createRadialGradient(mx, my + mh * 0.2, mw * 0.2, mx, my + mh * 0.1, mw * 1.2);
  depth.addColorStop(0, 'rgba(0,0,0,0)'); depth.addColorStop(1, 'rgba(60,40,28,.35)');
  g.save(); g.clip(); g.fillStyle = depth; g.fillRect(mx - mw * 1.2, my - mh * 1.2, mw * 2.4, mh * 2);
  beasts(g, r, (x, y) => [mx + x * mw, my + y * mh], S);
  g.restore();
  // stone teeth hanging from the lip
  g.fillStyle = '#3a271c';
  for (let k = 3; k < 38; k += 2 + Math.floor(r() * 3)) { const [x, y] = mouth[k], l = (10 + r() * 34) * S, w = (4 + r() * 6) * S; g.beginPath(); g.moveTo(x - w, y - 2 * S); g.lineTo(x + w, y - 2 * S); g.lineTo(x + (r() - 0.5) * 4 * S, y + l); g.fill(); }
  // rubble at the threshold
  for (let k = 0; k < 26; k++) { const x = mx + (r() - 0.5) * mw * 3.2, y = my + mh * (0.5 + r() * 0.35), w = (6 + r() * 20) * S; g.fillStyle = r() < 0.5 ? '#3a281c' : '#5a3e2a'; g.beginPath(); g.ellipse(x, y, w, w * 0.5, 0, Math.PI, 0); g.fill(); }

  // ---- one torch at the mouth: the only real light
  const fx = mx + mw * 1.3, fy = my - mh * 0.15;
  const glow = g.createRadialGradient(fx, fy, 2, fx, fy, 260 * S);
  glow.addColorStop(0, 'rgba(255,154,69,.55)'); glow.addColorStop(0.35, 'rgba(255,154,69,.18)'); glow.addColorStop(1, 'rgba(255,154,69,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = glow; g.fillRect(fx - 300 * S, fy - 300 * S, 600 * S, 600 * S); g.globalCompositeOperation = 'source-over';
  g.strokeStyle = '#2a1c12'; g.lineWidth = 5 * S; g.beginPath(); g.moveTo(fx + 10 * S, fy + 70 * S); g.lineTo(fx, fy + 6 * S); g.stroke();
  const flame = (x, y, s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 30 * s); g.bezierCurveTo(x + 12 * s, y - 12 * s, x + 10 * s, y + 6 * s, x, y + 8 * s); g.bezierCurveTo(x - 10 * s, y + 6 * s, x - 12 * s, y - 12 * s, x, y - 30 * s); g.fill(); };
  flame(fx, fy, S * 1.3, '#ff7a2a'); flame(fx, fy + 2 * S, S * 0.8, '#ffb468'); flame(fx, fy + 4 * S, S * 0.4, '#fff0c8');

  // ---- left side darkened for the title and choices
  const shade = g.createLinearGradient(0, 0, portrait ? 0 : W * 0.55, portrait ? H * 0.55 : 0);
  shade.addColorStop(0, 'rgba(20,16,14,.95)'); shade.addColorStop(0.65, 'rgba(20,16,14,.72)'); shade.addColorStop(1, 'rgba(20,16,14,0)');
  g.fillStyle = shade; g.fillRect(0, 0, W, H);
  // paper grain and a plate border
  for (let k = 0; k < W * H / 220; k++) { g.fillStyle = r() < 0.5 ? `rgba(20,16,14,${r() * 0.14})` : `rgba(220,211,188,${r() * 0.06})`; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
  g.strokeStyle = 'rgba(220,211,188,.28)'; g.lineWidth = 1.5 * S; g.strokeRect(12 * S, 12 * S, W - 24 * S, H - 24 * S);
}

// The two of them in the mouth of the cave, as they are in play: the dark keeps nearly all of it. The torch reaches
// the edge of a long snout, two rows of needles and one eye; lower down, an elbow and more teeth. at(x, y): in half-widths and heights of the mouth.
const SKULL = [[-0.5, -0.34], [-0.58, -0.56], [-0.3, -0.61], [-0.12, -0.62], [0.0, -0.53], [0.34, -0.47], [0.74, -0.35], [0.82, -0.31], [0.74, -0.27], [0.2, -0.25], [-0.2, -0.28], [-0.4, -0.28], [-0.5, -0.34]];
function beasts(g, r, at, S) {
  const path = (pts) => { g.beginPath(); g.moveTo(...at(...pts[0])); for (let i = 1; i + 1 < pts.length; i += 2) g.quadraticCurveTo(...at(...pts[i]), ...at(...pts[i + 1])); };
  const lit = (x0, x1, dark, light) => { const c = g.createLinearGradient(at(x0, 0)[0], 0, at(x1, 0)[0], 0); c.addColorStop(0, dark); c.addColorStop(1, light); return c; };
  // needles from one point to another along a line, leaning a little, uneven
  const teeth = (x0, y0, x1, y1, n, len, lean, col) => {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.3 + r() * 0.4) / n, [x, y] = at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), l = len * (0.45 + r() * 0.65) * (0.65 + 0.35 * t) * S, w = (1.5 + r() * 1.3) * S;
      g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.quadraticCurveTo(x + w * 0.6, y + l * 0.5, x + lean * l, y + l); g.quadraticCurveTo(x - w * 0.9, y + l * 0.5, x - w, y); g.fill();
    }
  };
  // ---- the Listener, low behind: elbows above its back, a dome with no eyes
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(52,44,38,.8)';
  for (const [w, ...leg] of [[4.5, [-0.55, 0.26], [-0.84, -0.14], [-0.93, 0.5]]]) { g.lineWidth = w * S; g.beginPath(); g.moveTo(...at(...leg[0])); g.lineTo(...at(...leg[1])); g.lineTo(...at(...leg[2])); g.stroke(); }
  teeth(-0.62, 0.3, -0.2, 0.33, 15, 26, 0.05, 'rgba(150,130,100,.42)');
  // ---- the Stare: neck out of the dark, the skull across the mouth toward the light
  g.strokeStyle = lit(-0.8, -0.1, 'rgba(14,11,12,1)', 'rgba(26,21,20,1)'); g.lineWidth = 11 * S;
  g.beginPath(); g.moveTo(...at(-0.72, 0.1)); g.quadraticCurveTo(...at(-0.74, -0.34), ...at(-0.38, -0.44)); g.stroke();
  // lower jaw and what is in it
  path([[-0.42, -0.34], [-0.2, 0.06], [0.42, 0.34], [0.47, 0.37], [0.42, 0.39], [-0.1, 0.22], [-0.47, -0.24], [-0.47, -0.34], [-0.42, -0.34]]);
  g.fillStyle = lit(-0.2, 0.5, '#0f0c0d', '#4d3a2c'); g.fill();
  path([[-0.3, -0.26], [0.02, -0.1], [0.3, 0.24], [-0.06, 0.1], [-0.3, -0.26]]); g.fillStyle = lit(-0.25, 0.35, '#100809', '#4a1a17'); g.fill();
  teeth(-0.2, 0.02, 0.43, 0.345, 18, -40, -0.1, lit(-0.25, 0.45, '#241d1a', '#cdb88c'));
  // the skull
  path(SKULL);
  g.fillStyle = lit(0.0, 0.85, '#100d0e', '#4a382b'); g.fill();
  g.save(); g.clip(); g.strokeStyle = 'rgba(6,5,5,.6)'; g.lineWidth = 1.1 * S;   // folds in the hide, along the snout
  for (let k = 0; k < 26; k++) { const x = -0.45 + r() * 1.05, y = -0.64 + r() * 0.36; g.beginPath(); g.moveTo(...at(x, y)); g.quadraticCurveTo(...at(x + 0.06, y + (r() - 0.5) * 0.06), ...at(x + 0.08 + r() * 0.1, y + 0.02 + r() * 0.03)); g.stroke(); }
  // the torch along the ridge of the snout, brightest at the tip
  g.strokeStyle = lit(-0.15, 0.8, 'rgba(255,160,80,0)', 'rgba(255,176,100,.9)'); g.lineWidth = 5 * S; path([SKULL[4], ...SKULL.slice(5, 9)]); g.stroke();
  g.restore();
  g.strokeStyle = '#2c100e'; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(...at(-0.3, -0.275)); g.quadraticCurveTo(...at(0.2, -0.24), ...at(0.74, -0.275)); g.stroke();
  teeth(-0.3, -0.27, 0.75, -0.275, 30, 58, 0.03, lit(-0.35, 0.75, '#2c2420', '#e2cfa6'));
  // the eye: amber, deep under a slanting lid
  const [ex, ey] = at(0.0, -0.455), burn = g.createRadialGradient(ex, ey, 0, ex, ey, 22 * S); burn.addColorStop(0, 'rgba(255,150,50,.5)'); burn.addColorStop(1, 'rgba(255,130,30,0)');
  g.fillStyle = '#e8962e'; g.beginPath(); g.arc(ex, ey, 3.6 * S, 0, 7); g.fill(); g.fillStyle = '#0a0706'; g.beginPath(); g.arc(ex + 0.8 * S, ey + 0.6 * S, 1.2 * S, 0, 7); g.fill();
  g.fillStyle = '#100d0e'; g.beginPath(); g.moveTo(ex - 9 * S, ey - 7 * S); g.lineTo(ex + 9 * S, ey - 5 * S); g.lineTo(ex + 9 * S, ey + 0.6 * S); g.lineTo(ex - 9 * S, ey - 3 * S); g.fill();
  g.globalCompositeOperation = 'lighter'; g.fillStyle = burn; g.fillRect(ex - 22 * S, ey - 22 * S, 44 * S, 44 * S); g.globalCompositeOperation = 'source-over';
}

function inPoly() { return true; }
// Parallel ink strokes across a box, slightly wavering, broken now and then.
function hatch(g, r, x, y, w, h, gap, slope, col, S, keep) {
  g.strokeStyle = col; g.lineWidth = 1.1 * S; g.beginPath();
  for (let c = -h * Math.abs(slope); c < w + h * Math.abs(slope); c += gap * (0.8 + r() * 0.4)) {
    let px = x + c, py = y;
    g.moveTo(px, py);
    for (let t = 0; t < h; t += 40 * S) {
      px -= slope * 40 * S; py += 40 * S;
      if (r() < 0.08) g.moveTo(px, py); else g.lineTo(px + (r() - 0.5) * 1.5 * S, py);
    }
  }
  g.stroke();
}
