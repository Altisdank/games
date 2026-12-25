# Report: build:maze

## built
Branch wt-maze, worktree (temporary path), three commits (6d9933a, 442dd2c, bcb3516). New files: src/hands.js (inside my area) and tests/movement.mjs.

PICK UP AND THROW (ui-1, writer-2, newplayer-3, director-3, camera-4, camera-9, camera-10, ui-14, my part of level-4):
- A left hand with the stone, visible with the torch on and off. It rises on pick-up, shows a second stone, draws back while aiming and flicks on the throw. It shrinks toward the eye at a wall and on upright screens. The throw starts from that hand.
- Every stone has a pulsing fleck. The nearest one within 6.5 m gets a chalk arrow with E (arrow only on touch), also in the dark.
- hud.prompt(text, true) while a stone is in reach.
- "Hold left click or G to aim, let go to throw" stays until thrown twice, also for the stone given back after a catch.
- Landing ring on floor, wall or roof. "Hands full" and "No stone in your hand" answers.

TEXTS AND HELP (director-1, writer-1, ui-2, newplayer-1/2/9/10/11/13, level-8, level-9/gameplay-9/qa-12, writer-5/7/8/10/11, ui-13, director-10, pacing-8):
- Chase text: "Run clear, then freeze", also for voice. The lesson agrees and differs for hearing and seeing beasts.
- Death text follows by.why. The two sleepers always say "throw a stone"; the others get their own hint after two catches in a row. After four, the way out is drawn silently.
- Hints by place (deep, last door, out), at most twice each, never while hiding. Scanner lesson plus "They heard the scan".
- Checkpoints only go forward.

DREAD AND SOUND CALLS (pacing-1/5/7/9/11/12, director-2, soundeng-4/12, sounddesign-6, and my half of sounddesign-8):
- The entrance starts on landing; the scare stays on row 8.
- Far moan from the last ledge, a parting call on row 38, and a low bed and wind in the swing cave and the climb.

CAMERA AND LIGHT (camera-2/6/7/14, access-12, lighting-1/4/14, perf-5, perf-6, art-7):
- During the grab, walking does nothing for 0.8 s and you are dragged to the bars. Eased ledge catch, softer bob, hand sway and tremble, torch strike.
- Calm is read live. light.visible is never touched. Camera far is 600 in the Hollow, 4000 outside.

MOVEMENT (newplayer-8, touch-12, physics-1/2/5/6/7/9, gameplay-4, my part of ai-2/gameplay-2/physics-3):
- Hopping at a run is heard as running. Climb-shaft numbers follow CLIMB_Z, and narrow platforms no longer break safeSpot (preparation for level-10/physics-10).

NETWORK AND STORY (gameplay-7/network-5/qa-4, security-10, sounddesign-12, director-8, director-11):
- maze.friendNoise, friendFell and onFell; ghost stones capped at 8 and 6 s.
- Four radio lines before the end card. scares.md now says what is built and what is cut.
- p.safe and reset(grace, cpRow) are passed to stalkers.

SAVE AND CONTINUE (director-9, gameplay-11, qa-2):
- saveRun(story), loadRun() and continueRun(story) are exported from src/story.js. Solo only. The button is in WIRING.

## dropped
- newplayer-13: the wider stone lure or longer search for sleepers (that is stalkers/tuning). The "start at the far end" idea was rejected by the verdict.
- level-4: moving the first stone. MAZE-A has already done it in maze.js.
- S6 in scares.md has no script; the ordinary near miss covers it and the file says so.
- camera-2: keeping the beast's body in its cage is in shots.js (LOOKS).
- art-7: a lit dark rope still glowed orange beside the torch, so I made it unlit (MeshBasicMaterial) with a twist texture.
- pacing-1: the hold-the-scare timer was not built, as the verdict says. A runner still gets the scare after about 3 s.
- Bridge rooms were not built.

## checked
- node tests/movement.mjs (about 4 s, plain Node): all checks pass. It covers 90 swing runs and 144 climb runs at 20/60/144 fps, a full climb to the exit at each frame rate, throwing against a wall, what is heard of you, teaching texts, the first scare, checkpoints, death texts, hints, and save and continue with broken saves. With the new colliders removed, two of its checks fail, so it does catch those faults.
- MAZE-A's tests/rules.mjs with my six files, using their uncommitted work at that time: all rules held. This was before my last small edits to ring, rope, hand and prompt.
- node --check: all files in src and tests pass.
- Four headless Chromium probe runs, no page errors. Two were on my worktree; two were on a scratch merge of CORE's main.js, UI's files, MAZE-A's files and mine.
- Screenshots I looked at: stone far and near with torch on and off, stone in hand, two stones, aiming with ring lit and dark, nose to the wall, the grab, continue, upright phone size, flight and the start of the ending.
- In the merged run: caught by the sleeper gave "It hears even a sneak this close. Throw a stone past the door...", a stone in the hand, "F lights the torch again", and holding and releasing G threw it.
- The number and kinds of lights were the same in the cockpit, the maze and the final flight.
- Graph: graphify update . was run in the worktree (its output is git-ignored).

Seen along the way: the sun's castShadow was on in the cockpit and off in the maze in the run on my worktree. My files never set it and I did not find where it is switched. The brief says castShadow must not change, so CORE or LOOKS should look.

## notVerified
- tests/smoke.mjs was not run (as instructed). It will fail on the end card until the hunk in WIRING is in, because the card now waits for the voices (32 s at most).
- No real person has played it: how scary the entrance is, how the 0.8 s grab feels, whether the hand sway is comfortable, whether the strike is too harsh near a beast.
- Nothing was listened to; I only know the sound calls are made.
- Real phones and touch: only a 390x700 window with the touch texts forced on. No multi-touch, no real GPU, no frame-time measurement.
- Co-op: friendNoise, friendFell and the friend's-shard goal were not tested with two players.
- The Continue button itself (WIRING) is untested. continueRun() was run in the real game, but called from a script.
- Calm mode is only checked in Node (no bob), not looked at.
- Swedish texts were written with care but not read by anyone else.
- The hint wording for W1, B2, W2 and B3 follows their routes on paper; not played.

## wiring
1) index.html (UI). Continue button.
OLD: <button id="solo" class="primary" data-sv="Vakna och spela ensam" data-en="Wake up and play solo">Wake up and play solo</button>
NEW: <button id="continue" class="primary" style="display:none" data-sv="Fortsätt där du var" data-en="Continue where you were">Continue where you were</button>
    <button id="solo" class="primary" data-sv="Vakna och spela ensam" data-en="Wake up and play solo">Wake up and play solo</button>

2) src/main.js (CORE).
OLD: import { Story } from './story.js';
NEW: import { Story, loadRun, continueRun } from './story.js';

3) src/main.js (CORE). Works after CORE's own change of begin().
OLD: $('solo').onclick = () => { G.mode = 'solo'; begin(); };
NEW: $('solo').onclick = () => { G.mode = 'solo'; begin(); };
// A saved solo run: the same start, then straight down to the last checkpoint.
$('continue').style.display = loadRun() ? '' : 'none';
$('continue').onclick = () => { const run = loadRun(); if (!run) return; G.mode = 'solo'; begin(); if (G.phase === 'cockpit') continueRun(story, run); };

4) src/main.js (CORE), start buttons locked while connecting.
CORE's version, OLD: for (const b of ['solo', 'create', 'join']) $(b).disabled = on && b !== id;
NEW: for (const b of ['continue', 'solo', 'create', 'join']) $(b).disabled = on && b !== id;
(Base version, OLD: for (const id of ['solo', 'create', 'join']) $(id).disabled = on;  NEW: for (const id of ['continue', 'solo', 'create', 'join']) $(id).disabled = on;)

5) src/main.js (CORE), whose shard it is (goal text).
OLD: function takeRelic(mine) {
  world.takeRelic();
NEW: function takeRelic(mine) {
  G.shard = mine ? 'me' : 'friend'; world.takeRelic();
and OLD: if (d.relic) world.takeRelic();
NEW: if (d.relic) { if (!world.relic.taken) G.shard = 'friend'; world.takeRelic(); }

6) src/main.js (CORE), footsteps. onStep now sends (hard, mode), mode 'sneak' | 'walk' | 'run', also outside the maze. CORE's version already takes a mode, but its default only applies when mode is missing, so outside the maze it must be dropped.
Base OLD: foot.onStep = (hard) => audio.footstep(hard);
CORE's OLD: foot.onStep = (hard, mode = story.inMaze ? foot.sound : undefined) => audio.footstep(hard, mode);
NEW for either: foot.onStep = (hard, mode) => audio.footstep(hard, story.inMaze ? mode : undefined);
If audio.footstep ignores mode, a sneak step sounds like a walk, so SOUND's version must be in the same merge.

7) src/main.js (CORE), stone count and rope for UI's setPhase.
OLD: flying: G.phase === 'drive' && skiff.flight,
NEW: flying: G.phase === 'drive' && skiff.flight, stones: story.maze.stones.carried, onRope: !!foot.rope,

8) tests/smoke.mjs (TEST). The card comes after four radio lines, 32 s of game time at most. In the check for 'reached the Core Anchor: ending card', put this line directly before it:
await page.waitForFunction(() => document.getElementById('endcard').classList.contains('show'), null, { timeout: 180000, polling: 200 });
Faster: await ev(page, () => { __aetheris.story.endT = 0.01; }); before the existing wait.

9) package.json (TEST or CORE), if wanted.
OLD: "test": "node tests/smoke.mjs",
NEW: "test": "node tests/movement.mjs && node tests/rules.mjs && node tests/smoke.mjs",
(needs MAZE-A's tests/rules.mjs)

10) design/maze.md line 152 (MAZE-A).
OLD: "Stop running. It follows your steps." (Blind chase)
NEW: "It follows your steps. Run clear, then freeze." (Blind chase)

No hunk needed:
- UI already does hud.prompt(text, big), "Run clears Sneak" (touch-1/input-5) and the new wording of the 'graven' radio line.
- MAZE-A already moves the stones, adds 'air' hearing, e.why, kill() and the freeze rule.
- CORE already uses maze.friendFell and maze.onFell. stones.onGhostHit is set by MazeRun, so main.js only has to call stones.throw(..., true).
- Still open with CORE unless already done: field-of-view boost and shockPass off when settings.calm (access-12).
- For whoever builds the bridge beasts: call story.maze.onFell?.(id) when one dies. Nothing calls it yet.
