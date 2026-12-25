// What the drowned city left in its cellars: the Hollow maze as the service level of a city long dead, found by
// one torch. Steel ribs, pipe and cable runs, plates, dead wall boxes, bulkhead doorways, stencils and stripes,
// the torn banks of the bridge rooms, one thing to name in each part, and dust in the air.
// Science fiction shows in shapes and materials, never in light (design/art.md): every machine is dead and dark.
// Everything is placed by a seeded generator from the grid, so every player sees the same, and gathered into one
// mesh for each material and each part of the maze: a part that is far away is hidden and costs nothing.
// Movement goes by the grid, not by these models: nothing below 2.2 m stands further than 0.45 m out from a wall
// (checkDressing).
import * as THREE from 'three';
import { mulberry, clamp, sstep } from './util.js';
import { LOOK } from './look.js';
import {
  COLS, ROWS, CELL, HALL_Z, CLIMB_Z, GATES, EXIT, START, CHECKPOINTS, STONES, PITS, ROOM_ROOF, LOW_ROOF_ROW, BRIDGE_W,
  tileAt, cellX, cellZ, colOf, rowOf, inMaze, roomRow, stepToExit, distanceField, blocksBody, idx,
} from './maze.js';

// ------------------------------------------------------------------ noise
// 3D value noise for the rock and the grime (deterministic, so every player sees the same walls).
function hash3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ------------------------------------------------------------------ the parts of the maze
// Each part has its own look, so the player knows where he is. The rows follow the gates and the bridge rooms.
// tide: how high the water stood there (metres): the bulkhead doors kept each part at its own level.
// lined: cast walls of the old city (false: bare rock). rough: how far the wall is pushed in and out.
const gateRow = GATES.map(([, r]) => r), cpAfter = (r) => Math.min(...CHECKPOINTS.map(([, cr]) => cr).filter((cr) => cr > r));
export const PARTS = [
  { key: 'hall', name: 'the first hall and the passage to the cage', r0: 0, r1: cpAfter(gateRow[0]), tide: 0.55, lined: true, rough: 0.55, mark: 'the stopped clock' },
  { key: 'tunnel', name: "the sleeper's corridors", r1: cpAfter(gateRow[1]), tide: 1.25, lined: true, rough: 0.5, mark: 'the fan' },
  { key: 'switch', name: 'the first galleries', r1: gateRow[2], tide: 1.25, lined: true, rough: 0.4, mark: 'the switchboard' },
  { key: 'cistern', name: 'the first bridge room', r1: gateRow[3], tide: 2.1, lined: true, rough: 0.9, mark: 'the hook' },
  { key: 'pump', name: 'the second galleries', r1: gateRow[4] - 3, tide: 2.7, lined: true, rough: 0.6, mark: 'the tanks' },
  { key: 'door', name: 'the last door', r1: gateRow[4], tide: 2.7, lined: true, rough: 0.4, mark: 'the vault door' },
  { key: 'shaft', name: 'the second bridge room', r1: gateRow[5], tide: 2.1, lined: true, rough: 0.9, mark: 'the lift' },
  { key: 'out', name: 'the last chamber', r1: ROWS - 1, tide: 0.4, lined: true, rough: 0.5, mark: 'the hanging boots' },
];
PARTS.forEach((p, i) => { if (i) p.r0 = PARTS[i - 1].r1 + 1; p.i = i; });
export const partOf = (r) => PARTS.find((p) => r <= p.r1) || PARTS[PARTS.length - 1];
// The side walls of the first hall are cast like the rest, but rougher and bare: nothing hangs on them.
export const wallKind = (wallRow, openRow) => { const p = partOf(openRow); return p.i === 0 && wallRow < GATES[0][1] ? { ...p, rough: 1.1, bare: true } : p; };

// How the stone of a wall is tinted at a point: damp patches, runs from the roof, soot under it, and the mark the
// water left, dark and green below, a pale crust along it. Returns a multiplier for each of red, green and blue.
const TINT = [0, 0, 0];
export function wallTint(x, y, z, tide, lined, roof = 5) {
  let k = 0.8 + 0.34 * noise3(x * 0.31, y * 0.4, z * 0.31), g = 1, b = 1;
  const run = Math.max(0, noise3(x * 2.3 + 3, 0.5, z * 2.3 + 9) - 0.46) * 2.6;          // water has run down here
  k *= 1 - 0.55 * run * clamp((y - tide) / Math.max(0.5, roof - tide) + 0.25, 0, 1);
  if (y > roof - 0.75 && roof < 6) k *= 0.72;                                              // soot under the low roof
  if (y > 7) k *= Math.max(0.35, 1 - (y - 7) / 30);
  const d = y - tide;
  if (d < -0.02) { const deep = lined ? 0.56 : 0.66; k *= deep + 0.14 * noise3(x * 0.8, y * 1.3, z * 0.8); g = 1.1; b = 1.06; if (y < 0.3) k *= 0.8; }
  else if (d < 0.09) { k *= lined ? 1.42 : 1.2; g = 1.0; b = 0.94; }
  TINT[0] = k; TINT[1] = k * g; TINT[2] = k * b; return TINT;
}

// ------------------------------------------------------------------ painted canvas textures (built once)
const made = {};
const once = (key, make) => (made[key] ||= make());
// Value noise that repeats every P cells, for canvases that tile.
function tileNoise(seed, P) {
  const r = mulberry(seed), g = new Float32Array(P * P); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % P) + P) % P, x1 = (x0 + 1) % P, y0 = ((iy % P) + P) % P, y1 = (y0 + 1) % P;
    const a = g[y0 * P + x0], b = g[y0 * P + x1], c = g[y1 * P + x0], d = g[y1 * P + x1];
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
}
function canvasTexture(c, colour = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// A line drawn again on the other side wherever it leaves the canvas, so the texture tiles.
const tiled = (g, size, draw) => { for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) { g.save(); g.translate(ox, oy); draw(); g.restore(); } };

// Cast walls of the old city: panels two metres wide and one high, a joint between them, tie holes near their
// corners with rust under some, fine grain, pores and hairline cracks. One canvas is four metres (sampled at 0.25),
// so the joints fall on the cells. The two wall directions are sampled half a panel out of step (look.js), which
// reads as the bond of the panels. Nothing in it marks one panel out, or it would come back on every panel: what
// is large on a wall, the damp and the water mark, is in the vertices, and its cracks and stains are painted on.
// Mid-grey: the material sets the colour.
export const castTexture = (size = 512) => once('cast' + size, () => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), r = mulberry(41);
  const n1 = tileNoise(11, 4), n2 = tileNoise(12, 16), n3 = tileNoise(13, 160), n4 = tileNoise(14, 48), k = size / 512;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, panel = (Math.floor(u * 2 + 0.5) % 2) * 4 + Math.floor(v * 4);
    const m = 1 + ((panel * 5) % 7 - 3) * 0.011 + (n1(u * 4, v * 4) - 0.5) * 0.13 + (n2(u * 16, v * 16) - 0.5) * 0.1 + (n4(u * 48, v * 48) - 0.5) * 0.08 + (n3(u * 160, v * 160) - 0.5) * 0.15, i = (y * size + x) * 4;
    img.data[i] = Math.min(255, 182 * m); img.data[i + 1] = Math.min(255, 180 * m); img.data[i + 2] = Math.min(255, 176 * m); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const dot = (x, y, s, dark) => { g.fillStyle = 'rgba(236,228,210,0.3)'; g.beginPath(); g.arc(x + 0.8 * k, y + 0.8 * k, s * 1.15, 0, 7); g.fill(); g.fillStyle = `rgba(20,16,14,${dark})`; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); };
  for (let i = 0; i < 620; i++) dot(r() * size, r() * size, (0.5 + r() * r() * 1.9) * k, 0.25 + r() * 0.4);   // pores
  for (const at of [0.25, 0.75]) { const x = at * size; g.fillStyle = 'rgba(20,16,14,0.72)'; g.fillRect(x - 1.5 * k, 0, 3 * k, size); g.fillStyle = 'rgba(236,228,210,0.2)'; g.fillRect(x + 1.5 * k, 0, 1.2 * k, size); }
  for (let j = 0; j < 4; j++) { const y = j * size / 4 + 1; g.fillStyle = 'rgba(20,16,14,0.6)'; g.fillRect(0, y - k, size, 2 * k); g.fillStyle = 'rgba(236,228,210,0.18)'; g.fillRect(0, y + k, size, 1.2 * k); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) for (const [du, dv] of [[0.06, 0.07], [0.44, 0.07], [0.06, 0.18], [0.44, 0.18]]) {   // tie holes near the corners of each panel
    const x = ((i * 0.5 + 0.25 + du) % 1) * size, y = (j * 0.25 + dv) * size;
    if (r() < 0.12) { const len = (6 + r() * 12) * k, run = g.createLinearGradient(0, y, 0, y + len); run.addColorStop(0, 'rgba(70,38,24,0.22)'); run.addColorStop(1, 'rgba(70,38,24,0)'); g.fillStyle = run; g.fillRect(x - 2 * k, y, 4 * k, len); }
    dot(x, y, 3.1 * k, 0.88);
  }
  return canvasTexture(c);
});

// The floor of the cellars: poured slabs two metres square, broken: cracks run across them, corners are chipped
// off, each has its own tone. Dark still water lies between them, along the joints and the cracks and in a low
// place here and there. The joints fall a metre either side of the middle of a cell.
// Alpha marks the water (low = wet and mirror-like), as in the floor texture of look.js. wet: how much of the
// floor is under water (0.2: a fifth).
export const slabTexture = (size = 512, wet = 0.2) => once('slab' + size + wet, () => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = mulberry(57), k = size / 512;
  const n1 = tileNoise(21, 6), n2 = tileNoise(22, 24), n3 = tileNoise(23, 96), nw = tileNoise(24, 3), nj = tileNoise(25, 10);
  // cracks first, as lines of points: the water follows them
  const cracks = [];
  for (let i = 0; i < 11; i++) {
    let x = r() * size, y = r() * size, a = r() * 6.28; const pts = [[x, y]];
    for (let j = 0, n = 8 + Math.floor(r() * 14); j < n; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 11 * k; y += Math.sin(a) * 11 * k; pts.push([x, y]); }
    cracks.push({ pts, wide: 0.8 + r() * 1.6, wet: r() < 0.55 });
  }
  const near = new Float32Array(size * size).fill(99);   // how far each point is from a wet crack, in pixels
  for (const { pts, wet: w } of cracks) if (w) for (let j = 0; j < pts.length - 1; j++) for (let t = 0; t <= 1; t += 0.12) {
    const px = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, py = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t, R = Math.ceil(12 * k);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = ((Math.round(px) + dx) % size + size) % size, yy = ((Math.round(py) + dy) % size + size) % size, d = Math.hypot(dx, dy), q = yy * size + xx; if (d < near[q]) near[q] = d; }
  }
  const img = g.createImageData(size, size), water = new Uint8Array(size * size), level = 0.42 + wet * 0.9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    const du = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) * size, dv = Math.min(Math.abs(v - 0.25), Math.abs(v - 0.75)) * size, joint = Math.min(du, dv);
    const low = nw(u * 3, v * 3), ragged = nj(u * 10, v * 10) * 0.6 + n2(u * 24, v * 24) * 0.4;
    // water: where the ground is low it spreads out from the joints and the cracks; a little stands in the lowest places
    const reach = Math.max(0, (level - low) * 60 * k) * (0.35 + ragged), depth = Math.max(reach - Math.min(joint, near[y * size + x] * 1.2), (level - 0.36 - low) * 90 * k * ragged);
    const wetness = Math.max(0, Math.min(1, depth / (2.5 * k)));
    const slab = (Math.floor(u * 2 + 0.5) % 2) * 2 + (Math.floor(v * 2 + 0.5) % 2);
    const m = (1 + (n1(u * 6, v * 6) - 0.5) * 0.2 + (n2(u * 24, v * 24) - 0.5) * 0.14 + (n3(u * 96, v * 96) - 0.5) * 0.12 + [0.05, -0.06, -0.01, 0.07][slab]) * (1 - 0.86 * wetness) * (depth > -3 * k && wetness === 0 ? 0.82 : 1);   // a damp rim round the water
    img.data[i] = Math.min(255, 186 * m); img.data[i + 1] = Math.min(255, 180 * m); img.data[i + 2] = Math.min(255, 170 * m); img.data[i + 3] = 255 - Math.round(wetness * 235);
    water[y * size + x] = wetness > 0.5 ? 1 : 0;
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';   // paint only where the canvas is, and keep the water's alpha
  for (const at of [0.25, 0.75]) for (const across of [false, true]) {
    const p = at * size;
    g.fillStyle = 'rgba(20,16,14,0.8)'; if (across) g.fillRect(0, p - 1.5 * k, size, 3 * k); else g.fillRect(p - 1.5 * k, 0, 3 * k, size);
    g.fillStyle = 'rgba(232,224,206,0.14)'; if (across) g.fillRect(0, p + 1.5 * k, size, 1.5); else g.fillRect(p + 1.5 * k, 0, 1.5, size);
    for (let i = 0; i < 30; i++) {   // chips along the joint
      const q = r() * size, s = (2 + r() * 6) * k, off = (r() - 0.5) * 3 * k; g.fillStyle = `rgba(20,16,14,${0.4 + r() * 0.4})`;
      g.beginPath(); if (across) { g.moveTo(q - s, p + off); g.lineTo(q + s, p + off); g.lineTo(q + (r() - 0.5) * s, p + off + (r() < 0.5 ? -1 : 1) * s * 1.2); } else { g.moveTo(p + off, q - s); g.lineTo(p + off, q + s); g.lineTo(p + off + (r() < 0.5 ? -1 : 1) * s * 1.2, q + (r() - 0.5) * s); } g.fill();
    }
  }
  for (const cu of [0.25, 0.75]) for (const cv of [0.25, 0.75]) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {   // corners broken off the slabs
    if (r() < 0.45) continue;
    const x = cu * size, y = cv * size, a = (10 + r() * 30) * k, b = (10 + r() * 30) * k;
    g.fillStyle = `rgba(24,19,16,${0.55 + r() * 0.3})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + sx * a, y); g.lineTo(x + sx * a * 0.5, y + sy * b * 0.45); g.lineTo(x, y + sy * b); g.fill();
    g.strokeStyle = 'rgba(232,224,206,0.2)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + sx * a, y); g.lineTo(x + sx * a * 0.5, y + sy * b * 0.45); g.lineTo(x, y + sy * b); g.stroke();
  }
  g.lineCap = 'round';
  for (const { pts, wide } of cracks) {
    tiled(g, size, () => { g.beginPath(); pts.forEach(([px, py], j) => (j ? g.lineTo(px, py) : g.moveTo(px, py))); g.strokeStyle = 'rgba(20,16,14,0.8)'; g.lineWidth = wide * k; g.stroke(); g.save(); g.translate(1.2, 1.2); g.strokeStyle = 'rgba(232,224,206,0.12)'; g.lineWidth = 1; g.stroke(); g.restore(); });
  }
  for (let i = 0; i < 1800; i++) { const x = Math.floor(r() * size), y = Math.floor(r() * size); if (water[y * size + x]) continue; g.fillStyle = r() < 0.6 ? `rgba(20,16,14,${r() * 0.4})` : `rgba(232,224,206,${r() * 0.16})`; const sz = 1 + r() * 1.6 * k; g.fillRect(x, y, sz, sz); }
  g.globalCompositeOperation = 'source-over';
  return canvasTexture(c);
});

// Paint, as the old city left it: one sheet of stencil letters, numbers, arrows, stripes, stains and the cracks of
// a dead screen. White on black, used as the alpha of a decal; the colour comes from the vertices.
// SIGN[name] = [u0, v0, u1, v1] on the sheet.
const SHEET_W = 1024, SHEET_H = 512, GW = 64, GH = 104;
// Strokes on a grid four wide and six high (y down). cut: where the stencil's bridge goes ('v' down the middle, 'h' across).
const GLYPHS = {
  0: ['v', [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  1: ['h', [[0.8, 1.2], [2, 0], [2, 6]], [[0.8, 6], [3.2, 6]]],
  2: ['v', [[0, 1], [1, 0], [3, 0], [4, 1], [4, 2.2], [0, 6], [4, 6]]],
  3: ['v', [[0, 0], [4, 0], [2, 2.6], [3, 2.6], [4, 3.6], [4, 5], [3, 6], [1, 6], [0, 5]]],
  4: ['h', [[3, 6], [3, 0], [0, 4], [4, 4]]],
  5: ['v', [[4, 0], [0, 0], [0, 2.6], [3, 2.6], [4, 3.6], [4, 5], [3, 6], [0, 6]]],
  6: ['v', [[4, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.6], [3, 2.8], [0, 2.8]]],
  7: ['h', [[0, 0], [4, 0], [1.6, 6]]],
  8: ['v', [[1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0]], [[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
  9: ['v', [[0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2.4], [1, 3.2], [4, 3.2]]],
  A: ['h', [[0, 6], [0, 2], [2, 0], [4, 2], [4, 6]], [[0, 4.2], [4, 4.2]]],
  B: ['v', [[0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [0, 6], [0, 0]]],
  C: ['v', [[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]],
  D: ['v', [[0, 0], [3, 0], [4, 1], [4, 5], [3, 6], [0, 6], [0, 0]]],
  E: ['v', [[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  K: ['h', [[0, 0], [0, 6]], [[4, 0], [0, 3.4], [4, 6]]],
  N: ['h', [[0, 6], [0, 0], [4, 6], [4, 0]]],
  P: ['v', [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.4], [3, 3.4], [0, 3.4]]],
  S: ['v', [[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  T: ['h', [[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  V: ['', [[0, 0], [2, 6], [4, 0]]],
  X: ['', [[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  '-': ['', [[0.7, 3], [3.3, 3]]],
  '>': ['', [[0, 3], [3.6, 3]], [[2.2, 1.2], [4, 3], [2.2, 4.8]]],
  '^': ['', [[2, 6], [2, 0.4]], [[0.2, 2.2], [2, 0.2], [3.8, 2.2]]],
  '!': ['', [[2, 0.2], [4, 5.8], [0, 5.8], [2, 0.2]], [[2, 2.3], [2, 4]], [[2, 4.9], [2, 5]]],   // a warning triangle
  '~': ['', [[0, 2.2], [1, 1.5], [2, 2.2], [3, 2.9], [4, 2.2]], [[0, 4.4], [1, 3.7], [2, 4.4], [3, 5.1], [4, 4.4]]],   // water
};
export const SIGN = {};
const GLYPH_KEYS = Object.keys(GLYPHS);
GLYPH_KEYS.forEach((ch, i) => { const x = (i % 16) * GW, y = Math.floor(i / 16) * GH; SIGN[ch] = [(x + 3) / SHEET_W, 1 - (y + GH - 3) / SHEET_H, (x + GW - 3) / SHEET_W, 1 - (y + 3) / SHEET_H]; });
const cellUV = (x, y, w, h) => [x / SHEET_W, 1 - (y + h) / SHEET_H, (x + w) / SHEET_W, 1 - y / SHEET_H];
Object.assign(SIGN, {
  stripes: cellUV(4, 324, 248, 56), line: cellUV(4, 392, 248, 24), blob: cellUV(260, 324, 120, 120), stain: cellUV(388, 324, 120, 120),
  run: cellUV(516, 324, 56, 180), cracks: cellUV(580, 324, 120, 120), ghost: cellUV(708, 324, 120, 90), solid: cellUV(840, 330, 24, 24),
  soft: cellUV(876, 324, 64, 64), grid: cellUV(708, 420, 120, 84), scuff: cellUV(4, 424, 248, 80),
});
export const signTexture = () => once('sign', () => {
  const c = document.createElement('canvas'); c.width = SHEET_W; c.height = SHEET_H;
  const g = c.getContext('2d'), r = mulberry(73);
  g.fillStyle = '#000'; g.fillRect(0, 0, SHEET_W, SHEET_H);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'butt'; g.lineJoin = 'miter';
  GLYPH_KEYS.forEach((ch, i) => {
    const [cut, ...strokes] = GLYPHS[ch], x0 = (i % 16) * GW + 12, y0 = Math.floor(i / 16) * GH + 13, sx = (GW - 24) / 4, sy = (GH - 26) / 6;
    g.lineWidth = 9.5;
    for (const s of strokes) { g.beginPath(); s.forEach(([x, y], j) => (j ? g.lineTo(x0 + x * sx, y0 + y * sy) : g.moveTo(x0 + x * sx, y0 + y * sy))); g.stroke(); }
    g.fillStyle = '#000';
    if (cut === 'v') g.fillRect(x0 + 2 * sx - 2.5, y0 - 8, 5, GH); else if (cut === 'h') g.fillRect(x0 - 8, y0 + 3 * sy - 2.5, GW, 5);
    g.fillStyle = '#fff';
  });
  // hazard stripes, leaning; a solid lane line; both worn below
  { const [x, y, w, h] = [4, 324, 248, 56]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); for (let i = -2; i < 9; i++) { g.beginPath(); g.moveTo(x + i * 62, y + h); g.lineTo(x + i * 62 + 31, y + h); g.lineTo(x + i * 62 + 31 + h, y); g.lineTo(x + i * 62 + h, y); g.fill(); } g.restore(); }
  g.fillRect(4, 396, 248, 16);
  // scuffed paint: a band rubbed thin
  { const [x, y, w, h] = [4, 424, 248, 80]; for (let i = 0; i < 520; i++) { g.globalAlpha = 0.25 + r() * 0.6; g.fillRect(x + r() * (w - 14), y + 8 + r() * (h - 18), 3 + r() * 12, 1 + r() * 2.5); } g.globalAlpha = 1; }
  // soft blobs for stains and for the dark an object leaves on the wall behind it
  const blob = (x, y, w, h, lumps) => { for (let i = 0; i < lumps; i++) { const cx = x + w * (0.3 + r() * 0.4), cy = y + h * (0.3 + r() * 0.4), s = Math.min(w, h) * (0.16 + r() * 0.14), gr = g.createRadialGradient(cx, cy, 0, cx, cy, s); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); } g.fillStyle = '#fff'; };
  blob(260, 324, 120, 120, 9); blob(388, 324, 120, 120, 16);
  { const gr = g.createRadialGradient(908, 356, 0, 908, 356, 31); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(876, 324, 64, 64); g.fillStyle = '#fff'; }
  // a run of rust or damp down a wall
  for (let i = 0; i < 7; i++) { const x = 524 + r() * 36, top = 326 + r() * 30, len = 60 + r() * 110, w = 2 + r() * 5, gr = g.createLinearGradient(0, top, 0, top + len); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, top, w, len); }
  g.fillStyle = '#fff'; g.fillRect(840, 330, 24, 24);
  // the cracks of a dead screen: a star from one blow, and a ring
  g.lineWidth = 1.3; g.lineCap = 'round';
  { const cx = 580 + 44, cy = 324 + 52; for (let i = 0; i < 11; i++) { let a = i / 11 * 6.28 + r() * 0.4, x = cx, y = cy; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 7; s++) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 10; y += Math.sin(a) * 10; g.lineTo(Math.max(582, Math.min(698, x)), Math.max(326, Math.min(442, y))); } g.stroke(); }
    g.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.28, rad = 13 + r() * 5; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } g.stroke(); }
  // what a screen showed for the last time, burnt in: a frame, some lines of text, a bar
  g.lineWidth = 2; g.strokeRect(714, 330, 108, 78);
  for (let i = 0; i < 6; i++) g.fillRect(722, 340 + i * 10, 20 + r() * 60, 3);
  g.fillRect(722, 400 - 6, 70, 5);
  // a keypad or a rack of switches
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) g.fillRect(712 + i * 19, 424 + j * 19, 13, 13);
  // wear: the paint is rubbed off in specks (not the soft stains)
  g.fillStyle = '#000';
  for (let i = 0; i < 9000; i++) { const x = r() * SHEET_W, y = r() * 316; g.globalAlpha = r(); g.fillRect(x, y, 1 + r() * 3, 1 + r() * 3); }
  for (let i = 0; i < 1500; i++) { g.globalAlpha = r(); g.fillRect(4 + r() * 248, 324 + r() * 90, 1 + r() * 4, 1 + r() * 3); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
});

// ------------------------------------------------------------------ colours
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// A colour that turns to another in blotches of noise (rust on iron, verdigris on copper, dust on rubber), a little
// darker toward the floor. f: blotches per metre; at: how much of it has turned (0 none, 1 all).
const OUT = [0, 0, 0];
const skin = (base, bloom = base, { f = 1.3, at = 0.5, dark = 0.3 } = {}) => {
  const A = lin(base), B = lin(bloom);
  return (x, y, z, k = 1) => {
    const n = noise3(x * f + 17, y * f, z * f + 5), t = sstep(1 - at - 0.14, 1 - at + 0.14, n), m = k * (1 - dark * Math.max(0, noise3(x * 3.1, y * 3.1 + 9, z * 3.1) - 0.4)) * (y < 0.5 && y > -0.2 ? 0.75 + 0.5 * y : 1);
    OUT[0] = (A[0] + (B[0] - A[0]) * t) * m; OUT[1] = (A[1] + (B[1] - A[1]) * t) * m; OUT[2] = (A[2] + (B[2] - A[2]) * t) * m; return OUT;
  };
};
const flat = (hex, k = 1) => { const A = lin(hex).map((v) => v * k); return () => A; };
// Old plate iron: rust in large blotches with smaller ones in them, and thin runs of it drawn down by the water. Bluer
// than iron is, because the torch turns all of it orange.
const rusted = (base, bloom, dirt) => {
  const A = lin(base), B = lin(bloom), C = lin(dirt);
  return (x, y, z, k = 1) => {
    const n = noise3(x * 2.3 + 3, y * 2.1, z * 2.3) * 0.6 + noise3(x * 5.3, y * 4.6 + 8, z * 5.3) * 0.4, t = sstep(0.5, 0.62, n), run = sstep(0.55, 0.8, noise3(x * 9 + 1, y * 0.55, z * 9));
    const m = k * (0.72 + 0.5 * noise3(x * 2.1, y * 2.1 + 40, z * 2.1)) * (y > -0.2 && y < 0.5 ? 0.75 + 0.5 * y : 1);
    for (let i = 0; i < 3; i++) { const v = A[i] + (B[i] - A[i]) * t; OUT[i] = (v + (C[i] - v) * run * 0.65) * m; }
    return OUT;
  };
};
// Verdigris: bluer than the palette's, because the torch is the only light and it is orange. It still reads green.
const VERDIGRIS = 0x488f8c;
const INK = {
  iron: skin(0x4a4640, 0x6b4a34, { at: 0.42 }), steel: skin(0x56524c, 0x5e4534, { at: 0.3, f: 0.9 }), dark: skin(0x2a2826, 0x3a2e26, { at: 0.3 }),
  copper: skin(0x5e3a26, VERDIGRIS, { at: 0.36, f: 2.3, dark: 0.5 }), collar: skin(0x3a2a20, 0x6a4028, { at: 0.5, f: 4 }),
  hull: rusted(0x3f4751, 0x4d4038, 0x1c1816), hoop: rusted(0x3a3f46, 0x54382a, 0x1c1816), cord: skin(0xc9bd9e, 0x8b8069, { at: 0.35, f: 3, dark: 0.3 }), chalked: skin(0x7d745f, 0x4f473a, { at: 0.36, f: 4 }),
  yellow: skin(0xcdc468, 0x3a3428, { at: 0.34, f: 3.4 }),
  rubber: skin(0x1b1a19, 0x3b372f, { at: 0.3, f: 2.2, dark: 0.2 }), enamel: skin(0x74786c, 0x3c3832, { at: 0.34, f: 2.6 }), pale: skin(0xa39f92, 0x5a5348, { at: 0.3, f: 1.9 }),
  soot: flat(0x14100e), glass: flat(0x06080a), wood: skin(0x5c4028, 0x35261a, { at: 0.45, f: 2.4 }), oldwood: skin(0x4a3524, 0x2a1f17, { at: 0.5, f: 2.4 }),
  bone: skin(0xcfc4a8, 0x8a7d62, { at: 0.35, f: 5 }), concrete: skin(0x8a8880, 0x55514a, { at: 0.4, f: 1.6 }), rope: skin(0x3d3226, 0x241d17, { at: 0.5, f: 4 }), tin: skin(0x6a665c, 0x4a3a2c, { at: 0.4, f: 4 }),
};
const TINTS = { yellow: lin(0xcfc86c), green: lin(0x2f8f8a), bone: lin(0xd8cfb6), ochre: lin(0xc08a3e), soot: lin(0x0e0c0b), rust: lin(0x4a2a1c), damp: lin(0x1a1c1a), pale: lin(0x9c988a) };

// ------------------------------------------------------------------ gathering triangles
class Bin { constructor(uv) { this.pos = []; this.nor = []; this.col = []; this.uv = uv ? [] : null; this.idx = []; this.free = 0; this.checks = []; } }
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _bn = new THREE.Vector3(), _p = new THREE.Vector3();
// Triangles are gathered per part of the maze and per material ("bins"), each placed through the matrix `m`.
// Shapes are given in the frame of that matrix: for a wall, x runs along it (to the right as you face it), y is up
// and z comes out of it. shade: darker where a face is turned to the wall it hangs on, as if the wall shaded it.
class Kit {
  constructor() { this.bins = new Map(); this.m = new THREE.Matrix4(); this.e = this.m.elements; this.b = null; this.shade = true; this.free = false; }
  into(part, mat) { const key = part + ':' + mat; if (!this.bins.has(key)) this.bins.set(key, Object.assign(new Bin(mat === 'sign'), { part, mat })); this.b = this.bins.get(key); return this; }
  at(m) { this.m.copy(m); return this; }
  // One vertex: x,y,z and its normal in the frame; ink(wx, wy, wz, k) gives the colour. Returns its number.
  v(x, y, z, nx, ny, nz, ink, u, w) {
    const e = this.e, b = this.b, wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    const c = ink(wx, wy, wz, this.shade ? (0.7 + 0.3 * clamp(nz + 1, 0, 1)) * (0.62 + 0.38 * clamp(ny + 1, 0, 1)) : 1);
    b.pos.push(wx, wy, wz); b.nor.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz); b.col.push(c[0], c[1], c[2]);
    if (b.uv) b.uv.push(u, w);
    if (this.free) b.free++; else if (this.audit && wy > 0.06 && wy < 2.2) b.checks.push(wx, wy, wz);
    return b.pos.length / 3 - 1;
  }
  // A flat four-sided face, corners given anticlockwise as seen from outside.
  quad(p0, p1, p2, p3, ink) {
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); _b.set(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]); _n.crossVectors(_a, _b).normalize();
    const i = this.v(p0[0], p0[1], p0[2], _n.x, _n.y, _n.z, ink); this.v(p1[0], p1[1], p1[2], _n.x, _n.y, _n.z, ink); this.v(p2[0], p2[1], p2[2], _n.x, _n.y, _n.z, ink); this.v(p3[0], p3[1], p3[2], _n.x, _n.y, _n.z, ink);
    this.b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(p0, p1, p2, ink, both = false) {
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); _b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]); _n.crossVectors(_a, _b).normalize();
    const i = this.v(p0[0], p0[1], p0[2], _n.x, _n.y, _n.z, ink); this.v(p1[0], p1[1], p1[2], _n.x, _n.y, _n.z, ink); this.v(p2[0], p2[1], p2[2], _n.x, _n.y, _n.z, ink);
    this.b.idx.push(i, i + 1, i + 2);
    if (both) { const j = this.v(p0[0], p0[1], p0[2], -_n.x, -_n.y, -_n.z, ink); this.v(p1[0], p1[1], p1[2], -_n.x, -_n.y, -_n.z, ink); this.v(p2[0], p2[1], p2[2], -_n.x, -_n.y, -_n.z, ink); this.b.idx.push(j, j + 2, j + 1); }
  }
  // A box. skip: sides left out, as a string of letters from 'xXyYzZ' (small: the low side, capital: the high side).
  box(x0, x1, y0, y1, z0, z1, ink, skip = '') {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (!skip.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], ink);
    if (!skip.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], ink);
    if (!skip.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], ink);
    if (!skip.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ink);
    if (!skip.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], ink);
    if (!skip.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ink);
  }
  // A round bar along a line of points. rad: one radius, or one for each point. caps: 1 closes the start, 2 the end.
  tube(pts, rad, sides, ink, caps = 0) {
    const n = pts.length, b = this.b, first = b.pos.length / 3; let have = false;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.max(0, i - 1)], s = pts[Math.min(n - 1, i + 1)], r = typeof rad === 'number' ? rad : rad[i];
      _t.set(s[0] - q[0], s[1] - q[1], s[2] - q[2]).normalize();
      if (!have) { _n.set(0, 1, 0); if (Math.abs(_t.y) > 0.9) _n.set(0, 0, 1); have = true; }
      _n.addScaledVector(_t, -_n.dot(_t)).normalize(); _bn.crossVectors(_t, _n);
      for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), dx = _n.x * ca + _bn.x * sa, dy = _n.y * ca + _bn.y * sa, dz = _n.z * ca + _bn.z * sa; this.v(p[0] + dx * r, p[1] + dy * r, p[2] + dz * r, dx, dy, dz, ink); }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * sides + k, c = first + i * sides + (k + 1) % sides; b.idx.push(a, c, a + sides, c, c + sides, a + sides); }
    for (const end of [1, 2]) if (caps & end) {
      const i = end === 1 ? 0 : n - 1, p = pts[i], o = pts[end === 1 ? 1 : n - 2], r = typeof rad === 'number' ? rad : rad[i];
      _t.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]).normalize();
      const c0 = b.pos.length / 3, ring = first + i * sides;
      for (let k = 0; k < sides; k++) { const j = (ring + k) * 3; _p.set(b.pos[j], b.pos[j + 1], b.pos[j + 2]); this.raw(_p, _t, ink); }
      for (let k = 1; k < sides - 1; k++) { if (end === 1) b.idx.push(c0, c0 + k + 1, c0 + k); else b.idx.push(c0, c0 + k, c0 + k + 1); }
    }
  }
  // A vertex already in the world, with a normal in the frame (the caps of a tube).
  raw(w, nrm, ink) { const e = this.e, b = this.b, c = ink(w.x, w.y, w.z, 1); b.pos.push(w.x, w.y, w.z); b.nor.push(e[0] * nrm.x + e[4] * nrm.y + e[8] * nrm.z, e[1] * nrm.x + e[5] * nrm.y + e[9] * nrm.z, e[2] * nrm.x + e[6] * nrm.y + e[10] * nrm.z); b.col.push(c[0], c[1], c[2]); if (this.free) b.free++; }
  // A short round piece between two points (a flange, a hub, a can).
  drum(p0, p1, r, sides, ink) { this.tube([p0, p1], r, sides, ink, 3); }
  // A small pyramid standing on a face: a rivet or a bolt head. Its foot is in the plane z = z0 of the frame.
  stud(x, y, z0, s, ink) { const h = s * 0.7, p = [[x - s, y - s, z0], [x + s, y - s, z0], [x + s, y + s, z0], [x - s, y + s, z0]], top = [x, y, z0 + h]; for (let i = 0; i < 4; i++) this.tri(p[i], p[(i + 1) % 4], top, ink); }
  // A flat sheet in the plane z of the frame, cut small enough for its rust to show. out: 1 faces +z, -1 faces -z.
  sheet(x0, x1, y0, y1, z, ink, out = 1, step = 0.22) {
    const nx = Math.max(1, Math.round((x1 - x0) / step)), ny = Math.max(1, Math.round((y1 - y0) / step)), first = this.b.pos.length / 3, W = nx + 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) this.v(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z, 0, 0, out, ink);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = first + j * W + i, b = a + 1, c = a + W, d = c + 1; if (out > 0) this.b.idx.push(a, b, d, a, d, c); else this.b.idx.push(a, d, b, a, c, d); }
  }
  // Paint: a flat piece of the sign sheet, tinted. Corners anticlockwise from the lower left as seen from outside.
  decal(name, p0, p1, p2, p3, tint, alpha = 1) {
    const [u0, v0, u1, v1] = SIGN[name], ink = () => tint, keep = this.shade; this.shade = false;
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); _b.set(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]); _n.crossVectors(_a, _b).normalize();
    const i = this.v(p0[0], p0[1], p0[2], _n.x, _n.y, _n.z, ink, u0, v0); this.v(p1[0], p1[1], p1[2], _n.x, _n.y, _n.z, ink, u1, v0); this.v(p2[0], p2[1], p2[2], _n.x, _n.y, _n.z, ink, u1, v1); this.v(p3[0], p3[1], p3[2], _n.x, _n.y, _n.z, ink, u0, v1);
    this.b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.shade = keep;
    if (alpha !== 1) for (let k = 0; k < 4; k++) this.b.alpha = alpha;
  }
}
// The frame of a girder from p0 to p1: z runs along it, y is as near `up` as it can be.
const _m = new THREE.Matrix4();
function along(p0, p1, up = [0, 1, 0]) {
  _c.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]); const len = _c.length(); _c.divideScalar(len);
  _b.set(up[0], up[1], up[2]); _b.addScaledVector(_c, -_b.dot(_c)); if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0).addScaledVector(_c, -_c.x); _b.normalize();
  _a.crossVectors(_b, _c);
  return { m: new THREE.Matrix4().makeBasis(_a, _b, _c).setPosition(p0[0], p0[1], p0[2]), len };
}

// ------------------------------------------------------------------ the maze, dressed
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], UP = new THREE.Vector3(0, 1, 0);
const open = (c, r) => tileAt(c, r) !== '#';
const pitCell = (c, r) => { const t = tileAt(c, r); return t === '~' || t === '+'; };
const lowRoof = (r) => r >= LOW_ROOF_ROW && !roomRow(r);
// A door on the far side of a pit whose bridge does not begin straight across from it.
const lureDoor = (c, r) => PITS.some((p) => r > p.r1 && r <= p.r1 + 3 && tileAt(c, p.r0) === '~');
// The three small lamps of a checkpoint: [x, z, height of the tin]. At a lure door they stand behind its jambs.
export const checkpointLamps = (c, r) => [0, 1, 2].map((k) => {
  const a = k * 2.1 + 0.4, h = 0.18 + k * 0.08, [dx, dz] = lureDoor(c, r) ? [[1.7, 0.5], [-1.7, -0.4], [1.7, -0.9]][k] : [Math.cos(a) * 1.05, Math.sin(a) * 1.05];
  return [cellX(c) + dx, cellZ(r) + dz, h];
});
// What hangs in each part. frames: steel ribs across the corridor at every cell edge. guards: steel angles on
// the outer corners (2: striped). code: the letter of its section numbers.
const STYLE = {
  hall: { frames: 1, guards: 0, code: 'A' }, tunnel: { frames: 1, guards: 1, code: 'T' }, switch: { frames: 0, guards: 2, code: 'S' }, cistern: { frames: 0, guards: 0, code: 'C' },
  pump: { frames: 0, guards: 1, code: 'P' }, door: { frames: 1, guards: 2, code: 'D' }, shaft: { frames: 0, guards: 0, code: 'K' }, out: { frames: 1, guards: 1, code: 'X' },
};
const CODES = ['A-01', 'B-02', 'C-03', 'D-04', 'E-05', 'K-06', 'X-07'];   // over the bulkhead doors, in the order they are passed

// group: the Hollow's group. MAT: its materials (metal, dull, glass, sign are used here). lamps: flames to be lit.
// wallDepth(c, r, dc, dr, along, y): how far the wall stands out there. marks: chalk and scratches already on the
// walls, as { c, r, dc, dr, along, y, half }: nothing is hung over them.
export function dressMaze({ group, MAT, lamps, wallDepth, marks = [], audit = false }) {
  const kit = new Kit(); kit.audit = audit;
  const rnd = mulberry(2480), R = (a, b) => a + (b - a) * rnd(), chance = (p) => rnd() < p;
  const reach = distanceField(START[0], START[1], (t) => !blocksBody(t), false);
  const sealed = (c, r) => open(c, r) && reach[idx(c, r)] === Infinity;
  // Cells where nothing hangs: the bars and the cages behind them, the niches, the pits (they have their own).
  const quiet = (c, r) => { const t = tileAt(c, r); return t === '=' || t === 'n' || sealed(c, r) || pitCell(c, r); };
  // Cells where the walls stay bare up to the height of a raised arm: where you stand to look through bars, and beside a niche.
  const hush = (c, r) => DIRS.some(([dc, dr]) => { const t = tileAt(c + dc, r + dr); return t === '=' || t === 'n'; });
  const gates = [...GATES, EXIT], gateAt = (c, r) => gates.some(([gc, gr]) => gc === c && gr === r);
  const usable = (c, r, dc, dr) => open(c, r) && !open(c + dc, r + dr) && !quiet(c, r) && !wallKind(r + dr, r).bare;
  const world = new THREE.Matrix4(), only = (side) => 'xXyYzZ'.replace(side, '');
  const names = {};   // the thing to name in each part, and where it is: [x, z]

  // ---- straight stretches of wall. Frame: x along the wall to the right as you face it, y up, z out of it.
  const runs = [];
  for (const [dc, dr] of DIRS) {
    const level = dr !== 0, lines = level ? ROWS : COLS, len = level ? COLS : ROWS;
    for (let line = 0; line < lines; line++) {
      let run = null;
      for (let k = 0; k < len; k++) {
        const c = level ? (dr > 0 ? k : len - 1 - k) : line, r = level ? line : (dc > 0 ? len - 1 - k : k), ok = usable(c, r, dc, dr);
        if (ok && run && run.part === partOf(r) && lowRoof(r) === run.low) { run.cells.push([c, r]); continue; }
        run = ok ? { dc, dr, part: partOf(r), low: lowRoof(r), cells: [[c, r]], taken: [] } : null;
        if (run) runs.push(run);
      }
    }
  }
  for (const run of runs) {
    const { dc, dr, cells } = run, [c0, r0] = cells[0], t = new THREE.Vector3(dr, 0, dc), n = new THREE.Vector3(-dc, 0, dr);
    run.n = cells.length; run.len = run.n * CELL; run.style = STYLE[run.part.key]; run.side = dc > 0 || dr > 0;
    run.m = new THREE.Matrix4().makeBasis(t, UP, n).setPosition(cellX(c0) + dc * 2 - dr * 2, 0, cellZ(r0) - dr * 2 - dc * 2);
    run.roof = run.low ? 5 : roomRow(r0) ? ROOM_ROOF : r0 < LOW_ROOF_ROW - 1 ? 66 : 30;
    // how far the wall stands out at x metres along the run, y up
    run.depth = (x, y) => { const i = clamp(Math.floor(x / CELL), 0, run.n - 1); return wallDepth(cells[i][0], cells[i][1], dc, dr, (x - i * CELL - 2) * (dr || dc), y); };
    run.most = (x0, x1, y0, y1) => { let d = -1; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) d = Math.max(d, run.depth(x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * j / 2)); return d; };
    run.faced = (i) => !open(cells[i][0] - dc, cells[i][1] - dr);   // is there a wall across the corridor from cell i
    const end = ([c, r], dir) => { const nc = c + dr * dir, nr = r - dc * dir; return !open(nc, nr) ? 'in' : !open(nc + dc, nr + dr) ? 'cut' : 'out'; };
    run.ends = [end(cells[0], -1), end(cells[run.n - 1], 1)];
    run.at = (c, r) => cells.findIndex(([cc, rr]) => cc === c && rr === r);
    // the chalk on it, in the run's own measure; and the cells where its lower part stays bare
    run.marks = marks.filter((k) => k.dc === dc && k.dr === dr && run.at(k.c, k.r) >= 0).map((k) => { const x = run.at(k.c, k.r) * CELL + 2 + k.along * (dr || dc); return [x - k.half, x + k.half, k.y - k.half, k.y + k.half]; });
    run.chalk = [...run.marks];
    cells.forEach(([c, r], i) => { if (hush(c, r) || gateAt(c, r)) run.marks.push([i * CELL, i * CELL + CELL, 0, 3.2]); });
    run.free = (x0, x1, y0, y1) => x0 >= 0 && x1 <= run.len && ![...run.marks, ...run.taken].some(([a, b, c, d]) => x0 < b + 0.1 && x1 > a - 0.1 && y0 < d + 0.1 && y1 > c - 0.1);
    run.take = (x0, x1, y0, y1) => run.taken.push([x0, x1, y0, y1]);
    // the stretches of [x0, x1] that nothing taken crosses at the heights y0 to y1
    run.clear = (x0, x1, y0, y1) => {
      let spans = [[x0, x1]];
      for (const [a, b, c, d] of [...run.marks, ...run.taken]) { if (c > y1 || d < y0) continue; spans = spans.flatMap(([p, q]) => (b + 0.3 <= p || a - 0.3 >= q ? [[p, q]] : [[p, a - 0.3], [b + 0.3, q]].filter(([u, v]) => v - u > 0))); }
      return spans;
    };
    run.world = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(run.m);
  }
  const P = (run, mat) => kit.into(run.part.i, mat).at(run.m);
  const runAt = (c, r, dc, dr) => runs.find((run) => run.dc === dc && run.dr === dr && run.at(c, r) >= 0);
  const code = (run, x) => { const [c, r] = run.cells[clamp(Math.floor(x / CELL), 0, run.n - 1)]; return `${run.style.code}-${String((c * 7 + r * 3) % 90 + 10)}`; };

  // ---- paint: letters and numbers from the sheet, on a face of the frame at depth z. x: the middle of the line.
  const text = (str, x, y, h, z, tint) => {
    const w = h * 0.62, gap = h * 0.74, x0 = x - (str.length - 1) * gap / 2;
    [...str].forEach((ch, i) => { if (SIGN[ch]) kit.decal(ch, [x0 + i * gap - w / 2, y - h / 2, z], [x0 + i * gap + w / 2, y - h / 2, z], [x0 + i * gap + w / 2, y + h / 2, z], [x0 + i * gap - w / 2, y + h / 2, z], tint); });
  };
  // A piece of the sheet lying on a face of the frame at depth z: its middle, its size, and a turn of a quarter (0 to 3).
  const paint = (name, x, y, w, h, z, tint, quarter = 0) => {
    const c = [[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]];
    kit.decal(name, c[quarter % 4], c[(quarter + 1) % 4], c[(quarter + 2) % 4], c[(quarter + 3) % 4], tint);
  };
  // The frame of the floor at a spot, turned so that its x is the way you read: paint lies in its plane z = a hair up.
  const floorAt = (x, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).setPosition(x, 0, z);

  // ================================================================== one thing to name in each part
  // -- the stopped clock, over the door in the tall wall of the first hall (the two lamps beside it are lit in hollow.js)
  {
    const [c, r] = GATES[0], m = new THREE.Matrix4().makeTranslation(cellX(c), 8.2, cellZ(r) + 2);
    kit.into(0, 'metal').at(m); kit.shade = false;
    const ring = []; for (let i = 0; i <= 20; i++) { const an = i / 20 * Math.PI * 2; ring.push([Math.sin(an) * 1.45, Math.cos(an) * 1.45, 0.1]); }
    kit.tube(ring, 0.13, 5, INK.steel);
    for (const s of [-1, 1]) { kit.box(s * 1.5, s * 2.5, -2.06, -1.98, 0, 0.3, INK.iron, 'z'); kit.box(s * 2.36, s * 2.44, -1.98, -1.8, 0.1, 0.3, INK.iron, 'y'); }   // the arms the lamps stand on
    kit.into(0, 'dull'); kit.drum([0, 0, 0.0], [0, 0, 0.06], 1.42, 20, INK.bone);
    for (let k = 0; k < 12; k++) { const an = k / 12 * Math.PI * 2, tick = along([Math.sin(an) * 1.05, Math.cos(an) * 1.05, 0.062], [Math.sin(an) * 1.3, Math.cos(an) * 1.3, 0.062], [0, 0, 1]); kit.at(m.clone().multiply(tick.m)); kit.box(-0.035, 0.035, 0, 0.012, 0, tick.len, INK.soot, 'y'); }
    for (const [len, an, w] of [[0.7, 2.3, 0.05], [1.08, 5.9, 0.03]]) { const hand = along([0, 0, 0.075], [Math.sin(an) * len, Math.cos(an) * len, 0.075], [0, 0, 1]); kit.at(m.clone().multiply(hand.m)); kit.box(-w, w, 0, 0.014, -0.12, hand.len, INK.soot, 'y'); }
    kit.at(m); kit.drum([0, 0, 0.06], [0, 0, 0.1], 0.08, 6, INK.soot);
    kit.into(0, 'sign'); paint('cracks', 0.35, 0.3, 1.5, 1.5, 0.064, TINTS.soot);
    kit.shade = true; names.hall = [cellX(c), cellZ(r) + 2];
  }

  // -- the fan: a dead ventilator as tall as the corridor, in the wall where the long corridor of the sleeper ends
  {
    const part = PARTS[1], rows = []; for (let r = part.r0; r <= part.r1; r++) rows.push(r);
    // the longest row of the part, and the wall at whichever end has one
    const best = rows.map((r) => { let c0 = -1, len = 0, top = [0, 0]; for (let c = 0; c <= COLS; c++) { if (open(c, r) && !quiet(c, r)) { if (c0 < 0) c0 = c; } else { if (c0 >= 0 && c - c0 > len) { len = c - c0; top = [c0, c - 1]; } c0 = -1; } } return { r, len, c0: top[0], c1: top[1] }; }).sort((p, q) => q.len - p.len)[0];
    const run = runAt(best.c1, best.r, 1, 0) || runAt(best.c0, best.r, -1, 0);
    if (run) {
      const i = run.at(run.dc > 0 ? best.c1 : best.c0, best.r), x = i * CELL + 2, y = 2.45, rad = 1.3, z = Math.max(0.02, run.most(x - 1.7, x + 1.7, 0.6, 4.2) + 0.02);
      P(run, 'metal');
      kit.box(x - 1.75, x + 1.75, 0.62, 4.28, -0.3, z, INK.steel, 'z');                       // the plate it sits in
      for (const sx of [-1, 1]) for (let yy = 0.85; yy < 4.2; yy += 0.55) kit.stud(x + sx * 1.63, yy, z, 0.026, INK.iron);
      for (let xx = -1.3; xx < 1.4; xx += 0.52) { kit.stud(x + xx, 0.74, z, 0.026, INK.iron); kit.stud(x + xx, 4.16, z, 0.026, INK.iron); }
      const rim = []; for (let k = 0; k <= 16; k++) { const an = k / 16 * Math.PI * 2; rim.push([x + Math.cos(an) * rad, y + Math.sin(an) * rad, z + 0.08]); }
      kit.tube(rim, 0.09, 6, INK.iron);
      kit.into(part.i, 'dull'); kit.drum([x, y, z + 0.002], [x, y, z + 0.012], rad, 16, INK.soot);   // the dark behind the blades
      kit.into(part.i, 'metal');
      for (let k = 0; k < 5; k++) {   // five blades, each a twisted sheet; one hangs loose
        const an = k / 5 * Math.PI * 2 + 0.4 + (k === 3 ? 0.35 : 0), ca = Math.cos(an), sa = Math.sin(an), w = 0.36;
        const at = (rr, side, lift) => [x + ca * rr - sa * side, y + sa * rr + ca * side, z + 0.06 + lift];
        kit.quad(at(0.2, -0.08, 0.02), at(rad - 0.12, -w, 0.0), at(rad - 0.12, w * 0.6, 0.14), at(0.2, 0.08, 0.1), INK.iron);
      }
      kit.drum([x, y, z + 0.04], [x, y, z + 0.24], 0.24, 8, INK.steel);
      for (let k = 0; k < 7; k++) {   // the guard: bars across it, two of them bent out of the way
        const yy = y - rad + 0.2 + k * (rad * 2 - 0.4) / 6, half = Math.sqrt(Math.max(0, rad * rad - (yy - y) * (yy - y))), bent = k === 2 || k === 3;
        kit.tube(bent ? [[x - half, yy, z + 0.2], [x - half * 0.2, yy, z + 0.21], [x + half * 0.15, yy - 0.5, z + 0.3]] : [[x - half, yy, z + 0.2], [x + half, yy, z + 0.2]], 0.014, 4, INK.dark);
      }
      kit.into(part.i, 'sign'); paint('run', x - 0.7, 1.25, 0.5, 1.4, z + 0.004, TINTS.rust); paint('run', x + 1.0, 1.1, 0.4, 1.1, z + 0.004, TINTS.rust);
      text(code(run, x), x, 4.02, 0.2, z + 0.004, TINTS.bone);
      run.take(x - 1.9, x + 1.9, 0, 5); names.tunnel = run.world(x, 0, 0);
    }
  }

  // -- the switchboard: a row of dead cabinets along the block that faces you as you come into the first galleries
  {
    const part = PARTS[2], [gc] = GATES[1], run = runs.filter((q) => q.part === part && q.dr === 1 && q.n >= 3 && q.cells[0][1] === part.r0).sort((p, q) => Math.abs(p.cells[1][0] - gc) - Math.abs(q.cells[1][0] - gc))[0];
    if (run) {
      const stood = [];
      for (let x = 0.7; x < run.len - 1.3; x += 1.06) {
        const w = 1.0, top = 2.3;
        if (!run.free(x, x + w, 0.1, top + 0.3) || chance(0.1)) continue;   // a gap where one is gone, or where the wall is written on
        const z = 0.36;
        P(run, 'dull'); kit.box(x, x + w, 0, top, -0.2, z, INK.enamel, 'zy');
        P(run, 'metal'); kit.box(x - 0.01, x + w + 0.01, top, top + 0.05, -0.2, z + 0.02, INK.iron, 'zy'); kit.box(x + 0.02, x + w - 0.02, 0, 0.1, z - 0.04, z + 0.004, INK.dark, 'zy');
        kit.box(x + w - 0.1, x + w - 0.07, 1.0, 1.25, z, z + 0.03, INK.iron, 'z');   // the handle
        const kind = rnd();
        if (kind < 0.4) {   // a dead screen and its keys
          kit.into(part.i, 'glass').at(run.m); kit.box(x + 0.16, x + w - 0.16, 1.42, 1.92, z, z + 0.006, INK.glass, only('Z'));
          kit.into(part.i, 'metal'); kit.box(x + 0.13, x + w - 0.13, 1.39, 1.95, z, z + 0.012, INK.dark, 'zZ');
          kit.into(part.i, 'sign'); if (chance(0.6)) paint('cracks', x + R(0.35, 0.65), R(1.55, 1.8), 0.6, 0.6, z + 0.009, TINTS.pale); else paint('ghost', x + w / 2, 1.67, 0.6, 0.42, z + 0.009, TINTS.damp);
          paint('grid', x + w / 2, 1.12, 0.46, 0.3, z + 0.004, TINTS.soot);
        } else if (kind < 0.75) {   // slats
          P(run, 'metal'); for (let yy = 1.3; yy < 2.0; yy += 0.11) kit.quad([x + 0.14, yy, z + 0.005], [x + w - 0.14, yy, z + 0.005], [x + w - 0.14, yy + 0.07, z + 0.035], [x + 0.14, yy + 0.07, z + 0.035], INK.dark);
        } else { kit.into(part.i, 'sign').at(run.m); paint('grid', x + w / 2, 1.6, 0.6, 0.42, z + 0.004, TINTS.soot); }
        kit.into(part.i, 'sign').at(run.m); text(`${run.style.code}${Math.floor(x / 1.06) + 1}`, x + 0.28, 2.1, 0.16, z + 0.004, TINTS.bone);
        if (chance(0.5)) paint('run', x + R(0.2, 0.8), R(0.5, 0.9), 0.3, R(0.7, 1.1), z + 0.004, TINTS.rust);
        stood.push([x, x + w, 0, top + 0.1]);
      }
      run.taken.push(...stood);
      // the cable way over them, and what comes down into them
      P(run, 'metal'); kit.box(0.5, run.len - 0.5, 2.62, 2.66, 0.02, 0.42, INK.iron, 'z'); kit.box(0.5, run.len - 0.5, 2.66, 2.74, 0.4, 0.42, INK.iron, 'y');
      P(run, 'dull'); for (let k = 0; k < 3; k++) kit.tube([[0.6, 2.69, 0.12 + k * 0.09], [run.len / 2, 2.7, 0.13 + k * 0.09], [run.len - 0.6, 2.69, 0.12 + k * 0.09]], 0.028, 3, INK.rubber);
      for (let x = 1.2; x < run.len - 1; x += R(1.0, 2.2)) kit.tube([[x, 2.68, 0.2], [x + 0.03, 2.5, 0.22], [x, 2.32, 0.2]], 0.02, 3, INK.rubber);
      run.take(0, run.len, 2.3, 2.8); names.switch = run.world(run.len / 2, 0, 0);
    }
  }

  // -- the tanks: three great vessels set in the wall of the second galleries. Courses of riveted plate, each lapped
  // over the one below, a hoop over every joint, and an upright of angle iron at both sides where they meet the wall:
  // the wall is uneven, and without the uprights its bulges would draw the vessel's outline.
  {
    const part = PARTS[4], run = runs.filter((q) => q.part === part && q.n >= 4 && q.dr && q.cells[0][1] === part.r0).sort((p, q) => q.n - p.n).find((q) => [1, 2, 3].every((i) => q.free(i * CELL + 0.6, i * CELL + 3.4, 0.2, 4.4)));
    if (run) {
      for (const i of [1, 2, 3]) {
        const x = i * CELL + 2, half = 1.3, zf = 0.36, z0 = clamp(run.most(x - half - 0.2, x + half + 0.2, 0, 4.7) + 0.02, 0.02, 0.17), N = 18, joints = [0.14, 1.2, 2.26, 3.32, 4.38];
        const at = (a, swell = 0) => [x - Math.cos(a) * (half + swell), z0 + Math.sin(a) * (zf - z0 + swell)];
        // a stretch of the shell from y0 to y1, its edge standing `swell` proud of the plates; back: how far it leans to the wall at the top
        const shell = (y0, y1, swell, ink, rows, back = 0) => {
          const first = kit.b.pos.length / 3;
          for (let j = 0; j <= rows; j++) for (let k = 0; k <= N; k++) { const a = k / N * Math.PI, [px, pz] = at(a, swell), ny = back ? 0.7 : 0, l = Math.hypot(Math.cos(a) * 0.5, Math.sin(a), ny); kit.v(px, y0 + (y1 - y0) * j / rows, pz - back * Math.sin(a) * j / rows, -Math.cos(a) * 0.5 / l, ny / l, Math.sin(a) / l, ink); }
          for (let j = 0; j < rows; j++) for (let k = 0; k < N; k++) { const p = first + j * (N + 1) + k, q = p + N + 1; kit.b.idx.push(p, p + 1, q + 1, p, q + 1, q); }
        };
        // the lip under or over a hoop, so that it has a thickness
        const lip = (y, swell, up) => { for (let k = 0; k < N; k++) { const [ax, az] = at(k / N * Math.PI, 0), [bx, bz] = at((k + 1) / N * Math.PI, 0), [cx, cz] = at((k + 1) / N * Math.PI, swell), [dx, dz] = at(k / N * Math.PI, swell); if (up) kit.quad([dx, y, dz], [cx, y, cz], [bx, y, bz], [ax, y, az], INK.hoop); else kit.quad([ax, y, az], [bx, y, bz], [cx, y, cz], [dx, y, dz], INK.soot); } };
        const rivet = (a, y, swell, s = 0.017) => { const [px, pz] = at(a, swell); kit.stud(px, y, pz, s, INK.hoop); };
        P(run, 'metal');
        kit.box(x - half - 0.16, x + half + 0.16, 0, 0.14, -0.2, 0.42, INK.concrete, 'zy');                     // the footing
        for (let j = 0; j < 4; j++) {
          kit.into(part.i, 'dull'); shell(joints[j], joints[j + 1], j % 2 ? 0.012 : 0, INK.hull, 8); kit.into(part.i, 'metal');
          const seam = [0.36, 0.66, 0.3, 0.58][(j + i) % 4] * Math.PI;                                         // the upright lap of this course: two rows of rivets
          for (let y = joints[j] + 0.16; y < joints[j + 1] - 0.1; y += 0.13) for (const e of [-0.035, 0.035]) rivet(seam + e, y, 0.012);
        }
        shell(4.38, 4.8, 0, INK.hull, 3, zf - 0.02);                                                           // the shoulder
        for (const y of joints) {
          shell(y - 0.06, y + 0.06, 0.03, INK.hoop, 1); lip(y - 0.06, 0.03, false); lip(y + 0.06, 0.03, true);
          for (let k = 1; k < 16; k++) rivet(k / 16 * Math.PI, y, 0.03);
        }
        for (const e of [-1, 1]) {
          const xa = x + e * (half - 0.03), xb = x + e * (half + 0.15);
          kit.box(xa, xb, 0.14, 4.85, -0.2, z0 + 0.07, INK.hoop, 'zy');
          for (let y = 0.4; y < 4.7; y += 0.33) kit.stud((xa + xb) / 2, y, z0 + 0.07, 0.022, INK.iron);
        }
        // the manhole: a ring, its cover hung on a hinge, bolts all round and a bar to lift it by
        const mx = x + 0.12, my = 0.73, ring = [];
        for (let k = 0; k <= 16; k++) { const an = k / 16 * Math.PI * 2; ring.push([mx + Math.cos(an) * 0.35, my + Math.sin(an) * 0.35, zf]); }
        kit.tube(ring, 0.032, 5, INK.hoop); kit.drum([mx, my, zf - 0.06], [mx, my, zf + 0.035], 0.31, 16, INK.hull);
        for (let k = 0; k < 12; k++) { const an = k / 12 * Math.PI * 2; kit.stud(mx + Math.cos(an) * 0.26, my + Math.sin(an) * 0.26, zf + 0.035, 0.02, INK.iron); }
        kit.box(mx - 0.45, mx - 0.2, my - 0.05, my + 0.05, zf + 0.02, zf + 0.055, INK.hoop, 'z'); kit.box(mx - 0.12, mx + 0.12, my - 0.018, my + 0.018, zf + 0.05, zf + 0.075, INK.iron);
        // the gauge glass on its two cocks, and the dial, dead
        { const [gx, gz] = at(0.3 * Math.PI, 0.05); for (const y of [1.45, 2.02]) { kit.drum([gx, y, gz - 0.08], [gx, y, gz + 0.02], 0.028, 6, INK.iron); kit.box(gx - 0.035, gx + 0.035, y - 0.03, y + 0.03, gz - 0.02, gz + 0.03, INK.iron, 'z'); } kit.into(part.i, 'glass').at(run.m); kit.tube([[gx, 1.45, gz], [gx, 2.02, gz]], 0.014, 5, INK.glass); }
        const dx = x + 0.52, dy = 2.85, dz = at(Math.acos(-0.4), 0)[1];
        P(run, 'metal'); kit.drum([dx, dy, dz - 0.1], [dx, dy, dz + 0.07], 0.17, 14, INK.iron); kit.into(part.i, 'glass'); kit.drum([dx, dy, dz + 0.07], [dx, dy, dz + 0.08], 0.135, 14, INK.glass);
        P(run, 'metal'); kit.drum([x - 0.5, 4.5, 0.12], [x - 0.5, 5.02, 0.12], 0.11, 8, INK.hoop); kit.drum([x - 0.5, 4.84, 0.12], [x - 0.5, 4.9, 0.12], 0.17, 8, INK.hoop);   // the feed, up through the roof
        kit.into(part.i, 'sign').at(run.m); text(`${run.style.code}${i}`, x - 0.3, 2.82, 0.44, zf + 0.018, TINTS.bone);
        paint('run', dx, 2.3, 0.3, 0.8, zf + 0.034, TINTS.soot); paint('run', mx + 0.1, 0.35, 0.4, 0.3, zf + 0.04, TINTS.soot);
        run.take(x - half - 0.1, x + half + 0.1, 0, 5);
      }
      names.pump = run.world(2.5 * CELL, 0, 0);
    }
  }

  // ================================================================== structure
  // ---- steel ribs: a column on each wall and a girder under the roof, at the cell edges of a corridor
  const column = (x, z0, out, top, ink) => {   // z0: the wall's plane; out: +1 or -1, the way into the corridor
    kit.box(x - 0.12, x + 0.12, 0, top, z0 + out * 0.19, z0 + out * 0.22, ink, 'y');
    kit.box(x - 0.016, x + 0.016, 0, top, z0 - out * 0.14, z0 + out * 0.19, ink, 'zZy');
    kit.box(x - 0.15, x + 0.15, 0, 0.05, z0 - out * 0.05, z0 + out * 0.26, ink, 'y');   // foot plate
  };
  const rib = (run, i) => {
    const { cells, dc, dr } = run, x = i * CELL, a = run.faced(i - 1), b = run.faced(i), ink = INK.steel;
    if (gateAt(...cells[i - 1]) || gateAt(...cells[i]) || !run.free(x - 0.2, x + 0.2, 0.3, 4.6)) return;
    P(run, 'metal');
    if (!run.low) { column(x, 0, 1, Math.min(run.roof, 9) - R(0, 1.5), ink); return; }
    if (a && b && !(dc > 0 || dr > 0)) return;            // the other wall's run makes this frame
    column(x, 0, 1, 4.68, ink);
    if (a && b) column(x, CELL, -1, 4.68, ink);
    const far = a || b ? CELL : 0.9;                      // an open side: only a stub of the girder is left
    kit.box(x - 0.12, x + 0.12, 4.66, 4.7, -0.05, far, ink, 'z');
    kit.box(x - 0.016, x + 0.016, 4.7, 5.02, -0.05, far, ink, 'zY');
    kit.tri([x, 4.66, 0.22], [x, 4.66, 0.62], [x, 4.26, 0.22], ink, true);   // a gusset in each corner
    if (a && b) kit.tri([x, 4.66, CELL - 0.22], [x, 4.26, CELL - 0.22], [x, 4.66, CELL - 0.62], ink, true);
  };
  for (const run of runs) if (run.style.frames) for (let i = 1; i < run.n; i++) rib(run, i);

  // ---- corner guards: an angle of steel on every outer corner of a wall, striped where the part asks for it
  for (let r = LOW_ROOF_ROW; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (open(c, r)) continue;
    for (const [ax, ay] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cells = [[c + ax, r], [c, r + ay], [c + ax, r + ay]];
      if (r + ay >= ROWS || !cells.every(([cc, rr]) => open(cc, rr) && !quiet(cc, rr)) || gateAt(c + ax, r) || gateAt(c, r + ay)) continue;
      const part = partOf(r + ay), style = STYLE[part.key]; if (!style.guards) continue;
      const X = cellX(c) + ax * 2, Z = cellZ(r) - ay * 2, top = style.guards === 2 ? 2.4 : 1.5, w = 0.16, t = 0.02;
      kit.into(part.i, 'metal').at(world); kit.shade = false;
      const striped = style.guards === 2, bands = striped ? Math.round(top / 0.2) : 1;
      for (let k = 0; k < bands; k++) {
        const y0 = k * top / bands, y1 = (k + 1) * top / bands, ink = !striped ? INK.steel : k % 2 ? INK.dark : INK.yellow;
        if (striped && chance(0.14)) continue;   // a band of paint gone
        kit.box(X, X + ax * t, y0, y1, Z + ay * t, Z - ay * w, ink, only(ax > 0 ? 'X' : 'x'));
        kit.box(X + ax * t, X - ax * w, y0, y1, Z, Z + ay * t, ink, only(ay > 0 ? 'z' : 'Z'));
      }
      kit.shade = true;
    }
  }

  // ---- cables: a bundle on hooks along a wall, sagging between them; here and there torn and hanging
  const hook = (x, y, ink) => { kit.box(x - 0.02, x + 0.02, y - 0.03, y, -0.15, 0.36, ink, 'z'); kit.box(x - 0.02, x + 0.02, y, y + 0.09, 0.335, 0.36, ink, 'y'); };
  const cables = (run, x0, x1, y, count) => {
    for (const [p, q] of run.clear(x0, x1, y - 0.5, y + 0.1)) {
      const hooks = []; for (let x = Math.ceil(p / 2) * 2; x <= q + 0.01; x += 2) hooks.push(x);
      if (hooks.length < 2) continue;
      P(run, 'metal'); for (const x of hooks) hook(x, y - 0.05 * count - 0.01, INK.iron);
      P(run, 'dull');
      for (let k = 0; k < count; k++) {
        const rad = R(0.017, 0.03), z = 0.2 + R(-0.03, 0.08), yk = y - k * 0.05;
        for (let h = 0; h < hooks.length - 1; h++) {
          const a = hooks[h], b = hooks[h + 1], sag = R(0.06, 0.26);
          if (chance(0.09) && run.free(a, b, yk - 1.9, yk - 0.6)) {   // torn: both ends hang
            for (const [from, dir] of [[a, 1], [b, -1]]) { const drop = R(0.5, 1.7); kit.tube([[from, yk, z], [from + dir * 0.12, yk - 0.1, z + 0.02], [from + dir * 0.2, yk - drop * 0.6, z + 0.03], [from + dir * R(0.1, 0.3), yk - drop, z + R(0, 0.06)]], [rad, rad, rad, rad * 0.5], 3, INK.rubber); }
            continue;
          }
          const pts = []; for (let s = 0; s <= 4; s++) { const f = s / 4; pts.push([a + (b - a) * f, yk - sag * 4 * f * (1 - f), z]); }
          kit.tube(pts, rad, 3, INK.rubber);
        }
      }
      run.take(p, q, y - 0.5, y + 0.1);
    }
  };

  // ---- pipes: a run along a wall on brackets, with flanges; its ends turn into the wall, go up through the roof or are broken off
  const pipe = (run, from, to, y, rad, ink, { ends = ['in', 'in'], valve = false } = {}) => {
    for (const [x0, x1] of run.clear(from, to, y - rad - 0.05, y + rad + 0.05)) {
      if (x1 - x0 < 1.6) continue;
      const kinds = [x0 === from ? ends[0] : 'in', x1 === to ? ends[1] : 'in'];
      const most = Math.max(run.most(x0, x1, y - rad, y + rad), 0), z = Math.min(Math.max(most + rad + 0.04, rad + 0.1), 0.44 - rad), sides = rad > 0.1 ? 8 : rad > 0.05 ? 6 : 5, bend = rad * 2.1;
      P(run, 'metal');
      const turn = (x, dir, kind) => {   // the points of an end, from the straight part outward
        if (kind === 'in') return [[x - dir * bend, y, z], [x - dir * bend * 0.3, y, z - bend * 0.3], [x, y, z - bend], [x, y, -0.3]];
        if (kind === 'up') return [[x - dir * bend, y, z], [x - dir * bend * 0.3, y + bend * 0.3, z], [x, y + bend, z], [x, run.roof + 0.05, z]];
        if (kind === 'torn') return [[x - dir * 0.3, y, z], [x, y - 0.05, z + 0.01]];
        return [[x, y, z]];
      };
      const head = turn(x0, -1, kinds[0]).reverse(), tail = turn(x1, 1, kinds[1]), pts = [...head], a = head[head.length - 1][0], b = tail[0][0];
      for (let x = Math.floor(a) + 1, gap = rad > 0.1 ? 1 : 2; x < b - 0.5; x += gap) pts.push([x, y, z]);
      pts.push(...tail);
      kit.tube(pts, rad, sides, ink, (kinds[0] === 'cap' ? 1 : 0) | (kinds[1] === 'cap' ? 2 : 0));
      kinds.forEach((kind, e) => {
        const x = e ? x1 : x0;
        if (kind === 'cap') kit.drum([x - 0.03, y, z], [x + 0.03, y, z], rad + 0.045, sides, ink);
        if (kind === 'in') kit.drum([x, y, run.depth(x, y) - 0.02], [x, y, run.depth(x, y) + 0.035], rad + 0.05, sides, ink);
        if (kind === 'up') kit.drum([x, run.roof - 0.04, z], [x, run.roof + 0.02, z], rad + 0.05, sides, ink);
        if (kind === 'torn') { const p = e ? pts[pts.length - 1] : pts[0]; kit.into(run.part.i, 'dull'); kit.drum([p[0] - 0.004, p[1], p[2]], [p[0] + 0.004, p[1], p[2]], rad * 0.84, sides, INK.soot); kit.into(run.part.i, 'metal'); }   // the dark inside a broken end
      });
      // a flange and a bracket in turn, two metres apart
      for (let x = Math.ceil((a + 0.3) / 2) * 2, i = 0; x < b - 0.3; x += 2, i++) {
        if (i % 2) { const cw = rad > 0.1 ? 0.07 : 0.04; kit.drum([x + 0.5 - cw, y, z], [x + 0.5 + cw, y, z], rad * 1.28 + 0.02, sides, INK.collar); for (const e of [-1, 1]) kit.drum([x + 0.5 + e * cw * 1.6 - 0.012, y, z], [x + 0.5 + e * cw * 1.6 + 0.012, y, z], rad * 1.42 + 0.025, sides, INK.collar); }
        else { kit.box(x - 0.03, x + 0.03, y - rad - 0.05, y - rad - 0.01, -0.2, z + rad * 0.7, INK.iron, 'z'); kit.box(x - 0.03, x + 0.03, y - rad - 0.01, y + rad * 0.2, z + rad * 0.9, z + rad * 0.9 + 0.012, INK.iron, 'y'); }
      }
      if (valve && b - a > 3) {   // a hand wheel on a stem
        const x = (a + b) / 2 + R(-0.6, 0.6), zw = z + rad + 0.09, wr = rad * 1.5 + 0.06, ring = [];
        kit.drum([x, y, z], [x, y, zw], 0.02, 5, INK.iron); kit.drum([x - rad * 0.9, y, z], [x + rad * 0.9, y, z], rad + 0.03, sides, ink);
        for (let i = 0; i <= 10; i++) { const an = i / 10 * Math.PI * 2; ring.push([x + Math.cos(an) * wr, y + Math.sin(an) * wr, zw]); }
        kit.tube(ring, 0.014, 4, INK.iron);
        kit.box(x - 0.008, x + 0.008, y - wr, y + wr, zw - 0.006, zw + 0.006, INK.iron); kit.box(x - wr, x + wr, y - 0.008, y + 0.008, zw - 0.006, zw + 0.006, INK.iron);
      }
      run.take(x0 - 0.2, x1 + 0.2, y - rad - 0.1, y + rad + 0.1);
    }
  };

  // ---- under the roof: a tray of cables, hung along a wall above head height
  const tray = (run, x0, x1) => {
    const y = 4.34, z0 = 0.5, z1 = 0.92;
    P(run, 'metal'); kit.box(x0, x1, y, y + 0.025, z0, z1, INK.iron); kit.box(x0, x1, y + 0.025, y + 0.09, z1 - 0.012, z1, INK.iron, 'y'); kit.box(x0, x1, y + 0.025, y + 0.09, z0, z0 + 0.012, INK.iron, 'y');
    for (let x = x0 + 0.4; x < x1; x += 2) for (const zz of [z0 + 0.02, z1 - 0.02]) kit.box(x - 0.008, x + 0.008, y, 5.01, zz - 0.008, zz + 0.008, INK.dark, 'yY');
    P(run, 'dull');
    for (let k = 0; k < 3; k++) { const z = z0 + 0.09 + k * 0.11; kit.tube([[x0 + 0.1, y + 0.06, z], [(x0 + x1) / 2, y + 0.065, z + R(-0.03, 0.03)], [x1 - 0.1, y + 0.06, z]], R(0.022, 0.034), 3, INK.rubber); }
    for (let x = x0 + R(1, 3); x < x1 - 0.5; x += R(2.5, 6)) { const len = R(0.4, 1.0); kit.tube([[x - 0.3, y + 0.07, z1 - 0.1], [x, y + 0.1, z1 + 0.02], [x + 0.05, y - len * 0.5, z1 + 0.05], [x + R(-0.1, 0.1), y - len, z1 + R(0, 0.08)]], [0.024, 0.024, 0.022, 0.012], 3, INK.rubber); }   // one has slipped over the edge
    run.take(x0, x1, 4.2, 4.5);
  };

  // A thick pipe at the height of the hip, on brackets; under each leak a thin green stain runs down the wall.
  const hip = (run, x0, x1) => {
    pipe(run, x0, x1, 1.02, 0.13, INK.copper, { ends: [run.ends[0] === 'in' ? 'in' : 'torn', run.ends[1] === 'in' ? 'in' : 'torn'] });
    kit.into(run.part.i, 'sign').at(run.m);
    for (let x = x0 + R(1, 3); x < x1 - 1; x += R(3, 7)) if (!run.free(x - 0.2, x + 0.2, 0.3, 0.8) && run.taken.some(([a, b, c, d]) => a < x && b > x && c < 1.02 && d > 1.02)) paint('run', x, 0.45, 0.34, 0.95, run.depth(x, 0.45) + 0.03, TINTS.green);
  };
  // Two thick pipes under the roof, running away along the corridor, hung on straps.
  const overhead = (run, x0, x1) => {
    for (const [z, rad, ink] of [[0.72, 0.17, INK.copper], [1.16, 0.13, INK.iron]]) {
      P(run, 'metal'); const y = 4.98 - rad - 0.06, pts = []; for (let x = x0; x < x1 + 0.01; x += Math.min(1, x1 - x0)) pts.push([Math.min(x, x1), y, z]);
      if (pts.length < 2) continue;
      kit.tube(pts, rad, 6, ink, 3);
      for (let x = x0 + 1; x < x1; x += 4) { kit.drum([x - 0.08, y, z], [x + 0.08, y, z], rad * 1.28 + 0.02, 6, INK.collar); for (const e of [-1, 1]) kit.drum([x + e * 0.12 - 0.012, y, z], [x + e * 0.12 + 0.012, y, z], rad * 1.42 + 0.025, 6, INK.collar); kit.box(x + 1.95, x + 2.05, y - rad - 0.02, 5.01, z - rad - 0.02, z + rad + 0.02, INK.iron, 'Y'); }
    }
    run.take(x0, x1, 4.4, 5);
  };

  // ---- each part's runs of pipe and cable
  for (const run of runs) {
    if (run.n < 2 || !run.low || run.cells.some(([c, r]) => gateAt(c, r))) continue;
    const { key } = run.part, inset = (e) => (run.ends[e] === 'in' ? 0.1 : 0.6), x0 = inset(0), x1 = run.len - inset(1), side = run.side;
    const end = (e, open = 'cap') => (run.ends[e] === 'in' ? 'in' : open);
    if (key === 'tunnel' || key === 'hall' || key === 'out') {
      if (side) cables(run, x0 + 0.4, x1 - 0.4, 3.5, 3);
      else {
        pipe(run, x0, x1, 3.8, 0.055, INK.iron, { ends: [end(0), end(1)] });
        if (key === 'tunnel') { hip(run, x0, x1); if (run.n >= 3) overhead(run, 0.3, run.len - 0.3); }
      }
    } else if (key === 'pump') {
      if (side) { pipe(run, x0, x1, 3.95, 0.14, INK.copper, { ends: [end(0, 'up'), end(1, 'up')] }); if (run.n > 2) pipe(run, x0 + 0.8, x1 - 0.8, 3.45, 0.075, INK.iron, { ends: ['up', 'up'], valve: true }); }
      else { hip(run, x0, x1); if (run.n >= 3) overhead(run, 0.3, run.len - 0.3); }
    } else if (key === 'switch' || key === 'door') {
      if (side) cables(run, x0 + 0.4, x1 - 0.4, 4.1, 4); else if (run.n >= 2) tray(run, x0 + 0.2, x1 - 0.2);
    }
  }

  // ================================================================== what is fixed to the walls at the height of the eye
  const plate = (run, x, y, w, h, label) => {
    const z = Math.max(0.03, run.most(x - w / 2, x + w / 2, y - h / 2, y + h / 2) + 0.03);
    P(run, 'metal'); kit.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, -0.3, z, INK.steel, 'z');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) kit.stud(x + sx * (w / 2 - 0.06), y + sy * (h / 2 - 0.06), z, 0.02, INK.iron);
    P(run, 'sign'); if (label) text(label, x, y, Math.min(h * 0.5, w / (label.length * 0.82)), z + 0.004, TINTS.bone);
    if (chance(0.5)) paint('run', x + R(-0.3, 0.3) * w, y - h * 0.5 - 0.3, 0.3, 0.9, run.depth(x, y - h * 0.5 - 0.3) + 0.03, TINTS.rust);
    run.take(x - w / 2, x + w / 2, y - h / 2, y + h / 2);
  };
  const wallBox = (run, x, y) => {   // a junction box, its door shut, a conduit from it up to the roof
    const w = 0.44, h = 0.62, z0 = Math.max(0, run.most(x - w / 2, x + w / 2, y - h / 2, y + h / 2)), z = z0 + 0.16;
    P(run, 'dull'); kit.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, -0.3, z, INK.enamel, 'z');
    P(run, 'metal'); kit.box(x - w / 2 + 0.04, x + w / 2 - 0.04, y - h / 2 + 0.04, y + h / 2 - 0.04, z, z + 0.012, INK.dark, 'z'); kit.box(x + w / 2 - 0.1, x + w / 2 - 0.07, y - 0.06, y + 0.06, z + 0.012, z + 0.03, INK.iron, 'z');
    kit.tube([[x - 0.1, y + h / 2, z0 + 0.08], [x - 0.1, 4.2, z0 + 0.08], [x - 0.1, run.roof + 0.03, z0 + 0.08]], 0.022, 4, INK.iron);
    run.take(x - w / 2, x + w / 2, y - h / 2, run.roof);
  };
  const terminal = (run, x, y) => {   // a wall set with a dead screen: the glass still catches the torch
    const w = 0.78, h = 0.6, z0 = Math.max(0, run.most(x - w / 2, x + w / 2, y - h / 2, y + h / 2)), z = z0 + 0.13;
    P(run, 'dull'); kit.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, -0.3, z, INK.enamel, 'z');
    P(run, 'metal'); kit.box(x - w / 2 + 0.05, x + w / 2 - 0.05, y - h / 2 + 0.16, y + h / 2 - 0.05, z, z + 0.014, INK.dark, 'zZ');
    for (let i = 0; i < 4; i++) kit.stud(x - 0.24 + i * 0.16, y - h / 2 + 0.08, z, 0.022, INK.iron);
    kit.tube([[x + 0.2, y + h / 2, z0 + 0.07], [x + 0.2, run.roof + 0.03, z0 + 0.07]], 0.02, 4, INK.iron);
    kit.into(run.part.i, 'glass'); kit.box(x - w / 2 + 0.07, x + w / 2 - 0.07, y - h / 2 + 0.18, y + h / 2 - 0.07, z, z + 0.006, INK.glass, only('Z'));
    kit.into(run.part.i, 'sign');
    if (chance(0.55)) paint('cracks', x + R(-0.15, 0.15), y + 0.06, 0.52, 0.5, z + 0.009, TINTS.pale); else paint('ghost', x, y + 0.055, 0.56, 0.3, z + 0.009, TINTS.damp);
    run.take(x - w / 2, x + w / 2, y - h / 2, run.roof);
  };
  const hatch = (run, x, y) => {   // a round cover on bolts, with a bar to turn it by
    const rad = 0.42, z0 = Math.max(0, run.most(x - rad, x + rad, y - rad, y + rad)), z = z0 + 0.07;
    P(run, 'metal'); kit.drum([x, y, -0.25], [x, y, z], rad, 10, INK.copper);
    for (let k = 0; k < 8; k++) { const an = k / 8 * Math.PI * 2 + 0.2; kit.stud(x + Math.cos(an) * (rad - 0.07), y + Math.sin(an) * (rad - 0.07), z, 0.024, INK.iron); }
    kit.box(x - 0.2, x + 0.2, y - 0.02, y + 0.02, z + 0.04, z + 0.065, INK.iron); for (const s of [-1, 1]) kit.box(x + s * 0.18 - 0.02, x + s * 0.18 + 0.02, y - 0.02, y + 0.02, z, z + 0.04, INK.iron, 'zZ');
    kit.into(run.part.i, 'sign'); paint('run', x + R(-0.2, 0.2), y - rad - 0.4, 0.4, 1.0, run.depth(x, y - rad - 0.4) + 0.03, TINTS.damp);
    run.take(x - rad, x + rad, y - rad, y + rad);
  };
  const louvre = (run, x, y) => {   // slats over a dark opening
    const w = 0.9, h = 0.56, z0 = Math.max(0, run.most(x - w / 2, x + w / 2, y - h / 2, y + h / 2)), z = z0 + 0.06;
    P(run, 'metal'); kit.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, -0.3, z, INK.steel, 'z');
    kit.into(run.part.i, 'dull'); kit.box(x - w / 2 + 0.06, x + w / 2 - 0.06, y - h / 2 + 0.06, y + h / 2 - 0.06, z, z + 0.004, INK.soot, only('Z'));
    kit.into(run.part.i, 'metal'); for (let yy = y - h / 2 + 0.08; yy < y + h / 2 - 0.1; yy += 0.09) kit.quad([x - w / 2 + 0.06, yy, z + 0.006], [x + w / 2 - 0.06, yy, z + 0.006], [x + w / 2 - 0.06, yy + 0.06, z + 0.04], [x - w / 2 + 0.06, yy + 0.06, z + 0.04], INK.iron);
    run.take(x - w / 2, x + w / 2, y - h / 2, y + h / 2);
  };
  // One thing on a face in so many: what, by part. Never where the wall is written on or kept bare.
  const THINGS = {
    tunnel: [[0.3, 'box'], [0.2, 'plate'], [0.1, 'louvre']], switch: [[0.34, 'terminal'], [0.2, 'box'], [0.16, 'plate']], pump: [[0.3, 'hatch'], [0.18, 'plate'], [0.1, 'box']],
    door: [[0.5, 'plate'], [0.3, 'terminal']], out: [[0.25, 'plate'], [0.2, 'box']], hall: [],
  };
  for (const run of runs) {
    if (!run.low) continue;
    for (let i = 0; i < run.n; i++) {
      let roll = rnd(), kind = '';
      for (const [p, name] of THINGS[run.part.key] || []) { if (roll < p) { kind = name; break; } roll -= p; }
      const x = i * CELL + 2 + R(-0.9, 0.9), y = run.part.tide < 2 ? R(1.55, 1.9) : R(1.4, 1.7);
      if (!kind || !run.free(x - 0.6, x + 0.6, y - 0.5, kind === 'box' || kind === 'terminal' ? run.roof : y + 0.5)) continue;
      if (kind === 'plate') plate(run, x, y + 0.5, R(0.9, 1.3), R(0.5, 0.7), chance(0.2) ? '!~' : code(run, x));
      else if (kind === 'box') wallBox(run, x, y); else if (kind === 'terminal') terminal(run, x, y); else if (kind === 'hatch') hatch(run, x, y - 0.2); else louvre(run, x, y + 1.0);
    }
  }
  // Cracks and stains on the walls, each in its own place (the canvas of the wall has none: it would repeat them).
  for (const run of runs) {
    kit.into(run.part.i, 'sign').at(run.m);
    for (let i = 0; i < run.n; i++) for (let k = 0; k < 2; k++) {
      if (chance(0.45)) continue;
      const kind = rnd(), x = i * CELL + R(0.5, 3.5), top = Math.min(run.roof, 5), w = R(0.5, 1.5), h = kind < 0.4 ? R(1.2, 2.6) : R(0.6, 1.6), y = kind < 0.4 ? top - h / 2 - R(0, 0.5) : R(0.6, top - 0.8);
      const z = run.most(x - w / 2, x + w / 2, y - h / 2, y + h / 2) + 0.025;
      if (kind < 0.4) paint('run', x, y, w * 0.6, h, z, chance(0.3) ? TINTS.rust : TINTS.damp); else if (kind < 0.75) paint('stain', x, y, w, h, z, TINTS.damp, Math.floor(rnd() * 4)); else paint('cracks', x, y, w * 1.4, w * 1.4, z, TINTS.soot, Math.floor(rnd() * 4));
    }
  }
  // the warning beside the door in the tall wall: water
  { const [c, r] = GATES[0], run = runAt(c - 1, r - 1, 0, 1); if (run) { const x = run.at(c - 1, r - 1) * CELL + 1.4; if (run.free(x - 0.8, x + 0.8, 1.5, 2.6)) plate(run, x, 2.05, 1.3, 0.8, '!~'); } }

  // ================================================================== the bulkhead doorways of the old city
  // Where the objective's gates are: a steel wall across the way with an opening whose corners are cut off, a
  // raised rim round it, what is left of its stripes, its number over it, two dead signal lamps, a worn band on the
  // floor before it, and the expedition's lamp hung in the opening (it is how a door is found).
  gates.forEach(([c, r], gi) => {
    const part = partOf(r).i, a = 1.55, H = 3.3, ch = 0.5, t = 0.11, zr = 0.17, w = 0.09, ink = INK.steel;
    const path = [[-a, 0]]; for (let i = 0; i <= 4; i++) { const an = i / 4 * Math.PI / 2; path.push([-a + ch - Math.cos(an) * ch, H - ch + Math.sin(an) * ch]); }
    for (let i = 4; i >= 0; i--) { const an = i / 4 * Math.PI / 2; path.push([a - ch + Math.cos(an) * ch, H - ch + Math.sin(an) * ch]); } path.push([a, 0]);
    kit.shade = false;
    for (const turn of [0, Math.PI]) {
      const m = new THREE.Matrix4().makeRotationY(turn).setPosition(cellX(c), 0, cellZ(r) + 1.8);
      kit.into(part, 'metal').at(m);
      kit.box(-2.35, -a, 0, 5.02, 0, t, ink, only('Z')); kit.box(a, 2.35, 0, 5.02, 0, t, ink, only('Z')); kit.box(-a, a, H, 5.02, 0, t, ink, only('Z'));
      for (let i = 1; i < 5; i++) { kit.tri(path[i].concat(t), path[i + 1].concat(t), [-a, H, t], ink); kit.tri(path[11 - i].concat(t), [a, H, t], path[10 - i].concat(t), ink); }
      for (let i = 0; i < path.length - 1; i++) {   // the rim: its face, its lip, and half of the reveal
        const [px, py] = path[i], [qx, qy] = path[i + 1], l = Math.hypot(qx - px, qy - py), ox = -(qy - py) / l * w, oy = (qx - px) / l * w;
        kit.quad([px, py, zr], [qx, qy, zr], [qx + ox, qy + oy, zr], [px + ox, py + oy, zr], ink);
        kit.quad([px + ox, py + oy, zr], [qx + ox, qy + oy, zr], [qx + ox, qy + oy, t], [px + ox, py + oy, t], ink);
        kit.quad([px, py, zr], [px, py, 0], [qx, qy, 0], [qx, qy, zr], INK.dark);
      }
      kit.box(-a, a, 0, 0.03, 0, zr, INK.dark, 'xXyz');
      for (const s of [-1, 1]) {   // rivets up the jambs and along the head, and a dead lamp either side of the number
        for (let y = 0.35; y < 4.9; y += 0.65) kit.stud(s * 1.88, y, t, 0.022, ink);
        for (let x = 0.3; x < 1.5; x += 0.6) kit.stud(s * x, 4.9, t, 0.022, ink);
        kit.drum([s * 1.12, 3.72, t], [s * 1.12, 3.72, t + 0.05], 0.1, 8, INK.iron);
      }
      kit.into(part, 'glass'); for (const s of [-1, 1]) kit.drum([s * 1.12, 3.72, t + 0.05], [s * 1.12, 3.72, t + 0.085], 0.068, 8, INK.glass);
      kit.into(part, 'sign');
      kit.into(part, 'dull');   // what is left of the stripes on both posts: leaning bars of yellow, the steel between them
      for (const s of [-1, 1]) for (let y = 0.25; y < 2.7; y += 0.52) { if (chance(0.22)) continue; const x0 = s > 0 ? a + w + 0.015 : -1.99, x1 = s > 0 ? 1.99 : -a - w - 0.015, z = t + 0.005; kit.quad([x0, y, z], [x1, y + 0.3, z], [x1, y + 0.56, z], [x0, y + 0.26, z], INK.yellow); }
      kit.into(part, 'sign');
      text(CODES[gi], 0, 4.22, 0.5, t + 0.004, TINTS.bone);
    }
    const aside = lureDoor(c, r);
    // black cables hang in loops from the roof across the head of the doorway
    kit.into(part, 'dull').at(new THREE.Matrix4().makeTranslation(cellX(c), 0, cellZ(r) + 1.8));
    for (let i = 0; i < 4; i++) {
      const x0 = R(-1.9, -0.6), x1 = R(0.5, 1.9), z = 0.3 + i * 0.07, dip = R(0.5, 1.25), pts = [];
      for (let k = 0; k <= 6; k++) { const f = k / 6; pts.push([x0 + (x1 - x0) * f, 5 - dip * 4 * f * (1 - f) * (0.8 + 0.4 * f), z + Math.sin(f * 3.1) * 0.05]); }
      kit.tube(pts, R(0.02, 0.034), 3, INK.rubber);
    }
    if (aside) {   // a torn tarpaulin hangs in it: the daylight behind is not seen from across the pit, and a tall head may push through
      kit.into(part, 'dull').at(new THREE.Matrix4().makeTranslation(cellX(c), 0, cellZ(r) + 1.8));
      const n = 14, wave = (k, y) => 0.07 * Math.sin(k * 1.9) + 0.05 * Math.sin(k * 0.8 + y * 1.3), rows = [H, 2.95, 2.6];
      const hem = Array.from({ length: n + 1 }, (_, k) => 2.24 + R(0, 0.2) + (k % 5 === 2 ? 0.15 : 0)), at = (k, y) => [-a + 2 * a * k / n, y, wave(k, y)];
      for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) {
        const hi = rows[q], lo = (e) => rows[q + 1] ?? hem[e], p = [at(k, lo(k)), at(k + 1, lo(k + 1)), at(k + 1, hi), at(k, hi)];
        kit.quad(p[0], p[1], p[2], p[3], INK.rubber); kit.quad(p[1], p[0], p[3], p[2], INK.rubber);
      }
      for (const x of [-a * 0.8, -a * 0.25, a * 0.3, a * 0.85]) kit.tube([[x, H - 0.1, 0.12], [x + 0.03, H + 0.12, 0.1]], 0.02, 3, INK.dark);   // what holds it
    }
    // the floor before it: a band of stripes across the way
    kit.into(part, 'sign').at(floorAt(cellX(c), cellZ(r) + 2.7));
    paint('stripes', 0, 0, 3.4, 0.5, 0.008, TINTS.yellow); paint('scuff', 0.4, 0.05, 2.2, 0.7, 0.012, TINTS.soot);
    // the lamp: a dish on three chains under the head of the opening. Where the way in does not run straight to the
    // door (a pit lies between), it hangs inside by the wall: a light straight ahead would call you over the edge.
    const lx = cellX(c) - (aside ? 1.68 : 0), ly = aside ? -0.6 : 0, lz = cellZ(r) + (aside ? 0.3 : 1.8);
    kit.into(part, 'dull').at(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    kit.tube([[0, 2.74, 0], [0, 2.76, 0], [0, 2.8, 0]], [0.03, 0.11, 0.12], 7, INK.tin, 1);
    for (let i = 0; i < 3; i++) { const an = i / 3 * Math.PI * 2 + 0.4; kit.tube([[Math.cos(an) * 0.11, 2.8, Math.sin(an) * 0.11], [0, aside ? 5 : H, 0]], 0.006, 3, INK.dark); }
    lamps.push({ x: lx, y: 2.95 + ly, z: lz, s: aside ? 0.4 : 0.5 });
    kit.shade = true;
  });

  // -- the vault door: the leaf of the last door still hangs on its hinges, swung back flat against the wall beyond
  // it, with its wheel and its bolts.
  {
    const [c, r] = GATES[4], part = partOf(r), side = [1, -1].find((s) => { const run = runAt(c, r, s, 0); if (!run) return false; const x = run.at(c, r) * CELL; return !run.chalk.some(([a, b, y0]) => a < x + 4 && b > x && y0 < 3.3); });
    if (side) {
      // frame: x along the side wall, y up, z out of it; the leaf reaches 3.3 m into the cell from the bulkhead
      const fix = side < 0 ? new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), UP, new THREE.Vector3(1, 0, 0)).setPosition(cellX(c) - 2, 0, cellZ(r) + 1.62)
        : new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), UP, new THREE.Vector3(-1, 0, 0)).setPosition(cellX(c) + 2, 0, cellZ(r) + 1.62 - 3.3);
      kit.into(part.i, 'metal').at(fix); kit.shade = true;
      const L = 3.1, Ht = 3.25, z0 = 0.14, z1 = 0.3;
      kit.box(0.1, 0.1 + L, 0.04, Ht, z0, z1, INK.steel);
      kit.box(0.1, 0.1 + L, 0.04, 0.2, z1, z1 + 0.03, INK.iron, 'z'); kit.box(0.1, 0.1 + L, Ht - 0.16, Ht, z1, z1 + 0.03, INK.iron, 'z');
      for (const x of [0.1, 0.1 + L - 0.16]) kit.box(x, x + 0.16, 0.2, Ht - 0.16, z1, z1 + 0.03, INK.iron, 'z');
      const cx = 0.1 + L / 2, cy = 1.55, ring = []; for (let i = 0; i <= 12; i++) { const an = i / 12 * Math.PI * 2; ring.push([cx + Math.cos(an) * 0.34, cy + Math.sin(an) * 0.34, z1 + 0.1]); }
      kit.tube(ring, 0.022, 5, INK.iron); kit.drum([cx, cy, z1], [cx, cy, z1 + 0.12], 0.06, 6, INK.iron);
      for (let i = 0; i < 3; i++) { const an = i / 3 * Math.PI; kit.tube([[cx - Math.cos(an) * 0.34, cy - Math.sin(an) * 0.34, z1 + 0.1], [cx + Math.cos(an) * 0.34, cy + Math.sin(an) * 0.34, z1 + 0.1]], 0.012, 4, INK.iron); }
      for (const [bx, by] of [[0.45, 0.6], [0.45, 2.6], [L - 0.25, 0.6], [L - 0.25, 2.6]]) { kit.box(bx, bx + 0.5, by - 0.04, by + 0.04, z1, z1 + 0.05, INK.dark, 'z'); kit.box(bx + 0.2, bx + 0.3, by - 0.07, by + 0.07, z1, z1 + 0.07, INK.iron, 'z'); }   // the bolts in their guides
      for (const y of [0.7, 2.5]) kit.drum([0.02, y - 0.12, z0 + 0.05], [0.02, y + 0.12, z0 + 0.05], 0.06, 6, INK.iron);   // the hinges
      kit.into(part.i, 'sign'); paint('stripes', cx, 0.5, L - 0.5, 0.36, z1 + 0.005, TINTS.yellow); text(CODES[4], cx, 2.75, 0.34, z1 + 0.005, TINTS.bone);
      const run = runAt(c, r, side, 0); run.take(0, run.len, 0, 3.4); names.door = [cellX(c) + side * 1.8, cellZ(r)];
    }
  }

  // ================================================================== the bridge rooms
  // Planks, hangers and bank posts of the expedition's bridges, and the torn edge of the old floor: its reinforcing
  // bars and the ends of its girders stick out over the pit.
  const board = (x0, x1, y0, y1, z0, z1, yaw, tone, cx, cz) => {
    kit.at(new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, 0, cz));
    const ink = (x, y, z, k) => INK.wood(x, y, z, k * tone); kit.box(x0, x1, y0, y1, z0, z1, ink, 'y');
  };
  PITS.forEach((pit, pi) => {
    const part = partOf(pit.r0).i, h = BRIDGE_W / 2, k = CELL / 2;
    kit.free = true; kit.shade = false;
    for (let r = pit.r0; r <= pit.r1; r++) for (let c = pit.c0; c <= pit.c1; c++) {
      if (tileAt(c, r) !== '+') continue;
      const cx = cellX(c), cz = cellZ(r), on = (dc, dr) => { const n = tileAt(c + dc, r + dr); return n !== '~' && n !== '#'; };
      const E_ = on(1, 0), W_ = on(-1, 0), Sn = on(0, 1), Nn = on(0, -1), alongZ = Sn || Nn;
      const spans = alongZ ? [['z', Nn ? k : h, Sn ? -k : -h], ...(E_ ? [['x', h, k]] : []), ...(W_ ? [['x', -k, -h]] : [])] : [['x', W_ ? -k : -h, E_ ? k : h]];
      kit.into(part, 'dull');
      for (const [axis, a, b] of spans) {
        const lo = Math.min(a, b), hi = Math.max(a, b), n = Math.round((hi - lo) / 0.31), step = (hi - lo) / n;
        for (let i = 0; i < n; i++) {
          if (chance(0.055)) continue;   // a board gone here and there
          const at = lo + (i + 0.5) * step + R(-0.015, 0.015), len = (BRIDGE_W + 0.1 + R(0, 0.16)) / 2, wd = (step - 0.035) / 2, yaw = R(-0.035, 0.035), y = -0.03 + R(-0.006, 0.006), tone = R(0.62, 1.12), off = R(-0.025, 0.025);
          if (axis === 'z') board(-len, len, y - 0.025, y + 0.025, -wd, wd, yaw, tone, cx + off, cz + at); else board(-wd, wd, y - 0.025, y + 0.025, -len, len, yaw, tone, cx + at, cz + off);
        }
        kit.at(world);   // a beam under each side
        for (const s of [-1, 1]) { if (axis === 'z') kit.box(cx + s * (h - 0.14) - 0.065, cx + s * (h - 0.14) + 0.065, -0.205, -0.055, cz + lo, cz + hi, INK.oldwood, 'Y'); else kit.box(cx + lo, cx + hi, -0.205, -0.055, cz + s * (h - 0.14) - 0.065, cz + s * (h - 0.14) + 0.065, INK.oldwood, 'Y'); }
      }
      // a hanger up into the dark at each side: old cable, not quite straight, knotted round the beam
      kit.at(world);
      for (const s of [-1, 1]) {
        const o = R(-0.75, 0.75), x = alongZ ? cx + s * (h + 0.02) : cx + o, z = alongZ ? cz + o : cz + s * (h + 0.02), lean = R(-0.12, 0.12);
        kit.tube([[x, -0.2, z], [x + lean * 0.1, 3, z + lean * 0.06], [x + lean * 0.5, 8, z - lean * 0.2], [x + lean, ROOM_ROOF + 0.1, z + lean * 0.4]], [0.014, 0.012, 0.012, 0.012], 3, INK.rope);
        kit.drum([x - 0.03, -0.13, z - 0.03], [x + 0.03, -0.13, z + 0.03], 0.035, 5, INK.rope);
      }
      // where the planks meet a bank: two steel posts driven into the old floor, lashed, each with a stay to a plate
      for (const [dc, dr] of DIRS) {
        const n = tileAt(c + dc, r + dr);
        if (n === '~' || n === '#' || n === '+' || (r + dr >= pit.r0 && r + dr <= pit.r1)) continue;
        const bx = cx + dc * (k + 0.25), bz = cz - dr * (k + 0.25);
        for (const s of [-1, 1]) {
          const px = bx + (dc ? 0 : s * (h + 0.1)), pz = bz + (dc ? s * (h + 0.1) : 0), lean = R(-0.05, 0.05);
          const post = along([px, -0.05, pz], [px + lean, 1.1, pz + R(-0.04, 0.04)], [dc ? 1 : 0, 0, dc ? 0 : 1]);
          kit.into(part, 'metal').at(post.m);
          kit.box(-0.06, 0.06, -0.065, -0.05, 0, post.len, INK.steel, 'z'); kit.box(-0.06, 0.06, 0.05, 0.065, 0, post.len, INK.steel, 'z'); kit.box(-0.008, 0.008, -0.05, 0.05, 0, post.len, INK.steel, 'zyY');
          kit.at(world); kit.into(part, 'dull');
          for (const y of [0.78, 0.84, 0.9]) kit.drum([px, y - 0.022, pz], [px, y + 0.022, pz], 0.085, 6, INK.rope);
          const ax = px - dc * 1.3 + (dc ? 0 : s * 0.45), az = pz + dr * 1.3 + (dc ? s * 0.45 : 0);   // the stay: back from the pit and out to the side
          kit.tube([[px, 1.02, pz], [ax, 0.03, az]], 0.011, 3, INK.rope);
          kit.into(part, 'metal'); kit.box(ax - 0.13, ax + 0.13, 0.004, 0.03, az - 0.13, az + 0.13, INK.iron, 'y');
          for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.box(ax + u * 0.09 - 0.016, ax + u * 0.09 + 0.016, 0.03, 0.045, az + v * 0.09 - 0.016, az + v * 0.09 + 0.016, INK.iron, 'y');
        }
        // the oil lamp stands in a tin on the post that carries the flame (hollow.js lights it)
        kit.into(part, 'dull').at(world); kit.drum([bx + (dc ? 0 : h + 0.1), 1.09, bz + (dc ? h + 0.1 : 0)], [bx + (dc ? 0 : h + 0.1), 1.16, bz + (dc ? h + 0.1 : 0)], 0.05, 6, INK.tin);
      }
    }
    // the torn edge, along both banks: bars every hand's breadth near a bridge, thinning out into the dark
    const xW = cellX(pit.c0) - k, xE = cellX(pit.c1) + k, heads = [];
    for (let c = pit.c0; c <= pit.c1; c++) { if (tileAt(c, pit.r0) === '+') heads.push([cellX(c), 1]); if (tileAt(c, pit.r1) === '+') heads.push([cellX(c), -1]); }
    for (const [lip, out] of [[cellZ(pit.r0) + k, -1], [cellZ(pit.r1) - k, 1]]) {
      kit.into(part, 'metal').at(world);
      for (let x = xW + 0.4; x < xE - 0.3; x += R(0.25, 0.7)) {
        const near = Math.min(...heads.filter(([, side]) => side === -out).map(([hx]) => Math.abs(hx - x)), 99);
        if (chance(near < 7 ? 0.25 : 0.72)) continue;
        const len = R(0.25, 0.95), y = R(-0.07, -0.3), droop = R(0.05, 0.5) * len, bendX = R(-0.25, 0.25);
        kit.tube([[x, y, lip + out * -0.05], [x + bendX * 0.3, y - droop * 0.2, lip + out * len * 0.55], [x + bendX, y - droop, lip + out * len]], 0.011, 3, INK.iron);
      }
      for (let x = xW + 2 + CELL; x < xE - 1; x += CELL) {   // the old floor's girders, broken off
        if (heads.some(([hx]) => Math.abs(hx - x) < 2.2) || chance(0.25)) continue;
        const len = R(0.5, 1.9), sag = chance(0.4) ? R(0.2, 0.7) : 0.03, g = along([x, -0.42, lip - out * 0.3], [x + R(-0.15, 0.15), -0.42 - sag, lip + out * len]);
        if (out < 0 && Math.abs(x - cellX(8)) < 5) continue;   // before the door it would look like the first plank of a bridge
        kit.at(g.m); kit.box(-0.11, 0.11, 0.13, 0.15, 0, g.len, INK.iron); kit.box(-0.11, 0.11, -0.15, -0.13, 0, g.len, INK.iron); kit.box(-0.01, 0.01, -0.13, 0.13, 0, g.len, INK.iron, 'yY'); kit.at(world);
      }
      kit.into(part, 'dull');
      for (let i = 0; i < 5; i++) {   // cable ends hanging from the edge
        const x = R(xW + 1, xE - 1), len = R(0.8, 3.2), sway = R(-0.3, 0.3);
        kit.tube([[x, -0.12, lip - out * 0.05], [x + sway * 0.2, -0.3, lip + out * 0.12], [x + sway * 0.6, -len * 0.6, lip + out * 0.16], [x + sway, -len, lip + out * R(0.1, 0.3)]], [0.022, 0.022, 0.02, 0.01], 3, INK.rubber);
      }
    }
    // -- what to name in the room
    kit.at(world);
    if (pi === 0 && heads.length) {
      // the hook: the old crane's block and hook, still hanging on its two ropes beside the near bridge head
      const [hx] = heads.find(([, side]) => side === 1) || heads[0], x = hx + 3.3, z = cellZ(pit.r0) + k - 2.6, yb = 2.75;
      kit.into(part, 'dull'); for (const s of [-1, 1]) kit.tube([[x + s * 0.07, yb + 0.2, z], [x + s * 0.09, 8, z + 0.05], [x + s * 0.1, ROOM_ROOF + 0.1, z]], 0.014, 3, INK.rubber);
      kit.into(part, 'metal'); kit.box(x - 0.16, x + 0.16, yb - 0.22, yb + 0.22, z - 0.07, z + 0.07, INK.yellow); kit.drum([x, yb, z - 0.1], [x, yb, z + 0.1], 0.13, 8, INK.iron);
      kit.drum([x, yb - 0.22, z], [x, yb - 0.4, z], 0.035, 5, INK.iron);
      const hookPts = []; for (let i = 0; i <= 8; i++) { const an = -0.5 + i / 8 * 4.2; hookPts.push([x + 0.17 - Math.cos(an) * 0.17, yb - 0.56 - Math.sin(an) * 0.17, z]); }
      kit.tube([[x, yb - 0.4, z], ...hookPts], [0.035, 0.04, 0.045, 0.05, 0.05, 0.05, 0.045, 0.04, 0.03, 0.015], 5, INK.iron);
      kit.box(hx - 14, hx + 14, 11.2, 11.9, z - 0.2, z + 0.2, INK.iron);   // the crane's girder, across the room far above
      names.cistern = [x, z];
    }
    if (pi === 1) {
      // the lift: a car of the old city hangs in its shaft beside the planks, askew, its door open
      const cells = []; for (let r = pit.r0; r <= pit.r1; r++) for (let c = pit.c0; c <= pit.c1; c++) if (tileAt(c, r) === '+' && tileAt(c + 1, r) === '+' && tileAt(c, r - 1) === '~') cells.push([c, r]);
      const [c, r] = cells[Math.floor(cells.length / 3)] || [pit.c0 + 3, pit.r0 + 3], x = cellX(c) + 2, z = cellZ(r) + 3.45, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, 0.12, -0.06)).setPosition(x, -0.55, z);
      const w = 1.15, top = 2.6;
      kit.into(part, 'metal').at(m);
      // the floor: a plate on two channels and a rim; the roof the same way, with the crosshead over it
      for (const y of [-0.02, top]) { kit.at(m.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, 0))); kit.sheet(-w, w, -w, w, 0.02, INK.hull, 1, 0.3); kit.sheet(-w, w, -w, w, 0, INK.hoop, -1, 0.3); }
      kit.at(m);
      for (const y of [-0.17, top - 0.03]) for (const s of [-1, 1]) { kit.box(-w - 0.05, w + 0.05, y, y + 0.17, s * w - 0.05, s * w + 0.05, INK.hoop); kit.box(s * w - 0.05, s * w + 0.05, y, y + 0.17, -w, w, INK.hoop, 'zZ'); }
      for (const s of [-1, 1]) kit.box(s * 0.5 - 0.06, s * 0.5 + 0.06, -0.3, -0.17, -w, w, INK.hoop);
      // its three walls: riveted plate up to the chest, laps and a rail over it, bars from there to the roof
      const half = new THREE.Matrix4().makeRotationY(Math.PI);
      for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {   // frame: z out of the car; the side toward the planks stands open
        const f = m.clone().multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(0, 0, w)), chest = 1.25;
        for (const [g, inside] of [[f, 0], [f.clone().multiply(half), 1]]) {
          kit.at(g); const z = inside ? 0.006 : 0.012;
          kit.sheet(-w, w, 0, chest, z, INK.hull);
          for (const px of [-w + 0.07, -0.38, 0.38, w - 0.07]) { kit.box(px - 0.055, px + 0.055, 0, chest, z, z + 0.014, INK.hoop, 'zyY'); for (let y = 0.12; y < chest - 0.05; y += 0.16) for (const e of [-0.03, 0.03]) kit.stud(px + e, y, z + 0.014, 0.014, INK.hoop); }
          kit.box(-w, w, 0, 0.12, z, z + 0.022, INK.hoop, 'zyxX'); kit.box(-w, w, chest - 0.05, chest + 0.05, z - 0.02, z + 0.035, INK.hoop, 'xX');
          for (let px = -w + 0.18; px < w - 0.1; px += 0.17) kit.stud(px, chest, z + 0.035, 0.018, INK.iron);
        }
        kit.at(f); for (let px = -w + 0.15; px < w - 0.08; px += 0.17) if (Math.abs(px - 0.23) > 0.1 || turn !== Math.PI / 2) kit.tube([[px, chest, 0], [px, top, 0]], 0.014, 4, INK.hoop);
        kit.box(-w, w, 1.9, 1.96, -0.02, 0.02, INK.hoop, 'xX');
      }
      kit.at(m);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {   // corner posts of angle iron, and the shoes that ran on the rails
        kit.box(sx * (w + 0.035), sx * (w - 0.1), 0, top, sz * (w + 0.035), sz * (w + 0.015), INK.hoop, 'yY'); kit.box(sx * (w + 0.035), sx * (w + 0.015), 0, top, sz * (w + 0.035), sz * (w - 0.1), INK.hoop, 'yY');
      }
      for (const sx of [-1, 1]) for (const y of [-0.05, top + 0.2]) kit.box(sx * (w + 0.02), sx * (w + 0.2), y - 0.1, y + 0.1, 0.18, 0.42, INK.iron);
      // the gate: a lattice that folds, stuck half shut, under a header plate with the car's number
      const rods = 6, pitch = 0.17, gz = -w + 0.03, gx = -w + 0.1;
      for (let k = 0; k < rods; k++) kit.box(gx + k * pitch - 0.014, gx + k * pitch + 0.014, 0.02, 2.22, gz - 0.012, gz + 0.012, INK.iron, 'yY');
      for (let k = 0; k < rods - 1; k++) for (let y = 0.12; y < 2.0; y += 0.42) for (const e of [0, 1]) kit.tube([[gx + (k + e) * pitch, y, gz - 0.018], [gx + (k + 1 - e) * pitch, y + 0.42, gz - 0.018]], 0.009, 3, INK.hoop);
      kit.at(m.clone().multiply(half)); kit.sheet(-w, w, 2.22, top, w + 0.02, INK.hull); kit.box(-w, w, 2.2, 2.26, w - 0.04, w + 0.06, INK.hoop); for (let px = -w + 0.1; px < w; px += 0.15) for (const y of [2.31, top - 0.08]) kit.stud(px, y, w + 0.02, 0.015, INK.hoop);
      kit.into(part, 'sign'); text('K-2', 0, 2.42, 0.24, w + 0.026, TINTS.bone); paint('stripes', 0, -0.085, 2.2, 0.14, w + 0.056, TINTS.yellow);
      // the crosshead: two channels across the roof, the wheel between its cheeks
      kit.into(part, 'metal').at(m);
      for (const s of [-1, 1]) { kit.box(-w - 0.05, w + 0.05, top + 0.14, top + 0.36, s * 0.2 - 0.03, s * 0.2 + 0.03, INK.hoop); kit.box(-0.2, 0.2, top + 0.36, top + 0.74, s * 0.16 - 0.02, s * 0.16 + 0.02, INK.hull); }
      kit.drum([0, top + 0.6, -0.08], [0, top + 0.6, 0.08], 0.26, 16, INK.iron); for (const s of [-1, 1]) kit.drum([0, top + 0.6, s * 0.08], [0, top + 0.6, s * 0.115], 0.32, 16, INK.hoop); kit.drum([0, top + 0.6, -0.22], [0, top + 0.6, 0.22], 0.05, 6, INK.iron);
      kit.box(w - 0.32, w - 0.04, 1.36, 1.86, w - 0.12, w - 0.03, INK.iron);   // the panel inside, its little screen dead
      kit.into(part, 'glass'); kit.box(w - 0.28, w - 0.08, 1.58, 1.8, w - 0.126, w - 0.12, INK.glass, only('z'));
      // the rails it ran on, up into the dark and down into it, tied to each other
      kit.into(part, 'metal').at(world);
      for (const s of [-1, 1]) { const rx = x + s * 1.42; for (let y = -10; y < ROOM_ROOF; y += 3) { const y1 = Math.min(y + 3, ROOM_ROOF + 0.1); kit.box(rx - 0.07, rx + 0.07, y, y1, z + 0.43, z + 0.46, INK.hoop, 'yY'); kit.box(rx - 0.012, rx + 0.012, y, y1, z + 0.32, z + 0.43, INK.hoop, 'yYZ'); } }
      for (const y of [-6, 4.6, 9]) kit.box(x - 1.42, x + 1.42, y, y + 0.14, z + 0.46, z + 0.54, INK.hoop);
      kit.into(part, 'dull').at(world);
      for (const s of [-1, 1]) kit.tube([[x + s * 0.1, 2.5, z], [x + s * 0.14, 8, z + 0.1], [x + s * 0.12, ROOM_ROOF + 0.1, z + 0.05]], 0.018, 3, INK.rubber);
      kit.tube([[x + 0.9, 2.1, z + 0.6], [x + 1.0, 0.6, z + 0.7], [x + 0.95, -1.4, z + 0.75]], [0.02, 0.02, 0.008], 3, INK.rubber);   // a cable torn loose under it
      names.shaft = [x, z];
    }
    kit.free = false; kit.shade = true;
  });

  // -- the way over a pit whose bridge does not begin at the door: a string of small lamps. A signpost at the edge
  // before the door, posts with a pale rope from it to the first planks, a rope along the edges of the planks, and a
  // post with an arrow in every bend. A tin screen hides the later lamps from the bank you come from, so that nothing
  // calls from across the pit: each one is seen when you are on the way to it.
  PITS.forEach((pit) => {
    const inPit = (r) => r >= pit.r0 && r <= pit.r1, door = CHECKPOINTS.find(([, r]) => r < pit.r0 && r >= pit.r0 - 3);
    if (!door || tileAt(door[0], pit.r0) !== '~') return;
    const part = partOf(pit.r0).i, h = BRIDGE_W / 2, k = CELL / 2, way = []; for (let at = door; at && at[1] <= pit.r1 + 1; at = stepToExit(...at)) way.push(at);
    const first = way.findIndex(([, r]) => inPit(r)), head = way[first], lip = cellZ(pit.r0) + k, doorX = cellX(door[0]), doorZ = cellZ(pit.r0 - 2), turn = Math.sign(head[0] - door[0]);
    kit.free = true; kit.shade = false;
    const pole = (x, z, y0, y1) => { kit.into(part, 'metal').at(world); kit.box(x - 0.045, x + 0.045, y0, y1, z - 0.045, z + 0.045, INK.steel, 'y'); };
    const lamp = (x, y, z, s) => { kit.into(part, 'dull').at(world); kit.drum([x, y, z], [x, y + 0.07, z], 0.055, 6, INK.tin); lamps.push({ x, y: y + 0.07 + s * 0.24, z, s }); };
    // a bent sheet of tin beside a flame, between it and the bank you come from. spread: how far round it reaches; aside: turned off the line to the door
    const screen = (x, y, z, spread, rad = 0.17, aside = 0) => {
      const mid = Math.atan2(doorX - x, doorZ - z) + aside, ring = [-1, -0.5, 0, 0.5, 1].map((e) => [x + Math.sin(mid + e * spread) * rad, z + Math.cos(mid + e * spread) * rad]); kit.into(part, 'dull').at(world);
      for (let i = 0; i < 4; i++) { const [ax, az] = ring[i], [bx, bz] = ring[i + 1]; kit.quad([ax, y, az], [bx, y, bz], [bx, y + 0.34, bz], [ax, y + 0.34, az], INK.dark); kit.quad([bx, y, bz], [ax, y, az], [ax, y + 0.34, az], [bx, y + 0.34, bz], INK.dark); }
    };
    const rope = (p, q, sag) => { kit.into(part, 'dull').at(world); const pts = []; for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f - sag * 4 * f * (1 - f), p[2] + (q[2] - p[2]) * f]); } kit.tube(pts, 0.02, 4, INK.cord); };
    // an arrow in the plane z of the frame; w: half its length, below nought when it points to the left
    const arrow = (w, l, z, tint) => { const c = [[-w, -l, z], [w, -l, z], [w, l, z], [-w, l, z]]; kit.decal('>', ...(w > 0 ? c : c.reverse()), tint); };
    // a pale board with an arrow, read by one who walks along (dx, dz); right: the way on is to the right
    const sign = (x, y, z, dx, dz, right) => {
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dx, -dz)).setPosition(x, y, z), e = right ? 1 : -1;
      kit.into(part, 'dull').at(m); kit.box(-0.5, 0.5, -0.17, 0.17, 0.05, 0.08, INK.chalked);
      kit.into(part, 'sign').at(m); arrow(0.4 * e, 0.15, 0.084, TINTS.soot);
    };
    // the bank: the signpost, two posts, the bridge head's own; the rope runs through them all
    const z = lip + 0.4, x0 = doorX + turn * 0.7, x1 = cellX(head[0]) - turn * (h + 0.1), posts = [0, 1, 2].map((i) => x0 + (x1 - x0) * i / 3);
    posts.forEach((x, i) => { pole(x, z, 0, i ? 0.95 : 1.62); lamp(x, i ? 0.95 : 1.62, z, i ? 0.26 : 0.34); rope([x, 0.86, z], i < 2 ? [posts[i + 1], 0.86, z] : [x1, 0.9, lip + 0.25], 0.16); });
    sign(posts[0], 1.36, z, 0, -1, turn > 0);
    lamp(cellX(head[0]) + turn * (h + 0.1), 1.09, lip + 0.25, 0.34);
    kit.into(part, 'sign').at(floorAt(doorX + turn * 0.5, lip + 2.3));   // chalked large on the floor where you come in
    arrow(1.05 * turn, 0.75, 0.012, TINTS.bone);
    // the planks
    let bends = 0;
    for (let i = first; i < way.length - 1; i++) {
      const [c, r] = way[i], cx = cellX(c), cz = cellZ(r), into = [c - way[i - 1][0], way[i - 1][1] - r], on = [way[i + 1][0] - c, r - way[i + 1][1]];   // the way here and the way on, as x and z
      const right = on[0] * -into[1] + on[1] * into[0], next = tileAt(...way[i + 1]);
      if (tileAt(c, r) === '+') {
        // pale rope lashed along every open edge
        for (const [dc, dr] of DIRS) {
          const n = tileAt(c + dc, r + dr), leads = n !== '~' && n !== '#', e = h + 0.03, out = (a, s) => [cx + (dc ? dc * a : s * e), 0.02, cz + (dr ? -dr * a : s * e)];
          if (leads) for (const s of [-1, 1]) rope(out(e, s), out(k, s), 0.03); else rope(out(e, -1), out(e, 1), 0.03);
        }
        if (right) {   // a bend: straight ahead of you a post, its arrow and its lamp
          const px = cx + into[0] * (h + 0.12), pz = cz + into[1] * (h + 0.12); pole(px, pz, -0.2, 1.5); sign(px, 1.24, pz, into[0], into[1], right > 0); lamp(px, 1.5, pz, 0.36);
          if (bends++) screen(px, 1.5, pz, 0.62, 0.2);
        } else if (next !== '+' && inPit(way[i + 1][1]) || i === first + 1) {   // on the long stretches, one lamp at the side
          const px = cx - Math.abs(into[1]) * (h + 0.1), pz = cz - Math.abs(into[0]) * (h + 0.1); pole(px, pz, -0.2, 1.0); lamp(px, 1.0, pz, 0.28);
          if (bends) screen(px, 1.0, pz, 0.95);
        }
      } else if (inPit(r) && next === '+') {   // off the island: two posts where the planks go on
        for (const s of [-1, 1]) pole(cx + on[0] * (k - 0.25) + on[1] * s * (h + 0.1), cz + on[1] * (k - 0.25) + on[0] * s * (h + 0.1), 0, 1.1);
        const lx = cx + on[0] * (k - 0.25) - Math.abs(on[1]) * (h + 0.1), lz = cz + on[1] * (k - 0.25) - Math.abs(on[0]) * (h + 0.1); lamp(lx, 1.1, lz, 0.34); screen(lx, 1.1, lz, 0.95);
      }
    }
    // the far bank's own lamp stands on the post to the right of the planks (hollow.js)
    { const [c] = way.find(([, r]) => r > pit.r1); screen(cellX(c) + h + 0.1, 1.09, cellZ(pit.r1) - k - 0.25, 0.29, 0.3, Math.sign(doorX - cellX(c)) * 0.13); }   // open toward the last bend
    kit.free = false; kit.shade = true;
  });

  // ================================================================== on the floor
  // Checkpoints: a steel cover let into the floor (hollow.js lays the copper ring on it that warms when it has
  // saved you) and three tallow lamps in tins.
  for (const [c, r] of CHECKPOINTS) {
    const part = partOf(r).i, x = cellX(c), z = cellZ(r);
    kit.into(part, 'metal').at(world); kit.shade = false; kit.free = true;
    kit.box(x - 1.2, x + 1.2, 0, 0.05, z - 1.2, z + 1.2, INK.steel, 'y'); kit.box(x - 1.08, x + 1.08, 0.05, 0.062, z - 1.08, z + 1.08, INK.dark, 'y');
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.box(x + u * 1.13 - 0.03, x + u * 1.13 + 0.03, 0.05, 0.075, z + v * 1.13 - 0.03, z + v * 1.13 + 0.03, INK.iron, 'y');
    kit.into(part, 'dull');
    for (const [lx, lz, h] of checkpointLamps(c, r)) { kit.tube([[lx, 0.06, lz], [lx, 0.06 + h, lz]], [0.06, 0.052], 6, INK.tin, 2); }
    kit.shade = true; kit.free = false;
  }
  // The old city's paint on the floor of its corridors: a line along one wall, worn through, and the section's number.
  for (const run of runs) {
    if (!run.low || run.side || run.n < 3 || !['tunnel', 'switch', 'door', 'out'].includes(run.part.key)) continue;
    kit.into(run.part.i, 'sign').at(run.m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));   // x along the wall, y out from it, z down: paint faces up
    const flip = (name, x, y, w, h, tint) => { const z = -0.008, c = [[x - w / 2, y + h / 2, z], [x + w / 2, y + h / 2, z], [x + w / 2, y - h / 2, z], [x - w / 2, y - h / 2, z]]; kit.decal(name, c[0], c[1], c[2], c[3], tint); };
    for (let i = 0; i < run.n; i++) { const [c, r] = run.cells[i], t = tileAt(c, r); if (t === 'C' || chance(0.28)) continue; flip('line', i * CELL + 2, 0.62, 3.7, 0.1, TINTS.pale); }
  }

  // Rubble along the foot of the walls: what has come off them. Never at a checkpoint, a stone or a door.
  kit.shade = false;
  for (const run of runs) {
    if (!run.low) continue;
    for (let i = 0; i < run.n; i++) {
      const [c, r] = run.cells[i], t = tileAt(c, r); if (t === 'C' || gateAt(c, r) || chance(0.45)) continue;
      kit.into(run.part.i, 'dull').at(run.m);
      for (let k = 0, n = 1 + Math.floor(rnd() * 4); k < n; k++) {
        const x = i * CELL + R(0.3, 3.7), s = R(0.07, 0.2), z = R(0.1, 0.42 - s), h = s * R(0.5, 1), sk = R(-0.4, 0.4) * s;
        if (!run.free(x - s, x + s, 0, 0.3) && run.marks.some(([a, b, y0]) => a < x + s && b > x - s && y0 < 0.4)) continue;
        const p = [[x - s, 0, z - s * 0.8], [x + s, 0, z - s], [x + s * 0.9, 0, z + s], [x - s * 0.8, 0, z + s * 0.7]], q = p.map(([px, , pz]) => [x + (px - x) * 0.6 + sk, h, z + (pz - z) * 0.6]);
        for (let e = 0; e < 4; e++) kit.quad(p[(e + 1) % 4], p[e], q[e], q[(e + 1) % 4], INK.concrete);
        kit.quad(q[3], q[2], q[1], q[0], INK.concrete);
      }
    }
  }
  kit.shade = true;

  // ================================================================== odd things, as before: boots hung in a row in the last chamber, a child's chair facing a dead end
  {
    const part = PARTS[PARTS.length - 1].i;
    kit.into(part, 'dull').at(world); kit.shade = false; kit.free = true;
    for (let i = 0; i < 5; i++) {
      const x = cellX(6) + i * 2 + R(-0.2, 0.2), z = cellZ(EXIT[1] - 1) + R(-0.6, 0.6), l = R(1.4, 2.5), yaw = R(0, 6);
      kit.tube([[x, 5, z], [x, 5 - l, z]], 0.008, 3, INK.rope);
      kit.at(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 5 - l - 0.18, z));
      kit.box(-0.065, 0.065, -0.16, 0.16, -0.07, 0.07, INK.oldwood); kit.box(-0.065, 0.065, -0.19, -0.09, -0.21, 0.07, INK.oldwood); kit.at(world);
    }
    names.out = [cellX(8), cellZ(EXIT[1] - 1)];
    const ends = []; for (let r = LOW_ROOF_ROW + 2; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tileAt(c, r) === '.' && !roomRow(r) && DIRS.filter(([dc, dr]) => open(c + dc, r + dr)).length === 1) ends.push([c, r]);
    if (ends.length) {
      const [c, r] = ends[Math.floor(rnd() * ends.length)], [dc, dr] = DIRS.find(([dc, dr]) => !open(c + dc, r + dr) && open(c - dc, r - dr)) || [0, 1];
      kit.into(partOf(r).i, 'dull').at(new THREE.Matrix4().makeRotationY(Math.atan2(-dc, dr) + Math.PI).setPosition(cellX(c) + dc * 1.1, 0, cellZ(r) - dr * 1.1));
      kit.box(-0.21, 0.21, 0.295, 0.345, -0.2, 0.2, INK.wood); kit.box(-0.21, 0.21, 0.335, 0.785, 0.155, 0.205, INK.wood);
      for (const [x, z] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) kit.box(x - 0.02, x + 0.02, 0, 0.3, z - 0.02, z + 0.02, INK.wood, 'yY');
    }
    kit.shade = true; kit.free = false;
  }

  // ================================================================== one mesh for each part and material
  const parts = PARTS.map((p) => ({ part: p, group: new THREE.Group(), near: cellZ(p.r0) + CELL / 2, far: cellZ(p.r1) - CELL / 2 }));
  let triangles = 0; const count = {};
  for (const bin of kit.bins.values()) {
    if (!bin.idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bin.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(bin.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(bin.col, 3));
    if (bin.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(bin.uv, 2));
    g.setIndex(bin.idx); g.computeBoundingSphere(); triangles += bin.idx.length / 3; count[PARTS[bin.part].key] = (count[PARTS[bin.part].key] || 0) + bin.idx.length / 3;
    const mesh = new THREE.Mesh(g, MAT[bin.mat]); mesh.matrixAutoUpdate = false; mesh.name = `${PARTS[bin.part].key} ${bin.mat}`; if (bin.mat === 'sign') mesh.renderOrder = 2;
    parts[bin.part].group.add(mesh);
  }
  for (const p of parts) group.add(p.group);

  // ---- dust in the torch light: a few dozen motes round the eye, drifting toward the way out (design/art.md 8).
  // Each is one small lit triangle turned to the eye, added to the picture: it shows only where light falls on it.
  const MOTES = 56, span = [7, 3.2, 7], seeds = new Float32Array(MOTES * 4), mp = new Float32Array(MOTES * 9), mn = new Float32Array(MOTES * 9), drift = new THREE.Vector3(), off = new THREE.Vector3(), aim = new THREE.Vector3();
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3).setUsage(THREE.DynamicDrawUsage)); mg.setAttribute('normal', new THREE.BufferAttribute(mn, 3).setUsage(THREE.DynamicDrawUsage));
  const motes = new THREE.Mesh(mg, MAT.motes); motes.frustumCulled = false; motes.renderOrder = 3; if (MAT.motes) group.add(motes);
  const dust = (dt, t) => {
    const eye = LOOK.uEye.value, here = inMaze(eye.z) ? stepToExit(colOf(eye.x), rowOf(eye.z)) : null;
    if (here) aim.set(cellX(here[0]) - cellX(colOf(eye.x)), 0.04, cellZ(here[1]) - cellZ(rowOf(eye.z))).normalize().multiplyScalar(0.22); else aim.set(0, 0.05, 0);
    drift.lerp(aim, Math.min(1, dt * 0.8)); off.addScaledVector(drift, dt);
    for (let i = 0; i < MOTES; i++) {
      const o = i * 9, f = (k) => { const v = seeds[i * 4 + k] + (off.getComponent(k) + (k === 1 ? 0 : Math.sin(t * 0.3 + i) * 0.06)) / span[k] - eye.getComponent(k) / span[k]; return (v - Math.floor(v) - 0.5) * span[k] + eye.getComponent(k); };
      const x = f(0), y = f(1) + 0.2, z = f(2), dx = eye.x - x, dy = eye.y - y, dz = eye.z - z, d = Math.hypot(dx, dy, dz) || 1, s = (0.0022 + seeds[i * 4 + 3] * 0.003) * clamp((d - 1.4) * 1.2, 0, 1);
      const nx = dx / d, ny = dy / d, nz = dz / d, rl = Math.hypot(nz, nx) || 1, rx = nz / rl, rz = -nx / rl, ux = ny * rz, uy = nz * rx - nx * rz, uz = -ny * rx;
      mp[o] = x - rx * s; mp[o + 1] = y - uy * s * 0.6; mp[o + 2] = z - rz * s; mp[o + 3] = x + rx * s - ux * 0; mp[o + 4] = y - uy * s * 0.6; mp[o + 5] = z + rz * s; mp[o + 6] = x + ux * s; mp[o + 7] = y + uy * s * 1.1; mp[o + 8] = z + uz * s;
      for (let k = 0; k < 9; k += 3) { mn[o + k] = nx; mn[o + k + 1] = ny; mn[o + k + 2] = nz; }
    }
    mg.attributes.position.needsUpdate = true; mg.attributes.normal.needsUpdate = true;
  };

  // The rule of the walking room (the tests run this): below 2.2 m nothing stands further than 0.45 m out from a
  // wall, and nothing at all in a cage, a niche or at a stone. Only with `audit`. Returns what breaks it.
  const check = () => {
    const bad = [], wallNear = (x, z) => { const c = colOf(x), r = rowOf(z); let best = 9; for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) if (!open(c + dc, r + dr)) { const ex = Math.max(Math.abs(x - cellX(c + dc)) - 2, 0), ez = Math.max(Math.abs(z - cellZ(r + dr)) - 2, 0); best = Math.min(best, Math.hypot(ex, ez)); } return best; };
    for (const bin of kit.bins.values()) for (let i = 0; i < bin.checks.length; i += 3) {
      const x = bin.checks[i], y = bin.checks[i + 1], z = bin.checks[i + 2]; if (!inMaze(z)) continue;
      const c = colOf(x), r = rowOf(z), d = wallNear(x, z);
      if (open(c, r) && d > 0.451) bad.push(`${bin.mat} of ${PARTS[bin.part].key} stands ${d.toFixed(2)} m from a wall at ${c},${r}, ${y.toFixed(2)} m up`);
      else if (open(c, r) && (tileAt(c, r) === '=' || tileAt(c, r) === 'n' || sealed(c, r))) bad.push(`${bin.mat} in the cage or niche ${c},${r}`);
      else if (STONES.some(([sc, sr]) => Math.hypot(x - cellX(sc), z - cellZ(sr)) < 0.7)) bad.push(`${bin.mat} at the stone of ${c},${r}`);
    }
    for (const p of PARTS) if (!names[p.key]) bad.push(`${p.name} has nothing to name (${p.mark})`);
    return [...new Set(bad)];
  };

  return {
    check,
    triangles, count, parts, names,
    // Each frame: a part further off than the black fog lets you see is not drawn. From the swing cave only the
    // first hall can be seen; from the climb shaft, where the air is clear, the last parts through the way out.
    update(dt = 0, t = 0) {
      dust(dt, t);
      const z = LOOK.uEye.value.z, inside = z < HALL_Z + 8 && z > CLIMB_Z - 2;
      for (const p of parts) p.group.visible = inside ? z < p.near + 46 && z > p.far - 46 : z > HALL_Z ? p.part.i === 0 : z > p.far - 130;
    },
    dust,
  };
}

export { Kit, INK, TINTS, along, lin, skin, flat, VERDIGRIS };
