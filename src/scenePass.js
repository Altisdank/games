// The first pass of the composer: the 3D scene goes into a target of its own, the only one with edge smoothing.
// (The composer's two targets swap roles, so smoothing them would make every screen pass pay for it too.)
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';

export class ScenePass extends Pass {
  constructor(scene, camera, samples = 0) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = false; this.fresh = false;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
  }
  get samples() { return this.target.samples; }
  set samples(n) { if (n !== this.target.samples) { this.target.samples = n; this.target.dispose(); } }   // built again at the next draw
  setSize(w, h) { this.target.setSize(w, h); }
  // The pass that draws next reads the scene, not the composer's own buffer.
  feeds(pass) {
    const render = pass.render;
    pass.render = (renderer, write, read, ...rest) => { const from = this.fresh ? this.target : read; this.fresh = false; render.call(pass, renderer, write, from, ...rest); };
    return pass;
  }
  render(renderer) {
    renderer.setRenderTarget(this.target); renderer.clear();
    renderer.render(this.scene, this.camera); this.fresh = true;
  }
}
