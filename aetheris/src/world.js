// The Rewritten Earth — Game 1 vertical slice.
// One continuous run down the -Z axis:
//   Perch-9 hanging station -> sunlit canyon -> Mirror Flats -> the descent
//   -> the Abyssal trench -> a drowned city cavern (EM fog, on foot) -> the Anchor Shard.
// Everything is procedural and deterministic so all players share the same world.
// Look: "Soot Plate" (design/art.md) — painted sky bands, hard strata, ink hatching, fire as the only glow.
import * as THREE from 'three';
import { clamp, lerp, sstep, fbm, mulberry } from './util.js';
import { patchLook, scanUniforms, flames, rockTexture, plateTexture, grime, PAL, beamMaterial } from './look.js';
import { buildCity, CITY_FLOOR } from './city.js';

export { scanUniforms };

// ---------------------------------------------------------------- terrain math
export const centerX = (z) => 38 * Math.sin(z * 0.0075) + 16 * Math.sin(z * 0.019 + 1.3);
export const depthT = (z) => sstep(-520, -780, z);                       // 0 = sunlit, 1 = abyss
const saltT = (z) => sstep(-250, -290, z) * (1 - sstep(-390, -430, z));  // Mirror Flats
const cavernT = (z) => sstep(-860, -900, z) * (1 - sstep(-1120, -1160, z));
const halfWidth = (z) => lerp(42 + 10 * Math.sin(z * 0.011), 26, depthT(z)) + 105 * saltT(z) + 70 * cavernT(z);
export const FISSURE_Z = -1000;
const fissureZ = (x) => FISSURE_Z + 6 * Math.sin(x * 0.05);
export const STALL_Z = -905;   // EM fog begins: the hover-drive dies past here

// 0 on the canyon floor, 1 on top of the plateau. Also used as the "can't go here" mask.
export function wallFactor(x, z) {
  const d = Math.abs(x - centerX(z));
  const hw = halfWidth(z);
  const ramp = lerp(50, 24, depthT(z));
  return Math.max(sstep(hw, hw + ramp, d), sstep(62, 120, z), sstep(-1150, -1200, z));
}

export function terrainHeight(x, z) {
  const w = wallFactor(x, z);
  const dT = depthT(z);
  const floor = -150 * dT + (fbm(x * 0.03, z * 0.03) * 3 - 1.5) * (1 - saltT(z)) - 0.3 * saltT(z);
  const top = 85 + fbm(x * 0.01 + 40, z * 0.01) * 30;
  let h = lerp(floor, top, w);
  // Strata terraces on the walls — reads as layered sandstone.
  const q = h / 14, fq = Math.floor(q);
  const terr = (fq + sstep(0.3, 0.7, q - fq)) * 14;
  h = lerp(h, terr, sstep(0.05, 0.3, w) * 0.8);
  // The fissure that splits the drowned city.
  const a = 1 - sstep(4, 8, Math.abs(z - fissureZ(x)));
  h -= 70 * a * (1 - w) * cavernT(z);
  return h;
}

// ---------------------------------------------------------------- shader hook (ink, scan contours)
export function patchScan(mat, opts) { return patchLook(mat, opts); }

// ---------------------------------------------------------------- shared by the surface world and the Hollow
// Push a vertical cylinder out of solid boxes. Returns the push normal (or null).
const nrm = new THREE.Vector3();
export function resolveBoxes(colliders, pos, radius, y0, y1) {
  let hit = null;
  for (const c of colliders) {
    if (!c.on || y1 < c.minY || y0 > c.maxY - 0.3) continue;
    if (pos.x < c.minX - radius || pos.x > c.maxX + radius || pos.z < c.minZ - radius || pos.z > c.maxZ + radius) continue;
    const dl = pos.x - (c.minX - radius), dr = c.maxX + radius - pos.x, dn = pos.z - (c.minZ - radius), df = c.maxZ + radius - pos.z;
    const m = Math.min(dl, dr, dn, df);
    if (m === dl) { pos.x = c.minX - radius; nrm.set(-1, 0, 0); }
    else if (m === dr) { pos.x = c.maxX + radius; nrm.set(1, 0, 0); }
    else if (m === dn) { pos.z = c.minZ - radius; nrm.set(0, 0, -1); }
    else { pos.z = c.maxZ + radius; nrm.set(0, 0, 1); }
    hit = nrm;
  }
  return hit;
}
// Rope hooks: a rusted iron ring on a chain that runs up into the dark, an oil lamp burning under it
// so the hook reads across the dark (fire is the only light that glows).
export function buildAnchors(parent, list) {
  const iron = patchLook(new THREE.MeshStandardMaterial({ color: 0x5a3a2c, metalness: 0.55, roughness: 0.62 }));
  const ring = new THREE.InstancedMesh(new THREE.TorusGeometry(0.9, 0.17, 7, 18), iron, list.length);
  const chain = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 30, 5, 1, true), iron, list.length);
  const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 0.32, 6), iron, list.length);
  const m = new THREE.Matrix4();
  list.forEach((a, i) => { ring.setMatrixAt(i, m.makeTranslation(a.x, a.y, a.z)); chain.setMatrixAt(i, m.makeTranslation(a.x, a.y + 15.9, a.z)); lamp.setMatrixAt(i, m.makeTranslation(a.x, a.y - 1.1, a.z)); });
  ring.frustumCulled = chain.frustumCulled = lamp.frustumCulled = false;
  parent.add(ring, chain, lamp, flames(list.map((a) => ({ x: a.x, y: a.y - 0.7, z: a.z })), 0.75));
}

// ---------------------------------------------------------------- builders
const C = (hex) => new THREE.Color(hex);

function buildTerrain(scene, mobile) {
  const mat = patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0 }), { strata: true, ground: CITY_FLOOR });
  const cell = mobile ? 5 : 4, X0 = -280, X1 = 280, Z0 = 130, Z1 = -1220, chunkLen = 150;
  const sand = C(0xc9a676), dune = C(0xa98458), salt = C(0xe6e0cf), rock = C(0xb27a48), rust = C(0x8e4f2c),
    gold = C(0xc9a35c), slate = C(0x4a4f5c), deep = C(0x3a3e4a), soot = C(PAL.soot), col = C(0);
  const nx = Math.round((X1 - X0) / cell);
  for (let zs = Z0; zs > Z1; zs -= chunkLen) {
    const nz = Math.round(chunkLen / cell);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), cols = new Float32Array(pos.length), idx = [];
    let p = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X0 + i * cell, z = zs - j * cell, h = terrainHeight(x, z), w = wallFactor(x, z);
      pos[p] = x; pos[p + 1] = h; pos[p + 2] = z;
      // Walls: ochre and rust (the strata shader lays the bands); floor: sand, dunes, salt.
      col.copy(rock).lerp(rust, fbm(x * 0.012, z * 0.012));
      if (w < 0.1) col.copy(sand).lerp(dune, sstep(0.35, 0.75, fbm(x * 0.05 + 3, z * 0.02))).lerp(salt, saltT(z));
      if (w > 0.93) col.lerp(gold, 0.6);
      const dT = depthT(z);
      col.lerp(w < 0.08 ? deep : slate, dT * 0.9);
      // Gullies and the feet of the walls hold shadow.
      const around = (terrainHeight(x + cell, z) + terrainHeight(x - cell, z) + terrainHeight(x, z + cell) + terrainHeight(x, z - cell)) / 4;
      const gully = clamp((around - h) / 6, 0, 1);
      col.lerp(soot, gully * 0.55 + sstep(0.08, 0.2, w) * (1 - sstep(0.2, 0.4, w)) * 0.25);
      col.multiplyScalar(0.84 + 0.3 * fbm(x * 0.15, z * 0.15));
      cols[p] = col.r; cols[p + 1] = col.g; cols[p + 2] = col.b; p += 3;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);   // counter-clockwise from above, so the ground faces up
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = !mobile;
    scene.add(m);
  }
}

// GLSL: sRGB hex -> linear, shared by the sky and the seas.
const LIN = 'vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }';
const SKY_NOISE = `float sh(vec2 p){ p = fract(p * vec2(0.1031, 0.103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh(i), sh(i + vec2(1,0)), f.x), mix(sh(i + vec2(0,1)), sh(i + vec2(1,1)), f.x), f.y); }`;

// The mended sky (world.mend, uMend 0..1): the seas draw back from over the Core Anchor and there are stars behind them.
// At 0 nothing of this is reached, so the day is drawn exactly as it always was.
const MEND_AT = `vec2(${centerX(-90).toFixed(1)}, -90.0)`;
const STARS = `float s3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  // one engraved star to a cell of the dome: a dot, and for the few great ones four thin strokes. px: the width of a pixel
  float stars(vec3 d, float cells, float most, float px, float shown){
    vec3 p = d * cells, id = floor(p); float h = s3(id); if (h > most || h / most > shown) return 0.0;
    vec3 c = normalize(id + 0.25 + 0.5 * vec3(s3(id + 7.1), s3(id + 13.7), s3(id + 29.3))) - d;
    vec3 r = normalize(vec3(-d.z, 0.0001, d.x)); vec2 q = vec2(dot(c, r), dot(c, cross(r, d))) / px;
    float big = s3(id + 41.0), size = 0.6 + 1.1 * big * big, l = length(q);
    float dot0 = 1.0 - smoothstep(size, size + 0.9, l);
    float ray = step(0.95, big) * max((1.0 - smoothstep(0.35, 1.0, abs(q.x))) * (1.0 - smoothstep(2.0, 8.0, abs(q.y))), (1.0 - smoothstep(0.35, 1.0, abs(q.y))) * (1.0 - smoothstep(1.5, 5.5, abs(q.x))));
    return max(dot0 * (0.45 + 0.55 * big), ray); }`;

function buildSky(scene, sunDir) {
  // Four flat painted bands with hard noisy edges, long ink-edged clouds, a flat sun with engraved rays.
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir }, uDim: { value: 1 }, uT: { value: 0 }, uMend: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uDim; uniform float uT; uniform float uMend; varying vec3 vDir; ${LIN} ${SKY_NOISE} ${STARS}
      void main(){ vec3 d = normalize(vDir); float h = d.y; float az = atan(d.z, d.x);
        float e = 0.012 * sin(az * 23.0) + 0.008 * sin(az * 61.0 + 1.3) + 0.01 * (sn(vec2(az * 9.0, 1.0)) - 0.5);
        float hh = h + e, w = fwidth(hh) * 1.5, px = length(fwidth(d)) * 0.7, cloud = 0.0, edge = 0.0;
        vec3 c = lin(vec3(0.86, 0.83, 0.74));                                           // bone horizon
        c = mix(c, lin(vec3(0.85, 0.74, 0.55)), smoothstep(0.025 - w, 0.025 + w, hh));  // pale ochre
        c = mix(c, lin(vec3(0.49, 0.58, 0.63)), smoothstep(0.1 - w, 0.1 + w, hh));      // dusty blue
        c = mix(c, lin(vec3(0.36, 0.44, 0.5)), smoothstep(0.3 - w, 0.3 + w, hh));       // deeper
        c = mix(c, lin(vec3(0.2, 0.24, 0.3)), smoothstep(0.6 - w, 0.6 + w, hh));        // slate
        // bands edged with a thin ink line
        float bl = 0.0; for (int i = 0; i < 4; i++) { float t = i == 0 ? 0.025 : i == 1 ? 0.1 : i == 2 ? 0.3 : 0.6; bl += 1.0 - smoothstep(0.0, w * 1.2, abs(hh - t)); }
        c *= 1.0 - 0.35 * min(bl, 1.0);
        // long clouds
        if (h > 0.03 && h < 0.5) {
          vec2 cp = vec2(az * 2.2 + uT * 0.004, h * 34.0);
          float cl = (sn(cp) * 0.65 + sn(cp * vec2(3.0, 2.0) + 7.0) * 0.35) - 0.1;
          cl *= smoothstep(0.03, 0.09, h) * (1.0 - smoothstep(0.3, 0.5, h));
          float cw = fwidth(cl) * 1.5;
          float fill = smoothstep(0.5 - cw, 0.5 + cw, cl);
          float ink = 1.0 - smoothstep(0.0, cw * 1.5, abs(cl - 0.5));
          vec3 cc = mix(lin(vec3(0.93, 0.9, 0.82)), lin(vec3(0.7, 0.66, 0.6)), (1.0 - smoothstep(0.5, 0.62, cl)) * 0.6);
          c = mix(c, cc, fill); c *= 1.0 - 0.45 * ink; cloud = fill; edge = ink;
        }
        // sun: flat disc, ink rim, engraved rays
        float s = dot(d, uSun);
        vec3 t1 = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), t2 = cross(uSun, t1);
        float ang = atan(dot(d, t2), dot(d, t1));
        float ray = smoothstep(0.82, 0.98, cos(ang * 36.0)) * smoothstep(0.93, 0.995, s) * (1.0 - smoothstep(0.9985, 0.9992, s));
        c = mix(c, lin(vec3(1.0, 0.95, 0.82)), ray * 0.45);
        float disc = smoothstep(0.99915, 0.9993, s);
        c = mix(c, vec3(3.2, 2.9, 2.4), disc);
        c *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.00012, abs(s - 0.99915)));
        if (h < 0.0) c = mix(c, lin(vec3(0.55, 0.42, 0.3)), smoothstep(0.0, -0.08, h));
        if (uMend > 0.0) {   // dusk: the same bands and clouds in other inks, and the stars come out one by one
          vec3 n = lin(vec3(0.83, 0.55, 0.36));
          n = mix(n, lin(vec3(0.58, 0.42, 0.38)), smoothstep(0.025 - w, 0.025 + w, hh));
          n = mix(n, lin(vec3(0.35, 0.32, 0.37)), smoothstep(0.1 - w, 0.1 + w, hh));
          n = mix(n, lin(vec3(0.19, 0.215, 0.29)), smoothstep(0.3 - w, 0.3 + w, hh));
          n = mix(n, lin(vec3(0.1, 0.115, 0.165)), smoothstep(0.6 - w, 0.6 + w, hh));
          n *= 1.0 - 0.35 * min(bl, 1.0);
          n = mix(n, mix(lin(vec3(0.7, 0.5, 0.42)), lin(vec3(0.27, 0.26, 0.36)), smoothstep(0.05, 0.32, h)), cloud * 0.8) * (1.0 - 0.4 * edge);
          n = mix(n, lin(vec3(1.0, 0.62, 0.32)), ray * 0.35 + disc);
          if (h < 0.0) n = mix(n, lin(vec3(0.3, 0.22, 0.22)), smoothstep(0.0, -0.08, h));
          float band = smoothstep(0.34, 0.0, abs(dot(d, normalize(vec3(0.5, -0.42, 0.62))) + 0.05 + 0.12 * (sn(vec2(az * 3.0, h * 5.0)) - 0.5)));   // where the sea hung they lie thickest
          float shown = clamp((uMend - 0.25) / 0.75, 0.0, 1.0);
          float st = stars(d, 24.0, 0.3, px * 1.25, shown) + stars(d, 61.0, 0.05 + 0.42 * band, px, shown) * 0.7;
          n = mix(n, lin(vec3(0.95, 0.91, 0.8)), min(st, 1.0) * smoothstep(0.07, 0.24, h) * (1.0 - cloud) * (1.0 - smoothstep(0.9, 0.97, s)));
          c = mix(c, n, uMend);
        }
        gl_FragColor = vec4(c * uDim, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMat);
  sky.scale.setScalar(3000); sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // The lifted oceans: heavy sea ink, bone foam on the rim, a slow swell. Normal blending, never additive.
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uSun: { value: sunDir }, uDim: { value: 1 }, uMend: { value: 0 } },
    vertexShader: `uniform float uT; uniform float uMend; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 p = position; vec4 w = modelMatrix * vec4(p,1.0);
        w.y += sin(w.x*0.012 + uT*0.35) * 5.0 + sin(w.z*0.016 - uT*0.27) * 5.0;
        if (uMend > 0.0) { vec2 r = w.xz - ${MEND_AT}; w.xz += r / max(length(r), 60.0) * 210.0 * uMend; }   // drawn outward, like cloth from both sides
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform vec3 uSun; uniform float uDim; uniform float uMend; varying vec3 vW; varying vec3 vN; ${LIN} ${SKY_NOISE}
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN);
        float fr = pow(1.0 - abs(dot(N, V)), 2.0);
        float sw = sn(vW.xz * 0.02 + vec2(uT * 0.05, -uT * 0.03)) * 0.6 + sn(vW.xz * 0.07 - uT * 0.08) * 0.4;
        vec3 c = mix(lin(vec3(0.07, 0.17, 0.19)), lin(vec3(0.12, 0.29, 0.31)), sw);
        c *= 0.75 + 0.5 * max(dot(N, uSun), 0.0);
        // swell lines drawn in ink, foam in bone where the sea turns away
        float lines = 1.0 - smoothstep(0.0, 0.06, abs(fract(sw * 7.0 + vW.y * 0.02) - 0.5) - 0.42);
        c *= 1.0 - 0.3 * lines;
        float turned = fr + (sn(vW.xz * 0.05 + uT * 0.1) - 0.5) * 0.4, tw = fwidth(turned) + 1e-5, foam = smoothstep(0.55, 0.8, turned);
        if (uMend > 0.0) foam = mix(foam, smoothstep(0.66 - tw, 0.66 + tw, turned), min(uMend * 40.0, 1.0));   // by day a wash; beside the torn shore a cut edge
        c = mix(c, lin(vec3(0.86, 0.83, 0.74)), foam * 0.85);
        c += lin(vec3(1.0, 0.92, 0.78)) * pow(max(dot(reflect(-V, N), uSun), 0.0), 60.0) * 0.6 * (1.0 - min(uMend * 40.0, 1.0));
        float a = mix(0.92, 1.0, fr);
        float shore = distance(vW.xz, ${MEND_AT}) + (sn(vW.xz * 0.011) - 0.5) * 190.0 + (sn(vW.xz * 0.05 + 3.0) - 0.5) * 50.0 - (uMend * 860.0 - 130.0), wide = fwidth(shore) + 0.01;
        if (uMend > 0.0) {   // the rent: a torn shore of foam that runs outward, an ink line behind it, and nothing left inside
          c = mix(c, lin(vec3(0.86, 0.83, 0.74)), (1.0 - smoothstep(20.0 - wide, 20.0 + wide, shore)) * 0.9);
          c *= 1.0 - 0.7 * smoothstep(20.0 - wide, 20.0 + wide, shore) * (1.0 - smoothstep(31.0 - wide, 31.0 + wide, shore));
          c *= mix(vec3(1.0), vec3(0.4, 0.38, 0.5), uMend); a *= smoothstep(0.0, 2.0 * wide, shore);
        }
        gl_FragColor = vec4(c * uDim, a); }`,
  });
  const oceans = [[-140, 330, -420, 430, 0.1, 320], [260, 300, -60, 260, 0.13, 220], [-420, 380, 120, 300, 0.1, 260], [180, 350, -900, 380, 0.09, 300], [520, 420, -520, 300, 0.1, 280]];
  const sph = new THREE.SphereGeometry(1, 48, 24);
  for (const [x, y, z, rx, sy, rz] of oceans) {
    const m = new THREE.Mesh(sph, waterMat);
    m.position.set(x, y, z); m.scale.set(rx, rx * sy, rz); m.frustumCulled = false;
    scene.add(m);
  }
  const river = new THREE.CatmullRomCurve3([new THREE.Vector3(-140, 318, -420), new THREE.Vector3(40, 250, -300), new THREE.Vector3(170, 285, -160), new THREE.Vector3(260, 292, -60)]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(river, 60, 16, 10), waterMat));
  const river2 = new THREE.CatmullRomCurve3([new THREE.Vector3(-140, 320, -420), new THREE.Vector3(-20, 380, -650), new THREE.Vector3(180, 345, -900)]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(river2, 50, 12, 10), waterMat));

  // Dripping dark threads: the oceans leaking back down into the canyon.
  const fallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uDim: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uT; uniform float uDim; varying vec2 vUv; ${LIN}
      void main(){ float s = 0.5 + 0.5 * sin(vUv.x * 40.0 + sin(vUv.y * 9.0 + uT) * 2.0);
        float f = fract(vUv.y * 3.0 + uT * 0.6 + s * 0.3);
        float a = (0.25 + 0.55 * s * f) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.8, vUv.y) * step(0.45, s);
        vec3 c = mix(lin(vec3(0.1, 0.24, 0.26)), lin(vec3(0.7, 0.72, 0.66)), f * f * 0.5);
        gl_FragColor = vec4(c * uDim, a * uDim); }`,
  });
  for (const [x, z, r] of [[-60, -330, 9], [95, -150, 6], [-30, -470, 7]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.5, 300, 16, 1, true), fallMat);
    m.position.set(x, 150, z); scene.add(m);
  }
  return { skyMat, waterMat, fallMat };
}

function windowTexture() {
  // A drowned facade: courses of stone, tall arched windows (some bricked up), verdigris runs.
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d'); const r = mulberry(7);
  g.fillStyle = '#b9b0a0'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) { g.fillStyle = `rgba(20,16,14,${0.08 + r() * 0.1})`; g.fillRect(0, y, 256, 1); }
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const wx = x * 64 + 16, wy = y * 64 + 12, v = r();
    g.fillStyle = '#8a8070'; g.fillRect(wx - 4, wy - 4, 40, 50);
    g.fillStyle = v < 0.2 ? '#a39886' : '#1c1612';
    g.beginPath(); g.moveTo(wx, wy + 42); g.lineTo(wx, wy + 14); g.arc(wx + 16, wy + 14, 16, Math.PI, 0); g.lineTo(wx + 32, wy + 42); g.fill();
    if (v >= 0.2) { g.fillStyle = 'rgba(60,52,44,.8)'; g.fillRect(wx + 15, wy, 2, 42); g.fillRect(wx, wy + 24, 32, 2); }
  }
  for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 256, h = 30 + r() * 120, gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, 'rgba(79,122,104,.55)'); gr.addColorStop(1, 'rgba(79,122,104,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + r() * 8, h); }
  for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(20,16,14,${r() * 0.25})`; g.fillRect(r() * 256, r() * 256, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Far mesas (three rings, each paler), boulders and scree at the wall feet, and three landmarks.
function buildDepth(scene, mobile, rnd, colliders) {
  const geoStrip = (side, dist, base, amp, seed) => {
    const r = mulberry(seed), pos = [], idx = [];
    let h = base, n = 0;
    for (let z = 260; z > -1400; z -= 24) {
      if (r() < 0.3) h = base + (r() - 0.3) * amp;
      const x = side * (dist + (r() - 0.5) * 40 + 30 * Math.sin(z * 0.004 + seed));
      pos.push(x, -40, z, x, h, z, x, h, z - 24 * (0.4 + r() * 0.5));
      if (n) { const a = (n - 1) * 3, b = n * 3; idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2); }
      n++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  };
  const tint = [0x8f6a4a, 0xae9172, 0xc8b496], far = [];
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(geoStrip(side, 340 + k * 190, 150 + k * 50, 70 + k * 30, 11 + k * 7 + (side > 0 ? 50 : 0)),
      new THREE.MeshBasicMaterial({ color: tint[k], side: THREE.DoubleSide, fog: true }));
    far.push(m.material);
    m.frustumCulled = false; m.renderOrder = -5 + k; scene.add(m);
  }

  // Boulders and scree fallen to the foot of the walls, outside the flight line. The big ones lie lowest and are solid.
  const rockMat = patchLook(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  const bgeo = grime(new THREE.DodecahedronGeometry(1, 0), 0xa0703f, { dark: 0.5, seed: 4, scale: 1.3 });
  const N = mobile ? 500 : 1400, boulders = new THREE.InstancedMesh(bgeo, rockMat, N);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < N && tries < N * 12; tries++) {
    const z = 110 - rnd() * 1260, side = rnd() < 0.5 ? -1 : 1, x = centerX(z) + side * (halfWidth(z) + rnd() * 20);
    const w = wallFactor(x, z);
    if (w < 0.03 || w > 0.12 || (z < -860 && z > -1150)) continue;
    const big = w < 0.07 && rnd() < 0.16, s = big ? 2.2 + rnd() * 2.8 : 0.4 + rnd() * 1.4, y = terrainHeight(x, z);
    P.set(x, y - s * 0.45, z);
    if (big) colliders.push({ minX: x - s * 0.8, maxX: x + s * 0.8, minY: y - s, maxY: y + s * 0.4, minZ: z - s * 0.8, maxZ: z + s * 0.8, on: true });
    Q.setFromEuler(E.set(rnd() * 3, rnd() * 3, rnd() * 3));
    boulders.setMatrixAt(n, M.compose(P, Q, S.set(s * (0.8 + rnd() * 0.5), s * (0.6 + rnd() * 0.4), s * (0.8 + rnd() * 0.5))));
    col.setHex(0xffffff).lerp(C(0x4a4f5c), depthT(z) * 0.85).multiplyScalar(0.75 + rnd() * 0.4);
    boulders.setColorAt(n, col); n++;
  }
  boulders.count = n; boulders.castShadow = !mobile; boulders.receiveShadow = true; scene.add(boulders);

  // Landmarks: a leaning tower, a broken arch over the canyon, a ship's hull in the wall.
  const stone = patchLook(new THREE.MeshStandardMaterial({ color: 0xb59b78, roughness: 0.95, flatShading: true }), { tri: { side: rockTexture(21, { size: mobile ? 256 : 512, strata: 0.09 }), scale: 0.08 } });
  const tz = -128, tx = centerX(tz) + 62;
  const tower = new THREE.Group(); tower.position.set(tx, terrainHeight(tx, tz) - 4, tz); tower.rotation.set(0.05, 0.4, -0.2); scene.add(tower);
  const winMat = patchLook(new THREE.MeshStandardMaterial({ color: 0xb0a898, roughness: 0.9 }), { tri: { side: windowTexture(), scale: 1 / 24 } });
  for (let i = 0; i < 6; i++) {
    const w = 16 - i * 1.4, b = new THREE.Mesh(new THREE.BoxGeometry(w, 13, w), i % 2 ? stone : winMat);
    b.position.y = 6.5 + i * 13; b.rotation.y = (rnd() - 0.5) * 0.15; b.castShadow = !mobile; tower.add(b);
  }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(8, 14, 4), stone); cap.position.y = 85; cap.rotation.y = Math.PI / 4; tower.add(cap);
  // the arch: one rim reaches over the canyon and breaks off mid-air
  const az = -470, ax = centerX(az);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(70, 6, 6, 28, Math.PI * 0.58), stone);
  arch.position.set(ax - 70, terrainHeight(ax - 70, az) - 6, az); arch.rotation.y = 0.15; arch.castShadow = !mobile; scene.add(arch);
  const archB = new THREE.Mesh(new THREE.TorusGeometry(70, 6, 6, 10, Math.PI * 0.22), stone);
  archB.position.set(ax - 70, terrainHeight(ax - 70, az) - 6, az); archB.rotation.set(0, 0.15, Math.PI * 0.78); scene.add(archB);
  // the hull: a stranded ship from before the Sundering, half in the wall
  const hz = -640, hx = centerX(hz) - 52;
  const hullGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const rust = patchLook(new THREE.MeshStandardMaterial({ color: 0x7a3e2a, roughness: 0.85, metalness: 0.3, side: THREE.DoubleSide, flatShading: true }), { tri: { side: plateTexture(31), scale: 0.12 } });
  const hull = new THREE.Mesh(hullGeo, rust); hull.scale.set(12, 14, 58);
  hull.position.set(hx, terrainHeight(hx, hz) + 10, hz); hull.rotation.set(0.2, 0.3, 2.6); hull.castShadow = !mobile; scene.add(hull);
  const ribs = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.035, 4, 14, Math.PI), rust, 9);
  for (let i = 0; i < 9; i++) ribs.setMatrixAt(i, M.compose(P.set(0, 0, -0.8 + i * 0.2), Q.identity(), S.set(1.02, 1.02, 1)));
  hull.add(ribs); ribs.rotation.z = Math.PI;
  return far;   // painted flat: no light reaches them, so dusk must be painted on
}

// Several shapes in one geometry, so they are one draw call.
function fuse(parts) {
  const g = new THREE.BufferGeometry(), flat = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, new THREE.Float32BufferAttribute(flat.flatMap((p) => [...p.attributes[k].array]), k === 'uv' ? 2 : 3));
  return g;
}

// ---------------------------------------------------------------- world
export function createWorld(scene, { mobile = false } = {}) {
  const sunDir = new THREE.Vector3(-0.42, 0.6, -0.68).normalize();
  const colliders = [];   // solid boxes {minX,maxX,minY,maxY,minZ,maxZ,on}
  const platforms = [];   // walkable tops {minX,maxX,minZ,maxZ,top}
  const hiddens = [];     // things the scanner reveals
  const crystals = [];
  const gates = [];
  const rnd = mulberry(2480);

  scene.fog = new THREE.FogExp2(0xd9c7a6, 0.0011);
  const hemi = new THREE.HemisphereLight(0xd8e0e6, 0x8a5a36, 0.7);
  const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
  sun.castShadow = true;            // never switched: it would rebuild every shader. update() decides when the map is redrawn
  sun.shadow.autoUpdate = false;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  scene.add(hemi, sun, sun.target);

  buildTerrain(scene, mobile);
  const sky = buildSky(scene, sunDir);
  const mesas = buildDepth(scene, mobile, mulberry(99), colliders);

  // Mirror Flats: a sheet of still brine reflecting the sky-oceans.
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
    patchLook(new THREE.MeshStandardMaterial({ color: 0x9a9488, metalness: 0.9, roughness: 0.06, envMapIntensity: 0.9 }), { ink: false }));
  mirror.rotation.x = -Math.PI / 2; mirror.scale.set(175, 78, 1); mirror.position.set(centerX(-340), 0.06, -340);
  scene.add(mirror);

  // ------------------------------------------------ Perch-9, the hanging cliff-station
  const deck = { x: centerX(30), y: 38, minZ: 6, maxZ: 60, halfW: 11 };
  const plate = plateTexture(8);
  const metal = patchLook(new THREE.MeshStandardMaterial({ color: 0x8a7e70, metalness: 0.45, roughness: 0.62 }), { tri: { side: plate, top: plate, scale: 0.25 } });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffb36b });
  const station = new THREE.Group(); scene.add(station);
  const box = (w, h, d, x, y, z, m = metal, parent = station) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true; parent.add(b); return b;
  };
  const L = deck.maxZ - deck.minZ, zc = (deck.minZ + deck.maxZ) / 2;
  box(deck.halfW * 2 + 2, 1.2, L, deck.x, deck.y - 0.6, zc);                 // floor
  box(1, 9, L, deck.x - deck.halfW - 0.5, deck.y + 4.5, zc);                 // walls
  box(1, 9, L, deck.x + deck.halfW + 0.5, deck.y + 4.5, zc);
  box(deck.halfW * 2 + 2, 1, L, deck.x, deck.y + 9.5, zc);                   // roof
  box(deck.halfW * 2 + 2, 9, 1, deck.x, deck.y + 4.5, deck.maxZ + 0.5);      // back
  const wood = patchLook(new THREE.MeshStandardMaterial({ color: 0x5a3c26, roughness: 0.85 }));
  for (let i = 0; i < 6; i++) {                                                // ribs of the hangar, hanging lamps
    const z = deck.minZ + 4 + i * 9.5;
    box(0.5, 9, 0.6, deck.x - deck.halfW + 0.3, deck.y + 4.5, z, wood); box(0.5, 9, 0.6, deck.x + deck.halfW - 0.3, deck.y + 4.5, z, wood);
    box(deck.halfW * 2, 0.6, 0.6, deck.x, deck.y + 8.7, z, wood);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(0.12, 0.12, 5, deck.x + s * (deck.halfW - 0.1), deck.y + 1.2, deck.minZ + 6 + i * 10, lamp);
  station.add(flames([0, 1, 2, 3, 4].map((i) => ({ x: deck.x + (i % 2 ? 4 : -4), y: deck.y + 6.6, z: deck.minZ + 8 + i * 10 })), 0.5));
  for (let i = 0; i < 5; i++) { const c = box(0.05, 1.6, 0.05, deck.x + (i % 2 ? 4 : -4), deck.y + 7.6, deck.minZ + 8 + i * 10, wood); c.castShadow = false; }
  for (const zz of [18, 48]) {                                               // trusses to both canyon walls
    box(170, 1.6, 1.6, deck.x, deck.y + 15, zz, wood);
    for (const s of [-1, 1]) box(0.25, 5.5, 0.25, deck.x + s * 8, deck.y + 12.3, zz, wood);
  }
  const door = box(deck.halfW * 2, 9, 0.6, deck.x, deck.y + 4.5, deck.minZ, metal);
  platforms.push({ minX: deck.x - deck.halfW - 1, maxX: deck.x + deck.halfW + 1, minZ: deck.minZ, maxZ: deck.maxZ + 1, top: deck.y });
  const wallC = (x0, x1, z0, z1) => { const c = { minX: x0, maxX: x1, minY: deck.y - 1, maxY: deck.y + 10, minZ: z0, maxZ: z1, on: true }; colliders.push(c); return c; };
  wallC(deck.x - deck.halfW - 1, deck.x - deck.halfW, deck.minZ, deck.maxZ);
  wallC(deck.x + deck.halfW, deck.x + deck.halfW + 1, deck.minZ, deck.maxZ);
  wallC(deck.x - deck.halfW, deck.x + deck.halfW, deck.maxZ, deck.maxZ + 1);
  const doorC = wallC(deck.x - deck.halfW, deck.x + deck.halfW, deck.minZ - 0.3, deck.minZ + 0.3);
  let doorOpen = 0, doorTarget = 0;

  // ------------------------------------------------ resonance gates: iron hoops planted in the sand,
  // cloth pennants that turn verdigris once passed, a lantern burning on top.
  const hoopMat = patchLook(new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.6, roughness: 0.55, flatShading: true }));
  const hoopGeo = new THREE.TorusGeometry(6.5, 0.36, 6, 40);
  const pennantGeo = new THREE.PlaneGeometry(0.55, 5, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 2.5);
  const lanterns = [];
  for (let i = 0; i < 9; i++) {
    const z = -70 - i * 52, x = centerX(z) + (i % 2 ? 13 : -13) * (saltT(z) > 0.5 ? 2.2 : 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xdcd3bc, roughness: 0.95, side: THREE.DoubleSide });
    const m = new THREE.Group();
    m.position.set(x, terrainHeight(x, z) + 4.2, z);
    m.add(new THREE.Mesh(hoopGeo, hoopMat));
    const pennants = [];
    for (const a of [Math.PI / 2 - 0.55, Math.PI / 2 + 0.55]) {
      const p = new THREE.Mesh(pennantGeo, mat);
      p.position.set(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0.3); m.add(p); pennants.push(p);
    }
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.4, 4, 40, 0.5), new THREE.MeshStandardMaterial({ color: PAL.ochre, roughness: 0.7 }));
    stripe.rotation.z = Math.PI / 2 - 0.25; m.add(stripe);
    lanterns.push({ x, y: m.position.y + 7.3, z, s: 1.4 });
    scene.add(m);
    gates.push({ mesh: m, mat, pennants, x, y: m.position.y, z, passed: false, pulse: 0 });
  }
  scene.add(flames(lanterns));

  // ------------------------------------------------ Sunder-glass crystals: salt-glass full of breaks, not lit from within
  const crystalMat = patchLook(new THREE.MeshStandardMaterial({ color: 0x9dc2b8, metalness: 0.05, roughness: 0.12, flatShading: true, transparent: true, envMapIntensity: 1.4 }), { ink: false, glass: { cap: 0.42, clear: 0.34, size: 2.6 } });
  const shardGeo = new THREE.OctahedronGeometry(1, 0);
  const addCrystal = (x, z, r) => {
    const g = new THREE.Group(); const y = terrainHeight(x, z);
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(shardGeo, crystalMat);
      const a = rnd() * 6.28, d = rnd() * r * 0.7, hgt = r * (0.9 + rnd() * 1.6);
      s.scale.set(r * 0.28 + rnd() * 0.6, hgt, r * 0.28 + rnd() * 0.6);
      s.position.set(Math.cos(a) * d, hgt * 0.55, Math.sin(a) * d);
      s.rotation.set((rnd() - 0.5) * 0.7, rnd() * 3, (rnd() - 0.5) * 0.7);
      s.castShadow = true; g.add(s);
    }
    g.position.set(x, y - 0.5, z); scene.add(g);
    const col = { minX: x - r * 0.8, maxX: x + r * 0.8, minY: y - 2, maxY: y + r * 2.5, minZ: z - r * 0.8, maxZ: z + r * 0.8, on: true };
    colliders.push(col);
    crystals.push({ id: crystals.length, group: g, pos: new THREE.Vector3(x, y + r, z), r, alive: true, col });
  };
  for (const dx of [-9, 0, 9]) addCrystal(centerX(-215) + dx, -215 + Math.abs(dx) * 0.3, 4.5);   // tutorial cluster
  for (let dx = -30; dx <= 30; dx += 10) addCrystal(centerX(-842) + dx, -842 + (rnd() - 0.5) * 3, 6); // trench barrier

  // ------------------------------------------------ the drowned city
  const winTex = windowTexture();
  const cityStone = rockTexture(33, { size: 256, strata: 0.09 });
  const ruinMat = patchLook(new THREE.MeshStandardMaterial({ color: 0xb0a898, roughness: 0.88, metalness: 0.05 }), { tri: { side: winTex, top: cityStone, scale: 1 / 24 } });
  const ruins = [];
  for (let i = 0; i < 26; i++) {
    const z = -915 - rnd() * 200, side = rnd() < 0.5 ? -1 : 1;
    const x = centerX(z) + side * (14 + rnd() * 66), w = 9 + rnd() * 12, d = 9 + rnd() * 12, h = 22 + rnd() * 70;
    if (Math.abs(z - fissureZ(x)) < d / 2 + 12 || wallFactor(x, z) > 0.15) continue;
    if (z < -1060 && Math.abs(x - centerX(-1085)) < 22) continue;   // keep the shrine clearing open
    if (ruins.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 + 3 && Math.abs(r.z - z) < (r.d + d) / 2 + 3)) continue;
    ruins.push({ x, z, w, d, h });
  }
  const ruinMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ruinMat, ruins.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  ruins.forEach((r, i) => {
    const y = terrainHeight(r.x, r.z) - 3;
    M.compose(P.set(r.x, y + r.h / 2, r.z), Q.identity(), S.set(r.w, r.h, r.d)); ruinMesh.setMatrixAt(i, M);
    colliders.push({ minX: r.x - r.w / 2, maxX: r.x + r.w / 2, minY: y, maxY: y + r.h, minZ: r.z - r.d / 2, maxZ: r.z + r.d / 2, on: true });
    platforms.push({ minX: r.x - r.w / 2, maxX: r.x + r.w / 2, minZ: r.z - r.d / 2, maxZ: r.z + r.d / 2, top: y + r.h });
  });
  ruinMesh.castShadow = ruinMesh.receiveShadow = true; ruinMesh.frustumCulled = false;
  scene.add(ruinMesh);
  // Rope hooks only exist inside the cavern of the drowned city (z below -860). Open sky and the trench have none.
  const anchors = [];
  for (let i = 3, z = -872; z >= -1136; i++, z -= 24) {
    const x = centerX(z) + (i % 2 ? 7 : -7);
    anchors.push(new THREE.Vector3(x, terrainHeight(x, z + 14) + 17, z));
  }
  anchors.push(new THREE.Vector3(centerX(FISSURE_Z), terrainHeight(centerX(FISSURE_Z), FISSURE_Z + 16) + 18, FISSURE_Z));
  buildAnchors(scene, anchors);

  // Hidden geometry — invisible until a sonar wave touches it, then drawn in chalk.
  const edgeMat = () => new THREE.LineBasicMaterial({ color: 0xe8dfc6, transparent: true, opacity: 0, fog: false, depthTest: false });
  const addHidden = (mesh, kind) => {
    mesh.visible = false; scene.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat());
    edges.position.copy(mesh.position); edges.rotation.copy(mesh.rotation); edges.scale.copy(mesh.scale);
    edges.visible = false; edges.renderOrder = 5; scene.add(edges);
    const h = { id: hiddens.length, mesh, edges, kind, revealed: false, glow: 0, taken: false };
    hiddens.push(h); return h;
  };
  const bx = centerX(FISSURE_Z) + 6, bz = fissureZ(bx), bTop = terrainHeight(bx, bz + 16) + 0.4;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 30), patchLook(new THREE.MeshStandardMaterial({ color: 0x8a7e70, metalness: 0.3, roughness: 0.7 }), { tri: { side: plate, top: plate, scale: 0.3 } }));
  bridge.position.set(bx, bTop - 0.3, bz); bridge.receiveShadow = true;
  addHidden(bridge, 'bridge');
  platforms.push({ minX: bx - 2.5, maxX: bx + 2.5, minZ: bz - 15, maxZ: bz + 15, top: bTop });
  // a small lantern: smoked glass, still lit, in an iron cage. No fog on the glass, so it reads from afar.
  const beaconGeo = new THREE.CylinderGeometry(0.2, 0.26, 0.62, 6);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x8a5a30, emissive: 0xffa04a, emissiveIntensity: 0.85, roughness: 0.3, flatShading: true, fog: false });
  const cageGeo = fuse([new THREE.ConeGeometry(0.38, 0.26, 6).translate(0, 0.46, 0), new THREE.CylinderGeometry(0.32, 0.36, 0.1, 6).translate(0, -0.36, 0), new THREE.TorusGeometry(0.14, 0.025, 5, 12).translate(0, 0.7, 0),
    ...[0, 1, 2].map((i) => new THREE.CylinderGeometry(0.022, 0.022, 0.72, 4).translate(Math.cos(i * 2.094) * 0.31, 0, Math.sin(i * 2.094) * 0.31))]);
  for (const [dx, z] of [[-11, -940], [12, -974], [-12, -1028], [11, -1058]]) {
    const x = centerX(z) + dx;
    const b = new THREE.Mesh(beaconGeo, beaconMat); b.add(new THREE.Mesh(cageGeo, hoopMat));
    b.position.set(x, terrainHeight(x, z) + 1.6, z);
    addHidden(b, 'beacon');
  }

  // The street itself (city.js). Left open: the beacons, the ground under the hooks' landing, the shrine and the way down behind it.
  const hatchZ = -1103, city = buildCity(scene, {
    ground: terrainHeight, fissureZ, walkable: (x, z) => wallFactor(x, z) < 0.1, ruins, stone: cityStone, colliders, platforms, mobile,
    keep: [...hiddens.filter((h) => h.kind === 'beacon').map((h) => [h.mesh.position.x, h.mesh.position.z, 1.2]), [centerX(-1085), -1085, 5], [centerX(hatchZ), hatchZ, 6.5]],
  });

  // The Anchor Shard — objective of the slice: a bone-white splinter on a carved plinth, braziers either side.
  const rz = -1085, rx = centerX(rz), ry = terrainHeight(rx, rz);
  const relic = new THREE.Group(); relic.position.set(rx, ry, rz); scene.add(relic);
  const plinth = patchLook(new THREE.MeshStandardMaterial({ color: 0x685d4e, roughness: 0.9, flatShading: true }));
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 1.4, 6), plinth); ped.position.y = 0.7; ped.castShadow = ped.receiveShadow = true; relic.add(ped);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.25, 1.4, 6), hoopMat); b.position.set(s * 4, 0.7, 0); relic.add(b); }
  relic.add(flames([{ x: -4, y: 1.9, z: 0, s: 1.6 }, { x: 4, y: 1.9, z: 0, s: 1.6 }]));
  // one long splinter of clear stone and the shorter ones that broke with it: cut faces, sharp at both ends
  const splinter = (r0, h, sides, x, z, lean, turn, y) => fuse([new THREE.CylinderGeometry(r0 * 0.74, r0, h * 0.62, sides).translate(0, h * 0.31, 0), new THREE.CylinderGeometry(0, r0 * 0.74, h * 0.38, sides).translate(0, h * 0.81, 0), new THREE.CylinderGeometry(r0, 0, h * 0.3, sides).translate(0, -h * 0.15, 0)])
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, lean * 0.6))).translate(x, y, z);
  const shard = new THREE.Mesh(fuse([
    splinter(0.36, 2.9, 6, 0, 0, 0.05, 0.3, -0.75), splinter(0.21, 1.8, 5, 0.36, 0.12, -0.2, 1.1, -0.7), splinter(0.18, 1.45, 5, -0.34, 0.16, 0.26, 2.4, -0.72), splinter(0.15, 1.05, 4, 0.06, -0.36, -0.36, 0.2, -0.7)]),
  patchLook(new THREE.MeshStandardMaterial({ color: 0xe9dfc4, emissive: 0xc98a45, emissiveIntensity: 0.1, roughness: 0.16, metalness: 0.05, flatShading: true }), { ink: false, scan: false, glass: { cap: 0.8, clear: 1, size: 0.5, lit: 0.95 } }));
  shard.position.y = 3.4; relic.add(shard);
  const relicLight = new THREE.PointLight(0xffb36b, 30, 40, 2); relicLight.position.set(-3.6, 6.4, 3.4); relic.add(relicLight);   // to one side and above, so the splinters get a light and a dark side
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.07, 6, 40), new THREE.MeshStandardMaterial({ color: 0xb9823f, metalness: 0.8, roughness: 0.35 }));
  halo.position.y = 3.4; relic.add(halo);
  // a shaft of daylight falling through a crack far above
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.2, 120, 12, 1, true),
    beamMaterial(0xdcd3bc, 0.45, { fadeBottom: false, lift: [0.05, 0.17, 16, 48] }));
  beam.position.y = 60; beam.visible = false; relic.add(beam);
  const relicState = { pos: new THREE.Vector3(rx, ry + 2, rz), taken: false };

  // ------------------------------------------------ queries
  function groundAt(x, z, y = Infinity) {
    let g = terrainHeight(x, z);
    for (const p of platforms) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && p.top <= y + 1.3 && p.top > g) g = p.top;
    return g;
  }
  const resolveCircle = (pos, radius, y0, y1) => resolveBoxes(colliders, pos, radius, y0, y1);
  // The zone interface used on foot (the Hollow has its own).
  const zone = {
    anchors,
    // Lost: deep under the city, or dropping below the rim of the fissure with no rope to hold you.
    fallen(p, vy, roped) {
      const fz = fissureZ(p.x);
      if (p.y < -185) return 'deep';
      if (roped || vy > 0 || cavernT(p.z) <= 0 || Math.abs(p.z - fz) > 8.5) return '';
      return p.y < Math.min(terrainHeight(p.x, fz - 10), terrainHeight(p.x, fz + 10)) - 3.5 ? 'fissure' : '';
    },
    walkable: (x, z) => wallFactor(x, z) < (z < -1140 ? 0.02 : 0.3),   // the end wall stops you at its foot
    collide: (p) => resolveCircle(p, 0.5, p.y + 0.4, p.y + 1.8),
    // Never remember a spot on the lip of the fissure as the place to return to.
    safeSpot(p, out) { if (terrainHeight(p.x, p.z) > -175 && !(cavernT(p.z) > 0 && Math.abs(p.z - fissureZ(p.x)) < 14)) out.copy(p); },
  };
  function wallNormal(x, z, out) {
    const e = 1.5;
    out.set(wallFactor(x - e, z) - wallFactor(x + e, z), 0, wallFactor(x, z - e) - wallFactor(x, z + e));
    if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
    return out.normalize();
  }

  const state = { abyss: 0, time: 0 };
  let frame = 0, camera = null;
  // The ending (design/ending.md). k: 0 the day as it is, 1 dusk for good: a low sun, the sea drawn apart, stars.
  let mended = 0; const NOON = sunDir.clone(), LOW = new THREE.Vector3(-0.42, 0.17, -0.68).normalize();
  const by = (hexes, k) => hexes.map((h) => C(h[0]).lerp(C(h[1]), k)), INKS = [[0xfff0d6, 0xffb184], [0x8a5a36, 0x4a3440], [0xffffff, 0x5a4652]], duskFog = C(0x6a5058), duskAir = C(0x7a82b4);
  function mend(k) {
    if ((k = clamp(k, 0, 1)) === mended) return;
    mended = k;
    sky.skyMat.uniforms.uMend.value = sky.waterMat.uniforms.uMend.value = k;
    if (k) sunDir.copy(NOON).lerp(LOW, k).normalize(); else sunDir.copy(NOON);
    const [light, ground, rock] = by(INKS, k); sun.color.copy(light); hemi.groundColor.copy(ground);
    mesas.forEach((m, i) => m.color.setHex([0x8f6a4a, 0xae9172, 0xc8b496][i % 3]).multiply(rock));
  }
  const fogSun = C(0xd9c7a6), fogAbyss = C(0x2c3335);   // mist paler than the stone: the towers stand dark against it

  // cave = { fog, density, light } while the camera is inside the Hollow.
  function update(dt, cam, cave) {
    state.time += dt;
    const t = cave ? 1 : depthT(cam.z);
    state.abyss = t;
    const stallFog = sstep(STALL_Z + 30, STALL_Z - 20, cam.z);
    scene.fog.color.copy(fogSun).lerp(fogAbyss, Math.min(1, t * 1.25));
    scene.fog.density = lerp(0.0011, 0.0085, Math.pow(t, 1.6)) - stallFog * 0.0015;
    if (cave) { scene.fog.color.setHex(cave.fog); scene.fog.density = cave.density; }
    if (mended && !cave) scene.fog.color.lerp(duskFog, mended * (1 - t));
    scene.background = scene.fog.color;
    const day = 1 - t;
    sun.intensity = 3.2 * day * day;
    // The one rule for the shadow map: never in the dark, and only every shadowEvery-th frame (a quality level may set
    // it; anything but a whole number from 1 up counts as 1, so the map never stands still by mistake).
    sun.shadow.needsUpdate = frame === 0 || (day > 0.05 && frame % (Math.max(1, Math.round(api.shadowEvery)) || 1) === 0); frame++;
    if (!mirror.material.envMap && scene.environment) mirror.material.envMap = crystalMat.envMap = scene.environment;   // their own, or envMapIntensity is ignored
    mirror.material.envMapIntensity = 0.9 * day; crystalMat.envMapIntensity = 1.4 * day;   // and with a map of their own the sky must be dimmed for them by hand: no daylight, nothing to give back
    hemi.intensity = cave ? cave.light : 0.7 * day + 0.6 * t;   // cold glow from far above, so the trench has shapes
    hemi.color.setHex(t > 0.5 ? 0x8a9aa6 : 0xd8e0e6);
    scene.environmentIntensity = day * 0.5;
    if (mended && !cave) {
      const low = mended * day; sun.intensity *= 1 - 0.5 * mended; hemi.intensity *= 1 - 0.1 * low; hemi.color.lerp(duskAir, low);
      scene.environmentIntensity *= 1 - 0.65 * mended; mirror.material.envMapIntensity *= 1 - 0.65 * mended; crystalMat.envMapIntensity *= 1 - 0.65 * mended;
    }
    sky.skyMat.uniforms.uDim.value = sky.waterMat.uniforms.uDim.value = sky.fallMat.uniforms.uDim.value = day * day;
    if (mended) sky.fallMat.uniforms.uDim.value *= 1 - mended;   // the sea no longer leaks
    // black oceans and a black dome would hide the mist: gone once they are dark
    sky.skyMat.visible = sky.waterMat.visible = sky.fallMat.visible = day * day > 0.02;
    sky.waterMat.uniforms.uT.value = sky.fallMat.uniforms.uT.value = sky.skyMat.uniforms.uT.value = state.time;
    sun.target.position.set(Math.round(cam.x / 8) * 8, Math.round(cam.y / 8) * 8, Math.round(cam.z / 8) * 8);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 200);

    doorOpen += (doorTarget - doorOpen) * Math.min(1, dt * 1.6);
    door.position.y = deck.y + 4.5 + doorOpen * 9.2;
    doorC.on = doorOpen < 0.8;

    for (const g of gates) {
      g.pulse = Math.max(0, g.pulse - dt * 1.5);
      g.mesh.scale.setScalar(1 + g.pulse * 0.2);
      g.mesh.rotation.z = Math.sin(state.time * 0.5 + g.z) * 0.03 + g.pulse * 0.4 * Math.sin(state.time * 20);
      g.mat.color.setHex(g.passed ? PAL.verdigris : PAL.bone);
      g.pennants.forEach((p, i) => { p.rotation.x = 0.25 + Math.sin(state.time * 2.3 + i * 1.7 + g.z) * 0.12 - g.pulse * 0.6; p.rotation.y = Math.sin(state.time * 1.3 + i * 2 + g.z) * 0.25; p.rotation.z = Math.sin(state.time * 3.1 + i) * 0.4; });
    }
    for (const h of hiddens) {
      if (!h.revealed || h.taken) continue;
      h.glow = Math.max(0.12, h.glow - dt * 0.06);
      h.edges.material.opacity = h.glow;
      if (h.kind === 'beacon') { h.mesh.rotation.y += dt * 1.5; h.mesh.position.y += Math.sin(state.time * 2 + h.id) * dt * 0.2; }
    }
    beam.visible = !relicState.taken && t > 0.5;
    shard.rotation.y += dt * 0.7; halo.rotation.x = state.time * 0.6; halo.rotation.y = state.time * 0.4;
    shard.position.y = 3.4 + Math.sin(state.time * 1.3) * 0.15;
    if (relicState.taken || cave) city.dread.end();
    else city.update(dt, camera ||= scene.children.find((o) => o.isCamera));
    relicLight.intensity = relicState.taken ? 0 : 30 + Math.sin(state.time * 3) * 6;
  }

  const api = {
    shadowEvery: 1,
    ...zone, sunDir, deck, gates, crystals, hiddens, relic: relicState, city, colliders, state, sky,
    terrainHeight, groundAt, wallFactor, wallNormal, resolveCircle, update, mend,
    openDoor() { doorTarget = 1; },
    reveal(h) { if (h.taken) return; h.revealed = true; h.glow = 1; h.mesh.visible = true; h.edges.visible = true; },
    takeHidden(h) { h.taken = true; h.mesh.visible = false; h.edges.visible = false; },
    shatter(c) { if (!c.alive) return false; c.alive = false; c.group.visible = false; c.col.on = false; return true; },
    takeRelic() { relicState.taken = true; shard.visible = false; halo.visible = false; },
  };
  return api;
}
