// AETHERIS: THE CHRONO-DRIFT — Game 1 vertical slice bootstrap + game loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld, centerX, STALL_Z, FISSURE_Z } from './world.js';
import { Skiff, SKIFF_COLORS } from './vehicle.js';
import { OnFoot } from './playerOnFoot.js';
import { Tools, ShockwaveShader } from './tools.js';
import { GameAudio } from './audio.js';
import { Net, makeRoomCode, cleanCode } from './network.js';
import { RemotePlayers } from './remotePlayers.js';
import { input, initInput } from './input.js';
import { initTouchControls, isTouchDevice } from './touchControls.js';
import { Hud } from './hud.js';
import { clamp, damp } from './util.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const mobile = isTouchDevice();
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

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
if (!mobile) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.45, 1.05));
const shockPass = new ShaderPass(ShockwaveShader);
composer.addPass(shockPass);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  shockPass.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ game objects
const audio = new GameAudio();
const hud = new Hud(audio);
const myColor = Math.floor(Math.random() * SKIFF_COLORS.length);
const skiff = new Skiff(world, SKIFF_COLORS[myColor]);
scene.add(skiff.group);
const foot = new OnFoot(world, camera, mobile);
foot.onStep = (hard) => audio.footstep(hard);
const tools = new Tools(scene, world, audio);
const remotes = new RemotePlayers(scene, world);
const net = new Net();
initInput(canvas);
const touch = mobile ? initTouchControls(canvas, $('touch')) : null;

const G = { phase: 'lobby', cam: 'cockpit', mode: 'solo', time: 0, gates: 0, beacons: 0, done: false, name: 'Drifter' };
const camPos = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const ray = new THREE.Raycaster();
let shake = 0, netT = 0, lastHit = 0;

// ------------------------------------------------------------------ lobby
const lobby = $('lobby'), lobbyMsg = $('lobby-msg');
let mode = 'coop';
for (const b of document.querySelectorAll('.mode')) b.addEventListener('click', () => {
  if (b.disabled) return; mode = b.dataset.mode;
  document.querySelectorAll('.mode').forEach((m) => m.classList.toggle('sel', m === b));
});
if (params.get('room')) $('code').value = cleanCode(params.get('room'));

function begin() {
  lobby.classList.add('hide'); document.body.dataset.phase = 'cockpit';
  G.phase = 'cockpit'; G.name = ($('name').value || 'Drifter').slice(0, 14);
  audio.start(); hud.say('wake');
  hud.objective('Wake the Aether-Skiff');
}
$('solo').onclick = () => { G.mode = 'solo'; begin(); };
$('create').onclick = async () => {
  audio.start(); lobbyMsg.textContent = 'Opening a room…';
  for (let tries = 0; tries < 3; tries++) {
    try { await net.host(makeRoomCode()); G.mode = mode; wireNet(); begin(); showShare(); return; }
    catch (e) { lobbyMsg.textContent = e.message; if (!/in use/.test(e.message)) return; }
  }
};
$('join').onclick = async () => {
  const code = cleanCode($('code').value);
  if (code.length !== 4) { lobbyMsg.textContent = 'Enter the 4-letter room code your friend sent.'; return; }
  audio.start(); lobbyMsg.textContent = `Joining ${code}…`;
  try { await net.join(code); G.mode = 'coop'; wireNet(); begin(); net.send({ k: 'hello', c: myColor, n: G.name }); }
  catch (e) { lobbyMsg.textContent = e.message; }
};
function shareUrl() { const u = new URL(location.href); u.searchParams.set('room', net.room); return u.toString(); }
function showShare() {
  hud.toast(`Room ${net.room} is open — share the code or tap the room tag to copy an invite link`);
}
$('room').onclick = () => { if (!net.room) return; const t = location.protocol === 'file:' ? net.room : shareUrl(); navigator.clipboard?.writeText(t).then(() => hud.toast('Invite copied: ' + t), () => hud.toast(t)); };
$('mute').onclick = () => { audio.setMuted(!audio.muted); $('mute').textContent = audio.muted ? 'SOUND OFF' : 'SOUND ON'; };

// ------------------------------------------------------------------ networking glue
const MODE_NAMES = { coop: 'CO-OP EXPEDITION', clash: 'DRIFT & CLASH', hunted: 'HUNTED SURVIVAL', solo: 'SOLO' };
function wireNet() {
  net.onClosed = () => { hud.toast('Host left — you are drifting solo now.'); for (const id of [...remotes.map.keys()]) remotes.remove(id); };
  net.onMessage = (d) => {
    switch (d.k) {
      case 'hello':
        if (!remotes.map.has(d.id)) hud.toast(`${d.n || 'A drifter'} joined the expedition`);
        remotes.ensure(d.id, d.c).name = d.n || 'Drifter';
        if (!d.re) net.send({ k: 'hello', re: 1, c: myColor, n: G.name });
        if (net.isHost) net.send({
          k: 'welcome', mode: G.mode, shattered: world.crystals.filter((c) => !c.alive).map((c) => c.id),
          revealed: world.hiddens.filter((h) => h.revealed).map((h) => h.id), taken: world.hiddens.filter((h) => h.taken).map((h) => h.id), relic: world.relic.taken,
        });
        break;
      case 'welcome':
        G.mode = d.mode; hud.toast('Joined: ' + MODE_NAMES[d.mode]);
        d.shattered.forEach((id) => world.shatter(world.crystals[id]));
        d.revealed.forEach((id) => world.reveal(world.hiddens[id]));
        d.taken.forEach((id) => world.takeHidden(world.hiddens[id]));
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
            skiff.addImpulse(v3.copy(dir).multiplyScalar(34 / (1 + along / 40))); shake = 1; hud.toast('Sonic hit!');
          }
        }
        break;
      }
      case 'shatter': tools.shatterById(d.i); break;
      case 'take': { const h = world.hiddens[d.i]; if (h && !h.taken) { world.takeHidden(h); G.beacons++; audio.pickup(); } break; }
      case 'relic': if (!world.relic.taken) finish(false); break;
      case 'bye': { const r = remotes.map.get(d.id); if (r) hud.toast(`${r.name} left`); remotes.remove(d.id); break; }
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
  sw.userData.on = true; sw.material.color.setHex(0x4be3ff); sw.position.y += 0.03;
  skiff.ignition++; audio.click(true); audio.ignite(skiff.ignition);
  if (skiff.ignition >= 3) { world.openDoor(); hud.say('ignite'); G.phase = 'drive'; hud.objective('Launch — follow the canyon toward the sun'); }
}

function exitSkiff() {
  if (skiff.speed > 9) { hud.toast('Slow down to step out'); return; }
  const side = skiff.yaw + Math.PI / 2;
  let x = skiff.pos.x - Math.sin(side) * 3.2, z = skiff.pos.z - Math.cos(side) * 3.2;
  if (world.wallFactor(x, z) > 0.25) { x = skiff.pos.x + Math.sin(side) * 3.2; z = skiff.pos.z + Math.cos(side) * 3.2; }
  skiff.occupied = false; G.phase = 'foot'; G.cam = 'foot';
  foot.enter(x, z, skiff.yaw); foot.pos.y = world.groundAt(x, z, skiff.pos.y + 1);
  camera.fov = 72; camera.updateProjectionMatrix();
  if (!mobile) hud.toast('Click to look around · F torch · E board');
}
function boardSkiff() {
  if (foot.pos.distanceTo(skiff.pos) > 7) return;
  if (document.pointerLockElement) document.exitPointerLock();
  foot.leave(); skiff.occupied = true; G.phase = 'drive'; G.cam = 'chase'; camPos.copy(camera.position);
}

function doScan() {
  const o = G.phase === 'foot' ? v1.copy(foot.pos).setY(foot.pos.y + 1.4) : v1.copy(skiff.pos);
  if (tools.scan(o, true)) net.send({ k: 'scan', o: o.toArray().map((v) => +v.toFixed(1)) });
}
function doSonic() {
  let o, d;
  if (G.phase === 'foot') { d = camera.getWorldDirection(v2); o = v1.copy(camera.position).addScaledVector(d, 0.8); }
  else { d = v2.set(0, 0, -1).applyQuaternion(skiff.group.quaternion); o = v1.copy(skiff.pos).addScaledVector(d, 3.5); }
  if (tools.fireSonic(o, d, true)) {
    net.send({ k: 'sonic', o: o.toArray().map((v) => +v.toFixed(1)), d: d.toArray().map((v) => +v.toFixed(3)) });
    if (G.phase === 'drive') skiff.vel.addScaledVector(d, -3.5);
    shake = Math.max(shake, 0.5);
  }
}
function finish(mine) {
  world.takeRelic(); audio.relic(); hud.say('relic'); G.done = true;
  if (mine) net.send({ k: 'relic' });
  hud.objective('Anchor Shard recovered');
  setTimeout(() => $('endcard').classList.add('show'), 9000);
}
$('endcard').onclick = () => $('endcard').classList.remove('show');

// ------------------------------------------------------------------ main loop
const timer = new THREE.Timer();
function frame() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  G.time += dt;
  input.poll();
  const playing = G.phase !== 'lobby';

  // ---- actions
  if (playing) {
    if (input.consume('mute')) $('mute').onclick();
    if (G.phase === 'cockpit') {
      for (let i = 0; i < 3; i++) if (input.consume('sw' + i)) flipSwitch(i);
      if (input.click) {
        ray.setFromCamera(input.click, camera);
        const hit = ray.intersectObjects(skiff.group.userData.switches, false)[0];
        if (hit) flipSwitch(hit.object.userData.sw);
      }
    } else {
      if (input.consume('exit')) G.phase === 'drive' ? (G.cam === 'chase' && exitSkiff()) : boardSkiff();
      if (input.consume('scan')) doScan();
      let fire = input.consume('sonic');
      if (input.consume('click')) {
        if (G.phase === 'foot' && !mobile && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
        else fire = true;
      }
      if (fire && G.cam !== 'cockpit') doSonic();
      if (G.phase === 'foot' && input.consume('torch')) { foot.torchOn = !foot.torchOn; audio.click(foot.torchOn); }
    }
  }

  // ---- simulate
  skiff.update(dt, input);
  if (skiff.hit > 0.15 && G.time - lastHit > 0.3) { audio.thud(skiff.hit); shake = Math.max(shake, skiff.hit); lastHit = G.time; }
  skiff.hit = 0;
  if (G.phase === 'foot') foot.update(dt, G.time, input);
  if (foot.fell) hud.toast('The fissure spat you back out.');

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
  for (const h of world.hiddens) if (h.kind === 'beacon' && h.revealed && !h.taken && h.mesh.position.distanceTo(me) < 3.2) {
    world.takeHidden(h); G.beacons++; audio.pickup(); net.send({ k: 'take', i: h.id }); hud.toast(`Memory beacon ${G.beacons}/4 — a voice from before the Sundering`);
  }
  if (!world.relic.taken && G.phase === 'foot' && foot.pos.distanceTo(world.relic.pos) < 4.5) finish(true);
  if (playing) {
    const z = me.z;
    if (G.cam === 'cockpit' && skiff.pos.z < world.deck.minZ - 3) { G.cam = 'chase'; camPos.copy(camera.position); hud.say('launch'); hud.objective('Thread the resonance gates · reach the trench'); }
    if (z < -185) hud.say('crystal');
    if (z < -270) hud.say('salt');
    if (z < -540) { hud.say('descent'); hud.objective('Descend. Stay quiet.'); }
    if (z < -790) hud.say('trench');
    if (z < STALL_Z - 6) { hud.say('stall'); if (!G.done) hud.objective('On foot: find the Anchor Shard in the drowned city'); }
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
    const sk = shake * 0.35 + skiff.boostT * 0.04;
    camera.position.x += (Math.random() - 0.5) * sk; camera.position.y += (Math.random() - 0.5) * sk;
    camera.lookAt(v2.copy(skiff.pos).addScaledVector(f, 9).setY(skiff.pos.y + 1.1));
    camera.fov = damp(camera.fov, 62 + skiff.speed * 0.24 + skiff.boostT * 10, 4, dt); camera.updateProjectionMatrix();
  }

  world.update(dt, camera.position);
  tools.update(dt, camera, shockPass);
  remotes.update(dt, G.time);

  // ---- network
  if (net.connected) { netT -= dt; if (netT <= 0) { netT = 1 / 15; sendState(); } }

  // ---- audio + HUD
  const noise = G.phase === 'foot' ? foot.noise : skiff.noise;
  audio.update(dt, { speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, abyss: world.state.abyss, power: skiff.power, engine: skiff.power * (G.phase === 'foot' ? clamp(1 - foot.pos.distanceTo(skiff.pos) / 40, 0, 1) : 1) });
  let prompt = '';
  if (G.phase === 'cockpit') prompt = mobile ? 'Tap the three holo-switches' : 'Flip the holo-switches — click them or press <b>1</b> <b>2</b> <b>3</b>';
  else if (G.phase === 'drive') {
    if (G.cam === 'cockpit') prompt = mobile ? 'Push the stick forward to launch' : 'Hold <b>W</b> to launch';
    else if (skiff.stalled && skiff.speed < 9) prompt = mobile ? 'EM fog — drive stalled. Tap <b>EXIT</b>' : 'EM fog — drive stalled. Press <b>E</b> to step out';
    else if (G.time < 60 && skiff.pos.z > -200) prompt = mobile ? 'DRIFT through bends · FLOW to boost · SONIC breaks crystal' : '<b>WASD</b> fly · <b>Space</b> drift · <b>Shift</b> Flow boost · <b>Q</b> scan · <b>Click</b>/<b>X</b> sonic · <b>E</b> exit';
  } else if (G.phase === 'foot') {
    if (foot.pos.distanceTo(skiff.pos) < 7) prompt = mobile ? 'Tap <b>BOARD</b> to re-enter the skiff' : 'Press <b>E</b> to board the skiff';
  }
  hud.prompt(prompt);
  const others = remotes.count;
  let stats = `GATES ${G.gates}/${world.gates.length} · BEACONS ${G.beacons}/4`;
  if (G.mode === 'clash' && others) stats += ' · RIVALS ' + [...remotes.map.values()].map((r) => `${r.name} ${r.gates}`).join(', ');
  hud.update(dt, {
    speed: G.phase === 'foot' ? 0 : skiff.speed, flow: skiff.flow, boost: skiff.boostT, noise, abyss: world.state.abyss,
    scanCd: tools.scanCd / 3.5, sonicCd: tools.sonicCd / 0.9, frost: G.phase === 'lobby' ? 1 : 1 - skiff.ignition / 3, phase: G.phase,
    room: net.room ? `${MODE_NAMES[G.mode]} · ROOM ${net.room} · ${others + 1} online` : '', stats,
  });
  if (touch) touch.setPhase(G.phase, G.phase === 'foot' && foot.pos.distanceTo(skiff.pos) < 7);
  document.body.dataset.phase = G.phase;

  input.endFrame();
  composer.render(dt);
}
renderer.setAnimationLoop(frame);

// Debug / test hooks (harmless in production; used by tests/smoke.mjs).
window.__aetheris = { G, skiff, foot, world, tools, net, remotes, input, camera, flipSwitch, exitSkiff, boardSkiff, doScan, doSonic,
  warp(z) { const x = centerX(z); skiff.pos.set(x, world.terrainHeight(x, z) + 2.4, z); skiff.vel.set(0, 0, 0); skiff.yaw = 0; camPos.copy(skiff.pos); } };
