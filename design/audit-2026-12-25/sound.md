# Second look: SOUND (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: sound (24 rows)

Nobody has listened, and neither have I: this machine has no speakers. Everything below is judged from code and files.
"Read" means I read the line. "Ran" means one of these, and nothing else: `node --check` on eight files; short plain-Node
snippets (clip table against the folder, the cutter's list against the table, `close` from `src/maze.js`); a copy of
`scripts/cut-sounds.mjs` with only its output folder changed, written outside the repo; short read-only ffprobe / ffmpeg /
numpy measurements of the audio files (each under 6 s, no browser). `tests/sound.mjs` and every browser test were NOT run:
all loudness numbers quoted from it are the builder's. Line numbers are the same in commits 7d5d167 and d239116 (the second
landed while I read; it touches none of the files cited here). At the end the working tree also held uncommitted edits by
others in src/main.js (one line, the warm-up call), src/warmup.js and tests/perf.mjs: no cited line moved.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| sounddesign-1 | PARTLY | src/audio.js:54,376,379; src/fear.js:31-41; src/mazeRun.js:175,182,184 | Hush has its own gain; chord, wail, breath cued after the scare. Open: 'maze' radio lines start 2 s after the scare, over them; 'entrance' speaks inside the landing hush. |
| soundeng-1 | BUILT | src/audio.js:41-43,148,170-172,482,484 | Music x0.33, engine x0.42, gate notes x1.6, pickup, relic and scan outside the maze -5 dB. Builder's numbers: flying -22, boost -19, scare -14.6. Not re-measured by me. |
| pacing-6 | BUILT | src/fear.js:11,77-78,86; src/main.js:617 | FAR 16; ring and heart volume ease to half for caged ones and unaware sleepers. The 6 s clock runs at any distance: often already eased at first approach. |
| pacing-7 | BUILT | src/audio.js:54,376,379,464; src/mazeRun.js:175,184 | Done with a separate gain (hushG), so the maze may keep calling ambLevel every frame: 2.5 s at landing, rows 6-7 until the scare. Read, not heard. |
| sounddesign-11 | BUILT | src/sounds.js:4,116-136; scripts/build-www.mjs:6; package.json:33; assets/audio/README.md:4-6 | 52 mono MP3 (probed), one folder, loader never throws, XHR fallback for file:. The desktop program loading from disk, and iPhones, were never tried. |
| sounddesign-2 | BUILT | src/sounds.js:57-65; src/audio.js:152-160,315,374; src/playerOnFoot.js:280-281; src/main.js:106; src/mazeRun.js:71 | Stone and step clips wired, own stone never muffled, bed dips on its own gain, sneaking steps sound. A friend's stone is still muffled at 0.7 (mazeRun.js:313). |
| sounddesign-3 | BUILT | src/audio.js:224-247; src/stalkers.js:22,369-371; tests/rules.mjs:231-236 | Breaths return their length; the next waits length plus a gap, with a fallback so no NaN; chase breath 0.75 s. Snore cut 0-0.74. Unheard. |
| sounddesign-4 | BUILT | design/sound-final.md:36-99,213-224 | One merged table, bridge rooms and caves included. Line 214 says every row is wired: eight rows have no caller in src/, and several 'how often' values are not met. |
| sounddesign-5 | BUILT | scripts/cut-sounds.mjs:14-38; assets/audio/README.md:38; design/sound-final.md:18 | None of the three is cut or played. Moan and wail come from Monster Noise 7, the rattle from the snore. The raw files still lie in raw/. |
| sounddesign-9 | PARTLY | src/audio.js:203,249-250,256-257,268; src/stalkers.js:376 | Audio half in: sniff and jaw go dry when close, drool always dry. Caller half missing: stalkers.js never passes close, so both still echo at your face. |
| soundeng-2 | BUILT | src/audio.js:192-194,275,345,348,352; src/sounds.js:39; src/stalkers.js:364 | Muffle is 1500 Hz, Q 0.5; knock, scrape and drag keep 650 Hz; muffled claws add a low knock. Read only. |
| soundeng-4 | BUILT | src/mazeRun.js:184; src/audio.js:376; src/fear.js:32-33 | Air stops from row 6 and the scare ends it; a walker gets about 1.7 s of it. Chord now 5 s after the scare. |
| soundeng-5 | BUILT | src/audio.js:385-390; src/mazeRun.js:149,157; src/story.js:157 | caveAmbience holds a low bed, wind and drips in the swing cave and on the climb; both are zeroed on entering chapter 3. |
| soundeng-6 | BUILT | src/audio.js:224-227,231,241; src/stalkers.js:369-371 | Chase flag gives one short breath in and out (every third only out); the next never starts before the last has ended. |
| soundeng-7 | BUILT | src/audio.js:152-160,315-317; src/sounds.js:57-65; src/main.js:106 | Maze steps and stone raised (table targets -35, -31, -42 and -32 LUFS), only in the maze; the chapter 1 step is untouched. Levels not re-measured. |
| release-13 | PARTLY | design/sound.md:3,14,17 | sound-final.md and the audio README are clean. sound.md still names folders on a local D: drive in three lines, and has no 'superseded' note. |
| release-2 | BUILT | scripts/build-www.mjs:6; package.json:33; src/sounds.js:4; design/handover.md:113 | Both builds and the publish step take assets/audio/game only; addresses are relative to the module. Copy tried into a scratch folder: 52 files, no raw. |
| release-6 | BUILT | assets/audio/README.md:21-39; src/soundCredits.js:5-11 | The three clips are not used; every one of the 43 sources has a maker row and a credit. Their raw copies remain in the public repo. |
| sounddesign-10 | BUILT | src/audio.js:164-168,319-323; src/main.js:452; src/mazeRun.js:120 | Torch is noise only; checkpoint is a stone, a breath out and one low D. An empty-hand throw press still plays the skiff switch tone (mazeRun.js:135). |
| sounddesign-13 | BUILT | scripts/cut-sounds.mjs:15-38,62,71-87; src/sounds.js:109-114; src/audio.js:125 | Cut list as measured, float, -3 dBFS, mono; pick() never repeats. A scratch copy of the cutter reproduced all 52 files byte for byte. |
| sounddesign-14 | BUILT | index.html:94; src/comfort.js:21,28; src/settings.js:12; src/audio.js:94-95 | One slider on the pause screen and, lent, in the start-screen panel; saved; clicks and keys inside do not resume; mute, start and slider share masterGain(). |
| soundeng-10 | BUILT | src/stalkers.js:98-99,102-105; src/mazeRun.js:192-193; src/audio.js:274; tests/rules.mjs:226-230 | lunge() goes quiet into the chase and plays one shriek at full level; the maze adds one snap and one rattle. The clip carries the level (-17). |
| soundeng-8 | BUILT | src/audio.js:409; src/fear.js:86 | Knock raised 0.4 to 0.9 and 0.07 to 0.1 s; the floor stays 0.25 as the verdict advised. |
| soundeng-9 | BUILT | scripts/cut-sounds.mjs:36-39,79-87; src/audio.js:142 | Loops high-passed, crossfaded 2 s, no DC; measured: seams hold, bed under 60 Hz is 6 %. But they play at rate 1, not the planned 0.8 and 0.85. |

Count: BUILT 21, PARTLY 3, NOT BUILT 0, CUT 0, CANNOT TELL 0. "BUILT" here means the code does what the FIXNOTE asks and is
reached in play; it never means "sounds right".

## defects
Ranked, worst first. `id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix`

1. sounddesign-9, wiring | src/stalkers.js:375-376 (audio half: src/audio.js:249-257) | 95 | At a near miss the snorts and the opening jaw still come through the cave echo while the breath is dry. They come every 0.9 to 2 s from the one nose clip, about twice as often as the plan allows ("any denser and it turns comic"), and the jaw can come twice in a row (12 % of the time). | Every near miss (state sniff, within 3.2 m). | Take the fourth value: `(p, v, m, c) => A.sniff(p, v, m, c)` and `A.jaw(p, v, 'open', m, c)`; keep what sniff returns: `e.voiceT = (len || 1) + 1 + Math.random() * 1.2`; jaw one time in three, never twice.
2. new (plan: "wearing out") | src/stalkers.js:333-337 | 85 | The shriek, the loudest clip in the game (-17 LUFS, 1.2 s), plays again each time a Stare finds you anew: at every corner of a lit chase, and about once a second if you flick the torch at the cage. Shrieks then lie on top of each other. | A Stare loses you for more than 0.5 s and sees the light again (its suspicion refills in about 0.2 s). | A time per beast: `if (this.time - (e.cryT ?? -9) >= 6) { e.cryT = this.time; ...shriek }`; the snap as now.
3. sounddesign-1 | src/mazeRun.js:182 (with :190, src/fear.js:33, src/hud.js:50-51,130) | 75 | The two radio lines about eyes and feet are let go 2 s after the first scare, once you are past row 8. Their second line (about 6.4 s later) then growls over the far wail or the breath behind you. The table puts those at -36 and -34 LUFS; the radio voice is in no table and was never measured (my rough reckoning from its gains: about -32). A slow player gets the lines in the first chamber instead, and they can run on into the hush at the door. | Walk on to the checkpoint within about 10 s of the scare: the normal case. | Hold 'maze' until the scare's cues are done: add `&& !this.fear.cue.length` (or a 12 s clock from the scare) and use `r < 4` for the early case. The 'entrance' line at mazeRun.js:175 is spoken in the first second of the 2.5 s landing hush; that is what design/scares.md:27 asks for, but not "only your steps" (design/sound-final.md:121).
4. new, seam stalkers / audio / test | src/stalkers.js:130,345; tests/sound.mjs:117-119 | 85 | Whether a beast at arm's length sounds "at your face" depends on which side of a cell line you stand. When it stands in the next 4 m cell (54 % of the standing spots I sampled in rows 18-36), the path distance reads 4.0 and `close` 0.25: the breath goes through the echo at about -28 instead of dry at -25. The -21 to -22 "at your face" that tests/sound.mjs reports is for 1 m and close 1, which the game never gives: a sniffing beast stops at 2.5 to 2.6 m and backs off to 1.9 m if you close in. | Any near miss. | In sound(): `const near = e.los ? e.d : e.pathDist` for `close` (and for vol); measure the face case at 2.5 m in the test.
5. soundeng-9, new | src/audio.js:142; scripts/cut-sounds.mjs:36-38; design/sound-final.md:74-75 | 85 | The maze bed and the deep bed play at normal speed. The plan and the cutter's own comment say 0.8 and 0.85, and the filters were set for that, so the bed is a major third higher and brighter than planned (its high-pass sits at 75 Hz, not 60, its low-pass at 1750, not 1400). The level check cannot see it. | Always in the maze once the loops have loaded. | In loop(): `s.playbackRate.value = { bed: 0.8, deep: 0.85 }[name] || 1`, then set LOOP_GAIN again with `node tests/sound.mjs --tune`. Or cut with the plain filter values and correct the plan.
6. new, wiring | src/mazeRun.js:340,348-351 | 90 that the numbers differ; the effect needs ears | The ambience is busier than planned and does not tighten with depth: drips every 1.5 to 5.5 s (plan 3 to 9), knocks 9 to 23 s (14 to 30), the far grinding every 20 to 45 s (45 to 90) with no rest after a drag although both are the same recording, silence drops every 40 to 75 s (60 falling to 35). | Always in the maze. | The timers of build-sound.md, MAZE 5.
7. pacing-6 | src/fear.js:77 | 85 | The red ring and the heart's volume are already at half when you first come near the caged Stare, the caged Listener and both sleepers. The 6 s run whenever the nearest beast in the whole maze is one of those, from the landing on, and never start again while that holds. A straight walk from the landing to the bars takes about 6 s, so anyone who stops on the way (the first stone lies there) meets the first scare with the ring at half, halved again by the close-up (src/main.js:617); the heart keeps its strength there only through panic. | Rows 0-17, and near the last sleeper. | Count only when it is near: `closest && nearest < FAR && (...)`.
8. new, seam core / sound | src/tools.js:85 -> src/audio.js:150; src/main.js:279 -> src/audio.js:171 | 95 | With friends in chapter 1: a friend's breaking glass and his beacon chime sound at full volume at any distance up to 150 m. The distance value is handed over, but shatter() and pickup() take no argument. | A friend shatters a crystal or takes a beacon within 150 m. | `shatter(v = 1)` and `pickup(v = 1)`, each vol times v.
9. sounddesign-1 (the owner's breath behind you) | src/fear.js:40 | 70 | The breath behind you is left out unless you are still within about 23 m along the floor of the cage 9.5 s after the scare. A player who walks on (4.6 m/s) is past that after 3.5 s. The sound test always hears it, because its stand-in for the beasts ignores distance (tests/sound.mjs:127). | Walk on after the scare. | Cue it at about 4 s, or let it play out to 40 m: it has a real source either way.
10. new | src/main.js:106; src/playerOnFoot.js:280-281; no caller in src/ for boardCreak, stoneDrop, howl, fallCry, bodyFall, playerFall | 100 | Never heard in the merged game: wet steps, boards, a stone down the drop, the howls, the falling cry, the body landing, your own fall. Five shipped files can play from nowhere (wet-1, wet-2, wet-3, creak-1, monster: 28 kB); the Listener's own voice clip is one of them. "Every clip is used" in the test means "named in the table". | Bridge rooms are not built; no caller passes a surface. | Nothing until the bridge rooms exist. Pass a surface in the swing cave, or leave the five files out.
11. new | src/mazeRun.js:289-293 with src/audio.js:379,467 | 85 | In a continued run (from any checkpoint but the first) the pebble you did not touch never comes: only mazeEnter() tells audio.js that it is in the maze, and a resumed run skips it. | Continue from the start screen. | In resumeAt(): `this.audio.inMaze = true`.
12. new | src/mazeRun.js:313 | 90 | A friend's stone is low-passed (muffled true) at 0.7. The plan: the lure is never muffled, and a friend's is at 0.6. | A friend's stone lands in your maze. | `stoneHit(pan, vol * 0.6, false)`.
13. sounddesign-10 | src/mazeRun.js:135 | 90 | Pressing throw with empty hands in the maze plays the cockpit switch's two notes (330 and 220 Hz), the tone the torch has just lost. | Throw key with no stone, at most every 3 s. | A dry puff instead, for example `this.audio.torch?.(false)`.
14. new | src/stalkers.js:34; src/audio.js:268 | 70 | Every drop of saliva that lands within 4.5 m sounds. The plan's "at most every 1.8 s" is in neither file. | A drooling beast at your face. | In drool(): `if (t < this.droolT) return; this.droolT = t + 1.8;`.
15. new | src/story.js:110-113; src/audio.js:156-157; tests/movement.mjs:192 | 90 | Nothing wrong is heard: a long fall in the maze only lacks its +2 dB. The mode 'land' in audio.js is never passed, and the movement test asserts the older 'run'. | Any landing in the maze. | Pass `(vy < -9, maze ? 'land' : undefined)` and change the test, or drop the mode.
16. new | src/audio.js:379 | 55 | The one drip 3 s after landing goes through the ambience while that is still nearly closed (gain 0.11 rising to 0.2): some 15 to 19 dB under a normal drip, probably not heard. | Every landing. | Send it past the hush as drag(.., after) does, or cue it at 6 s.
17. new | src/stalkers.js:99 against src/mazeRun.js:192-193 | 60 | At the first scare the shriek comes from the beast's side (hard right for a player walking in) while the snap and the rattle come from straight ahead. With reduced motion all three share the beast's side. | The first scare, without reduced motion. | One pan for all three.
18. docs | design/sound-final.md:214; design/scares.md:27-28; design/handover.md:124; design/sound.md:1 | 100 | Not in the game. The plan says every row is wired (see 1, 2, 6, 10). The scare note still puts chord, wail and breath at the entrance; they now follow the scare. The handover still says all sound is computed. sound.md has no line saying it is superseded. | - | Correct the four places.

What `tests/sound.mjs` measures, and what can pass while the sound is wrong (read at tests/sound.mjs:18,59-67,84-94,117-131,152,170):
- It never starts the game. It loads `src/audio.js`, `src/sounds.js` and `src/fear.js` into an empty page and calls the methods with its own arguments. No caller is tested, so defects 1, 4, 8, 12 and 15 are invisible to it. Only `tests/rules.mjs` (one shriek at the lunge, breaths do not overlap) and `tests/movement.mjs` (each pace has a step) look at callers.
- A clip passes if its loudest 400 ms is within 2.5 dB of a number in the same table and its peak is under -2.5 dBFS. Which recording it is, its speed and its character are not checked (defect 5).
- The computed body passes if it is above -60 LUFS and does not clip. It is not held to the event's level. Four events have no such check (rope, checkpoint, caughtOpen, pebble).
- "Every clip is used" means named by an event, not reachable from the game (defect 10).
- The build check counts the folder name in package.json and build-www.mjs together and wants two. build-www.mjs alone has two, so package.json could lose its entry and the check would still pass.
- Gate, pick-up, relic and the scan outside the maze only have to lie between -40 and -14 LUFS (tests/sound.mjs:170): the 5 dB they were lowered is not checked.
- The first scare is put together by hand with a stand-in for the beasts that always answers (defect 9), and with the shriek at pan 0.
- Failing files are tested by a decoder that rejects. A missing file (404), the file: fallback and a file that decodes to silence are only covered by reading: src/sounds.js:116-122,131-132,142.

## wiring
`list, hunk | IN / MISSING / SUPERSEDED | file:line | note`. B = design/build-2026-12-25/build-sound.md, P = design/build-2026-12-25/plan-check.md.

B, MAZE src/mazeRun.js
- B maze 1, mazeEnter on landing, once | IN | src/mazeRun.js:174-175 | Only one call is left.
- B maze 1, hold back 'maze' and 'entrance' | MISSING (in part) | src/mazeRun.js:175,182 | 'entrance' is said at landing. 'maze' waits for 8 s and for row under 5 or over 8, and only 2 s after the scare (defect 3).
- B maze 2, hush(12) from row 6 | IN | src/mazeRun.js:184 | Rows 6 and 7, once, not after the scare. fear.scare(1) and fear.reset() end it (src/fear.js:21,32).
- B maze 3, scare pan | IN | src/mazeRun.js:192-193 | With reduced motion the beast's own pan, else 0.
- B maze 4, new Fear(audio) | IN | src/mazeRun.js:82; src/fear.js:14 | A second argument is still passed and ignored. Harmless.
- B maze 5, end a silence once, then drag(.., true) | IN | src/mazeRun.js:341-345 | Or the parting moan.
- B maze 5, mazeBed(level, depth) | IN | src/mazeRun.js:346 | depth = r / (ROWS - 1). The `entered ? ... : 0.4` part is kept. Harmless.
- B maze 5, timers | MISSING | src/mazeRun.js:340,348-351 | Old values, none by depth, no 20 s between drag and scrape (defect 6).
- B maze 6, idle(): caveAmbience | IN | src/mazeRun.js:149 | (dt, 'swing' or 'climb', height 0..1).
- B maze 7, long moan on the last ledge | IN | src/mazeRun.js:152 | watcherMoan(0.1, 0.45, true, true), once.
- B maze 7, last room: hush(2), then the long moan | SUPERSEDED | src/mazeRun.js:22,208,344,150 | By the maze's own 2 s quiet (ambLevel 0.04) and watcherMoan(0, 1, true, true). The row is found from the last sleeper, not by number.
- B maze 8, a friend's stone | IN (other values) | src/mazeRun.js:313 | 0.7 and muffled (defect 12).
- B maze 8, stone over the edge: stoneDrop | MISSING | src/stones.js:113 | A stone that falls out of the world is dropped without a sound. No bridge rooms.
- B maze 9, boards: boardCreak | MISSING | - | No bridge rooms.

B, MAZE src/stalkers.js voice()
- B stalkers 1, breath: length out of the callback, next = length + gap | IN | src/stalkers.js:341-346,369-371 | Fallback 2.6 / 2.5 s (:22). The chase gap is a fixed 0.1 s.
- B stalkers 2, at the face: close to sniff and jaw, turns, length | MISSING | src/stalkers.js:375-376 | Defect 1.
- B stalkers 3, searching sniff 3-5 s, moan 9-16 s, chase clicks 0.9-1.6 s | MISSING | src/stalkers.js:380,386,382 | Still 2-4 s, 5-9 s and 0.9 s.
- B stalkers 4, lunge(): quiet flag on go() | IN | src/stalkers.js:98,102-105 | tests/rules.mjs:229 checks it.
- B stalkers 5, cry(): a shriek at most every 6 s per beast | MISSING | src/stalkers.js:333-337 | Defect 2.
- B stalkers 6, bridge: fallCry, bodyFall, howl, playerFall | MISSING | - | Audio half at src/audio.js:283-302. The hooks kill(id) and onFell exist (src/stalkers.js:60; src/mazeRun.js:73,316); onFell is set in src/main.js:291 and never fired.
- B stalkers, barsRattle every 0.7 s | IN | src/stalkers.js:311; src/audio.js:277-281 | audio.js picks the long or the short one.

B, MAZE src/playerOnFoot.js and src/story.js
- B foot, onStep while sneaking, with the mode | IN | src/playerOnFoot.js:280-281 | Every 1.7 m, only in the maze.
- B foot, surface | MISSING | src/playerOnFoot.js:280-281; src/main.js:106 | Never passed (it was optional).
- B story, onLand with 'land' | SUPERSEDED | src/story.js:110-113 | By the earlier form `footstep(true, maze ? 'run' : undefined)` (defect 15).
- B story, enterSky(): wind(0, 0), mazeBed(0) | IN | src/story.js:157; src/mazeRun.js:157 | Twice.
- B story, caught(): breath() may go | IN | src/story.js:177 | Left in; audio.js ignores it for 3 s after caught() (src/audio.js:329,337). Timing 0.8 s + 0.7 s unchanged (src/story.js:178,264).

B, CORE
- B core, main.js onStep | IN | src/main.js:106 | `story.inMaze` where the list has `G.chapter === 2`: in the swing cave and the climb the chapter 1 step plays. No surface.
- B core, torch key | IN | src/main.js:452 | 
- B core, setPaused | IN | src/main.js:374 | 
- B core, volume follows settings | IN | src/audio.js:23 | Also called from src/main.js:136,161 and src/comfort.js:25-26. Harmless.
- B core, maze flag to audio.update | IN | src/main.js:542 | 
- B core, remotePlayers friendStep | IN | src/remotePlayers.js:110-113; src/main.js:292-295 | Every 2.6 m, none when he sneaks, is in the air or moved over 3 m in one update.

B, UI
- B ui, credits panel from SOUND_CREDITS | IN | src/credits.js:3,7; src/comfort.js:39-42 | `what` is read when the list is drawn. `url` is never shown.
- B ui, volume slider | IN | src/comfort.js:21; index.html:94 | 
- B ui, mic.js holds the peak of outLevel | IN | src/mic.js:77-78 | 

B, TEST, lead and docs
- B test, script test:sound | IN | package.json:11; tests/run.mjs:15 | 
- B lead, publish step names assets/audio/game | IN | design/handover.md:113 | 
- B lead, try the desktop build once | MISSING | - | Not done, and cannot be done here.
- B docs, sound.md local folders and "Superseded" | MISSING | design/sound.md:3,14,17 | 

P, only where it adds to or differs from B
- P maze, first scare: one snap, one rattle, pan 0 | IN | src/mazeRun.js:192-193 | 
- P maze, last room found from the grid | IN | src/mazeRun.js:22,208 | 
- P maze, a friend's stone at 0.6 | IN (other values) | src/mazeRun.js:313 | 0.7 and muffled.
- P stalkers, sniff returns its length; take it out with a fallback | MISSING | src/stalkers.js:376,380 | The return value is not used.
- P stalkers, close and chase to the breaths | IN | src/stalkers.js:369 | 
- P stalkers, close to sniff and as the last argument of jaw | MISSING | src/stalkers.js:376 | 
- P story, onLand `footstep(vy < -9, m ? 'run' : undefined)` | IN | src/story.js:110-113 | `hard` is always true.
- P core, scanPing stays at full level in the maze | IN | src/audio.js:148 | From the maze flag; no caller change.
- P core, volume through audio.setVolume | IN | src/audio.js:95 | 
- P ui, index.html credits | IN | src/soundCredits.js:6-10; index.html:125 | The list is built by code, not written in the page.
- P docs, design/scares.md S1 breath from nowhere | MISSING | design/scares.md:27-28 | The text still has the old entrance. The code gives the breath a real source (src/fear.js:40).

The contract of src/audio.js (read; every call site in src/ found by grep, argument order checked)
- hush(sec, air = 1) | src/audio.js:376 | callers src/fear.js:21,32 (0); src/mazeRun.js:184 (12) | ok
- grab() | :325 | src/fear.js:39 (by name from the cue list) | ok
- caveAmbience(dt, kind, k = 0) | :385 | src/mazeRun.js:149 | ok
- mazeEnter() | :379 | src/mazeRun.js:175 | ok
- mazeBed(level, depth = 0) | :355 | src/mazeRun.js:346,157; src/story.js:157 | ok
- stoneHit(pan, vol, muffled) | :315 | src/mazeRun.js:71,313 | order ok
- stoneDrop(pan, vol) | :309 | none | 
- boardCreak(pan, vol) | :304 | none | 
- fallCry(pan, vol, muffled), returns seconds (0 unheard, clip length, 1.8 computed) | :289-294 | none | 
- bodyFall(pan, vol) | :296 | none | 
- howl(kind, pan, vol, muffled) | :283 | none | 
- playerFall() | :298 | none | 
- friendStep(pan, vol) | :162 | src/main.js:294 | ok
- torch(on) | :164 | src/main.js:452 | ok
- setPaused(on) | :97 | src/main.js:374 | ok
- footstep(hard, mode, surface) | :152 | src/main.js:106; src/story.js:111 | order ok; surface and 'land' never passed
- blindBreath(pan, vol, muffled, close = 0, chase = false), returns seconds | :229-237 | src/stalkers.js:369 | ok, length used at :371
- watcherBreath(same), returns seconds | :239-247 | src/stalkers.js:369 | ok
- sniff(pan, vol, muffled, close = 0), returns seconds | :249-254 | src/stalkers.js:376,380 | order ok; close missing at the face, length unused
- jaw(pan, vol, kind = 'open', muffled = false, close = 0) | :256-266 | src/stalkers.js:105,376; src/mazeRun.js:192; src/audio.js:331 | order ok; close missing at the face
- watcherMoan(pan, vol, muffled, long = false) | :272 | src/stalkers.js:387; src/mazeRun.js:150,152,344 | ok
- blindClick(pan, vol, hunting, muffled) | :215 | src/stalkers.js:336,384 | ok
- barsRattle(pan, vol) | :277 | src/stalkers.js:311; src/mazeRun.js:192 | ok
- drag(pan, vol, after = false) | :352 | src/mazeRun.js:344,348 | ok
- watcherShriek(pan, vol, muffled) | :274 | src/stalkers.js:99,335 | ok
- No call with its arguments in the wrong order was found. All 54 audio method names called from src/ exist in audio.js (ran a script). Two calls pass an argument the method does not take: shatter (src/tools.js:85) and pickup (src/main.js:279), defect 8.

Clips, files and builds
- src/sounds.js:5-9 names 49 clips and 3 loops; assets/audio/game/ holds exactly those 52 .mp3 and nothing else (ran). Every clip is named by at least one of the 51 events. Five can only be reached through methods nothing calls (defect 10).
- scripts/cut-sounds.mjs:14-38 has the same 49 + 3 names from 43 raw sources, all present. A copy of it with only the output folder changed gave 52 files identical byte for byte to the shipped ones (ran, 5 s, with the ffmpeg on this machine).
- ffprobe: all 52 are MP3, mono, 48 kHz, 96 kbps (the loops 64), without tags; peaks -2.7 to -4.4 dBFS; 782 kB.
- Loops: bed 20.3 s, deep 16.3 s, wind 20.3 s; the window from 0.1 s to 0.1 s + loop length repeats (difference -53, -35 and -23 dB); no DC. src/audio.js:142 sets loopStart and loopEnd inside the padding.
- scripts/build-www.mjs:6 and package.json:33 name assets/audio/game only; raw/ is in neither. 50 raw files are in the repo (11 MB), 7 unused, as assets/audio/README.md:37-39 says.
- Fallbacks (read): play() returns 0 when any layer's clip is missing (src/audio.js:124; src/sounds.js:148), and every method then plays its computed body; load() catches per file and never rejects (src/sounds.js:128-136). I found no path that throws. The pebble is silent without its clip, by design.
- Credits: the five makers in src/soundCredits.js:6-10 are the five makers of the 43 sources in assets/audio/README.md:23-35. Tags inside the raw files name the maker for the rubberduck and garsipal files (ran ffprobe).

## not checked
- How anything sounds. The owner's listening list is at the end of design/sound-final.md. The weakest guesses stay as the plan names them: the snore as a breath, one nose clip, one step sound.
- Every loudness number. `tests/sound.mjs` was not run by me; what I measured myself is file length, peak, loop seam and tags.
- The desktop program reading the files from disk, a real iPhone or an older Safari. One run of each settles it; if loading fails the console says "sound: N files not loaded" and the computed sounds play.
- The licence proofs. They point to pages and indexes outside the repo, which I did not open. Kenney's six clips rest on a collection's index, and two of Ben Burnes' files carry his project's name in their tags, not his own.
- Defect 5: whether the beds are better at rate 1 or at 0.8 is for ears; that plan, cutter and player disagree is read.
- Drips 3 and 6 begin with a faint tick 0.1 to 0.2 s before the drop (measured in the raw file). The wind loop swings 13 dB between its quietest and loudest second (measured), though it is the guide to the way out. Both need ears.
- Defects 3, 9, 16 and 17 are worked out from timers and distances in the code. A played first scare with the sound on settles them.
- Co-op by ear: a friend's steps and stone, with two machines.
- Whether the lowered chimes of chapters 1 and 3 (gate, pick-up, relic, scan) sit where the plan wants them (-26 to -24): the test's window for them is 26 dB wide, so only a new render says.
- The first heartbeats under the bed on a laptop (soundeng-8), the Stare round a corner (soundeng-2) and the stone at 12 m (soundeng-7): the code is in, the result is only the builder's render.
