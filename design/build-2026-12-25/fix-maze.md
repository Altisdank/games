# Report: fix:maze

## built
Files: `src/story.js`, `src/mazeRun.js`, `src/stalkers.js`, `tests/rules.mjs`, `tests/movement.mjs`, `design/maze.md`. No other file is touched.
Every fault below was first shown by a new check that failed for that reason, then mended; the check passes now. R is `tests/rules.mjs`, M is `tests/movement.mjs`. "Before" is what the new check printed on the old code.

THE FIFTEEN
1. **The text after a catch** (a-1, b-1, c-1): mended. `respawnAfter()` takes `maze.verdict(by)` before the retry wipes `by.why`. M walks into W1 in the dark for a real catch, then goes three more times through `story.caught()`, and reads the toast each time: touch, sound, voice and light each get their own line. Before: "It saw your light" for all of them.
2. **The first scare given away** (b-3): mended. A probe over rows 0 to 7 showed that only row 7 leaks: lit floor from the whole cell, the player himself from its last 0.4 m. `MazeRun.update()` now hands the beasts your light in row 7 only once the scare has played. M: 16 s lit in that cell and the caged one stays on patrol with suspicion 0, no claws, no rattle, no warning; one step on and it lunges. Before: claws and a rattle.
3. **Scan or cannon in the climb shaft** (a-4): mended. `loud()` returns unless the player is in the maze. M: both at the foot of the shaft wake nobody; the same scan inside brings the last sleeper. Before: B3 and b4 in chase.
4. **Continue at the first plate and sprint** (a-6): mended. The scare no longer waits for the grace. M: continued there, Shift and forward from the first frame, the scare comes on row 8. Before: it never came.
5. **Sounds at the face, shrieks, pace** (a-3, a-5, c-3, c-4, c-8, sound-1, sound-2, sound-4): mended in `voice()`, `cry()`, `sound()` and `lunge()`.
   - Snorts and the jaw get the closeness value. The next one waits for the returned length (1 s when none is returned) and 1 to 2.2 s more. The jaw is one sound in three and never comes twice running. R, one run: 89 of 89 dry, none early, 24 jaws of 77, none twice. Before: 0 of 164 dry, 158 early, 25 twice.
   - Volume and closeness use the straight distance when the beast is in sight. R: the breath at arm's length has closeness 0.62, 0.62, 0.61 in the same cell and in the next. Before: 0.62, 0.25, 0.25.
   - A Watcher shrieks at most every 6 s; sooner, only its jaw snaps. The lunge of the first scare counts. R: torch flicked off and on for 14 s gives 2 shrieks 6.6 s apart and 6 snaps. Before: 6 shrieks, 1.8 s apart.
   - Moans every 9 to 16 s, snorts on its way to you every 3 to 5 s, chase clicks every 0.9 to 1.6 s. R measures all three. Before: 5 to 9 s, 2 to 4 s, 0.9 s flat.
6. **The first scare from one side** (a-7, c-6, sound-17): mended. Shriek, snap and rattle are at pan 0 in both modes. R for the shriek, M for all three. Before, with less shake: 0.00, 0.99, 0.99.
7. **Landing** (a-8, c-7, sound-15): mended. `footstep(vy < -9, 'land')`. M: a hop lands soft, a 9 m drop lands hard, no running step. The old check asked for 'run'.
8. **Small sounds** (a-9, sound-6, sound-12, sound-13): mended. Drips every 3 to 9 s. Knocks and drags every 30 s by the door, every 14 s in the last rows. Silences every 60 s falling to 35 s. The far scrape every 45 to 90 s and never within 20 s of a drag, either way round (a due scrape holds the drag back, and the silence that ends in one). The room is at full level until the landing takes it away. A friend's stone at 0.6, not muffled. Empty hands: `audio.torch(false)`, a puff, not the switch's two notes. M runs 4000 s of ambience at row 2 and at the third row from the end. Before: drips 1.6 s apart, scrapes 21 s apart and 0 s from a drag, the same pace at both depths.
9. **Radio over the scare** (sound-3): mended. The two lines wait until the scare's cues are done and 1.5 s more; the early case is rows 0 to 3. A line that is already waiting is kept back from the door (rows 6 and 7) until then, in order, and the line on the screen keeps its own time. `fear.busy` is read as agreed. M: both cases. Before: begun at 8.0 s into his cries.
10. **Advice after a catch** (b-4, b-5): mended. The toast comes when the fade has cleared, not 0.7 s into it, and asks for 4.5 to 9 s by its length (hud.js must take that second argument: wiring 1). The way out after four catches is drawn at that same moment. M checks both; a browser run measured them (see checked).
11. **Saved runs** (b-6, b-7, b-8, c-12, sound-11): mended. Gates: the first `run.gates` are marked passed and the count cannot pass their number. Pebbles: on the first frame back in the maze with the entrance behind you, `audio.mazeResume?.()` is called and `audio.inMaze` set; that covers Continue and going out through a door and back. Another grid: `loadRun()` gives the run with `cp: null`, so it goes on from the top of the Hollow. M: all of it, also a save with 99 gates.
12. **Hints** (b-9, c-10, c-11): mended. The sleeper hint belongs to its room: from two rows before its door, read from the grid. The corridors before it have their own key (`cages`) and no hint. The comment on the scan hint says what the code does. "They heard the scan." needs a Listener that the scan itself set off. M: 70 s still on row 12 gives no line, 25 s in the room gives one. Before: the sleeper hint after 25 s on row 12.
13. **Texts** (ui-9, ui-10, ui-12, access-3): mended. With the sneak switch on the lesson says "Tap C to sneak, and again to stop." Touch help for the climb says Climb. A Watcher's chase counts as Seen until it gives up. The objective is "Follow the handprints to the last door". M checks all four. Five Swedish lines that the UI audit named in these files are reworded (synhåll, "Så här nära hör den dig …", vädrar, "högra halvan av skärmen", "Hålan under staden").
14. **Notes** (a-13, c-13, core): `design/maze.md` corrected: saves only forward, the retry line, saved runs, the objective texts, hints, the scan, the pace of every sound, the lesson texts, a friend's throw, the tests.
15. **b-10: it happens.** M shows it at every run as KNOWN: rope held, then jump held up to the hook, nothing else pressed: 9 of 9 fall into the deep (three hooks, three frame rates). The hunk is wiring 2.

ALSO BUILT
- No scare is staged at an empty cage (w0 killed by a friend's `fell` message): no cry, snap or rattle at nothing. M.
- The parting call hangs on the row before the exit (`EXIT[1] - 1`), not on the last sleeper. It is the same row today, and stays the last row when rooms go in.
- A pass at random is part of R: 16 spots and 8 wild players at every run, and `node tests/rules.mjs random 400 150 300` for the long one. M has a short one through the whole game.
- In both tests every row below 25 is counted from the grid (B3's first route point, b4's door, `EXIT`). M reuses one spare game for the single checks: building a game was most of its time.

## dropped
- Measuring progress with `EXIT_FIELD` (the other fix offered for b-9). With the hint tied to the room it is not needed; straight-line progress is kept.
- The sneak switch is not cleared at a retry (agreed with UI).
- The limit on drops of saliva (sound-14) is in audio.js.
- w0 still moans on its patrol timer before the scare, like any Watcher (now every 9 to 16 s). Left as it is: dread, not a warning. Say if it should be silent until its moment.

## checked
- `node tests/rules.mjs`: 112 ok, 0 FAIL, "all rules hold" (93 before this work).
- `node tests/movement.mjs`: 87 ok, 0 FAIL, 1 KNOWN, "all good" (51 before).
- Some new checks roll dice for sounds (which snort, how long a pause). On the final files R ran 20 times and M 12 times in a row without a failure.
- `node tests/rules.mjs random 400 150 300` (57 s): "400 random spots, 150 s each, still, silent and dark, stones landing about: never taken (a face at yours 3066 s in all)" and "300 wild players (sneak, walk, run, light, voice, scan): taken 994 times, always for a cause that can be told (sound 687, light 215, voice 73, touch 19); no beast in a niche, a wall or off the grid (0)".
- The same kind of pass, one seeded script outside the repo, on `stalkers.js` before and after this work: 0 catches in 400 still spots both times, 973 catches of wild players both times, and the same hash of every beast's position twice a second. The changes to the voices moved no beast. The longest stay within 4 m by a beast with no post there was 56 s both times (B2, with the player on its turning point).
- Through the whole game (story, maze, scripted moments, the real player object), a second script outside the repo: 200 spots, 90 s each, torch out, not a step, stones landing about: caught 0, a face at the player's 791 s in all. Half of them had the entrance, the cage and the first visit still ahead.
- `node --check` on the five code files: clean.
- Browser, software rendering, through the slot keeper, on the final code: `JOBS=1 node tests/run.mjs maze watcher sneak stones caught run`: 6 tests, 24 checks, 0 failed, 238 s.
- Browser, one scratch script: walked into W1 in the dark four times. First toast "You came too close. Stand still when one is near.", 2.6 s after the catch, with the fade at 0 (it had been 1) and the HUD at full strength. Second: "It circles the middle of the galleries …". Fourth: the way out drawn, 2.48 s of it left when the picture was back. A Watcher hunting with the torch just put out: eye "Seen", warning "Run! Then break its sight." No page errors. Four pictures looked at: the route lies on the floor, the eye is open and red. The toast itself is not in the first picture: a picture takes seconds here and the toast runs on the wall clock.
- `node tests/shaders.mjs`, through the slot keeper: 39 ok, 0 FAIL, "No shader is built during play." 72 programs before play and none after at every one of 28 steps, the same lights all the way.
- Browser, the same way, the other sections that read these texts or play the maze: `JOBS=1 node tests/run.mjs swedish coopmaze phonemaze climb`: 4 tests, 21 checks, 0 failed, 169 s.
- The hunks of wiring 1 and 2, applied to a copy outside the repo: each old text is found exactly once. With hunk 2 the KNOWN line turns to ok (0 of 9 fall, the others hang on the rope) and every other check of M passes; R holds.
- graphify: `graphify update .` before the work and after it; `explain` and `affected` used for `respawn` and `verdict`.

## notVerified
- Nobody has heard anything. The pace of the voices and the small sounds, the dry snorts, the 6 s between shrieks, the 1.5 s the radio waits and the puff for an empty hand are numbers from the sound plan, not ears.
- The longer time for a long line of advice needs wiring 1. Until then every line has 4.5 s, counted from when the picture is back.
- `audio.mazeResume` and `fear.busy` do not exist yet in this branch: both are called so that nothing breaks without them. Only the field `audio.inMaze` was seen to be set.
- No phone: the Climb text was only read against the button's label.
- Swedish was written and read by one reader.
- Not run: the smoke sections lobby, drive, trench, fissure, relic, swing, pause, sky, bridge, broken, mic, coop, hostleft and phone, and `hostile`, `net`, `sound`, `perf`, `maze-shots`.
- The retry line and the eye were looked at in software rendering at 1280 x 720 only.

## wiring
1. `src/hud.js` (UI). A line of advice asks for its own time.
   OLD: `toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }`
   NEW: `toast(t, secs = 4.5) { const e = $('toast'); e.textContent = t; e.style.animationDuration = secs + 's'; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }   // secs: a long line asks for more time`
   Not tried in a browser. The old signature keeps working.
2. `src/playerOnFoot.js` line 240 (lead), for b-10. The spent rope is for the hooks of the climb (they carry `from`, the ledge they belong to); over a gap of the swing cave there is nothing to stand on.
   OLD: `      if (p.y > r.anchor.y - 1) { this.release(); this.spent = true; v.y = Math.min(v.y, 4); }   // never left hanging above the hook, nor thrown up from it`
   NEW:
   ```
         // Never left hanging above the hook, nor thrown up from it. A hook of the climb is then spent (anchor.from: the ledge it belongs to).
         // Over a gap there is nothing to stand on: the rope may be taken again, and one who reeled up drops straight down under the hook.
         if (p.y > r.anchor.y - 1) { const gap = r.anchor.from === undefined; this.release(); this.spent = !gap; v.y = Math.min(v.y, 4); if (gap && climb) { v.x *= 0.3; v.z *= 0.3; } }
   ```
   With only `this.spent = r.anchor.from !== undefined` and nothing else, 3 of 9 still fall: at the last hook there is no further hook, and the one just left is behind you. The hooks of the drowned city have no `from` either, so they follow the swing-cave rule.
3. `src/tuning.js` (lead). Feel numbers that stay as named constants at the top of my files for now: `stalkers.js` `FACE_LEN` 1, `SHRIEK_REST` 6; `mazeRun.js` `RADIO_REST` 1.5, `KNOCK`, `DRAG`, `SILENCE`, `DRIP`, `SCRAPE`, `QUIET`, `SAME_REST` 20; `story.js` `readTime` (1.5 s and 0.35 s a word, 4.5 to 9 s).
4. `src/audio.js`, `src/fear.js`, `tests/sound.mjs` (SOUND). What my side now calls:
   - `sniff(pan, vol, muffled, close)` and `jaw(pan, vol, 'open', muffled, close)` with the closeness, and their returned length is the wait. `jaw` returns nothing today, so its wait is the 1 s fallback.
   - `audio.mazeResume?.()` once on every return into the maze with the entrance behind you, and `audio.inMaze = true` beside it. If `mazeResume` starts the count of pebbles again, going out and in gives five more.
   - `audio.torch?.(false)` for the empty hand; it shares the torch's own 0.15 s rest.
   - `footstep(vy < -9, 'land')`; `fear.busy ?? fear.cue.length > 0`.
   - `tests/sound.mjs` measures "at your face" at 1 m with closeness 1. The game gives 2.5 to 2.6 m and about 0.6.
5. `design/scares.md` (lead), three stale sentences. Line 30: the two lines are said in rows 0 to 3, or once the scare's own sounds are over. Line 34: add that the caged one sees none of your light from row 7. Line 37: with reduced motion the view cuts to the cage; only the drag and the shake are left out. And `design/sound-final.md` line 64 still names the landing `footstep(true, 'run')`.
6. `src/netGuard.js` or `src/main.js` (CORE): a friend's `fell` is taken for any beast id, also the caged ones, which cannot fall. My side no longer stages a scare at an empty cage, but the cage stays empty until a new run.
7. No hunk, to know about: `mazeRun.radioWait()` takes the waiting lines out of `hud.queue` while a scare has the ear and puts them back first in line (story.js already empties that queue itself). If UI keeps the radio's queue another way, this is the place. And if SOUND's `fear.busy` stays true for long, the radio waits that long.

LITERAL ROWS ABOVE 25 STILL IN MY FILES
- `src/story.js`, `src/mazeRun.js`, `src/stalkers.js`, `tests/rules.mjs`, `tests/movement.mjs`: none.
- `design/maze.md`, which describes today's grid: line 7 (41 rows, row 40), line 9 (rows 7-40), lines 38 to 52 (the picture of rows 26 to 40), line 56 (rows 6-40), line 90 (b4 at 8,36), lines 93 and 94 (the routes of W2 and B3), line 107 (row 35), line 110 (12,35).
- What follows the grid by name in `mazeRun.js` and will mean something else after the rooms: `LAST_ROW` (b4's door) decides where the objective turns to "Get out" and, two rows before it, where the lure hint begins.
