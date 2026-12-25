// Counts what costs time: shaders built, shaders alive, lights, draw calls, page changes per frame, and the longest
// frame after each thing that used to freeze the game. It serves and measures the folder it is given, so an old
// commit checked out elsewhere can be compared with this one.
// usage: node tests/perf.mjs <repoRoot> <port> [gpu: low|high]
// env: SMOKE_GPU=1 the machine's own graphics card (Windows, d3d11); without it software rendering, where only the
//      counts mean anything: frame rates and freeze lengths from a machine without a graphics card say nothing about one with.
//      SOLO=1 no friend; VIEW=480x270 window size (default 1536x744 at 1.25 with a card, 480x270 without);
//      LEVEL=0..4 forces one quality level (src/quality.js); Q=&mobile=1 adds to the address
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [root, port, gpu = 'low'] = process.argv.slice(2);
const { serve } = await import(pathToFileURL(root + '/tests/serve.mjs'));
const server = await serve(+port);
const card = !!process.env.SMOKE_GPU, solo = !!process.env.SOLO;
const gl = card ? ['--use-angle=d3d11', '--enable-gpu', `--force-${gpu === 'low' ? 'low-power' : 'high-performance'}-gpu`] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: [...gl, '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--mute-audio'] });
const [vw, vh] = (process.env.VIEW || (card ? '1536x744' : '480x270')).split('x').map(Number);
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: card ? 1.25 : 1 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
// Every shader the page builds, from its first moment.
await page.addInitScript(() => { window.__links = 0; const P = WebGL2RenderingContext.prototype, link = P.linkProgram; P.linkProgram = function (p) { window.__links++; return link.call(this, p); }; });
// What the hidden draw behind the start screen costs (src/warmup.js, finish): draw calls and time, caught as the game hands out its hooks.
await page.addInitScript(() => { let a; Object.defineProperty(window, '__aetheris', { configurable: true, get: () => a, set(v) { a = v; const w = v.warm, run = w && w.finish, R = v.renderer;
  if (run) w.finish = () => { if (window.__warm) return run(); R.info.autoReset = false; R.info.reset(); const t = performance.now(); run(); window.__warm = `${R.info.render.calls} draw calls, ${Math.round(performance.now() - t)} ms`; R.info.autoReset = true; }; } }); });
await page.goto(`http://localhost:${port}/?net=local${process.env.Q || ''}`, { timeout: 180000 }); await page.waitForFunction(() => window.__aetheris, null, { timeout: 180000 });
const ev = (f, a) => page.evaluate(f, a);
console.log(await ev(() => { const g = __aetheris.renderer.getContext(); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }));
const measure = async (label) => {
  await page.waitForTimeout(1500);
  const r = await ev(() => new Promise((done) => {
    const a = __aetheris, R = a.renderer; R.info.autoReset = false;
    let n = 0, t0 = 0, calls = 0, tris = 0, muts = 0; const times = []; let last = 0;
    const mo = new MutationObserver((l) => muts += l.length); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = (t) => {
      if (!t0) { t0 = last = t; R.info.reset(); requestAnimationFrame(tick); return; }
      n++; times.push(t - last); last = t; calls += R.info.render.calls; tris += R.info.render.triangles; R.info.reset();
      if (t - t0 < 4000) return requestAnimationFrame(tick);
      mo.disconnect(); R.info.autoReset = true; times.sort((x, y) => x - y);
      let lights = {}; a.camera.parent.traverseVisible((o) => { if (o.isLight) lights[o.type] = (lights[o.type] || 0) + 1; });
      const c = R.domElement;
      done({ built: window.__links, programs: R.info.programs.length, calls: Math.round(calls / n), ktris: Math.round(tris / n / 1000), lights: JSON.stringify(lights), domPerFrame: +(muts / n).toFixed(1), fps: +(n * 1000 / (t - t0)).toFixed(1), ms: +((t - t0) / n).toFixed(1), p95: +times[Math.floor(n * 0.95)].toFixed(1), px: c.width + 'x' + c.height, geo: R.info.memory.geometries, tex: R.info.memory.textures, q: a.quality?.level });
    };
    requestAnimationFrame(tick);
  }));
  console.log(label.padEnd(16), JSON.stringify(r));
};
// longest single frame over the ~1.5 s after doing something (shader recompile hitch)
const hitch = (label, fn) => ev((src) => new Promise((done) => { let last = performance.now(), worst = 0; const t0 = last, b0 = window.__links; (0, eval)(src)(); const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (t - t0 < 1500) requestAnimationFrame(tick); else done({ ms: Math.round(worst), built: window.__links - b0 }); }; requestAnimationFrame(tick); }), fn.toString()).then((r) => console.log(`hitch ${label}: longest frame ${r.ms} ms, shaders built ${r.built}`));
if (await ev(() => !!__aetheris.warm)) { await page.waitForFunction(() => __aetheris.warm.done, null, { timeout: 120000 }); console.log('the hidden draw behind the start screen:', await ev(() => window.__warm)); }
if (process.env.LEVEL) console.log('level', await ev((n) => { const q = __aetheris.quality; q.force(n); return JSON.stringify(q.levels[q.level]); }, +process.env.LEVEL));
await page.click('#create'); await page.waitForTimeout(800);
await ev(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.G.cam = 'chase'; });
console.log('shaders built before play:', await ev(() => window.__links));
await measure('drive solo');
if (!solo) {
  // The friend flies beside the skiff; once he has stepped out he stays eight metres ahead of the player, torch lit, also down in the maze.
  await hitch('friend joins', () => { const a = __aetheris; window.__feed = { m: 0 }; setInterval(() => { const p = a.skiff.pos, f = window.__feed, q = f.m && a.G.phase === 'foot' ? a.foot.pos : null; a.net.onMessage({ k: 'state', id: 'x', c: 1, m: f.m, n: 'F', g: 0, p: [p.x + 4, p.y, p.z - 14], r: [0, 0, 0], pw: 1, b: 0, f: q ? [q.x, q.y, q.z - 8, 0] : [p.x + 2, p.y - 1, p.z - 8, 0], t: 1 }); }, 66); });
  await measure('drive 2p');
  await hitch('friend steps out', () => { window.__feed.m = 1; });
}
// Fly down first and let it settle, or the way there is counted as the step out.
await hitch('down into the trench', () => { const a = __aetheris; a.warp(-940); a.skiff.vel.set(0, 0, 0); a.skiff.speed = 0; });
await page.waitForTimeout(1500);
await hitch('I step out', () => { const a = __aetheris; a.skiff.vel.set(0, 0, 0); a.skiff.speed = 0; a.exitSkiff(); });
const who = solo ? 'solo' : '2p';
await measure('city foot ' + who);
await hitch('down the hatch', () => { const a = __aetheris; a.world.takeRelic(); a.story.enterHollow(); });
await hitch('into the maze', () => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(8), 0, M.cellZ(7), Math.PI); });
await hitch('the first beast', () => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(8), 0, M.cellZ(8), -Math.PI / 2); const st = a.story.maze.stalkers; if (st) st.grace = 0; });
await measure('maze ' + who);
await hitch('scan in the maze', () => { const a = __aetheris; a.tools.scanCd = 0; a.doScan(); });
await measure('end ' + who);
console.log('errors:', errs.slice(0, 5));
await browser.close(); server.close();
