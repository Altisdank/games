// AETHERIS: THE CHRONO-DRIFT — Game 1 vertical slice bootstrap + game loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld, centerX, STALL_Z, FISSURE_Z } from './world.js';
import { Story } from './story.js';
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
import { clamp, damp } from './util.js';
import { tr, applyLang, setLang, getLang } from './i18n.js';
import { SootShader, grainTexture, LOOK, setFlameScale } from './look.js';
import { paintTitlePlate } from './menu.js';
import { Mic, initMicUI } from './mic.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const mobile = isTouchDevice();
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ renderer
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' }); }
catch (e) { window.aetherisFail?.('This game needs WebGL, and your browser could not start it. Turn on hardware acceleration or try another browser.'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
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

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// No bloom (art.md): only fire and daylight are bright. The soot pass grades and draws the tunnel.
const shockPass = new ShaderPass(ShockwaveShader);
composer.addPass(shockPass);
composer.addPass(new OutputPass());
const soot = new ShaderPass(SootShader);
soot.uniforms.tGrain.value = grainTexture();
composer.addPass(soot);
const S = soot.uniforms;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  shockPass.uniforms.uAspect.value = w / h;
  S.uAspect.value = w / h; S.uRes.value.set(w, h);
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ game objects
const audio = new GameAudio();
const hud = new Hud(audio);
// The optional microphone (off until the player turns it on in its panel). Opening the panel in play pauses (solo).
const mic = new Mic(audio);
const micUI = initMicUI(mic, { onOpen: () => { if (G.phase !== 'lobby') { setPaused(true); if (document.pointerLockElement) document.exitPointerLock(); } } });
const myColor = Math.floor(Math.random() * SKIFF_COLORS.length);
const skiff = new Skiff(world, SKIFF_COLORS[myColor]);
scene.add(skiff.group);
const foot = new OnFoot(world, camera, mobile);
foot.onStep = (hard) => audio.footstep(hard);
const tools = new Tools(scene, world, audio);
const remotes = new RemotePlayers(scene, world);
const net = new Net();
initInput(canvas);
input.onWarn = () => story.maze.ctrlWarning();
let touch = mobile ? initTouchControls(canvas, $('touch')) : null;

const G = { phase: 'lobby', cam: 'cockpit', mode: 'solo', chapter: 1, time: 0, startTime: 0, gates: 0, beacons: 0, won: false, name: 'Drifter' };
const story = new Story({ G, scene, world, foot, skiff, hud, audio, mobile });
// A laptop with a touch screen starts with the mouse controls; the first real touch brings the buttons and their texts.
if (!touch) addEventListener('pointerdown', function first(e) {
  if (e.pointerType !== 'touch') return;
  removeEventListener('pointerdown', first, true);
  touch = initTouchControls(canvas, $('touch')); story.mobile = story.maze.mobile = true;
}, true);
const camPos = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const ray = new THREE.Raycaster();
let tunnelBlack = TUNE.maze.tunnel.black;
let shake = 0, netT = 0, lastHit = 0, throwHeld = false, tunnel = TUNE.maze.tunnel.clear, darkT = 0, grainT = 0;
let calm = settings.calm; settings.onChange((s) => { calm = s.calm; });

// ------------------------------------------------------------------ lobby
const lobby = $('lobby'), lobbyMsg = $('lobby-msg');
let mode = 'coop';
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => {
  if (b.disabled) return; mode = b.dataset.mode;
  document.querySelectorAll('.mode').forEach((m) => m.classList.toggle('sel', m === b));
});
if (params.get('room')) $('code').value = cleanCode(params.get('room'));
applyLang();
paintTitlePlate($('plate'));
const muteLabel = () => { $('mute').textContent = audio.muted ? tr('Ljud av', 'Sound off') : tr('Ljud på', 'Sound on'); $('room').title = tr('Kopiera inbjudan', 'Copy invite link'); };
muteLabel();
$('langbtn').onclick = () => { setLang(getLang() === 'sv' ? 'en' : 'sv'); muteLabel(); micUI.refresh(); };

function begin() {
  if (G.phase !== 'lobby') return;
  document.activeElement?.blur();   // or Enter would press the start button again and lock you in the cockpit
  lobby.classList.add('hide'); document.body.dataset.phase = 'cockpit';
  G.phase = 'cockpit'; G.name = ($('name').value || 'Drifter').slice(0, 14); G.startTime = G.time;
  audio.start(); hud.say('wake');
  if (G.mode === 'solo') safety.start();   // fullscreen + keyboard lock where allowed: Ctrl+W must not close the tab
}
$('solo').onclick = () => { G.mode = 'solo'; begin(); };
// While a room is being opened or joined, no other start button works; fullscreen is asked for on the click itself.
const connecting = (on) => { for (const id of ['solo', 'create', 'join']) $(id).disabled = on; if (on) safety.start(); else if (G.phase === 'lobby') { safety.wanted = false; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } };
$('create').onclick = async () => {
  connecting(true);
  audio.start(); lobbyMsg.textContent = tr('Öppnar ett rum …', 'Opening a room …');
  for (let tries = 0; tries < 3; tries++) {
    try { await net.host(makeRoomCode()); G.mode = mode; wireNet(); begin(); showShare(); return; }
    catch (e) { lobbyMsg.textContent = e.message; if (!e.inUse) break; }
  }
  connecting(false);
};
$('join').onclick = async () => {
  const code = cleanCode($('code').value);
  if (code.length !== 4) { lobbyMsg.textContent = tr('Skriv rumskoden på fyra bokstäver som din vän skickade.', 'Enter the four-letter room code your friend sent.'); return; }
  connecting(true); audio.start(); lobbyMsg.textContent = tr(`Går med i ${code} …`, `Joining ${code} …`);
  try { await net.join(code); G.mode = 'coop'; wireNet(); begin(); net.send({ k: 'hello', c: myColor, n: G.name }); }
  catch (e) { lobbyMsg.textContent = e.message; connecting(false); }
};
function shareUrl() { const u = new URL(location.href); u.searchParams.set('room', net.room); return u.toString(); }
function showShare() {
  hud.toast(tr(`Rum ${net.room} är öppet. Dela koden, eller tryck på rumsnamnet uppe till höger för att kopiera en inbjudan.`, `Room ${net.room} is open. Share the code, or tap the room name at the top right to copy an invite link.`));
}
$('room').onclick = () => { if (!net.room) return; const t = location.protocol === 'file:' ? net.room : shareUrl(); navigator.clipboard?.writeText(t).then(() => hud.toast(tr('Inbjudan kopierad: ', 'Invite copied: ') + t), () => hud.toast(t)); };
$('mute').onclick = () => { audio.setMuted(!audio.muted); muteLabel(); };

// ------------------------------------------------------------------ networking glue
const modeName = (m) => ({ coop: tr('Samarbete', 'Co-op expedition'), clash: tr('Drift och duell', 'Drift and clash'), hunted: tr('Jagad', 'Hunted survival'), solo: tr('Ensam', 'Solo') })[m];
function wireNet() {
  net.onClosed = () => { hud.toast(tr('Värden gick. Du flyger ensam nu.', 'The host left. You are flying solo now.')); for (const id of [...remotes.map.keys()]) remotes.remove(id); };
  net.onMessage = (d) => {
    switch (d.k) {
      case 'hello':
        if (!remotes.map.has(d.id)) hud.toast(tr(`${d.n || 'En flygare'} är med i expeditionen`, `${d.n || 'A drifter'} joined the expedition`));
        remotes.ensure(d.id, d.c).name = d.n || 'Drifter';
        if (!d.re) net.send({ k: 'hello', re: 1, c: myColor, n: G.name });
        if (net.isHost) net.send({
          k: 'welcome', mode: G.mode, shattered: world.crystals.filter((c) => !c.alive).map((c) => c.id),
          revealed: world.hiddens.filter((h) => h.revealed).map((h) => h.id), taken: world.hiddens.filter((h) => h.taken).map((h) => h.id), relic: world.relic.taken,
        });
        break;
      case 'welcome':
        G.mode = d.mode; hud.toast(tr('Du är med: ', 'Joined: ') + modeName(d.mode));
        d.shattered.forEach((id) => world.shatter(world.crystals[id]));
        d.revealed.forEach((id) => world.reveal(world.hiddens[id]));
        d.taken.forEach((id) => world.takeHidden(world.hiddens[id]));
        G.beacons = d.taken.length;
        if (d.relic) world.takeRelic();
        break;
      case 'state': remotes.onState(d.id, d); break;
      case 'scan': tools.scan(v1.fromArray(d.o), false); break;
      case 'sonic': {
        const o = v1.fromArray(d.o), dir = v2.fromArray(d.d);
        tools.fireSonic(o, dir, false);
        // Knockback is resolved by the player who gets hit (they own their skiff).
        if (G.mode === 'clash' && G.phase === 'drive') {
          const along = v3.copy(skiff.pos).sub(o).dot(dir);
          if (along > 0 && along < 80 && v3.copy(skiff.pos).sub(o).addScaledVector(dir, -along).length() < 7 + along * 0.12) {
            skiff.addImpulse(v3.copy(dir).multiplyScalar(34 / (1 + along / 40))); shake = 1; hud.toast(tr('Träffad av en ljudstöt!', 'Hit by a sonic pulse!'));
          }
        }
        break;
      }
      case 'shatter': tools.shatterById(d.i); break;
      case 'throw': if (G.chapter === 2) story.maze.stones.throw(v1.fromArray(d.o), d.y, d.p, true); break;   // drawn only: enemies are per client
      case 'take': { const h = world.hiddens[d.i]; if (h && !h.taken) { world.takeHidden(h); G.beacons++; audio.pickup(); } break; }
      case 'relic': if (!world.relic.taken) takeRelic(false); break;
      case 'bye': { const r = remotes.map.get(d.id); if (r) hud.toast(tr(`${r.name} gick`, `${r.name} left`)); remotes.remove(d.id); break; }
    }
  };
  tools.onShatter = (id) => net.send({ k: 'shatter', i: id });
}

function sendState() {
  net.send({
    k: 'state', m: G.phase === 'foot' ? 1 : 0, c: myColor, n: G.name, g: G.gates,
    p: skiff.pos.toArray().map((v) => +v.toFixed(2)), r: [skiff.pitch, skiff.yaw, skiff.roll].map((v) => +v.toFixed(3)),
    pw: +skiff.power.toFixed(2), b: +skiff.boostT.toFixed(2),
    f: G.phase === 'foot' ? [foot.pos.x, foot.pos.y, foot.pos.z, foot.yaw].map((v) => +v.toFixed(2)) : null, t: foot.torchOn ? 1 : 0,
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
  skiff.occupied = false; G.phase = 'foot'; G.cam = 'foot';
  foot.enter(x, z, skiff.yaw); foot.pos.y = world.groundAt(x, z, skiff.pos.y + 1);
  camera.fov = TUNE.foot.fov; camera.updateProjectionMatrix();
}
function boardSkiff() {
  if (foot.pos.distanceTo(skiff.pos) > 7 || skiff.summon) return;
  if (document.pointerLockElement) document.exitPointerLock();
  foot.leave(); skiff.occupied = true; G.phase = 'drive'; G.cam = 'chase'; camPos.copy(camera.position);
  story.boarded();
}

function doScan() {
  const o = G.phase === 'foot' ? v1.copy(foot.pos).setY(foot.pos.y + 1.4) : v1.copy(skiff.pos);
  if (tools.scan(o, true)) {
    net.send({ k: 'scan', o: o.toArray().map((v) => +v.toFixed(1)) });
    if (G.chapter === 2) story.maze.loud('scan');
  }
}
function doSonic() {
  let o, d;
  if (G.phase === 'foot') { d = camera.getWorldDirection(v2); o = v1.copy(camera.position).addScaledVector(d, 0.8); }
  else { d = v2.set(0, 0, -1).applyQuaternion(skiff.group.quaternion); o = v1.copy(skiff.pos).addScaledVector(d, 3.5); }
  if (tools.fireSonic(o, d, true)) {
    if (G.chapter === 2) story.maze.loud('sonic');
    net.send({ k: 'sonic', o: o.toArray().map((v) => +v.toFixed(1)), d: d.toArray().map((v) => +v.toFixed(3)) });
    if (G.phase === 'drive') skiff.vel.addScaledVector(d, -3.5);
    shake = Math.max(shake, 0.5);
  }
}
function takeRelic(mine) {
  world.takeRelic(); audio.relic(); hud.say('relic');
  if (mine) net.send({ k: 'relic' });
}
$('endcard').onclick = () => $('endcard').classList.remove('show');

// ------------------------------------------------------------------ main loop
const timer = new THREE.Timer();
// Pause (solo only): the window loses focus, or Esc lets go of the mouse while on foot. Enemies freeze.
let paused = false, hadLock = false, usesMouse = !mobile;
// A throw being aimed is dropped, not thrown, when focus, the mouse or the game itself stops.
function cancelAim() { throwHeld = false; story.maze.aiming = false; input.release(); }
function setPaused(on) {
  if (on && (G.phase === 'lobby' || net.room || net.connected || (navigator.webdriver && !window.__allowPause))) return;
  if (paused === on) return;
  if (on) cancelAim();
  paused = on; $('pause').classList.toggle('show', on);
}
function resume() {
  if (!paused) return;
  setPaused(false); cancelAim(); input.endFrame();   // the key that resumes does nothing else
  if (G.phase === 'foot' && usesMouse) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* needs a real click */ } }
  safety.restore();
}
addEventListener('blur', () => { cancelAim(); setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAim(); setPaused(true); } });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && G.phase !== 'lobby') setPaused(true); });   // Esc in fullscreen never reaches the page
document.addEventListener('pointerlockchange', () => {
  const locked = !!document.pointerLockElement;
  if (locked) usesMouse = true;
  if (hadLock && !locked && G.phase === 'foot') { cancelAim(); setPaused(true); }
  hadLock = locked;
});
$('pause').addEventListener('click', resume);
// Pause: P, or Esc where the browser lets the page see it. Resume: a click, Enter or P.
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) return;
  if (!paused) { if (e.code === 'KeyP' || e.code === 'Escape') setPaused(true); return; }
  if (e.code === 'KeyP' || (e.code === 'Enter' && e.target?.tagName !== 'BUTTON')) resume();
});
window.__pause = setPaused;

function frame() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  // The microphone keeps its meter and calibration running even while paused (its panel pauses the game).
  const voice = mic.update(dt); micUI.frame();
  if (paused) { composer.render(0); return; }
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
    } else {
      if (input.consume('exit')) G.phase === 'drive' ? (G.cam === 'chase' && exitSkiff()) : (G.chapter === 2 && story.maze.pickUp()) || boardSkiff();
      if (input.consume('scan')) doScan();
      let fire = input.consume('sonic');
      if (input.consume('click')) {
        if (G.phase === 'foot' && document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); safety.restore(); }   // never from a finger (input.js)
        else if (G.chapter !== 2) fire = true;   // down there a stray click must not roar; X still fires
      }
      // No sonic blast in the maze: it is a stealth level, and the cannon would only wake everything.
      if (fire && G.phase === 'foot' && story.inMaze) hud.toast(tr('Ljudkanonen är tyst här nere. Den skulle väcka allt.', 'The sonic cannon stays quiet down here. It would wake everything.'));
      else if (fire && G.cam !== 'cockpit') doSonic();
      if (G.phase === 'foot' && input.consume('torch')) { foot.torchOn = !foot.torchOn; audio.click(foot.torchOn); }
      if (input.consume('call')) story.callSkiff();
      // Throw: hold (click, G or the Throw button) to see the arc, let go to throw.
      const held = G.phase === 'foot' && G.chapter === 2 && input.throwHeld;
      if (throwHeld && !held && G.phase === 'foot') {
        const s = story.maze.throwStone(camera);
        if (s) net.send({ k: 'throw', o: s.pos.toArray().map((v) => +v.toFixed(2)), y: +foot.yaw.toFixed(3), p: +foot.pitch.toFixed(3) });
      }
      throwHeld = held; story.maze.aiming = held;
    }
  }

  // ---- simulate
  skiff.update(dt, input);
  if (skiff.hit > 0.15 && G.time - lastHit > 0.3) { audio.thud(skiff.hit); shake = Math.max(shake, skiff.hit); lastHit = G.time; }
  skiff.hit = 0;
  foot.voice = G.phase === 'foot' && G.chapter === 2 ? voice : 0; story.maze.voiceOn = mic.on;
  if (mic.on && G.chapter === 3) { mic.stop(); hud.toast(tr('Mikrofonen är av nu. Här uppe lyssnar inget.', 'The microphone is off now. Nothing up here is listening.')); }
  if (G.phase === 'foot') foot.update(dt, G.time, input);
  if (G.phase === 'foot' && foot.fell) hud.toast(foot.fell !== 'fissure' ? tr('Du föll. Tillbaka till senaste säkra plats.', 'You fell. Back to the last safe spot.')
    : mobile ? tr('Klyftan är för bred att springa över. Skanna för att se bron, hoppa i fart eller svinga över med Rep.', 'Too wide to run across. Scan to see the bridge, take a running Jump, or swing over with Rope.')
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
    world.takeHidden(h); G.beacons++; audio.pickup(); net.send({ k: 'take', i: h.id }); hud.toast(tr(`Minnesfyr ${G.beacons} av 4: en röst från tiden före Klyvningen`, `Memory beacon ${G.beacons} of 4: a voice from before the Sundering`));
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
    camPos.lerp(v1, 1 - Math.exp(-dt * 5.5));
    camPos.y = Math.max(camPos.y, world.terrainHeight(camPos.x, camPos.z) + 1.2);
    camera.position.copy(camPos);
    shake = Math.max(0, shake - dt * 2.5);
    const sk = calm ? 0 : shake * 0.35 + skiff.boostT * 0.04;
    camera.position.x += (Math.random() - 0.5) * sk; camera.position.y += (Math.random() - 0.5) * sk;
    camera.lookAt(v2.copy(skiff.pos).addScaledVector(f, 9).setY(skiff.pos.y + 1.1));
    camera.fov = damp(camera.fov, 62 + skiff.speed * 0.24 + skiff.boostT * 10, 4, dt); camera.updateProjectionMatrix();
  }

  if (G.phase === 'foot') {
    // The maze narrows the view: lower FOV and a black vignette that closes further while chased.
    const maze = story.inMaze, T = TUNE.maze;
    const fov = maze ? (mobile && innerHeight > innerWidth ? T.fovPortrait : T.fov) : TUNE.foot.fov;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 5, dt); camera.updateProjectionMatrix(); }
    const chased = maze && story.maze.chasing && !calm;
    tunnel = damp(tunnel, chased ? T.tunnel.chasedClear : T.tunnel.clear, 3, dt);
    const k = (tunnel - T.tunnel.clear) / (T.tunnel.chasedClear - T.tunnel.clear);
    tunnelBlack = T.tunnel.black + (T.tunnel.chasedBlack - T.tunnel.black) * k;
    hud.tunnel(maze ? tunnel : null, tunnelBlack);
  } else hud.tunnel(null);
  world.update(dt, camera.position, story.cave);
  tools.update(dt, camera, shockPass);
  remotes.update(dt, G.time);

  // ---- network
  if (net.connected) { netT -= dt; if (netT <= 0) { netT = 1 / 15; sendState(); } }

  // ---- audio + HUD
  const noise = G.phase === 'foot' ? foot.noise : skiff.noise;
  audio.update(dt, { speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, abyss: world.state.abyss, power: skiff.power, maze: G.chapter === 2, engine: skiff.power * (G.phase === 'foot' ? clamp(1 - foot.pos.distanceTo(skiff.pos) / 40, 0, 1) : 1) });
  const { target } = story.update(dt);
  // Fright: the view shakes (the first scare, being caught) and jolts a little on each hard heartbeat.
  if (G.phase === 'foot' && G.chapter === 2 && !calm) {
    const L = story.maze.look, k = Math.max(L.shake, story.maze.jolt * 0.8, story.maze.shot.shake) + L.pulse * L.throb * 0.12;
    if (k > 0.01) {
      camera.position.x += (Math.random() - 0.5) * 0.09 * k; camera.position.y += (Math.random() - 0.5) * 0.07 * k;
      camera.rotation.x += (Math.random() - 0.5) * 0.03 * k; camera.rotation.z = (Math.random() - 0.5) * 0.05 * k;
    }
  }
  if (G.phase === 'foot' && G.chapter === 2) story.maze.shot.camera(camera);
  camera.updateMatrixWorld();
  // In the maze no distance marker, and no tool bars until one is used.
  hud.mark('marker', story.inMaze ? null : target, camera);
  const close = G.chapter === 2 && !!story.maze.shot.e;
  if (close) story.teachT = 0;
  document.body.classList.toggle('hush', G.chapter === 2 && story.maze.hushT > 0);
  document.body.classList.toggle('notools', story.inMaze && tools.scanCd <= 0 && tools.sonicCd <= 0);
  // A second, smaller marker on the nearest revealed beacon still to be picked up.
  let beacon = null, near = 90;
  if (G.chapter === 1 && G.phase === 'foot') for (const h of world.hiddens) {
    if (h.kind !== 'beacon' || !h.revealed || h.taken) continue;
    const d = h.mesh.position.distanceTo(foot.pos); if (d < near) { near = d; beacon = h.mesh.position; }
  }
  hud.mark('marker2', beacon, camera);
  // The hook the rope would grab.
  const aim = G.phase === 'foot' && (foot.aim || foot.aimFar);
  if (aim) v1.copy(aim).project(camera);
  const seen = aim && v1.z < 1, ret = $('reticle');
  ret.style.display = seen ? 'block' : 'none';
  if (seen) {
    ret.style.left = (clamp(v1.x, -0.94, 0.94) + 1) * 50 + '%'; ret.style.top = (1 - clamp(v1.y, -0.9, 0.9)) * 50 + '%';
    ret.classList.toggle('on', !!foot.rope); ret.classList.toggle('far', !foot.aim);
    ret.dataset.far = foot.aim ? '' : tr('utom räckhåll', 'out of reach');
  }
  const others = remotes.count;
  let stats = tr(`Portar ${G.gates} av ${world.gates.length}, fyrar ${G.beacons} av 4`, `Gates ${G.gates} of ${world.gates.length}, beacons ${G.beacons} of 4`);
  if (G.chapter === 2) stats = tr(`Stenar ${story.maze.stones.carried} av ${TUNE.maze.stone.carry}`, `Stones ${story.maze.stones.carried} of ${TUNE.maze.stone.carry}`);
  if (G.mode === 'clash' && others) stats += tr('. Rivaler: ', '. Rivals: ') + [...remotes.map.values()].map((r) => `${r.name} ${r.gates}`).join(', ');
  hud.update(dt, {
    speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, noise, abyss: world.state.abyss,
    scanCd: tools.scanCd / 3.5, sonicCd: tools.sonicCd / 0.9, frost: G.phase === 'lobby' ? 1 : 1 - skiff.ignition / 3, phase: G.phase,
    room: net.room ? tr(`${modeName(G.mode)}, rum ${net.room}, ${others + 1} uppkopplade`, `${modeName(G.mode)}, room ${net.room}, ${others + 1} online`) : '', stats,
  });
  if (touch) touch.setPhase(G.phase, {
    nearSkiff: G.phase === 'foot' && foot.pos.distanceTo(skiff.pos) < 7, rope: G.phase === 'foot' && (foot.zone.ropeOk?.(foot.pos) ?? true) && foot.zone.anchors.some((a) => a.distanceTo(foot.pos) < 80),
    pickup: G.phase === 'foot' && G.chapter === 2 && story.maze.stones.canPick(foot.pos), throwable: G.phase === 'foot' && story.inMaze && story.maze.stones.carried > 0, maze: G.phase === 'foot' && story.inMaze,
    call: G.phase === 'foot' && story.openSky && foot.pos.distanceTo(skiff.pos) > 12, flying: G.phase === 'drive' && skiff.flight,
  });
  document.body.dataset.phase = G.phase;

  // ---- look: ink, the dark-adapted eye, grade and tunnel vision
  const maze = G.phase === 'foot' && story.inMaze, hollow = G.chapter === 2;
  LOOK.uTime.value = G.time; LOOK.uEye.value.copy(camera.position);
  LOOK.uInk.value = hollow ? 3 : 1.2;
  LOOK.uInkLo.value = hollow || world.state.abyss > 0.6 ? 0.004 : 0.03; LOOK.uInkHi.value = hollow || world.state.abyss > 0.6 ? 0.06 : 0.2;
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
  shockPass.enabled = shockPass.uniforms.uW.value.some((w) => w.w > 0);
  setFlameScale(innerHeight * renderer.getPixelRatio(), camera.fov);

  input.endFrame();
  composer.render(dt);
}
renderer.setAnimationLoop(frame);
$('lobby-msg').textContent = '';   // we started: clear any early "failed to start" note

// Debug / test hooks (harmless in production; used by tests/smoke.mjs).
window.__aetheris = { G, skiff, foot, world, tools, net, remotes, input, camera, story, hud, renderer, mic, micUI, flipSwitch, exitSkiff, boardSkiff, doScan, doSonic, mazeLib,
  warp(z) { const x = centerX(z); skiff.pos.set(x, world.terrainHeight(x, z) + 2.4, z); skiff.vel.set(0, 0, 0); skiff.yaw = 0; camPos.copy(skiff.pos); } };
