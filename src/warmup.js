// Every shader is built before play. A shader that is first built when something comes into view stops the game
// for a moment, and those moments were the worst ones: stepping out, the maze, the first creature, the first scan.
//   start()   behind the start screen: hands every material to the graphics driver, which works in parallel.
//   finish()  draws everything once, hidden or not, into tiny pictures of each kind play draws into: that also builds the shadow shaders,
//             and sends the models and pictures of all chapters to the graphics card.
// It only holds while the number and kind of lights never change (see tests/shaders.mjs).
import * as THREE from 'three';

// All shadow casters share one depth material. three.js picks its shader again only when the model drawn changes
// between single, instanced and instanced with its own colours, and then fits it to the model drawn at that moment:
// its side, and whether its geometry has normals (the terrain has none). So which of these shaders play needs
// depends on where the light looks. casterKinds lists every kind of caster there is under the given roots;
// shadowSwitches draws each kind once, right after one that makes three.js pick again.
export function casterKinds(roots) {
  const kinds = new Map();
  for (const root of roots) root.traverse((o) => {
    if (!o.castShadow || !(o.isMesh || o.isLine || o.isPoints)) return;
    for (const m of [].concat(o.material)) {
      const k = { model: o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0, side: m.side, shadowSide: m.shadowSide, normals: !!o.geometry.attributes.normal };
      kinds.set(`${k.model} ${k.side} ${k.shadowSide} ${k.normals}`, k);
    }
  });
  return kinds;
}
function shadowSwitches(kinds) {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(0.01, 0.01, 0.01), bare = box.clone(), mats = [];
  bare.deleteAttribute('normal');
  const make = ({ model, side, shadowSide, normals }) => {
    const m = new THREE.MeshBasicMaterial({ side, shadowSide }); mats.push(m);
    const o = model ? new THREE.InstancedMesh(normals ? box : bare, m, 1) : new THREE.Mesh(normals ? box : bare, m);
    if (model === 2) o.setColorAt(0, new THREE.Color(1, 1, 1));
    o.castShadow = true; return o;
  };
  const all = [...kinds.values()];
  for (const k of all) {
    const other = all.find((x) => x.model !== k.model);   // none: then the shader is never picked again in play either
    if (other) g.add(make(other));
    g.add(make(k));
  }
  g.userData.free = () => { box.dispose(); bare.dispose(); mats.forEach((m) => m.dispose()); g.children.forEach((o) => o.dispose?.()); };
  return g;
}

// extras: objects that are not in the scene yet (a friend's figure); variants: [on, off] looks a material can switch to
// (none today: what changes its look in play swaps to a material of its own, made at load and built here like any other).
// samples: every edge-smoothing count the scene's own target can have in play (quality.js). A driver prepares its
// drawing for a kind of target the first time something is drawn into it: with smoothing in play and none here, the
// first sight of the caves, the maze and the first beast each still cost one long frame (measured in software rendering).
export function warmup({ renderer, scene, camera, extras = [], variants = [], passes = () => {}, samples = [0] }) {
  // shaders differ by target: never the screen
  const targets = [...new Set(samples)].map((n) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: n, resolveDepthBuffer: false })), tiny = targets[0];
  let state = 'idle';
  const compile = () => {
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(tiny);
    const all = [renderer.compileAsync(scene, camera), ...extras.map((x) => renderer.compileAsync(x, camera, scene))];
    renderer.setRenderTarget(old);
    return Promise.all(all);
  };
  const drawAll = () => {
    const kinds = casterKinds([scene, ...extras]); w.casters = [...kinds.keys()];
    const lit = new Set(), was = [], old = renderer.getRenderTarget(), sides = shadowSwitches(kinds);
    scene.traverseVisible((o) => { if (o.isLight) lit.add(o); });
    scene.add(...extras, sides);
    scene.traverse((o) => {
      was.push([o, o.visible, o.frustumCulled]);
      o.visible = !o.isLight || lit.has(o); o.frustumCulled = false;
      if (o.isLight && o.castShadow && o.shadow) o.shadow.needsUpdate = true;
    });
    for (const t of targets) {
      renderer.setRenderTarget(t);
      renderer.render(scene, camera);
      if (!variants.length) continue;   // one draw of everything is enough
      for (const [on] of variants) on();
      renderer.render(scene, camera);
      for (const [, off] of variants) off();
    }
    renderer.setRenderTarget(old);
    for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; }
    scene.remove(...extras, sides); sides.userData.free();
  };
  const w = {
    casters: [],   // the kinds of shadow caster whose shaders were built (tests/shaders.mjs compares it with play)
    get done() { return state === 'done'; },
    start() {
      if (state !== 'idle') return;
      state = 'compiling';
      const a = compile();
      for (const [on] of variants) on();
      const b = variants.length ? compile() : null;
      for (const [, off] of variants) off();
      Promise.all([a, b]).then(() => w.finish(), () => w.finish());
    },
    // Called when the driver is ready, or at once if the player starts before that (a longer wait, but not in play).
    finish() {
      if (state === 'done') return;
      state = 'done';
      drawAll(); passes(); targets.forEach((t) => t.dispose());
    },
  };
  return w;
}
