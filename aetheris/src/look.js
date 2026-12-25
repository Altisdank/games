// "Soot Plate" art kit (design/art.md): the palette, painted canvas textures, the ink-hatching and
// triplanar shader chunks every world material shares, fire sprites, and the screen pass that grades
// the image, draws the tunnel vision and lays paper grain over everything. No asset files.
import * as THREE from 'three';
import { mulberry } from './util.js';

// No glare: a point light closer than about a metre does not keep growing brighter. A torch beside the
// eye otherwise blows out the wall right in front of you (the light sits a hand's width from the stone).
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace(
  'max( pow( lightDistance, decayExponent ), 0.01 )', 'pow( max( lightDistance, 1.15 ), decayExponent )');

export const PAL = {
  soot: 0x14100e, slate: 0x232530, caveFog: 0x0b0a0e, bone: 0xdcd3bc, tallow: 0xff9a45,
  ochre: 0xb9823f, oxide: 0x8e2f22, verdigris: 0x4f7a68, sea: 0x1e4a50, dusty: 0x7c93a0,
};

// ------------------------------------------------------------------ shared shader state
// One set of uniforms for every patched material: the ink, the eye's adaptation to the dark, the scan.
export const LOOK = {
  uInk: { value: 1.2 },                 // hatch strokes per metre (outdoors 1.2, the Hollow 3)
  uInkOn: { value: 1 },
  uInkLo: { value: 0.03 }, uInkHi: { value: 0.2 },   // hatch where the lit colour is darker than this (linear)
  uAdapt: { value: 0 },                 // torch out: bone-grey added near the eye (max .06)
  uEye: { value: new THREE.Vector3() },
  uTime: { value: 0 },
};

// Value noise in GLSL, shared by the chunks below.
const NOISE = /* glsl */`
  float lkHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lkNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lkHash(i), lkHash(i + vec3(1,0,0)), f.x), mix(lkHash(i + vec3(0,1,0)), lkHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(lkHash(i + vec3(0,0,1)), lkHash(i + vec3(1,0,1)), f.x), mix(lkHash(i + vec3(0,1,1)), lkHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // skin: x = vein, y = the bottom of a fold, z = slow swells
  vec3 lkRelief(vec3 p){ float w = lkNoise(p * 24.0);
    return vec3(1.0 - smoothstep(0.02, 0.15, abs(2.0 * lkNoise(p * 15.0 + w * 1.1) - 1.0)), smoothstep(0.55, 1.0, 1.0 - abs(2.0 * lkNoise(vec3(p.x * 30.0, p.y * 85.0, p.z * 38.0) + w * 1.6) - 1.0)), w); }
  float lkInk(float c){ float w = fwidth(c); float f = abs(fract(c) - 0.5); return 1.0 - smoothstep(0.14 - w * 0.7, 0.14 + w * 0.7, f); }
`;

// The ink: two hatch directions laid by how dark the lit surface is, a hand-drawn wobble, applied
// while colour is still linear. Also the dark-adapted eye and the scanner's chalk contours.
const inkFrag = (P, skin) => /* glsl */`
  {
    vec3 inkN = normalize(cross(dFdx(${P}), dFdy(${P})));
    vec3 col = gl_FragColor.rgb;
    float eyeD = distance(vWPos, uEye);
    vec2 hp = abs(inkN.y) > 0.6 ? ${P}.xz : vec2(${P}.x + ${P}.z, ${P}.y);
    hp *= uInk;
    float c1 = hp.x + hp.y, c2 = (hp.x - hp.y) * 1.03;
    // Strokes keep a steady width on screen: pick the octave whose period is about 8 px and blend to the next.
    // The wobble is in stroke units too, so nothing aliases into noise far away.
    float lvl = log2(max(fwidth(c1), 1e-5) * 8.0), lf = floor(lvl), fr = fract(lvl);
    float s0 = exp2(-lf), s1 = s0 * 0.5;
    float k1 = mix(lkInk(c1 * s0 + 0.12 * sin(c2 * s0 * 0.35)), lkInk(c1 * s1 + 0.12 * sin(c2 * s1 * 0.35)), fr);
    float k2 = mix(lkInk(c2 * s0 + 0.12 * sin(c1 * s0 * 0.35)), lkInk(c2 * s1 + 0.12 * sin(c1 * s1 * 0.35)), fr);
    float distant = smoothstep(0.05, 0.4, fwidth(vWPos.x) + fwidth(vWPos.y) + fwidth(vWPos.z));
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    float h = k1 * (1.0 - smoothstep(uInkLo, uInkHi, lum)) + k2 * (1.0 - smoothstep(uInkLo * 0.2, uInkHi * 0.25, lum));
    h *= uInkOn * mix(0.6 + 0.4 * lkNoise(${P} * 2.3), 0.8, distant);
    ${skin ? '// skin: a weaker hatch, so a body is not drawn like the wall behind it, but a little stays under the torch\n    h = max(h * 0.4, k1 * 0.16 * uInkOn);' : ''}
    col = mix(col, col * 0.4, min(h, 1.0));
    // the dark-adapted eye: after the torch goes out, near stone comes back as a faint bone shape
    // the stone's own colour, so texture and edges survive (faces turned to you a little brighter)
    col += mix(vec3(0.71, 0.66, 0.52), diffuseColor.rgb, 0.7) * uAdapt * (1.0 - smoothstep(1.0, 4.5, eyeD)) * (0.45 + 0.55 * max(dot(${skin ? 'normal, normalize(vViewPosition)' : 'inkN, normalize(uEye - vWPos)'}), 0.0));
    gl_FragColor.rgb = col;
  }
`;
export const INK_FRAG = inkFrag('vWPos', false);

// Skin (option `skin`): pores, folds, veins and wet patches, painted in metres on the body itself, so they
// follow a moving limb and do not smear when a unit mesh is stretched between two joints.
// uSkin = (veins, wet, grey, relief): grey is how much it refuses the torch's orange, so a beast never
// has the colour of the wall behind it.
const SKIN_FRAG = /* glsl */`#include <normal_fragment_maps>
  {
    // every screen-space difference is taken out here, before the branch: inside one they are undefined on some drivers
    vec3 oX = dFdx(vObj), oY = dFdy(vObj), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    float fw = length(abs(oX) + abs(oY)), closeUp = 1.0 - smoothstep(0.004, 0.02, fw), micro = 1.0 - smoothstep(0.0012, 0.004, fw);
    float blotch = lkNoise(vObj * 7.0 + 3.0) * 0.65 + lkNoise(vObj * 19.0) * 0.35;
    float dark = 0.0, wet = smoothstep(0.52, 0.72, blotch) * uSkin.y;
    diffuseColor.rgb *= 0.62 + 0.76 * blotch;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.72, 0.78), 1.0 - smoothstep(0.2, 0.35, lkNoise(vObj * 11.0 + 9.0)));   // livid patches
    if (closeUp > 0.0) {
      // the relief is measured at three points: differences between neighbouring pixels alone come in blocks of 2x2
      float mask = smoothstep(0.3, 0.6, lkNoise(vObj * 5.0 + 20.0)) * uSkin.x, k = closeUp * uSkin.w;
      vec3 a = lkRelief(vObj), b = lkRelief(vObj + oX), c = lkRelief(vObj + oY);
      vec3 amp = k * vec3(0.0016 * mask, -0.0022, 0.0025);
      float pore = smoothstep(0.62, 0.9, lkNoise(vObj * 210.0)) * micro;
      dark = closeUp * (0.55 * a.x * mask + 0.34 * a.y + 0.35 * pore);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.3, 0.4), min(dark, 0.85));
      vec3 r1 = cross(py, normal), r2 = cross(normal, px);
      float det = dot(px, r1);
      normal = normalize(abs(det) * normal - sign(det) * (dot(b - a, amp) * r1 + dot(c - a, amp) * r2));
    }
    roughnessFactor = mix(roughnessFactor, 0.2, wet * (1.0 - 0.6 * dark));
    diffuseColor.rgb *= 1.0 - 0.3 * wet;
  }`;
const SKIN_LIGHT = /* glsl */`#include <opaque_fragment>
  {
    vec3 c = gl_FragColor.rgb;
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(c, l * vec3(1.03, 1.0, 0.93), uSkin.z);
    // a thin edge that only gives back light that reaches it: nothing in the dark, gone by 12 m
    float got = 0.0;
    #if NUM_POINT_LIGHTS > 0
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) got += dot(pointLights[i].color, vec3(0.3, 0.59, 0.11)) * getDistanceAttenuation(distance(pointLights[i].position, -vViewPosition), pointLights[i].distance, pointLights[i].decay);
    #endif
    float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    c += vec3(0.74, 0.8, 0.86) * edge * min(got * 0.035, 0.09) * (1.0 - smoothstep(8.0, 13.0, length(vViewPosition))) * smoothstep(0.7, 2.5, length(vViewPosition));
    gl_FragColor.rgb = c;
  }`;

// Glass (option `glass`: { cap, clear, size }): broken planes inside, met along the bent line of sight, so a flat face
// is never one flat tone. cap: the most it gives back of any lamp. clear: how much shows through where you look straight
// in. size: metres between the breaks. lit: pale daylight caught in the breaks, for a stone that stands in a shaft of it.
const glassFrag = ({ cap = 0.8, clear = 0.4, size = 1, lit = 0 }) => /* glsl */`#include <opaque_fragment>
  {
    vec3 gN = normalize(cross(dFdx(vWPos), dFdy(vWPos))), gV = normalize(vWPos - cameraPosition);
    float edge = pow(1.0 - abs(dot(gN, gV)), 1.6);
    vec3 gP = (vWPos + refract(gV, gN, 0.68) * ${(size * 1.2).toFixed(3)}) / ${size.toFixed(3)};
    vec3 pl = vec3(dot(gP, vec3(0.86, 0.31, -0.4)), dot(gP, vec3(-0.35, 0.42, 0.84)) * 0.8, dot(gP, vec3(0.5, -0.62, 0.6)) * 1.3), pw = fwidth(pl);
    vec3 id = floor(pl), pf = abs(fract(pl) - 0.5), seen = 1.0 - smoothstep(0.15, 0.6, pw);
    float inner = dot(seen * vec3(lkHash(id.xyy + 0.5), lkHash(id.yzz + 3.5), lkHash(id.zxx + 7.5)), vec3(0.4, 0.35, 0.25)) + dot(1.0 - seen, vec3(0.2, 0.175, 0.125));
    float flaw = dot(seen * smoothstep(0.485 - pw * 0.8, vec3(0.5), pf), vec3(0.6, 0.45, 0.3));
    vec3 c = gl_FragColor.rgb; float l = max(dot(c, vec3(0.3, 0.59, 0.11)), 1e-5), got = ${cap.toFixed(3)} * (1.0 - exp(-l / ${cap.toFixed(3)}));
    c = min(c * got / l, vec3(${(cap * 1.4).toFixed(3)}));
    gl_FragColor.rgb = c * (0.3 + 1.25 * inner * inner * 2.0 + 0.5 * edge) + c * flaw * 0.7${lit ? ` + vec3(0.8, 0.86, 0.84) * ${lit.toFixed(3)} * (0.25 + 0.75 * smoothstep(-0.3, 0.8, gN.y)) * (inner * inner * inner * 2.2 + 0.35 * edge + 0.8 * flaw)` : ''};
    #ifndef OPAQUE
      gl_FragColor.a = clamp(mix(${clear.toFixed(3)}, 0.96, edge) + 0.3 * flaw + 0.25 * (inner - 0.5) + 0.35 * got, 0.0, 0.97);
    #endif
  }`;

// Patch any MeshStandard/Lambert material: world position, ink, scan contours and (optionally)
// triplanar painted textures: `side` on walls, `top` on floors, sampled in metres.
// ground: GLSL that paints diffuseColor of the terrain itself (city.js).
export const scanUniforms = {
  uScan: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uScanA: { value: [0, 0, 0] },
};
export function patchLook(mat, { tri = null, ink = true, scan = true, strata = false, skin = null, ground = '', glass = null } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LOOK, scanUniforms);
    if (skin) sh.uniforms.uSkin = { value: new THREE.Vector4(skin.vein ?? 1, skin.wet ?? 0.6, skin.grey ?? 0.6, skin.relief ?? 1) };
    if (tri) Object.assign(sh.uniforms, { uTriSide: { value: tri.side }, uTriTop: { value: tri.top || tri.side }, uTriScale: { value: tri.scale || 0.25 }, uTriWet: { value: tri.wet || 0 } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;${skin ? ' varying vec3 vObj;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWPos = ( modelMatrix * wp4 ).xyz;
        ${skin ? `vec3 objS = vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );
        #ifdef USE_INSTANCING
          objS *= vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
          vObj = position * objS + instanceMatrix[3].xyz;
        #else
          vObj = position * objS;
        #endif` : ''}`);
    let frag = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWPos; uniform vec4 uScan[3]; uniform float uScanA[3];
      uniform float uInk; uniform float uInkOn; uniform float uInkLo; uniform float uInkHi; uniform float uAdapt; uniform vec3 uEye; uniform float uTime;
      ${skin ? 'varying vec3 vObj; uniform vec4 uSkin;' : ''}
      ${tri ? 'uniform sampler2D uTriSide; uniform sampler2D uTriTop; uniform float uTriScale; uniform float uTriWet;' : ''}
      ${NOISE}`);
    if (tri) {
      frag = frag.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 triN = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        vec3 triW = pow(abs(triN), vec3(6.0)); triW /= triW.x + triW.y + triW.z;
        vec3 triP = vWPos * uTriScale;
        vec4 triTop = texture2D(uTriTop, triP.xz);
        vec3 triC = texture2D(uTriSide, triP.zy).rgb * triW.x + triTop.rgb * triW.y + texture2D(uTriSide, triP.xy + 0.37).rgb * triW.z;
        ${tri.twice ? 'triC = mix(triC, texture2D(uTriSide, triP.zy * 0.37 + 0.2).rgb * triW.x + triTop.rgb * triW.y + texture2D(uTriSide, triP.xy * 0.37 + 0.6).rgb * triW.z, smoothstep(0.35, 0.65, lkNoise(vWPos * 0.6)));' : ''}
        diffuseColor.rgb *= triC * 2.2;`)
        // the painted stone also has relief: its own brightness tilts the light (no extra texture reads)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float th = dot(triC, vec3(0.33)) * RELIEF * (1.0 - smoothstep(0.01, 0.05, length(fwidth(vWPos))));
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(th) * r1 + dFdy(th) * r2));
        }`.replace('RELIEF', '0.05'))
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, uTriWet * triW.y * smoothstep(0.45, 0.2, triTop.a));`);
    }
    if (skin) frag = frag.replace('#include <normal_fragment_maps>', SKIN_FRAG).replace('#include <opaque_fragment>', SKIN_LIGHT);
    if (strata) frag = frag.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 stN = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        float steep = smoothstep(0.93, 0.72, stN.y);
        float sy = vWPos.y / 6.5 + lkNoise(vec3(vWPos.xz * 0.015, 0.5)) * 1.6 + 0.3 * sin(vWPos.x * 0.04 + vWPos.z * 0.025);
        float band = mod(floor(sy), 6.0), fb = fract(sy), w = fwidth(sy);
        vec3 bc = band < 1.0 ? vec3(1.18, 0.98, 0.86) : band < 2.0 ? vec3(0.98, 0.96, 0.98) : band < 3.0 ? vec3(0.82, 0.7, 0.64)
          : band < 4.0 ? vec3(1.22, 1.14, 0.98) : band < 5.0 ? vec3(0.72, 0.58, 0.5) : vec3(1.06, 0.88, 0.72);
        float line = 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.05 + w * 1.5, fb)) * (1.0 - smoothstep(0.3, 0.8, w));
        float grit = 0.88 + 0.24 * lkNoise(vWPos * vec3(0.4, 2.2, 0.4));
        diffuseColor.rgb *= mix(vec3(1.0), bc * line * grit, steep);
        diffuseColor.rgb *= mix(1.0, 0.82, smoothstep(0.6, 0.2, stN.y) * step(0.0, -stN.x * 0.42 - stN.z * 0.68 + stN.y * 0.6 - 0.2));
      }`);
    if (ground) frag = frag.replace('#include <color_fragment>', `#include <color_fragment>\n${ground}`);
    if (glass) frag = frag.replace('#include <opaque_fragment>', glassFrag(glass));
    if (ink || scan) frag = frag.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      ${ink ? (skin ? inkFrag('vObj', true) : INK_FRAG) : ''}
      ${scan ? `
      if ( uScanA[0] + uScanA[1] + uScanA[2] > 0.0 ) {   // nothing to pay when no scan is out
        float scanC = 0.0;
        float scanFar = smoothstep( 0.03, 0.2, fwidth( vWPos.x ) + fwidth( vWPos.y ) + fwidth( vWPos.z ) );
        float chalk = mix( 0.35 + 0.65 * smoothstep( 0.25, 0.6, lkNoise( vWPos * 4.0 ) ), 0.7, scanFar );
        for ( int i = 0; i < 3; i ++ ) {
          float sd = distance( vWPos, uScan[i].xyz ), sr = uScan[i].w;
          float inside = step( sd, sr );
          float band = smoothstep( sr - 36.0, sr, sd ) * inside;
          float front = smoothstep( sr - 1.2, sr, sd ) * inside;
          float rw = fwidth( sd / 2.5 ); float rings = smoothstep( 0.43 - rw, 0.47, abs( fract( sd / 2.5 ) - 0.5 ) ) * ( 1.0 - smoothstep( 0.2, 0.6, rw ) );
          scanC += uScanA[i] * ( front * 0.9 * chalk + band * rings * 1.1 * chalk );
        }
        gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.71, 0.66, 0.52 ) * 1.2, clamp( scanC, 0.0, 1.0 ) );
      }` : ''}`);
    sh.fragmentShader = frag;
  };
  mat.customProgramCacheKey = () => `look${tri ? 'T' : ''}${ink ? 'I' : ''}${scan ? 'S' : ''}${strata ? 'R' : ''}${skin ? 'K' : ''}${tri?.twice ? '2' : ''}${ground ? 'G' : ''}${glass ? 'V' + Object.values(glass).join() : ''}`;
  return mat;
}

// ------------------------------------------------------------------ painted canvas textures
// Small value-noise for canvas painting.
function noise2(seed) {
  const r = mulberry(seed), N = 256, perm = new Float32Array(N * N);
  for (let i = 0; i < perm.length; i++) perm[i] = r();
  const at = (x, y) => perm[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
}
const hexRGB = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
function tex(canvas, repeat = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// Tileable fbm: sample on a torus of period P.
function fbmTile(n, x, y, P, oct = 4) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    const px = P * f;
    const fx = x * f, fy = y * f;
    // blend four wraps so the edge matches
    const u = (fx % px) / px, v = (fy % px) / px;
    const n00 = n(fx % px, fy % px), n10 = n((fx % px) - px, fy % px), n01 = n(fx % px, (fy % px) - px), n11 = n((fx % px) - px, (fy % px) - px);
    s += a * ((n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v); norm += a; a *= 0.5; f *= 2;
  }
  return s / norm;
}

// Draw a shape again on the other side wherever it crosses the edge, so the texture really tiles.
function wrapped(size, pts, draw) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), pad = 4;
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    if (Math.max(...xs) + ox < -pad || Math.min(...xs) + ox > size + pad || Math.max(...ys) + oy < -pad || Math.min(...ys) + oy > size + pad) continue;
    draw(ox, oy);
  }
}

// Rock: night slate with blotches, uneven strata, cracks and specks. Mid-grey around 0.45 so the
// material colour sets the hue (the shader multiplies by 2.2).
export function rockTexture(seed = 3, { size = 512, base = 0xb4aea6, strata = 0.035 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), n = noise2(seed), r = mulberry(seed + 9);
  const [br, bg, bb] = hexRGB(base), P = 8;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * P, v = y / size * P;
    let k = fbmTile(n, u, v, P, 4);
    if (strata) { const s = Math.sin((y / size) * Math.PI * 2 * 7 + fbmTile(n, u * 0.5, v * 0.5 + 3, P / 2, 2) * 5); k += strata * (0.4 + 1.2 * fbmTile(n, u + 31, v + 5, P, 2)) * Math.sign(s) * Math.min(1, Math.abs(s) * 3); }
    const m = 1 + (k - 0.5) * 1.25, i = (y * size + x) * 4;
    img.data[i] = Math.min(255, br * m); img.data[i + 1] = Math.min(255, bg * m); img.data[i + 2] = Math.min(255, bb * m); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.lineCap = 'round';
  for (let k = 0; k < 40; k++) {   // cracks: soot random walks (drawn wrapped)
    let x = r() * size, y = r() * size, a = r() * 6.28;
    const pts = [[x, y]], style = `rgba(20,16,14,${0.5 + r() * 0.4})`, width = 0.8 + r() * 2;
    for (let s = 0; s < 14; s++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); }
    wrapped(size, pts, (ox, oy) => {
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.strokeStyle = style; g.lineWidth = width; g.stroke();
      g.strokeStyle = 'rgba(220,211,188,0.08)'; g.lineWidth = 1; g.save(); g.translate(1, 1); g.stroke(); g.restore();
    });
  }
  for (let k = 0; k < 3000; k++) { g.fillStyle = r() < 0.6 ? `rgba(20,16,14,${r() * 0.6})` : `rgba(220,211,188,${r() * 0.25})`; g.fillRect(r() * size, r() * size, 1 + r() * 1.5, 1 + r() * 1.5); }
  return tex(c);
}

// Floor: packed earth with broken flagstones; alpha marks the wet dips (low alpha = wet, shiny).
export function floorTexture(seed = 5, size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), n = noise2(seed), r = mulberry(seed + 3), img = g.createImageData(size, size), P = 6;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * P, v = y / size * P, k = fbmTile(n, u, v, P, 4), wet = fbmTile(n, u * 0.5 + 11, v * 0.5, P / 2, 3);
    const m = (1 + (k - 0.5) * 1.1) * (wet < 0.42 ? 0.7 : 1), i = (y * size + x) * 4;
    img.data[i] = Math.min(255, 190 * m); img.data[i + 1] = Math.min(255, 178 * m); img.data[i + 2] = Math.min(255, 162 * m); img.data[i + 3] = Math.max(0, Math.min(255, wet * 300 - 30));
  }
  g.putImageData(img, 0, 0);
  // flagstones: irregular slabs with soot joints
  g.globalCompositeOperation = 'source-atop';
  const cell = size / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    if (r() < 0.25) continue;
    const x = i * cell + (j % 2) * cell * 0.5 + r() * 6, y = j * cell + r() * 6, w = cell - 8 - r() * 10, h = cell - 8 - r() * 10;
    const fill = `rgba(225,214,195,${0.18 + r() * 0.15})`, pts = [[x + r() * 6, y], [x + w, y + r() * 6], [x + w - r() * 6, y + h], [x, y + h - r() * 6]], joint = 2 + r() * 2;
    wrapped(size, pts, (ox, oy) => {
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.closePath();
      g.fillStyle = fill; g.fill(); g.strokeStyle = 'rgba(20,16,14,0.75)'; g.lineWidth = joint; g.stroke();
    });
  }
  for (let k = 0; k < 2500; k++) { g.fillStyle = r() < 0.5 ? `rgba(20,16,14,${r() * 0.5})` : `rgba(220,211,188,${r() * 0.2})`; const s = 1 + r() * 2.5; g.fillRect(r() * size, r() * size, s, s); }
  g.globalCompositeOperation = 'source-over';
  return tex(c);
}

// Iron plate: riveted panels with rust runs (station, the skiff's deck).
export function plateTexture(seed = 8, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = mulberry(seed);
  g.fillStyle = '#b8ae9f'; g.fillRect(0, 0, size, size);
  const P = size / 2;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const x = i * P, y = j * P;
    g.fillStyle = `rgb(${178 + r() * 30},${168 + r() * 24},${152 + r() * 20})`; g.fillRect(x + 3, y + 3, P - 6, P - 6);
    g.strokeStyle = 'rgba(20,16,14,.8)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, P - 3, P - 3);
    g.fillStyle = 'rgba(20,16,14,.7)';
    for (let k = 8; k < P; k += 16) for (const [a, b] of [[x + k, y + 7], [x + k, y + P - 7], [x + 7, y + k], [x + P - 7, y + k]]) { g.beginPath(); g.arc(a, b, 2, 0, 7); g.fill(); }
  }
  for (let k = 0; k < 40; k++) { const x = r() * size, y = r() * size, h = 10 + r() * 60; const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, 'rgba(142,47,34,.45)'); gr.addColorStop(1, 'rgba(142,47,34,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 4, h); }
  for (let k = 0; k < 1500; k++) { g.fillStyle = `rgba(20,16,14,${r() * 0.3})`; g.fillRect(r() * size, r() * size, 1.5, 1.5); }
  return tex(c);
}

// Paper grain for the screen pass (linear data, not colour).
export function grainTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), r = mulberry(91), n = noise2(17);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, fib = fbmTile(n, x / size * 16, y / size * 64, 16, 2);
    img.data[i] = 128 + (r() - 0.5) * 150; img.data[i + 1] = fib * 255; img.data[i + 2] = fbmTile(n, x / size * 4 + 7, y / size * 4, 4, 3) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}

// The vessels at the back of his own eyes: they grow in from the edges of sight and branch (white on black).
export function veinTexture(w = 512, h = 288) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), r = mulberry(404);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  const grow = (x, y, a, width, left, depth) => {
    while (left > 0 && width > 0.35) {
      const step = 4 + r() * 5, nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
      g.strokeStyle = `rgba(255,255,255,${Math.min(1, 0.35 + width * 0.3)})`; g.lineWidth = width;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; left -= step; width *= 0.965; a += (r() - 0.5) * 0.75;
      if (depth < 4 && r() < 0.16) grow(x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), width * 0.7, left * 0.75, depth + 1);
    }
  };
  for (let i = 0; i < 46; i++) {
    const t = (i + r() * 0.8) / 46 * 2 * (w + h);
    const [x, y] = t < w ? [t, -2] : t < w + h ? [w + 2, t - w] : t < 2 * w + h ? [2 * w + h - t, h + 2] : [-2, 2 * (w + h) - t];
    grow(x, y, Math.atan2(h / 2 - y, w / 2 - x) + (r() - 0.5) * 0.9, 1.6 + r() * 2.2, 50 + r() * 70, 0);
  }
  const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}

// A chalk mark on a dark ground, drawn as broken strokes (alpha only).
export function chalkTexture(draw, w = 128, h = 128, seed = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), r = mulberry(seed);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g, r);
  // chalk breaks: erase specks
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < w * h / 30; k++) { g.fillStyle = `rgba(0,0,0,${r()})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ fire
// Flames as point sprites: one draw call for every lamp in a group. Fire is the only thing that glows.
const FLAME_SCALE = { value: 600 };
const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: LOOK.uTime, uScale: FLAME_SCALE, uDim: { value: 1 } },
  vertexShader: /* glsl */`attribute float aSize; attribute float aSeed; uniform float uTime; uniform float uScale; varying float vSeed; varying float vFl;
    void main(){ vSeed = aSeed; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vFl = 0.85 + 0.1 * sin(uTime * 13.0 + aSeed * 17.0) + 0.06 * sin(uTime * 31.0 + aSeed * 5.0);
      gl_PointSize = min(220.0, aSize * vFl * uScale / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */`uniform float uTime; uniform float uDim; varying float vSeed; varying float vFl;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
      float y = (p.y + 0.55) / 1.45;                          // 0 at the wick, 1 at the tip
      float sway = sin(uTime * 7.0 + vSeed * 9.0 + y * 4.0) * 0.1 * y * y;
      float x = abs(p.x - sway);
      float hw = 0.36 * sqrt(max(0.0, 1.0 - y / (0.85 + 0.15 * vFl))) * smoothstep(-0.25, 0.12, y);
      float body = (1.0 - smoothstep(hw * 0.55, hw, x)) * step(0.0, hw);
      float core = (1.0 - smoothstep(hw * 0.2, hw * 0.55, x)) * (1.0 - smoothstep(0.15, 0.6, y));
      float r = length(p - vec2(0.0, -0.1));
      float halo = pow(max(0.0, 1.0 - r), 3.0) * 0.18;
      vec3 c = vec3(1.0, 0.38, 0.08) * body * mix(1.0, 0.55, smoothstep(0.5, 1.0, y)) + vec3(1.0, 0.82, 0.5) * core * 1.3 + vec3(1.0, 0.45, 0.12) * halo;
      if (dot(c, c) < 1e-5) discard;
      gl_FragColor = vec4(c * uDim, 1.0); }`,
});
export function flames(list, size = 0.35) {
  const n = list.length, pos = new Float32Array(n * 3), sz = new Float32Array(n), sd = new Float32Array(n);
  list.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; sz[i] = p.s || size; sd[i] = Math.random() * 10; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  const pts = new THREE.Points(g, flameMat()); pts.frustumCulled = false; pts.renderOrder = 4;
  return pts;
}
// The flame scale follows the screen height so sprites keep their size in metres.
export function setFlameScale(h, fov) { FLAME_SCALE.value = h / (2 * Math.tan(fov * Math.PI / 360)); }

// Grime vertex colours: darker low down and in noise blotches (for creatures and props).
export function grime(geo, base, { dark = 0.45, seed = 1, scale = 4, low = 0 } = {}) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(base), n = noise2(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = n(x * scale + z * scale * 0.7 + 50, y * scale + 50);
    const m = 1 - dark * Math.max(0, k - 0.35) * 1.6 - (low ? low * Math.max(0, 1 - y) : 0);
    col[i * 3] = c.r * m; col[i * 3 + 1] = c.g * m; col[i * 3 + 2] = c.b * m;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// ------------------------------------------------------------------ the screen pass
// Runs after OutputPass, so it works on display colours. Grade, ink vignette, tunnel vision with a
// noisy closing edge, desaturation outside it, a heartbeat pulse, and paper grain.
export const SootShader = {
  uniforms: {
    tDiffuse: { value: null }, tGrain: { value: null }, tVein: { value: typeof document === 'undefined' ? null : veinTexture() },
    uTime: { value: 0 }, uAspect: { value: 1 }, uRes: { value: new THREE.Vector2(1280, 720) },
    uTunnel: { value: 0 }, uClear: { value: 0.3 }, uBlack: { value: 0.75 }, uFear: { value: 0 }, uPulse: { value: 0 }, uThrob: { value: 0 },
    uVig: { value: 0.5 }, uGrainOn: { value: 1 }, uGrainShift: { value: new THREE.Vector2() }, uBlur: { value: 1 },
    uShadow: { value: new THREE.Color(0.93, 0.94, 1.04) }, uHigh: { value: new THREE.Color(1.05, 1.0, 0.92) }, uSat: { value: 0.92 }, uLift: { value: 0.018 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tGrain; uniform sampler2D tVein; uniform float uTime; uniform float uAspect; uniform vec2 uRes;
    uniform float uTunnel; uniform float uClear; uniform float uBlack; uniform float uFear; uniform float uPulse; uniform float uThrob;
    uniform float uVig; uniform float uGrainOn; uniform vec2 uGrainShift; uniform float uBlur;
    uniform vec3 uShadow; uniform vec3 uHigh; uniform float uSat; uniform float uLift;
    varying vec2 vUv;
    const vec3 SOOT = vec3(0.078, 0.063, 0.055);
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r = length(p * vec2(0.82, 1.0));
      vec4 gn = texture2D(tGrain, vUv * vec2(uAspect, 1.0) * 0.9);
      // closing ink: a slow wobbling noise along the edge (whole repeats round the circle, or a seam shows on the left)
      float edgeN = texture2D(tGrain, vec2(atan(p.y, p.x) * 0.63662 + uTime * 0.02, r * 0.5 + uTime * 0.01)).b;
      // grade: soft S-curve, split tone, a touch of desaturation, inked blacks
      float l = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      c *= mix(uShadow, uHigh, smoothstep(0.05, 0.75, l));
      c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uSat);
      c = mix(SOOT, vec3(1.0), c) * (1.0 - uLift) + uLift * SOOT;
      // tunnel vision (the maze) or an ink vignette (everywhere else)
      if (uTunnel > 0.0) {
        float rad = uClear * (1.0 - 0.06 * uPulse * uThrob) - 0.05 * uFear;   // the dark closes in on each beat
        float e = r + (edgeN - 0.5) * 0.16 + (gn.g - 0.5) * 0.03;
        float k = smoothstep(rad, uBlack, e);
        vec3 blur = c;
        if (uBlur > 0.5) {
          vec2 d = (vUv - 0.5) * 0.006 * k * (0.6 + 0.8 * gn.r);
          blur = (c + texture2D(tDiffuse, vUv - d).rgb + texture2D(tDiffuse, vUv - d * 2.0).rgb + texture2D(tDiffuse, vUv - d * 3.0).rgb) * 0.25;
        }
        float grey = dot(blur, vec3(0.3, 0.59, 0.11));
        // fire keeps its colour: only something both bright and clearly red is spared, lit rock is not
        float fire = smoothstep(0.3, 0.6, blur.r - blur.b) * smoothstep(0.62, 0.85, blur.r);
        c = mix(c, mix(blur, vec3(grey), 0.6 * (1.0 - fire)), k * uTunnel);
        c = mix(c, SOOT, smoothstep(rad + 0.12, uBlack + 0.12, e) * uTunnel);
      } else {
        float e = r + (edgeN - 0.5) * 0.1;
        c = mix(c, SOOT, smoothstep(0.42, 0.95, e) * uVig);
      }
      // the pulse at the corners of the eyes: a dark red throb with vessels, on every heartbeat while one is near
      if (uThrob > 0.0) {
        float vein = texture2D(tVein, vUv).r;
        // a thin ring round the outer edge: nearly gone between beats, a sharp hit on each
        vec2 q = abs(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.88, 1.14, pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25) + (edgeN - 0.5) * 0.1);
        float beat = uThrob * (0.06 + 0.94 * uPulse);
        vec3 blood = mix(vec3(0.38, 0.022, 0.018), vec3(0.66, 0.05, 0.03), uPulse);
        // an even flush, and the vessels swelling in it: they reach further in than the flush does
        c = mix(c, blood * 0.8, min(ring * beat * 0.5, 0.45));
        c = mix(c, blood, min(vein * beat * smoothstep(0.55, 1.0, max(q.x, q.y)) * 0.75, 0.6));
      }
      // paper grain and fibres
      vec2 gp = vUv * uRes / 256.0 + uGrainShift;
      vec4 g = texture2D(tGrain, gp);
      c *= 1.0 + ((g.r - 0.5) * 0.11 + (g.g - 0.5) * 0.05) * uGrainOn;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// A shaft of pale light: soft at the edges where you look through less of it, fading along its
// length, with slow dust drifting through. Additive, one draw, no glow pass.
// lift: [from, to, near, far]: for an eye nearer than `far` metres its foot thins out between those two heights
// (parts of the length), so it does not wash over what stands in it; from afar it still reaches the ground.
export function beamMaterial(color = 0xdcd3bc, strength = 0.3, { fadeTop = true, fadeBottom = true, lift = null } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uC: { value: new THREE.Color(color) }, uS: { value: strength }, uTime: LOOK.uTime },
    vertexShader: `varying vec2 vUv; varying float vF; varying vec3 vW;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec3 n = normalize(mat3(modelMatrix) * normal), v = normalize(cameraPosition - w.xyz);
        vF = abs(dot(n, v)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uS; uniform float uTime; varying vec2 vUv; varying float vF; varying vec3 vW;
      void main(){
        float a = pow(vF, 2.0) * uS;
        ${fadeTop ? 'a *= smoothstep(1.0, 0.7, vUv.y);' : ''}
        ${fadeBottom ? 'a *= smoothstep(0.0, 0.12, vUv.y);' : ''}
        ${lift ? `a *= mix(smoothstep(${lift[0].toFixed(4)}, ${lift[1].toFixed(4)}, vUv.y), 1.0, smoothstep(${lift[2].toFixed(1)}, ${lift[3].toFixed(1)}, distance(cameraPosition.xz, vW.xz)));` : ''}
        float dust = sin(vW.y * 0.9 - uTime * 0.6 + vUv.x * 40.0) * sin(vUv.x * 23.0 + uTime * 0.3);
        a *= 0.85 + 0.15 * dust;
        gl_FragColor = vec4(uC * a, 1.0); }`,
  });
}
