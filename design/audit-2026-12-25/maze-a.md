# Second look: MAZE, first third (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: maze-a (38 rows)

How I know things, marked in the notes:
- **R** read at the file:line given (merged code, commit 7d5d167).
- **N** my own short Node probe: the real `src/` modules stepped at 30 or 60 frames a second, with the creature bodies, the sound and the HUD stubbed and nothing drawn. Probe scripts are not saved in the repo.
- **P** looked at a picture in `tests/shots/` written today by the test run going on beside me.
- **T** a check exists in `tests/rules.mjs` or `tests/movement.mjs`. I read those files and did not run them.
Nothing here was seen in a browser or heard.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| ai-1 | BUILT | src/stalkers.js:163, 202, 318; src/tuning.js:37; T tests/rules.mjs:61-67 | Both conditions in, plus chase to sniff at your face. N: a real player freezing 3 to 12 m ahead of a chasing Listener was never taken. |
| ai-11 | NOT BUILT | src/stones.js:113 `const landed = s.vel.lengthSq() === 0, lost = s.pos.y < -25;` · src/stalkers.js:257 `} else if (e.state === 'investigate') this.go(e, 'search');` · src/maze.js:9 (tile legend has no drop) | No drop tile, no 'fall' state, a stone lost below the floor is silent. Hooks and what would break: last section. |
| ai-12 | NOT BUILT | src/stalkers.js:33 `const e = { ...d, S: TUNE.maze[d.kind], mesh, ...` (one shared set of numbers per kind); no fury, howl or enrage in src/stalkers.js, src/tuning.js, src/mazeRun.js | Nothing sets e.fury or e.howl, audio.howl is never called, no "They know. Hide." line. e.rush from ai-6 is there to reuse. |
| camera-2 | BUILT | src/playerOnFoot.js:175, 183, 207; src/mazeRun.js:57, 191, 196-202; src/shots.js:39-41, 78-82, 103; T tests/movement.mjs:163-168 | N: keys dead for 0.77 s, dragged to x 1201.5, body never west of 1206.3 (rods 1205.85). The 3 to 4 m neck was not seen: defect 2. |
| camera-4 | BUILT | src/hands.js:47-102; src/playerOnFoot.js:100, 294, 302; src/mazeRun.js:161, 300-308; src/touchControls.js:127; src/main.js:601 | Left hand with the stone, rise, draw-back, flick, nod after the throw, throw leaves from that hand, count on the touch button. P: 20c-maze-near-miss.png shows hand and stone. |
| director-1 | BUILT | src/stalkers.js:163, 202; src/mazeRun.js:217-218, 235-237 | Rule made true for both kinds, not Blind only: freeze and it stops at your face. Text is now "Run clear, then freeze" and the lesson agrees. N as ai-1. |
| director-2 | BUILT | src/mazeRun.js:174-178, 182, 184, 186; src/hud.js:36, 50; T tests/movement.mjs:150-151 | Entrance fires on landing, scare stays on row 8, the rules lines wait. N: scare 5.7 s after landing at a walk, 3.6 s at a run. |
| director-3 | BUILT | src/maze.js:16; src/mazeRun.js:244-246, 253-255, 262-265; src/stones.js:125-136; tests/smoke.mjs:298 | Stone at (8,4). N: lesson shows from row 2, big "Press E" at the stone, then the hold-and-throw line until two throws. No second 'stone' lesson id. |
| director-4 | BUILT | src/stalkers.js:44-47; src/mazeRun.js:94, 283; T tests/rules.mjs:179-193, 215-223 | reset(grace, row) sets off both ways; a new run clears it. N: 84 retries through MazeRun.respawn at six checkpoints, walking or sneaking on after 0 to 25 s: never taken. |
| level-1 | BUILT | src/stalkers.js:44-47; src/mazeRun.js:283 | Same fix as director-4. N: b1 is off from (9,17) onward, b4 at (8,37). |
| level-11 | NOT BUILT | src/maze.js:6 `export const COLS = 17, ROWS = 41, CELL = 4;` · src/maze.js:37-38 row 25 `'########C########',` is followed at once by the last gallery | No room rows. N: the tiles in GRID are # . C o = w b n E only. |
| level-2 | BUILT | src/maze.js:64; src/stalkers.js:249, 261-267; src/tuning.js:26-27; T tests/rules.mjs:148-153, 194-206 | B3 walks the ring as proposed; the direction flip and keepOff 1.4 are in. N: checkMaze() finds no problems. Guidance still points east. |
| level-4 | BUILT | src/maze.js:16; src/mazeRun.js:244-246, 253-255, 262-265; tests/smoke.mjs:298; T tests/rules.mjs:58 | Stone on column 8 (not 7), lesson radius 10 m with sight, rows 14 and 15 allowed, key in 'aim' and in the standing line. |
| lighting-1 | BUILT | src/playerOnFoot.js:101, 103, 120-121; src/world.js:336-337, 571; src/vehicle.js:25-26, 90; src/creatures.js:44-59; src/warmup.js:32-49 | R only: no light is hidden or added in play, the scan swaps to see-through materials made at load. Program counts not measured (needs a browser). |
| newplayer-1 | BUILT | src/mazeRun.js:26, 35, 42-44, 274-277; src/story.js:183; T tests/movement.mjs:173 | N: sneaking into b1, the retry says "It hears even a sneak this close. Throw a stone past the door…", stone in hand. Other beasts' texts: defect 1. |
| newplayer-2 | BUILT | src/mazeRun.js:217-218, 235-237; src/stalkers.js:163, 202 | Not the proposed wording: the text says "Run clear, then freeze" and the rule now makes freezing safe. Voice line changed too. Both texts agree. |
| newplayer-3 | BUILT | src/maze.js:16; src/mazeRun.js:253-255, 262-265; src/story.js:107, 319-320; T tests/movement.mjs:152-161 | Stone at (8,4); "Hold left click or G to aim, let go to throw" from the first pick-up and after a retry, until thrown twice. P: 20c shows the line. |
| pacing-1 | BUILT | src/mazeRun.js:174-178, 186 | Entrance beat starts on landing, no timer. N: scare after 5.7 s walking from row 1, 3.6 s running, 3.1 s if you land on row 4. |
| pacing-2 | BUILT | src/stalkers.js:123, 202, 223; src/mazeRun.js:129; T tests/rules.mjs:182-183 | No unsummoned sniff on a checkpoint; a charge ends in 'search' there. Growing cooldown left out, as the fixnote says. N: no face at yours while waiting. |
| pacing-3 | BUILT | src/stalkers.js:136-139, 210-213; src/tuning.js:35; T tests/rules.mjs:93-115 | 0.8 s to read, then 0.35 s of movement snaps it. N, real player, both kinds: still or turning safe, sneaking or walking off taken, running gets away. |
| physics-1 | BUILT | src/hollow.js:77, 102-103; T tests/movement.mjs:74-104 | Face collider 8 m thick to y 200, all solid walls to 200. N: 42 runs off ledge 24 and 27 third climbs with W held stayed inside. |
| physics-2 | BUILT | src/hollow.js:99; T tests/movement.mjs:57-72 | Collider over the door, y 5 to 200. N: 48 last swings with W held, never above 5 m at the tall wall; 30 landed in the chamber. |
| touch-1 | BUILT | src/touchControls.js:85, 92; src/input.js:51 | R only: Run clears Sneak unless flying; tapping Sneak while Run is held sneaks again. No smoke case, no phone. |
| ui-1 | BUILT | src/mazeRun.js:133-136, 260-267; src/story.js:107, 319-320; src/hands.js:47-102; T tests/movement.mjs:152-161 | N: hold-and-throw line after pick-up, "Hands full", "No stone in your hand" (desktop, in the maze), hand shown, lesson cleared on pick-up. P: 20c. |
| ui-2 | BUILT | src/mazeRun.js:217-218, 235-237 | One text, not keyed to foot.sound; warning and lesson agree and the rule backs them. N: screen read "Run clear, then freeze", then "Do not move. Not a sound." |
| writer-1 | BUILT | src/mazeRun.js:218, 235-237; src/stalkers.js:163, 202; design/maze.md:157 | Text and rule agree, but by changing the rule: standing still now ends any Listener chase, which this row's fixnote said not to do. |
| writer-2 | BUILT | src/mazeRun.js:244-246, 253-255, 265; src/story.js:107 | A standing line instead of a 'throw' lesson, so the respawn stone is covered. 'stone' lesson is pick-up only; 'aim' names left click and G. |
| access-3 | PARTLY | src/stalkers.js:334, 348-354, 368, 379; src/mazeRun.js:68; src/hud.js:111-116; index.html:33, 92; src/settings.js:14; missing: src/mazeRun.js:19 | In: captions with left, right, behind, off by default, dropped while hushed. Missing: the objective still reads "Follow the draught to the last door", a cue that is only sound. |
| ai-2 | BUILT | src/tuning.js:27; src/playerOnFoot.js:278; T tests/rules.mjs:69-90, tests/movement.mjs:134 | air: 14, and a hop at run speed is heard as running. |
| ai-4 | BUILT | src/stalkers.js:136-139, 210-213; src/tuning.js:26, 35 | Built as one rule with pacing-3, for both kinds (N there). Watcher scent is still 4, so its near miss stays rare (the fixnote left that open). |
| ai-5 | BUILT | src/stalkers.js:53, 57, 117-118, 123, 150, 223; src/tuning.js:42; T tests/rules.mjs:207-212 | Grace waits for the first step or light (12 s at most), no sniff on 'C', 6 s without smelling after a retry. |
| ai-6 | BUILT | src/stalkers.js:81, 104, 204, 245-246; src/tuning.js:37; T tests/rules.mjs:130 | 4 s at chase speed to the last point; cleared on any state change, on reset and when a stone sends it elsewhere. |
| ai-7 | BUILT | src/stalkers.js:162-163; src/tuning.js:39; T tests/rules.mjs:123-127 | Unreachable, niche, path distance under 4.5 m for 1.2 s. N, real player: lit or walking in the niche is taken, also at the back; dark and still safe. |
| ai-8 | NOT BUILT | src/story.js:182-183 `this.maze.respawn(); this.teachT = 0;` then `this.hud.toast(this.maze.verdict(by)); saveRun(this);` · src/stalkers.js:54 `by: '', why: '', lured: false, ...` | e.why and four texts exist (stalkers.js:165, mazeRun.js:50-55) but the text is chosen after respawn() cleared why. N: walked into W1 in the dark, read "It saw your light". |
| art-13 | NOT BUILT | src/hollow.js:27 `wall: patchScan(new THREE.MeshStandardMaterial({ color: 0x938c84, roughness: 0.93, flatShading: true }), { tri: tri(rockT, rockT, 0.28) }),` · src/look.js:121 | Still one wall, one floor and one roof material for every row; the shader has no tint by row; no new landmark (hollow.js unchanged there). |
| art-14 | NOT BUILT | src/maze.js:11-53 (no room); src/hollow.js:110-112 | Waits for the rooms. beamMaterial(color, strength, { fadeTop, fadeBottom }) is ready in src/look.js:486, used only for the exit shaft and the finale. |
| art-7 | BUILT | src/playerOnFoot.js:83-88, 104, 316 | Unlit, 0x4a3420, twist texture made at load, radii 0.014 and 0.008. P: 16-city-swing.png, rope pixels about rgb(60,42,22), striped, not pink. |
| camera-10 | BUILT | src/mazeRun.js:133-136, 264; T tests/movement.mjs:159 | N: "Hands full" on desktop and touch once no lesson is up; "No stone in your hand" with a click, at most every 3 s, desktop only. |

Count: BUILT 31, PARTLY 1, NOT BUILT 6 (five are the bridge rooms and the look by depth; one is ai-8), CUT 0, CANNOT TELL 0.

## defects
Ranked, worst first. id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix

1. **ai-8** | src/story.js:182-183 (cleared at src/stalkers.js:54) | 99, N: ran the real flow | The retry text names the wrong cause. Sneak into a Watcher in the dark and read "It saw your light. Try again, in the dark."; taken for your voice, or by a Watcher for running in the dark, and you get the kind's default line. "You came too close" and "It heard your voice" can never show. | Any first catch by W1, B2, W2 or B3 (sleepers and a second catch in a row by the same beast have their own texts). | In respawnAfter take the text first: `const text = this.maze.verdict(by);` before the transition, toast `text`. tests/movement.mjs:173-177 calls verdict() directly and never reads the toast after respawnAfter, so it passes: send it through story.caught().

2. **camera-2, the look** | src/shots.js:73-82 with src/hollow.js:245 | numbers 95 (N), that it looks wrong 45 | In the first scare the Stare's body is held behind the rods (x 1206.3 or more) while its face is put 1.3 m from your eye, at x 1202.0 to 1202.8. My estimate of the neck from its base (src/creatures.js:574-617, 638) is 3 to 4 m, and 4.6 m with reduced motion, where you are not dragged and nothing shakes. The rig's own reach is 2 m. It may read as a thin stalk through the bars. | Every first scare; worst with reduced motion. | One picture at 0.3 s in both modes. If it reads wrong: bring `least` nearer the rods, or keep the face further off (about 2.2 m) when the neck would pass 2.5 m.

3. **new** | src/stalkers.js:376, 380 against src/audio.js:249, 256 | 85 that the argument is missing; what it does to the ear I cannot tell | With its face at yours the snorts and the jaw are played down the far path (cave echo) while the breath beside them is dry and close, and the next snort does not wait for the clip's length (0.9 to 2 s timer), so snorts can overlap. | Every near miss. | Pass `c` on: `(p, v, m, c) => A.sniff(p, v, m, c)` and `A.jaw(p, v, 'open', m, c)`, and set `e.voiceT` from the returned length (build-sound.md, stalkers part 2).

4. **new** | src/mazeRun.js:318-319, src/maze.js:76, src/main.js:338, 346 | 95, N | A scan or the cannon at the bottom of the climb shaft is heard as if made in the last row: b4 (and B3 for the cannon) start a chase to a point outside the grid. Step back in through the exit and b4 comes charging; it then walks out of the maze into the shaft (seen at z -335.9, the grid ends at -330). | Q or X in the shaft, then back through the exit. Rare. | In loud(): return unless `this.foot.inMaze`, before `st.hear`.

5. **new** | src/stalkers.js:333-337 | 80 | A Watcher shrieks at every new chase. With the 4 s rush of ai-6 it finds you again within seconds, so shrieks can follow each other closely. | A lit player circling a block. | Keep a time on `e`; within 6 s play only the jaw snap (build-sound.md, stalkers part 5).

6. **new** | src/mazeRun.js:186 with src/story.js:92 | 90, N | "Continue" from the first checkpoint and sprint at once: you pass the cage inside the 3 s grace (row 8 reached at 2.5 s) and the first scare does not fire. It waits for the next time you stand on row 8, and the scan lesson and w0's torch warning wait with it. | A save with cp (8,3), Shift and W held from the first frame. Narrow. | Take `st.grace <= 0` out of the scare's condition.

7. **new** | src/mazeRun.js:192-193, src/stalkers.js:99, src/shots.js:39-41, 103 | 70 | With reduced motion the view now cuts to face the cage, but jaw and bars are panned from where you looked before the cut. In both modes the one shriek is panned by the old view (hard right as you walk down the passage) while jaw and bars are in the middle. | First scare. | Play all three at pan 0 for the scare: give lunge() a pan, and use `cry(0)` with reduced motion too.

8. **new** | src/story.js:111, tests/movement.mjs:192 | 90 | A landing in the maze plays an ordinary run step; the 'land' mode SOUND built (src/audio.js:151-157) is never asked for, and the test asserts the old 'run'. | Any jump or drop in the maze. | `this.audio.footstep(vy < -9, maze ? 'land' : undefined)`, and change the test.

9. **new** | src/mazeRun.js:348-351 | 85 | The small sounds of the maze still come at the old pace: drips every 1.5 to 5.5 s, scrapes every 20 to 45 s. SOUND's list asks for drips every 3 to 9 s, scrapes every 45 to 90 s and never close to a drag, and pauses that shorten with depth. | Always in the maze. | build-sound.md, mazeRun part 5.

10. **level-2, side effect** (ai-10 was cut) | src/maze.js:63-64 | 95, N | Beasts walk through each other in one more place. W2 and B3 now meet head-on in the one-cell corridor of row 32: 5 times in 30 minutes of undisturbed patrols (W1 and B2 on row 24: 16 times, as before the build). | The player near row 32 when their rounds coincide. | The soft push of ai-10, or let each keep to its own side of a corridor.

11. **new, no effect on the player** | src/main.js:129-132 | 95 | `creatures.BODY_MATS` does not exist, so the warm-up's `variants` is always empty. The scan materials are warmed another way (spare meshes at src/creatures.js:49-54, drawn once by src/warmup.js:32-49). | Always. | Delete the dead lines or export BODY_MATS, then let tests/shaders.mjs show that a scan builds no shader.

12. **new, test picture** | tests/smoke.mjs:331-337 | 85, P | 20c-maze-near-miss.png shows no beast: B2 comes from rows 21 to 22 and stands behind the player, who faces row 24. Nobody can judge the near miss from it. | Every run of the section. | `cell(page, 14, 23, Math.PI)`.

13. **new, document** | design/maze.md:156 | 100 | The note still gives the old lesson "Press E to pick up. Click to throw." | - | Use the texts at src/mazeRun.js:245 and 265.

Not a defect, but the owner should know (writer-1): since ai-1, standing still ends every Listener chase unless it is within about 2.5 m when you stop. Whether a chase still frightens needs a person.

## wiring
design/build-2026-12-25/check-ai.md

| hunk | status | file:line | note |
|---|---|---|---|
| 1, respawn passes the checkpoint row | IN | src/mazeRun.js:280-283; :94 | `this.stalkers.reset(TUNE.maze.grace, r)` with `[c, r] = this.cp`; MazeRun.reset() still calls `reset()` with no row. |
| 2, safe on a checkpoint | IN | src/mazeRun.js:117, 129 | `safe: here === 'C'`. |
| 3, one jaw and one rattle, straight ahead | IN | src/mazeRun.js:192-193 | Pan 0; with reduced motion the creature's own pan, though the view now cuts to the cage there (defect 7). |
| 4, read why before respawn() | SUPERSEDED by MazeRun.verdict() (src/mazeRun.js:274-277); its one requirement is MISSING | src/story.js:182-183 | verdict(by) runs after respawn() has cleared by.why: defect 1. The 'touch' text is also another one than the hunk's. |
| 6, breath takes `chase` and returns its length; one shriek at volume 1 | IN | src/audio.js:224-247, 274; callers src/stalkers.js:99, 369-371 | Both breaths return a length on every path; the computed shriek is times 1.9. |
| 7, kill(id), never set off, enemyOk('~') false | IN as a hook, the '~' part MISSING | src/stalkers.js:60-64; src/mazeRun.js:316; src/main.js:285; src/maze.js:85 | kill is reached only through a friend's 'fell' message, which nobody sends. N: enemyOk('~') is true today. |

Hunk 5 (not on my list) is IN: tests/smoke.mjs:298.

## not checked
- How anything looks, sounds or feels. No browser, no speakers, no phone, no graphics card here. Above all: the neck in the first scare (a picture at 0.3 s, normal and reduced motion); captions on the screen; the scan seen through walls after the material swap; whether 0.8 s is enough to read "Do not move"; whether freezing out of every Listener chase is still frightening.
- lighting-1 by numbers: `renderer.info.programs.length` across stepping out, the Hollow, a friend joining and a scan. That is tests/shaders.mjs and tests/perf.mjs in a browser.
- touch-1 on a real phone or with real touch events; there is no smoke case for "Sneak on, Run held".
- tests/rules.mjs and tests/movement.mjs were read, not run by me. Where a note says T, it is what the file checks.
- The pictures I used (16, 19, 20c, 21, 22-climb, 27c) come from the run beside me; I did not take them. 19-maze-watcher.png shows w0 at the bars after the scare, not the grab itself.
- Swedish texts were only read.
- Co-op: the 'throw' and 'fell' messages were only read.
- build-sound.md's wiring list for stalkers.js, mazeRun.js and story.js was not on my list and I did not go through it hunk by hunk. Defects 3, 5, 8 and 9 are the misses I ran into.
- level-2: I did not simulate the two lanes again; I read the route and the tests.

## bridge rooms: hooks that exist, and what would break
Asked for in my brief, for ai-11, ai-12, level-11 and art-14.

**Hooks (none is used in play today)**
- `Stalkers.kill(id)`, src/stalkers.js:60-64. Returns the creature, or null for an unknown id or one already dead. Sets `e.dead`, wipes its senses, drops it from `chasing` and `closest`. The body goes at the next update (:128), so call it at the end of the fall. No check on kind or `sealed`. Only caller: MazeRun.friendFell.
- `e.dead` and `e.off`, src/stalkers.js:12-13, 46-47. reset(grace, fromRow) works `off` out again every time; `dead` is cleared only when fromRow is below 0 (a new run). Set dead only. design/bridge.md:58 still says `e.dead = e.off = true`.
- `MazeRun.onFell`, src/mazeRun.js:73: `(id) => void`. src/main.js:291 sets it to send `{ k: 'fell', i: id }` unless `echo`. Nothing calls it.
- `MazeRun.friendFell(id)`, src/mazeRun.js:316, called from src/main.js:285 inside `echo = true ... echo = false`. Today it only kills at once: no fall, no howl, no fury. The message passes src/netGuard.js:37 with any id of 1 to 8 word characters, w0 included.
- Pose fields read every frame by the bodies (src/creatures.js:9-12), never set in src and not cleared by reset() or kill():
  - `e.reach` 0..1: the Listener leans out over an edge and gropes (:454, :483-486, :794, :842).
  - `e.fall` seconds since it stepped off, Listener only: limbs flail, no drool (:794-796, :832-834, :843). The caller lowers `e.pos.y` itself; animate() copies e.pos to the body (src/stalkers.js:395).
  - `e.howl` 0..1: head thrown back, arms wide, both kinds (:487-490, :662, :709-715, :829).
  - `e.fury` 0..1: the jaw never closes, eyes go from amber to red, faster twitching (:442, :459, :652-656, :686, :839).
- Sounds in src/audio.js, clips in src/sounds.js, none called: `howl(kind, pan, vol, muffled)` :283 (kind 'blind' or 'watcher', at most four within 4 s), `fallCry(pan, vol, muffled)` :289 (returns about 1.8 s and dips the bed for 9 s), `bodyFall(pan, vol)` :296, `playerFall()` :298, `boardCreak(pan, vol)` :304, `stoneDrop(pan, vol)` :309. The order to play them in: build-sound.md, stalkers part 6.
- `e.rush`, seconds at chase speed while investigating (src/stalkers.js:204, 245-246). go() zeroes it on a state change (:104): set it after go().
- Fury numbers: each kind shares one object (`S`, src/stalkers.js:33), read at :75, :133, :204, :245. Fury needs a factor per beast.
- `Stalkers.sound(e, play, range)` :341, `soundAt(p, range, play)` :355 and `cue(e, sv, en)` :348 for the cries and their captions.
- Narrow platforms: `inset()` and safeSpot, src/hollow.js:63, 150-153. The climb shaft follows CLIMB_Z (src/hollow.js:96-108).
- tests/smoke.mjs:421-455, section 'bridge', is written and skips itself while GRID has no '~' and '+'. It expects: e.dead, e.fury above 0 on the others, a step off the side ending on a bank within 4.5 s and not caught, and respawn() keeping the dead dead, ending the fury and clearing the warning.
- Saves are tied to the row count (src/story.js:58, 68): old saves drop out when rows are added.

**What breaks when '~' and '+' go into GRID**
1. src/maze.js:85 enemyOk takes '~' (N: true). pathCells (:137) then routes beasts over the drop, and roomAt (src/stalkers.js:24) lets a squeeze past you put a body on it.
2. src/maze.js:166 EXIT_FIELD and :183 checkMaze both use "not a wall, not bars". The way out would run straight across '~': handprints (src/hollow.js:288-299), chalk arrows (:322-334), the scan line (src/mazeRun.js:326-333), the wind (:352-355), where you face after a retry (:60). checkMaze would still say the exit is reachable.
3. src/hollow.js:97 is one floor slab and groundAt (:139-143) knows only platforms: a '~' cell is solid floor at y 0 for the player, for stones (src/stones.js:94) and in the picture. Needed: a floor with holes, drawn and in groundAt; pit walls; the planks as their own 1.6 m platform.
4. src/stones.js:113 drops a stone below y -25 without onNoise: silent. The once-only flag to use is `s.hit` (:109). Walls are tested at any height (:92), so below the floor a stone can strike a neighbouring '#' and make its noise there. No landing ring over a drop (:149).
5. src/stalkers.js:287-305 and 257: a sound in a '~' cell ends the path at the reachable cell nearest the sound (src/maze.js:131-134), the body leans 1.4 m and then searches. There is no 'fall' state, and the catch test (:163), the senses and keepOff (:318) have no exemption for one.
6. The player's fall: src/hollow.js:138 at y below -25, then src/playerOnFoot.js:270-272 puts him on `safe`, the last spot he stood on (the lip, or mid-bridge), not the bank he came from. src/main.js:471 shows the surface world's toast, and nothing calls playerFall(). While he falls the beasts still sense and can take him: `awake` only asks y below 4 (src/stalkers.js:122) and distances are flat (:129).
7. Row numbers after row 25 move: W2, B3, b4 and the last gate (src/maze.js:63-65, 69); ROWS and CLIMB_Z are two literals that must change together (src/maze.js:5-6); the boots at cellZ(38) (src/hollow.js:381); tests/rules.mjs (rows 26 to 37 all through), tests/movement.mjs:180-183, 189, cells in tests/smoke.mjs. src/mazeRun.js derives the last door from b4 (:22) and its own row numbers all lie above row 25.
8. Height: roofAt is 5 from row 7 on (src/maze.js:81), so stones bounce at 4.85 m (src/stones.js:93); wall faces are 5 to 5.6 m (src/hollow.js:201, 205); one roof slab at y 5 covers the maze (:224); stalactites and cords hang at y 5 over every open cell (:229-235, :373-376, :431).
9. src/hollow.js:196 counts every tile but '#' as open: cairns can stand on '~' (:362-366), bones lie at wall feet over the pit (:354-358).
10. '+' is a whole 4 m cell to clearAt, roomAt and walk(). Beasts lean 1.4 m sideways (src/stalkers.js:302-303) and slide round you on a 1.4 m circle (:269-276, :320-324): off planks 1.6 m wide.
11. reset() and kill() do not clear reach, fall, howl and fury (src/stalkers.js:21, 51-54): a beast that fell comes back in a new run still flailing and without drool.
12. The dead are not in the save (src/story.js:58) nor in the welcome to a friend who joins late (src/main.js:246-249): both get them back alive.
13. src/mazeRun.js:208: the parting call fires two rows past the last sleeper, which becomes the top of room 2.
14. Boards "heard twice as far": hearing reads only `S.hear[p.sound]` (src/stalkers.js:133); the player has no surface.
15. Drool drops stop at y 0.012 wherever they are (src/creatures.js:253, 317): on air over the pit.
16. No fury numbers and no line: `TUNE.maze.bridge` and `TUNE.maze.fury` do not exist (src/tuning.js), nor "They know. Hide." (src/mazeRun.js:211-223).
