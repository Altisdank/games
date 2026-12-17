// The thread through all three chapters: what to do now, where the marker goes, what to teach,
// what to hint when the player is stuck, the chapter changes, checkpoints and the ending.
import * as THREE from 'three';
import { centerX, STALL_Z, FISSURE_Z } from './world.js';
import { HX, HALL_Z, CLIMB_Z, EXIT_Y, buildHollow, buildHatch, buildFinale } from './hollow.js';
import { MazeRun, MAZE_HINTS, MAZE_TOUCH_HINTS } from './mazeRun.js';
import { TUNE } from './tuning.js';
import { sstep } from './util.js';
import { tr } from './i18n.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const caveFog = new THREE.Color(), black = new THREE.Color(0);

// The same nudges for touch screens, where there are no keys to name.
const TOUCH_HINTS = {
  ...MAZE_TOUCH_HINTS,
  stalled: ['Motorn är död i dimman. Tryck på Kliv ut och gå mot markören.', 'The drive is dead in the fog. Tap Exit and head for the marker.'],
  city: ['Markören är ljuspelaren. Håll in Rep och svinga dig dit.', 'The marker is the pillar of light. Hold Rope and swing there.'],
  swing: ['Vänd dig mot nästa avsats, håll in Rep och släpp när du är på väg upp.', 'Face the next ledge, hold Rope, and let go as you rise.'],
  climb: ['Titta upp mot kroken. Håll Rep och sedan Hoppa, så halar du upp dig.', 'Look up at the hook. Hold Rope, then Jump, and you reel yourself up.'],
  call: ['Tryck på Kalla. Svävaren hittar dig under öppen himmel.', 'Tap Call. The skiff can find you under an open sky.'],
  board: ['Gå fram till svävaren och tryck på Ombord.', 'Walk up to the skiff and tap Board.'],
  reboard: ['Det är för långt att gå. Tryck på Ombord.', 'It is too far to walk. Tap Board.'],
  flight: ['Håll in Upp för att stiga, Ner för att sjunka. Flyg in i ringarna mot ankaret.', 'Hold Up to climb, Down to sink. Fly the rings up to the anchor.'],
};

// Vesper's nudge per situation: [Swedish, English]
const HINTS = {
  ...MAZE_HINTS,
  drive: ['Följ markören. Portarna visar vägen mot graven.', 'Follow the marker. The gates lead the way to the trench.'],
  stalled: ['Motorn är död i dimman. Kliv ut med E och gå mot markören.', 'The drive is dead in the fog. Step out with E and head for the marker.'],
  city: ['Markören är ljuspelaren. Håll R eller höger musknapp och svinga dig dit.', 'The marker is the pillar of light. Hold R or the right mouse button and swing there.'],
  hatch: ['Bakom sockeln, ringen i golvet. Gå rakt in i den.', 'Behind the pedestal, the ring in the floor. Walk straight into it.'],
  swing: ['Vänd dig mot nästa avsats, håll in R och släpp när du är på väg upp.', 'Face the next ledge, hold R, and let go as you rise.'],
  climb: ['Titta upp mot kroken. Håll R och sedan mellanslag, så halar du upp dig.', 'Look up at the hook. Hold R, then space, and you reel yourself up.'],
  call: ['Tryck V. Svävaren hittar dig under öppen himmel.', 'Press V. The skiff can find you under an open sky.'],
  board: ['Gå fram till svävaren och tryck E.', 'Walk up to the skiff and press E.'],
  reboard: ['Det är för långt att gå. Kliv ombord igen med E.', 'It is too far to walk. Get back in with E.'],
  flight: ['Håll mellanslag för att stiga, C för att sjunka. Flyg in i ringarna mot ankaret.', 'Hold space to climb, C to sink. Fly the rings up to the anchor.'],
};

export class Story {
  constructor(d) {
    Object.assign(this, d);   // G, scene, world, foot, skiff, hud, audio, mobile
    this.hollow = buildHollow(this.scene);
    this.hatch = buildHatch(this.scene, this.world.relic.pos);
    this.finale = buildFinale(this.scene);
    this.maze = new MazeRun({ hollow: this.hollow, foot: this.foot, audio: this.audio, hud: this.hud, mobile: this.mobile });
    this.scene.add(this.foot.line);
    this.taught = new Set(); this.teachT = 0; this.teachText = '';
    this.best = 1e9; this.stuck = 0; this.key = ''; this.way = 0; this.caughtCount = 0; this.caughtBy = []; this.hintCount = 0;
    this.fade = null;
    this.foot.onRope = () => this.audio.rope();
    this.foot.onLand = (vy) => { if (vy < -9) this.audio.footstep(true); if (this.stage === 'maze') this.maze.loud('land'); };
  }

  // How the air looks inside the Hollow (null outside it).
  // Swing cave and climb: cold, open dark. The maze: black, close fog, only your torch (eased at the edges).
  get cave() {
    if (this.G.chapter !== 2) return null;
    const z = this.foot.pos.z, M = TUNE.maze, k = Math.min(sstep(HALL_Z + 4, HALL_Z - 8, z), sstep(CLIMB_Z - 12, CLIMB_Z + 2, z));
    return { fog: caveFog.setHex(0x12121a).lerp(black, k).getHex(), density: 0.009 + (M.fog - 0.009) * k, light: 1.1 + (M.ambient - 1.1) * k };
  }
  get stage() {
    if (this.G.chapter !== 2) return '';
    const p = this.foot.pos;
    return p.z > HALL_Z ? 'swing' : p.z >= CLIMB_Z ? 'maze' : 'climb';
  }
  get inMaze() { return this.stage === 'maze'; }
  // Rope hooks and the skiff call depend on where you stand.
  get openSky() { return this.G.chapter !== 2 && this.foot.pos.z > -780; }

  transition(fn) { if (!this.fade) this.fade = { t: 0, fn }; }
  teach(id, desktop, touch, secs = 9) {
    if (this.taught.has(id)) return;
    this.taught.add(id); this.teachText = this.mobile ? touch : desktop; this.teachT = secs;
  }

  enterHollow() {
    this.G.chapter = 2;
    this.hollow.group.visible = true; this.hatch.group.visible = false;
    this.foot.zone = this.hollow; this.foot.place(HX, 30, -4, 0);
    this.maze.reset();
    this.hud.say('hollow');
  }
  enterSky() {
    this.G.chapter = 3;
    this.hollow.group.visible = false; this.finale.group.visible = true;
    const z = -385, x = centerX(z);
    this.foot.zone = this.world; this.foot.place(x, this.world.groundAt(x, z, 50), z, Math.PI);
    this.foot.torchOn = false; this.way = 0;
    this.hud.warn(''); this.hud.say('sky');
  }
  callSkiff() {
    if (this.G.phase !== 'foot') return;
    if (!this.openSky) { this.hud.toast(tr('Svävaren kan inte nå dig här nere.', 'The skiff cannot reach you down here.')); return; }
    if (this.foot.pos.distanceTo(this.skiff.pos) < 12) return;
    const f = this.foot, x = f.pos.x - Math.sin(f.yaw) * 6, z = f.pos.z - Math.cos(f.yaw) * 6;
    const clear = this.world.wallFactor(x, z) < 0.2;
    this.skiff.call(clear ? x : f.pos.x + 3, clear ? z : f.pos.z, f.yaw);
    this.audio.callSkiff();
  }
  boarded() {
    if (this.G.chapter < 3) return;
    if (this.skiff.flight) return;
    this.skiff.flight = true; this.skiff.alt = this.skiff.pos.y; this.skiff.yaw = Math.PI; this.hud.say('flight');
  }

  caught(by) {
    this.caughtCount++; this.caughtBy.push(by.id);
    this.audio.caught(); this.audio.breath(); this.maze.fear.scare(0.85);
    this.maze.catchShot(by); this.taken = { t: 0.8, by };   // its jaws fill the view, then black
  }
  respawnAfter(by) {
    this.transition(() => {
      this.maze.respawn();
      this.hud.toast(by.kind === 'watcher' ? tr('Den såg ditt ljus. Försök igen, i mörkret.', 'It saw your light. Try again, in the dark.') : tr('Den hörde dig. Försök igen, tystare.', 'It heard you. Try again, quieter.'));
    });
  }

  finish() {
    this.G.won = true; this.audio.relic();
    const G = this.G, min = Math.floor((G.time - G.startTime) / 60), sec = String(Math.floor((G.time - G.startTime) % 60)).padStart(2, '0');
    $('end-stats').textContent = tr(
      `Skärvan bärgad, labyrinten överlistad, himlen läkt. Tid ${min}:${sec}, fyrar ${G.beacons} av 4, gånger tagen: ${this.caughtCount}.`,
      `Shard recovered, the maze outwitted, the sky mended. Time ${min}:${sec}, beacons ${G.beacons} of 4, times caught: ${this.caughtCount}.`);
    $('endcard').classList.add('show');
  }

  // Where to go now: { key, text, target }
  goal() {
    const { G, world, foot, skiff, mobile } = this;
    if (G.phase === 'cockpit') return { key: 'cockpit', text: tr('Väck svävaren', 'Wake the Aether-Skiff') };
    if (G.chapter === 3) {
      if (G.won) return { key: 'end', text: tr('Kärnankaret är helt. Utforska fritt.', 'The Core Anchor is whole. Explore freely.') };
      if (G.phase === 'foot') {
        if (skiff.summon || foot.pos.distanceTo(skiff.pos) < 14) return { key: 'board', text: tr('Gå ombord på svävaren', 'Board your skiff'), target: skiff.pos };
        return { key: 'call', text: mobile ? tr('Kalla på svävaren: tryck Kalla', 'Call your skiff: tap Call') : tr('Kalla på svävaren: tryck V', 'Call your skiff: press V') };
      }
      const f = this.finale;
      return { key: 'flight', text: tr('Flyg upp till kärnankaret', 'Fly up to the Core Anchor'), target: f.path[this.way] || f.goal };
    }
    if (G.chapter === 2) {
      const s = this.stage, p = foot.pos;
      if (s === 'swing') return { key: s, text: tr('Kapitel 2, Hålan där under: svinga dig över djupet', 'Chapter 2, The Hollow Below: swing across the deep'), target: p.z > -52 ? V(HX, 25, -62) : p.z > -106 ? V(HX, 17, -118) : V(HX, 1, -172) };
      if (s === 'maze') return this.maze.goal();
      const target = p.y < 11 ? V(HX, 13, -379) : p.y < 23 ? V(HX, 25, -342) : V(HX, EXIT_Y + 1.5, -386);
      return { key: s, text: tr('Klättra upp mot dagsljuset', 'Climb to the daylight'), target };
    }
    if (world.relic.taken) return { key: 'hatch', text: tr('Ankarskärvan är din. Gå ner genom ringen i golvet', 'The shard is yours. Go down through the ring in the floor'), target: this.hatch.pos };
    // Stepped out before the fog: the pillar is a long walk away, the skiff is right there.
    if (G.phase === 'foot' && skiff.pos.z > STALL_Z && foot.pos.z > -800) return { key: 'reboard', text: tr('Gå ombord på svävaren igen och flyg ner i graven', 'Get back in your skiff and drive down into the trench'), target: skiff.pos };
    if (G.phase === 'foot') return { key: 'city', text: tr('Till fots: hämta ankarskärvan vid ljuspelaren', 'On foot: take the Anchor Shard at the pillar of light'), target: world.relic.pos };
    if (G.cam === 'cockpit') return { key: 'launch', text: tr('Starta svävaren', 'Launch the skiff'), target: V(world.deck.x, world.deck.y + 2, world.deck.minZ - 8) };
    if (skiff.stalled && skiff.speed < 9) return { key: 'stalled', text: tr('Kliv ut och fortsätt till fots', 'Step out and continue on foot'), target: world.relic.pos };
    const gate = world.gates.find((g) => !g.passed && g.z < skiff.pos.z - 8 && skiff.pos.z - g.z < 130);
    const z = Math.max(STALL_Z - 20, skiff.pos.z - 90);
    return { key: 'drive', text: tr('Följ kanjonen ner i graven', 'Follow the canyon down into the trench'), target: gate ? gate.mesh.position : V(centerX(z), world.terrainHeight(centerX(z), z) + 4, z) };
  }

  // Short line of help for this very moment.
  context(g) {
    const { G, world, foot, skiff, mobile: m } = this;
    if (G.phase === 'cockpit') return m ? tr('Tryck på de tre tändspakarna', 'Tap the three ignition levers') : tr('Dra i tändspakarna: klicka på dem eller tryck <b>1</b> <b>2</b> <b>3</b>', 'Pull the ignition levers: click them or press <b>1</b> <b>2</b> <b>3</b>');
    if (G.phase === 'drive') {
      if (G.cam === 'cockpit') return m ? tr('För spaken framåt för att starta', 'Push the stick forward to launch') : tr('Håll in <b>W</b> för att starta', 'Hold <b>W</b> to launch');
      if (g.key === 'flight') return m ? tr('<b>Upp</b> och <b>Ner</b> styr höjden', '<b>Up</b> and <b>Down</b> set your height') : tr('<b>WASD</b> flyg, <b>mellanslag</b> stig, <b>C</b> sjunk', '<b>WASD</b> fly, <b>space</b> climb, <b>C</b> sink');
      if (skiff.stalled && skiff.speed < 9) return m ? tr('Magnetdimman har stoppat motorn. Tryck på <b>Kliv ut</b>', 'The EM fog has stalled the drive. Tap <b>Exit</b>') : tr('Magnetdimman har stoppat motorn. Tryck <b>E</b> för att kliva ut', 'The EM fog has stalled the drive. Press <b>E</b> to step out');
      if (world.crystals.some((c) => c.alive && skiff.pos.z - c.pos.z > 0 && skiff.pos.z - c.pos.z < 70 && Math.abs(skiff.pos.x - c.pos.x) < 14))
        return m ? tr('Tryck på <b>Ljudstöt</b> för att krossa glaset', 'Tap <b>Sonic</b> to break the glass') : tr('Tryck <b>X</b> eller klicka för att krossa glaset', 'Press <b>X</b> or click to break the glass');
      if (G.time - G.startTime < 60 && skiff.pos.z > -200) return m ? tr('Drifta i kurvorna, flöde ger fart, ljudstöten krossar kristall', 'Drift through bends, Flow boosts, the sonic pulse breaks crystal') : tr('<b>WASD</b> flyg, <b>mellanslag</b> drifta, <b>skift</b> flöde, <b>Q</b> skanna, <b>klick</b> eller <b>X</b> ljudstöt, <b>E</b> kliv ut', '<b>WASD</b> fly, <b>space</b> drift, <b>shift</b> Flow boost, <b>Q</b> scan, <b>click</b> or <b>X</b> sonic pulse, <b>E</b> step out');
      return '';
    }
    if (foot.pos.distanceTo(skiff.pos) < 7 && !skiff.summon) return m ? tr('Tryck på <b>Ombord</b> för att kliva in', 'Tap <b>Board</b> to get back in') : tr('Tryck <b>E</b> för att kliva ombord', 'Press <b>E</b> to board the skiff');
    if (g.key === 'city' && !world.hiddens[0].revealed && foot.pos.z > FISSURE_Z - 8 && foot.pos.z < FISSURE_Z + 40)
      return m ? tr('En klyfta. Tryck på <b>Skanna</b> för att se bron, eller svinga över', 'A fissure. Tap <b>Scan</b> to see the bridge, or swing across') : tr('En klyfta. Tryck <b>Q</b> för att se bron, eller svinga över med <b>R</b>', 'A fissure. Press <b>Q</b> to see the bridge, or swing across with <b>R</b>');
    if (this.inMaze) return this.maze.context();
    return '';
  }

  lessons(g) {
    const { G, foot } = this;
    if (G.phase !== 'foot') return;
    if (g.key === 'city') this.teach('run', tr('<b>Skift</b> springer, <b>mellanslag</b> hoppar (håll för längre hopp). <b>Piltangenter</b> eller klick för att se dig om', '<b>Shift</b> runs, <b>space</b> jumps (hold for longer). <b>Arrows</b> or click to look around'), tr('<b>Spring</b> och <b>Hoppa</b>. Dra till höger för att se dig om', '<b>Run</b> and <b>Jump</b>. Drag on the right to look around'), 7);
    if (foot.aim && this.teachT <= 0 && !this.inMaze) this.teach('rope', tr('Krok i sikte. Håll in <b>R</b> eller <b>höger musknapp</b> för att svinga, släpp för att flyga', 'Hook in sight. Hold <b>R</b> or the <b>right mouse button</b> to swing, let go to fly'), tr('Krok i sikte. Håll in <b>Rep</b> för att svinga, släpp för att flyga', 'Hook in sight. Hold <b>Rope</b> to swing, let go to fly'), 12);
    if (this.inMaze) this.maze.lessons((id, d, t, secs) => this.teach(id, d, t, secs));
    if (g.key === 'climb') this.teach('climb', tr('Håll <b>R</b> på en krok och sedan <b>mellanslag</b> för att hala upp dig', 'Hold <b>R</b> on a hook, then <b>space</b> to reel yourself up'), tr('Håll <b>Rep</b> och sedan <b>Hoppa</b> för att hala upp dig', 'Hold <b>Rope</b>, then <b>Jump</b> to reel yourself up'), 12);
  }

  update(dt) {
    const { G, world, foot, skiff, hud, maze, finale } = this;

    if (this.fade) {
      const f = this.fade; f.t += dt;
      if (f.t >= 0.7 && f.fn) { f.fn(); f.fn = null; }
      $('fade').style.opacity = f.t < 0.7 ? f.t / 0.7 : Math.max(0, 1 - (f.t - 1) / 0.8);
      if (f.t > 1.8) this.fade = null;
    }

    if (this.taken && (this.taken.t -= dt) <= 0) { const { by } = this.taken; this.taken = null; this.respawnAfter(by); }

    // ---- chapter changes and triggers
    this.hatch.group.visible = G.chapter === 1 && world.relic.taken;
    if (G.chapter === 1 && world.relic.taken && G.phase === 'foot' && Math.hypot(foot.pos.x - this.hatch.pos.x, foot.pos.z - this.hatch.pos.z) < 4) this.transition(() => this.enterHollow());
    let warn = '';
    if (G.chapter === 2) {
      const s = this.stage, p = foot.pos;
      maze.tick(dt, G.time, foot.camera);
      if (s === 'maze') {
        hud.say('maze');
        const r = maze.update(dt, !!this.fade || !!this.taken);
        warn = r.warn;
        if (r.caught) this.caught(r.caught);
      } else maze.idle(dt);
      if (s === 'climb') {
        if (p.z < CLIMB_Z - 4) hud.say('climb');
        if (p.y >= EXIT_Y - 0.1 && foot.grounded && p.z < -372) this.transition(() => this.enterSky());
      }
    }
    if (G.chapter === 3 && !G.won) {
      finale.update(G.time, false);
      if (G.phase === 'drive') {
        if (this.way < finale.path.length && skiff.pos.distanceTo(finale.path[this.way]) < 16) { this.way++; skiff.flow = Math.min(1, skiff.flow + 0.3); this.audio.gate(); }
        if (skiff.pos.distanceTo(finale.goal) < 26) this.finish();
      }
    } else if (G.won) finale.update(G.time, true);

    // a lesson from the caves above (the rope) does not follow you into the maze
    if (this.inMaze !== this.wasInMaze) { this.wasInMaze = this.inMaze; this.teachT = 0; }

    // ---- objective, marker, hints, lessons
    const playing = G.phase !== 'lobby';
    const g = playing ? this.goal() : { key: 'lobby', text: '' };
    hud.objective(g.text);
    const target = g.target && g.key !== 'cockpit' ? (g.key === 'city' || g.key === 'stalled' ? V(g.target.x, g.target.y + 3, g.target.z) : g.target) : null;
    const dist = target ? target.distanceTo(G.phase === 'foot' ? foot.pos : skiff.pos) : 1e9;
    if (g.key !== this.key) { this.key = g.key; this.best = dist; this.stuck = 0; }
    else if (dist < this.best - 3) { this.best = dist; this.stuck = 0; }
    else if (!maze.chasing) this.stuck += dt;
    if (this.stuck > TUNE.hintAfter && HINTS[g.key]) { this.stuck = 0; this.hintCount++; hud.radio(this.inMaze ? 'LAMPLIGHTER' : 'VESPER', ...((this.mobile && TOUCH_HINTS[g.key]) || HINTS[g.key])); }
    if (playing) this.lessons(g);
    this.teachT -= dt;
    hud.prompt(!playing ? '' : this.teachT > 0 && G.phase === 'foot' ? this.teachText : this.context(g));
    hud.warn(warn);
    hud.threat(maze.threat, this.inMaze, maze.stalkers.list.some((e) => e.sees));   // only a Watcher with your light in its eyes means Seen
    return { target: this.fade || G.won ? null : target };
  }
}
