// Shared by the browser tests: start the server and Chromium, open pages, wait in game time, take pictures.
// Env: CHROMIUM (browser binary), SMOKE_GPU=1 (the machine's own graphics card), SMOKE_PORT (default: any free port),
// SMOKE_DRAW=1 (draw every frame), SHOTS (picture folder).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';

export const VIEW = { width: 640, height: 360 }, PICTURE = { width: 1280, height: 720 };
// Real milliseconds. START: a page builds its whole world while it loads, and another browser may be running.
// LIMIT: the most a wait in game time may take. STALL: game time that stands still this long, with the page itself
// alive, means the game has stopped.
export const START = 180000, LIMIT = 180000, STALL = 60000;

export async function boot() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await serve(+process.env.SMOKE_PORT || 0);
  const gl = process.env.SMOKE_GPU ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: [...gl, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  // Whoever opens a page: it gets START to load.
  const context = browser.newContext.bind(browser);
  browser.newContext = async (opt) => { const c = await context(opt); c.setDefaultNavigationTimeout(START); return c; };
  return { browser, base: `http://localhost:${server.address().port}/`, close: async () => { await browser.close().catch(() => {}); server.close(); server.closeAllConnections?.(); } };
}

export const ev = (page, fn, arg) => page.evaluate(fn, arg);
export const shown = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== 'none', id);

// In the page: what tells a slow game from a stopped one.
// __stopped(): '' while game time moves, otherwise why it does not. Its clock counts only while the page itself is
// alive, so one long frame (a shader built in software) is not a stop. __stall: how long that clock may run, ms.
// __frames(step, tidy): step() once a frame until it returns something. A stopped game ends it with an error. tidy()
// runs at the end either way (let go of the keys).
function pageTools(stall) {
  if (window.__stopped) return;
  const G = __aetheris.G; let seen = G.time, still = 0, last = performance.now();
  const look = () => { const now = performance.now(); still = G.time === seen ? still + Math.min(now - last, 1000) : 0; seen = G.time; last = now; };
  setInterval(look, 250); window.__stall = stall;
  window.__stopped = () => {
    look();
    return document.getElementById('pause').classList.contains('show') ? 'the game is paused' : still > window.__stall ? `game time has stood still for ${window.__stall / 1000} s` : '';
  };
  window.__frames = (step, tidy) => new Promise((done, fail) => {
    let over = false;
    const end = (how, value) => { if (over) return; over = true; clearInterval(watch); tidy?.(); how(value); };
    const stop = () => { const why = window.__stopped(); if (why) end(fail, new Error(why)); };
    const watch = setInterval(stop, 250);
    const tick = () => {
      if (over) return;
      let r; try { r = step(); } catch (e) { return end(fail, e); }
      if (r !== undefined) end(done, r); else requestAnimationFrame(tick);
    };
    stop(); tick();
  });
}
// Poll in the page until fn answers: its answer, as plain data. what, t0: who waits, and since which game time.
const answer = async (page, what, t0, fn, arg, polling = 50) => {
  const h = await page.waitForFunction(fn, arg, { timeout: LIMIT, polling }).catch(async (e) => {
    if (e.name !== 'TimeoutError') throw e;
    const now = await page.evaluate(() => __aetheris.G.time).catch(() => NaN);
    throw new Error(`${what}: ${LIMIT / 1000} s have gone and game time has moved ${(now - t0).toFixed(1)} s`);
  });
  const v = await h.jsonValue(); await h.dispose(); return v;
};

// Waits are measured in game time: on a slow machine the game runs slower than the clock. A game that stands still
// can never get there: the wait fails at once and says why.
export const W = async (page, ms) => {
  const t0 = await page.evaluate(() => __aetheris.G.time);
  const end = await answer(page, `W(${ms})`, t0, ([t, d]) => (__aetheris.G.time - t >= d ? 'there' : window.__stopped?.()), [t0, ms / 1000]);
  if (end !== 'there') throw new Error(`W(${ms}): ${end}`);
};
// For what takes game time to come true: true once fn(arg) holds in the page, false when `secs` of game time have
// gone without it. polling: milliseconds, or 'raf' for every frame.
export const until = async (page, fn, arg, secs = 30, polling = 50) => {
  const t0 = await page.evaluate(() => __aetheris.G.time), what = `until(${String(fn).replace(/\s+/g, ' ').slice(0, 70)})`;
  const end = await answer(page, what, t0, `(() => { if ((${fn})(${JSON.stringify(arg ?? null)})) return 'yes'; if (__aetheris.G.time - ${t0} >= ${secs}) return 'no'; return window.__stopped?.(); })()`, null, polling);
  if (end !== 'yes' && end !== 'no') throw new Error(`${what}: ${end}`);
  return end === 'yes';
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

// Once the game has started: the helpers above go into the page.
export async function ready(page) {
  await page.waitForFunction(() => window.__aetheris, null, { timeout: START });
  await page.evaluate(pageTools, STALL);
  if (!process.env.SMOKE_DRAW) await page.evaluate(thinDrawing);
  return page;
}
// errors: an array the page's own errors are pushed to.
export function listen(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (/THREE\./.test(m.text()) && !/ReadPixels|KHR_parallel/.test(m.text()))) errors.push(`console.${m.type()}: ${m.text()}`); });
  return page;
}

// A picture: draw again, at full size (a phone page keeps its own), wait for two whole frames, shoot, go back.
// Sized through the browser's own protocol: the game may be in fullscreen, where Playwright cannot resize the window.
// A paused game draws no new frame, so there is no picture of it: that fails at once.
export async function picture(page, file) {
  const name = path.basename(file), stopped = await page.evaluate(() => window.__stopped?.());
  if (stopped) throw new Error(`no picture ${name}: ${stopped}`);
  const grow = page.viewportSize().width === VIEW.width, cdp = await page.context().newCDPSession(page);
  const size = (v) => cdp.send('Emulation.setDeviceMetricsOverride', { ...v, deviceScaleFactor: 1, mobile: false });
  try {
    if (grow) await size(PICTURE);
    await page.evaluate(() => { window.__draw = true; });
    // Behind the start screen the game draws nothing, so there is no frame to wait for.
    if (!process.env.SMOKE_DRAW && await page.evaluate(() => __aetheris.G.phase !== 'lobby')) {
      const [n, t0] = await page.evaluate(() => [window.__drawn, __aetheris.G.time]);
      const end = await answer(page, `no picture ${name}`, t0, (n) => (window.__drawn >= n + 2 ? 'drawn' : window.__stopped?.()), n);
      if (end !== 'drawn') throw new Error(`no picture ${name}: ${end}`);
    }
    if (grow) fs.writeFileSync(file, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    else await page.screenshot({ path: file, timeout: 60000 });
  } finally {
    await page.evaluate(() => { window.__draw = false; }).catch(() => {});
    if (grow) await size(VIEW).catch(() => {});
    await cdp.detach().catch(() => {});
  }
}
export const pictureDir = (d) => { const out = process.env.SHOTS || d; fs.mkdirSync(out, { recursive: true }); return out; };

// ---- short cuts to a place in the story, for a section that does not test the way there
export const onFoot = (page) => page.evaluate(() => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.world.takeRelic(); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(1200, 0, 0); });
export async function toHollow(page) {
  await page.click('#solo'); await W(page, 200); await onFoot(page);
  await page.evaluate(() => __aetheris.story.enterHollow()); await W(page, 300);
}
// A short cut skips the way down, and with it what the radio said on the way: none of that is left to be said or
// shown. said: beats that lie behind the player as well, so they do not come later.
export const radioQuiet = (page, said = []) => page.evaluate((said) => { const h = __aetheris.hud; for (const k of said) h.fired.add(k); h.queue.length = 0; h.radioT = 0; document.getElementById('radio').classList.remove('show'); }, said);
// Stand on maze cell (c, r), dx dz metres off its middle.
export const cell = (page, c, r, yaw = 0, dx = 0, dz = 0) => page.evaluate(([c, r, yaw, dx, dz]) => { const a = __aetheris, M = a.mazeLib; a.foot.place(M.cellX(c) + dx, 0, M.cellZ(r) + dz, yaw); }, [c, r, yaw, dx, dz]);
