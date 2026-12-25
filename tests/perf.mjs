// usage: node perf.mjs <repoRoot> <port> [gpu: low|high]
// env LEVEL=0..4 forces one quality level (src/quality.js), Q=&mobile=1 adds to the address
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [root, port, gpu = 'low'] = process.argv.slice(2);
const { serve } = await import(pathToFileURL(root + '/tests/serve.mjs'));
const server = await serve(+port);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', `--force-${gpu === 'low' ? 'low-power' : 'high-performance'}-gpu`, '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 744 }, deviceScaleFactor: 1.25 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`http://localhost:${port}/?net=local${process.env.Q || ''}`); await page.waitForFunction(() => window.__aetheris);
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
      done({ fps: +(n * 1000 / (t - t0)).toFixed(1), ms: +((t - t0) / n).toFixed(1), p95: +times[Math.floor(n * 0.95)].toFixed(1), calls: Math.round(calls / n), ktris: Math.round(tris / n / 1000), lights: JSON.stringify(lights), domPerFrame: +(muts / n).toFixed(1), px: c.width + 'x' + c.height, programs: R.info.programs.length, geo: R.info.memory.geometries, tex: R.info.memory.textures, q: a.quality?.level });
    };
    requestAnimationFrame(tick);
  }));
  console.log(label.padEnd(16), JSON.stringify(r));
};
// longest single frame over the ~1.5 s after doing something (shader recompile hitch)
const hitch = (label, fn) => ev((src) => new Promise((done) => { let last = performance.now(), worst = 0, n = 0; const t0 = last; (0, eval)(src)(); const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (t - t0 < 1500) requestAnimationFrame(tick); else done(Math.round(worst)); }; requestAnimationFrame(tick); }), fn.toString()).then((ms) => console.log(`hitch ${label}: ${ms} ms`));
if (await ev(() => !!__aetheris.warm)) await page.waitForFunction(() => __aetheris.warm.done, null, { timeout: 120000 });
if (process.env.LEVEL) console.log('level', await ev((n) => { const q = __aetheris.quality; q.force(n); return JSON.stringify(q.levels[q.level]); }, +process.env.LEVEL));
await page.click('#create'); await page.waitForTimeout(800);
await ev(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.warp(-150); a.G.cam = 'chase'; });
await measure('drive solo');
await hitch('friend joins', () => { const a = __aetheris; window.__feed = { m: 0 }; setInterval(() => { const p = a.skiff.pos, f = window.__feed; a.net.onMessage({ k: 'state', id: 'x', c: 1, m: f.m, n: 'F', g: 0, p: [p.x + 4, p.y, p.z - 14], r: [0, 0, 0], pw: 1, b: 0, f: [p.x + 2, p.y - 1, p.z - 8, 0], t: 1 }); }, 66); });
await measure('drive 2p');
await hitch('friend steps out', () => { window.__feed.m = 1; });
// Fly down first and let it settle, or the way there is counted as the step out.
await hitch('down into the trench', () => { const a = __aetheris; a.warp(-940); a.skiff.vel.set(0, 0, 0); a.skiff.speed = 0; });
await page.waitForTimeout(1500);
await hitch('I step out', () => { const a = __aetheris; a.skiff.vel.set(0, 0, 0); a.skiff.speed = 0; a.exitSkiff(); });
await measure('city foot 2p');
await ev(() => { const a = __aetheris; a.world.takeRelic(); a.story.enterHollow(); });
await page.waitForTimeout(1500);
await ev(() => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(8), 0, M.cellZ(8), Math.PI); });
await measure('maze 2p');
console.log('errors:', errs.slice(0, 5));
await browser.close(); server.close();
