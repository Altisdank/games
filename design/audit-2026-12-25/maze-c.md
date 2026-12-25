# Second look: MAZE, last third (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: maze-c (36 rows)

How I know things. "Read" means read in the merged code at the lines given. "Node run" means a short plain-Node run (1 to 3 s each)
of the real `src/` modules with the creature bodies and the sound as stubs, the same stubs `tests/movement.mjs` uses: it shows rules,
texts and which sound calls are made, never looks or loudness. No browser was used. `tests/rules.mjs` and `tests/movement.mjs` were
read, not run. Nothing in the repo was changed.

Count: BUILT 28, PARTLY 1, NOT BUILT 2, CUT 5, CANNOT TELL 0. No row of this group is a bridge-room row. Nothing of the bridge rooms
exists (no room, no drop tile, no caller for the fall sounds), only the hooks `stalkers.kill`, `maze.friendFell` and `maze.onFell`.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| sounddesign-7 | BUILT | src/audio.js:328-337; src/story.js:177-178 | Jaw opens at 0, snaps at 0.85 s, breath at 1.2 s (FIXNOTE said 1.5), all dry; sfx and own voice ducked, restored by timer at 1.8 s. Not heard. |
| sounddesign-8 | BUILT | src/stalkers.js:98-99, 105; src/mazeRun.js:192-193 | Node run: one shriek, one snap, one rattle. Pan 0 with the turn; the beast's own pan with reduced motion, though shots.js now cuts the view to it (defect 6). |
| writer-10 | BUILT | src/mazeRun.js:247-249, 322 | Lesson on rows 9-10 after the scare. Toast counts only unsealed Listeners: Node run gave none at 8,10 and three at 8,26. |
| writer-5 | BUILT | src/mazeRun.js:26, 35 | "Past the door, aimed a little up" in both languages and on touch. No "west" left in any player text (grep of src and index.html). |
| writer-7 | NOT BUILT | src/story.js:182-183; src/stalkers.js:54 | The cue is recorded, but respawn() clears by.why before verdict() reads it. Node run, torch out, walked into W1: "It saw your light". Defect 1. |
| access-12 | PARTLY | src/playerOnFoot.js:60, 66, 283-284; src/hands.js:74-79; src/main.js:518 | In: no bob, dip, strike or hand sway (Node run). Missing: boost still widens the view 10 degrees; the shock pass still bends the picture (main.js:629). |
| access-9 | CUT | src/input.js:22-35; src/playerOnFoot.js:176 | Nothing built: pitch still comes only from the mouse or a drag. |
| ai-10 | CUT | src/stalkers.js:318-325 | Nothing built: walk() keeps off the player only. |
| ai-9 | BUILT | src/stalkers.js:250 | Goes to 'search' at stuckT > 1, inside the failed-walk block, as asked. |
| camera-13 | CUT | src/mazeRun.js:279-286 | Nothing built: respawn() only places the player. |
| camera-14 | BUILT | src/hands.js:73-79, 96; src/playerOnFoot.js:267, 302 | Lag, landing dip, deeper bob at a run, fear tremble; off with reduced motion; the light stays at the camera. Sideways sway seems reversed (defect 9). Not seen. |
| camera-9 | BUILT | src/hands.js:72; src/playerOnFoot.js:297-298 | Both hands hang on one rig, scaled toward the eye (0.4 to 1, damped) by the free floor ahead. Not seen in a picture. |
| gameplay-10 | BUILT | src/stalkers.js:46, 53, 150, 223; src/tuning.js:35 | After a retry the sleeper behind the plate is left out, no smelling for 6 s from the first step, and never on a plate. |
| gameplay-8 | NOT BUILT | src/story.js:182-183 | Same fault as writer-7. Node run: W1 heard a runner in the dark (why 'sound'), text shown: "It saw your light". |
| gameplay-9 | BUILT | src/mazeRun.js:119 | Node run: plates 9, 17, 25, 17, 9, 34, 34, 37, 25 end at 8,37. design/maze.md:116 still says "entering one saves". |
| level-8 | BUILT | src/mazeRun.js:15-32, 99-103 | Key chosen by row in goal(), GATES untouched; halls, last door and way out have their own texts; 'wind' has no hint. |
| level-9 | BUILT | src/mazeRun.js:119-123 | Toast and sound only when a plate saves: Node run, 5 of 9 steps. |
| lighting-12 | CUT | src/stalkers.js:390-398 | Nothing built: no patch in stalkers.js or creatures.js. |
| lighting-14 | BUILT | src/playerOnFoot.js:12, 56-78, 113, 306 | Two flashes, a rise with overshoot, ember burst; skipped on enter() and with reduced motion (Node run). STRIKE is not in tuning.js. Not seen, not playtested. |
| newplayer-9 | BUILT | src/mazeRun.js:241-243, 284 | "F lights the torch again", once, after the first retry, while the torch is out. |
| pacing-10 | CUT | src/stalkers.js:48-51 | Nothing built: everyone starts at route[0] after a retry. |
| pacing-11 | BUILT | src/mazeRun.js:208, 343-345, 150 | Row 38: 2 s of quiet, then one long call (Node run); it follows a runner into the shaft. Not heard. |
| pacing-12 | BUILT | src/mazeRun.js:149, 152; src/audio.js:385-390 | Low bed, breeze and drips in the swing cave; one far moan on the last ledge, once (Node run). Not heard. |
| physics-5 | BUILT | src/hollow.js:251-259 | Low fallen stone on the near edge of every barred cell, both sides at 8,27; collision unchanged. Not seen in a picture. |
| physics-6 | BUILT | src/mazeRun.js:300-304; src/stones.js:92 | The origin moves to the eye when the hand is inside a wall or bars; tests/movement.mjs:118-125 covers five pitches. |
| physics-7 | BUILT | src/hollow.js:107, 148; src/playerOnFoot.js:134 | Shaft hooks only; each needs you within a metre of the ledge before it (11 m and 23 m). |
| physics-9 | BUILT | src/hollow.js:93 | Side walls widened to 34; tests/movement.mjs:114-117 walks all four spots. |
| qa-11 | BUILT | src/stalkers.js:60-64, 74, 91, 128, 47; src/fear.js:57 | Separate dead flag and one kill(id). Node run: dead stays dead after a retry, back in a new run. Nothing kills yet: no bridge rooms. |
| qa-12 | BUILT | src/mazeRun.js:119 | Row order instead of EXIT_FIELD: the same result today. design/maze.md:116 not updated. |
| security-10 | BUILT | src/stones.js:14, 81, 104-105 | Node run: 20 fake throws from above the roof: 8 kept, none after 7 s; an honest one keeps its 3 s rest. |
| soundeng-12 | BUILT | src/mazeRun.js:341-345; src/audio.js:352 | Node run, 600 silences at 30 and 60 frames a second: exactly one drag each, on the sfx bus. |
| touch-12 | BUILT | src/playerOnFoot.js:275-281 | A creep is a sneak and the steps follow it. But the stick's dead zone 0.12 gives 0.55 m/s, above the 0.35 guard: defect 2. |
| ui-13 | BUILT | src/mazeRun.js:29, 38, 111 | Second galleries hint with the corrected text, held back while a Listener is within 28 m; plus the lesson on rows 9-10. |
| ui-14 | BUILT | src/stones.js:38-40, 121-123, 138-157 | Ring at the first hit on floor, wall or roof, no fog, hidden when nothing is hit; arc dots a little larger. |
| writer-11 | BUILT | src/mazeRun.js:19-20, 30-31, 102 | "Last door" with handprints and arrows, lure hint from row 34, "Get out" after it. design/maze.md:119 still quotes the old text. |
| writer-8 | BUILT | src/story.js:30, 219, 227; src/hud.js:22 | "djupet" in all four places; no "graven" left in src or index.html (grep). |

## defects
Ranked, worst first: id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix

1. writer-7, gameplay-8 (the lost hunk 4 of design/build-2026-12-25/check-ai.md:70-78) | src/story.js:182-183, cleared at src/stalkers.js:54 | 100, Node run |
   The message after a catch follows only the kind of beast. A Watcher always says "It saw your light", also when the torch was out and you
   walked into it or it heard you run; a Listener always says "It heard you", never "your voice" or "too close". The right cue is known at
   the catch (Node run: why = 'touch', then 'sound') and thrown away. | The first catch by W1, W2, B2 or B3 (the sleepers, and a second catch
   in a row by the same one, get their own help text). respawn() resets every beast, `why` included, one line before verdict(by) reads it. |
   In respawnAfter: `const say = this.maze.verdict(by); this.maze.respawn(); this.teachT = 0; this.hud.toast(say); saveRun(this);`.
   tests/movement.mjs:173-176 calls verdict() by hand before any retry, so it cannot see this: add one check that drives a real catch and
   reads the toast.

2. touch-12 | src/touchControls.js:67 with src/playerOnFoot.js:275 | 95 for the rule (Node run), unknown how often on a real phone |
   On a phone "Do not move" can kill you: a thumb resting 7 px from where it went down is stick 0.12 = 0.55 m/s, which is now heard as a
   sneak; caught 1.2 s after the face arrives. The guard "speed over 0.35" never applies, because the slowest stick speed is 0.55. Before
   the fix this creep was silent, so this is new. | A beast sniffing at your face, the thumb left on the stick. | Dead zone 0.2 in
   touchControls.js:67 (a UI file). Raising the speed guard instead would bring the silent creep back. Then try it on a phone.

3. new, sound list, stalkers.js item 2 | src/stalkers.js:374-377 | 95 read, not heard | With its face at yours, the sniffs and the working
   jaw play through the cave echo while the breath is dry at the ear; a long sniff (up to 1.6 s) can run into the next sound 0.9 s later;
   the jaw can come twice running. | Every near miss. | Pass the fourth argument on: `(p, v, m, c) => A.sniff(p, v, m, c)` and
   `A.jaw(p, v, 'open', m, c)`; next = the returned length + 1 to 2.2 s; never the jaw twice.

4. new, sound list, stalkers.js item 5 | src/stalkers.js:333-337 | 90, Node run | A Watcher that loses you for a moment and finds you
   again shrieks again at once: two shrieks 1.1 s apart in the run, and the clip is about 1.3 s long, so they pile up. | The torch
   flicked off and on, or a corner, during a chase. | Keep a time on `e`: shriek only if 6 s have passed, otherwise only the snap.

5. access-12 | src/main.js:518 and 629 | 100 read | With "Less shake and flashing" on, boosting still widens the view by 10 degrees and
   the sonic pulse still bends the picture. | Flow boost or the cannon in chapters 1 and 3. | `+ (calm ? 0 : skiff.boostT * 10)` and
   `shockPass.enabled = !calm && ...`.

6. sounddesign-8 | src/mazeRun.js:193; src/stalkers.js:99; src/shots.js:41, 103 | 85, Node run for the pans | With reduced motion the
   first scare's snap and rattle come from the far right (pan 0.99) while the picture cuts to the face straight ahead. The shriek is at
   0.99 in both modes. | The first scare, walking in from row 7. | `cry(0)` in both modes: the view turns or cuts for everybody now.
   If wanted, the lunge shriek at pan 0 as well.

7. new, sound list, story.js | src/story.js:111; tests/movement.mjs:192 | 100 read | Small. A landing in the maze plays one running
   step; the 'land' mode and its louder hard landing (the drop into the first hall) are never used. The test expects the old 'run'. |
   Any jump or drop in the maze. | `this.audio.footstep(vy < -9, maze ? 'land' : undefined)`, and change the mode the test expects.

8. new, sound list, stalkers.js item 3 | src/stalkers.js:380, 382, 386 | 100 read, not heard | Sniffs while it comes (every 2-4 s), moans
   (5-9 s) and chase clicks (every 0.9 s exactly) come about twice as often as the sound plan asks, so they wear out sooner. | Always. |
   `3 + Math.random() * 2`, `9 + Math.random() * 7`, `0.9 + Math.random() * 0.7`.

9. camera-14 | src/hands.js:75, 79, 96 | 60, read only | Turning right pushes the torch and the stone hand further right, ahead of the
   turn, while looking down lifts them, behind it. The comment says they lag. At most 3 cm. | Any turn. | `- this.sx` in the two
   position lines, then look at it in the browser.

10. new, older than this build, of the same kind as level-8 | src/story.js:309-315; src/mazeRun.js:105 | 60 | The first sleeper hint ("far
    down the passage, past the door") is tied to the gate at 9,16 from row 7 on, and the way there first leads away from it. Node run: a
    steady sneak goes 17.7 s without "progress" around cell 3,13, with a 6 s stop 23.8 s; the limit is 25 s. So a careful player who reads
    the two lessons shown there hears it two corridors before any sleeper or door. | Sneaking with a stop of 8 s or more on rows 10-13. |
    Offer the 'sleeper' hint only from row 13 on, as 'lure' is offered by row.

11. new | src/mazeRun.js:110-111, 322 | 80 read | The comment says the scan hint is only offered where it calls nothing down, but it waits
    only for Listeners within 28 m, and a scan is heard at 60 m. The text itself does warn. "They heard the scan" also shows when one was
    already chasing. | Lost in the galleries; a scan during a chase. | Correct the comment; in 322 compare who chases before and after hear().

12. new, continue | src/mazeRun.js:289-293; src/audio.js:379, 467 | 85 read | Trivial. After "Continue" at a plate on row 7 or deeper the
    stray pebble sounds never play: audio.inMaze is set only by mazeEnter(), which a resumed run skips. | Continue. | Set it in resumeAt().

13. docs | design/maze.md:116, 119 | 100 | Nothing in play. The spec still says "entering one saves", quotes "Follow the wind down" and
    "25 s without progress". | - | Three sentences.

Seen in passing, in files of other packages:
- src/main.js:285 with src/netGuard.js:37 | 80 read | A friend's client can send 'fell' with any beast id, and that beast is gone from your
  maze until a new run; with w0 the first scare has a snap and a rattle but no face. No honest client sends it yet. Smallest fix: ignore
  'fell' until the bridge rooms exist.
- src/main.js:129 reads `creatures.BODY_MATS`, which creatures.js does not export, so that warm-up list is empty. Most likely harmless:
  creatures.js:50-53 keeps its own see-through meshes for the warm-up. tests/shaders.mjs would settle it.

Checked and found right: every named import between the 37 src files resolves (a small script); `node --check` passes on all of src and
on the two Node tests; all element ids used by story.js and hud.js exist in index.html; a stone of your own thrown steeply through the
door from the first hall does land (Node run), it does not hang at the low roof.

## wiring
| list, hunk | state | file:line | now in the code, next to what the list asks |
|---|---|---|---|
| build-sound.md, stalkers.js voice() 1, breath | SUPERSEDED by the beasts builder's own lines, same effect | src/stalkers.js:367-372 | Now: next = the returned length (else 2.6 s Listener, 2.5 s Stare) + chase 0.1 s / at the face 0.6-1.2 s / else 1-2 s. List: length (else 1 s) + chase 0.1-0.35 s / at the face 0.6-1.2 s / else 1-2 s. close and chase are passed on. tests/rules.mjs:231-236 checks that breaths do not overlap. |
| stalkers.js 2, at the face | MISSING | src/stalkers.js:374-377 | Now: next sound 0.9-2.0 s after the last one began, the length is not used; sniff 65 %, jaw 35 % by chance, may repeat; `c` is not passed to sniff or jaw. List: next = length (jaw about 1 s) + 1-2.2 s; jaw one time in three, never twice in a row; pass c. Lengths counted from the shipped files: sniff 0.3-1.6 s, jaw 0.76 s. |
| stalkers.js 3, searching, moan, chase clicks | MISSING | src/stalkers.js:380, 382, 386 | Now: sniff every 2-4 s (list 3-5), watcherMoan every 5-9 s (list 9-16), blindClick in a chase every 0.9 s flat (list 0.9-1.6). |
| stalkers.js 4, lunge, quiet flag | IN | src/stalkers.js:98, 102, 105 | go(e, 'chase', at, true) plays no cry and no snap; one shriek at full strength (99). Node run, and tests/rules.mjs:226-230. |
| stalkers.js 5, a shriek at most every 6 s | MISSING | src/stalkers.js:333-337 | No time is kept on `e`; audio.js:274 has no limit either (the snap has 0.5 s, audio.js:259). Node run: two shrieks 1.1 s apart. |
| stalkers.js 6, bridge: fallCry, bodyFall, howl, playerFall | MISSING, the bridge rooms are not built | src/audio.js:283-302 | The four methods exist; nothing in src calls them. |
| stalkers.js, last line, barsRattle every 0.7 s | IN | src/stalkers.js:310-311; src/audio.js:277-281 | |
| playerOnFoot.js, onStep while sneaking | IN, a little changed | src/playerOnFoot.js:280-281; src/main.js:106 | Sneak step every 1.7 m (list 1.8), in the maze only; mode 'sneak', 'walk' or 'run'; no surface argument (it was optional). main.js passes the mode on only inside the maze. |
| story.js, onLand | MISSING, an older form is in | src/story.js:110-113 | Now footstep(true, 'run'); list footstep(vy < -9, 'land'). tests/movement.mjs:192 expects 'run'. |
| story.js, enterSky, wind and bed off | IN | src/story.js:157 | Also through maze.end(), src/mazeRun.js:157. |
| story.js, caught(): breath() may be dropped | IN (left in, harmless) | src/story.js:177; src/audio.js:337 | breath() does nothing while caught() runs. The timing is as assumed: taken 0.8 s (story.js:178) + fade 0.7 s (story.js:264-265). In audio.js:331-334: open at 0, snap at 0.85 s, breath at 1.2 s, levels back from 1.8 s. The breath clip is about 1.0 s, so its wet tail runs to about 2.2 s, into the fade back from black (1.8 to 2.6 s). |
| also seen: check-ai.md hunk 4, story.js, read by.why before respawn() | MISSING | src/story.js:182-183 | This is defect 1. |
| also seen: build-sound.md, mazeRun.js 5 | partly IN | src/mazeRun.js:340-351 | The drag ends a silence once (341-345). `this.entered ? ... : 0.4` was kept (346). All ambience timers are still the old numbers: silence every 40-75 s, drag 25-55 s, drip 1.5-5.5 s, knock 9-23 s, scrape 20-45 s, no gap after a drag. |
| also seen: build-sound.md, mazeRun.js 8 and 9 | MISSING | src/mazeRun.js:313 | A friend's stone is stoneHit(pan, vol * 0.7, true); the list says vol * 0.6, false. stoneDrop and boardCreak have no caller (bridge). |
| also seen: build-sound.md, mazeRun.js 2, 3, 6, 7 | IN | src/mazeRun.js:184, 192-193, 149, 152, 208 | |

## not checked
- By ear: everything about sound. The catch (open, snap, breath), the face sounds through the echo, the piled shrieks, the parting call,
  the cave. A person with headphones settles it.
- By eye: the direction of the hand sway, the torch strike, the torch and the stone hand close to a wall, the fallen stone at the bars, the
  landing ring, the catch sound against the picture. A run of tests/maze-shots.mjs, or a person, settles most of it.
- Reduced motion in chapters 1 and 3 (boost view, shock pass): read only; main.js cannot run without a graphics context.
- The resting thumb: the rule is shown in Node, how often it happens needs a real phone.
- That the sound level comes back after a catch in a real audio context: read only.
- With two real players: friendNoise and friendFell.
- tests/rules.mjs and tests/movement.mjs were read, not run. My Node runs used their stubs (bodies and sound are fakes).
- Clip lengths were counted from the MP3 frames; the loader trims a little off each end.
