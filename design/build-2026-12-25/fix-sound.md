# Report: fix:sound

## built
Nobody has listened: the machine has no speakers. Everything here is judged from the code, from renders through the game's own buses (`tests/sound.mjs`) and from plain Node runs of the real `stalkers.js`, `maze.js` and `fear.js`. Defect numbers are those of the audit of the sound package.

Changed: `src/audio.js`, `src/sounds.js`, `src/fear.js`, `scripts/cut-sounds.mjs`, `tests/sound.mjs`, `assets/audio/README.md`, `design/sound.md`, `design/sound-final.md`, `design/scares.md`. No sound file changed: the cutter still makes the same 52 files, byte for byte. No text the player reads changed.

**The defects**
- **5, mended.** Cause: `loop()` in `audio.js` never set a speed, so both beds played at 1, while the plan and the cutter's filters are for 0.8 and 0.85. Decided by the plan. One table now, `LOOP_RATE` in `src/sounds.js` (bed 0.8, deep 0.85, wind 1): the player plays at it and the cutter filters by it. Test: part 4 reads the speed and the loop points off the playing sources. The tuning mode did not cover loops; now it does: each loop alone (the drone under it silenced), one whole round at its speed, loudest 400 ms on the table's level. At speed 1 and with the old gains the loops alone read -35.3 and -32.5, so this is the measure the first build's gains fit best. Gains: bed 0.09 to 0.0864, deep 0.125 to 0.11. Levels, now and before, measured the same way:

  | LUFS | now | before |
  |---|---|---|
  | bed loop alone, loudest / average | -36.0 / -40.2 | -35.3 / -39.5 |
  | deep loop alone, loudest / average | -33.0 / -36.8 | -32.5 / -35.3 |
  | bed with its drone, loudest / average | -34.4 / -36.9 | -34.0 / -36.4 |
  | deep with its drone, loudest / average | -32.0 / -35.0 | -31.2 / -33.8 |
  | bed with wind, average (on a laptop) | -36.4 (-40.6) | -36.2 (-40.0) |
  | deep with wind, average (on a laptop) | -34.4 (-39.1) | -33.8 (-38.3) |

  So the beds are lower in pitch (the upper one a major third, the deep one a minor third) and, with their drones, 0.5 and 1.2 dB quieter on average. The last two rows move about 0.3 dB from run to run with where the loops happen to start.
- **7, mended.** Cause: `fear.js` counted the 6 s whenever the nearest beast in the whole maze was caged or an unaware sleeper, however far off. It now counts only within 16 m along the floor, where fear begins, and starts again every time you come back. Test: part 9, the real `Fear` with distances from the real maze. Ring: 1 after 8 s at the landing, 1 on reaching the bars, 0.5 after 10 s there, 1 away, 1 back; his heart 0.47, then 0.36. Before: 0.56, 0.5, 0.5, 0.5, 0.5.
- **8, mended.** `shatter(v = 1)` and `pickup(v = 1)` scale every part by v. Test: part 10, the same sound at a quarter of the volume: -11.2 and -11.3 dB (the scan, which always took it: -11.3; not -12, because a computed tone that is quieter dies away more slowly). Before: 0.0 and 0.0. The callers already pass the volume: nothing to wire.
- **9, mended.** Cause: the cue came 9.5 s after the scare and only within 23 m along the floor. Run in Node with the real `stalkers.js`, `maze.js` and `fear.js`: one who stays gets it; one who sneaks, walks or runs on never does. Neither of the audit's two fixes is enough alone: at 4 s a walker is already 24 m off, and at 9.5 s he is 50 m off. So both: the cue is at 4 s (as his moan dies, before the chord), and it carries 40 m. It is still never a false one: only from the caged Stare, alive, within 40 m. The same Node run now: staying 8 m, sneaking 16 m, walking 24 m, running 32 m from the cage, all at 4.0 s. Test: part 8. Its stand-in for the beasts now keeps the rule of `Stalkers.sound` (nothing beyond the range), and the cage falls behind at each pace along the real way out.
  One thing more, by measurement and not by ear: at 4 s he pants hardest, and his panting is the same kind of sound as that breath and about 5 dB louder (-29 against -34). So while the cage breathes he starts no pant of his own for 1.3 s (one expression in `fear.js`, where the cue is played). Rendered for a walker with the cage to his left, in that ear, over the 1.2 s of the breath: the breath -36.0, everything else -28.2 (mostly his heart, which lies lower); above 300 Hz, where the breath is, -36.3 against -35.4. A pant in that second would have added about -32 there (reckoned from the pant's own level, not rendered). Test: part 8, "not while the cage breathes". If the owner misses his panting there, take the expression out.
- **14, mended.** `drool()` lets one drop sound every 1.8 s. Test: part 6, thirty drops in 3 s: 2 sound, with the files and without. Before: 30.
- **16, mended.** Measured first: the half second of the drip read -50.0 with the drip and -50.3 without it. The drip now goes past the ambience, as the drag that ends a silence does (`drip(pan, vol, after)`): -40.1. Test: part 7.
- **18, mended in my files.** `design/sound-final.md`, "As built": it no longer says every row is wired; it says which rows had no caller and which "How often" values the callers did not keep, and where to read what has been wired since. Its numbers are today's. Its first-scare scene has the breath at 4 s and 40 m. `design/scares.md`: S1 is what the landing does now, S2 has what follows the scare. `design/sound.md`: superseded, in its first line; the three lines with local folders say "the owner's sound library". The line in the handover is the lead's.

**The test, `tests/sound.mjs`**
- Thirteen numbered parts. Every question to the page goes through one function: a throw, or no answer in time, is one FAIL, the page is replaced and the next part runs. Proved with a copy that had a throw put into part 5 and a wait that never ends into part 7: 2 FAIL, every other part ran.
- At your face is now where a sniffing beast stops (2.5 and 2.6 m, read from `tuning.js`), with the closeness that distance gives: the breath must be on the plan's own curve, at least 7 dB over the same breath at 8 m, and dry (nothing left of it once it has ended). Snorts and jaw at the face must be dry too.
- The build check is per file: the desktop build's file list and the phone build's copy must each name `assets/audio/game` and nothing else under `assets/`.
- A missing file is a real 404 for `snore.mp3`: the Listener's breath becomes the computed one, the Stare's stays its clip. Files that decode to silence are tried as well.
- The loop speed (defect 5), and that each loop goes round inside its padding.
- Also: each computed body is held to its clip (14 dB under to 7 over); checkpoint, rope and the catch are measured without files; gate, pick-up, relic and the scan outside the maze must lie between -28 and -22; the first scare is measured with the shriek ahead and from the right; the lengths the callers wait for are checked with files and without; the limiter is measured with a held tone; half volume is checked on one single take.
- The first play of every measurement now comes 0.3 s into the render. Before that the limiter has not settled: at 0.1 s a short sound read up to 1.7 dB low. The table's gains were set with that reading, so short sounds now read 0.1 to 0.7 dB over their targets. Not set again.
- Part 1 prints, as a line to read and not as a check, the sounds that nothing in `src/` calls. Today: `howl`, `fallCry`, `bodyFall`, `stoneDrop`, `boardCreak`, `playerFall`, and no step on a wet surface.

**Found on the way**
- A loop that decoded to silence was taken as loaded: the bed would have played at half and the wind not at all. `Sounds.add` now refuses it like any other file (test: part 13).
- `jaw()` returned nothing. It returns its length, as agreed (below).
- The number after the limiter (0.785) does not give "a quiet tone comes out as it went in": the tone it was set with was dying away. A held tone comes out 0.65 dB up. Left as it is (see dropped).

**Agreements with the other packages: my side**
- `sniff`, `jaw`, `blindBreath` and `watcherBreath` return seconds in every path, 0 when nothing was played. So do `howl`, `fallCry`, `bodyFall`, `boardCreak`, `stoneDrop` and `playerFall`. Test: part 6, with the files and without.
- `Fear.busy`: true while cues of a scare are still waiting. From the first scare that is 11 s; after a catch 2.4 s. An encounter alone does not set it.
- `audio.inMaze` stays a field (now named in the constructor). No method is needed.
- The six bridge sounds exist, play a clip with a computed fallback (`playerFall` is computed only, as the plan has it) and have their rows in the test.

## dropped
- **The wind's gain** stays 0.11. The tuning mode says 0.0842: its loudest gust is 2.3 dB over the table, its average 2.6 under. Its speed did not change, it is the guide out, and at the exit it already lies under the deep bed. Needs ears.
- **Levelling the computed bodies to their clips.** They lie from 12.5 dB under (the Listener's clicks) to 5.7 dB over (the chord). That is a mixing job of its own for 46 bodies. It matters when files fail, and for the first seconds of a continued run, before the files are in.
- **The 0.785 after the limiter.** Every level in the table is measured after it, so the mix is right. Changing it to give exactly nothing would move every sound 0.65 dB.
- **Setting the table's gains again** after the first play was moved to 0.3 s: at most 0.7 dB, inside the 2.5.
- **The disk fallback of the loader** (the desktop program): cannot be tried here.
- **The raw copies of the three clips of unclear origin** are still in `assets/audio/raw/`. They are not used and not shipped. Taking them out of a public repo is the lead's call.

## checked
All browser runs went through the slot keeper, one browser at a time.
- `node tests/sound.mjs`, before any change: 127 ok, 0 FAIL, "all sound checks passed", 54 s.
- The test against the game as it was (the old `src/` and `scripts/` in a copy outside the repo; the test as it stood before its last check, the one on his panting, was added): 134 ok, 12 FAIL, exit 1. The twelve: the loop speed; the lengths, with files and computed (two checks); the saliva; the drip; the breath from the cage (two checks); the ring by the cage and by the sleeper (two checks); `Fear.busy`; a friend's volume; files that decode to silence.
- The finished test against the game as it is: 147 ok, 0 FAIL, "all sound checks passed", exit 0, about 65 s.
- A copy of the test with two faults put in (not kept): 2 FAIL ("steps: stopped: ... made to fail", "the landing: stopped: no answer in 20 s"), all parts after them ran, exit 1.
- `node tests/sound.mjs --tune` with the fixes in: "bed ... gain 0.09 -> 0.0864", "deep ... gain 0.125 -> 0.110", "wind ... gain 0.11 -> 0.0842"; with the new gains "0.0864 -> 0.0864" and "0.11 -> 0.110".
- A copy of `scripts/cut-sounds.mjs` writing outside the repo, with the speeds read from `src/sounds.js`: 52 files compared with the shipped ones, 0 differ.
- Node, the real `stalkers.js`, `maze.js` and `fear.js`, the breath after the first scare, four paces: as it was, 1 of 4 gets it; as it is, 4 of 4 (distances above).
- Node, `Fear` with a stand-in for the sound, his pants round that breath: as it was, one begins while it sounds (16 pants in 14 s); as it is, none (14 in 14 s; the last before it at 3.48 s, the next at 5.3 s).
- Node, `Fear` alone: ring 1, 1, 0.5, 1, 1; heart 0.472, 0.362; busy false, true for 11.0 s, true, false; 10 of 10 cues of the first scare carry the mark.
- `node tests/rules.mjs`: 93 ok, 0 FAIL, "all rules hold". `node tests/movement.mjs`: 51 ok, 0 FAIL, "all good".
- `node --check` on `src/audio.js`, `src/sounds.js`, `src/fear.js`, `src/soundCredits.js`, `scripts/cut-sounds.mjs`, `tests/sound.mjs`: all pass.
- `JOBS=1 node tests/run.mjs watcher caught` (the smoke sections with the first scare, a catch and a near miss), on the finished code: 2 tests, 7 checks, 0 failed, 51 s.
- `graphify update .` before and after.

## notVerified
- How anything sounds. The listening list at the end of `design/sound-final.md` stands. The beds at their planned speed, the breath from the cage 4 s after the scare with his panting held for it, and the drip after the landing are the three things I changed that only ears can judge.
- The game itself in a browser, apart from the two smoke sections named above. The test loads the sound modules, not the game, so no caller is tested: what MAZE-FIX and the lead wire is theirs to run.
- The desktop program reading files from disk, a real iPhone, Safari.
- Co-op by ear: a friend's glass and beacon now follow his distance in the render; two machines were not used.

## wiring
Nothing here is needed for my side to work; every call can be made with `?.`.

**MAZE-FIX, `src/stalkers.js` and `src/mazeRun.js`** (as agreed; these are the exact signatures)
- `sniff(pan, vol, muffled, close = 0)` returns seconds: 0.3 to 1.5 with the file (one to three snorts, two times in three a long one after them), 1.0 to 1.4 computed, 0 when too far to hear.
- `jaw(pan, vol, kind = 'open', muffled = false, close = 0)` returns seconds: open about 0.65 (computed 0.5), snap 0.22 (computed 0.2), and 0 when too far to hear or when a snap is asked for within 0.5 s of the last.
- `blindBreath(pan, vol, muffled, close = 0, chase = false)` and `watcherBreath(...)` return seconds: 3.1 and 1.65 (computed 2.6 and 2.5), in a chase 0.74 and 0.64 (computed 0.75), 0 when too far.
- With closeness above 0.3 all four are dry. At the stop distance by straight line closeness is 0.6: enough.
- `this.fear.busy` (a getter on `Fear`) for the radio lines: true from the first scare until its last cue has started, 11 s.
- `resumeAt()`: `this.audio.inMaze = true;` is right as a field.
- For the lead to weigh, not asked for: while a beast sniffs at you closeness is 0.6 to 0.8, never 1. It stops at 2.5 m and keeps 1.9 m, and closeness is 1 at 1 m. So the breath at your face is 3 dB under the table's level (-25.1 and -24.2 against -22 and -21). If the table's level is wanted at the face, `sound()` in `stalkers.js` would count from the stop distance: `clamp(1 - (near - 2.5) / 4, 0, 1)`. Needs ears.

**The lead, bridge rooms.** Lengths are with the files (they vary 6 % with the speed drawn), then computed. All return 0 when nothing was played.
- `boardCreak(pan, vol)`: 0.46 s (every fourth is only the thud, about 0.14 s); 0.3. The player's own: dry, a little echo. Table level -28 at volume 1, louder than a step.
- `stoneDrop(pan, vol)`: 3.0 s; 2.8. It dips the ambience to half for 2.5 s by itself.
- `fallCry(pan, vol, muffled)`: 1.9 s, the scrabbling included; 1.8. It dips the ambience to 0.3 for 9 s by itself.
- `bodyFall(pan, vol)`: 1.56 s; 0.45.
- `howl(kind, pan, vol, muffled)`, kind 'blind' or 'watcher': 1.46 s and 1.61 s; 1.5. A fifth howl within 4 s is dropped and returns 0.
- `playerFall()`: 1.2 s, computed only: his cry and the air rushing up. Cut to black when it ends.
- Wet steps work: `footstep(hard, mode, 'wet')` plays `wet-1` to `-3` at -34 (walk), -30 (run) and -42 (sneak). They need a mode, so today they can only sound in the maze. Places: the swing cave, where the drips are (the plan's own choice), and the banks by the drop if a cell is ever marked wet. For the swing cave, in `src/main.js`:
  - old: `foot.onStep = (hard, mode) => audio.footstep(hard, story.inMaze ? mode : undefined);`
  - new: `foot.onStep = (hard, mode) => { const cave = G.chapter === 2 && story.stage === 'swing'; audio.footstep(hard, story.inMaze || cave ? mode : undefined, cave ? 'wet' : undefined); };`
- `tests/sound.mjs` now reads the real maze in the page: the sealed Watcher in `ENEMIES`, `START`, `stepToExit`, `distanceField`, and `TUNE.maze` (walk, run, sneak, breathDist, sniffStop). If the bridge rooms move the cage, the distances follow it. If one of these names goes, parts 8 and 9 say so in one FAIL each.

**The lead, docs**
- `design/handover.md`, "All sound is still computed in code": the maze plays 52 recorded files, with every computed sound kept as the fallback.
