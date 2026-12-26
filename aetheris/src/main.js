// AETHERIS: THE CHRONO-DRIFT — Game 1 vertical slice bootstrap + game loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld, centerX, STALL_Z, FISSURE_Z } from './world.js';
import { Story, loadRun, continueRun, saveRun } from './story.js';
import * as mazeLib from './maze.js';
import { TUNE } from './tuning.js';
import { Skiff, SKIFF_COLORS } from './vehicle.js';
import { OnFoot } from './playerOnFoot.js';
import { Tools, ShockwaveShader } from './tools.js';
import { GameAudio } from './audio.js';
import { Net, makeRoomCode, cleanCode } from './network.js';
import { RemotePlayers } from './remotePlayers.js';
import { input, initInput, safety } from './input.js';
import { initTouchControls, isTouchDevice } from './touchControls.js';
import { Hud } from './hud.js';
import { settings } from './settings.js';
import { clamp, damp, lerp, sstep } from './util.js';
import { tr, applyLang, setLang, getLang } from './i18n.js';
import { SootShader, grainTexture, LOOK, setFlameScale } from './look.js';
import { paintTitlePlate, setupLobby } from './menu.js';
import { initComfort } from './comfort.js';
import { Mic, initMicUI } from './mic.js';
import { ScenePass } from './scenePass.js';
import { Quality, ladder } from './quality.js';
import { warmup } from './warmup.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const mobile = isTouchDevice();
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ renderer
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { window.aetherisFail?.('This game needs WebGL, and your browser could not start it. Turn on hardware acceleration or try another browser.'); throw e; }
const fullRatio = Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5);   // edges are smoothed in ScenePass, not on the canvas
renderer.setPixelRatio(fullRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;   // art.md: matte pigment, no filmic glow
renderer.toneMappingExposure = 1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 4000);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = createWorld(scene, { mobile });

// Image-based lighting from our own sky, so metal + the Mirror Flats reflect it.
{
  const pm = new THREE.PMREMGenerator(renderer), env = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), world.sky.skyMat);
  env.add(dome);
  scene.environment = pm.fromScene(env, 0, 0.1, 100).texture;
  pm.dispose();
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
composer.setPixelRatio(fullRatio);
const levels = ladder(fullRatio, mobile), scenePass = new ScenePass(scene, camera, levels[0].samples);
composer.addPass(scenePass);
// No bloom (art.md): only fire and daylight are bright. The soot pass grades and draws the tunnel.
const shockPass = new ShaderPass(ShockwaveShader);
composer.addPass(scenePass.feeds(shockPass));
composer.addPass(scenePass.feeds(new OutputPass()));
const soot = new ShaderPass(SootShader);
soot.uniforms.tGrain.value = grainTexture();
composer.addPass(soot);
const S = soot.uniforms;
S.uBlur.value = levels[0].blur;
let redraw = true;   // a standing picture (paused, or the start screen) must be drawn again

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  shockPass.uniforms.uAspect.value = w / h;
  S.uAspect.value = w / h; S.uRes.value.set(w, h); redraw = true;
}
addEventListener('resize', resize); resize();
// Slow machine: less smoothing, less blur, fewer pixels (quality.js). Off in automated browsers; tests set a level by hand.
const quality = new Quality(levels, (q) => {
  scenePass.samples = q.samples; S.uBlur.value = q.blur; world.shadowEvery = q.samples ? 1 : 2;
  // A canvas that changes size is wiped, and a step comes after the frame is drawn: draw it again, or the page shows through.
  if (q.ratio !== renderer.getPixelRatio()) { renderer.setPixelRatio(q.ratio); composer.setPixelRatio(q.ratio); composer.render(0); }
  redraw = true;
}, !navigator.webdriver);
// Upright phones: the angle is set by the width, or everything beside you is off the screen.
const wide = (fov) => (camera.aspect < 1 ? Math.max(fov, 2 * Math.atan(Math.tan(19.5 * Math.PI / 180) / camera.aspect) * 180 / Math.PI) : fov);

// ------------------------------------------------------------------ game objects
const audio = new GameAudio();
const hud = new Hud(audio);
// The optional microphone (off until the player turns it on in its panel). Opening the panel in play pauses (solo).
const mic = new Mic(audio);
const micUI = initMicUI(mic, { onOpen: () => { if (G.phase !== 'lobby') { setPaused(true); if (document.pointerLockElement) document.exitPointerLock(); } } });
// A press that skipped the ending, or came a moment late, does not close the card it brought (nor press a button on it).
for (const type of ['keydown', 'click']) addEventListener(type, (e) => { if (!paused && story.cardFresh && (type === 'click' || /^(Enter|NumpadEnter|Escape|Space)$/.test(e.code))) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
const comfort = initComfort({ audio, hud });   // settings, credits, the end card's keys
const myColor = Math.floor(Math.random() * SKIFF_COLORS.length);
const skiff = new Skiff(world, SKIFF_COLORS[myColor]);
scene.add(skiff.group);
const foot = new OnFoot(world, camera, mobile);
foot.onStep = (hard, mode) => audio.footstep(hard, story.inMaze ? mode : undefined);
const tools = new Tools(scene, world, audio);
const remotes = new RemotePlayers(scene, world);
// A friend's torch has no light of its own (remotePlayers.js). It borrows one that every shader counts already and that
// is dark by then: the relic's, once the shard is taken.
const spareLight = world.relic.light || scene.getObjectsByProperty('isPointLight', true).find((l) => l.parent !== camera);
// It never shines through the maze's walls: only on a friend the player has a straight line to, or nearly (one who
// stands just round a corner lights the corner). The caves are open.
const inSight = (p) => {
  const e = camera.position; if (!mazeLib.inMaze(p.z) || !mazeLib.inMaze(e.z)) return true;
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1, sx = -dz / d * 0.7, sz = dx / d * 0.7;   // across the line, a shoulder's width
  return mazeLib.sightClear(e.x, e.z, p.x, p.z) || mazeLib.sightClear(e.x, e.z, p.x + sx, p.z + sz) || mazeLib.sightClear(e.x, e.z, p.x - sx, p.z - sz);
};
const net = new Net();
net.hello = () => ({ c: myColor, n: G.name });
initInput(canvas);
input.onWarn = () => story.maze.ctrlWarning();
// The buttons and the touch texts follow the last input used (touchControls.js): a laptop with a touch screen starts
// with the mouse controls, a touch brings the buttons, a key press or a move of the captured mouse takes them away.
const touch = initTouchControls(canvas, $('touch'), { on: mobile, onMode: (on) => { story.mobile = story.maze.mobile = on; }, onCancel: () => cancelAim() });

const G = { phase: 'lobby', cam: 'cockpit', mode: 'solo', chapter: 1, time: 0, startTime: 0, gates: 0, beacons: 0, won: false, name: 'Drifter' };
const story = new Story({ G, scene, world, foot, skiff, hud, audio, mobile });
const camPos = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const ray = new THREE.Raycaster();
let tunnelBlack = TUNE.maze.tunnel.black;
// Shaders are built behind the start screen, for everything that can come into view later.
const warm = warmup({
  renderer, scene, camera, extras: [remotes.spare], samples: levels.map((l) => l.samples),
  passes: () => { shockPass.enabled = true; composer.render(0); shockPass.enabled = false; },
});
let shake = 0, netT = 0, lastHit = 0, throwHeld = false, tunnel = TUNE.maze.tunnel.clear, darkT = 0, grainT = 0;
let calm = settings.calm; settings.onChange((s) => { calm = s.calm; audio.setVolume?.(s.volume); });
const HANDS_OFF = { x: 0, y: 0, boost: false, drift: false, crouch: false };   // the ending flies the skiff
story.onJolt = (k) => { shake = Math.max(shake, k); };
// first: that friend goes before me (the host before all, then by id), so that both machines agree on who makes room.
const rank = (id, host) => (host ? '' : id);
story.friends = () => [...remotes.map.values()].filter((r) => r.last && r.last.m === 0).map((r) => ({ pos: r.skiff.position, first: rank(r.id, net.fromHost(r.id)) < rank(net.id, net.isHost) }));
let gaze = 0;   // 0..1: how far the view has turned from the skiff's nose to the Core Anchor
let settle = 0, lastPlace = '', lastCaught = 0, lobbyFrames = 0;

// ------------------------------------------------------------------ lobby
const lobby = $('lobby'), lobbyMsg = $('lobby-msg');
let mode = 'coop';
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => {
  if (b.disabled) return; mode = b.dataset.mode;
  document.querySelectorAll('.mode').forEach((m) => m.classList.toggle('sel', m === b));
});
const invited = cleanCode(params.get('room') || '');
setupLobby(invited.length === 4 ? invited : '');
applyLang();
paintTitlePlate($('plate'));
const muteLabel = () => { $('mute').textContent = audio.muted ? tr('Ljud av', 'Sound off') : tr('Ljud på', 'Sound on'); $('room').title = tr('Kopiera inbjudan', 'Copy invite link'); };
muteLabel();
$('langbtn').onclick = () => { setLang(getLang() === 'sv' ? 'en' : 'sv'); muteLabel(); micUI.refresh(); };

const myName = () => ($('name').value || 'Drifter').slice(0, 14);
const turnHint = () => { if (mobile && !story.last && innerHeight > innerWidth) hud.toast(tr('Vrid telefonen på sidan så ser du mer.', 'Turn the phone sideways to see more.')); };
function begin() {
  if (G.phase !== 'lobby') return;
  document.activeElement?.blur();   // or Enter would press the start button again and lock you in the cockpit
  lobby.classList.add('hide'); document.body.dataset.phase = 'cockpit';
  G.phase = 'cockpit'; G.name = myName(); G.startTime = G.time;
  warm.start(); warm.finish();       // usually long done
  audio.start(); audio.setVolume?.(settings.volume); hud.say('wake');
  if (net.room) setTimeout(turnHint, 6000); else turnHint();   // in a room the first message is the room's: this one would replace it
  if (G.mode === 'solo') safety.start();   // fullscreen + keyboard lock where allowed: Ctrl+W must not close the tab
}
$('solo').onclick = () => { G.mode = 'solo'; begin(); };
// A saved solo run: the same start, then straight down to the last checkpoint. Not offered to who comes by an invitation.
const saved = loadRun() && !params.get('room');
$('continue').style.display = saved ? '' : 'none';
if (saved) $('solo').classList.remove('primary');   // one main button: a new game steps back beside a saved one
$('continue').onclick = () => { const run = loadRun(); if (!run || G.phase !== 'lobby') return; G.mode = 'solo'; begin(); continueRun(story, run); };
// While a room is being opened or joined no other start button works, and the one that was pressed cancels.
// Fullscreen is asked for on the click itself.
let pressed = null, pressedAt = 0;
function connecting(on, id) {
  for (const b of ['continue', 'solo', 'create', 'join']) $(b).disabled = on && b !== id;
  if (on) { pressed = id; pressedAt = performance.now(); $(id).textContent = tr('Avbryt', 'Cancel'); safety.start(); return; }
  if (pressed) { $(pressed).innerHTML = $(pressed).dataset[getLang()]; pressed = null; }
  if (G.phase === 'lobby') { safety.wanted = false; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }
}
// A second click while waiting: cancel, but not by an impatient double click.
const cancelled = () => { if (!pressed) return false; if (performance.now() - pressedAt > 700) net.close(); return true; };
$('create').onclick = async () => {
  if (cancelled()) return;
  connecting(true, 'create');
  audio.start(); lobbyMsg.textContent = tr('Öppnar ett rum …', 'Opening a room …');
  for (let tries = 0; tries < 3; tries++) {
    try { await net.host(makeRoomCode()); G.mode = mode; begin(); connecting(false); showShare(); return; }
    catch (e) { lobbyMsg.textContent = e.message; if (!e.inUse) break; }
  }
  connecting(false);
};
$('join').onclick = async () => {
  if (cancelled()) return;
  const code = cleanCode($('code').value);
  if (code.length !== 4) { lobbyMsg.textContent = tr('Skriv rumskoden på fyra bokstäver som din vän skickade.', 'Enter the four-letter room code your friend sent.'); return; }
  connecting(true, 'join'); audio.start(); lobbyMsg.textContent = tr(`Går med i ${code} …`, `Joining ${code} …`);
  G.name = myName(); G.mode = 'coop';   // the host's welcome sets the real mode
  try { await net.join(code); begin(); connecting(false); }
  catch (e) { lobbyMsg.textContent = e.message; connecting(false); }
};
// From the exe and the phone apps the page's own address leads nowhere for a friend.
const PUBLIC_URL = 'https://altisdank.github.io/games/aetheris/';
function shareUrl() { const u = new URL(/^https?:$/.test(location.protocol) && !window.Capacitor ? location.href : PUBLIC_URL); u.searchParams.set('room', net.room); return u.toString(); }
function showShare() {
  hud.toast(tr(`Rum ${net.room} är öppet. Dela koden, eller tryck på rumsnamnet högst upp för att kopiera en inbjudan.`, `Room ${net.room} is open. Share the code, or tap the room name at the top to copy an invite link.`));
}
$('room').onclick = () => {
  if (!net.room) return;
  const t = shareUrl(), show = () => hud.toast(t), clip = navigator.clipboard;   // none on plain http: the address is shown to be copied by hand
  if (clip) clip.writeText(t).then(() => hud.toast(tr('Inbjudan kopierad: ', 'Invite copied: ') + t), show); else show();
};
$('mute').onclick = () => { audio.setMuted(!audio.muted); muteLabel(); };

// ------------------------------------------------------------------ networking glue
const modeName = (m) => ({ coop: tr('Samarbete', 'Co-op expedition'), clash: tr('Drift och duell', 'Drift and clash'), hunted: tr('Jagad', 'Hunted survival'), solo: tr('Ensam', 'Solo') })[m];
const nameOf = (id) => remotes.map.get(id)?.name || tr('En vän', 'A friend');
// How loud something a friend does is here: silent beyond 150 m (the maze lies 1200 m from the canyon).
const heard = (p) => Math.max(0, 1 - camera.position.distanceTo(p) / 150);
// What only counts if the friend stood there: the shard and the beacons. His scan, pulse and stone start where he
// is too (he says where he is in the same breath: sendFrom).
const near = (id, p) => { const at = remotes.where(id); return !!at && p.distanceTo(v3.fromArray(at)) < 15; };
const countBeacons = () => { G.beacons = world.hiddens.filter((h) => h.kind === 'beacon' && h.taken).length; if (story.last?.card) story.cardText(); };
// News of a friend, never while something is close to you: it would break the dread and cover a warning.
const news = (t) => { if (!(story.inMaze && (story.maze.threat > 0.15 || story.maze.shot.e))) hud.toast(t); };
const greeted = new Set(), takenAt = new Map();
let joined = false, echo = false;
const farewell = () => { for (const id of [...remotes.map.keys()]) remotes.remove(id); greeted.clear(); };
const PLACES = {
  canyon: ['i kanjonen', 'in the canyon'], city: ['i staden', 'in the city'], caves: ['i grottorna', 'in the caves'], maze: ['i labyrinten', 'in the maze'],
  climb: ['klättrar uppåt', 'climbing out'], sky: ['under öppen himmel', 'under the open sky'], won: ['vid kärnankaret', 'at the Core Anchor'],
};
const BELOW = ['caves', 'maze', 'climb'];   // the places inside the Hollow
const myPlace = () => (G.won ? 'won' : G.chapter === 3 ? 'sky' : G.chapter === 2 ? (story.stage === 'swing' ? 'caves' : story.stage) : (G.phase === 'foot' ? foot : skiff).pos.z < -780 ? 'city' : 'canyon');
// One line per friend in ten seconds, whatever he sends: the corner text always has where he is.
function friendMoved(r, was) {
  const tell = (t) => { if (G.time - r.told > 10) { r.told = G.time; news(t); } };
  if (!was || was.w === r.place) { if (was && !!was.z !== r.paused) tell(r.paused ? tr(`${r.name} har pausat`, `${r.name} has paused`) : tr(`${r.name} är tillbaka`, `${r.name} is back`)); return; }
  if (r.place === 'caves' && was.w === 'city') tell(tr(`${r.name} har gått ner genom ringen i golvet`, `${r.name} has gone down through the ring in the floor`));
  if (r.place === 'sky') tell(tr(`${r.name} har nått dagsljuset`, `${r.name} has reached the daylight`));
  if (r.place === 'won') tell(tr(`${r.name} är framme vid kärnankaret`, `${r.name} has reached the Core Anchor`));
}
{
  net.onLost = () => { farewell(); hud.toast(tr('Tappade kontakten. Försöker igen …', 'Lost contact. Trying again …')); };
  net.onBack = () => hud.toast(tr('Kontakten är tillbaka', 'Back in contact'));
  net.onClosed = (why) => {
    farewell(); G.mode = 'solo'; story.left = true; saveRun(story);   // alone from here on: a solo game, saved like one
    // The invitation is dead: without it in the address a reload offers Continue.
    const here = new URL(location.href); here.searchParams.delete('room'); history.replaceState(history.state, '', here);
    hud.toast(why === 'left' ? tr('Värden gick. Du är ensam nu.', 'The host left. You are on your own now.') : tr('Fick inte tillbaka kontakten. Du är ensam nu.', 'Could not get back in contact. You are on your own now.'));
  };
  // Every message has been through netGuard.js: known kind, known fields, sane numbers.
  net.onMessage = (d) => {
    switch (d.k) {
      case 'hello':
        if (!remotes.map.has(d.id)) news(tr(`${d.n || 'En flygare'} är med i expeditionen`, `${d.n || 'A drifter'} joined the expedition`));
        remotes.ensure(d.id, d.c).name = d.n || 'Drifter';
        if (d.re || greeted.has(d.id)) break;   // one answer each
        greeted.add(d.id);
        if (!net.isHost) { net.send({ k: 'hello', re: 1, c: myColor, n: G.name }); break; }
        net.sendTo(d.id, { k: 'hello', re: 1, c: myColor, n: G.name });
        net.sendTo(d.id, {
          k: 'welcome', mode: G.mode, shattered: world.crystals.filter((c) => !c.alive).map((c) => c.id),
          revealed: world.hiddens.filter((h) => h.revealed).map((h) => h.id), taken: world.hiddens.filter((h) => h.taken).map((h) => h.id), relic: world.relic.taken,
        });
        break;
      case 'welcome':   // only ever from the host (network.js)
        G.mode = d.mode; if (!joined) hud.toast(tr('Du är med: ', 'Joined: ') + modeName(d.mode));
        joined = true;
        for (const id of d.shattered) if (world.crystals[id]) world.shatter(world.crystals[id]);
        for (const id of d.revealed) if (world.hiddens[id]) world.reveal(world.hiddens[id]);
        for (const id of d.taken) if (world.hiddens[id]?.kind === 'beacon') world.takeHidden(world.hiddens[id]);
        countBeacons();
        if (d.relic) { if (!world.relic.taken) G.shard = 'friend'; world.takeRelic(); }
        break;
      case 'state': { const was = remotes.map.get(d.id)?.last; remotes.onState(d.id, d); friendMoved(remotes.map.get(d.id), was); break; }
      case 'scan': if (near(d.id, v1.fromArray(d.o))) tools.scan(v1, false, heard(v1)); break;
      case 'sonic': {
        const o = v1.fromArray(d.o), dir = v2.fromArray(d.d);
        if (!near(d.id, o)) break;
        tools.fireSonic(o, dir, false, heard(o));
        // Knockback is resolved by the player who gets hit (they own their skiff).
        if (G.mode === 'clash' && G.phase === 'drive' && !paused) {
          const along = v3.copy(skiff.pos).sub(o).dot(dir);
          if (along > 0 && along < 80 && v3.copy(skiff.pos).sub(o).addScaledVector(dir, -along).length() < 7 + along * 0.12) {
            skiff.addImpulse(v3.copy(dir).multiplyScalar(34 / (1 + along / 40))); shake = 1; hud.toast(tr('Träffad av en ljudstöt!', 'Hit by a sonic pulse!'));
          }
        }
        break;
      }
      case 'shatter': { const c = world.crystals[d.i]; if (c) tools.shatterById(d.i, heard(c.pos)); break; }
      case 'throw': if (G.chapter === 2 && near(d.id, v1.fromArray(d.o))) story.maze.stones.throw(v1, d.y, d.p, true); break;   // it lands as a noise for my beasts too (stones.onGhostHit)
      case 'take': {
        const h = world.hiddens[d.i]; if (h?.kind !== 'beacon' || h.taken || !near(d.id, h.mesh.position)) break;
        world.takeHidden(h); countBeacons();
        const vol = heard(h.mesh.position); if (vol > 0) audio.pickup(vol);
        news(tr(`${nameOf(d.id)} hittade minnesfyr ${G.beacons} av 4`, `${nameOf(d.id)} found memory beacon ${G.beacons} of 4`));
        break;
      }
      case 'relic': if (!world.relic.taken && near(d.id, world.relic.pos)) takeRelic(false); break;
      // A beast of his went over an edge (o: where, if he knows): mine hear the howl and are furious too.
      // Only from one who is in the maze himself, and one beast in five seconds: whoever sends more is not playing.
      case 'fell': {
        const r = remotes.map.get(d.id);
        if (G.chapter !== 2 || r?.place !== 'maze' || G.time - r.fell < 5) break;
        r.fell = G.time; echo = true; story.maze.friendFell?.(d.i, d.o ? v1.fromArray(d.o) : null); echo = false;
        break;
      }
      case 'caught': if (G.time - (takenAt.get(d.id) ?? -99) > 45) { takenAt.set(d.id, G.time); news(tr(`Något tog ${nameOf(d.id)}.`, `Something took ${nameOf(d.id)}.`)); } break;
      case 'bye': { const known = remotes.map.has(d.id), name = nameOf(d.id); remotes.remove(d.id); greeted.delete(d.id); takenAt.delete(d.id); if (known) news(tr(`${name} gick`, `${name} left`)); break; }
    }
  };
  tools.onShatter = (id) => net.send({ k: 'shatter', i: id });
  story.maze.onFell = (id, at) => { if (!echo) net.send({ k: 'fell', i: id, o: at ? at.toArray().map((v) => +v.toFixed(1)) : undefined }); };
  remotes.onStep = (p, run) => {
    const dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(dx, dz) || 1, vol = Math.max(0, 1 - d / 24) * (run ? 1 : 0.6);
    if (vol > 0.02) audio.friendStep?.((dx * Math.cos(foot.yaw) - dz * Math.sin(foot.yaw)) / d, vol);
  };
}

// Something that starts where I stand (a scan, a pulse, a stone): my place goes first, or friends who last heard
// of me elsewhere (a retry, a new chapter) would not take it.
function sendFrom(d) { if (net.connected) { sendState(); net.send(d); } }
function sendState() {
  net.send({
    k: 'state', m: G.phase === 'foot' ? 1 : 0, c: myColor, n: G.name, g: G.gates,
    p: skiff.pos.toArray().map((v) => +v.toFixed(2)), r: [skiff.pitch, skiff.yaw, skiff.roll].map((v) => +v.toFixed(3)),
    pw: +skiff.power.toFixed(2), b: +skiff.boostT.toFixed(2),
    f: G.phase === 'foot' ? [foot.pos.x, foot.pos.y, foot.pos.z, foot.yaw].map((v) => +v.toFixed(2)) : null, t: foot.torchOn ? 1 : 0,
    s: foot.sound, q: foot.crouching ? 1 : 0, w: myPlace(), z: paused ? 1 : 0,
  });
}

// ------------------------------------------------------------------ gameplay helpers
function flipSwitch(i) {
  const sw = skiff.group.userData.switches[i];
  if (!sw || sw.userData.on) return;
  sw.userData.on = true; sw.userData.flip?.();
  skiff.ignition++; audio.click(true); audio.ignite(skiff.ignition);
  if (skiff.ignition >= 3) { world.openDoor(); hud.say('ignite'); G.phase = 'drive'; }
}

function exitSkiff() {
  if (skiff.flight && skiff.pos.y - world.terrainHeight(skiff.pos.x, skiff.pos.z) > 6) { hud.toast(tr('Gå ner till marken först', 'Come down to the ground first')); return; }
  if (skiff.speed > 9) { hud.toast(tr('Sakta ner för att kliva ut', 'Slow down to step out')); return; }
  const side = skiff.yaw + Math.PI / 2;
  let x = skiff.pos.x - Math.sin(side) * 3.2, z = skiff.pos.z - Math.cos(side) * 3.2;
  if (world.wallFactor(x, z) > 0.25) { x = skiff.pos.x + Math.sin(side) * 3.2; z = skiff.pos.z + Math.cos(side) * 3.2; }
  // Slid into the fissure, or out on the bridge nobody sees yet: out on the near side, or every fall ends where it began.
  if (Math.abs(z - FISSURE_Z) < 40 && world.terrainHeight(x, z) < -165) { z = FISSURE_Z + 24; x = Math.max(centerX(z) - 12, Math.min(centerX(z) + 12, x)); }
  skiff.occupied = false; G.phase = 'foot'; G.cam = 'foot';
  foot.enter(x, z, skiff.yaw); foot.pos.y = world.groundAt(x, z, skiff.pos.y + 1);
  camera.fov = wide(TUNE.foot.fov); camera.updateProjectionMatrix(); shake = 0;
}
function boardSkiff() {
  if (foot.pos.distanceTo(skiff.pos) > 7 || skiff.summon) return;
  if (document.pointerLockElement) document.exitPointerLock();
  foot.leave(); skiff.occupied = true; G.phase = 'drive'; G.cam = 'chase'; camPos.copy(camera.position); shake = 0;
  story.boarded();
}

function doScan() {
  const o = G.phase === 'foot' ? v1.copy(foot.pos).setY(foot.pos.y + 1.4) : v1.copy(skiff.pos);
  if (tools.scan(o, true)) {
    sendFrom({ k: 'scan', o: o.toArray().map((v) => +v.toFixed(1)) });
    if (G.chapter === 2) story.maze.loud('scan');
  }
}
function doSonic() {
  let o, d;
  if (G.phase === 'foot') { d = camera.getWorldDirection(v2); o = v1.copy(camera.position).addScaledVector(d, 0.8); }
  else { d = v2.set(0, 0, -1).applyQuaternion(skiff.group.quaternion); o = v1.copy(skiff.pos).addScaledVector(d, 3.5); }
  if (tools.fireSonic(o, d, true)) {
    if (G.chapter === 2) story.maze.loud('sonic');
    sendFrom({ k: 'sonic', o: o.toArray().map((v) => +v.toFixed(1)), d: d.toArray().map((v) => +v.toFixed(3)) });
    if (G.phase === 'drive') skiff.vel.addScaledVector(d, -3.5);
    shake = Math.max(shake, 0.5);
  }
}
function takeRelic(mine) {
  G.shard = mine ? 'me' : 'friend'; world.takeRelic(); audio.relic(); hud.say('relic');
  if (mine) net.send({ k: 'relic' });
}
$('endcard').onclick = () => $('endcard').classList.remove('show');
$('again').addEventListener('click', () => audio.endTheme?.(false));
$('end-credits').onclick = (e) => { e.stopPropagation(); e.currentTarget.blur(); $('credits-open').click(); };   // blurred: Enter and Esc are the card's again when the credits close
canvas.addEventListener('click', () => { if (!paused) story.skip(); });   // the ending: a tap or a click

// ------------------------------------------------------------------ main loop
// A friend's marker: like the beacon's, with his name above.
const friendAt = new THREE.Vector3(), friendMark = $('marker2').cloneNode(false);
friendMark.id = 'marker3'; friendMark.innerHTML = '<i></i><span style="top:-34px"></span><span></span>'; $('marker2').after(friendMark);
const timer = new THREE.Timer();
// Pause: the window loses focus, or Esc lets go of the mouse while on foot. Enemies freeze.
// With friends only what you do yourself pauses (Esc, P, the microphone panel), not a click in the chat beside the game:
// your beasts stand still, the friend's game goes on and he is told.
let paused = false, hadLock = false, usesMouse = !mobile;
// Ask for the mouse. The browser may refuse (just after Esc, or without a real click): that is no error.
const capture = () => { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* needs a real click */ } };
// A throw being aimed is dropped, not thrown, when focus, the mouse or the game itself stops.
function cancelAim() { throwHeld = false; story.maze.aiming = false; input.release(); }
function setPaused(on, asked = true) {
  if (on && (G.phase === 'lobby' || (!asked && (net.room || net.connected)) || (navigator.webdriver && !window.__allowPause))) return;
  if (paused === on) return;
  if (on) cancelAim();
  paused = on; redraw = true; $('pause').classList.toggle('show', on);
  hud.pauseChanged?.(on); audio.setPaused?.(on);
}
function resume() {
  if (!paused) return;
  setPaused(false); cancelAim(); input.endFrame();   // the key that resumes does nothing else
  if (G.phase === 'foot' && usesMouse && !story.mobile) capture();
  safety.restore();
}
addEventListener('blur', () => { cancelAim(); setPaused(true, false); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAim(); setPaused(true, false); } });
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && G.phase !== 'lobby') setPaused(true, document.hasFocus());   // Esc in fullscreen never reaches the page
  // Asked for on the click that opens or joins a room. If that failed before the browser answered, nobody is playing.
  if (document.fullscreenElement && G.phase === 'lobby' && !pressed) { safety.wanted = false; document.exitFullscreen?.().catch(() => {}); }
});
document.addEventListener('pointerlockchange', () => {
  const locked = !!document.pointerLockElement;
  if (locked) usesMouse = true;
  if (hadLock && !locked && G.phase === 'foot') { cancelAim(); setPaused(true, document.hasFocus()); }   // still focused: it was Esc
  hadLock = locked;
});
$('pause').addEventListener('click', resume);
$('pausebtn').addEventListener('click', () => setPaused(true));
// Pause: P, or Esc where the browser lets the page see it. Resume: a click, Enter or P.
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) return;
  if (!paused) { if (e.code === 'KeyP' || e.code === 'Escape') setPaused(true); else if (/^(Enter|NumpadEnter)$/.test(e.code) && e.target?.tagName !== 'BUTTON') story.skip(); return; }
  if (e.code === 'KeyP' || (e.code === 'Enter' && e.target?.tagName !== 'BUTTON')) resume();
});
window.__pause = setPaused;

// The corner: the room, how many are in it, and where they are.
function roomText() {
  if (net.retrying) return tr('Tappade kontakten, försöker igen', 'Lost contact, trying again');
  if (!net.room) return '';
  const n = Math.max(remotes.count, net.guests) + 1;
  let t = tr(`${modeName(G.mode)}, rum ${net.room}, ${n} uppkopplade`, `${modeName(G.mode)}, room ${net.room}, ${n} online`);
  for (const r of remotes.map.values()) if (PLACES[r.place]) t += `. ${r.name}: ${r.paused ? tr('pausar', 'paused') : tr(...PLACES[r.place])}`;
  return t;
}
function tellFriends(dt) { if (net.connected && (netT -= dt) <= 0) { netT = 1 / 15; sendState(); } }

function frame() {
  timer.update();
  const real = timer.getDelta(), dt = Math.min(0.05, real);
  // The microphone keeps its meter and calibration running even while paused (its panel pauses the game).
  const voice = mic.update(dt); micUI.frame(G.phase === 'foot' && G.chapter === 2);
  if (paused) {   // the picture stands still: draw it once, but keep telling friends that we are here
    if (redraw) { redraw = false; composer.render(0); }
    tellFriends(real); quality.clear(); return;
  }
  G.time += dt;
  input.onFoot = G.phase === 'foot'; input.playing = G.phase !== 'lobby' && !G.won;
  input.poll();
  const playing = G.phase !== 'lobby';

  // ---- actions
  if (playing) {
    if (input.consume('mute')) $('mute').onclick();
    if (G.phase === 'cockpit') {
      for (let i = 0; i < 3; i++) if (input.consume('sw' + i)) flipSwitch(i);
      if (input.click) {
        // The switch nearest the pointer, within a thumb's width: the panels themselves are small.
        let best = -1, near = 70;
        skiff.group.userData.switches.forEach((m, i) => {
          m.getWorldPosition(v1).project(camera);
          const d = Math.hypot((v1.x - input.click.x) * innerWidth / 2, (v1.y - input.click.y) * innerHeight / 2);
          if (d < near) { near = d; best = i; }
        });
        if (best >= 0) flipSwitch(best);
      }
    } else if (!story.ending) {   // the ending has the skiff and the view
      if (input.consume('exit')) G.phase === 'drive' ? (G.cam === 'chase' && exitSkiff()) : (G.chapter === 2 && story.maze.pickUp()) || boardSkiff();
      if (input.consume('scan')) doScan();
      let fire = input.consume('sonic');
      if (input.consume('click')) {
        if (G.phase === 'foot' && document.pointerLockElement !== canvas) { capture(); safety.restore(); }   // never from a finger (input.js)
        else if (G.chapter !== 2) fire = true;   // down there a stray click must not roar; X still fires
      }
      // No sonic blast in the maze: it is a stealth level, and the cannon would only wake everything.
      if (fire && G.phase === 'foot' && story.inMaze) hud.toast(tr('Ljudkanonen är tyst här nere. Den skulle väcka allt.', 'The sonic cannon stays quiet down here. It would wake everything.'));
      else if (fire && G.cam !== 'cockpit') doSonic();
      if (G.phase === 'foot' && input.consume('torch')) { foot.torchOn = !foot.torchOn; if (audio.torch) audio.torch(foot.torchOn); else audio.click(foot.torchOn); }
      if (input.consume('call')) story.callSkiff();
      // Throw: hold (click, G or the Throw button) to see the arc, let go to throw.
      const held = G.phase === 'foot' && G.chapter === 2 && input.throwHeld;
      if (throwHeld && !held && G.phase === 'foot') {
        const s = story.maze.throwStone(camera);
        if (s) sendFrom({ k: 'throw', o: s.pos.toArray().map((v) => +v.toFixed(2)), y: +foot.yaw.toFixed(3), p: +foot.pitch.toFixed(3) });
      }
      throwHeld = held; story.maze.aiming = held;
    }
  }

  // ---- simulate
  if (story.ending) story.moor(dt);
  skiff.update(dt, story.ending ? HANDS_OFF : input);
  if (skiff.hit > 0.15 && G.time - lastHit > 0.3) { audio.thud(skiff.hit); shake = Math.max(shake, skiff.hit); lastHit = G.time; }
  skiff.hit = 0;
  foot.voice = G.phase === 'foot' && G.chapter === 2 ? voice : 0; story.maze.voiceOn = mic.on;
  if (mic.on && G.chapter === 3) { mic.stop(); hud.toast(tr('Mikrofonen är av nu. Här uppe lyssnar inget.', 'The microphone is off now. Nothing up here is listening.')); }
  if (G.phase === 'foot') foot.update(dt, G.time, input);
  if (G.phase === 'foot' && foot.fell === 'drop') story.maze.playerFell?.(foot.fellAt);   // into a pit of the maze: the maze answers
  else if (G.phase === 'foot' && foot.fell) hud.toast(foot.fell !== 'fissure' ? tr('Du föll. Tillbaka till senaste säkra plats.', 'You fell. Back to the last safe spot.')
    : story.mobile ? tr('Klyftan är för bred att springa över. Skanna för att se bron, hoppa i fart eller svinga över med Rep.', 'Too wide to run across. Scan to see the bridge, take a running Jump, or swing over with Rope.')
      : tr('Klyftan är för bred att springa över. Tryck Q för att se bron, hoppa i fart eller svinga över med R.', 'Too wide to run across. Press Q to see the bridge, take a running jump (space), or swing over with R.'));

  // ---- gates / pickups / story triggers
  if (G.phase === 'drive') {
    for (const g of world.gates) {
      if (g.passed || Math.abs(skiff.pos.z - g.z) > Math.max(2.5, skiff.speed * dt * 1.5)) continue;
      if (Math.hypot(skiff.pos.x - g.x, skiff.pos.y - g.y) < 8) {
        g.passed = true; g.pulse = 1; G.gates++; skiff.flow = clamp(skiff.flow + 0.24, 0, 1); audio.gate(); hud.say('gate');
      }
    }
  }
  const me = G.phase === 'foot' ? foot.pos : skiff.pos;
  for (const h of world.hiddens) if (h.kind === 'beacon' && h.revealed && !h.taken && h.mesh.position.distanceTo(me) < 4) {
    world.takeHidden(h); G.beacons++; audio.pickup(); net.send({ k: 'take', i: h.id }); hud.toast(tr(`Minnesfyr ${G.beacons} av 4`, `Memory beacon ${G.beacons} of 4`));
  }
  if (!world.relic.taken && G.phase === 'foot' && foot.pos.distanceTo(world.relic.pos) < 4.5) takeRelic(true);
  if (playing && G.chapter === 1) {
    const z = me.z;
    if (G.cam === 'cockpit' && skiff.pos.z < world.deck.minZ - 3) { G.cam = 'chase'; camPos.copy(camera.position); hud.say('launch'); }
    if (z < -185) hud.say('crystal');
    if (z < -270) hud.say('salt');
    if (z < -540) hud.say('descent');
    if (z < -790) hud.say('trench');
    if (z < STALL_Z - 6) hud.say('stall');
    if (G.phase === 'foot' && z < FISSURE_Z + 26) hud.say('fissure');
  }

  // ---- camera
  shake = Math.max(0, shake - dt * 2.5);
  if (G.cam === 'cockpit') {
    skiff.group.userData.cockpit.visible = true; skiff.group.userData.spine.visible = false;
    skiff.group.updateMatrixWorld();
    camera.position.copy(skiff.group.localToWorld(v1.set(0, 0.7, 0.45)));
    camera.quaternion.copy(skiff.group.quaternion); camera.rotateX(-0.16 + Math.sin(G.time * 0.6) * 0.004);
    camera.fov = damp(camera.fov, 68 + skiff.speed * 0.2, 4, dt); camera.updateProjectionMatrix();
  } else if (G.cam === 'chase') {
    skiff.group.userData.cockpit.visible = false; skiff.group.userData.spine.visible = true;
    const f = skiff.forward;
    v1.copy(skiff.pos).addScaledVector(f, -(8.5 + skiff.speed * 0.05)); v1.y += 3.1;
    const end = story.ending;
    gaze = calm ? +!!end : clamp(gaze + dt / (end ? 2.2 : -1.2), 0, 1);   // reduced motion: one cut
    const eye = end ? story.eyeAt(calm) : v1;
    if (end && calm) camPos.copy(eye); else camPos.lerp(eye, 1 - Math.exp(-dt * (end ? 1.5 : 5.5)));
    camPos.y = Math.max(camPos.y, world.terrainHeight(camPos.x, camPos.z) + 1.2);
    camera.position.copy(camPos);
    const sk = calm ? 0 : shake * 0.35 + skiff.boostT * 0.04;
    camera.position.x += (Math.random() - 0.5) * sk; camera.position.y += (Math.random() - 0.5) * sk;
    camera.lookAt(v2.copy(skiff.pos).addScaledVector(f, 9).setY(skiff.pos.y + 1.1).lerp(story.gazeAt(dt, calm), sstep(0, 1, gaze)));
    camera.fov = damp(camera.fov, wide(62) + skiff.speed * 0.24 + (calm ? 0 : skiff.boostT * 10), 4, dt); camera.updateProjectionMatrix();
  }

  if (G.phase === 'foot') {
    // The maze narrows the view: lower FOV and a black vignette that closes further while chased.
    const maze = story.inMaze, T = TUNE.maze;
    const fov = maze ? (mobile && innerHeight > innerWidth ? T.fovPortrait : T.fov) : wide(TUNE.foot.fov);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 5, dt); camera.updateProjectionMatrix(); }
    const chased = maze && story.maze.chasing && !calm;
    tunnel = damp(tunnel, chased ? T.tunnel.chasedClear : T.tunnel.clear, 3, dt);
    const k = (tunnel - T.tunnel.clear) / (T.tunnel.chasedClear - T.tunnel.clear);
    tunnelBlack = T.tunnel.black + (T.tunnel.chasedBlack - T.tunnel.black) * k;
    hud.tunnel(maze ? tunnel : null, tunnelBlack);
  } else hud.tunnel(null);
  world.update(dt, camera.position, story.cave);
  // The hand on the tram: nails over the sill as it is drawn in, from where it lay.
  const lay = world.city?.dread;
  if (lay && lay.state !== lay.told) {
    if (lay.state === 'drawn') { lay.mesh.getWorldPosition(v1).applyMatrix4(camera.matrixWorldInverse); audio.scrape?.(v1.x / Math.max(1, v1.length()), 0.5); }
    lay.told = lay.state;
  }
  tools.update(dt, camera, shockPass);
  remotes.update(dt, G.time);
  remotes.lend(G.chapter === 2 && world.relic.taken ? spareLight : null, dt, camera.position, inSight);   // after world.update, which keeps it dark

  // ---- network
  tellFriends(dt);
  if (story.caughtCount !== lastCaught) { lastCaught = story.caughtCount; net.send({ k: 'caught' }); }

  // ---- audio + HUD
  const noise = G.phase === 'foot' ? foot.noise : skiff.noise;
  audio.update(dt, { speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, abyss: world.state.abyss, power: skiff.power, maze: G.chapter === 2, engine: skiff.power * (G.phase === 'foot' ? clamp(1 - foot.pos.distanceTo(skiff.pos) / 40, 0, 1) : 1) });
  const { target } = story.update(dt);
  // The close-up turns the view first; then the shake goes on top of it, or it is overwritten.
  if (G.phase === 'foot' && G.chapter === 2) story.maze.shot.camera(camera);
  // Fright: the view is thrown about (the first scare, being caught) and jolts a little on each hard heartbeat;
  // the sonic cannon kicks. Swings of 6 to 13 a second, the same at any frame rate.
  if (G.phase === 'foot' && !calm) {
    const L = story.maze.look, fright = G.chapter === 2 ? Math.max(L.shake, story.maze.jolt * 0.8, story.maze.shot.shake) + L.pulse * L.throb * 0.12 : 0;
    const k = Math.min(1, Math.max(fright / 1.8, shake * 0.4)), w = (a) => (Math.sin(G.time * 58 + a) + 0.7 * Math.sin(G.time * 81 + a * 2.3) + 0.5 * Math.sin(G.time * 39 + a * 4.1)) / 1.6;
    if (k > 0.005) {
      camera.position.x += w(0) * 0.08 * k; camera.position.y += w(2) * 0.065 * k;
      camera.rotation.x += w(1) * 0.03 * k; camera.rotation.y += w(4) * 0.02 * k; camera.rotation.z = w(3) * 0.045 * k;
    }
  }
  camera.updateMatrixWorld();
  // In the maze no distance marker, and no tool bars until one is used.
  hud.mark('marker', story.inMaze ? null : target, camera);
  const close = G.chapter === 2 && !!story.maze.shot.e;
  if (close) story.cutLesson();
  document.body.classList.toggle('hush', G.chapter === 2 && story.maze.hushT > 0);
  // The ending: only the voices are left on the screen (once the last line of the flight has gone), and under the card nothing.
  document.body.classList.toggle('ending', !!story.last && story.last.t > 2.2); document.body.classList.toggle('ended', !!story.last?.card);
  document.body.classList.toggle('notools', story.inMaze && tools.scanCd <= 0 && tools.sonicCd <= 0);
  // A second, smaller marker on the nearest revealed beacon still to be picked up. After the end, which asks for them,
  // on the nearest dark one wherever it is.
  let beacon = null, near = G.won ? Infinity : 90;
  if (G.won || (G.chapter === 1 && G.phase === 'foot')) for (const h of world.hiddens) {
    if (h.kind !== 'beacon' || !(h.revealed || G.won) || h.taken) continue;
    const d = h.mesh.position.distanceTo(me); if (d < near) { near = d; beacon = h.mesh.position; }
  }
  hud.mark('marker2', beacon, camera);
  // The nearest friend, with his name. Never in the maze: not knowing where he is belongs there. And never through
  // the rock: the Hollow lies in the same space as the canyon, 1200 m to the side.
  let friend = null; near = 1500;
  if (remotes.count && !story.inMaze) for (const r of remotes.map.values()) {
    if (!r.last || r.place === 'maze' || BELOW.includes(r.place) !== (G.chapter === 2)) continue;
    const p = r.avatar.visible ? r.avatar.position : r.skiff.position, d = p.distanceTo(G.phase === 'foot' ? foot.pos : skiff.pos);
    if (d > 12 && d < near) { near = d; friend = r; friendAt.copy(p).y += 2.4; }
  }
  if (friend && friendMark.dataset.n !== friend.name) friendMark.children[1].textContent = friendMark.dataset.n = friend.name;
  hud.mark('marker3', friend ? friendAt : null, camera);
  // The hook the rope would grab: a ring round it, or a small arrow at the edge toward one outside the picture (none
  // at the fissure, whose line is about something else, nor on the rope).
  const aim = G.phase === 'foot' && (foot.aim || foot.aimFar);
  if (aim) v1.copy(aim).project(camera);
  const off = aim && !story.inView(aim), ret = $('reticle'), seen = aim && v1.z < 1 && !(off && (foot.rope || story.atFissure({ key: story.key })));
  ret.style.display = seen ? 'block' : 'none';
  if (seen) {
    ret.style.left = (clamp(v1.x, -0.94, 0.94) + 1) * 50 + '%'; ret.style.top = (1 - clamp(v1.y, -0.9, 0.9)) * 50 + '%';
    ret.classList.toggle('on', !!foot.rope); ret.classList.toggle('far', !foot.aim); ret.classList.toggle('off', off);
    ret.style.transform = off ? `rotate(${Math.atan2(v1.x * innerWidth, v1.y * innerHeight)}rad)` : '';
    ret.dataset.far = foot.aim ? '' : tr('utom räckhåll', 'out of reach');
  }
  const others = remotes.count;
  let stats = tr(`Portar ${G.gates} av ${world.gates.length}, fyrar ${G.beacons} av 4`, `Gates ${G.gates} of ${world.gates.length}, beacons ${G.beacons} of 4`);
  if (G.chapter === 2) stats = tr(`Stenar ${story.maze.stones.carried} av ${TUNE.maze.stone.carry}`, `Stones ${story.maze.stones.carried} of ${TUNE.maze.stone.carry}`);
  if (G.mode === 'clash' && others) stats += tr('. Rivaler: ', '. Rivals: ') + [...remotes.map.values()].map((r) => `${r.name} ${r.gates}`).join(', ');
  hud.update(dt, {
    speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, noise, abyss: world.state.abyss,
    scanCd: tools.scanCd / 3.5, sonicCd: tools.sonicCd / 0.9, frost: G.phase === 'lobby' ? 1 : 1 - skiff.ignition / 3, phase: G.phase,
    room: roomText(), stats,
  });
  if (touch.on) touch.setPhase(G.phase, {
    nearSkiff: G.phase === 'foot' && foot.pos.distanceTo(skiff.pos) < 7, rope: G.phase === 'foot' && (foot.zone.ropeOk?.(foot.pos) ?? true) && foot.zone.anchors.some((a) => a.distanceTo(foot.pos) < 80),
    pickup: G.phase === 'foot' && G.chapter === 2 && story.maze.stones.canPick(foot.pos), throwable: G.phase === 'foot' && story.inMaze && story.maze.stones.carried > 0, maze: G.phase === 'foot' && story.inMaze, hollow: G.chapter === 2,
    stones: G.chapter === 2 ? story.maze.stones.carried : 0, onRope: G.phase === 'foot' && !!foot.rope,
    call: G.phase === 'foot' && story.openSky && foot.pos.distanceTo(skiff.pos) > 12, flying: G.phase === 'drive' && skiff.flight,
  });
  if (document.body.dataset.phase !== G.phase) document.body.dataset.phase = G.phase;

  // ---- look: ink, the dark-adapted eye, grade and tunnel vision
  const maze = G.phase === 'foot' && story.inMaze, hollow = G.chapter === 2;
  LOOK.uTime.value = G.time; LOOK.uEye.value.copy(camera.position);
  LOOK.uInk.value = hollow ? 3 : 1.2;
  const deep = hollow ? 1 : sstep(0.4, 0.85, world.state.abyss);   // eased, or the hatching vanishes from the walls in one frame
  LOOK.uInkLo.value = lerp(0.03, 0.004, deep); LOOK.uInkHi.value = lerp(0.2, 0.06, deep);
  darkT = maze && !foot.torchOn ? darkT + dt : 0;
  LOOK.uAdapt.value = 0.05 * (foot.adapt || 0);
  LOOK.uInkOn.value = 1 - 0.6 * (foot.adapt || 0);   // the dark-adapted eye sees shapes, not hatching
  // His heart: a red throb at the edges of his eyes, a thump on every beat (fear.js). Steady with reduced motion.
  const fear = maze ? story.maze.threat : 0, look = story.maze.look, scared = hollow && G.phase === 'foot';
  S.uThrob.value = scared ? look.throb * look.ring * (close ? 0.5 : 1) : Math.max(0, S.uThrob.value - dt);
  S.uPulse.value = scared ? (calm ? 0.3 : look.pulse) : 0;   // reduced motion: a faint steady ring
  S.uTunnel.value = close ? 0.35 : damp(S.uTunnel.value, maze ? 1 : 0, 4, dt);
  S.uClear.value = tunnel / 100 - (maze && !foot.torchOn ? 0.05 : 0) - 0.07 * story.maze.dread; S.uBlack.value = tunnelBlack / 100;
  S.uFear.value = damp(S.uFear.value, fear, calm ? 0.5 : 3, dt);
  S.uTime.value = calm ? 0 : G.time;
  if ((grainT -= dt) <= 0 && !calm) { grainT = 1 / 12; S.uGrainShift.value.set(Math.random(), Math.random()); }
  const abyss = world.state.abyss;
  S.uVig.value = G.phase === 'lobby' ? 0.3 : 0.35 + 0.35 * abyss;
  S.uShadow.value.setRGB(0.95 - 0.06 * abyss, 0.96 - 0.02 * abyss, 1.02 + 0.05 * abyss);
  S.uHigh.value.setRGB(1.05 + 0.04 * abyss, 1.0, 0.92 - 0.04 * abyss);
  S.uSat.value = 0.92 - 0.12 * abyss;
  shockPass.enabled = !calm && shockPass.uniforms.uW.value.some((w) => w.w > 0);   // reduced motion: the rings fly, the picture is not bent
  setFlameScale(innerHeight * renderer.getPixelRatio(), camera.fov);

  input.endFrame();
  if (G.phase === 'lobby') {   // behind an opaque cover: draw a few frames, build the shaders, then rest
    if (lobbyFrames++ === 1) warm.start();
    if (warm.done && !redraw) return;
  }
  redraw = false;
  composer.render(dt);
  // Step the quality down only in calm play: not in a chase, a scare, a near miss or the hush after one, nor in the
  // first seconds of a new place.
  const place = G.phase + G.chapter; if (place !== lastPlace) { lastPlace = place; settle = 4; }
  settle -= dt;
  quality.frame(real * 1000, !playing || settle > 0 || document.hidden || !!story.fade || !!story.taken || (hollow && (story.maze.chasing || !!story.maze.shot.e || story.maze.threat > 0.3 || story.maze.hushT > 0)));
}
renderer.setAnimationLoop(frame);
$('lobby-msg').textContent = '';   // we started: clear any early "failed to start" note

// Debug / test hooks (harmless in production; used by tests/smoke.mjs).
window.__aetheris = { G, skiff, foot, world, tools, net, remotes, input, camera, story, hud, renderer, mic, micUI, comfort, settings, quality, warm, scenePass, shockPass, flipSwitch, exitSkiff, boardSkiff, doScan, doSonic, mazeLib,
  warp(z) { const x = centerX(z); skiff.pos.set(x, world.terrainHeight(x, z) + 2.4, z); skiff.vel.set(0, 0, 0); skiff.yaw = 0; camPos.copy(skiff.pos); } };
