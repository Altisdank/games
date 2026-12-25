// Shared by the browser tests: start the server and Chromium, open pages, wait in game time, take pictures.
// Env: CHROMIUM (browser binary), SMOKE_GPU=1 (the machine's own graphics card), SMOKE_PORT (default: any free port),
// SMOKE_DRAW=1 (draw every frame), SHOTS (picture folder).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { serve } from './serve.mjs';

export const VIEW = { width: 640, height: 360 }, PICTURE = { width: 1280, height: 720 };

export async function boot() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await serve(+process.env.SMOKE_PORT || 0);
  const gl = process.env.SMOKE_GPU ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: [...gl, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  return { browser, base: `http://localhost:${server.address().port}/`, close: async () => { await browser.close().catch(() => {}); server.close(); server.closeAllConnections?.(); } };
}

export const ev = (page, fn, arg) => page.evaluate(fn, arg);
export const shown = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== 'none', id);
// Waits are measured in game time: on a slow machine the game runs slower than the clock.
export const W = async (page, ms) => {
  const t0 = await page.evaluate(() => __aetheris.G.time);
  await page.waitForFunction(([t, d]) => __aetheris.G.time - t >= d, [t0, ms / 1000], { timeout: 180000, polling: 50 });
};

// Software rendering costs most of a run, and most checks are about the rules, not the picture. So the game
// draws about once a second between pictures (enough to compile and place everything) and each step is a
// normal short one, as on a player's machine, instead of the longest step the game allows.
function thinDrawing() {
  const R = __aetheris.renderer, real = R.render; let last = 0, go = null;
  window.__drawn = 0; window.__draw = false;
  R.render = function (...a) {
    if (go === null) { go = window.__draw || performance.now() - last > 1000; queueMicrotask(() => { if (go) { last = performance.now(); window.__drawn++; } go = null; }); }
    if (go) return real.apply(this, a);
  };
}

// errors: an array the page's own errors are pushed to.
export async function ready(page) {
  await page.waitForFunction(() => window.__aetheris, null, { timeout: 60000 });
  if (!process.env.SMOKE_DRAW) await page.evaluate(thinDrawing);
  return page;
}
export function listen(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (/THREE\./.test(m.text()) && !/ReadPixels|KHR_parallel/.test(m.text()))) errors.push(`console.${m.type()}: ${m.text()}`); });
  return page;
}

// A picture: draw again, at full size (a phone page keeps its own), wait for two whole frames, shoot, go back.
// Sized through the browser's own protocol: the game may be in fullscreen, where Playwright cannot resize the window.
export async function picture(page, file) {
  const grow = page.viewportSize().width === VIEW.width, cdp = await page.context().newCDPSession(page);
  const size = (v) => cdp.send('Emulation.setDeviceMetricsOverride', { ...v, deviceScaleFactor: 1, mobile: false });
  if (grow) await size(PICTURE);
  await page.evaluate(() => { window.__draw = true; });
  // Behind the start screen the game draws nothing, so there is no frame to wait for.
  if (!process.env.SMOKE_DRAW && await page.evaluate(() => __aetheris.G.phase !== 'lobby')) { const n = await page.evaluate(() => window.__drawn); await page.waitForFunction((n) => window.__drawn >= n + 2, n, { timeout: 60000 }); }
  if (grow) fs.writeFileSync(file, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  else await page.screenshot({ path: file, timeout: 60000 });
  await page.evaluate(() => { window.__draw = false; });
  if (grow) await size(VIEW);
  await cdp.detach();
}
export const pictureDir = (d) => { const out = process.env.SHOTS || d; fs.mkdirSync(out, { recursive: true }); return out; };

// ---- short cuts to a place in the story, for a section that does not test the way there
export const onFoot = (page) => page.evaluate(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(1200, 0, 0); });
export async function toHollow(page) {
  await page.click('#solo'); await W(page, 200); await onFoot(page);
  await page.evaluate(() => __aetheris.story.enterHollow()); await W(page, 300);
}
// Stand on maze cell (c, r), dx dz metres off its middle.
export const cell = (page, c, r, yaw = 0, dx = 0, dz = 0) => page.evaluate(([c, r, yaw, dx, dz]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); }, [c, r, yaw, dx, dz]);
