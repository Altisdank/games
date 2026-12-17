## Sound picks (audio-expert), paused 2026-12-17
- Done: `design/sound.md` (maze sound picks, CC0; all 39 short paths checked to exist). No code or asset files changed by this agent.
- Left: owner listens to the picks; copy and trim the chosen files into the project; wire them in `src/audio.js`; optional microphone feature (not designed beyond the note in sound.md).
- No browser or process left running. Game load not tested by this agent.

## Scarier creatures, near misses, dread, microphone (game-vfx-artist), paused 2026-12-17
Paused by the coordinator mid-work. All files pass `node --check`; the game has NOT been loaded in a browser since these edits and the smoke test was NOT run. Backups of the pre-edit files: C:\Users\haral\AppData\Local\Temp\claude\s\232888737354\scratchpad\ (may be cleared on reboot).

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
