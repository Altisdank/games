# Report: fix:test

## built
Changed: `tests/harness.mjs`, `tests/smoke.mjs`, `tests/maze-shots.mjs`, `tests/run.mjs`, `README.md`. The section `bridge` of `tests/smoke.mjs` is byte for byte as it was (3691 bytes, compared). Read and left alone: `tests/serve.mjs`, `package.json`, `electron/main.cjs`, `capacitor.config.json`, `scripts/build-www.mjs`.

**The check that proved nothing** (section `pause`, last check; out-keys-test). Mended.
- Cause: `__pause(true)` is a pause that is asked for, and `setPaused` in `src/main.js` looks at the room only for a pause that is not asked for. So the check passed with the room still set.
- Now it sends a lost focus, once with a room set (must not pause) and once after `net.close()` (must pause). One check: "in a room a lost focus does not pause; after the room is closed it does again".
- A key that fails to resume no longer stops the section. Its check records it, the game is made to go on, and the checks after it still run.

**Waits in game time** (the old 90 s stop and the other limits in real seconds). Mended.
- New in the harness: `until(page, fn, arg, secs, polling)`. True once `fn` holds in the page, false when `secs` of game time have gone.
- It replaces every real-second limit for something that takes game time: two at the fissure (60 s and 30 s), the near miss (90 s, the old stop), the microphone measuring the room (30 s), and five in `maze-shots.mjs` (90, 90, 60, 30, 30 s). In `coopmaze` a 20 s real-time window for a friend's stone is gone.
- The old stop itself was not seen here: in no run did that wait come near its 90 s. By the audit's sum it needs fewer than about 1.2 frames a second. It cannot happen now, because no limit in real seconds is left there.
- The page start has 180 s: `ready()`, and every `goto` and `reload` of a page opened through `boot()`. The limit is set on every context the booted browser makes, so `tests/net.mjs` has it too.

**A game that stands still** (`W()`, `picture()`, the loops in the page). Mended.
- `ready()` puts two helpers in the page. `__stopped()` says why game time does not move: "the game is paused", or "game time has stood still for 60 s". `__frames(step, tidy)` runs a loop once a frame and ends it with that error.
- `W()`, `until()` and `picture()` ask `__stopped()` at every poll. On a paused page they fail at once and say so: 0.0 s measured. Before, `W` waited its 180 s and `picture` its 60 s, then threw a bare timeout.
- All eight loops that ran inside the page now go through `__frames`: `walkCells`, the rope's highest point, the three swings, the jump, the full run, the climb, the last flight, the ending. A stop ends them at once and lets go of their keys. An error inside a loop now ends it too; before, it left the loop hanging until the section's limit.
- The clock for "stood still" only runs while the page itself is alive, so one long frame is not a stop.
- When `W`, `until` or `picture` use up their 180 s, the message says how far game time got ("W(60000): 4 s have gone and game time has moved 4.0 s", tried with the limit set to 4 s).
- The new smoke section `waits` (8 checks) holds the harness to all of this.

**Pictures.** Every picture of both tests looked at before and after: the table is under `checked`. Set-ups mended: smoke 12, 18, 20, 20c, 21, 23, 25, 27; maze-shots 03, 04, 06, 07b, both 11, 12-catch-listener, 13. New: `14-wall-lit`.
- Lines on the radio that belong to the way down no longer lie over pictures taken after a short cut: `radioQuiet(page, said)` in the harness, used by the starts `hollow()` and `maze()`, by `coopmaze`, `phonemaze` and `swedish`, and by `maze-shots.mjs`.
- A running Stare covers six metres a second. For its two pictures the beasts are held in mid-stride from the exact frame it is near enough (`hunt()` and `free()` in `maze-shots.mjs`).

**`tests/run.mjs`** (out-ui 16). `ui` is in the list, and left out while `tests/ui.mjs` does not exist. A test that leaves itself out shows why in the summary; for `net`: "needs the npm package 'peer', installed outside this folder and found through NODE_PATH". The last line counts the skipped. A job that printed a FAIL line fails the run, whatever its own exit code.

**`README.md`.** The test section is new: `npm test`, the parts and what each needs, `peer` for `net`, `SMOKE_GPU`, waits in game time, the one line that the smoke test never proves the warm-up, pictures, `tests/perf.mjs` and `design/lag-2026-12-25.md`. Corrected in the rest: levers, not "holo-switches"; the arrow keys turn on foot; the cannon is silent in the maze; the touch labels as the game writes them; Climb on the rope; Sneak stays on; pause (P, Esc, lost focus, rooms); Ctrl and fullscreen; the settings; the saved run and Continue; the microphone; four players and the two modes; and that players in a room see each other's internet address (the old text said the broker was only used for the handshake). The layout lists every file in `src/`.

**`package.json`.** Every script names a file that exists; nothing to change. What was run is under `checked`.

**New checks:** `waits` (8), "the microphone is on once it has measured the room", "a second stone fills the hands". The fissure check now also wants the message. The suite went from 30 tests and 455 checks to 31 and 465.

## dropped
- **A limit on the whole length of a loop in the page.** The task says "a real-time limit". The loops got a limit on standing still (at once when paused, 60 s without a step of game time) and none on their length: a length in real seconds is the kind of limit the same task takes out. Tell me if both are wanted.
- **Section `bridge` of `tests/smoke.mjs`:** not touched. One wait in it is still 90 s of real time (wiring 1).
- **Radio lines in the chapter 1 pictures** (25, 26, 27): left. They are what the game says in its first seconds.
- **20-maze-dark** stays a dark picture. Right after the first scare the view is closed in; waiting longer shows the bars and walls, not more.

## checked
Everything that starts a browser went through the slot keeper, one browser at a time. Software rendering, no graphics card. The machine was busy throughout: load 8 to 14 on four cores, up to 36 minutes of waiting for a slot.

**Before, at `d3d1a95`**
- `JOBS=1 node tests/run.mjs`: 30 tests, 455 checks, 0 failed, 899 s (`bridge` skipped).
- `node tests/maze-shots.mjs`: 7 groups ok, `catch` FAIL ("stopped: page.waitForFunction: Timeout 30000ms exceeded"), 14 pictures.

**After**
- `JOBS=1 node tests/run.mjs`, with `peer` on `NODE_PATH`: 31 tests, 465 checks, 0 failed, 1 skipped (`bridge`: "there are no bridge rooms yet"), 989 s.
- `node tests/maze-shots.mjs`: 7 groups ok, `bridge` skipped, 16 pictures, 3 min 29 s. With `REDUCE=1`: the same, 16 pictures.
- After that whole run one number changed, in the section `phone` (where the skiff stops, see the black triangles below). `SMOKE_ONLY=phone,phonemaze node tests/smoke.mjs`: "All 7 smoke checks passed". Nothing else in the tests changed after the whole run.
- `node tests/rules.mjs`: "all rules hold", 93 ok. `node tests/movement.mjs`: "all good", 51 ok.
- `node --check` on the four changed test files, `tests/serve.mjs`, `scripts/build-www.mjs`, `electron/main.cjs`: all pass. `package.json` and `capacitor.config.json` parse.
- `node tests/run.mjs rules movement net` without `peer`: `skip net 0 checks 0 s needs the npm package 'peer', ...`; "3 tests, 144 checks, 0 failed, 1 skipped".

**Broken by hand, to see each check fail.** One change, the section run, the file put back; `src/` is as at `d3d1a95` again.
| What was broken | Section | What it printed |
|---|---|---|
| `network.js`: closing leaves the room set | `pause` | FAIL "in a room a lost focus does not pause; after the room is closed it does again". 4 ok. |
| `main.js`: a lost focus pauses in a room too | `pause` | the same check FAILs ("paused in the room: true") |
| `main.js`: P does not resume | `pause` | FAIL "pause drops the aim, F does not resume, P does" (`p3: true`). The four checks after it still ran, all ok. |
| harness: `__stopped()` never says paused | `waits` | 5 FAIL: W, until, a picture and a loop ("still waiting after 10 s"), and the keys |
| harness: standing still is never noticed | `waits` | FAIL "no frames: W and a loop give up at the stall limit" |
| harness: `W` returns at once | `waits` | 3 FAIL, the first "W waits in game time (0.00 s for 0.4)" |
| `main.js`: the fissure text loses "to run across" | `fissure` | FAIL "... says what to do (z -992, nothing said within 20 s)". Before, this was a 60 s timeout that stopped the section. |
| `stalkers.js`: a beast is never "close" | `caught` | FAIL near miss (`came: false`), and FAIL "walking while it is at your face gets you caught" |
| `stalkers.js`: anyone within 3.5 m is caught | `caught` | FAIL near miss |
| `stalkers.js`: a beast at your face notices neither step nor movement | `caught` | FAIL "walking while it is at your face gets you caught". 3 ok. |
| `mic.js`: the room is never measured | `mic` | FAIL "the microphone is on once it has measured the room (calibrating)", and FAIL "talking out loud is heard" |
| `tuning.js`: three stones can be carried | `stones` | FAIL "a second stone fills the hands" |
| a stand-in `tests/ui.mjs` that prints a FAIL line and exits 0 | `node tests/run.mjs ui` | `FAIL ui`, "1 failed", exit code 1. Without the file: "No such test: ui", exit code 2. |

Three breaks failed nothing, and each says something:
- `stalkers.summon()` always answers null: `caught` still passes. B2's own round goes through the player's cell and it smells him without being called. `tests/rules.mjs` covers the summon.
- Only "it feels you move" off (`moveT`): `caught` still passes, because a walking step is heard at that distance as well. With both off it fails (table).
- My first mend of the near-miss picture made the player walk into the beast, and then the last break in the table passed too: walking into one is a catch whatever it noticed. He now backs away from it, and it fails as it should.

**Scripts in `package.json`**
- `npm start` (`PORT=5391`): `/` 200 text/html, `/src/main.js` 200 text/javascript, a sound 200 audio/mpeg, a path outside the folder 404, a missing file 404. Stopped again.
- `npm run build:www`: "www/ ready"; `index.html`, `style.css`, `src`, `vendor` with both licences, `assets/audio/game` (52 files, no `raw`), 4.3 MB. Removed again.
- `npm run smoke -- --list` and `npm run shots -- --list` print the names.
- `desktop`, `build:win` and the `cap:` scripts need electron and capacitor, which are not installed here: not run. The files they name exist.

**Pictures.** "yes": it shows what its name says.
| Picture | Before | Now |
|---|---|---|
| smoke 01 to 11, 13 to 17, 19, 22-climb, 22-sky, 24, 26, 27b | yes | the same |
| 27-mobile-foot | yes, with two black triangles on the sand (below) | yes, without them |
| 12-fissure-dark | no: the gap lay 21 m ahead in the dark | yes: 16 m from its middle, looking down a little: its lip and the dark beyond |
| 18-maze-landing | no: almost black, the set-up had put the torch out; a chapter 1 line on the radio | yes: lit, as a player lands; the radio says the line of the landing |
| 20-maze-dark | no: almost black, 2 s after the torch went out | better: 4.5 s after. Bars and walls can be made out. |
| 20b-maze-torch | yes, with a line from the cave above on the radio | yes, without it |
| 20c-maze-near-miss | no: the beast stood behind the camera (out-maze-a 12) | yes: its face at yours |
| 21-maze-throw | partly: taken after the throw. A stone in the air in the dark, the pick-up prompt across the middle, no arc | yes: taken while aiming, lit: hand, stones, arc, "Let go to throw" |
| 23-skiff-called | yes, with the rope lesson of the skipped cave over it | yes, with "Press E to board the skiff" |
| 25-multiplayer-guest-view | no: the friend's skiff was behind the camera | yes: ahead, with his name |
| 27c, 27d, 28, 29 | yes, with a chapter 1 or cave line on the radio (on a phone, across the top) | yes; 28 has the landing's own line, in Swedish |
| maze 01, 02, 05, 07a, 07, 08, 12-catch-stare | yes (01, 08: a stale radio line) | yes |
| maze 03, 04 (the Listener at your face) | partly: the face at the bottom edge, the jaw outside | yes: the whole head. It also stays for the second picture. |
| maze 06-stare-chase | no: an empty corridor. The Stare was set down with its back to the player and walked off | yes: it runs at you, 6 m away, in mid-stride |
| maze 07b-scare-rip | partly: the HUD and a chapter 1 line lay over the held close-up | yes: the hush that hides the HUD is held with the close-up |
| maze 11-near-stare | yes, by luck of timing | yes: held at 3.2 m |
| maze 11-near-listener | no: the beast under the view, the retry text of the catch before it across the middle | yes |
| maze 12-catch-listener | never taken: the group stopped there, because a Listener no longer takes a player who stands still | yes: he backs away, it hears the steps |
| maze 13-dark-adapted | partly: a wall 6 m ahead, not "down a corridor" as its comment said | yes: down the gallery |
| maze 14-wall-lit | new | a long lit wall at a slant, for whoever judges whether the stone repeats |
| smoke 30, 31 and maze 09, 10 (bridge) | not taken: no bridge rooms | the same |

**27-mobile-foot had two black triangles on the sand.** I looked for the cause before touching the set-up.
- They are two triangles of the terrain itself. The test put the skiff at z -120.000, which is a line of the terrain's grid (4 m, on a phone 5 m), and the player steps out at the same z, looking straight along it. Two corners of each of those triangles then lie exactly in the camera's own plane, and the software renderer draws the whole triangle black.
- Tried, one picture each: the same on a desktop page (there too); the skiff hidden (still there); the sun's shadows off (still there); the torch out (still there); the view turned a quarter (gone). A ray through the black pixels hits ordinary sand-coloured terrain, the triangle (-48, 0, -120), (-44, -0.1, -120), (-48, 0.2, -124), and the black shape on the screen has exactly that triangle's outline.
- The section `phone` now stops the skiff at z -121.5, and the triangles are gone from the picture.
- Whether a real graphics card draws such a triangle black, nobody can tell here. A player would have to stand exactly on a grid line and look exactly along it.

## notVerified
- **Two at a time** (`JOBS=2`): not run, by the rule of one browser per command. The "about 7 minutes" in the README is the lead's number; "a quarter of an hour with JOBS=1" is mine (899 s before, 989 s after, on a busy machine).
- **`SMOKE_GPU=1`** (no graphics card here) and **`SMOKE_DRAW=1`** (every frame drawn in software): not run.
- **A browser that stops drawing a page in the background** (headed, or the new headless): not here. The rule for standing still was tried by stopping the game loop.
- **`tests/ui.mjs`** is not in this branch. `ui` in `run.mjs` was tried with a stand-in file. The README's row about `ui` is written from UI-FIX's task, not from the file.
- **The desktop and phone builds:** nothing installed, nothing run.
- **The bridge section and the bridge pictures:** they skip.
- **How anything sounds, a real phone, a real microphone:** no test here can tell.

## wiring
Nothing in my files waits for another package. These are for others.

1. **Lead, `tests/smoke.mjs`, section `bridge`** (yours, untouched). One wait is still 90 s of real time for something that takes game time. `until` is already imported.
   - old: `await page.waitForFunction((n) => __aetheris.story.maze.stalkers.list.filter((e) => e.dead).length > n, before, { timeout: 90000, polling: 200 }).catch(() => {});`
   - new: `await until(page, (n) => __aetheris.story.maze.stalkers.list.filter((e) => e.dead).length > n, before, 60);`
   - The helpers the section uses keep their names and shapes: `maze`, `walkCells`, `cell`, `shot`, `caughtN`, `text`, `W`, `ev`. `throwWest` has a fourth, optional argument: the name of a picture taken while aiming.
2. **Lead, when rows go into the maze.** No row above 25 is written as a literal in `tests/smoke.mjs`, `tests/maze-shots.mjs`, `tests/harness.mjs` or `tests/run.mjs` (searched for every number from 26 to 41: the hits are seconds, metres and picture names). Two places still lean on the shape of the grid: `stones` throws from column 12 of the row before the last sleeper's door (`throwWest(page, 12, row - 1)`, the row taken from the grid), and `run` gives the whole maze 180 s of game time (42 s today).
3. **CORE-FIX and SOUND-FIX: the page start in the tests that open their own browser.** `tests/net.mjs` goes through `boot()` and has the 180 s. These do not, and keep Playwright's 30 s for `goto` and 60 s for the game (lines at `d3d1a95`): `tests/hostile.mjs:46`, `tests/shaders.mjs:61`, `tests/sound.mjs:18`, `tests/perf.mjs:25`. In each: `page.goto(url, { timeout: 180000 })`, and `{ timeout: 180000 }` on the wait for `window.__aetheris`.
4. **UI-FIX, `tests/ui.mjs`.** With this harness `W()` and `picture()` fail at once on a paused page ("the game is paused"). A check on the pause screen must wait with `page.waitForTimeout` and take its picture with `page.screenshot`. New in the harness and free to use: `until(page, fn, arg, secs)`, `radioQuiet(page, said)`.
5. **Lead, `README.md`.** The row for `ui` is written from UI-FIX's task. The paragraph on Ctrl and fullscreen does not know UI-FIX's new Fullscreen button. One line each once those branches are in.
6. **Lead, after the merge:** run `hostleft` and `pause`. `hostleft` plays PeerJS with a stand-in that knows `connect()`, `send`, `close`, `open` and `on`: if CORE-FIX's new way of opening links uses more, the stand-in must learn it. `pause` leans on `setPaused` and `__pause` in `src/main.js`.
7. **Lead, the slot keeper.** It is not a queue: whoever polls first gets a free slot. With twelve to fifteen waiting, one command of mine waited 36 minutes. A short command queued early can also come to run long after it was wanted: one of mine, which breaks a source file for half a minute, was still waiting 50 minutes later and I had to stop it by hand.
