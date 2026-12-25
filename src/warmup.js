// Every shader is built before play. A shader that is first built when something comes into view stops the game
// for a moment, and those moments were the worst ones: stepping out, the maze, the first creature, the first scan.
//   start()   behind the start screen: hands every material to the graphics driver, which works in parallel.
//   finish()  draws everything once, hidden or not, into a tiny picture: that also builds the shadow shaders,
//             and sends the models and pictures of all chapters to the graphics card.
// It only holds while the number and kind of lights never change (see tests/shaders.mjs).
import * as THREE from 'three';

// extras: objects that are not in the scene yet (a friend's figure); variants: [on, off] looks a material can switch to.
export function warmup({ renderer, scene, camera, extras = [], variants = [], passes = () => {} }) {
  const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });   // shaders differ by target: never the screen
  let state = 'idle';
  const compile = () => {
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(tiny);
    const all = [renderer.compileAsync(scene, camera), ...extras.map((x) => renderer.compileAsync(x, camera, scene))];
    renderer.setRenderTarget(old);
    return Promise.all(all);
  };
  const drawAll = () => {
    const lit = new Set(), was = [], old = renderer.getRenderTarget();
    scene.traverseVisible((o) => { if (o.isLight) lit.add(o); });
    scene.add(...extras);
    scene.traverse((o) => {
      was.push([o, o.visible, o.frustumCulled]);
      o.visible = !o.isLight || lit.has(o); o.frustumCulled = false;
      if (o.isLight && o.castShadow && o.shadow) o.shadow.needsUpdate = true;
    });
    renderer.setRenderTarget(tiny);
    renderer.render(scene, camera);
    for (const [on] of variants) on();
    renderer.render(scene, camera);
    for (const [, off] of variants) off();
    renderer.setRenderTarget(old);
    for (const [o, v, c] of was) { o.visible = v; o.frustumCulled = c; }
    scene.remove(...extras);
  };
  const w = {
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
      drawAll(); passes(); tiny.dispose();
    },
  };
  return w;
}
