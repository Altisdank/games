# Report: check:ai

## built
Branch wt-ai, 4 commits: 7b00f6a and df192fa from the builder, 3f0a9f9 and 70d4064 from this review. Files: src/stalkers.js, src/tuning.js, src/maze.js, tests/rules.mjs, design/maze.md.

FIXED IN REVIEW
- Beasts could be pushed into a niche while squeezing past you (seen with B2 at 15,23). They now need floor they are allowed to walk on. This also stops them being pushed onto any other tile enemyOk refuses, so '~' in the bridge rooms is covered once enemyOk excludes it.
- A stone landing after a retry (your own, still in the air when you were caught, or a friend's) used up the wait before the grace. It still lures, but no longer starts the clock. Your own jump, scan or sonic does.
- A jump landing after a stone still counted as "lured": the beast could not smell you and e.why could say 'touch'. It now counts as your own sound.
- The 6 s without smelling after a retry now counts from your first step, like the grace. Before, it ran out while you stood and read.
- The first scare could be silent when the last known distance was stale (seen in the browser after a teleport). The shriek now always plays at full strength.
- design/maze.md: no longer promises that no beast ever stays near you (a sleeper does if you stand at its post), and has the exact rule for the grace clock.

BUILT, READ AND FOUND RIGHT
- ai-1: silent for 0.3 s and a charge stops at your face, smells and leaves.
- ai-2/gameplay-2/physics-3 (tuning part): blind.hear.air = 14.
- ai-4 + pacing-3: 0.8 s close, then 0.35 s of any movement and it snaps; for 2.2 s it hears everything within 4.5 m. Running still escapes.
- ai-5 + pacing-2: 3 s grace waits for the first step or light, at most 12 s. No unsummoned smelling on 'C' (p.safe, or read from the grid if it is not passed).
- ai-6: runs on at chase speed for up to 4 s after losing you.
- ai-7: lit or loud in a niche with a chaser right outside for 1.2 s = caught.
- ai-8/gameplay-8/writer-7: e.why = 'light' | 'sound' | 'voice' | 'touch'.
- ai-9: blocked for 1 s on the way to a sound = it searches there.
- qa-11: separate e.dead, one kill(id).
- gameplay-10: 6 s without smelling after a retry.
- level-1/director-4: reset(grace = 0, fromRow = -1).
- level-2 + level-3: B3 walks the outer ring, the direction flips, keepOff is 1.4.
- level-4: first stone at (8,4). level-5: checkpoints at (4,34) and (12,34). level-6: stones at (11,15), (12,15), (5,35), (11,35). level-7: the verdict's lured version.
- soundeng-6/sounddesign-3: the next breath waits for the returned length, fallback 2.6 / 2.5 s. soundeng-10/sounddesign-8: one shriek in lunge.
- tests/rules.mjs: plain Node, about 5-10 s, covers all of the above plus the review fixes for niches, the grace clock and the scare.

## dropped
- pacing-10 (cut).
- pacing-2's growing smell cooldown: the verdict says it is not needed.
- soundeng-10's 1.9x gain on the shriek: the contract says volumes are 0..1, so lunge passes 1. The first scare is about 4.6 dB quieter than the old accidental double shriek until SOUND makes it louder.
- ai-1 at a fixed 1.9 m: a beast that ran right up to you eases back to 1.9 m while it smells; walking past is 1.4 m.

## checked
- node tests/rules.mjs: all rules hold after the last change, and in 4 runs in a row before it. At 20 and 30 frames a second (before the review fixes) all held. At 144 one check gave 11/12 instead of 12/12: hopping at a Listener. It should become as loud as running once MAZE-B keeps the last grounded sound in the air. The niche check fails when the fix is taken out, as it should.
- node --check passes on all four code files; checkMaze() finds no problems.
- Random runs in Node with every beast awake, before and after the niche fix. About 400 random still, dark spots, 150 s each with stones thrown about: never caught. The only beasts that stayed for the whole time were sleepers whose post the player stood at; otherwise the longest was 31 s. 300 wild players (sneak, walk, run, light, scan): e.why always valid. No beast in a niche after the fix.
- Sleeper b1 gets home past a still player in the corridor in all 12 positions tried.
- Browser, on a copy with wiring hunks 1-5 applied, no page errors: E picks up the stone at (8,4); a Listener charging from 9 m stops 2.5 m from a frozen player; sneaking away from its face = caught, with "It heard you. Try again, quieter."; retry at (9,17) with b1 gone and the grace waiting; walking into W1 in the dark = 'touch' with its new text. Walking in, the first scare plays one shriek, one jaw and one rattle, plus the beast's own slam at the bars.
- Screenshots looked at: the frozen face, the retry and the first scare. Nothing cuts into the camera.
- All hunks marked "applied and run" below matched their old text exactly once in this branch.
- graphify was not rebuilt here. Update it after the merge.

## notVerified
- How any of it feels or sounds: fear, the pause between breaths, the single shriek, whether 0.8 s is enough for a real person to read the warning.
- The full smoke test was not run. It needs hunk 5.
- fromRow and e.why do nothing in the game until MAZE-B wires them. Without hunk 1, a retry also brings the dead back.
- Until SOUND adds a short chase breath, a chasing beast breathes only about every 2.6 s.
- rules.mjs moves a point through the maze for most checks; only the hop check uses the real player code. Bodies and audio are stubs.
- Swedish text was only read, not shown on screen.

## wiring
1. src/mazeRun.js, respawn() (MAZE-B). Applied and run.
old: this.stalkers.reset(TUNE.maze.grace);
new: this.stalkers.reset(TUNE.maze.grace, this.cp[1]);   // sleepers behind this checkpoint stay away
Leave `this.stalkers.reset();` in MazeRun.reset() as it is (new run: everyone back, the dead too).

2. src/mazeRun.js, update() (MAZE-B). Applied and run.
old: niche: this.hollow.inNiche(p), voice: f.voice || 0 }
new: niche: this.hollow.inNiche(p), safe: tileAt(c, r) === 'C', voice: f.voice || 0 }

3. src/mazeRun.js, moments() (MAZE-B). lunge() plays only the shriek, so keep exactly one jaw and one rattle here, straight ahead. Applied and run.
old: this.audio.jaw(0.6, 1, 'snap'); this.audio.barsRattle(0.6, 1);
new: this.audio.jaw(0, 1, 'snap'); this.audio.barsRattle(0, 1);
(In calm mode there is no forced turn: use the creature's own pan there instead of 0.)

4. src/story.js, respawnAfter(). Applied and run. by.why must be read before respawn(), which clears it.
old:
      this.maze.respawn();
      this.hud.toast(by.kind === 'watcher' ? tr('Den såg ditt ljus. Försök igen, i mörkret.', 'It saw your light. Try again, in the dark.') : tr('Den hörde dig. Försök igen, tystare.', 'It heard you. Try again, quieter.'));
new:
      const why = by.why;   // read before respawn(), which clears it
      this.maze.respawn();
      this.hud.toast(why === 'light' ? tr('Den såg ditt ljus. Försök igen, i mörkret.', 'It saw your light. Try again, in the dark.')
        : why === 'touch' ? tr('Du gick rakt in i den. Lyssna efter andetagen.', 'You walked into it. Listen for its breath.')
        : tr('Den hörde dig. Försök igen, tystare.', 'It heard you. Try again, quieter.'));

5. tests/smoke.mjs, first stone (~line 237). The hunk was applied, and the same step (stand at 8,4, press E) worked in the browser; smoke.mjs itself was not run.
old: await cell(5, 4, 0, 1, 0);
new: await cell(8, 4, 0, 1, 0);

6. src/audio.js (SOUND), no exact hunk: stalkers.js now passes a 5th argument to blindBreath and watcherBreath.
old: blindBreath(pan, vol, muffled, close = 0) {
new: blindBreath(pan, vol, muffled, close = 0, chase = false) {
old: watcherBreath(pan, vol, muffled, close = 0) {
new: watcherBreath(pan, vol, muffled, close = 0, chase = false) {
With chase true: a short breath, about 0.7 s in all. Both must return their length in seconds. watcherShriek at volume 1 is now the whole first scare: about 1.9x louder than one shriek today equals the old double.

7. Whoever kills a beast (next package): call stalkers.kill(id). It sets e.dead only, and the body disappears at the next update, so call it at the end of the fall. design/bridge.md still says `e.dead = e.off = true`; do not set off, since reset() clears it. When '~' is added, make enemyOk('~') false: that also keeps beasts from being pushed off a bank while squeezing past you.

8. Release/CI, optional: run `node tests/rules.mjs` before the smoke test.
