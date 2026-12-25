# Report: plan check

## report
The sound plan is checked, corrected and committed: branch wt-sound, commit 748a4f6. Changed files: (temporary path) and (temporary path) No game code has been written and no sound files have been cut.

HOW IT WAS CHECKED
- I read the owner's wishes, the findings with their verdicts, the current sound, maze, stalker and story code, and the bridge room design.
- I measured the clips again and rendered nearly all recipes again with ffmpeg and numpy, including rows of steps, the echo and a laptop filter that removes everything under 200 Hz.
- NOBODY HAS LISTENED. The limiter and the browser are not modelled, so final gains still need a render in the browser.
- Estimated or calculated from other renders, not rendered: the volume-by-distance curve for breaths, the scrabbling before the fall, the new limiter compensation (about 0.7), and the low note under the checkpoint.

ERRORS IN THE FIRST PLAN, NOW FIXED
- All peaks were listed 3 dB too low, and a 5 ms fade-in shaved the hit off steps and stones. Levels are redone, and gains are now set by loudness, not peak.
- The limiter works from about -13 dBFS and would flatten nearly every step, snap and stone. The plan now moves its threshold to -6 and measures the compensation again.
- Breaths had no stated volume curve. With today's closeness factor on top they would be over 7 dB too loud at your face.
- Three of the six water drop cut points were off, by up to 0.3 s. Two of the three tongue clicks ring on and were chopped, so they get a falling envelope. The scare chord was 10 dB weaker on a laptop, so it has a new cut and rate.

RULES THAT WERE BURIED
- Sneaking is up 4 dB; it lay about 10 dB under the bed on a laptop.
- Running is down 2 dB, so that a chaser is heard through it.
- The stone's two takes were 5 dB apart and are now level. At 12 m it lies clearly over the ducked bed.
- Your own steps are almost without echo. The full echo sounds like someone walking behind you.
- The Listener hears every landing at 14 m, but a normal jump made no sound. It gets one.
- The scan inside the maze is not lowered, since the Listener hears it at 60 m.

SOUNDS THAT COULD BE MIXED UP
- Only Listeners fall, but the falling cry was the Stare's scream. The two beasts no longer share voice clips.
- These pairs shared a clip and are now separate: the false pebble and the Stare's claw, the checkpoint and the far knock, your boards and its joints.
- The "scrape behind you" was a false claw. It is now far-off stone grinding.

SOUNDS THAT WOULD WEAR OUT
- The bars played a 2.2 s rattle every 0.7 s, so three lay on top of each other. Now one full rattle at most every 2.8 s with short hits between.
- Sniffs, moans, scrape, drool, shriek and pebble (five in the whole maze) come less often. At most four howls play at once.

THE OWNER'S WISHES
- The first plan had cut his moan at the first scare; it is back (wish 11).
- The hand that grabs you now has a sound (wish 10).
- When you are caught, the breath at your ear now ends before the light returns. Otherwise it would be a false beast.
- Row numbers that the bridge rooms will shift are now described as places.

LICENCES
- The README now has proof for each used clip.
- I opened the pages of all seven rubberduck packs: each names him as author and says CC0.
- All 28 files under raw/free-sfx match the checksums in their collection's catalogue.
- Kenney's own pages refused the automatic check, so those six clips rest on the alvana-audio index. Ben Burnes' notice is quoted from the collection's licence notes, not from his own file.
- The three clips with unclear origin stay out.

STILL WEAK, FOR THE OWNER'S EARS
- snore_02 as breath, Monster Noise 7 as a moan, and one basic step sound for the whole maze.
- The single nose clip at your face, the pebble, and the falling cry built from a clip that fades quickly.

The README describes assets/audio/game/ and scripts/cut-sounds.mjs, which the build step still has to create. Graphify was queried before the work and updated after it (code graph only; documents are not included).

## wiring
Nothing to merge into other packages yet: only design/sound-final.md and assets/audio/README.md changed. These are requests, all to be called with `?.`; the SOUND build step gives the exact hunks. The first designer's list still stands except where it differs from this one.

MAZE, src/mazeRun.js
- `audio.mazeEnter()` on landing in the first chamber (row 1 to 2). `audio.hush(12)` once on first reaching row 6. Hold back the 'maze' and 'entrance' radio lines until the scare has settled.
- First scare: one jaw snap and one barsRattle, pan 0 (with settings.calm the creature's own pan). The grab sound needs no call: fear.js plays it.
- `A.mazeBed(level, depth)`, depth 0..1. CHANGED timers: scrape every 45-90 s and never within 20 s of a drag. Knock and drag from every 30 down to 14 s, silence drops from every 60 down to 35 s.
- End a silence exactly once: `const was = a.quiet; a.quiet = Math.max(0, was - dt); if (was > 0 && a.quiet === 0) A.drag(pan, 0.6, true);`
- idle(): replace `wind(0, 0)` and `mazeBed(0)` with `audio.caveAmbience?.(dt, 'swing' | 'climb', k)`.
- CHANGED: the long moan and the 2 s hush belong to the last room (first row after the last checkpoint C before E), not to row 38: the bridge rooms move it. Find it from the grid.
- A friend's stone: stoneHit at vol * 0.6.

MAZE, src/stalkers.js
- voice(): blindBreath, watcherBreath and now also sniff return their length in seconds. Take it out of the sound() callback with a fallback so that no timer becomes NaN.
- Breath: next = length + gap (chase 0.1-0.35 s, at the face 0.6-1.2 s, patrol 1-2 s).
- At the face: next sniff or jaw = length + 1 to 2.2 s, jaw never twice in a row. Searching: sniff every 3-5 s.
- CHANGED: watcherMoan every 9-16 s instead of 5-9 s. blindClick in a chase every 0.9-1.6 s.
- Pass `close` and `chase` to the breaths, and `close` to sniff and as the last argument of jaw.
- lunge(): quiet flag on go() so shriek and jaw are not doubled. barsRattle can still be called every 0.7 s: audio.js picks full or short.
- A shriek at most every 6 s per beast; if it finds you sooner, only the snap. audio.js cannot tell the beasts apart, so stalkers.js must keep the time per beast.
- Bridge: fallCry returns its length (about 1.8 s, scrabbling included, so no separate claws). bodyFall 0.7 s after it ends. Howls about 1 s after bodyFall, 0.4-1.2 s apart, nearest beasts first, four at most.

MAZE, src/playerOnFoot.js and src/story.js
- playerOnFoot.js: call onStep also while sneaking, every 1.8 m: `onStep(run, 'sneak' | 'walk' | 'run', surface)`.
- NEW, story.js line 55, onLand. A normal maze jump lands at about -4.5 m/s, is heard by the Listener at 14 m and is silent today: `this.foot.onLand = (vy) => { const m = this.stage === 'maze'; if (m || vy < -9) this.audio.footstep(vy < -9, m ? 'run' : undefined); if (m) this.maze.loud('land'); };`
- story.js enterSky(): `audio.wind(0, 0); audio.mazeBed(0);` once.
- story.js caught(): keep `audio.caught()` and drop `audio.breath()`. The timing relies on taken 0.8 s plus fade 0.7 s; tell SOUND if those numbers change.

CORE
- main.js: `foot.onStep = (hard, mode, surface) => audio.footstep(hard, G.chapter === 2 ? mode : undefined, surface)`. The torch key calls `audio.torch(on)`. setPaused calls `audio.setPaused(on)`. Volume goes through `audio.setVolume`.
- tools.js or main.js: scanPing must stay at full level in the maze. audio.js can see this from the `maze` flag, so no change is expected there.
- remotePlayers.js: `audio.friendStep(pan, vol)` every 2.6 m of a friend's movement; skip it when he sneaks or jumps far in one update.

UI
- index.html credits: rubberduck, Kenney, Ben Burnes, garsipal, Karoryfer Samples (CC0).
- mic.js (soundeng-11): hold the peak of outLevel(), falling 30 dB per second.

Lead or docs
- design/sound.md lines 3, 14 and 17 still name local PC folders. Replace them with "the owner's sound library" and add at the top: "Superseded by sound-final.md".
- design/scares.md S1 lets a breath come from nowhere. The sound plan gives it a real source (the caged Stare), or none.
