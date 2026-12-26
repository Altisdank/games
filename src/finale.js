// The last place and the last minute (design/ending.md): the Core Anchor, a cloven stone keel in three clockwork
// rings that hangs high over the canyon, the way up to it, what followed you there, and the ceremony when the shard
// goes home. Everything is a function of finale.t, so a skip, a pause and a finished game need no special care.
// Nothing is made in play: all of it hangs here hidden from the start and is warmed up with the rest (warmup.js).
import * as THREE from 'three';
import { patchScan, centerX } from './world.js';
import { rockTexture, flames, beamMaterial, LOOK } from './look.js';
import { stareBody } from './creatures.js';
import { clamp, lerp, sstep, angleLerp, mulberry } from './util.js';

// Seconds after start(). done: the sky is open and nothing moves on but the clock.
export const BEATS = { leave: 3.5, home: 5.5, ring: [7, 8.3, 9.6], drop: 10.6, beam: 13, sky: 14, done: 24 };
const ORDER = [['leave', 0, BEATS.leave], ['home', 0, BEATS.home], ...BEATS.ring.map((t, i) => ['ring', i, t]), ['drop', 0, BEATS.drop], ['beam', 0, BEATS.beam], ['sky', 0, BEATS.sky]];
export const dusk = (t) => sstep(BEATS.sky, BEATS.done, t);   // what world.mend is given

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const a1 = V(0, 0, 0), a2 = V(0, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : s);

// Many shapes in one model, so they are one draw call. parts: [geometry, matrix, colour (a hex, or one that multiplies the model's own)]
function join(parts) {
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color(1, 1, 1), v = V(0, 0, 0), n3 = new THREE.Matrix3();
  for (const [g, m, tint = 0xffffff] of parts) {
    const p = g.attributes.position, n = g.attributes.normal, k = g.attributes.color, base = pos.length / 3; c.set(tint); n3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
      col.push(c.r * (k ? k.getX(i) : 1), c.g * (k ? k.getY(i) : 1), c.b * (k ? k.getZ(i) : 1));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setIndex(idx);
  return out;
}

// ---------------------------------------------------------------- the shard: the relic's own shape (world.js; tests/finale.mjs compares them)
function shardGeometry() {
  const splinter = (r0, h, sides, x, z, lean, turn, y) => {
    const m = at(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, lean * 0.6)));
    return [new THREE.CylinderGeometry(r0 * 0.74, r0, h * 0.62, sides).translate(0, h * 0.31, 0), new THREE.CylinderGeometry(0, r0 * 0.74, h * 0.38, sides).translate(0, h * 0.81, 0), new THREE.CylinderGeometry(r0, 0, h * 0.3, sides).translate(0, -h * 0.15, 0)].map((g) => [g, m]);
  };
  return join([...splinter(0.36, 2.9, 6, 0, 0, 0.05, 0.3, -0.75), ...splinter(0.21, 1.8, 5, 0.36, 0.12, -0.2, 1.1, -0.7), ...splinter(0.18, 1.45, 5, -0.34, 0.16, 0.26, 2.4, -0.72), ...splinter(0.15, 1.05, 4, 0.06, -0.36, -0.36, 0.2, -0.7)]);
}

// ---------------------------------------------------------------- the keel: a stone plumb bob, cloven from top to bottom
// One half (s: 1 right, -1 left, seen from inside looking out through the crack, which opens toward +z).
// The two cut faces are the same jagged surface, so the halves close without a gap but for the slot the shard fills.
const PROFILE = [[-10.8, 0.05], [-10.3, 0.5], [-9, 1.15], [-7.4, 1.9], [-6.8, 1.8], [-6.2, 2.35], [-4.6, 3.25], [-3, 4.05], [-1.4, 4.7], [-0.9, 4.5], [-0.2, 4.55], [0.4, 5], [1.8, 5.45], [3.2, 5.6], [4.6, 5.35], [5.1, 5], [5.7, 5], [6.2, 5.1], [7.4, 4.3], [8.6, 3.3], [9.6, 2.6], [9.9, 1.9], [10, 0.05]];
const GROOVE = [4, 9, 10, 15, 16], HINGE = -4;
const PIT = V(0, 2.9, 4), FIT = 2.1;   // where the shard sits in the keel, and how many times larger it is there than on the relic's plinth
function halfKeel(s) {
  const rnd = mulberry(77), N = 15, W = 7, pos = [], col = [], idx = [], bump = PROFILE.map(() => Array.from({ length: N + 1 }, () => rnd())), jag = PROFILE.map((p, i) => (i % 2 ? 1 : -1) * (0.08 + 0.2 * rnd()) * Math.min(1, p[1] / 3));
  if (s < 0) for (const b of bump) b.forEach((v, j) => { if (j && j < N) b[j] = (v * 7.3) % 1; });   // the two halves differ, but not where they meet
  const slot = (y, z) => Math.max(0, 1 - ((y - PIT.y - 0.6) / 5.6) ** 2) * 1.2 * sstep(0.6, 2.6, z);
  const put = (x, y, z, c) => { pos.push(x, y, z - HINGE); col.push(...c); };
  PROFILE.forEach(([y, R], i) => {
    for (let j = 0; j <= N; j++) {
      const a = j / N * Math.PI, r = R * (0.93 + 0.15 * bump[i][j]), z = r * Math.cos(a), lip = j === 0 || j === N;
      const g = GROOVE.includes(i) ? 0.42 : 0.82 + 0.3 * bump[i][j], k = (lip && j === 0 ? 0.5 : 1) * g * lerp(0.72, 1, sstep(-9, 1, y));
      put(lip ? jag[i] + s * slot(y, z) : s * r * Math.sin(a), y, z, [k, k * 0.98, k * 0.94]);
    }
    for (let j = 0; j <= W; j++) {   // the cut: raw and black, a little paler at the lip where the day reaches in
      const f = R * (0.93 + 0.15 * bump[i][0]), b = -R * (0.93 + 0.15 * bump[i][N]), z = lerp(f, b, j / W), k = j === 0 ? 0.2 : 0.045;
      put(jag[i] + s * slot(y, z), y, z, [k * 1.2, k, k * 0.85]);
    }
  });
  const row = N + W + 2, quad = (a, b, c, d, f) => (f ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c));
  for (let i = 0; i < PROFILE.length - 1; i++) for (let j = 0; j < row - 1; j++) if (j !== N) { const a = i * row + j; quad(a, a + 1, a + row, a + row + 1, (j > N) === (s > 0)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- the clockwork
const SOOT = 0x2a211b, IRON = 0x6b5142, BRASS = 0xffffff, WORN = 0xcbb49a;
// A hoop of brass, tall and thin: two flanges, minutes and hours cut in its side, bolts, and a crown of teeth on its upper edge.
function ringGeometry(r, teeth) {
  const w = 0.5, h = 1.25, f = 0.2, l = 0.3, P = (x, y) => new THREE.Vector2(x, y), parts = [];
  parts.push([new THREE.LatheGeometry([P(r + w + f, -h), P(r + w + f, -h + l), P(r + w, -h + l), P(r + w, h - l), P(r + w + f, h - l), P(r + w + f, h), P(r - w, h), P(r - w, -h), P(r + w + f, -h)], 72), at(0, 0, 0), BRASS]);
  const tooth = new THREE.CylinderGeometry(0.42, 0.78, 1.0, 4, 1).rotateY(Math.PI / 4), pitch = 2 * Math.PI * r / teeth;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2; parts.push([tooth, at(Math.sin(a) * r, h + 0.45, Math.cos(a) * r, 0, a, 0, V(pitch * 0.5 / 0.85, 1, 1)), WORN]); }
  const cut = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, hour = i % 5 === 0;
    for (const side of [1, -1]) parts.push([cut, at(Math.sin(a) * (r + side * (w + 0.03)), hour ? 0 : -0.35, Math.cos(a) * (r + side * (w + 0.03)), 0, side > 0 ? a : a + Math.PI, 0, V(hour ? 0.42 : 0.16, hour ? 1.7 : 0.75, 1)), SOOT]);
  }
  const bolt = new THREE.CylinderGeometry(0.26, 0.3, 0.3, 6).rotateX(Math.PI / 2);
  for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * Math.PI * 2; parts.push([bolt, at(Math.sin(a) * (r + w + 0.1), 0.42, Math.cos(a) * (r + w + 0.1), 0, a), IRON]); }
  return join(parts);
}
// The hanging gear: four chains from a collar on the keel up to a great iron yoke, and on up out of sight.
const YOKE = 30, SLANT = [[4.4, 8.4], [6.6, YOKE]];   // [metres from the axis, height] at both ends of a chain
const chainAt = (y, out) => { const k = (y - SLANT[0][1]) / (SLANT[1][1] - SLANT[0][1]); return out.set(lerp(SLANT[0][0], SLANT[1][0], k), y, 0); };
function hangingGeometry() {
  const parts = [], link = new THREE.TorusGeometry(0.62, 0.2, 5, 9).scale(1, 1.75, 1), tail = new THREE.CylinderGeometry(0.28, 0.28, 420, 4, 1, true), pitch = 1.86;
  const lean = Math.atan2(SLANT[1][0] - SLANT[0][0], SLANT[1][1] - SLANT[0][1]);
  for (let c = 0; c < 4; c++) {
    const turn = at(0, 0, 0, 0, Math.PI / 4 + c * Math.PI / 2);
    for (let y = SLANT[0][1] + 0.6, i = 0; y < 72; y += pitch, i++) {
      const low = y < YOKE; if (!low && y < YOKE + 1.6) continue;
      if (low) chainAt(y, a1); else a1.set(SLANT[1][0], y, 0);
      parts.push([link, turn.clone().multiply(at(a1.x, a1.y, 0, 0, i % 2 ? Math.PI / 2 : 0, 0)).multiply(at(0, 0, 0, 0, 0, low && !(i % 2) ? -lean : 0))]);
    }
    parts.push([tail, turn.clone().multiply(at(SLANT[1][0], 72 + 210, 0))]);
    parts.push([new THREE.BoxGeometry(1.5, 1.9, 1.5), turn.clone().multiply(at(SLANT[0][0], SLANT[0][1], 0))]);
    parts.push([new THREE.BoxGeometry(9.5, 1.5, 1.3), turn.clone().multiply(at(5.4, YOKE + 0.9, 0))], [new THREE.BoxGeometry(2, 2.6, 2), turn.clone().multiply(at(SLANT[1][0], YOKE, 0))]);
    parts.push([new THREE.CylinderGeometry(1.1, 0.5, 1.2, 8), turn.clone().multiply(at(10, YOKE + 2, 0))]);
  }
  parts.push([new THREE.CylinderGeometry(7.4, 8, 1.6, 16), at(0, YOKE, 0)], [new THREE.CylinderGeometry(3, 4.6, 2.4, 10), at(0, YOKE + 1.9, 0)], [new THREE.TorusGeometry(4.35, 0.5, 6, 28), at(0, SLANT[0][1], 0, Math.PI / 2)]);
  return join(parts);
}

// ---------------------------------------------------------------- what followed you
// The Stare's body takes sixty draw calls and a mind. Here it is posed at load and cast in one piece: one shape that
// clings, with a head of its own that turns, and a few that fall, shown in turn like its own twelve steps a second.
const PALE = new THREE.Color(11, 10.3, 8.8), LIT = new THREE.Color(7.6, 7.1, 6.1);   // times the maze's skin: up here it has only the shade of the yoke to be seen in; LIT: falling, in the sun
const BIG = 1.95, SKIP = ['palate', 'hinge', 'eye', 'lid'];
// The maze's skin hides its hatching from the torch. Up here, in the sun, the side in shade is drawn like everything else.
function inkedSkin(skin) {
  const m = skin.clone(), weak = 'h = max(h * 0.4, k1 * 0.16 * uInkOn);';
  m.onBeforeCompile = (sh, r) => { skin.onBeforeCompile(sh, r); sh.fragmentShader = sh.fragmentShader.replace(weak, 'h = max(k1 * (1.0 - smoothstep(0.1, 0.34, lum)) + 0.8 * k2 * (1.0 - smoothstep(0.03, 0.13, lum)), k1 * 0.16) * uInkOn;'); };
  m.customProgramCacheKey = () => skin.customProgramCacheKey() + 'sun'; return m;
}
function follower() {
  const body = stareBody(5);
  if (!body.getObjectByName('torso')) return { group: body, cling() {}, fall() {}, hide() {} };   // a test's stand-in for the body: nothing to cast
  const skin = body.getObjectByName('torso').material, inked = inkedSkin(skin), skull = body.getObjectByName('skull').parent, hollow = V(0, 0, 0);
  const pose = (more, stride, n) => {
    const e = { pos: V(0, 0, 0), yaw: 0, state: 'chase', sus: 1, sees: true, hears: false, close: false, stride, reach: 0, howl: 0, fury: 0, lunge: 0, ...more };
    const eye = V(-1.5, -1, -9);
    for (let i = 0; i < n; i++) { e.pos.z = more.howl ? (i % 2) * 0.12 : 0; body.userData.pose(e, 0.09, { t: 3 + i * 0.09, player: eye, eye, torch: false }); }
    body.updateMatrixWorld(true);
  };
  const inv = new THREE.Matrix4(), one = new THREE.Matrix4();
  const cast = (keep, space, lift) => {
    const parts = []; inv.copy(space).invert();
    body.traverseVisible((o) => {
      if (!o.isMesh || SKIP.includes(o.name) || !keep(o)) return;
      const c = o.material.color.clone(), m = one.clone().multiplyMatrices(inv, o.matrixWorld);
      c.setRGB(...['r', 'g', 'b'].map((k) => Math.min(1.2, c[k] / skin.color[k]) * lift[k]));
      const list = o.isInstancedMesh ? Array.from({ length: o.count }, (_, i) => { const k = new THREE.Matrix4(); o.getMatrixAt(i, k); return m.clone().multiply(k); }) : [m];
      for (const x of list) parts.push([o.geometry, x, c]);
    });
    return join(parts);
  };
  const inHead = (o) => { for (let p = o; p; p = p.parent) if (p === skull) return true; return false; };
  const g = new THREE.Group(), glows = [], made = (geo) => { const m = new THREE.Mesh(geo, inked); m.receiveShadow = true; m.visible = false; g.add(m); return m; };
  body.traverse((o) => { if (o.name === 'glow') glows.push(o); });
  const sockets = glows.map((o) => o.parent.position.clone());
  // clinging: the bent back stands upright along the chain, so arms and feet reach forward round it
  pose({}, 0, 40);
  const mid = V(0, 2.55, -0.45), hang = at(0, 0, 0, 1.1).multiply(at(-mid.x, -mid.y, -mid.z)), space = hang.clone().invert();
  const trunk = made(cast((o) => !inHead(o), space, PALE)), head = made(cast(inHead, skull.matrixWorld, PALE));
  head.position.setFromMatrixPosition(skull.matrixWorld).applyMatrix4(hang); head.scale.setScalar(1.25);
  // falling: jaw wide, claws up, legs running on nothing
  const falls = [0.15, 0.85, 1.5].map((s, i) => {
    pose({ howl: 0.75 - 0.12 * i }, s, 24);
    const c = at(0, 2.2, -0.5), geo = cast(() => true, c, LIT), m = made(geo);
    m.userData.eyes = sockets.map((p) => skull.localToWorld(p.clone()).applyMatrix4(c.clone().invert()));
    return m;
  });
  // both eyes in one draw, with the glow the Stare's own eyes have
  const spots = new THREE.BufferGeometry(); spots.setAttribute('position', new THREE.Float32BufferAttribute(6, 3));
  const eyes = new THREE.Points(spots, new THREE.PointsMaterial({ map: glows[0].material.map, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  eyes.material.color.setRGB(2.6, 3.1, 0.9); eyes.name = 'eyes'; eyes.frustumCulled = false; eyes.visible = false; g.add(eyes);
  g.scale.setScalar(BIG);
  // Two embers, never one lamp: far off they are drawn larger and further apart than the skull is wide. sock: both sockets, in the group
  const burn = (sock, turn, dist, k) => {
    const far = clamp(dist * 0.021, 0.34, 3);
    sock.forEach((p, i) => { a2.set((i ? 1 : -1) * far * 0.24, 0, far * 0.12).divideScalar(BIG).applyQuaternion(turn).add(p); spots.attributes.position.setXYZ(i, a2.x, a2.y, a2.z); });
    spots.attributes.position.needsUpdate = true; eyes.visible = true; eyes.material.size = far; eyes.material.opacity = k;
  };
  const live = sockets.map(() => V(0, 0, 0)), still = new THREE.Quaternion();
  return {
    group: g,
    cling(to, t, dist) {
      trunk.visible = head.visible = true; for (const f of falls) f.visible = false;
      trunk.scale.set(1 + 0.02 * Math.sin(t * 1.7), 1, 1 + 0.02 * Math.sin(t * 1.7));
      const step = Math.floor(t * 12);
      if (step !== g.userData.step) { g.userData.step = step; g.updateWorldMatrix(true, false); head.lookAt(to); head.rotateZ(0.35 + 0.12 * Math.sin(step * 0.05)); }
      const blink = Math.sin(t * 0.83) > 0.985 ? 0 : 1;
      live.forEach((p, i) => p.copy(sockets[i]).multiplyScalar(1.25).applyQuaternion(head.quaternion).add(head.position));
      burn(live, head.quaternion, dist, 0.95 * blink);
    },
    fall(t, dist) {
      const n = Math.floor(t * 12) % 4, now = falls[[0, 1, 2, 1][n]];
      trunk.visible = head.visible = false; for (const f of falls) f.visible = f === now;
      burn(now.userData.eyes, still, dist, 0.9);
    },
    hide() { for (const o of g.children) o.visible = false; },
  };
}

// The light of the shard: engraved rays like the sun's in the sky that break out of the crack, and deep in the slot,
// behind the shard, the glow that stays. Two planes in one model; the inner one has its uv moved 2 along.
function rays(...planes) {
  const g = new THREE.BufferGeometry(), idx = [];
  for (const k of ['position', 'uv']) g.setAttribute(k, new THREE.Float32BufferAttribute(planes.flatMap((p) => [...p.attributes[k].array]), k === 'uv' ? 2 : 3));
  planes.forEach((p, i) => idx.push(...[...p.index.array].map((n) => n + i * 4))); g.setIndex(idx); return g;
}
const seamMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uBurst: { value: 0 }, uSeam: { value: 0 }, uTime: LOOK.uTime },
  vertexShader: `varying vec2 vP; varying float vIn; void main(){ vP = fract(uv * 0.5) * 4.0 - 1.0; vIn = step(1.9, uv.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uBurst; uniform float uSeam; uniform float uTime; varying vec2 vP; varying float vIn;
    void main(){
      vec2 p = vP; float r = length(p), a = atan(p.y, p.x), light;
      if (vIn > 0.5) light = max(0.0, 1.0 - p.y * p.y) * (0.35 + 0.65 * (1.0 - abs(p.x))) * uSeam * (0.92 + 0.08 * sin(uTime * 1.9));
      else {
        float cut = smoothstep(0.55, 0.95, cos(a * 26.0 + 0.6 * sin(a * 7.0)));                    // strokes, cut like the sun's rays
        float len = 0.45 + 0.5 * fract(sin(floor(a * 26.0 / 6.2832 + 0.5) * 12.9898) * 43758.5);
        light = step(0.001, uBurst) * cut * smoothstep(0.1, 0.2, r) * (1.0 - smoothstep(len * 0.7 * uBurst, len * uBurst + 0.02, r)) * (1.0 - uBurst) * 2.6;
      }
      vec3 c = mix(vec3(1.0, 0.86, 0.6), vec3(1.0, 0.62, 0.27), vIn) * light;
      gl_FragColor = vec4(c, 1.0); }`,
});

// ---------------------------------------------------------------- the place
// mend(k): the world's own sky, 0 the day as it is, 1 dusk with the sea drawn apart and stars (world.mend).
export function buildFinale(scene, { mend = null } = {}) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const on = (z, y) => V(centerX(z), y, z);
  const path = [on(-300, 24), on(-230, 46), on(-165, 70)], goal = on(-90, 98);
  const iron = patchScan(new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.6, roughness: 0.55, flatShading: true }));
  const brass = patchScan(new THREE.MeshStandardMaterial({ color: 0xc08a45, vertexColors: true, metalness: 0.55, roughness: 0.42, flatShading: true }));
  const stone = patchScan(new THREE.MeshStandardMaterial({ color: 0xc9bda3, vertexColors: true, roughness: 0.9, flatShading: true }), { tri: { side: rockTexture(41, { size: 256 }), scale: 0.23 } });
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
  const add = (geo, mat, parent = core) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  const keel = new THREE.Group(); core.add(keel);
  const halves = [1, -1].map((s) => { const m = add(halfKeel(s), stone, keel); m.position.z = HINGE; m.receiveShadow = true; return m; });
  const rings = [[12, 36], [17, 48], [23, 64]].map(([r, n], i) => { const m = add(ringGeometry(r, n), brass); m.receiveShadow = true; m.castShadow = i > 0; return m; });   // the shade of the inner one is not missed, and each costs a draw
  const hanging = add(hangingGeometry(), iron); hanging.castShadow = true;
  for (let c = 0; c < 4; c++) { const a = Math.PI / 4 + c * Math.PI / 2; lamps.push({ x: goal.x + Math.cos(a) * 10, y: goal.y + YOKE + 3.3, z: goal.z - Math.sin(a) * 10, s: 2.4 }); }
  g.add(flames(lamps));
  // Locking bars: each ring, once level, shoots four of them inward, and the second hand starts to go round.
  const bars = new THREE.InstancedMesh(join([[new THREE.BoxGeometry(0.7, 0.7, 1).translate(0, 0, 0.5), at(0, 0, 0)]]), brass, 12); bars.frustumCulled = false; core.add(bars);
  const hand = add(join([[new THREE.CylinderGeometry(0.12, 0.5, 6.6, 4).rotateX(Math.PI / 2), at(0, 0, 8.4)], [new THREE.CylinderGeometry(0.9, 0.9, 0.3, 12), at(0, 0, 9)], [new THREE.BoxGeometry(0.8, 0.3, 3), at(0, 0, -6.6)]]), brass);
  hand.position.y = 2.75;

  const shard = add(shardGeometry(), patchScan(new THREE.MeshStandardMaterial({ color: 0xe9dfc4, emissive: 0xc98a45, emissiveIntensity: 0.1, roughness: 0.16, metalness: 0.05, flatShading: true }), { ink: false, scan: false, glass: { cap: 0.8, clear: 1, size: 0.5, lit: 0.95 } }), g);
  const inner = new THREE.PlaneGeometry(3.4, 11).translate(0, 0.4, 3), lit2 = inner.attributes.uv; for (let i = 0; i < lit2.count; i++) lit2.setXY(i, lit2.getX(i) + 2, lit2.getY(i) + 2);
  const seam = add(rays(new THREE.PlaneGeometry(34, 34).translate(0, 0, 6.6), inner), seamMaterial(), keel); seam.position.y = PIT.y; seam.renderOrder = 3;
  const beam = add(new THREE.CylinderGeometry(1.6, 4, 900, 20, 1, true), beamMaterial(0xfff0d0, 0)); beam.position.y = 340; beam.renderOrder = 2;
  const hoop = new THREE.CylinderGeometry(1, 1, 1, 72, 8, true), soft = hoop.attributes.uv;   // the shader fades the lowest eighth and the top third: here the fade is spread over the whole height, so it has no edge
  for (let i = 0; i < soft.count; i++) { const v = soft.getY(i); soft.setY(i, v <= 0.5 ? v * 0.24 : 0.4 + 0.6 * v); }
  const wave = add(hoop, beamMaterial(0xfff0d0, 0)); wave.frustumCulled = false; wave.renderOrder = 2;

  const BEAM_DAY = 2, WAVE = 2;   // BEAM_DAY: what the beam needs beyond its light at dusk to be seen against a day sky. WAVE: seconds

  // The one that followed: on the chain furthest from the sun, under the yoke.
  const thing = follower(), chain = V(Math.SQRT1_2, 0, Math.SQRT1_2), perch = chain.clone().multiplyScalar(chainAt(24, a1).x + 2.3).setY(24).add(goal);
  g.add(thing.group);

  const list = ORDER, M = new THREE.Matrix4(), P = V(0, 0, 0), S = V(0, 0, 0), look = goal.clone();
  // While the shard crosses, every ring leans straight toward the eye or away from it, so its near side passes under or
  // over the crack. aside: how much further than of itself each must have turned by then.
  const SWING = [0.23, -0.32, 0.41], LEAN = [0.86, -0.7, 0.55], aside = [0, 0, 0];
  const steerAside = () => LEAN.forEach((l, i) => {
    const low = Math.atan2(-away.z, away.x) + (l > 0 ? Math.PI : 0), is = (zero + 5.2) * SWING[i], d = angleLerp(0, low - is, 1);
    aside[i] = i === 0 || Math.abs(d) <= Math.PI / 2 ? d : d - Math.sign(d) * Math.PI;   // the first is the next to drop, and must come from below
  });
  let T = -1, next = 0, zero = 0, last = 0, calm = false, turn = Math.PI;
  const from = V(0, 0, 0), nose = V(0, 0, 0), away = V(0, 0, 1), side = V(1, 0, 0);
  const faceTo = (p) => { away.subVectors(p, goal).setY(0); if (away.lengthSq() < 1) away.set(0, 0, -1); away.normalize(); side.crossVectors(UP, away); if (side.dot(chain) < 0) side.negate(); };
  const beatAt = (name) => (name === 'leave' ? nose : name === 'home' ? a1.copy(away).multiplyScalar(PIT.z).setY(PIT.y).add(goal) : name === 'drop' ? perch : goal);

  // The fall: thrown off the chain by the last ring, over the skiff and down behind it, between it and the eye.
  // Reduced motion: it only drops, far off on the other side of the skiff. u: seconds since it let go.
  const REACH = 1.45, GRAV = 16;
  // How far into the fall it is, by the clock: quick out of the chains, slow where it is near, quick again below.
  const PACE = [[0, 0, 1.7], [0.8, 1.2, 0.95], [2.05, 1.76, 0.5], [2.5, 2.4, 1.9]];
  const pace = (u) => {
    const i = PACE.findIndex((p) => u < p[0]); if (i < 1) return i ? 2.4 + (u - 2.5) * 1.9 : u;
    const [u0, s0, m0] = PACE[i - 1], [u1, s1, m1] = PACE[i], h = u1 - u0, k = (u - u0) / h, j = 1 - k;
    return j * j * (1 + 2 * k) * s0 + j * j * k * h * m0 + k * k * (3 - 2 * k) * s1 - k * k * j * h * m1;
  };
  function fallAt(u, out) {
    const f = u / REACH, out0 = a1.subVectors(perch, goal).dot(away), lat0 = a1.dot(side), out1 = calm ? 8 : 39, lat1 = calm ? 17 : 1.6, lat = calm ? 12 : 11;
    const bend = (p0, p1, p2) => (f < 1 ? (1 - f) * (1 - f) * p0 + 2 * f * (1 - f) * p1 + f * f * p2 : p2 + 2 * (f - 1) * (p2 - p1) * 0.35);
    out.copy(goal).addScaledVector(away, bend(out0, calm ? 6 : 12, out1)).addScaledVector(side, bend(lat0, lat, lat1));
    out.y = perch.y + 0.9 * u - GRAV / 2 * u * u; return out;
  }

  function place(t, skiff) {
    const done = T >= BEATS.done, since = (b) => T - b, shake = (u, a) => (calm || u < 0 || u > 1 ? 0 : a * Math.exp(-6 * u) * Math.sin(u * 46));
    pennants.forEach((p, i) => { p.rotation.x = Math.sin(t * 2.1 + i * 1.3) * 0.4; });

    // the keel swings slowly in its collar, the crack always more or less toward the way up; then it turns it to you, and closes on the shard
    const goalTurn = Math.atan2(away.x, away.z), wait = T < 0 ? 0 : sstep(0.2, 3.4, T);
    keel.rotation.y = angleLerp(turn, goalTurn, wait); if (T < 0) turn = keel.rotation.y = goalTurn + 0.7 * Math.sin(t * 0.21);
    const shut = since(BEATS.home), gape = T < 0 ? 1 : shut < 0 ? 1 + 0.35 * sstep(-1.2, -0.2, shut) : 1.35 * (1 - sstep(0, 0.3, shut));
    halves.forEach((m, i) => { m.rotation.y = (i ? -1 : 1) * (0.115 * gape + shake(shut - 0.3, 0.02)); });
    seam.material.uniforms.uBurst.value = shut > 0 ? Math.min(1, 1 - Math.exp(-shut * 1.5) + shut * 0.04) : 0;
    seam.material.uniforms.uSeam.value = shut > 0 ? 0.5 + 1.6 * Math.exp(-shut * 1.1) : 0;

    // the shard: up out of the nose, across in an arc, upright into the crack
    shard.visible = T >= BEATS.leave - 0.9;
    if (shard.visible) {
      if (T < BEATS.leave && skiff) nose.copy(skiff.pos).addScaledVector(away, -4.3).y += 0.5;
      const k = sstep(BEATS.leave, BEATS.home, T), rise = sstep(-0.9, 0, since(BEATS.leave));
      P.copy(away).multiplyScalar(PIT.z).setY(PIT.y).add(goal);
      shard.position.lerpVectors(nose, P, k); shard.position.y += 1.2 * rise * (1 - k) + 3.2 * 4 * k * (1 - k) * 0.5;
      q1.setFromUnitVectors(UP, a1.copy(away).negate().setY(0.35).normalize()); q2.setFromAxisAngle(UP, goalTurn + (1 - k) * 5);
      shard.quaternion.copy(q1).slerp(q2, k); shard.scale.setScalar(lerp(0.75 * rise, FIT, k) || 1e-3);
      shard.material.emissiveIntensity = 0.1 + 0.25 * k + (shut > 0 ? 0.35 + 1.2 * Math.exp(-shut * 1.4) : 0);
    }

    // the rings lean and turn like a gyroscope's, never so far that they would meet the chains; then each drops level and stops dead
    rings.forEach((r, i) => {
      const u = T < 0 ? -9 : since(BEATS.ring[i]), run = u < 0 ? t : zero + BEATS.ring[i], free = 1 - clamp((u + 1.5) / 1.5, 0, 1) ** 2.4, steer = T < 0 ? 0 : aside[i] * sstep(0, 4, T);
      const tilt = LEAN[i] * free + shake(u, 0.07);
      r.quaternion.setFromEuler(e1.set(0, run * SWING[i] + steer, tilt, 'YXZ')).multiply(q1.setFromAxisAngle(UP, run * (0.5 - 0.12 * i)));
      r.position.y = shake(u, -0.5);
      const shot = u < 0 ? 0 : sstep(0.02, 0.22, u), r0 = [12, 17, 23][i] - 0.4, len = [5.6, 4, 5][i];
      for (let c = 0; c < 4; c++) { const a = goalTurn + Math.PI / 4 + c * Math.PI / 2 + i * 0.4; bars.setMatrixAt(i * 4 + c, M.compose(P.set(Math.sin(a) * r0, 0, Math.cos(a) * r0), q1.setFromAxisAngle(UP, a + Math.PI), S.set(1, 1, len * shot).multiplyScalar(shot ? 1 : 0))); }
    });
    bars.instanceMatrix.needsUpdate = true;
    const go = since(BEATS.ring[2]), sec = Math.max(0, Math.floor(go)), snap = go < 0 ? 0 : sstep(0, 0.12, go - sec);
    hand.rotation.y = goalTurn + 0.5 - (sec + snap) * Math.PI / 30;
    const grow = T < 0 ? 0 : sstep(BEATS.home + 0.3, BEATS.ring[0], T);
    bars.visible = T >= BEATS.ring[0]; hand.visible = grow > 0; hand.scale.setScalar(Math.max(1e-3, grow)); seam.visible = shut > 0;

    // the one in the chains
    const gone = since(BEATS.drop), u = calm || gone < 0 ? gone : pace(gone), to = skiff ? skiff.pos : a2.copy(goal).addScaledVector(away, 40).clone(), far = T < 0 && skiff && skiff.pos.distanceTo(goal) > 175;
    look.copy(goal);
    if (far || u > (calm ? 3.7 : 3)) thing.hide();
    else if (u < 0) {
      let slip = 0, jolt = 0; if (T >= 0) for (const b of BEATS.ring) { slip += 0.55 * sstep(0, 0.35, since(b)); jolt += shake(since(b), 0.35); }
      thing.group.position.copy(perch); thing.group.position.y -= slip; thing.group.position.x += jolt;
      thing.group.rotation.set(0, Math.atan2(chain.x, chain.z), jolt * 0.3);
      thing.cling(to, t, to.distanceTo(perch));
    } else {
      fallAt(u, thing.group.position);
      thing.group.rotation.set(calm ? 0.3 : -0.35 - 0.75 * sstep(0.3, 1.4, u) + 0.9 * sstep(1.6, 2.6, u), Math.atan2(away.x, away.z) + Math.PI + (calm ? 0 : 0.35 - u * 0.3), calm ? 0 : 0.35 * Math.sin(u * 2.2), 'YXZ');
      thing.fall(t, 14);
      if (!calm) look.lerp(fallAt(Math.min(u, 1.8), a2), lerp(0.4, 0.82, sstep(1.2, 2, gone)) * sstep(0, 0.4, gone) * (1 - sstep(1.95, 3.1, gone)));
    }

    // the beam, and the ring of light that runs out from it over the desert
    const lit = since(BEATS.beam), k = lit < 0 ? 0 : sstep(0, 0.9, lit);
    beam.visible = lit >= 0; beam.scale.set(k || 1e-3, 1, k || 1e-3); beam.material.uniforms.uS.value = k * (0.42 + BEAM_DAY * (1 - sstep(BEATS.sky + 1, BEATS.sky + 5, T)));
    wave.visible = lit >= 0 && lit < WAVE;
    if (wave.visible) { const f = 1 - (1 - lit / WAVE) ** 2; wave.scale.set(8 + 420 * f, 16 + 26 * f, 8 + 420 * f); wave.position.y = 4 - 6 * f; wave.material.uniforms.uS.value = 0.42 * sstep(0, 0.3, lit) * (1 - f) ** 0.7; }
    look.y += 16 * sstep(BEATS.sky, BEATS.sky + 5, T) * (done ? 1 - 0.6 * sstep(BEATS.done, BEATS.done + 6, T) : 1);
    mend?.(dusk(T));
  }

  const api = {
    group: g, path, goal, look,   // look: where the view should turn: the anchor, a lean after the fall, then up at the sky
    onBeat: null,
    get t() { return T; },
    start(o = {}) {
      calm = !!o.calm; T = 0; next = 0; zero = last; turn = keel.rotation.y;
      if (o.from) from.copy(o.from); else from.copy(goal).addScaledVector(away, 25);
      nose.copy(from); faceTo(from); steerAside();
    },
    end() { T = Math.max(T, BEATS.done); next = list.length; },
    reset() { T = -1; next = 0; faceTo(path[2]); mend?.(0); },
    // whole: the game is won. If nobody started the ceremony (a finished game that is resumed) the last state is shown.
    update(t, whole, dt = clamp(t - last, 0, 0.1), ctx = {}) {
      if (ctx.calm !== undefined) calm = ctx.calm;
      last = t;
      if (whole && T < 0) api.end();
      if (T >= 0) T += dt;
      for (; next < list.length && T >= list[next][2]; next++) { const [name, i] = list[next]; api.onBeat?.(name, i, beatAt(name).clone()); }
      place(t, ctx.skiff);
    },
  };
  api.reset(); thing.hide(); hand.visible = bars.visible = shard.visible = beam.visible = wave.visible = false;
  return api;
}
