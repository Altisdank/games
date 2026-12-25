# Second look: MAZE, middle third (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# out-maze-b: second look, 38 rows (middle third of MAZE)

How I know: everything is **read** in the merged code at commit 7d5d167, unless a line says **probe**
(a short plain-Node run of the real `src/stalkers.js` with stubbed bodies, or arithmetic on `src/maze.js`).
I ran no test file and no browser. "tests/… covers it" means I read the check, not that I ran it.
While I worked, somebody else changed `src/warmup.js` and `tests/perf.mjs` in the working tree; none of the files below.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| camera-6 | BUILT | src/playerOnFoot.js:256-257, 288-293, 118, 272 | Catch stores the eye's offset and eases it out over 0.25 s, height first; cleared in place() and on a fall. Physics untouched. No test covers it; feel not seen. |
| camera-7 | BUILT | src/playerOnFoot.js:280-285 | Bob amplitude is damped, sneaking has its own 2 cm phase, none with reduced motion. Sneak steps now call onStep('sneak') in the maze: sound only. |
| director-10 | BUILT | src/mazeRun.js:105-113, 138-140; src/story.js:311-315 | Count pauses under a warning, in a niche, with one close, or while a free beast sniffs, investigates, searches or chases. Sleeper hint 25 s, others 60 s, two each. |
| director-11 | CUT | design/scares.md:7-10, 41, 47, 52, 75 | S3, S4, S5 and S7 are marked cut, as decided. Built anyway: S8, the parting call on row 38 (src/mazeRun.js:207-208, 343-344). |
| director-14 | NOT BUILT | src/maze.js:9-10, 46-49; src/hollow.js:97 | No drop or bridge tile, rows 34-37 unchanged, one floor slab. Only hooks wait: stalkers.kill, maze.onFell (set in src/main.js:291, never fired), friendFell. |
| director-5 | NOT BUILT | src/tuning.js:26; src/stalkers.js:133 | Waits for the bridge room. A Watcher still senses only light, running and stones (`p.sound === 'run' ? S.hear.run : 0`); no place needs the torch. |
| director-7 | NOT BUILT | src/maze.js:47-49, 65; src/mazeRun.js:148, 154 | b4's room still copies b1's and idle() still hides every beast at the shaft (`e.mesh.visible = false`). Added only: parting call on row 38, wind in the climb. |
| director-8 | BUILT | src/story.js:43-49, 187-196, 295-298; src/main.js:486 | Four radio lines answer the year question; the card waits for them, 32 s at most. Beacon toast no longer promises a voice. No line per beacon. |
| director-9 | BUILT | src/story.js:52-94, 108, 148, 158, 183, 188; src/mazeRun.js:289-293; src/main.js:167-168; index.html:64 | Saved on entering the Hollow, on landing, at each checkpoint and catch, under the sky; solo only; cleared at the end. Button wired; its click never run in a browser. |
| gameplay-11 | BUILT | src/story.js:72-94; src/mazeRun.js:289-293 | Continue wakes the skiff, takes the shard, enters on foot, sets the checkpoint after the reset, skips passed moments, restores time, beacons, catches. tests/movement.mjs:196-210 covers it in Node. |
| gameplay-12 | NOT BUILT | src/stones.js:113-116; src/maze.js:83-85 | `lost = s.pos.y < -25` then `this.drop(s)`, no onNoise. No drop tile; enemyOk knows only walls, bars, niches. audio.stoneDrop exists (src/audio.js:309), nothing calls it. |
| gameplay-2 | BUILT | src/playerOnFoot.js:278 | In the maze, airborne above walk + 1 m/s counts as 'run'. tests/rules.mjs:70-90 covers it. MAZE-A also made 'air' heard at 14 m (src/tuning.js:27), against this verdict's advice. |
| gameplay-4 | BUILT | src/mazeRun.js:300-304, 162, 306; src/main.js:458 | A hand origin inside a wall or bars cell falls back to the eye's x and z; the arc and the friend get the same origin. tests/movement.mjs:118-125 covers it. |
| gameplay-7 | BUILT | src/story.js:219-224; src/main.js:258, 353 | Hatch goal only on foot and after 'reboard'; friend's-shard text; the stalled marker aims at the hatch once the shard is gone. |
| input-5 | BUILT | src/touchControls.js:85, 92 | Run clears the Sneak latch unless flying (`!B.sneak.dataset.fly`). Not cleared on respawn, which the verdict allows. No real phone used. |
| level-10 | PARTLY | src/hollow.js:63, 96-108, 145, 150-153; src/mazeRun.js:61, 354; src/maze.js:5 | In: safeSpot stays on narrow platforms, shaft and walkable follow CLIMB_Z, wind scale from EXIT_FIELD. Missing: split floor, drop tile, stone 'drop', guidance avoiding it; CLIMB_Z still a literal. |
| level-12 | NOT BUILT | src/maze.js:49-52; src/stalkers.js:60-64 | No second room, no fall state, no fury. Only kill() and the pose fields e.fall, e.howl, e.fury in src/creatures.js wait for it. |
| level-3 | BUILT | src/stalkers.js:51, 249, 261-267, 269-276, 318-325; src/tuning.js:26-27 | Blocked patrols reverse their round (e.dir), keepOff is 1.4 for both kinds, B2's route unchanged. tests/rules.mjs:148-153 covers it. No picture of a body passing at 1.4 m. |
| level-5 | BUILT | src/maze.js:46; src/mazeRun.js:119 | Row 34 is '####C#######C####'; a checkpoint only counts on a later row (`r > this.cp[1]`), so the save cannot move back. |
| level-6 | BUILT | src/maze.js:27, 47; src/mazeRun.js:253-255 | Stones lie at (11,15), (12,15), (5,35), (11,35); the aim lesson says 'past the door, a little up'. tests/rules.mjs:166-176 covers the throws. |
| level-7 | BUILT | src/stalkers.js:81, 148, 223, 250 | A stone sets e.lured, sight or hearing clears it, no sniff while investigate && lured, and a blocked investigate turns to search after 1 s. tests/rules.mjs:133-146. |
| lighting-4 | BUILT | src/playerOnFoot.js:297-298, 308, 310 | Dark-sight light drawn back to min(1.6, near) and dimmed to 0.4 at the wall. No picture taken. LOOKS added a sniff side light (src/shots.js:92-97), not judged here. |
| network-5 | BUILT | src/story.js:219-224; src/main.js:258, 283, 353 | The FIXNOTE's own form: hatch goal below 'reboard', on foot only. A friend's take still plays Vesper's shard line for everybody (src/main.js:353); no toast. |
| newplayer-10 | BUILT | src/mazeRun.js:15-22, 30-31, 39, 99-103 | Rows 26-33 'deep' naming both dangers, rows 34-36 'lure', past row 36 'Get out' with no hint. Touch table has the same keys. tests/movement.mjs:180-183. |
| newplayer-11 | BUILT | src/mazeRun.js:247-249, 318-323, 29, 111 | Lesson on rows 9-10 says the hearing ones hear it; 'They heard the scan.' shows only the first time a free Blind is in chase after a scan. |
| newplayer-13 | PARTLY | src/mazeRun.js:42-55, 269-277, 285, 120; src/story.js:180-184 | In: hint per beast after two catches in a row (sleepers at once), silent route after four, reset at a new checkpoint. Missing: wider lure or longer search for sleepers. |
| newplayer-4 | BUILT | src/mazeRun.js:174-178, 186, 215 | Dread starts on landing, lunge stays on row 8, safety toast gone, light warning held back for w0. A slow lit player still wakes it early: defect 3. |
| newplayer-8 | BUILT | src/playerOnFoot.js:185-188, 240, 266, 118; src/hollow.js:107, 148 | Auto release sets spent and caps the rise at 4 m/s; spent clears only on landing or place(); each climb hook needs the ledge before it. tests/movement.mjs:74-111. |
| pacing-4 | CUT | src/mazeRun.js:168-209 | No S5 or S7 code, as decided. The parting call on row 38 (S8) was built under another row. |
| pacing-5 | BUILT | src/mazeRun.js:214; src/tuning.js:43 | 'Something is coming' shows only with the visitor inside 16 m along the floor (a literal equal to warnDist). The safety toast is dropped. |
| pacing-8 | BUILT | src/mazeRun.js:128, 138-140; src/story.js:311 | No 24 m rule: pauses in a niche, under a warning, or with one close. Progress is still straight-line (optional part), so the detour to the sleeper counts: defect 9. |
| perf-5 | BUILT | src/playerOnFoot.js:120-121, 111-114 | leave() turns both lights to intensity 0; no code writes light.visible. tests/movement.mjs:139-142 covers it. Shader counts after the merge not measured. |
| perf-6 | BUILT | src/story.js:140, 146, 156 | Camera far is 600 in the Hollow and 4000 under the sky, also after Continue. Draw-call gain not measured after the merge. |
| physics-10 | NOT BUILT | src/hollow.js:138, 141, 97, 150-153 | `fallen: (p) => (p.y < -25 ? 'deep' : '')`, the 1.3 m lift and the single slab remain. Only safeSpot clamps to half the width, which returns you to mid-bridge. |
| physics-3 | BUILT | src/playerOnFoot.js:278; src/tuning.js:26-27; src/stalkers.js:133 | Hopping at run speed is 'run' for both kinds (by speed, not by remembered take-off sound: same effect). land stays 14 m. |
| qa-4 | BUILT | src/story.js:219-224 | As gameplay-7: on foot with the shard gone you get the friend's-shard hatch text, so the hole is closed. The proposed goal-key test was not written. |
| sounddesign-12 | BUILT | src/stones.js:109; src/mazeRun.js:72, 311-314; src/remotePlayers.js:110-113; src/main.js:275, 286, 292-295 | Friend's stone is heard (0.7, muffled) and, unlike the FIXNOTE, also lures your own beasts; friend's steps every 2.6 m, none sneaking; being caught is a text only. |
| sounddesign-6 | BUILT | src/mazeRun.js:146-149, 157; src/audio.js:385-390; src/story.js:156-157 | Swing cave: low bed, breeze, drips; climb: bed fades and wind rises with height; both zeroed in enterSky(). Nobody has listened. |

Count: BUILT 28, PARTLY 2, NOT BUILT 6 (all bridge-room rows), CUT 2, CANNOT TELL 0.

### Save and continue, the cases asked for (all read, not run)
- **What is saved** (src/story.js:58): `v`, `rows`, `chapter`, `cp` (null until you have landed in the maze), `beacons`, `gates`, `caught`, `elapsed`. Not saved: stones in the hand (you get one), torch (lit on Continue), lessons and hints already given, the skiff's place, crystals and gates passed, which beasts are dead.
- **Broken or old save** (src/story.js:63-70): unparsable text, wrong `v`, a chapter other than 2 or 3, a checkpoint that is not in the grid: `loadRun()` gives null, the button stays hidden, nothing throws. Storage blocked: caught in all three functions.
- **Other grid**: a save with a checkpoint is refused when `rows` differs or the cell is no longer a `C` (:68). Saves from the swing cave (`cp` null) and from the sky do not depend on the grid and still load. Same ROWS, same `C` cell, other walls: it loads. See defect 8.
- **Co-op**: `saveRun()` returns unless `G.mode === 'solo'` (:57); `finish()` clears only in solo (:188), so a solo save outlives a co-op game. The button is hidden on an invite link (src/main.js:167). After "The host left" the mode stays 'coop', so the lone player still has no save.
- **Continuing twice**: a second click does nothing (`G.phase !== 'lobby'`, src/main.js:168). Continue does not use the save up; reload and continue again gives the same place until the next save.
- **Finishing, then continuing**: `finish()` removes the save and `G.won` stops every later `saveRun()` (:57). After a reload there is no button.
- **Where you land**: `cp` null: top of the swing cave, Vesper's 'hollow' line is said again. (8,3): first chamber, the entrance plays again. Row 7 or later: at the plate, entrance and first scare skipped, the first visit skipped from (8,25). Chapter 3: on foot at z -385, 'sky' line said again, skiff must be called.

## defects
Ranked, worst first. id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix

1. new (death texts; touches newplayer-13) | src/story.js:182-183; src/stalkers.js:54; src/mazeRun.js:276 | 95 | After a catch the advice names the wrong cause. Taken by a Watcher in the dark, because it heard you run or you walked into it, you read "It saw your light. Try again, in the dark." The 'voice' and 'touch' lines (src/mazeRun.js:53-54) can never show. | Any catch where what gave you away is not the kind's default. `respawn()` resets every beast, the reset writes `why: ''`, and only then `verdict(by)` reads `by.why`. tests/movement.mjs:172-176 calls `verdict()` without the respawn, so it passes. A seam: MAZE-A added `why` and its reset, MAZE-B the order. | In `respawnAfter()`: `const text = this.maze.verdict(by);` before `this.maze.respawn();`, then toast `text`.
2. director-8 (build-maze.md hunk 8 is missing) | tests/smoke.mjs:415-416 against src/story.js:49, 194-195, 295-298 | 90 | Nothing for the player. The smoke section `sky` must fail at "reached the Core Anchor: ending card": it looks 1.2 s of game time after the win, and the card now comes after the four voices (about 23 s) or 32 s. | Every run of that section. | Before the check: `await ev(page, () => { __aetheris.story.endT = 0.01; });` or wait for `#endcard.show`.
3. newplayer-4 | src/mazeRun.js:129, 222; src/stalkers.js:141-145, 220 | 85 (probe) | The first scare can be given away. With the torch lit, as it is on the first way in, the caged Watcher sees lit floor in row 8 while you are still in the last 3 m of row 7: it walks to the bars (claws, a moan), "Hide. Stay quiet." shows, and about 3 s after you entered row 7 it rattles the bars. The scripted lunge then still plays. | Torch lit and more than about 1.5 s in the south three quarters of cell (8,7), exactly where the air stops and invites a pause. A walker (0.65 s) gets none of it. Probe: w0 leaves patrol 0.55 s after a walker enters row 7; for a player who stops there the bars slam 3.0 s after. | In `MazeRun.update()` pass `lit: f.torchOn && (this.scared || r !== 7)`: only row 7 leaks, no other Watcher has a line to it, and on row 8 `scared` is set earlier in the same frame.
4. newplayer-13 | src/story.js:181-184, 262-267; style.css:52-53, 200 | 70 (read, not seen) | The advice after a catch is hard to read in time. The 4.5 s toast starts 0.7 s into the fade; the picture is black until 1.0 s and clear at 1.8 s; the toast fades from 4.3 s. About 2.5 s clear for lines of up to 22 words (W1, B2, W2, B3, sleepers). | Every catch. | Start this toast when the fade has cleared, or give it a longer animation.
5. newplayer-13 | src/mazeRun.js:285, 332-334 | 75 | The silent way-out line after four catches is mostly lost: it is drawn for 2.5 s from 0.7 s into the fade, so about 0.8 s at full strength once the picture is back, then it fades. | Fourth catch in a row by the same beast. | In `respawn()`, after `scanRoute()`: `this.routeT = TUNE.maze.scanShow + 1.5;`.
6. director-9, gameplay-11 | src/story.js:82; src/main.js:477-481 | 60 | After Continue the HUD can read "Gates 10 of 9": the count is restored, the canyon gates are unpassed again, and flying low through one in chapter 3 counts it once more. | Continue, reach the sky, fly through a gate ring (z -70 to -486, 4 m over the ground). | In `continueRun()` mark the first `run.gates` gates passed.
7. director-9 | src/mazeRun.js:289-292; src/audio.js:379, 467 | 80 | Tiny. After Continue at checkpoint (8,9) or later the five "pebble" sounds never play: `mazeEnter()` is skipped, so `audio.inMaze` is never set. | Continue at row 7 or beyond. | In `resumeAt()`: `this.audio.inMaze = true;`.
8. director-9 | src/story.js:68 | 90 (works as written; the cost is the point) | When the grid changes (the bridge rooms change ROWS) every save made at a maze checkpoint is refused whole: the player starts in the frozen cockpit again. | A saved run opened after a maze rebuild. | Return the run with `cp: null` (start of the Hollow) instead of null.
9. pacing-8, director-10 | src/story.js:308-312; src/mazeRun.js:105 | 75 (arithmetic on src/maze.js) | The first sleeper hint ("It cannot see. Throw a stone far down the passage …") can come before you have met the sleeper, and one of its two uses is then spent. The way from the door runs 45.75 m without 3 m of straight-line progress: 19.9 s at a sneak against a 25 s limit. | Sneak from (8,10) round to row 13 and stand still for 5 s in all. | Measure progress with EXIT_FIELD (the optional part of the FIXNOTE), or start the 25 s only on rows 14-15.
10. newplayer-8 (side effect) | src/playerOnFoot.js:185, 240, 266; src/touchControls.js:119 | 55 (inferred, not run) | Reeling all the way up a hook in the swing cave now ends in a fall into the deep: the rope lets go at the hook and no hook can be grabbed until you stand on something. About 3 s, then back on the ledge. On a phone the button reads "Climb" on every rope. | Swing cave: hold the rope, then hold jump until the hook. | Keep the rule for the climb hooks only (`climbHooks`, src/hollow.js:107), or allow a new grab after 0.5 s elsewhere.
11. director-9 | src/story.js:57; src/main.js:235 | 70 | After "The host left. You are on your own now." the lone player still gets no save. | Host leaves a co-op game. | Decide on purpose; if wanted, set `G.mode = 'solo'` in `net.onClosed`.
12. seam, no harm found | src/main.js:129 | 80 | None seen. `creatures.BODY_MATS` is not exported by src/creatures.js, so the warm-up's `variants` list is empty; the see-through shaders are still built through the hidden spare meshes (src/creatures.js:53) that warmup.js draws once. | Always. | Delete the dead `variants` code or export the list.

### Bridge rooms: what today's code would break (nothing of the rooms exists)
- src/hollow.js:97: the maze floor is one platform and one box, 70 x 232 m; a hole needs both split. The low roof is one box too (:224) and `roofAt()` gives every row from 7 a 5 m roof (src/maze.js:81); the design wants 14 m in the rooms.
- src/hollow.js:138 with src/playerOnFoot.js:270-272: a fall ends only at y < -25, about 2 s, then you are put on `safe`. `safeSpot()` (:150-153) takes the first platform at your height and insets by half its width on a narrow one: on a bridge you come back in the middle of the bridge, not on the bank you came from. src/main.js:471 says "You fell"; `audio.playerFall` is never called.
- src/hollow.js:141: a platform top up to 1.3 m above the feet counts as ground, so a step off beside a bridge lifts you back onto its edge.
- src/stones.js:94: groundAt ignores a platform more than 1.3 m above the stone, so it flies on under the far bank; :113-116: lost below -25 without a noise; :92: the wall test ignores height, so below the floor it still "hits" a wall column and makes its noise there; :149: no ring when nothing is struck, the design wants one over the drop.
- src/maze.js:85 `enemyOk`, :166 `EXIT_FIELD`, :183 `checkMaze` treat every tile that is not wall or bars as floor. Patrols and chases (`pathCells` :137, `roomAt` src/stalkers.js:24), the handprints and chalk arrows (src/hollow.js:289-333), the scan route, the facing after a retry and the wind (src/mazeRun.js:60, 330, 352) would all cross a drop.
- src/maze.js:5: `CLIMB_Z = -330` is a literal beside `ROWS = 41`. Add rows and forget it, and the last rows lie outside `inMaze()` (:77) while `rowOf()` clamps (:76). `checkMaze()` does not compare them.
- Literal rows that an insert after row 25 moves: the routes of W2, B3, b4 and the last gate (src/maze.js:63-65, 69), the boots at `cellZ(38)` (src/hollow.js:381), GATE_TEXT by index (src/mazeRun.js:15-21, 100), cell numbers in tests/smoke.mjs, tests/rules.mjs, tests/movement.mjs, tests/maze-shots.mjs. Rows up to 25 in src/mazeRun.js:182-204, 244-253, 291 and src/story.js:87, 92 stay.
- src/stalkers.js:128: a dead beast's body is hidden in the same frame, so a fall needs its own state. `continueRun()` brings the dead back (src/story.js:91 calls `reset()` without a row); the design says only a new run does.
- src/main.js:284-291: 'fell' is received and sent, but `friendFell()` only kills (src/mazeRun.js:316); the comment promises fury, which does not exist.
- tests/smoke.mjs:422-449 already holds a `bridge` section; it skips while the grid has no `~` and `+`.

## wiring
list, hunk number or first words | IN / MISSING / SUPERSEDED | file:line | note

**design/build-2026-12-25/build-maze.md**
- hunk 1 (Continue button) | IN | index.html:64 | Identical to NEW, before `#solo`.
- hunk 10 (chase text in maze.md) | IN | design/maze.md:157 | "It follows your steps. Run clear, then freeze." Same as src/mazeRun.js:218.
- No hunk: "UI already does hud.prompt(text, big)" | IN | src/hud.js:104-109; style.css:60; called at src/story.js:320 |
- No hunk: "Run clears Sneak" | IN | src/touchControls.js:92 | Keyboard too: src/input.js:51.
- No hunk: new wording of the 'graven' line | IN | src/story.js:30, 219, 227 | No 'graven' left in src; the texts say 'djupet'.
- No hunk: "MAZE-A already moves the stones" | IN | src/maze.js:16, 27, 47 |
- No hunk: "adds 'air' hearing" | IN | src/tuning.js:27 | `air: 14`.
- No hunk: "e.why" | IN, but wiped before it is read | src/stalkers.js:165, 54; src/story.js:182-183 | Defect 1.
- No hunk: "kill()" | IN | src/stalkers.js:60-64 |
- No hunk: "the freeze rule" | IN | src/tuning.js:37; src/stalkers.js:163, 202 |
- No hunk: "CORE already uses maze.friendFell and maze.onFell" | IN | src/main.js:285, 291; src/netGuard.js:37 |
- No hunk: "main.js only has to call stones.throw(..., true)" | IN | src/main.js:275; src/mazeRun.js:72 |
- No hunk: "Still open with CORE: field-of-view boost and shockPass off when settings.calm" | MISSING | src/main.js:518, 629 | Neither line reads `calm`; src/tools.js does not either.
- No hunk: "call story.maze.onFell?.(id) when one dies" | MISSING, as the list says | src/mazeRun.js:73 | Nothing calls it; no bridge beasts yet.

**design/build-2026-12-25/build-sound.md, "MAZE, src/mazeRun.js"**
- 1 mazeEnter on landing, radio held back | IN for the sound, partly for the radio | src/mazeRun.js:174-175, 182 | One call, on landing. 'entrance' is still said at landing; 'maze' waits 8 s in rows 0-4 or until the scare is over.
- 2 hush(12) before the bars | IN | src/mazeRun.js:184 | Rows 6-7, once.
- 3 first scare pan | IN | src/mazeRun.js:192-193 | The better form: the creature's own pan with reduced motion.
- 4 `new Fear(audio)` | IN, nothing needed | src/mazeRun.js:82, 144 | The second argument is still passed and ignored; `follow()` is now a no-op.
- 5 ambience() | PARTLY | src/mazeRun.js:340-351 | Quiet and drag lines and depth are in (:341-346). `this.entered ? … : 0.4` is kept (:346). The new timers are MISSING: still drop 40-75 s, drag 25-55 s, drip 1.5-5.5 s, knock 9-23 s, scrape 20-45 s, no scrape-after-drag rule.
- 6 idle() caveAmbience | IN | src/mazeRun.js:147-149 |
- 7 far moan, parting | IN, changed | src/mazeRun.js:152, 208, 343-344, 150 | Far moan at pan 0.1, vol 0.45. Parting uses the ambience's own 2 s quiet instead of hush(2), then watcherMoan(0, 1, true, true): muffled and vol 1, not 0.8 unmuffled.
- 8 friend's stone; stone over the edge | IN, changed; MISSING | src/mazeRun.js:313 | `stoneHit(pan, vol * 0.7, true)`. `stoneDrop` is never called (no drop).
- 9 boards | MISSING | src/audio.js:304 | `boardCreak` is never called (no boards).

**Extra, not asked for, same files** (build-sound.md, the other MAZE parts)
- stalkers.js voice() 1 breath | IN | src/stalkers.js:367-371 |
- stalkers.js voice() 2 sniff and jaw at the face | MISSING | src/stalkers.js:374-377 | Still a fixed 0.9-2.0 s, jaw 35 %, `close` not passed, so it is not played dry at the ear.
- stalkers.js voice() 3 search and chase timing | MISSING | src/stalkers.js:380-387 | Still sniff 2-4 s, moan 5-9 s, chase click every 0.9 s.
- stalkers.js 4 quiet lunge | IN | src/stalkers.js:98, 102-105 |
- stalkers.js 5 one shriek per 6 s | MISSING | src/stalkers.js:333-337 |
- story.js onLand with 'land' | MISSING | src/story.js:110-113 | Still `footstep(true, 'run')`; tests/movement.mjs:192 asserts 'run', so the two must change together.
- story.js enterSky zeroing | IN | src/story.js:157 |
- playerOnFoot.js onStep while sneaking | IN | src/playerOnFoot.js:280-281 | Every 1.7 m, in the maze only, no surface.
- build-maze.md hunk 8 (smoke test waits for the card) | MISSING | tests/smoke.mjs:415-416 | Defect 2.

## not checked
- The Continue button in a real browser: fullscreen request and the jump into the Hollow in one click, the first frames, the mouse capture after it. Settles it: one browser run (save at a checkpoint, reload, click).
- Whether the `sky` smoke section fails as defect 2 says: run `SMOKE_ONLY=sky node tests/smoke.mjs` when the machine is free.
- How anything sounds: cave bed and wind, friend's steps and stone, parting call, the old ambience timers with the new clips, sniffs at the face. Needs ears.
- How it looks: ledge catch and head bob, the dark-sight light at a wall, the sniff side light, the death toast under the fade, a body passing at 1.4 m. Needs pictures or a person playing.
- perf-5 and perf-6 in numbers after the merge: tests/shaders.mjs and tests/perf.mjs.
- input-5 on a real phone; co-op (friend's stone and steps, friend's-shard goal) on two machines. tests/smoke.mjs `coopmaze` reads right but I did not run it.
- Defect 10 (reel to the hook in the swing cave) is inferred from the code only; a 10-second Node step of playerOnFoot.js with the hollow would settle it.
- I did not run tests/rules.mjs or tests/movement.mjs. The handover says they pass on the merged game.
