// The Rewritten Earth — Game 1 vertical slice.
// One continuous run down the -Z axis:
//   Perch-9 hanging station -> sunlit canyon -> Mirror Flats -> the descent
//   -> the Abyssal trench -> a drowned city cavern (EM fog, on foot) -> the Anchor Shard.
// Everything is procedural and deterministic so all players share the same world.
import * as THREE from 'three';
import { clamp, lerp, sstep, fbm, mulberry } from './util.js';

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

// ---------------------------------------------------------------- scanner shader hook
// Up to 3 simultaneous sonar waves (yours + friends'), injected into every world material.
export const scanUniforms = {
  uScan: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uScanA: { value: [0, 0, 0] },
};
export function patchScan(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uScan = scanUniforms.uScan;
    sh.uniforms.uScanA = scanUniforms.uScanA;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWPos = ( modelMatrix * wp4 ).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform vec4 uScan[3];\nuniform float uScanA[3];')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float scanGlow = 0.0;
        vec3 sg = abs( fract( vWPos / 4.0 ) - 0.5 );
        float sgrid = smoothstep( 0.45, 0.5, max( sg.x, max( sg.y, sg.z ) ) );
        for ( int i = 0; i < 3; i ++ ) {
          float sd = distance( vWPos, uScan[i].xyz );
          float sr = uScan[i].w;
          float inside = step( sd, sr );
          float band = smoothstep( sr - 42.0, sr, sd ) * inside;
          float front = smoothstep( sr - 1.4, sr, sd ) * inside;
          scanGlow += uScanA[i] * ( front * 1.6 + band * sgrid * 1.1 + band * 0.05 );
        }
        gl_FragColor.rgb += vec3( 0.2, 0.9, 1.0 ) * scanGlow;`);
  };
  return mat;
}

// ---------------------------------------------------------------- builders
const C = (hex) => new THREE.Color(hex);

function buildTerrain(scene, mobile) {
  const mat = patchScan(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }));
  const cell = mobile ? 5 : 4, X0 = -280, X1 = 280, Z0 = 130, Z1 = -1220, chunkLen = 150;
  const ochre = C(0xc98a4b), rust = C(0x9c4f2c), cream = C(0xe8cda0), sand = C(0xc4a271), salt = C(0xf3f1ea),
    gold = C(0xd2a94e), slate = C(0x7c8796), deep = C(0x6a7482), col = C(0);
  const nx = Math.round((X1 - X0) / cell);
  for (let zs = Z0; zs > Z1; zs -= chunkLen) {
    const nz = Math.round(chunkLen / cell);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), cols = new Float32Array(pos.length), idx = [];
    let p = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X0 + i * cell, z = zs - j * cell, h = terrainHeight(x, z), w = wallFactor(x, z);
      pos[p] = x; pos[p + 1] = h; pos[p + 2] = z;
      const band = 0.5 + 0.5 * Math.sin(h * 0.33 + fbm(x * 0.02, z * 0.02) * 5);
      col.copy(ochre).lerp(rust, band).lerp(cream, sstep(0.75, 1, 0.5 + 0.5 * Math.sin(h * 0.11 + 2)));
      if (w < 0.08) col.copy(sand).lerp(salt, saltT(z));
      if (w > 0.93) col.lerp(gold, 0.7);
      const dT = depthT(z);
      col.lerp(w < 0.08 ? deep : slate, dT * 0.88);
      col.multiplyScalar(0.86 + 0.28 * fbm(x * 0.15, z * 0.15));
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

function buildSky(scene, sunDir) {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir }, uDim: { value: 1 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uDim; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, -0.2, 1.0);
        vec3 horizon = vec3(1.0, 0.74, 0.5), mid = vec3(0.45, 0.72, 0.86), zen = vec3(0.07, 0.25, 0.47);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.28, h)); c = mix(c, zen, smoothstep(0.25, 0.95, h));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.82, 0.55) * (pow(s, 600.0) * 12.0 + pow(s, 24.0) * 0.55 + pow(s, 4.0) * 0.18);
        gl_FragColor = vec4(c * uDim, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
  sky.scale.setScalar(3000); sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // The lifted oceans: colossal water masses and the aerial rivers linking them.
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uSun: { value: sunDir }, uDim: { value: 1 } },
    vertexShader: `uniform float uT; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 p = position; vec4 w = modelMatrix * vec4(p,1.0);
        w.y += sin(w.x*0.012 + uT*0.35) * 5.0 + sin(w.z*0.016 - uT*0.27) * 5.0;
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform vec3 uSun; uniform float uDim; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN);
        float n = sin(vW.x*0.03 + uT*0.4) * sin(vW.z*0.027 - uT*0.3) + 0.5 * sin(vW.x*0.071 - uT*0.7 + vW.z*0.05);
        float ca = pow(abs(sin(vW.x*0.045 + n*2.0) * sin(vW.z*0.045 - n*2.0)), 3.0);
        float fr = pow(1.0 - abs(dot(N, V)), 2.0);
        vec3 c = mix(vec3(0.02, 0.2, 0.34), vec3(0.3, 0.78, 0.86), fr);
        c += ca * vec3(0.7, 0.95, 1.0) * 0.55;
        c += vec3(1.0, 0.85, 0.6) * pow(max(dot(reflect(-V, N), uSun), 0.0), 40.0) * 0.8;
        gl_FragColor = vec4(c * uDim, mix(0.6, 0.96, fr)); }`,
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

  // Rain-falls: threads of ocean leaking back down into the canyon.
  const fallMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uDim: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uT; uniform float uDim; varying vec2 vUv;
      void main(){ float s = 0.5 + 0.5 * sin(vUv.x * 40.0 + sin(vUv.y * 9.0 + uT) * 2.0);
        float f = fract(vUv.y * 3.0 + uT * 0.6 + s * 0.3);
        float a = (0.12 + 0.3 * s * f) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
        gl_FragColor = vec4(vec3(0.6, 0.9, 1.0) * a * uDim, 1.0); }`,
  });
  for (const [x, z, r] of [[-60, -330, 9], [95, -150, 6], [-30, -470, 7]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.5, 300, 16, 1, true), fallMat);
    m.position.set(x, 150, z); scene.add(m);
  }
  return { skyMat, waterMat, fallMat };
}

function windowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); const r = mulberry(7);
  g.fillStyle = '#5b6470'; g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 8; x++) {
    const v = r();
    g.fillStyle = v < 0.12 ? '#11151b' : v < 0.2 ? '#7d8794' : '#2a313b';
    g.fillRect(x * 16 + 3, y * 8 + 2, 10, 5);
  }
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(20,30,28,${r() * 0.5})`; g.fillRect(r() * 128, r() * 256, 4 + r() * 10, 30 + r() * 80); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

  scene.fog = new THREE.FogExp2(0xe8c9a0, 0.0011);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0xb07a4a, 0.55);
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  scene.add(hemi, sun, sun.target);

  buildTerrain(scene, mobile);
  const sky = buildSky(scene, sunDir);

  // Mirror Flats: a sheet of still brine reflecting the sky-oceans.
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: 0xbfd6dc, metalness: 1, roughness: 0.06, envMapIntensity: 1.3 }));
  mirror.rotation.x = -Math.PI / 2; mirror.scale.set(175, 78, 1); mirror.position.set(centerX(-340), 0.06, -340);
  scene.add(mirror);

  // ------------------------------------------------ Perch-9, the hanging cliff-station
  const deck = { x: centerX(30), y: 38, minZ: 6, maxZ: 60, halfW: 11 };
  const metal = patchScan(new THREE.MeshStandardMaterial({ color: 0x2b3440, metalness: 0.8, roughness: 0.45 }));
  const strip = new THREE.MeshBasicMaterial({ color: 0xffb35c });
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
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(0.15, 0.15, 6, deck.x + s * (deck.halfW - 0.1), deck.y + 1.2, deck.minZ + 6 + i * 10, strip);
  for (const zz of [18, 48]) {                                               // trusses to both canyon walls
    box(170, 1.6, 1.6, deck.x, deck.y + 15, zz);
    for (const s of [-1, 1]) box(0.25, 5.5, 0.25, deck.x + s * 8, deck.y + 12.3, zz);
  }
  const door = box(deck.halfW * 2, 9, 0.6, deck.x, deck.y + 4.5, deck.minZ, new THREE.MeshStandardMaterial({ color: 0x3a4654, metalness: 0.9, roughness: 0.3 }));
  platforms.push({ minX: deck.x - deck.halfW - 1, maxX: deck.x + deck.halfW + 1, minZ: deck.minZ, maxZ: deck.maxZ + 1, top: deck.y });
  const wallC = (x0, x1, z0, z1) => { const c = { minX: x0, maxX: x1, minY: deck.y - 1, maxY: deck.y + 10, minZ: z0, maxZ: z1, on: true }; colliders.push(c); return c; };
  wallC(deck.x - deck.halfW - 1, deck.x - deck.halfW, deck.minZ, deck.maxZ);
  wallC(deck.x + deck.halfW, deck.x + deck.halfW + 1, deck.minZ, deck.maxZ);
  wallC(deck.x - deck.halfW, deck.x + deck.halfW, deck.maxZ, deck.maxZ + 1);
  const doorC = wallC(deck.x - deck.halfW, deck.x + deck.halfW, deck.minZ - 0.3, deck.minZ + 0.3);
  let doorOpen = 0, doorTarget = 0;

  // ------------------------------------------------ resonance gates (Harmonic Flow)
  const gateGeo = new THREE.TorusGeometry(6.5, 0.28, 10, 48);
  for (let i = 0; i < 9; i++) {
    const z = -70 - i * 52, x = centerX(z) + (i % 2 ? 13 : -13) * (saltT(z) > 0.5 ? 2.2 : 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.9, fog: false });
    const m = new THREE.Mesh(gateGeo, mat);
    m.position.set(x, terrainHeight(x, z) + 4.2, z);
    scene.add(m);
    gates.push({ mesh: m, mat, x, y: m.position.y, z, passed: false, pulse: 0 });
  }

  // ------------------------------------------------ Sunder-glass crystals (sonic-shatterable)
  const crystalMat = patchScan(new THREE.MeshStandardMaterial({ color: 0x7fe9ff, emissive: 0x1a8fb0, emissiveIntensity: 0.7, metalness: 0.2, roughness: 0.15, flatShading: true, transparent: true, opacity: 0.9 }));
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
  const ruinMat = patchScan(new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.85, metalness: 0.1 }));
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
  });
  ruinMesh.castShadow = ruinMesh.receiveShadow = true; ruinMesh.frustumCulled = false;
  scene.add(ruinMesh);

  // Hidden geometry — invisible until a sonar wave touches it.
  const edgeMat = () => new THREE.LineBasicMaterial({ color: 0x66f0ff, transparent: true, opacity: 0, fog: false, depthTest: false });
  const addHidden = (mesh, kind) => {
    mesh.visible = false; scene.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat());
    edges.position.copy(mesh.position); edges.rotation.copy(mesh.rotation); edges.scale.copy(mesh.scale);
    edges.visible = false; edges.renderOrder = 5; scene.add(edges);
    const h = { id: hiddens.length, mesh, edges, kind, revealed: false, glow: 0, taken: false };
    hiddens.push(h); return h;
  };
  const bx = centerX(FISSURE_Z) + 18, bz = fissureZ(bx), bTop = terrainHeight(bx, bz + 16) + 0.4;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 30), patchScan(new THREE.MeshStandardMaterial({ color: 0x4a5560, metalness: 0.6, roughness: 0.5 })));
  bridge.position.set(bx, bTop - 0.3, bz); bridge.receiveShadow = true;
  addHidden(bridge, 'bridge');
  platforms.push({ minX: bx - 2.5, maxX: bx + 2.5, minZ: bz - 15, maxZ: bz + 15, top: bTop });
  const beaconGeo = new THREE.OctahedronGeometry(0.7, 0);
  for (const [dx, z] of [[-40, -935], [34, -968], [-22, -1040], [46, -1075]]) {
    const x = centerX(z) + dx;
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }));
    b.position.set(x, terrainHeight(x, z) + 1.6, z);
    addHidden(b, 'beacon');
  }

  // The Anchor Shard — objective of the slice.
  const rz = -1085, rx = centerX(rz), ry = terrainHeight(rx, rz);
  const relic = new THREE.Group(); relic.position.set(rx, ry, rz); scene.add(relic);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 1.4, 6), metal); ped.position.y = 0.7; ped.castShadow = ped.receiveShadow = true; relic.add(ped);
  const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false }));
  shard.scale.y = 1.9; shard.position.y = 3.4; relic.add(shard);
  const relicLight = new THREE.PointLight(0xffd9a0, 30, 40, 2); relicLight.position.y = 3.4; relic.add(relicLight);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.04, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }));
  halo.position.y = 3.4; relic.add(halo);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 120, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 60; beam.visible = false; relic.add(beam);
  const relicState = { pos: new THREE.Vector3(rx, ry + 2, rz), taken: false };

  // ------------------------------------------------ queries
  function groundAt(x, z, y = Infinity) {
    let g = terrainHeight(x, z);
    for (const p of platforms) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && p.top <= y + 1.3 && p.top > g) g = p.top;
    return g;
  }
  // Push a vertical cylinder out of solid boxes. Returns the push normal (or null).
  const nrm = new THREE.Vector3();
  function resolveCircle(pos, radius, y0, y1) {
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
  function wallNormal(x, z, out) {
    const e = 1.5;
    out.set(wallFactor(x - e, z) - wallFactor(x + e, z), 0, wallFactor(x, z - e) - wallFactor(x, z + e));
    if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
    return out.normalize();
  }

  const state = { abyss: 0, time: 0 };
  const fogSun = C(0xe8c9a0), fogAbyss = C(0x0b1622);

  function update(dt, cam) {
    state.time += dt;
    const t = depthT(cam.z);
    state.abyss = t;
    const stallFog = sstep(STALL_Z + 30, STALL_Z - 20, cam.z);
    scene.fog.color.copy(fogSun).lerp(fogAbyss, Math.min(1, t * 1.25));
    scene.fog.density = lerp(0.0011, 0.012, Math.pow(t, 1.6)) + stallFog * 0.004;
    scene.background = scene.fog.color;
    const day = 1 - t;
    sun.intensity = 2.6 * day * day; sun.castShadow = day > 0.05;
    hemi.intensity = 0.55 * day + 0.75 * t;   // cold glow from far above, so the trench has shapes
    scene.environmentIntensity = day * 0.6;
    sky.skyMat.uniforms.uDim.value = sky.waterMat.uniforms.uDim.value = sky.fallMat.uniforms.uDim.value = day * day;
    sky.waterMat.uniforms.uT.value = sky.fallMat.uniforms.uT.value = state.time;
    sun.target.position.set(Math.round(cam.x / 8) * 8, Math.round(cam.y / 8) * 8, Math.round(cam.z / 8) * 8);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 200);

    doorOpen += (doorTarget - doorOpen) * Math.min(1, dt * 1.6);
    door.position.y = deck.y + 4.5 + doorOpen * 9.2;
    doorC.on = doorOpen < 0.8;

    for (const g of gates) {
      g.pulse = Math.max(0, g.pulse - dt * 1.5);
      g.mesh.rotation.z += dt * (0.3 + g.pulse * 6);
      g.mesh.scale.setScalar(1 + g.pulse * 0.35);
      g.mat.opacity = (g.passed ? 0.25 : 0.9) + g.pulse * 0.5;
      g.mat.color.setHex(g.passed ? 0x6be9ff : 0xffc46b);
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
    relicLight.intensity = relicState.taken ? 0 : 30 + Math.sin(state.time * 3) * 6;
    crystalMat.emissiveIntensity = 0.6 + 0.25 * Math.sin(state.time * 2.2);
  }

  return {
    sunDir, deck, gates, crystals, hiddens, relic: relicState, colliders, state, sky,
    terrainHeight, groundAt, wallFactor, wallNormal, resolveCircle, update,
    openDoor() { doorTarget = 1; },
    reveal(h) { if (h.taken) return; h.revealed = true; h.glow = 1; h.mesh.visible = true; h.edges.visible = true; },
    takeHidden(h) { h.taken = true; h.mesh.visible = false; h.edges.visible = false; },
    shatter(c) { if (!c.alive) return false; c.alive = false; c.group.visible = false; c.col.on = false; return true; },
    takeRelic() { relicState.taken = true; shard.visible = false; halo.visible = false; },
  };
}
