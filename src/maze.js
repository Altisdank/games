// The Hollow maze: one grid shared by the geometry, collision, sight, sound, enemies and guidance.
// Pure data and grid maths (no three.js), so Node tests can import it directly.
// Cell (c,r): centre x = HX + 4c - 32, z = -166 - 4r. Row 0 starts at HALL_Z; the last row runs on to CLIMB_Z.
export const HX = 1200, CELL = 4, COLS = 17;
export const LOW_ROOF_ROW = 7;   // rows 0-5 keep the high roof of the swing cave; row 6 is the tall wall

// # wall  . floor  = bars (blocks bodies, passes sight and sound)  n niche  o stone  C checkpoint
// w Watcher  b Blind  E exit. o C w b E n stand on floor.
// ~ the drop: open air over a pit. You and a stone can go over the edge, sight and sound pass, no beast walks there.
// + a bridge over the drop: planks BRIDGE_W wide down the middle of the cell, toward each neighbour that is not drop.
export const GRID = [
  '#...............#',
  '#...............#',
  '#...............#',
  '#.......C.......#',
  '#.......o.......#',
  '#...............#',
  '########.########',
  '########.########',
  '########.=.w.####',
  '########C########',
  '##.......########',
  '##.######..b.####',
  '##.#######=######',
  '##.............##',
  '##############C##',
  '#####......oo..##',
  '#####.###b#######',
  '#########C#######',
  '##o.........o..##',
  '##.###.###.###.##',
  '##.###.###.###.##',
  '##...#.....#...##',
  '##.###.###.###.##',
  '#n.###.###.###.n#',
  '##.............##',
  '########C########',
  // the first bridge room (design/bridge.md): learn it
  '##.............##',
  '##.....o.o.....##',
  '##~~~~~~+~~~~~~##',
  '##~~~~~~+~~~~~~##',
  '##~~~~~~+~~~~~~##',
  '##~~~~~~+~~~~~~##',
  '##~~~~~~+~~~~~~##',
  '##.............##',
  '##.............##',
  '########C########',
  '##.............##',
  '##.#####=#####.##',
  '##.###.....###.##',
  '##.###.###.###.##',
  '##...o.###.o...##',
  '#n.###.###.###.n#',
  '##.###.....###.##',
  '##.....###.....##',
  '####C#######C####',
  '####.o.....o.####',
  '########b########',
  '########C########',
  // the second bridge room: use it. Two bends and an island with a stone
  '##.............##',
  '##.o.........o.##',
  '##~~~+~~~~~~~~~##',
  '##~~~+~~~~~~~~~##',
  '##~~~+~~~~~~~~~##',
  '##~~~+++o+++~~~##',
  '##~~~~~~~~~+~~~##',
  '##~~~~~~~~~+~~~##',
  '##~~~~~~~~~+~~~##',
  '##.............##',
  '##.............##',
  '########C########',
  '######.....######',
  '########E########',
  '########.########',
];
export const ROWS = GRID.length;
export const HALL_Z = -164, CLIMB_Z = HALL_Z - CELL * ROWS - 2;
export const BRIDGE_W = 1.6, DROP = 30;   // metres: the planks' width, and how deep the pit is

// Routes are (col,row) literals, so every player in a room has the same maze and the same patrols.
// A route loops: after the last point it walks (by path) back to the first. One point: it stands guard.
export const ENEMIES = [
  { id: 'w0', kind: 'watcher', route: [[11, 8]], face: [-1, 0], sealed: true },   // sealed, looks west through the bars
  { id: 'b0', kind: 'blind', route: [[9, 11], [12, 11]], sealed: true },                      // sealed, rattles the bars at (10,12)
  { id: 'b1', kind: 'blind', route: [[9, 16]], face: [0, -1] },                 // sleeper in the only door
  { id: 'W1', kind: 'watcher', route: [[6, 21], [10, 21], [10, 24], [6, 24]] },
  { id: 'B2', kind: 'blind', route: [[12, 21], [14, 21], [14, 24], [2, 24]] },
  { id: 'B5', kind: 'blind', route: [[5, 33], [11, 33]] },                      // paces the far bank of the first bridge room
  { id: 'W2', kind: 'watcher', route: [[8, 38], [6, 38], [6, 40], [2, 40], [6, 40], [6, 42], [10, 42], [10, 38]], face: [0, 1] },
  { id: 'B3', kind: 'blind', route: [[14, 36], [14, 43], [10, 43], [10, 42], [6, 42], [6, 43], [2, 43], [2, 36]] },
  { id: 'b4', kind: 'blind', route: [[8, 46]], face: [0, -1] },                 // sleeper in the last door
  { id: 'B6', kind: 'blind', route: [[12, 57], [4, 57]] },                      // the far bank of the second room: one hears,
  { id: 'W3', kind: 'watcher', route: [[2, 58], [5, 58]] },                    // one sees
];

// The gates the objective names, in order. Passed once you stand on a row below it.
export const GATES = [[8, 6], [9, 16], [8, 25], [8, 35], [8, 46], [8, 59]];
export const START = [8, 1];

export const tileAt = (c, r) => (c < 0 || c >= COLS || r < 0 || r >= ROWS ? '#' : GRID[r][c]);
export const cellX = (c) => HX + CELL * c - 32;
export const cellZ = (r) => -166 - CELL * r;
export const colOf = (x) => Math.floor((x - HX + 34) / CELL);
export const rowOf = (z) => Math.min(ROWS - 1, Math.floor((HALL_Z - z) / CELL));
export const inMaze = (z) => z <= HALL_Z && z >= CLIMB_Z;
export const tileAtPos = (x, z) => tileAt(colOf(x), rowOf(z));
export const idx = (c, r) => r * COLS + c;
export const idxAt = (x, z) => idx(Math.max(0, Math.min(COLS - 1, colOf(x))), Math.max(0, rowOf(z)));
// Roof height over a point: the swing cave's high roof, the low roof of the maze, the tall bridge rooms.
export const ROOM_ROOF = 14;
export const roomRow = (r) => ROOMS.some((m) => r >= m.r0 && r <= m.r1);
export const roofAt = (z) => (!inMaze(z) || rowOf(z) < LOW_ROOF_ROW ? 66 : roomRow(rowOf(z)) ? ROOM_ROOF : 5);

export const blocksSight = (t) => t === '#';
export const blocksBody = (t) => t === '#' || t === '=';
export const enemyOk = (t) => !blocksBody(t) && t !== 'n' && t !== '~';   // they never enter a niche, nor walk on air
export const isDrop = (t) => t === '~';
export const isBridge = (t) => t === '+';
// Floor you can walk a guide line over: not a wall, not bars, not the drop (a bridge is floor).
const walkOk = (t) => !blocksBody(t) && t !== '~';

// Where the planks of bridge cell (c,r) lie, in metres from the cell's middle: a square in the middle and an arm
// toward each neighbour that is not drop or wall. [x0, x1, z0, z1] each; a row further on lies at lower z.
const DECKS = new Map();
export function bridgeDeck(c, r) {
  const key = idx(c, r);
  if (!DECKS.has(key)) {
    const h = BRIDGE_W / 2, k = CELL / 2, out = [[-h, h, -h, h]];
    const on = (dc, dr) => { const t = tileAt(c + dc, r + dr); return t !== '~' && t !== '#'; };
    if (on(1, 0)) out.push([h, k, -h, h]);
    if (on(-1, 0)) out.push([-k, -h, -h, h]);
    if (on(0, 1)) out.push([-h, h, -k, -h]);
    if (on(0, -1)) out.push([-h, h, h, k]);
    DECKS.set(key, out);
  }
  return DECKS.get(key);
}
// Is there floor under (x,z)? Not on a wall, bars or the drop, and on a bridge cell only where the planks are.
// margin: this far from any edge still counts as air (room for a body).
function floorUnder(x, z) {
  const c = colOf(x), r = rowOf(z), t = tileAt(c, r);
  if (t !== '+') return t !== '#' && t !== '=' && t !== '~';
  const dx = x - cellX(c), dz = z - cellZ(r);
  return bridgeDeck(c, r).some(([x0, x1, z0, z1]) => dx >= x0 && dx <= x1 && dz >= z0 && dz <= z1);
}
export function floorAt(x, z, margin = 0) {
  if (!inMaze(z)) return true;
  return margin > 0 ? floorUnder(x - margin, z) && floorUnder(x + margin, z) && floorUnder(x, z - margin) && floorUnder(x, z + margin) : floorUnder(x, z);
}
// The bridge rooms. PITS: the rows of each drop and the columns it spans. ROOMS: each pit with its two banks
// (the open rows before and after it, up to the door rows), which share its high roof.
export const PITS = (() => {
  const out = [];
  GRID.forEach((row, r) => {
    if (!/[~+]/.test(row)) return;
    const c0 = row.search(/[~+]/), c1 = row.length - 1 - [...row].reverse().join('').search(/[~+]/), last = out[out.length - 1];
    if (last && last.r1 === r - 1) { last.r1 = r; last.c0 = Math.min(last.c0, c0); last.c1 = Math.max(last.c1, c1); } else out.push({ r0: r, r1: r, c0, c1 });
  });
  return out;
})();
const wide = (r) => r >= 0 && r < GRID.length && !/[~+]/.test(GRID[r]) && (GRID[r].match(/#/g) || []).length <= 4;   // an open bank row
export const ROOMS = PITS.map((p) => { let r0 = p.r0, r1 = p.r1; while (wide(r0 - 1)) r0--; while (wide(r1 + 1)) r1++; return { r0, r1, c0: p.c0, c1: p.c1, pit: p }; });
// At a drop: in it, or within two cells of one, where whatever goes over its edge stands before it does.
export const atPit = (x, z) => { const c = colOf(x), r = rowOf(z); return PITS.some((p) => r >= p.r0 - 2 && r <= p.r1 + 2 && c >= p.c0 - 2 && c <= p.c1 + 2); };
export const pitAt = (c, r) => PITS.findIndex((p) => r >= p.r0 && r <= p.r1 && c >= p.c0 && c <= p.c1);

function find(ch) {
  const out = [];
  GRID.forEach((row, r) => [...row].forEach((t, c) => { if (t === ch) out.push([c, r]); }));
  return out;
}
export const STONES = find('o'), CHECKPOINTS = find('C'), NICHES = find('n'), EXIT = find('E')[0];

// No wall or bars within r metres (a square test: cells are far larger than r).
export function clearAt(x, z, r) {
  for (const dx of [-r, r]) for (const dz of [-r, r]) {
    if (inMaze(z + dz) && blocksBody(tileAtPos(x + dx, z + dz))) return false;
  }
  return true;
}

// Metres along the floor from one cell to every other (8-way, no corner cutting). Sound uses
// pass = not a wall (it goes through bars and niches); bodies use enemyOk.
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
export function distanceField(c0, r0, pass = (t) => !blocksSight(t), diagonal = true) {
  const dist = new Float32Array(COLS * ROWS).fill(Infinity);
  if (!pass(tileAt(c0, r0))) return dist;
  dist[idx(c0, r0)] = 0;
  let open = [[c0, r0]];
  // Few distinct step costs on a small grid: a sorted frontier is plenty.
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[idx(...open[i])] < dist[idx(...open[bi])]) bi = i;
    const [c, r] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    const d0 = dist[idx(c, r)];
    for (const [dc, dr, k] of NB) {
      if (k > 1 && (!diagonal || !pass(tileAt(c + dc, r)) || !pass(tileAt(c, r + dr)))) continue;
      const nc = c + dc, nr = r + dr;
      if (!pass(tileAt(nc, nr))) continue;
      const d = d0 + k * CELL, i = idx(nc, nr);
      if (d < dist[i]) { if (dist[i] === Infinity) open.push([nc, nr]); dist[i] = d; }
    }
  }
  return dist;
}

// Cells (4-way) an enemy walks from a to b. If b cannot be reached, it ends at the reachable cell nearest b.
export function pathCells([c0, r0], [c1, r1]) {
  const prev = new Int32Array(COLS * ROWS).fill(-2), q = [[c0, r0]];
  prev[idx(c0, r0)] = -1;
  let best = [c0, r0], bestD = Infinity;
  for (let h = 0; h < q.length; h++) {
    const [c, r] = q[h], d = Math.hypot(c - c1, r - r1);
    if (d < bestD) { bestD = d; best = [c, r]; if (d === 0) break; }
    for (const [dc, dr] of NB.slice(0, 4)) {
      const nc = c + dc, nr = r + dr, i = idx(nc, nr);
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || prev[i] !== -2 || !enemyOk(tileAt(nc, nr))) continue;
      prev[i] = idx(c, r); q.push([nc, nr]);
    }
  }
  const out = [];
  for (let i = idx(...best); prev[i] !== -1 && prev[i] !== -2; i = prev[i]) out.unshift([i % COLS, Math.floor(i / COLS)]);
  return out;
}

// Straight sight line on the grid: walls block, bars do not, and a line through a wall corner is blocked.
export function sightClear(x0, z0, x1, z1) {
  const gx = (x0 - HX + 34) / CELL, gz = (HALL_Z - z0) / CELL, ex = (x1 - HX + 34) / CELL, ez = (HALL_Z - z1) / CELL;
  let c = Math.floor(gx), r = Math.floor(gz);
  const c1 = Math.floor(ex), r1 = Math.floor(ez), dx = ex - gx, dz = ez - gz, sx = Math.sign(dx), sz = Math.sign(dz);
  const tdx = sx ? Math.abs(1 / dx) : Infinity, tdz = sz ? Math.abs(1 / dz) : Infinity;
  let tx = sx > 0 ? (c + 1 - gx) * tdx : sx < 0 ? (gx - c) * tdx : Infinity;
  let tz = sz > 0 ? (r + 1 - gz) * tdz : sz < 0 ? (gz - r) * tdz : Infinity;
  for (let i = 0; i < 80; i++) {
    if (blocksSight(tileAt(c, r))) return false;
    if ((c === c1 && r === r1) || Math.min(tx, tz) > 1) return true;
    if (Math.abs(tx - tz) < 1e-9) {
      if (blocksSight(tileAt(c + sx, r)) || blocksSight(tileAt(c, r + sz))) return false;
      c += sx; r += sz; tx += tdx; tz += tdz;
    } else if (tx < tz) { c += sx; tx += tdx; } else { r += sz; tz += tdz; }
  }
  return true;
}

// Walking distance to the exit from every cell (bodies, 4-way, never over the drop): the guidance route downhill.
export const EXIT_FIELD = distanceField(EXIT[0], EXIT[1] + 1, walkOk, false);
// The next cell on the way out from (c,r), or null at the exit.
export function stepToExit(c, r) {
  let best = null, d = EXIT_FIELD[idx(c, r)];
  for (const [dc, dr] of NB.slice(0, 4)) {
    const nd = EXIT_FIELD[idx(c + dc, r + dr)];
    if (tileAt(c + dc, r + dr) !== '#' && nd < d) { d = nd; best = [c + dc, r + dr]; }
  }
  return best;
}

// Design checks (the tests run these): start reaches the exit with walls and bars closed and without touching the
// drop, every checkpoint, stone and niche is reachable, every patrol leg is a straight line over open floor,
// every route point can be walked to from the one before, and every bridge cell leads somewhere at both ends.
export function checkMaze() {
  const problems = [];
  if (GRID.some((row) => row.length !== COLS)) problems.push(`a row is not ${COLS} wide`);
  if (CLIMB_Z !== cellZ(ROWS - 1) - CELL) problems.push('CLIMB_Z does not follow the number of rows');
  const reach = distanceField(START[0], START[1], walkOk, false);
  const ok = ([c, r]) => reach[idx(c, r)] < Infinity;
  if (!ok(EXIT) || !ok([EXIT[0], EXIT[1] + 1])) problems.push('exit not reachable from the start');
  for (const [ch, list] of [['C', CHECKPOINTS], ['o', STONES], ['n', NICHES]]) for (const p of list) if (!ok(p)) problems.push(`${ch} at ${p} not reachable`);
  GRID.forEach((row, r) => [...row].forEach((t, c) => {
    if (t !== '+') return;
    const ways = NB.slice(0, 4).filter(([dc, dr]) => walkOk(tileAt(c + dc, r + dr))).length;
    if (!ok([c, r]) || ways < 2) problems.push(`bridge at ${c},${r} hangs in the air`);
  }));
  for (const g of GATES) if (!ok(g)) problems.push(`gate at ${g} not reachable`);
  for (const e of ENEMIES) {
    e.route.forEach(([c, r], i) => {
      if (!enemyOk(tileAt(c, r))) problems.push(`${e.id} route point ${c},${r} is not open floor`);
      const [pc, pr] = e.route[(i + e.route.length - 1) % e.route.length];
      if (e.route.length > 1 && !pathCells([pc, pr], [c, r]).some(([a, b]) => a === c && b === r) && !(pc === c && pr === r)) problems.push(`${e.id} cannot walk ${pc},${pr} -> ${c},${r}`);
      if (i === 0) return;
      if (pc !== c && pr !== r) { problems.push(`${e.id} leg ${pc},${pr} -> ${c},${r} is not straight`); return; }
      for (let k = 0, n = Math.abs(c - pc) + Math.abs(r - pr); k <= n; k++) {
        const t = tileAt(pc + Math.sign(c - pc) * k, pr + Math.sign(r - pr) * k);
        if (!enemyOk(t)) { problems.push(`${e.id} leg ${pc},${pr} -> ${c},${r} crosses '${t}'`); break; }
      }
    });
  }
  return problems;
}
