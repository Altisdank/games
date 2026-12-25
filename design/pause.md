## Sound picks (audio-expert), paused 2026-12-17
- Done: `design/sound.md` (maze sound picks, CC0; all 39 short paths checked to exist). No code or asset files changed by this agent.
- Left: owner listens to the picks; copy and trim the chosen files into the project; wire them in `src/audio.js`; optional microphone feature (not designed beyond the note in sound.md).
- No browser or process left running. Game load not tested by this agent.

## Scarier creatures, near misses, dread, microphone (game-vfx-artist), paused 2026-12-17
Paused by the coordinator mid-work. All files pass `node --check`; the game has NOT been loaded in a browser since these edits and the smoke test was NOT run. Backups of the pre-edit files were kept in a scratch folder on the owner's PC (may be gone).

Done (code written, untested):
- `src/creatures.js` rewritten: Watcher (the Stare) ~2.8 m, stilt legs, wasp ribcage, floor-length arms with jointed fingers, long stretching neck, long skull with 4 amber eyes and a slack gaping jaw full of teeth, gums, throat. Blind (the Listener) ~4 m long, sagging starved body, spider limbs with elbows above the back, eyeless wrinkled head that is mostly jaw, ear flaps. Shared `maw()`, `headRig()` (twitches; 'sniff' brings the face to ~0.85 m of your eye), and `Drool` (verlet saliva strands between the teeth that thin as the jaw opens, hanging strands that drop, splats on the floor; `userData.drool` mesh is added to the hollow group).
- `src/stalkers.js`: new state 'sniff' (comes to an arm's length, lingers, leaves; sound/light within 3 m = chase), `keepOff` so a still silent player is never bumped, `summon()` (designed visit), `lunge()` (first scare), voice input `p.voice` (mic, radius 4-30 m), positional breathing, sniff/jaw/drool sounds, held-breath heartbeat, panic heartbeat.
- `src/tuning.js`: scent, voiceEar, sniff*, keepOff, holdDist, breathDist, voice.
- `src/audio.js`: procedural hooks named as in design/sound.md: blindBreath/watcherBreath(pan,vol,muffled,close), sniff, jaw('open'|'snap'), drool, holdBreath, panic, heartbeat(v, held), mazeEnter, mazeBed, ambLevel, drag; ambience bus `amb`; `outLevel()` analyser for the mic.
- `src/mazeRun.js`: `moments()`: entrance at row 7 (mazeEnter, dread), first scare at (<=8, 8) (w0 lunges and reaches through the bars, head turns to it, panic breathing/heartbeat), first visit in galleries (B2 summoned to sniff you); silence drops, duck while one is at your face; new warnings.
- `src/look.js`: `uThrob` uniform: red pulse with vessels at the screen corners (not yet driven from main.js).

Left:
1. main.js: drive `S.uThrob` from threat/panic and `uPulse` on every heartbeat when one lurks near; foot camera shake from `story.maze.jolt` (skip when reduced motion); tunnel squeeze from `dread`; torch gutter (`foot.gutter`, multiply torch power in playerOnFoot.js).
2. hud.js: radio line 'entrance' (say() ignores unknown keys, so nothing breaks now).
3. Microphone: new `src/mic.js` (opt-in button in lobby + HUD, getUserMedia only after click, echoCancellation, room calibration, threshold, game-output compensation via audio.outLevel(), meter, stop tracks on toggle off / end / pagehide, privacy text EN+SV), set `foot.voice` and `story.maze.voiceOn`.
4. Smoke test: the "caught: retry" check places a STILL player next to B2 (Blind) with the torch on; under the new rules that is safe, so it will fail: change it to W1 (Watcher sees the torch). Add checks: sniff near-miss (still = safe, moving = caught), mic default off / no getUserMedia on load, fake-stream mic hears, denied mic. Then run and look at screenshots; tune the creature looks.
5. Owner wishes still open: big dark rooms with a narrow bridge over a drop (sneak across), stones thrown down the drop lure a beast over the edge to die, others enraged; make pick-up/throw more obvious; wire design/sound-final.md files if present.

## Round 4: creature tuning, fear, microphone (game-vfx-artist), paused 2026-12-17
Paused by the owner mid-work. All files pass `node --check`. No browser or server left running by this agent.

Done and tested (quick smoke `SMOKE_QUICK=1` passed in full BEFORE the fear/mic edits; screenshots in tests/shots/maze/):
- Smoke check "caught: retry" now uses W1 (passes).
- Creatures tuned from screenshots: Stare drawn 1.25x, bigger skull/jaw, brighter eye halos up close; Listener with smaller dark ear flaps, wrinkled eyeless dome, nostril slits; darker gums, teeth faintly emissive in the dark. Sniffing now stops per kind (tuning.js `sniffStop`/`keepOff` in watcher/blind) so the face hangs ~0.8 m from your eye and they look you in the eye (before, bodies clipped through the camera).
- `e.off` flag in stalkers.js (tests switch creatures off).
- New `tests/maze-shots.mjs` (creature/fear screenshots; arg list: stare,sniff,watcher,chase,fear,bridge).

Written, only partly tested:
- `src/fear.js` (new): heartbeat rate by nearest path distance + panic, lub-dub sound, red throb at the screen edges (uThrob/uPulse, stronger in look.js, dark closes in on each beat), panting harder at every encounter (most the first), formant-synth gasps/cries/sobs/whimpers/moans (audio.js `vox`, `fearVoice`, `pant`), held breath silent. First scare: fear.scare(1), camera shake, grab (pulled 1.4 m toward w0). Caught: scare(0.85). Shake/pulse off with reduced motion (throb steady). Screenshot of throb and first scare checked; levels measured once (voices then raised x3, heartbeat x0.7: not re-measured). Nothing listened to.
- Torch gutter, dread tunnel squeeze, 'entrance' radio line wired.
- Microphone: `src/mic.js` (new) + panel in index.html + CSS (end of style.css): lobby button, HUD button, button on the pause screen; getUserMedia only on "Turn on"; calibration 2 s; sensitivity slider; meter with threshold; game-output leak raises the bar; tracks stopped on off/pagehide/chapter 3; privacy + headphones text EN/SV. Voice -> foot.voice -> stalkers. NOT run in a browser yet.
- smoke.mjs: new near-miss check and microphone checks (off on load, panel text, fake stream heard by B2, off stops tracks, denied). NOT run yet.

Left:
1. Run the full smoke test and maze-shots; fix whatever the new fear/mic code breaks. Re-measure voice/heartbeat levels.
2. Bridge rooms (big dim rooms, narrow bridge over a drop, lure a beast over the edge, others furious, obvious pick-ups) - not started.
3. Real sounds from design/sound-final.md (copy, trim, licences) and mute the pad music in the maze (audio.update: music gain must be 0 when inMaze) - not started.

## Round 4 test pass (2026-12-17)
Full smoke test passes; fear/stare shots checked. Fixed: missing mic panel CSS, mic test placement, voice-chase warning, stronger red throb. Left: bridge rooms, real sounds, maze music mute.

## Lag (2 players) + Ctrl+W, paused 2026-12-17
Paused by the owner. No game code changed, nothing committed; this note is the only edit. Tests not run.

Measured (headless Chromium, RTX 3050, 1920x930 canvas, uncapped frame rate, friend simulated by fed 'state' messages):

| Scene | fps | avg / p95 frame ms | draw calls |
|---|---|---|---|
| Drive, solo | 241-260 | 3.8-4.1 / 7 | 210 |
| Drive, 2 players | 246-248 | 4.0-4.1 / 7-11 | 238 |
| City on foot, 2 players | 251-261 | 3.8-4.0 / 12-13 | 79 |
| Maze, 2 players | 204-235 | 4.3-4.9 / 8-9 | 137-143 |

- Freezes: 3.1-3.4 s when a friend joins, 1.6-1.9 s when stepping out of the skiff. Shader programs grow 35 -> 56 -> 71 -> 91 over the run.
- Not measured: Intel UHD (the low-power flag still picked the NVIDIA card), the live site, real PeerJS with two machines, memory use.

Likely causes (from the code, fixes not tried):
1. Each remote skiff adds a SpotLight (`createSkiffMesh`); intensity 0 still counts, so every material recompiles on join and pays for it per pixel. Remove it from remote skiffs (remotePlayers.js).
2. `foot.light` / `torch.visible` toggle on exit/board changes the light count and recompiles. Keep lights visible, use intensity 0; maybe `renderer.compileAsync` at start.
3. `antialias: true` is wasted behind EffectComposer. `document.body.dataset.phase` is written every frame; HUD text too.
4. No automatic quality step-down yet (pixel ratio up to 1.5). `RemotePlayers.remove` does not dispose geometry/materials.

Ctrl+W, not started: make C the advertised sneak key (mazeRun.js lines 155 and 164, README, design/maze.md, EN+SV); Ctrl only when `safety.locked` (fullscreen + keyboard lock), in input.js `poll`; keep `beforeunload`; update the Ctrl check in tests/smoke.mjs (~line 209).

Profiling script: `tests/perf.mjs` (`node tests/perf.mjs <repo root> <port> low`). It was written for a Windows graphics card (`--use-angle=d3d11`): switch it to SwiftShader on a machine without one.

## Handover to a new session, 2026-12-25
Seven builder packages merged (see STATUS in `design/handover.md`). Notes that are easy to miss:
- The first stone now lies at cell 8,4, not 5,4.
- The number and kind of lights and every `castShadow` never change in play, and materials are made at load: otherwise shaders are built in play and the game freezes. `tests/shaders.mjs` guards it.
- `src/settings.js` holds reduced motion, volume, look speed and captions. Nothing else reads prefers-reduced-motion.
- `stalkers.kill(id)` sets `e.dead` only; do not set `e.off` too. When the drop tile `~` is added, `enemyOk('~')` must be false.
- Two browsers at once is the most a 4-core cloud machine manages. The lobby test once took over 60 s to open a page with another browser running.

## Second cloud session, 2026-12-25 (notes that are easy to miss)
- The depth shader for shadows is picked by the model the sun meets first after a change between single and instanced models, and it depends on that model's side and on whether its geometry has normals. `src/warmup.js` lists every kind of shadow caster and draws each once. A new kind of caster (another side, a geometry without normals, an instanced mesh with colours) is covered by itself; `tests/shaders.mjs` compares the list at the end of its route.
- The warm-up must draw into the same kind of target as play (the same edge-smoothing count), or the first sight of each new place still costs a long frame although no shader is built.
- The grid has 63 rows now. Take rows from the grid (`ENEMIES`, `GATES`, `CHECKPOINTS`, `EXIT`, `PITS`, `ROOMS`), never as numbers: two rooms were put in, and more may come.
- `enemyOk('~')` is false, `blocksBody('~')` is false: a drop stops no body and no stone, only the beasts' own walking. `floorAt(x, z, margin)` says whether there is floor under a point; the beasts' `roomAt` uses it, so nothing is pushed off a bank or a bridge.
- A stone over an edge calls `stones.onNoise(position, 'drop')`. `stalkers.hear(at, 'stone', true)` is the lure. `stalkers.onFell(e, at)` fires once when a body has landed; `mazeRun.onFell(id, at)` passes it on to the network.
- `foot.place()` makes the placed spot the place a fall returns to. A test that wants "came from the bank" has to stand on the bank for a frame and then set `foot.pos`.
- Sound distance goes by cells (4 m steps, 8 ways). A test that asks "heard at 2 m" on a cell border is asking about 4 m.
- At most two browsers at once on the cloud machine. A small script that hands out two slots (a lock file each) lets several builders share them without timeouts.

