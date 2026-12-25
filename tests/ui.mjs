// The start screen, the HUD and its messages, the pause screen and its settings, the keys and the touch controls.
// First what needs no page (the radio's order, the sneak switch, the fullscreen wish), then the page itself, part by
// part: a part that stops is one FAIL and the others still run.
// Run: node tests/ui.mjs   (some minutes with software rendering)   UI_ONLY=3,7: only these parts   --list: their names
// More settings (port, graphics card, browser): tests/harness.mjs. UI_LIMIT: seconds one part may take (600).
import { register } from 'node:module';
import fs from 'node:fs';
import { boot, ev, W, until, ready, listen, onFoot, toHollow, cell, VIEW } from './harness.mjs';

let bad = 0;
const check = (c, msg) => { if (!c) bad++; console.log(c ? '  ok  ' : '  FAIL', msg); return !!c; };
const parts = [], part = (name, fn, page = true) => parts.push({ n: parts.length + 1, name, fn, page });
const J = JSON.stringify;

// ================================================================== without a page
// The real hud.js and input.js, with stand-ins for the page around them.
const root = new URL('../', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: '${root}vendor/three.module.js', shortCircuit: true } : next(s, c));`)}`);
const standIn = (() => {
  const classes = () => { const set = new Set(); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle(c, on = !set.has(c)) { if (on) set.add(c); else set.delete(c); return on; } }; };
  const nodes = {}, node = (id) => (nodes[id] ||= { id, style: {}, dataset: {}, textContent: '', classList: classes(), addEventListener() {}, setAttribute() {} });
  const heard = {}, hear = (t, f) => (heard[t] ||= []).push(f), store = new Map();
  const doc = { getElementById: node, body: node('body'), documentElement: { lang: 'en' }, addEventListener: hear, querySelectorAll: () => [], hasFocus: () => true, fullscreenElement: null, pointerLockElement: null };
  return {
    node, doc,
    on() { Object.assign(globalThis, { document: doc, matchMedia: () => ({ matches: false }), addEventListener: hear, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } }); },
    off() { for (const k of ['document', 'matchMedia', 'addEventListener', 'localStorage']) delete globalThis[k]; },
    fire(type, e = {}) { for (const f of heard[type] || []) f({ code: '', target: {}, preventDefault() {}, ...e }); },
  };
})();

part('the radio: what is said when one beat follows another closely', async () => {
  const { Hud, RADIO_SCRIPT } = await import('../src/hud.js');
  const en = (key, i) => RADIO_SCRIPT[key][i][2], line = standIn.node('radio-text');
  // what the radio showed, in order, when the beats `first` and `then` come `gap` seconds apart
  const said = (first, gap, then) => {
    const hud = new Hud({ voice() {} }), shown = []; line.shownText = undefined;
    Object.defineProperty(line, 'textContent', { configurable: true, get: () => '', set: (t) => { if (t) shown.push(t); } });
    const run = (secs) => { for (let t = 0; t < secs; t += 0.1) hud.update(0.1, { speed: 0, flow: 0, boost: 0, scanCd: 0, sonicCd: 0, frost: 0, room: '', stats: '' }); };
    hud.say(first); run(gap); if (then) hud.say(then); run(60);
    return shown;
  };
  const same = (a, b) => a.length === b.length && a.every((t, i) => t === b[i]);
  let got = said('relic', 1, 'hollow');
  check(same(got, [en('relic', 0), en('hollow', 0), en('relic', 1)]), `down the hatch at once: the swing is taught first, and the question about the year is still asked (${got.length} lines)`);
  got = said('entrance', 0, 'maze');
  check(same(got, [en('entrance', 0), en('maze', 0), en('maze', 1)]), `"Stop. Listen." goes before the two rules, and both rules are said (${got.length} lines)`);
  got = said('maze', 1, 'entrance');
  check(same(got, [en('maze', 0), en('entrance', 0), en('maze', 1)]), 'a rule that was still waiting is kept behind "Stop. Listen."');
  got = said('descent', 1, 'trench');
  check(same(got, [en('descent', 0), en('trench', 0)]) && /scanner/.test(got[0]), 'any other beat drops what is waiting: at full speed the scanner is taught, then the trench speaks');
  got = said('wake', 30, 'wake');
  check(same(got, [en('wake', 0), en('wake', 1)]), 'a beat is said once');
  // a scare has the picture: nobody reads, so the voices wait
  standIn.doc.body.classList.add('hush'); got = said('stall', 0); const waited = got.length === 0;
  standIn.doc.body.classList.remove('hush');
  check(waited && said('stall', 0).length === 2, 'while a scare hides the HUD the voices wait');
  const below = [...RADIO_SCRIPT.descent, ...RADIO_SCRIPT.trench].map((l) => l[1] + ' ' + l[2]).join(' ');
  check(!/quiet|noise|silen|tyst|ljudlös/i.test(below), 'in the trench, where nothing listens yet, no voice asks for silence');
}, false);

part('the sneak switch, a look gathered during a pause, the wish for fullscreen', async () => {
  const { input, initInput, safety } = await import('../src/input.js'), { settings } = await import('../src/settings.js');
  initInput({ addEventListener() {} });
  const key = (type, code) => standIn.fire(type, { code }), tap = (code) => { key('keydown', code); key('keyup', code); };
  const crouch = () => { input.poll(); return input.crouch; };
  input.onFoot = true;
  key('keydown', 'KeyC'); const held = crouch(); key('keyup', 'KeyC');
  check(held && !crouch(), 'switch off: C sneaks while it is held');
  for (let i = 0; i < 2; i++) { tap('KeyC'); crouch(); }   // three presses so far
  settings.set('sneakToggle', true);
  check(!crouch(), 'presses made before the switch was turned on leave nothing behind');
  tap('KeyC'); const on = crouch(); tap('KeyC');
  check(on && !crouch(), 'switch on: one tap starts sneaking, the next ends it');
  tap('KeyC'); input.release(); const afterPause = crouch();
  standIn.fire('blur'); const afterBlur = crouch();
  check(afterPause && afterBlur, `it is a switch, not a held key: a pause or a lost focus leaves it on (${afterPause}, ${afterBlur})`);
  const was = crouch(); standIn.doc.body.classList.add('paused'); tap('KeyC'); standIn.doc.body.classList.remove('paused');
  check(crouch() === was, 'a C pressed on the pause screen does not flip it');
  if (!crouch()) tap('KeyC');
  tap('ShiftLeft');
  check(!crouch(), 'running wins: Shift ends it');
  tap('KeyC'); input.onFoot = false; const flying = crouch(); input.onFoot = true;
  check(!flying && !crouch(), 'in the skiff it is off, and stays off when you step out');
  let warned = 0; input.playing = true; input.onWarn = () => warned++;
  settings.set('sneakToggle', false);
  key('keydown', 'ControlLeft'); const bare = crouch(); key('keyup', 'ControlLeft');
  safety.locked = true; key('keydown', 'ControlLeft'); const locked = crouch(); key('keyup', 'ControlLeft'); safety.locked = false;
  check(!bare && warned === 1 && locked, 'Ctrl sneaks only while the browser has handed over the keyboard, and warns otherwise');
  // looks
  input.addLook(0.3, 0.1); input.poll(); const normal = input.lookX;
  input.addLook(0.3, 0.1); input.release(); input.poll();
  check(Math.abs(normal - 0.3) < 1e-9 && input.lookX === 0 && input.lookY === 0, 'a look gathered while the game stood still is dropped, not played at Go on');
  // fullscreen: left with the page in focus, it is not wanted back; taken away, it is
  let asked = 0; standIn.doc.documentElement.requestFullscreen = () => { asked++; return { then() {} }; };
  safety.wanted = true; standIn.doc.hasFocus = () => false; standIn.fire('fullscreenchange'); const kept = safety.wanted;
  safety.restore(); const again = asked;
  standIn.doc.hasFocus = () => true; standIn.fire('fullscreenchange'); safety.restore();
  check(kept && again === 1 && !safety.wanted && asked === 1, `fullscreen lost with the window: asked for again. Left on purpose: not (${J({ kept, again, wanted: safety.wanted, asked })})`);
}, false);

// ================================================================== with a page
let browser, base, contexts = [], errors = [];
// The game builds its whole world while the page loads: with another browser at work that can take over a minute.
const up = async (page) => { await page.waitForFunction(() => window.__aetheris, null, { timeout: 180000 }); return ready(page); };
const open = async (query = '', opt = {}, init, arg) => {
  const ctx = await browser.newContext({ viewport: VIEW, ...opt }); contexts.push(ctx);
  const page = listen(await ctx.newPage(), errors);
  page.on('dialog', (d) => d.accept().catch(() => {}));   // leaving during play asks first: the answer is yes
  await page.addInitScript(() => { window.__allowPause = true; });
  if (init) await page.addInitScript(init, arg);
  await page.goto(base + query, { timeout: 180000 }); return up(page);
};
const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, UPRIGHT = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const isPaused = (page) => ev(page, () => document.getElementById('pause').classList.contains('show'));
const goOn = (page) => ev(page, () => document.getElementById('resume').click());
const focusId = (page) => ev(page, () => document.activeElement?.id || document.activeElement?.tagName);
// Can it be seen: laid out, not hidden, not faded out by itself or by what it stands in.
const sees = (page, id) => ev(page, (id) => {
  const e = document.getElementById(id); if (!e) return false;
  const b = e.getBoundingClientRect(); let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentNode) o *= +getComputedStyle(n).opacity;
  return getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && o > 0.01 && b.width > 0 && b.height > 0;
}, id);
// In the maze, the scripted moments behind you and every beast blind and deaf.
const inMaze = async (page, c = 8, r = 2) => {
  await ev(page, () => { const m = __aetheris.story.maze; Object.assign(m, { entered: true, scared: true, visited: true }); m.stalkers.reset(1e9); });
  await cell(page, c, r); await W(page, 300);
};
// A warning and a lesson held up, as the game writes them.
const hold = (page, warn, lesson) => ev(page, ([warn, lesson]) => { const s = __aetheris.story; s.maze.warning = () => warn; s.maze.agrees = () => true; s.lessons = () => {}; s.teachText = lesson; s.teachT = lesson ? 999 : 0; }, [warn, lesson]);
const style = (page, id) => ev(page, (id) => { const e = document.getElementById(id), c = getComputedStyle(e); return { display: c.display, visibility: c.visibility, opacity: +c.opacity, animation: c.animationName, text: e.textContent }; }, id);

part('with less motion asked for, a toast, a warning and a lesson can still be read', async () => {
  const page = await open('', { reducedMotion: 'reduce' }); await toHollow(page); await inMaze(page);
  await hold(page, 'Hide. Stay quiet.', 'A lesson of some words.'); await ev(page, () => __aetheris.hud.toast('Checkpoint. You come back here.'));
  await W(page, 200); await page.waitForTimeout(700);   // the style sheet's own clock
  const calm = await ev(page, () => ({ body: document.body.classList.contains('calm'), set: __aetheris.settings.calm }));
  check(calm.body && calm.set, 'the system asks for less motion: the game and the style sheet follow');
  const t = await style(page, 'toast'), w = await style(page, 'warn'), p = await style(page, 'prompt');
  check(await sees(page, 'toast') && t.opacity > 0.9 && t.animation === 'toastStill', `the toast stands still and can be read (${J(t)})`);
  check(await sees(page, 'warn') && w.opacity === 1 && w.animation === 'none', `the warning appears without moving (${J(w)})`);
  check(await sees(page, 'prompt') && p.opacity > 0.9, `the lesson is there (${J(p)})`);
});

part('the Continue button', async () => {
  const M = await import('../src/maze.js'), cp = M.CHECKPOINTS.find(([, r]) => r >= 14);
  const run = { v: 1, rows: M.ROWS, chapter: 2, cp, beacons: 2, gates: 5, caught: 3, elapsed: 754 };
  const page = await open();
  check(!(await sees(page, 'continue')), 'no saved run: no Continue button');
  await ev(page, (s) => localStorage.setItem('aetheris-run', s), J({ ...run, rows: M.ROWS + 1 }));
  await page.reload({ timeout: 180000 }); await up(page);
  const old = await sees(page, 'continue');
  if (old) await page.click('#continue');
  await page.waitForTimeout(1500);
  const top = await ev(page, () => ({ chapter: __aetheris.G.chapter, stage: __aetheris.story.stage, y: Math.round(__aetheris.foot.pos.y) }));
  check(old && top.chapter === 2 && top.stage === 'swing' && top.y === 30, `a run saved in a maze that has been rebuilt since goes on from the top of the caves (${J(top)})`);
  await ev(page, (s) => localStorage.setItem('aetheris-run', s), J(run));
  await page.reload({ timeout: 180000 }); await up(page);
  const label = await page.textContent('#continue');
  check(await sees(page, 'continue') && /Continue where you were/.test(label), `a saved run: the button is there ("${label}")`);
  await page.click('#continue'); await W(page, 400);
  const at = await ev(page, () => { const a = __aetheris, L = a.mazeLib, f = a.foot; return { phase: a.G.phase, chapter: a.G.chapter, mode: a.G.mode, c: L.colOf(f.pos.x), r: L.rowOf(f.pos.z), caught: a.story.caughtCount, beacons: a.G.beacons, secs: Math.round(a.G.time - a.G.startTime), started: document.getElementById('lobby').classList.contains('hide') }; });
  check(at.started && at.phase === 'foot' && at.chapter === 2 && at.mode === 'solo' && at.c === cp[0] && at.r === cp[1] && at.caught === 3 && at.beacons === 2 && Math.abs(at.secs - 754) < 5, `a click starts the game at the checkpoint ${cp}, with the run's own numbers (${J(at)})`);
  const guest = await open('?room=ABCD', {}, (s) => localStorage.setItem('aetheris-run', s), J(run));
  check(!(await sees(guest, 'continue')) && await sees(guest, 'join'), 'who comes by an invitation is not offered the old run');
});

part('every setting does what it says, and is still there after a reload', async () => {
  const page = await open(); await toHollow(page);
  const all = () => ev(page, () => { const a = __aetheris, s = a.settings; return { calm: s.calm, captions: s.captions, sneak: s.sneakToggle, volume: s.volume, look: s.look, muted: a.hud.audio.muted, loud: a.hud.audio.volume, lang: document.documentElement.lang, body: document.body.classList.contains('calm'), ear: a.mic.sens }; });
  const caption = async () => { await ev(page, () => __aetheris.hud.caption('clicking', 'left')); return ev(page, () => { const e = document.getElementById('cap-left'); return e.classList.contains('show') ? e.textContent : ''; }); };
  const first = await all(), quiet = await caption();
  check(!first.calm && !first.captions && !first.sneak && first.volume === 1 && first.look === 1 && !first.muted && first.lang === 'en', `as the game starts: nothing chosen, full volume, English (${J(first)})`);
  await page.keyboard.press('p');
  for (const id of ['cf-calm', 'cf-captions', 'cf-sneak']) await page.click('#' + id);
  const slide = (id, v) => ev(page, ([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  await slide('cf-volume', 0.4); await slide('cf-look', 2); await slide('mic-sens', 20);
  await page.click('#cf-sound'); await page.click('#cf-lang');
  const set = await all(), words = await ev(page, () => ({ sound: document.getElementById('cf-sound').textContent, hud: document.getElementById('mute').textContent, go: document.getElementById('resume').textContent }));
  check(set.calm && set.body, 'Less shake and flashing: the game and the style sheet follow');
  check(set.volume === 0.4 && set.loud === 0.4, `Volume: the sound follows the slider (${set.loud})`);
  check(first.ear === 14 && set.ear === 20, `the microphone's Sensitivity: ${first.ear} -> ${set.ear}`);
  check(set.muted && /Ljud av/.test(words.sound) && /Ljud av/.test(words.hud), `Sound: off, and both buttons say so ("${words.sound}", "${words.hud}")`);
  check(set.lang === 'sv' && /Fortsätt/.test(words.go), `Language: Swedish ("${words.go}")`);
  await goOn(page); await W(page, 200);
  const yaw = await ev(page, () => __aetheris.foot.yaw); await ev(page, () => __aetheris.input.addLook(0.1, 0)); await W(page, 200);
  const turned = yaw - await ev(page, () => __aetheris.foot.yaw);
  check(set.look === 2 && Math.abs(turned - 0.2) < 0.01, `Look speed 2: the same move of the mouse turns you twice as far (${turned.toFixed(3)})`);
  const loud = await caption();
  check(set.captions && !quiet && /clicking/.test(loud), `Captions: nothing written as the game starts, the sound in words once chosen ("${loud}")`);
  const crouch = () => ev(page, () => __aetheris.input.crouch);
  await page.keyboard.press('c'); await W(page, 200); const tapped = await crouch();
  await ev(page, () => dispatchEvent(new Event('blur'))); const stood = await isPaused(page); await goOn(page); await W(page, 200); const still = await crouch();
  await page.keyboard.press('c'); await W(page, 200);
  check(set.sneak && tapped && stood && still && !(await crouch()), `Tap C: one tap starts sneaking, a pause leaves it on, the next tap ends it (${J({ tapped, stood, still })})`);
  await page.reload({ timeout: 180000 }); await up(page);
  const after = await all(); await page.click('#comfort-lobby');
  const shown = await ev(page, () => { const $ = (id) => document.getElementById(id); return { lent: !!document.querySelector('#comfort-slot #cf'), calm: $('cf-calm').checked, captions: $('cf-captions').checked, sneak: $('cf-sneak').checked, volume: +$('cf-volume').value, look: +$('cf-look').value, sound: $('cf-sound').textContent }; });
  check(J(after) === J(set), `after a reload every choice is still there (${J(after)})`);
  check(shown.lent && shown.calm && shown.captions && shown.sneak && shown.volume === 0.4 && shown.look === 2 && /Ljud av/.test(shown.sound), `and the settings on the start screen show them (${J(shown)})`);
});

part('the end card: its keys, and out of the keyboard\'s reach while hidden', async () => {
  const page = await open(); await toHollow(page);
  const card = () => ev(page, () => document.getElementById('endcard').classList.contains('show'));
  // in play: Menu is the last button of the HUD, and Tab from it must not land on the hidden card
  await page.waitForTimeout(1200);   // the start screen has faded out for good
  const hidden = (await style(page, 'endcard')).visibility;
  await page.focus('#pausebtn'); await page.keyboard.press('Tab'); const next = await focusId(page);
  const taken = await ev(page, () => { const b = document.getElementById('again'); b.focus(); return document.activeElement === b; });
  check(hidden === 'hidden' && next !== 'again' && !taken, `in play the keyboard cannot reach Play again (after Menu comes ${next})`);
  if (await isPaused(page)) await goOn(page);   // Tab went on out of the page, and a window that loses the keyboard pauses
  await ev(page, () => document.activeElement?.blur());
  await page.keyboard.down('Enter');   // held since before the card came
  await ev(page, () => { __aetheris.G.won = true; document.getElementById('endcard').classList.add('show'); });
  await page.keyboard.down('Enter'); const repeat = await card(); await page.keyboard.up('Enter');
  await page.keyboard.press('Space'); const space = await card();
  await page.keyboard.press('Enter'); const enter = await card();
  check(repeat && space && !enter, `a key that was already held and the space bar leave the card, Enter closes it (${J({ repeat, space, enter })})`);
  await ev(page, () => document.getElementById('endcard').classList.add('show'));
  await page.keyboard.press('Escape'); const esc = await card();
  check(!esc && !(await isPaused(page)), 'Esc closes it too, and does not pause on the way');
  await ev(page, () => { window.__old = true; document.getElementById('endcard').classList.add('show'); });
  await page.focus('#again'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__aetheris && !window.__old, null, { timeout: 180000 }); await ready(page);
  check(await ev(page, () => __aetheris.G.phase === 'lobby' && !document.getElementById('endcard').classList.contains('show')), 'Enter on Play again starts over at the start screen');
});

part('P and Enter go on after a setting was used', async () => {
  const page = await open(); await toHollow(page);
  const use = async (how, key) => { await page.keyboard.press('p'); const was = await isPaused(page); await how(); await page.keyboard.press(key); const now = await isPaused(page); if (now) await goOn(page); return was && !now; };
  check(await use(() => page.click('#cf-calm'), 'p'), 'a box ticked with the mouse, then P: the game goes on');
  const lit = await ev(page, () => __aetheris.foot.torchOn); await page.keyboard.press('f'); await W(page, 150);
  check(await ev(page, () => !document.getElementById('pause').contains(document.activeElement)) && lit !== await ev(page, () => __aetheris.foot.torchOn), 'and the keys are the game\'s again: F turns the torch');
  check(await use(() => page.click('#cf-captions'), 'Enter'), 'a box ticked with the mouse, then Enter: the game goes on');
  check(await use(() => page.focus('#cf-volume'), 'Enter'), 'on a slider, Enter goes on');
  check(await use(() => page.focus('#cf-look'), 'p'), 'on a slider, P goes on');
  const muted = () => ev(page, () => __aetheris.hud.audio.muted);
  check(await use(() => page.click('#cf-sound'), 'Enter') && await muted(), 'a button pressed with the mouse, then Enter: the game goes on and the button is not pressed again');
  // Tab has put the keyboard on a button: Enter is that button's
  await page.keyboard.press('p');
  for (let i = 0; i < 12 && await focusId(page) !== 'cf-sound'; i++) await page.keyboard.press('Tab');
  const ring = await ev(page, () => document.activeElement.id === 'cf-sound' && document.activeElement.matches(':focus-visible'));
  await page.keyboard.press('Enter'); const kept = await isPaused(page), sound = !(await muted());
  await page.keyboard.press('p');
  check(ring && kept && sound && !(await isPaused(page)), `Tab to Sound and Enter presses it; P still goes on from there (${J({ ring, kept, sound })})`);
  await page.keyboard.press('p'); await page.keyboard.press('f'); const f = await isPaused(page); await goOn(page);
  check(f, 'no other key goes on');
});

part('the microphone panel gives the keyboard back to Go on', async () => {
  const page = await open(); await toHollow(page);
  await page.click('#mic'); await page.waitForSelector('#micpanel.show', { timeout: 10000 });
  const stopped = await isPaused(page);
  await page.click('#mic-done');
  const at = await focusId(page); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const r = await ev(page, () => ({ panel: document.getElementById('micpanel').classList.contains('show'), paused: document.getElementById('pause').classList.contains('show') }));
  check(stopped && at === 'resume' && !r.panel && !r.paused, `opened from the HUD and closed: the keyboard is on Go on, and Enter goes on (${J({ stopped, at, ...r })})`);
});

part('paused: the HUD is out of sight and out of reach, with or without :has()', async () => {
  const page = await open(); await toHollow(page);
  const line = () => ev(page, () => getComputedStyle(document.querySelector('#pause .inroom')).display);
  await page.keyboard.press('p');
  const solo = { hud: await style(page, 'hud'), body: await ev(page, () => document.body.classList.contains('paused')), line: await line() };
  await page.keyboard.press('Shift+Tab'); const back = await focusId(page);
  check(solo.body && solo.hud.opacity === 0 && solo.hud.visibility === 'hidden' && !['mute', 'mic', 'pausebtn'].includes(back), `the HUD is hidden and Shift+Tab from Go on does not land on its buttons (${J(solo.hud)}, focus on ${back})`);
  await goOn(page); await W(page, 200);
  check(!(await ev(page, () => document.body.classList.contains('paused'))) && (await style(page, 'hud')).visibility === 'visible', 'and back when the game goes on');
  await ev(page, () => { const n = __aetheris.net; n.room = 'TEST'; }); await W(page, 200);
  await page.keyboard.press('p'); const room = { text: await page.textContent('#room'), line: await line() };
  await ev(page, () => { __aetheris.net.room = null; }); await goOn(page); await W(page, 200);
  check(solo.line === 'none' && /TEST/.test(room.text) && room.line === 'block', `the line about friends shows only in a room (solo ${solo.line}, in a room ${room.line})`);
  check(!/:has\(/.test(fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8')), 'the style sheet does not lean on :has(), which older browsers lack');
});

part('the controls follow the last input used', async () => {
  const page = await open(); await toHollow(page);
  const mode = () => ev(page, () => ({ cls: document.body.classList.contains('touch'), texts: __aetheris.story.mobile && __aetheris.story.maze.mobile, sneak: __aetheris.input.touch.crouch }));
  const finger = (id, x, y) => ev(page, ([id, x, y]) => { const e = id ? document.getElementById(id) : document.elementFromPoint(x, y); for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, bubbles: true, cancelable: true })); }, [id, x, y]);
  const menu = () => ev(page, () => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return !e.defaultPrevented; });
  let m = await mode();
  check(!m.cls && !m.texts && !(await sees(page, 'tb-torch')), 'a computer starts with the keys and the mouse');
  await finger('game', 200, 150); await W(page, 200); m = await mode();
  const label = await page.textContent('#tb-torch');
  check(m.cls && m.texts && await sees(page, 'tb-torch') && /Torch/.test(label) && !(await menu()), `a touch brings the buttons and the touch texts ("${label}")`);
  await finger('tb-sneak', 0, 0); const latched = (await mode()).sneak;
  await page.keyboard.press('w'); await W(page, 200); m = await mode();
  check(!m.cls && !m.texts && !(await sees(page, 'tb-torch')) && await sees(page, 'mute') && await menu(), `a key press brings back the keys, their texts, Sound in the corner and the right-click menu (${J(m)})`);
  check(latched && !m.sneak, 'a Sneak left on goes with its button');
  await finger('game', 200, 150); await W(page, 100);
  const again = (await mode()).cls;
  await ev(page, () => __pause(true)); const keys = { list: await sees(page, 'keys'), sneak: await sees(page, 'cf-sneakrow') }; await goOn(page);
  check(again && keys.list && keys.sneak, `the next touch brings the buttons back; the key list and the sneak switch stay on the pause screen of a computer (${J(keys)})`);
  await page.mouse.click(200, 150); await W(page, 300);   // the click takes the mouse, if Go on has not already
  const locked = await ev(page, () => !!document.pointerLockElement);
  await finger('game', 200, 150); await W(page, 100); const before = (await mode()).cls;
  await page.mouse.move(260, 170); await W(page, 100); m = await mode();
  check(locked && before && !m.cls && !m.texts, `a move of the captured mouse does the same as a key (${J({ locked, before, after: m.cls })})`);
  // a name typed on the start screen is not playing with keys
  const lobby = await open('?touch', PHONE);
  await lobby.tap('#name'); await lobby.keyboard.type('Ada'); const typed = await ev(lobby, () => document.body.classList.contains('touch') && document.getElementById('name').value);
  check(typed === 'Ada', 'a phone keeps its buttons while a name is typed');
});

part('fullscreen: left on purpose it stays left, and the pause screen has a button for it', async () => {
  const page = await open(); await toHollow(page);
  const full = () => ev(page, () => !!document.fullscreenElement);
  if (!(await full())) { console.log('  skipped: this browser gives no fullscreen'); return; }
  const leave = async () => { await ev(page, () => document.exitFullscreen()); await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 10000 }); await page.waitForTimeout(100); };
  await leave(); const stopped = await isPaused(page);
  await page.keyboard.press('p'); await page.waitForTimeout(400); const afterGo = await full();
  await page.mouse.click(200, 150); await W(page, 200); await page.waitForTimeout(400); const afterClick = await full(), mouse = await ev(page, () => !!document.pointerLockElement);
  check(stopped && !afterGo && !afterClick && mouse, `left with the page in focus: Go on and the click that takes the mouse leave the game in its window (${J({ stopped, afterGo, afterClick, mouse })})`);
  await page.keyboard.press('p');
  const off = await page.textContent('#cf-full'), note = await page.textContent('#cf-fullnote'), noted = await sees(page, 'cf-fullnote');
  await page.click('#cf-full'); await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 10000 }).catch(() => {});
  const on = await page.textContent('#cf-full'), held = await isPaused(page);
  check(/Fullscreen off/.test(off) && noted && /Ctrl\+W/.test(note) && await full() && /Fullscreen on/.test(on) && held, `the button asks for it again and says what it is for ("${off}" -> "${on}", "${note}")`);
  await page.keyboard.press('p'); await page.waitForTimeout(300);
  check(await full() && !(await isPaused(page)), 'and the game goes on in fullscreen');
  // taken away with the window (no focus): wanted back at Go on
  await ev(page, () => { document.hasFocus = () => false; }); await leave(); await ev(page, () => { delete document.hasFocus; });
  await page.keyboard.press('p'); await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 10000 }).catch(() => {});
  check(await full(), 'fullscreen that went with the window comes back at Go on');
  await page.keyboard.press('p'); await page.click('#cf-full'); await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 10000 }).catch(() => {});
  await page.keyboard.press('p'); await page.waitForTimeout(400);
  check(!(await full()) && !(await isPaused(page)), 'the same button leaves it, for good');
  const start = await open(); await start.click('#comfort-lobby');
  check(!(await sees(start, 'cf-full')), 'the start screen\'s settings have no such button: the game goes into fullscreen by itself');
});

part('a phone: the stick at rest, a throw the system takes away, a look during a pause, no Board under the city', async () => {
  const m = await open('?touch', PHONE), cdp = await m.context().newCDPSession(m);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
  const mid = async (id) => { const b = await m.locator('#' + id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await m.tap('#solo'); await W(m, 200); await onFoot(m); await W(m, 200);
  const above = await sees(m, 'tb-exit');
  await ev(m, () => __aetheris.story.enterHollow()); await W(m, 300); const swing = await sees(m, 'tb-exit');
  await ev(m, () => { const a = __aetheris; a.foot.place(1200, 0, a.mazeLib.CLIMB_Z - 26, 0); }); await W(m, 300);
  const climb = { stage: await ev(m, () => __aetheris.story.stage), board: await sees(m, 'tb-exit') };
  check(above && !swing && climb.stage === 'climb' && !climb.board, `Board shows by the skiff, not in the swing cave nor in the climb (${J({ above, swing, ...climb })})`);
  await inMaze(m);
  // the stick: 58 px is a full push
  const walk = async (px) => { await finger('touchStart', 150, 250); await finger('touchMove', 150, 250 - px); await W(m, 700); const r = await ev(m, () => { const a = __aetheris, f = a.foot; return { stick: +a.input.touch.y.toFixed(2), sound: f.sound, speed: +Math.hypot(f.vel.x, f.vel.z).toFixed(2) }; }); await finger('touchEnd'); await W(m, 300); return r; };
  const rest = await walk(9), push = await walk(14);
  await m.tap('#tb-sneak'); const creep = await walk(14); await m.tap('#tb-sneak');
  check(rest.stick === 0 && rest.sound === 'still' && rest.speed === 0, `a thumb resting 9 px off its spot is no step (${J(rest)})`);
  check(push.sound === 'sneak' && push.speed > 0.35 && creep.sound === 'sneak' && creep.speed > 0.35, `the slowest real push is heard as a sneak, walking and sneaking: no silent creep (${J(push)}, ${J(creep)})`);
  // a stone being aimed when the system takes the finger away
  await ev(m, () => { __aetheris.story.maze.stones.carried = 1; }); await W(m, 300);
  const [tx, ty] = await mid('tb-throw');
  await finger('touchStart', tx, ty); await W(m, 300); const aimed = await ev(m, () => __aetheris.story.maze.aiming);
  await finger('touchCancel'); await W(m, 400);
  const stone = await ev(m, () => { const s = __aetheris.story.maze; return { carried: s.stones.carried, flying: s.stones.flying.length, aiming: s.aiming, held: __aetheris.input.touch.throw }; });
  check(aimed && stone.carried === 1 && stone.flying === 0 && !stone.aiming && !stone.held, `a touch on Throw that the system cancels drops the aim and keeps the stone (${J(stone)})`);
  // a finger on the look side moves while the game is paused
  await finger('touchStart', 500, 120); await W(m, 100); const yaw = await ev(m, () => __aetheris.foot.yaw);
  await ev(m, () => __pause(true)); await finger('touchMove', 400, 120); await finger('touchMove', 300, 120);
  await m.waitForTimeout(300);   // both moves have reached the page
  await goOn(m); await W(m, 200); await finger('touchEnd'); await W(m, 100);
  const jumped = Math.abs(await ev(m, () => __aetheris.foot.yaw) - yaw);
  check(jumped < 0.001, `a look made during the pause is not played at Go on (the view turned ${jumped.toFixed(3)})`);
  // captions: the row gives its place back (the beasts are left out, or their own sounds would be written meanwhile)
  await ev(m, () => { const a = __aetheris; for (const e of a.story.maze.stalkers.list) e.off = true; a.settings.set('captions', true); a.hud.caption('clicking', 'left'); });
  const row = (await style(m, 'caps')).display; await W(m, 2400);
  check(row !== 'none' && (await style(m, 'caps')).display === 'none', `the caption row is there while a sound is written and gone after (${row})`);
  await ev(m, () => __pause(true));
  const menu = { keys: await sees(m, 'keys'), sneak: await sees(m, 'cf-sneakrow'), note: await sees(m, 'cf-fullnote'), buttons: await sees(m, 'tb-torch'), full: await sees(m, 'cf-full') };
  check(!menu.keys && !menu.sneak && !menu.note && !menu.buttons, `the pause screen of a phone has no key list, no sneak switch and no word about Ctrl+W (${J(menu)})`);
});

part('the start screen: a new language while a room is being joined, Enter held in the code field', async () => {
  // PeerJS is played by a stand-in that never answers, so the join stays open
  const ctx = await browser.newContext({ viewport: VIEW }); contexts.push(ctx);
  const page = listen(await ctx.newPage(), errors);
  await page.route('**/peerjs.min.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => { window.Peer = function () { return { on() { return this; }, destroy() {}, disconnect() {}, reconnect() {}, connect() { return { on() { return this; }, close() {} }; } }; }; });
  await page.goto(base, { timeout: 180000 }); await up(page);
  const state = () => ev(page, () => ({ join: document.getElementById('join').textContent, locked: document.getElementById('solo').disabled, room: __aetheris.net.room }));
  const free = () => page.waitForFunction(() => !document.getElementById('solo').disabled, null, { timeout: 10000 }).catch(() => {});
  await page.fill('#code', 'ABCD'); await page.click('#join'); const en = await state();
  await page.click('#langbtn'); const sv = await state();
  check(en.locked && /Cancel/.test(en.join) && sv.locked && /Avbryt/.test(sv.join), `a new language while waiting: the button still says that it cancels ("${en.join}" -> "${sv.join}")`);
  await page.waitForTimeout(800); await page.click('#join'); await free();
  const end = await state();
  check(!end.locked && /Gå med/.test(end.join) && !end.room && await ev(page, () => __aetheris.G.phase) === 'lobby', `and it does cancel: back at the start, the button has its own word again ("${end.join}")`);
  await page.focus('#code');
  await page.keyboard.down('Enter'); await page.waitForTimeout(900); const first = await state();
  await page.keyboard.down('Enter'); await page.waitForTimeout(300); const held = await state(); await page.keyboard.up('Enter');
  check(first.locked && /Avbryt/.test(first.join) && held.locked && /Avbryt/.test(held.join) && held.room === 'ABCD', `Enter held down in the code field joins once and does not cancel again (${J(held)})`);
});

// Where things stand: [left, top, right, bottom] of everything in view. Of a line of words, the words themselves
// (a centred line is narrower than its box); of a button or a mark, its box.
const WORDS_OF = ['warn', 'prompt', 'toast', 'cap-left', 'cap-right', 'objective', 'stats'];
const BOXES_OF = ['radio', 'threat', 'pausebtn', 'mute', 'mic', 'tb-torch', 'tb-scan', 'tb-sneak', 'tb-rope', 'tb-drift', 'tb-boost', 'tb-exit', 'tb-throw', 'tb-pick', 'tb-sonic'];
const boxes = (page, words = WORDS_OF, plain = BOXES_OF) => ev(page, ([words, plain]) => {
  const out = {};
  for (const id of [...words, ...plain]) {
    const e = document.getElementById(id); if (!e) continue;
    let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentNode) o *= +getComputedStyle(n).opacity;
    if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden' || o < 0.3) continue;
    const r = document.createRange(); r.selectNodeContents(e);
    const b = words.includes(id) ? r.getBoundingClientRect() : e.getBoundingClientRect();
    if (b.width > 0 && b.height > 0) out[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)];
  }
  return out;
}, [words, plain]);
const clashes = (b) => { const ids = Object.keys(b), hit = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const p = b[ids[i]], q = b[ids[j]]; if (Math.min(p[2], q[2]) - Math.max(p[0], q[0]) > 1 && Math.min(p[3], q[3]) - Math.max(p[1], q[1]) > 1) hit.push(`${ids[i]}/${ids[j]}`); } return hit; };
const WORDS = {
  en: { toast: 'You came too close. Stand still when one is near.', warn: 'It follows your voice. Get clear, then not a sound.', lesson: '<b>Shift</b> runs faster than any of them. Get clear, then stand still: it stops and sniffs.', touch: 'Hold <b>Run</b> and get clear. Then stand still: it stops and sniffs.' },
  sv: { toast: 'Du kom för nära. Stå still när någon av dem är intill dig.', warn: 'Den följer dina steg. Spring undan, stå sedan blickstilla.', lesson: '<b>Skift</b> springer, snabbare än alla här. Kom undan och stå sedan still: då stannar den och vädrar.', touch: 'Håll <b>Spring</b> och kom undan. Stå sedan still: då stannar den och vädrar.' },
};
// Everything that can be on the screen at once in the maze: the longest warning, a lesson, a voice, a toast, captions.
const crowd = async (page, lang, touch) => {
  const T = WORDS[lang];
  await hold(page, T.warn, touch ? T.touch : T.lesson);
  await ev(page, (toast) => { const a = __aetheris; a.settings.set('captions', true); a.hud.queue.length = 0; a.hud.radioT = 0; a.hud.radio('LAMPLIGHTER', 'Ljus syns. Ljud hörs. Kasta en sten, så går de dit i stället.', 'Light is seen. Noise is heard. A stone can talk for you.'); a.hud.toast(toast); a.hud.caption('clicking fast', 'left'); a.hud.caption('wet breathing', 'right'); }, T.toast);
  await W(page, 400); await page.waitForTimeout(600);
  return boxes(page);
};

part('the messages on a computer: none on another, and the lesson steps aside for a warning', async () => {
  for (const lang of ['en', 'sv']) {
    const page = await open('', { viewport: { width: 1280, height: 720 } }, (l) => localStorage.setItem('games-lang', l), lang);
    await toHollow(page); await inMaze(page, 10, 24);
    await hold(page, '', WORDS[lang].lesson); await W(page, 300); await page.waitForTimeout(500);
    const alone = (await boxes(page)).prompt;
    const b = await crowd(page, lang, false), hit = clashes(b), out = Object.entries(b).filter(([, r]) => r[0] < 0 || r[1] < 0 || r[2] > 1280 || r[3] > 720).map(([id]) => id);
    check(Object.keys(b).length >= 9 && !hit.length && !out.length, `${lang}: warning, lesson, voice, toast and captions at once: none lies on another or off the screen (${hit.join(' ') || 'no clash'}${out.length ? ', off: ' + out : ''})`);
    check(alone && Math.abs((alone[0] + alone[2]) / 2 - 640) < 20 && b.prompt && b.prompt[2] < 1280 * 0.4 && b.warn[1] < 720 * 0.08, `${lang}: alone the lesson stands in the middle; with a warning up it stands at the left, clear of what is ahead (${alone} -> ${b.prompt})`);
  }
});

part('the messages on a phone, lying down and upright', async () => {
  const SMALL = { ...PHONE, viewport: { width: 667, height: 375 } };   // there the longest warning takes two lines
  for (const [name, opt, W0, H0, langs] of [['lying down', PHONE, 844, 390, ['en', 'sv']], ['upright', UPRIGHT, 390, 844, ['en', 'sv']], ['a small phone lying down', SMALL, 667, 375, ['sv']]]) for (const lang of langs) {
    const page = await open('?touch', opt, (l) => localStorage.setItem('games-lang', l), lang);
    await page.tap('#solo'); await W(page, 200); await onFoot(page); await ev(page, () => __aetheris.story.enterHollow()); await W(page, 300); await inMaze(page, 10, 24);
    // "Turn the phone sideways" has been read, and the voice that greets you under the city has finished
    await ev(page, () => { __aetheris.hud.queue.length = 0; for (const id of ['toast', 'radio']) document.getElementById(id).classList.remove('show'); });
    await ev(page, ([t]) => { const s = __aetheris.story; s.lessons = () => {}; s.teachText = t; s.teachT = 999; }, [WORDS[lang].touch]); await W(page, 300); await page.waitForTimeout(500);
    const low = (await boxes(page)).prompt;
    // one of them comes to smell a still, dark player: the game's own warning
    await ev(page, () => { const a = __aetheris, st = a.story.maze.stalkers, e = st.list.find((e) => e.id === 'B2'); st.reset(0); for (const o of st.list) o.off = o !== e; a.foot.torchOn = false; e.pos.set(a.foot.pos.x - 2.8, 0, a.foot.pos.z); });
    await page.waitForFunction(() => __aetheris.story.maze.stalkers.closest && document.getElementById('warn').classList.contains('show'), null, { timeout: 30000, polling: 100 }); await page.waitForTimeout(500);
    const near = await boxes(page), said = await page.textContent('#warn');
    check(low && low[1] > H0 / 2 && !near.prompt, `${name}, ${lang}: the lesson is low, by the thumbs; with one of them at your face ("${said}") there is none (${low} -> ${near.prompt})`);
    if (W0 > H0) check(near.warn[3] <= 54 && near.warn[0] > W0 * 0.4 && near.warn[2] < near.pausebtn[0] && near.threat[0] > W0 * 0.8, `${name}, ${lang}: the warning has the top row, between the objective and the pause button, and the eye is at the side (${near.warn})`);
    await ev(page, () => __aetheris.story.maze.stalkers.reset(1e9));
    const b = await crowd(page, lang, true), hit = clashes(b), out = Object.entries(b).filter(([, r]) => r[0] < 0 || r[1] < 0 || r[2] > W0 || r[3] > H0).map(([id]) => id);
    check(Object.keys(b).length >= 12 && !hit.length && !out.length, `${name}, ${lang}: warning, lesson, voice, toast and captions at once: none lies on another, on a button or off the screen (${hit.join(' ') || 'no clash'}${out.length ? ', off: ' + out : ''})`);
  }
});

part('no line begins with the stop or the colon after a key', async () => {
  const page = await open(); await toHollow(page); await inMaze(page);
  const bad = await ev(page, () => {
    const e = document.getElementById('prompt'), found = []; e.style.right = 'auto'; e.style.left = '20px';
    for (let w = 160; w < 620; w += 3) {
      e.style.width = w + 'px'; e.innerHTML = 'Get clear with <b>Shift</b>, then hold <b>C</b>: it stops. Tap <b>Sneak</b>. Then <b>right mouse button</b>: it sniffs.';
      for (const b of e.querySelectorAll('b')) { const r = document.createRange(), t = b.nextSibling; r.setStart(t, 0); r.setEnd(t, 1); if (r.getBoundingClientRect().top > b.getBoundingClientRect().bottom - 4) found.push(`${w}: ${b.textContent}`); }
    }
    return found;
  });
  check(!bad.length, `at 154 widths no line starts with a mark that belongs to the line before (${bad.length} did: ${bad.slice(0, 4).join(', ')})`);
});

part('the ring round a hook is only drawn round a hook in the picture', async () => {
  const page = await open(); await page.click('#solo'); await W(page, 200);
  await ev(page, () => { const a = __aetheris; [0, 1, 2].forEach(a.flipSwitch); a.skiff.occupied = false; a.G.phase = 'foot'; a.G.cam = 'foot'; a.foot.enter(0, -900, 0); });
  const look = (d, pitch) => ev(page, ([d, pitch]) => { const a = __aetheris, h = a.world.anchors[3], z = h.z + d; a.foot.place(h.x, a.world.terrainHeight(h.x, z), z, 0); a.foot.pitch = pitch; }, [d, pitch]);
  const ring = async () => { await W(page, 300); return ev(page, () => { const e = document.getElementById('reticle'), v = __aetheris.foot.aim?.clone().project(__aetheris.camera); return { shown: getComputedStyle(e).display !== 'none', off: e.classList.contains('off'), y: v && +v.y.toFixed(2) }; }); };
  await look(18, 0); const over = await ring(); await look(18, 0.7); const up = await ring();
  check(over.shown && over.off && over.y > 0.9 && up.shown && !up.off && up.y < 0.9, `a hook over the picture: an arrow at the edge; looked up at: the ring (${J(over)} -> ${J(up)})`);
  await ev(page, () => { const a = __aetheris, b = a.world.hiddens[0].mesh.position; a.foot.place(b.x, a.world.terrainHeight(b.x, b.z + 16), b.z + 16, 0); }); await W(page, 400);
  const fissure = { ...(await ring()), prompt: await page.textContent('#prompt') };
  check(/fissure/.test(fissure.prompt) && (!fissure.shown || !fissure.off), `at the fissure nothing hangs at the edge, and its own line stands (${J(fissure)})`);
});

for (const calm of [false, true]) part(`the ending${calm ? ', with less motion' : ''}: the skiff stops, the Core Anchor is in view when the card comes, and then you fly on`, async () => {
  const page = await open('', calm ? { reducedMotion: 'reduce' } : {}); await toHollow(page);
  await ev(page, () => { const a = __aetheris, g = a.story.finale.goal; a.story.enterSky(); a.story.boarded(); a.G.phase = 'drive'; a.G.cam = 'chase'; a.skiff.occupied = true; a.foot.leave(); a.skiff.pos.set(g.x, g.y - 6, g.z - 60); a.skiff.alt = g.y - 6; a.skiff.yaw = Math.PI; a.skiff.power = 1; a.skiff.vel.set(0, 0, 50); a.hud.queue.length = 0; a.hud.radioT = 0; });
  await page.keyboard.down('w'); await until(page, () => __aetheris.G.won, null, 10, 'raf');   // the key stays down: the ending flies the skiff
  const now = () => ev(page, () => { const a = __aetheris, g = a.story.finale.goal, v = g.clone().project(a.camera); return { x: +v.x.toFixed(2), y: +v.y.toFixed(2), ahead: v.z < 1, kmh: Math.round(a.skiff.speed * 3.6), off: Math.round(a.skiff.pos.distanceTo(g)), card: document.getElementById('endcard').classList.contains('show') }; });
  const near = await ev(page, () => { const a = __aetheris, g = a.story.finale.goal, t0 = a.G.time; let least = 99, seen = 0, jumps = 0; const last = a.camera.quaternion.clone(); return __frames(() => { least = Math.min(least, a.skiff.pos.distanceTo(g)); if (last.angleTo(a.camera.quaternion) > 0.5) jumps++; last.copy(a.camera.quaternion); const v = g.clone().project(a.camera); if (!seen && v.z < 1 && Math.abs(v.x) < 0.6 && Math.abs(v.y) < 0.6) seen = a.G.time - t0; if (a.G.time - t0 > 6) return { least: +least.toFixed(1), seen: +seen.toFixed(1), jumps }; }); });
  const stopped = await now(), t0 = await ev(page, () => __aetheris.G.time);
  await until(page, () => document.getElementById('endcard').classList.contains('show'), null, 45); const secs = 6 + await ev(page, (t) => __aetheris.G.time - t, t0), card = await now();
  const inPicture = (s) => s.ahead && Math.abs(s.x) < 0.5 && Math.abs(s.y) < 0.5;
  check(stopped.kmh < 4 && near.least > 9, `the skiff has stopped before the anchor, never inside it (${J(stopped)}, nearest ${near.least} m)`);
  check(inPicture(stopped) && inPicture(card) && (calm ? near.seen < 0.2 && near.jumps <= 1 : near.jumps === 0), `the anchor is in the picture (${calm ? 'one cut' : 'a turn'}: after ${near.seen} s, ${near.jumps} jumps) and still when the card comes (${J(card)})`);
  check(secs >= 36 && secs < 46, `the card comes on time (${secs.toFixed(1)} s)`);
  await page.keyboard.up('w'); await W(page, 900); await page.keyboard.press('Enter'); await W(page, 300);
  await page.keyboard.down('a'); await W(page, 700); await page.keyboard.up('a'); await page.keyboard.down('w'); await W(page, 2000); await page.keyboard.up('w');
  const free = await now(), won = await ev(page, () => __aetheris.story.ending);
  check(!free.card && won === null && free.kmh > 40, `the card closed, the skiff answers the keys again (${J(free)})`);
});

part('after a catch the room can be made out as soon as the black has lifted', async () => {
  const page = await open('', { viewport: { width: 640, height: 360 } }); await toHollow(page); await inMaze(page, 8, 24);
  await ev(page, () => { const a = __aetheris, m = a.story.maze, e = m.stalkers.list.find((e) => e.id === 'W1'); a.foot.torchOn = true; a.story.caught(e); });
  await until(page, () => !!__aetheris.story.fade, null, 6, 'raf'); await until(page, () => !__aetheris.story.fade, null, 6, 'raf');
  const at = await ev(page, () => ({ adapt: __aetheris.foot.adapt, prompt: document.getElementById('prompt').classList.contains('show'), toast: document.getElementById('toast').textContent }));
  check(at.adapt === 1 && !at.prompt && /saw your light|heard you|too close/.test(at.toast), `the eye is used to the dark, and the verdict stands alone (${J(at)})`);
});

// ================================================================== run them
if (process.argv.includes('--list')) { console.log(parts.map((p) => `${p.n} ${p.name}`).join('\n')); process.exit(0); }
const only = (process.env.UI_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean), todo = parts.filter((p) => !only.length || only.includes(String(p.n)));
const limit = (+process.env.UI_LIMIT || 600) * 1000;
const run = async (p) => {
  console.log(`== ${p.n}. ${p.name}`); errors = []; contexts = [];
  let timer; const mine = errors, work = p.fn(); work.catch(() => {});   // after the limit nobody waits for it any more
  try { await Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`took more than ${limit / 1000} s`)), limit); })]); }
  catch (e) { check(false, `stopped: ${String(e.message || e).split('\n')[0]}`); }
  clearTimeout(timer);
  for (const c of contexts) await c.close().catch(() => {});
  if (mine.length) check(false, `the page reported: ${[...new Set(mine)].slice(0, 3).join(' | ').slice(0, 400)}`);
};
standIn.on();
for (const p of todo.filter((p) => !p.page)) await run(p);
standIn.off();
if (todo.some((p) => p.page)) {
  let env;
  try { env = await boot(); } catch (e) { check(false, `no browser: ${String(e.message).split('\n')[0]}`); }
  if (env) {
    browser = env.browser; base = env.base;
    try { for (const p of todo.filter((p) => p.page)) await run(p); } finally { await env.close(); }
  }
}
console.log(bad ? `\n${bad} problems.` : '\nThe screens, the keys and the touch controls do what they say.');
process.exit(bad ? 1 : 0);
