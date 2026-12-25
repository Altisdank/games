// Chapter 2 and 3 places, all procedural:
//   the hatch under the pillar of light, the Hollow Below (swing cave, the walled maze of the
//   Watchers and the Blind, the climb shaft) and the Core Anchor that hangs over the canyon.
// The Hollow sits far off to the side of the surface world, running down -Z like everything else.
// Look (design/art.md 3, 8): generated rock walls pushed by 3D noise (collision stays flat boxes),
// painted triplanar stone, wet flagstones, roots, chalk wayfinding and a few things that feel wrong.
import * as THREE from 'three';
import { patchScan, resolveBoxes, buildAnchors, centerX, terrainHeight } from './world.js';
import { mulberry } from './util.js';
import { rockTexture, floorTexture, chalkTexture, flames, grime, PAL, beamMaterial } from './look.js';
import { noise3, castTexture, slabTexture, signTexture, wallTint, wallKind, partOf, checkpointLamps, dressMaze } from './dressing.js';
import {
  HX, HALL_Z, CLIMB_Z, COLS, ROWS, CELL, LOW_ROOF_ROW, GATES, CHECKPOINTS, EXIT, START, NICHES,
  tileAt, cellX, cellZ, rowOf, colOf, inMaze, clearAt, tileAtPos, stepToExit, distanceField, blocksBody, idx,
  PITS, ROOMS, ROOM_ROOF, DROP, BRIDGE_W, bridgeDeck, roomRow,
} from './maze.js';
import { TUNE } from './tuning.js';

export { HX, HALL_Z, CLIMB_Z };
export const EXIT_Y = 36;                     // height of the last ledge, under daylight

// Still water is a mirror, and the torch is beside the eye: its own highlight would lie under your feet, never in
// view. So the water gives back a warm streak of the flame ahead of you, broken by ripples, only as bright as the
// light that reaches it: nothing with the torch out.
function glint(mat) {
  const patched = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    patched(sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      #if NUM_POINT_LIGHTS > 0
      {
        float gWet = uTriWet * triW.y * smoothstep(0.45, 0.2, triTop.a), gD = length(vViewPosition);
        vec3 gLight = vec3(0.0);
        for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) gLight += pointLights[i].color * getDistanceAttenuation(distance(pointLights[i].position, -vViewPosition), pointLights[i].distance, pointLights[i].decay);
        float gSide = (-vViewPosition.x - 0.2) / max(gD, 0.5), gRipple = 0.55 + 0.45 * lkNoise(vec3(vWPos.x * 7.0, uTime * 0.25, vWPos.z * 2.2));
        float gStreak = exp(-gSide * gSide * 90.0) * smoothstep(1.2, 3.0, gD) * gRipple + 0.12;
        outgoingLight += gLight * gWet * gStreak * 0.05;
      }
      #endif
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key + 'G';
  return mat;
}

function makeMaterials() {
  const mobile = matchMedia('(pointer: coarse)').matches, size = mobile ? 256 : 512;
  const rockT = rockTexture(3, { size }), floorT = floorTexture(5, size), castT = castTexture(size);
  const tri = (side, top, scale, wet = 0) => ({ side, top, scale, wet });
  // What the old city left (dressing.js): vertex colours carry the rust, the verdigris and the grime.
  const hung = (o) => patchScan(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  return {
    rock: patchScan(new THREE.MeshStandardMaterial({ color: 0x8c8780, roughness: 0.95, flatShading: true }), { tri: tri(rockT, rockT, 0.12) }),
    stone: patchScan(new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9, flatShading: true }), { tri: tri(rockT, floorT, 0.3) }),
    wood: patchScan(new THREE.MeshStandardMaterial({ color: 0x5a3c26, roughness: 0.85, flatShading: true })),
    // The walls: cast by the old city (one canvas is a cell wide) or the cave's own rock. What is large on them, the
    // damp, the runs and the mark the water left, is in the vertices, so nothing comes back every few metres.
    wall: patchScan(new THREE.MeshStandardMaterial({ color: 0x8896b8, roughness: 0.93, flatShading: true, vertexColors: true }), { tri: tri(castT, castT, 0.25) }),
    rockwall: patchScan(new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.95, flatShading: true, vertexColors: true }), { tri: tri(rockT, rockT, 0.3) }),
    // One floor for each stretch between the pits: a fifth under water at first, a third in the deep galleries,
    // nearly dry toward the way out.
    floors: [0.2, 0.33, 0.06].map((wet) => glint(patchScan(new THREE.MeshStandardMaterial({ color: 0x878896, roughness: 0.92 }), { tri: tri(rockT, slabTexture(size, wet), 0.25, 1) }))),
    roof: patchScan(new THREE.MeshStandardMaterial({ color: 0x565864, roughness: 1, flatShading: true }), { tri: tri(castT, castT, 0.25) }),
    bars: patchScan(new THREE.MeshStandardMaterial({ color: 0x5a3a2c, metalness: 0.55, roughness: 0.6 })),
    moss: new THREE.MeshStandardMaterial({ color: 0xcfc6ae, roughness: 1, transparent: true, opacity: 0.55, emissive: 0x1c1a16, side: THREE.DoubleSide, depthWrite: false }),
    hand: new THREE.MeshStandardMaterial({ color: 0xcfc6ae, roughness: 1, transparent: true, opacity: 0.72, emissive: 0x1c1a16, side: THREE.DoubleSide, depthWrite: false }),
    plate: patchScan(new THREE.MeshStandardMaterial({ color: 0x6a665e, roughness: 0.8 })),
    inlay: new THREE.MeshStandardMaterial({ color: PAL.verdigris, roughness: 0.6, emissive: 0x0c1410 }),
    scratch: new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 1 }),
    bone: patchScan(new THREE.MeshStandardMaterial({ color: 0xcfc4a8, roughness: 0.75 })),
    daylight: new THREE.MeshBasicMaterial({ color: 0xfff0d0, fog: false }),
    cloth: patchScan(new THREE.MeshStandardMaterial({ color: 0x6a5238, roughness: 1, side: THREE.DoubleSide })),
    mossGreen: patchScan(new THREE.MeshStandardMaterial({ color: PAL.verdigris, roughness: 1 })),
    metal: hung({ metalness: 0.5, roughness: 0.62 }), dull: hung({ roughness: 0.95 }), glass: hung({ roughness: 0.2 }),
    motes: new THREE.MeshStandardMaterial({ color: 0xdcd3bc, roughness: 1, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
    sign: patchScan(new THREE.MeshStandardMaterial({ alphaMap: signTexture(), vertexColors: true, transparent: true, alphaTest: 0.04, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })),
  };
}

// A hand pressed into the dust: palm and four fingers, flat on the floor, fingers toward -Z.
function handGeometry() {
  const palm = new THREE.Shape().absellipse(0, 0, 0.11, 0.13, 0, Math.PI * 2);
  const fingers = [[-0.08, 0.17, 0.1], [-0.03, 0.2, 0.12], [0.025, 0.2, 0.12], [0.075, 0.17, 0.1]].map(([x, y, l]) =>
    new THREE.Shape().moveTo(x - 0.018, y - 0.05).lineTo(x + 0.018, y - 0.05).lineTo(x + 0.014, y + l - 0.05).lineTo(x - 0.014, y + l - 0.05));
  const thumb = new THREE.Shape().moveTo(0.1, -0.02).lineTo(0.13, -0.04).lineTo(0.2, 0.05).lineTo(0.17, 0.07);
  return new THREE.ShapeGeometry([palm, ...fingers, thumb]).rotateX(-Math.PI / 2);
}

// The same hand, dried on a wall or a floor where it must be seen: broad palm, and fingers that spread.
function dryHandGeometry() {
  const oval = (x, y, rx, ry, turn) => new THREE.Shape().absellipse(x, y, rx, ry, 0, Math.PI * 2, false, turn);
  return new THREE.ShapeGeometry([oval(0.005, -0.035, 0.092, 0.075, 0), oval(-0.012, 0.045, 0.088, 0.05, 0.1), oval(-0.112, 0.155, 0.02, 0.058, 0.36), oval(-0.05, 0.2, 0.023, 0.078, 0.1), oval(0.012, 0.212, 0.024, 0.084, -0.04), oval(0.074, 0.188, 0.022, 0.074, -0.2), oval(0.138, 0.03, 0.025, 0.07, -0.85)], 7).rotateX(-Math.PI / 2);
}

// How far the rock is pushed in or out at a point (3D noise, so every player sees the same walls).
const rockPush = (x, y, z) => (noise3(x * 0.55, y * 0.55, z * 0.55) - 0.5) * 0.34 + (noise3(x * 1.9 + 7, y * 1.9, z * 1.9) - 0.5) * 0.16;

const inset = (v, lo, hi, m) => { m = Math.min(m, (hi - lo) / 2); return Math.max(lo + m, Math.min(hi - m, v)); };

export function buildHollow(scene) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const MAT = makeMaterials();
  const colliders = [], platforms = [], anchors = [], lamps = [];
  const rnd = mulberry(77);

  const box = (x0, x1, y0, y1, z0, z1, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set(HX + (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); group.add(m); return m;
  };
  const block = (x0, x1, y0, y1, z0, z1) => colliders.push({ minX: HX + x0, maxX: HX + x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, on: true });
  // What stops you goes on far above what you see: no swing carries anyone over a wall.
  const solid = (x0, x1, z0, z1, y0 = -40, y1 = 70) => { box(x0, x1, y0, y1, z0, z1, MAT.rock); block(x0, x1, y0, 200, z0, z1); };
  const ledge = (x0, x1, z0, z1, top, thick = 2, mat = MAT.stone) => {
    box(x0, x1, top - thick, top, z0, z1, mat);
    // A timber edge and a row of oil lamps, so the next landing reads across the dark.
    if (top > 0) for (const z of [z0 + 0.25, z1 - 0.25]) {
      box(x0, x1, top - 0.45, top + 0.08, z - 0.22, z + 0.22, MAT.wood);
      for (let x = x0 + 2; x <= x1 - 2; x += 5) lamps.push({ x: HX + x, y: top + 0.45, z, s: 0.55 });
    }
    platforms.push({ minX: HX + x0, maxX: HX + x1, minZ: z0, maxZ: z1, top });
  };

  // Swing cave: three wide gaps over a drop.
  ledge(-12, 12, -16, 6, 30);
  ledge(-12, 12, -76, -52, 24);
  ledge(-12, 12, -130, -106, 16);
  for (const [y, z] of [[47, -34], [41, -91], [33, -146]]) anchors.push(new THREE.Vector3(HX, y, z));
  solid(-34, -23, HALL_Z, 6); solid(23, 34, HALL_Z, 6); solid(-27, 27, 6, 10);

  // The maze floor, and the climb shaft beyond it.
  const Z = CLIMB_Z;
  // One slab for each stretch of rows between the pits of the bridge rooms.
  const lips = [HALL_Z, ...PITS.flatMap((p) => [cellZ(p.r0) + CELL / 2, cellZ(p.r1) - CELL / 2]), Z - 66];
  for (let i = 0; i < lips.length; i += 2) ledge(-35, 35, lips[i + 1], lips[i], 0, 4, MAT.floors[Math.min(i / 2, MAT.floors.length - 1)]);
  buildRooms(group, MAT, lamps, platforms);
  const mazeParts = buildMaze(group, MAT, rnd, lamps);
  block(-2, 2, 5, 200, cellZ(6) - 2, cellZ(6) + 2);   // over the door in the tall wall

  // The climb shaft: each ledge is reached from the one before, turning round each time.
  solid(-31, -14, Z - 62, Z, 0, 70); solid(14, 31, Z - 62, Z, 0, 70); solid(-14, 14, Z - 66, Z - 62, 0, 70);
  box(-14, 14, 5, 70, Z - 1, Z, MAT.rock); block(-14, 14, 5, 200, Z, Z + 8);   // the face above the maze exit
  ledge(-12, 12, Z - 62, Z - 44, 12);
  ledge(-12, 12, Z - 18, Z, 24);
  ledge(-12, 12, Z - 62, Z - 44, EXIT_Y);
  const climbHooks = [[27, Z - 48, -Infinity], [39, Z - 13, 11], [51, Z - 48, 23]].map(([y, z, from]) => { const a = new THREE.Vector3(HX, y, z); a.from = from; anchors.push(a); return a; });
  box(-5, 5, EXIT_Y, EXIT_Y + 8, Z - 62, Z - 61.8, MAT.daylight);
  // daylight falling down the shaft from the way out
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 9, 40, 12, 1, true),
    beamMaterial(0xdcd3bc, 0.16));
  shaft.position.set(HX, EXIT_Y - 12, Z - 56); shaft.rotation.x = 0.12; group.add(shaft);
  buildAnchors(group, anchors);

  // Rubble to break up the flat faces of the cave and the shaft, and a roof to close the dark.
  const rubbleGeo = grime(new THREE.DodecahedronGeometry(1, 0), 0xffffff, { dark: 0.5, seed: 8, scale: 1.2 });
  const rubble = new THREE.InstancedMesh(rubbleGeo, MAT.rock, 300);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  for (let i = 0; i < 300; i++) {
    const roof = i % 3 === 0, z = rnd() < 0.62 ? HALL_Z + rnd() * 170 : CLIMB_Z - rnd() * 66, side = rnd() < 0.5 ? -1 : 1, half = z < CLIMB_Z ? 15 : 24;
    const r = 1 + rnd() * 2.6;
    P.set(HX + (roof ? (rnd() - 0.5) * half * 2 : side * (half + r * 0.4)), roof ? 58 + rnd() * 8 : rnd() * 34, z);
    Q.setFromEuler(E.set(rnd() * 6, rnd() * 6, 0));
    rubble.setMatrixAt(i, M.compose(P, Q, S.set(r, r * (roof ? 2.4 : 1), r)));
  }
  rubble.frustumCulled = false; group.add(rubble);
  box(-35, 35, 66, 67, Z - 66, 10, MAT.rock);
  // Long roots hanging into the swing cave.
  const roots = new THREE.InstancedMesh(new THREE.ConeGeometry(0.25, 1, 5, 1, true).translate(0, -0.5, 0), MAT.wood, 60);
  for (let i = 0; i < 60; i++) {
    const z = HALL_Z + 10 + rnd() * 150, x = HX + (rnd() - 0.5) * 44, l = 4 + rnd() * 14;
    roots.setMatrixAt(i, M.compose(P.set(x, 66, z), Q.setFromEuler(E.set((rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.3)), S.set(0.6 + rnd(), l, 0.6 + rnd())));
  }
  roots.frustumCulled = false; group.add(roots);
  group.add(flames(lamps));

  const zone = {
    anchors,
    // 'drop': off a bridge or a bank into a pit of the maze. It ends long before the bottom: black, and back on the bank.
    fallen: (p) => (p.y < -25 ? 'deep' : inMaze(p.z) && p.y < -TUNE.maze.bridge.fall ? 'drop' : ''),
    // lift: how far above the feet a top still counts as ground (a ledge edge catches you; a plank beside you does not).
    groundAt(x, z, y = Infinity) {
      let g = -Infinity;
      for (const p of platforms) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && p.top <= y + (p.lift ?? 1.3) && p.top > g) g = p.top;
      return g === -Infinity ? -1000 : g;
    },
    // In the maze: no wall or bars within half a metre (the full-move / one-axis slide does the rest).
    // Below the floor, falling, only the pit itself is open: nobody drifts in under a bank.
    walkable: (x, z, y = 0) => Math.abs(x - HX) < 34 && z < 9 && z > Z - 65 && clearAt(x, z, 0.5) && (y > -0.5 || !inMaze(z) || inPit(x, z, 0.6)),
    collide: (p) => resolveBoxes(colliders, p, 0.5, p.y + 0.4, p.y + 1.8),
    // A hook in the climb shaft counts once you stand on the ledge before it: from below, the rope would drag you through that ledge.
    anchorOk: (a, p) => !climbHooks.includes(a) || p.y >= a.from,
    // Come back a couple of steps in from the edge of the ledge you last stood on (the middle of a narrow one).
    safeSpot(p, out) {
      const f = platforms.find((f) => Math.abs(f.top - p.y) < 0.1 && p.x >= f.minX && p.x <= f.maxX && p.z >= f.minZ && p.z <= f.maxZ);
      // Not on a bridge: a fall from it puts you back on the bank (or the island) you last stood on.
      if (f && !f.bridge) out.set(inset(p.x, f.minX, f.maxX, 2), f.top, inset(p.z, f.minZ, f.maxZ, 2.5));
    },
    inMaze: (p) => inMaze(p.z),
    // No rope under the low roof: no reticle, no grabbing the swing-cave hook through the walls.
    ropeOk: (p) => !(inMaze(p.z) && rowOf(p.z) >= LOW_ROOF_ROW - 1),
    inNiche: (p) => inMaze(p.z) && tileAtPos(p.x, p.z) === 'n',
    onBoards: (p) => inMaze(p.z) && p.y > -0.5 && tileAtPos(p.x, p.z) === '+',
  };
  return { ...zone, ...mazeParts, group, colliders };
}

// Over a pit of a bridge room (a drop or a bridge cell), at least `m` metres from its walls.
const pitTile = (x, z) => { const t = tileAtPos(x, z); return t === '~' || t === '+'; };
const inPit = (x, z, m) => pitTile(x - m, z) && pitTile(x + m, z) && pitTile(x, z - m) && pitTile(x, z + m);

// One wall of a pit, from the lip down into the dark: rougher than the walls above, and nothing at its two ends, so
// that it meets its neighbours. Along (x0,z0)-(x1,z1), standing out toward (nx,nz). At the lip it stands flush with
// the edge you can step off; the first half metre is the old floor seen in section, pale, and the rock begins under it.
function pitFace(out, x0, z0, x1, z1, nx, nz) {
  const L = Math.hypot(x1 - x0, z1 - z0), nu = Math.max(2, Math.round(L)), ys = [0, -0.18, -0.5, -0.9, -1.5, -2.2, -3, -4, -5.2, -6.6, -8.4, -11, -15, -21, -DROP];
  const base = out.pos.length / 3, W = nu + 1;
  for (const y of ys) for (let i = 0; i <= nu; i++) {
    const u = i / nu, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, edge = Math.min(1, i / 2, (nu - i) / 2), deep = Math.min(1, -y / 0.9);
    const slab = y > -0.45 ? 0.1 * noise3(x * 2.3, 7, z * 2.3) - (y < -0.1 ? 0.07 : 0) : 0;   // broken off unevenly, and undercut
    const d = 0.03 + slab * edge + (Math.abs(rockPush(x * 1.3, y * 1.3, z * 1.3)) * 2.2 + Math.min(1, -y / 3) * 0.6 * noise3(x * 0.21, y * 0.4, z * 0.21)) * edge * deep;
    out.pos.push(x + nx * d, y, z + nz * d);
    const k = y > -0.45 ? 1.25 - 0.3 * noise3(x * 1.1, 2, z * 1.1) : (0.5 + 0.5 * noise3(x * 0.4, y * 0.3, z * 0.4)) * (0.9 - 0.5 * Math.min(1, -y / 14));   // wet rock, darker the further down
    out.col.push(k, k * (y > -0.45 ? 1 : 1.04), k * (y > -0.45 ? 0.96 : 1.02));
  }
  // Rows go down and u runs from the first corner to the second: which way round a triangle looks out depends on both.
  const out2 = ((x1 - x0) * nz - (z1 - z0) * nx) > 0;
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (out2) out.idx.push(a, c, b, b, c, d); else out.idx.push(a, b, c, b, d, c);
  }
}

// The bridge rooms (design/bridge.md): the pits, an island where the grid has floor inside one, the platforms of the
// plank bridges, the high roof, and a lamp at each bridge head. What is seen of the bridges and of the torn banks
// is in dressing.js. No material is made here: nothing is built for the graphics card when a room comes into view.
function buildRooms(group, MAT, lamps, platforms) {
  const h = BRIDGE_W / 2, k = CELL / 2;
  const add = (x0, x1, y0, y1, z0, z1, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); group.add(m); return m; };
  const rock = { pos: [], col: [], idx: [] };
  for (const pit of PITS) {
    const xW = cellX(pit.c0) - k, xE = cellX(pit.c1) + k, zN = cellZ(pit.r0) + k, zS = cellZ(pit.r1) - k;
    pitFace(rock, xW, zN, xE, zN, 0, -1); pitFace(rock, xW, zS, xE, zS, 0, 1);
    pitFace(rock, xW, zN, xW, zS, 1, 0); pitFace(rock, xE, zN, xE, zS, -1, 0);
    add(xW, xE, -DROP - 1, -DROP, zS, zN, MAT.rock);
    for (let r = pit.r0; r <= pit.r1; r++) for (let c = pit.c0; c <= pit.c1; c++) {
      const t = tileAt(c, r), cx = cellX(c), cz = cellZ(r);
      if (t === '~' || t === '#') continue;
      if (t !== '+') {   // an island: a pillar of the old floor left standing, rock under it on every side
        add(cx - k, cx + k, -DROP, 0, cz - k, cz + k, MAT.floors[1]);
        pitFace(rock, cx - k, cz + k, cx + k, cz + k, 0, 1); pitFace(rock, cx - k, cz - k, cx + k, cz - k, 0, -1);
        pitFace(rock, cx - k, cz - k, cx - k, cz + k, -1, 0); pitFace(rock, cx + k, cz - k, cx + k, cz + k, 1, 0);
        platforms.push({ minX: cx - k, maxX: cx + k, minZ: cz - k, maxZ: cz + k, top: 0 });
        continue;
      }
      for (const [x0, x1, z0, z1] of bridgeDeck(c, r)) platforms.push({ minX: cx + x0, maxX: cx + x1, minZ: cz + z0, maxZ: cz + z1, top: 0, bridge: true, lift: 0.35 });
      // Where the planks meet a bank: a small oil lamp on one of the two posts, so each end can be found in the dark.
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = tileAt(c + dc, r + dr);
        if (n === '~' || n === '#' || n === '+' || (r + dr >= pit.r0 && r + dr <= pit.r1)) continue;
        const bx = cx + dc * (k + 0.25), bz = cz - dr * (k + 0.25), near = dr < 0;   // near: the bank you come from
        lamps.push({ x: bx + (dc ? 0 : h + 0.1), y: 1.24, z: bz + (dc ? h + 0.1 : 0), s: near ? 0.34 : 0.2 });
      }
    }
  }
  if (rock.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rock.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(rock.col, 3)); g.setIndex(rock.idx);
    g.computeVertexNormals(); g.computeBoundingSphere();
    group.add(new THREE.Mesh(g, MAT.rockwall));
  }
  for (const room of ROOMS) {
    const zN = cellZ(room.r0) + k, zS = cellZ(room.r1) - k;
    add(HX - 34, HX + 34, ROOM_ROOF, ROOM_ROOF + 0.6, zS, zN, MAT.roof);
    // over each way in and out: the wall goes on up to the room's roof
    for (const r of [room.r0 - 1, room.r1 + 1]) for (let c = 0; c < COLS; c++) {
      if (tileAt(c, r) !== '#') plain(add(cellX(c) - k, cellX(c) + k, 5, ROOM_ROOF, cellZ(r) - k, cellZ(r) + k, MAT.wall), 0.62);
    }
    // Cold air standing in the pit: very faint, rising a little over the planks at the far side, so the bridge
    // and what stands on it are dark shapes against it before you step out.
    const p = room.pit, mist = new THREE.Mesh(new THREE.CylinderGeometry(9, 16, 16, 20, 1, true), beamMaterial(0x5f7480, 0.07));
    mist.position.set((cellX(p.c0) + cellX(p.c1)) / 2, -5.2, cellZ(p.r1) + 5); mist.scale.set(1.5, 1, 0.55); group.add(mist);
  }
}

// A mesh that uses a wall material needs a colour at every corner: one tone all over.
function plain(mesh, k = 1) {
  const n = mesh.geometry.attributes.position.count;
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(k), 3)); return mesh;
}

// How far the wall at a point of a face stands out into the open cell (c,r) (wall toward dc,dr).
function wallDepth(c, r, dc, dr, along, y) {
  const x = cellX(c) + dc * 2 + (dr ? along : 0), z = cellZ(r) - dr * 2 + (dc ? along : 0), u = along / CELL + 0.5;
  const edge = Math.max(0, Math.min(1, u * 4, (1 - u) * 4));
  return rockPush(x, y, z) * edge * wallKind(r + dr, r).rough;
}

// One wall face: a grid on the plane of a wall cell's side, pushed along its normal by 3D noise.
// The push fades to nothing at the side edges, so neighbouring faces always meet without a seam.
// kind: { rough, tide, lined } (dressing.js). Two rows of corners lie close together where the water stood, so its
// mark is a sharp line and not a slow fade.
function pushFace(out, cx, cz, nx, nz, h, kind) {
  const tx = -nz, tz = nx;                                    // along the face
  const ox = cx + nx * CELL / 2, oz = cz + nz * CELL / 2;      // face centre
  const nu = 8, rows = [], roof = h < 6 ? 5 : h;
  for (let y = 0; y < Math.min(h, 6); y += 0.5) rows.push(y);
  for (let y = 6; y < h; y += y < 12 ? 1.5 : 4) rows.push(y);
  rows.push(h, kind.tide - 0.03, kind.tide + 0.05); rows.sort((a, b) => a - b);
  const base = out.pos.length / 3;
  for (const y of rows) for (let i = 0; i <= nu; i++) {
    const u = i / nu, s = (u - 0.5) * CELL, x = ox + tx * s, z = oz + tz * s;
    const edge = Math.min(1, u * 4, (1 - u) * 4), top = y > 5.2 ? Math.max(0.3, 1 - (y - 5.2) / 6) : 1;
    const d = rockPush(x, y, z) * edge * top * kind.rough;
    const mark = Math.abs(y - kind.tide) < 0.06 ? (noise3(x * 0.9, 3, z * 0.9) - 0.5) * 0.09 : 0;   // the water mark wavers a little
    out.pos.push(x + nx * d, y + mark, z + nz * d);
    const t = wallTint(x, y + (y > kind.tide ? 0.01 : 0), z, kind.tide, kind.lined, roof);
    out.col.push(t[0], t[1], t[2]);
  }
  const W = nu + 1;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
    // wind so the face looks out along (nx, nz)
    out.idx.push(a, c, b, b, c, d);
  }
}

// Walls, low roof, bars, gate frames, checkpoint plates, handprints, chalk, scratches, bones and the odd things.
function buildMaze(group, MAT, rnd, lamps) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
  const open = (c, r) => tileAt(c, r) !== '#';
  // Only faces that look onto open floor are built, one mesh for each part of the maze and each kind of wall
  // (so what is off screen is culled, and a part that is far away can be hidden whole).
  const chunks = new Map();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (open(c, r)) continue;
    const h = r < 6 ? 66 : r === 6 ? 30 : 5;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nr < 0 || !open(nc, nr)) continue;
      const hh = roomRow(nr) ? ROOM_ROOF + 0.6 : nr < 6 ? h : Math.min(h, nr === 6 ? 30 : 5.6);
      const kind = wallKind(r, nr), key = partOf(nr).i + (kind.lined ? 'wall' : 'rockwall');
      if (!chunks.has(key)) chunks.set(key, { pos: [], col: [], idx: [], mat: kind.lined ? MAT.wall : MAT.rockwall, part: partOf(nr) });
      // grid row r grows toward -z: a step of +1 row is a step of -CELL in z
      pushFace(chunks.get(key), cellX(c), cellZ(r), dc, -dr, hh, kind);
    }
  }
  const walls = [];
  for (const { pos, col, idx: ix, mat, part } of chunks.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    g.computeVertexNormals(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat); group.add(mesh); walls.push({ mesh, part });
  }

  const box = (x0, x1, y0, y1, z0, z1, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); group.add(m); return m;
  };
  // The low roof, in stretches: the bridge rooms have their own, high up.
  const eaves = [cellZ(LOW_ROOF_ROW) + CELL / 2, ...ROOMS.flatMap((m) => [cellZ(m.r0) + CELL / 2, cellZ(m.r1) - CELL / 2]), CLIMB_Z];
  for (let i = 0; i < eaves.length; i += 2) box(HX - 34, HX + 34, 5, 5.6, eaves[i + 1], eaves[i], MAT.roof);
  plain(box(cellX(8) - 2, cellX(8) + 2, 5, 30, cellZ(6) - 2, cellZ(6) + 2, MAT.wall), 0.7);   // over the door in the tall wall

  // Under the low roof: roots and short stalactites hanging over the open cells.
  const openCells = [];
  for (let r = LOW_ROOF_ROW; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (open(c, r) && !roomRow(r)) openCells.push([c, r]);
  const drips = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 1, 5).rotateX(Math.PI).translate(0, -0.5, 0), MAT.roof, 160);
  for (let i = 0; i < 160; i++) {
    const [c, r] = openCells[Math.floor(rnd() * openCells.length)], l = 0.25 + rnd() * (rnd() < 0.2 ? 1.3 : 0.6);
    drips.setMatrixAt(i, M.compose(P.set(cellX(c) + (rnd() - 0.5) * 3.4, 5, cellZ(r) + (rnd() - 0.5) * 3.4), Q.identity(), S.set(0.6 + rnd() * 1.4, l, 0.6 + rnd() * 1.4)));
  }
  group.add(drips);

  // Bars: rusted rods across the cell, at right angles to the way through, on the edge that faces a sealed cage.
  const fallen = [], heap = mulberry(91);
  const bars = [], reach = distanceField(START[0], START[1], (t) => !blocksBody(t), false);
  const sealed = (c, r) => open(c, r) && reach[idx(c, r)] === Infinity;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (tileAt(c, r) !== '=') continue;
    const across = open(c, r - 1) || open(c, r + 1) ? 'x' : 'z';   // the passage runs along z: rods spread along x
    const [dc, dr] = across === 'x' ? (sealed(c, r - 1) ? [0, -1] : sealed(c, r + 1) ? [0, 1] : [0, 0]) : (sealed(c - 1, r) ? [-1, 0] : sealed(c + 1, r) ? [1, 0] : [0, 0]);
    const g = new THREE.Group(); g.position.set(cellX(c) + dc * 1.85, 0, cellZ(r) - dr * 1.85); g.userData.x = g.position.x; group.add(g);
    const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 5), MAT.bars, 12);
    for (let i = 0; i < 12; i++) { const o = -1.83 + i * 0.333; rods.setMatrixAt(i, M.compose(P.set(across === 'x' ? o : 0, 2.5, across === 'x' ? 0 : o), Q.setFromEuler(E.set((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.04)), S.set(1, 1, 1))); }
    g.add(rods);
    for (const y of [0.6, 4.4]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(across === 'x' ? 4 : 0.14, 0.14, across === 'x' ? 0.14 : 4), MAT.bars); rail.position.y = y; g.add(rail); }
    bars.push({ c, r, group: g, shake: 0 });
    // The bars stand at the far edge of their cell but you stop at the near one: fallen stone lies there, so you see why.
    for (const s of dc || dr ? [-1] : [-1, 1]) for (let i = 0; i < 7; i++) {
      const o = -1.65 + i * 0.55 + (heap() - 0.5) * 0.2, k = 1.7 + (heap() - 0.5) * 0.25, q = 0.17 + heap() * 0.17;
      const ex = across === 'x' ? o : (dc || 1) * s * k, ez = across === 'x' ? -(dr || 1) * s * k : o;
      fallen.push(M.compose(P.set(cellX(c) + ex, q * 0.45, cellZ(r) + ez), Q.setFromEuler(E.set(heap() * 6, heap() * 6, 0)), S.set(q * 1.5, q, q * 1.2)).clone());
    }
  }
  const rubble = new THREE.InstancedMesh(grime(new THREE.DodecahedronGeometry(1, 0), 0xffffff, { dark: 0.4, seed: 4 }), MAT.stone, fallen.length);
  fallen.forEach((m, i) => rubble.setMatrixAt(i, m)); group.add(rubble);

  // Checkpoints: a verdigris ring that warms when it has saved you, and three small flames. The steel cover it lies
  // on and the tins the flames stand in are in dressing.js.
  const plates = CHECKPOINTS.map(([c, r]) => {
    const inlay = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), MAT.inlay.clone());
    inlay.position.set(cellX(c), 0.08, cellZ(r)); group.add(inlay);
    for (const [x, z, h] of checkpointLamps(c, r)) lamps.push({ x, y: 0.06 + h + 0.06, z, s: 0.13 });
    return { c, r, inlay };
  });

  // The way out, followed cell by cell.
  const route = [];
  for (let at = START; at; at = stepToExit(...at)) route.push(at);
  // Handprints in the dust every second cell along the way out: faint, enough to follow.
  const prints = route.filter(([c, r], i) => i % 2 === 1 && tileAt(c, r) !== '+');
  const hands = new THREE.InstancedMesh(handGeometry(), MAT.moss, prints.length);
  prints.forEach(([c, r], i) => {
    const next = stepToExit(c, r) || [c, r + 1];
    const yaw = Math.atan2(-(next[0] - c), (next[1] - r)) + (rnd() - 0.5) * 0.5;
    Q.setFromAxisAngle(up, yaw);
    hands.setMatrixAt(i, M.compose(P.set(cellX(c) + (rnd() - 0.5) * 1.2, 0.03, cellZ(r) + (rnd() - 0.5) * 1.2), Q, S.setScalar(1.4)));
  });
  group.add(hands);

  // Every wall face that looks onto open floor (below the high landing).
  const faces = [];
  for (let r = 7; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!open(c, r) || tileAt(c, r) === '~' || tileAt(c, r) === '+') continue;   // what lies at a wall's foot needs a floor
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!open(c + dc, r + dr)) faces.push([c, r, dc, dr]);
  }
  // A decal flat on a wall face: (c,r) the open cell, (dc,dr) toward the wall; s along the face, y height.
  const marks = [];   // where the chalk and the scratches are: nothing is hung over them (dressing.js)
  const onWall = (c, r, dc, dr, along, y, scale, roll = 0) => {
    marks.push({ c, r, dc, dr, along, y, half: scale / 2 });
    const k = 2 - wallDepth(c, r, dc, dr, along, y) - 0.05;
    const x = cellX(c) + dc * k + (dr ? along : 0), z = cellZ(r) - dr * k + (dc ? along : 0);
    const yaw = Math.atan2(-dc, dr);   // plane +z faces back into the cell
    return M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, yaw, roll, 'YXZ')), S.setScalar(scale));
  };

  // Chalk: the earlier expedition's arrows along the way out, tallies, and marks that turn wrong.
  const arrowT = chalkTexture((g) => { g.lineWidth = 7; g.beginPath(); g.moveTo(14, 66); g.lineTo(104, 62); g.moveTo(82, 38); g.lineTo(108, 62); g.lineTo(80, 88); g.stroke(); }, 128, 128, 3);
  const tallyT = chalkTexture((g, r) => { g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(24 + i * 18, 30 + r() * 6); g.lineTo(22 + i * 18 + r() * 4, 96); g.stroke(); } g.beginPath(); g.moveTo(12, 84); g.lineTo(104, 40); g.stroke(); }, 128, 128, 5);
  const wrongT = chalkTexture((g) => { g.lineWidth = 6; g.beginPath(); g.moveTo(16, 64); g.lineTo(70, 62); g.quadraticCurveTo(96, 60, 92, 30); g.lineTo(80, 12); g.stroke(); g.beginPath(); g.arc(64, 96, 10, 0, Math.PI * 1.4); g.stroke(); }, 128, 128, 7);
  const chalkMat = (t) => new THREE.MeshStandardMaterial({ map: t, color: 0xdcd3bc, transparent: true, alphaTest: 0.25, roughness: 1, emissive: 0x24201a, emissiveMap: t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const plane = new THREE.PlaneGeometry(1, 1);
  const arrows = [], tallies = [], wrongs = [];
  route.forEach(([c, r], i) => {
    if (r < 7 || i % 3) return;
    const next = stepToExit(c, r); if (!next) return;
    const mc = next[0] - c, mr = next[1] - r;
    // a side wall parallel to the way: the arrow points along it
    const side = [[mr, mc], [-mr, -mc]].map(([dc, dr]) => [dc, dr]).find(([dc, dr]) => !open(c + dc, r + dr));
    if (!side) return;
    const [dc, dr] = side;
    // in the plane's frame +x runs along -dr,+dc rotated by yaw; pick the roll that points the way
    const ax = Math.cos(Math.atan2(-dc, dr)), az = -Math.sin(Math.atan2(-dc, dr));
    const dirX = mc, dirZ = -mr, dot = ax * dirX + az * dirZ;
    arrows.push(onWall(c, r, dc, dr, (rnd() - 0.5) * 1.5, 1.2 + rnd() * 0.5, 0.75, dot >= 0 ? 0 : Math.PI).clone());
  });
  for (let i = 0; i < 16; i++) { const [c, r, dc, dr] = faces[Math.floor(rnd() * faces.length)]; tallies.push(onWall(c, r, dc, dr, (rnd() - 0.5) * 2.4, 0.9 + rnd() * 1.4, 0.55 + rnd() * 0.3, (rnd() - 0.5) * 0.4).clone()); }
  for (let i = 0; i < 6; i++) { const [c, r, dc, dr] = faces[Math.floor(rnd() * faces.length)]; wrongs.push(onWall(c, r, dc, dr, (rnd() - 0.5) * 2.4, 1 + rnd(), 0.8, (rnd() - 0.5) * 0.6).clone()); }
  for (const [list, t] of [[arrows, arrowT], [tallies, tallyT], [wrongs, wrongT]]) {
    const im = new THREE.InstancedMesh(plane, chalkMat(t), list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.renderOrder = 2; group.add(im);
  }

  // Scratches on the walls (the Stare's territory) and bones at their feet: something has been kept down here.
  const scratch = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.9, 0.035), MAT.scratch, 120);
  const bones = new THREE.InstancedMesh(grime(new THREE.CylinderGeometry(0.035, 0.03, 0.5, 5), 0xffffff, { dark: 0.35, seed: 3, scale: 9 }), MAT.bone, 14);
  for (let i = 0; i < 30; i++) {
    const [c, r, dc, dr] = faces[Math.floor(rnd() * faces.length)], h = 0.9 + rnd() * 2.2, along = (rnd() - 0.5) * 2.4;
    marks.push({ c, r, dc, dr, along: along + 0.12, y: h, half: 0.55 });
    for (let k = 0; k < 4; k++) {
      const w = 2 - wallDepth(c, r, dc, dr, along + k * 0.08, h) - 0.02;
      const x = cellX(c) + dc * w + (dr ? along + k * 0.08 : 0), z = cellZ(r) - dr * w + (dc ? along + k * 0.08 : 0);
      Q.setFromAxisAngle(dc ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), 0.3 + k * 0.03);
      scratch.setMatrixAt(i * 4 + k, M.compose(P.set(x, h - k * 0.04, z), Q, S.set(1, 1 - k * 0.12, 1)));
    }
  }
  for (let i = 0; i < 14; i++) {
    const [c, r, dc, dr] = faces[Math.floor(rnd() * faces.length)];
    Q.setFromEuler(E.set(Math.PI / 2, rnd() * 6, 0));
    bones.setMatrixAt(i, M.compose(P.set(cellX(c) + dc * 1.5 + (rnd() - 0.5), 0.04, cellZ(r) - dr * 1.5 + (rnd() - 0.5)), Q, S.setScalar(0.6 + rnd() * 0.8)));
  }
  group.add(scratch, bones);

  // From the second galleries on the objective says to follow the handprints: from every checkpoint there, some
  // are plain to see. Pairs in the dust from three metres ahead of it, and dry ones on the walls beside the way.
  const NAMED = GATES[3][1], pressed = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), Zb = new THREE.Vector3();
  const stepOf = ([c, r]) => { const n = stepToExit(c, r) || [c, r + 1]; return [n[0] - c, r - n[1]]; };   // the way on, as x and z
  const press = (x, y, z, fx, fz, nx, ny, nz, s) => { Y.set(nx, ny, nz); Zb.set(-fx, 0, -fz); X.crossVectors(Y, Zb); pressed.push(M.makeBasis(X, Y, Zb).scale(S.setScalar(s)).setPosition(x, y, z).clone()); };
  const onSide = ([c, r], [dc, dr]) => {   // where neither chalk nor scratches are
    if (open(c + dc, r + dr)) return;
    const [fx, fz] = stepOf([c, r]), back = dr ? -fx : -fz;   // back: toward where you come from
    const along = (dr ? [1.3, 0.6, -0.1, -0.8] : [-0.2, 0.3, -0.7, -1.2]).map((a) => a * back).find((a) => !marks.some((k) => k.c === c && k.r === r && k.dc === dc && k.dr === dr && Math.abs(k.along - a) < k.half + 0.3 && Math.abs(k.y - 1.5) < k.half + 0.3)); if (along === undefined) return;
    for (const [o, y] of [[-0.24, 1.42], [0.24, 1.58]]) { const a = along + o, w = 2 - wallDepth(c, r, dc, dr, a, y) - 0.05; press(cellX(c) + dc * w + (dr ? a : 0), y, cellZ(r) - dr * w + (dc ? a : 0), fx, fz, -dc, 0, dr, 1.15); }
  };
  for (const cp of CHECKPOINTS) {
    if (cp[1] < NAMED) continue;
    const way = [cp]; while (way.length < 5) { const n = stepToExit(...way[way.length - 1]); if (!n) break; way.push(n); }
    for (let d = 3, k = 0; d < 9; d += 0.75, k++) {
      const i = Math.floor(d / CELL), a = way[i], b = way[i + 1]; if (!b || pitTile(cellX(a[0]), cellZ(a[1])) || pitTile(cellX(b[0]), cellZ(b[1]))) break;
      const [fx, fz] = stepOf(a), f = d - i * CELL, side = k % 2 ? 0.26 : -0.26; press(cellX(a[0]) + fx * f - fz * side, 0.035, cellZ(a[1]) + fz * f + fx * side, fx, fz, 0, 1, 0, 1.25);
    }
    for (const at of way.slice(1, 4)) { const [fx] = stepOf(at); if (roomRow(at[1])) continue; if (fx) onSide(at, [0, 1]); else onSide(at, [-1, 0]); }
  }
  for (const g of GATES) if (g[1] > NAMED) onSide(g, [-1, 0]);
  const dry = new THREE.InstancedMesh(dryHandGeometry(), MAT.hand, pressed.length); pressed.forEach((m, i) => dry.setMatrixAt(i, m)); dry.renderOrder = 2; dry.name = 'handprints'; group.add(dry);

  // Cairns at the junctions: three stones stacked by someone who meant to come back.
  const cairns = [];
  for (const [c, r] of openCells) {
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dc, dr]) => open(c + dc, r + dr)).length;
    if (n >= 3 && rnd() < 0.5) for (let k = 0; k < 3; k++) cairns.push([cellX(c) + 1.35 * (rnd() < 0.5 ? -1 : 1), 0.14 + k * 0.22, cellZ(r) + 1.35 * (rnd() < 0.5 ? -1 : 1), 0.22 - k * 0.05, k]);
  }
  const cairnMesh = new THREE.InstancedMesh(grime(new THREE.DodecahedronGeometry(1, 0), 0xffffff, { dark: 0.4, seed: 2 }), MAT.stone, cairns.length);
  let last = null;
  cairns.forEach(([x, y, z, s, k], i) => { if (k === 0) last = [x, z]; cairnMesh.setMatrixAt(i, M.compose(P.set(last[0], y, last[1]), Q.setFromEuler(E.set(rnd(), rnd() * 6, rnd())), S.set(s * 1.3, s, s * 1.2))); });
  group.add(cairnMesh);

  // Cords hanging from the roof that sway with no wind.
  const cordSpots = [];
  for (let i = 0; i < 28; i++) { const [c, r] = openCells[Math.floor(rnd() * openCells.length)]; cordSpots.push({ x: cellX(c) + (rnd() - 0.5) * 3, z: cellZ(r) + (rnd() - 0.5) * 3, l: 1.2 + rnd() * 1.6, ph: rnd() * 6 }); }
  const cords = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.02, 1, 4).translate(0, -0.5, 0), MAT.cloth, cordSpots.length);
  cords.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(cords);

  // The two lamps beside the stopped clock over the door (the clock itself, the boots hung in the last chamber and
  // the child's chair at a dead end are in dressing.js).
  lamps.push({ x: cellX(8) - 2.4, y: 6.2, z: cellZ(6) + 2.2, s: 0.7 }, { x: cellX(8) + 2.4, y: 6.2, z: cellZ(6) + 2.2, s: 0.7 });

  // Hiding niches: the same hung sacking and moss everywhere, so you learn the shape.
  for (const [c, r] of NICHES) {
    const dc = c < 8 ? 1 : -1;   // the niche opens toward the middle
    const sack = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.6, 3, 6), MAT.cloth);
    const pa = sack.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin(pa.getX(i) * 4 + pa.getY(i) * 1.3) * 0.08);
    sack.geometry.computeVertexNormals();
    sack.position.set(cellX(c) + dc * 1.9, 2.95, cellZ(r) - 1.15); sack.rotation.y = dc * Math.PI / 2; group.add(sack);
    const moss = new THREE.Mesh(new THREE.CircleGeometry(1.3, 9).rotateX(-Math.PI / 2), MAT.mossGreen); moss.position.set(cellX(c), 0.02, cellZ(r)); group.add(moss);
  }

  // Pale daylight on the floor where the maze opens into the climb shaft.
  {   // a wash of light with no edge: brightest in the middle, gone at the sides and at both ends
    const len = cellZ(EXIT[1]) - 2 - CLIMB_Z, wash = new THREE.PlaneGeometry(3.8, len, 2, 1).rotateX(-Math.PI / 2), n = wash.attributes.normal, p = wash.attributes.position;
    for (let i = 0; i < n.count; i++) if (Math.abs(p.getX(i)) > 1) n.setXYZ(i, Math.sign(p.getX(i)), 0.05, 0);
    const m = new THREE.Mesh(wash, beamMaterial(0xdcd3bc, 0.5)); m.position.set(cellX(EXIT[0]), 0.02, CLIMB_Z + len / 2); group.add(m);
  }

  // What the old city left on the walls and under the roof.
  const dress = dressMaze({ group, MAT, lamps, wallDepth, marks, audit: !!globalThis.auditDressing });

  const ctmp = { M: new THREE.Matrix4(), Q: new THREE.Quaternion(), E: new THREE.Euler(), P: new THREE.Vector3(), S: new THREE.Vector3() };
  return {
    dress,
    bars, plates,
    setCheckpoint(c, r) { for (const p of plates) { const on = p.c === c && p.r === r; p.inlay.material.color.setHex(on ? 0xc08a4a : PAL.verdigris); p.inlay.material.emissive.setHex(on ? 0x3a2410 : 0x0c1410); } },
    // A rattle of the bars at (c,r), seen as a shudder.
    shakeBars(c, r) { const b = bars.find((b) => b.c === c && b.r === r); if (b) b.shake = 1; },
    updateMaze(dt, t) {
      for (const b of bars) { b.shake = Math.max(0, b.shake - dt * 2.5); b.group.position.x = b.group.userData.x + Math.sin(t * 60) * 0.04 * b.shake; }
      const { M, Q, E, P, S } = ctmp;
      cordSpots.forEach((s, i) => cords.setMatrixAt(i, M.compose(P.set(s.x, 5, s.z), Q.setFromEuler(E.set(Math.sin(t * 0.7 + s.ph) * 0.12, 0, Math.sin(t * 0.53 + s.ph * 1.3) * 0.12)), S.set(1, s.l, 1))));
      cords.instanceMatrix.needsUpdate = true;
      dress.update(dt, t);
    },
  };
}

// The way down: an iron ring set in the floor behind the pedestal, a brazier burning either side.
export function buildHatch(scene, relicPos) {
  const z = relicPos.z - 18, x = centerX(z);
  const pos = new THREE.Vector3(x, terrainHeight(x, z), z);
  const g = new THREE.Group(); g.position.copy(pos); g.visible = false; scene.add(g);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: PAL.soot }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 0.35;
  const iron = patchScan(new THREE.MeshStandardMaterial({ color: 0x5a3a2c, metalness: 0.6, roughness: 0.5 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(4, 0.35, 6, 40), iron);
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.45;
  const steps = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.2, 3, 24, 1, true), iron); steps.position.y = -1.1;
  g.add(hole, rim, steps);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.25, 1.4, 6), iron); b.position.set(s * 5.5, 0.7, 0); g.add(b); }
  g.add(flames([{ x: -5.5, y: 1.9, z: 0, s: 1.7 }, { x: 5.5, y: 1.9, z: 0, s: 1.7 }]));
  return { group: g, pos };
}

// The final goal: the Core Anchor, a floating stone keel in brass rings high over the canyon,
// and the way up to it: iron hoops with pennants and a lantern on each.
export function buildFinale(scene) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const at = (z, y) => new THREE.Vector3(centerX(z), y, z);
  const path = [at(-300, 24), at(-230, 46), at(-165, 70)], goal = at(-90, 98);
  const iron = patchScan(new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.6, roughness: 0.55, flatShading: true }));
  const brass = patchScan(new THREE.MeshStandardMaterial({ color: 0xb9823f, metalness: 0.85, roughness: 0.35 }));
  const stone = patchScan(new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.9, flatShading: true }), { tri: { side: rockTexture(41, { size: 256 }), scale: 0.1 } });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xdcd3bc, roughness: 0.95, side: THREE.DoubleSide });
  const wayGeo = new THREE.TorusGeometry(8, 0.45, 6, 44), pen = new THREE.PlaneGeometry(1.1, 3, 1, 3).translate(0, -1.5, 0);
  const lamps = [], pennants = [];
  for (const p of path) {
    const r = new THREE.Group(); r.position.copy(p); g.add(r);
    r.add(new THREE.Mesh(wayGeo, iron));
    for (let k = -2; k <= 2; k++) { const a = Math.PI / 2 + k * 0.3, m = new THREE.Mesh(pen, cloth); m.position.set(Math.cos(a) * 8, Math.sin(a) * 8 - 0.3, 0); r.add(m); pennants.push(m); }
    lamps.push({ x: p.x, y: p.y + 8.9, z: p.z, s: 2 });
  }
  const core = new THREE.Group(); core.position.copy(goal); g.add(core);
  const keel = new THREE.Mesh(new THREE.OctahedronGeometry(4, 1), stone); keel.scale.set(1, 1.8, 1); core.add(keel);
  const rings = [12, 17, 23].map((r) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.7, 6, 64), brass); core.add(m); return m; });
  const chains = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 120, 4, 1, true), iron, 4);
  const M = new THREE.Matrix4();
  [[6, 0], [-6, 0], [0, 6], [0, -6]].forEach(([x, z], i) => chains.setMatrixAt(i, M.makeTranslation(x, 62, z)));
  core.add(chains);
  for (const [x, z] of [[10, 0], [-10, 0], [0, 10], [0, -10]]) lamps.push({ x: goal.x + x, y: goal.y + 0.5, z: goal.z + z, s: 2.4 });
  g.add(flames(lamps));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 4, 400, 16, 1, true),
    beamMaterial(0xfff0d0, 0.3));
  core.add(beam);
  return {
    group: g, path, goal,
    update(t, whole) {
      rings.forEach((r, i) => { r.rotation.x = whole ? Math.PI / 2 : t * (0.3 + i * 0.17); r.rotation.y = whole ? 0 : t * 0.2 * (i - 1); });
      keel.rotation.y = t * 0.15;
      pennants.forEach((p, i) => { p.rotation.x = Math.sin(t * 2.1 + i * 1.3) * 0.4; });
    },
  };
}
