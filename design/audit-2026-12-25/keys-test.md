# Second look: KEYS and TEST (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: keys-test (KEYS 24 rows, TEST 17 rows)

Code state: the head moved twice while I read. I began at the merge commit `7d5d167`, re-read what `d239116` changed (`src/network.js`, `tests/smoke.mjs`, `tests/net.mjs`, `tests/shaders.mjs`), and finished at `d3d1a95`. That last commit touches my files only in `src/main.js:128` (one argument to the warm-up) and `tests/perf.mjs` (a measuring tool that `tests/run.mjs` does not run; read, no pass or fail in it). Every line number below holds at `d3d1a95`.

How I know things. **Read**: every file in `tests/`, `src/input.js`, `src/main.js`, `src/network.js`, `src/touchControls.js`, `index.html`, and the files they lean on (`comfort.js`, `panel.js`, `hud.js`, `mic.js`, `settings.js`, `mazeRun.js`, `story.js`, `stalkers.js`, `stones.js`, `shots.js`, `maze.js`, `netGuard.js`, `remotePlayers.js`, `warmup.js`, `quality.js`). **Ran, plain Node, no browser, under 4 s each**: `tests/rules.mjs` (all rules hold) and `tests/movement.mjs` (all good); three scratch scripts that load the real `src/network.js` (fake Peer, clock moved by hand), `src/input.js` (stub window) and `src/stalkers.js` (the near-miss wait); and small scripts that compare every element id, import and maze cell the tests use with the merged files. **Not run**: any browser test.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| gameplay-1 | BUILT | src/touchControls.js:9; src/main.js:118-122, 446 | Primary pointer decides, ?touch kept, first touch brings the buttons. Read only: no real touch laptop, and no test has a touch screen with a fine pointer. |
| input-1 | BUILT | src/input.js:9, 33, 48; src/mazeRun.js:251; README.md:26; design/maze.md:146, 150 | Ran input.js in Node with a stub window: C always sneaks, Ctrl only when locked, else it warns. Real Ctrl+W cannot be tried here. |
| input-2 | BUILT | src/main.js:376-381, 446; src/input.js:75-88 | Mouse first, then fullscreen, at resume and at the re-capture click; no warning on leaving fullscreen. No Fullscreen button: whoever left on purpose is put back. |
| input-3 | BUILT | src/touchControls.js:9; src/main.js:118-122 | Same fix as gameplay-1. The proposed smoke check (touch screen with a fine pointer) was not written. |
| qa-1 | BUILT | src/network.js:69, 75, 158, 184, 190; src/main.js:173, 179, 370 | Ran network.js in Node with a fake Peer: room is null after every way a room ends, onClosed fires once. Start buttons are locked while connecting. |
| qa-3 | BUILT | src/main.js:446, 379, 385-390 | Any mouse click captures the mouse; resume asks only where a mouse is in use; lock loss is no longer tied to the device. |
| touch-3 | PARTLY | src/main.js:118-122, 446; style.css:135, 206 | In: primary pointer, buttons at first touch, mouse click always locks. Missing: following the last input used. One touch and Tap texts and buttons stay. |
| ui-3 | BUILT | src/touchControls.js:9; src/main.js:121; src/story.js:136; src/mazeRun.js:107, 261 | mobile is read live by Story and MazeRun and set at first touch; the ontouchstart test is gone. |
| writer-4 | BUILT | src/mazeRun.js:251, 226-230; src/input.js:48, 86-88 | Lesson names C only, both languages. Toast only on a Ctrl press while unlocked, throttled by the clock, so it also works outside the maze. |
| access-6 | BUILT | src/main.js:394-398, 378; src/comfort.js:28, 55-59; index.html:88 | Only P or Enter resume; queued presses and held keys are dropped; a focused button keeps its Enter. A focused "Go on" button replaces the text. |
| camera-8 | BUILT | src/main.js:368, 372, 378, 382-383, 388; src/touchControls.js:38-39 | One cancelAim() at lost focus (rooms too), hidden page, lock loss, pause and resume. Mouse and touch need a fresh press. |
| gameplay-3 | BUILT | src/network.js:75, 158, 184, 190 | Same Node run as qa-1. |
| gameplay-5 | BUILT | src/main.js:378; src/input.js:37 | resume() calls cancelAim() and input.endFrame(). Look movement gathered during a pause is not cleared (touch only, see defects). |
| input-6 | BUILT | src/network.js:53, 184, 190; src/main.js:370 | Same Node run as qa-1. Create's retry names the room again through _open. |
| input-7 | BUILT | src/main.js:368-388; src/input.js:40, 56, 62-63 | cancelAim() as the note asks; lock loss also clears mouse buttons, keys and the touch throw. |
| input-8 | BUILT | src/main.js:395-397; src/panel.js:23, 35; index.html:88 | Alt, Tab and volume keys no longer resume; an open dialog takes every key; the "press a key" text is gone in both languages. |
| input-9 | BUILT | src/main.js:396, 384, 392; index.html:49; style.css:207 | P or Esc pauses in every phase after the lobby; leaving fullscreen pauses; a 44 px touch button. Not hidden in co-op, where pausing is now allowed. |
| network-7 | BUILT | src/network.js:158, 184; src/main.js:402-404 | Same Node run as qa-1; the corner text is empty without a room. |
| physics-4 | BUILT | src/main.js:378; src/input.js:37 | Queued actions are cleared on resume; only P or Enter can resume, and neither is an action. |
| qa-5 | BUILT | src/main.js:378, 382-383; src/input.js:62; tests/smoke.mjs:250-257 | The aim is cancelled before the pause check, so rooms are covered; a hidden page clears the mouse button too. The test would fail without it. |
| qa-7 | BUILT | tests/smoke.mjs:233-243 | Sets safety.locked itself, clears the throttle and the toast, three cases plus the leave question. It cannot pass without the warning. Not run by me. |
| ui-10 | BUILT | src/main.js:378, 397; src/input.js:40, 52 | Held keys are cleared and only P or Enter resume. A key still held and repeating counts as held again (input.js:52), which the note accepts for G. |
| ui-6 | BUILT | src/network.js:69, 75, 184 | The path with no network library clears the room too (ran it). |
| input-10 | BUILT | src/main.js:174, 182, 192-194, 176, 163 | Fullscreen is asked on the click, in Join after the code check, not in the retry loop, and left again on failure. begin() asks only in solo. |
| director-12 | PARTLY | design/review-2026-12-23.md:33-34; design/handover.md:128-146 | The 7/6/3 count with "code exists, not judged" is in the review. The handover list is unchanged: line 143 says NOT FIXED, line 146 says BUILT. |
| gameplay-13 | BUILT | tests/rules.mjs:57-236; tests/run.mjs:15 | Ran it: all rules hold, 3 s, plain Node. "A catch ends in a respawn" is in movement.mjs:177 and the smoke section caught. |
| network-13 | BUILT | tests/net.mjs:9, 27-61; tests/run.mjs:15 | Real WebRTC against a broker on the machine, own file. Skipped without the package peer, which my shell does not find. Malformed state is in hostile.mjs. |
| perf-12 | BUILT | tests/shaders.mjs:33-34, 51, 94, 99 | Counts every program link, so a delete and rebuild shows; lights compared at every stage. Draw calls are printed, not limited. Not run by me. |
| physics-11 | BUILT | tests/movement.mjs:56-104 | Ran it: all good, 3 s. 90 swings and 144 climbs at 20, 60 and 144 frames a second, W held, roof and outer walls included. |
| qa-13 | BUILT | tests/rules.mjs:165-206 | Lure at both doors from the stones' own cells, a retry at every checkpoint with varied delays, both galleries awake. No fury route: fury is not built. |
| qa-14 | PARTLY | tests/smoke.mjs:433-466; tests/maze-shots.mjs:73-79; src/maze.js:180-201 | In: a bridge section and a picture group, both print "skipped" without rooms. Missing: checkMaze rules for the new tiles, and several agreed rules (see defects). |
| qa-6 | BUILT | tests/smoke.mjs:369-387 | A target per climb, the exact ledge, counted only while still in chapter 2; a failure is recorded, then the player is set on the right ledge. |
| qa-8 | BUILT | tests/smoke.mjs:246, 468, 567, 606, 664 | All five sections exist. At the merge commit three of them still checked old rules; commit d239116 mended them. Not run by me. |
| qa-9 | BUILT | tests/smoke.mjs:10-11, 694-712; tests/run.mjs:20-44 | Sections on their own pages, each caught, limited and closed; summary and close in finally; SMOKE_ONLY works; run.mjs gives every section its own process. |
| security-11 | BUILT | tests/hostile.mjs:18-37, 67-87, 103-125, 128-145 | The gate in Node, then the local channel, then a fake Peer as host and as guest. Checks game time, a sane camera, no errors. Not run by me. |
| release-1 | BUILT | electron/main.cjs:14; src/input.js:5 | The will-prevent-unload handler is in and KeyW is still guarded. Not run in Electron by me. |
| release-11 | BUILT | design/handover.md:113-114 | The publish step now copies all of vendor/ with both licences and says never to drop peerjs.min.js. vendor/ is not pruned (optional). |
| release-12 | BUILT | README.md:34, 40-42, 110 | Deploy section replaced, step 1 names the public page, the "no asset files" line is gone. |
| release-5 | BUILT | vendor/PEERJS-LICENSE:1; package.json:34; scripts/build-www.mjs:5 | MIT text is in; both builds copy all of vendor/. |
| release-9 | BUILT | README.md:62-75 | Both Android permissions and the iOS usage text, with the warning. No device was used. |
| soundeng-13 | BUILT | tests/sound.mjs:21, 91, 102, 163; package.json:12 | Seeded random, peak limits, "best sound within 3 dB of the bed". The first take fires at 0.1 s, not 1 s. Not run by me. |

Count: 38 BUILT, 3 PARTLY (touch-3, director-12, qa-14), 0 NOT BUILT, 0 CUT, 0 CANNOT TELL.

## defects
Ranked, worst first. "Sure" is how sure I am that the fault is there as written.

| id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix |
|---|---|---|---|---|---|
| new (what touch-3 still lacks) | src/main.js:118-122; style.css:135, 206; src/touchControls.js:101; src/mazeRun.js:228 | 90 | On a laptop with a touch screen: one touch of the screen and, for the rest of the visit, every hint says Tap, the phone buttons lie over the picture, the key list and the tap-to-sneak choice are gone from the pause screen, Sound and Mic leave the corner, right-click opens no menu anywhere, and the Ctrl warning is off. Mouse and keys still work. | Any touch after a start in mouse mode, also by accident, also on the start screen. | Follow the last input used: on a key press or a move of the captured mouse set `story.mobile` and `story.maze.mobile` back to false and take the class `touch` off the body; set them again at the next touch. |
| new (seam KEYS and UI) | src/input.js:40, called from src/main.js:368 and src/panel.js:13 | 60 | With "Tap C to start and stop sneaking" on, every pause, lost focus, Esc or opened panel ends the sneak without a word. After Go on you stand upright and your first steps are heard. The touch Sneak button keeps its state. | The switch on, sneaking, then any pause or focus loss. Ran input.js in Node: on after one tap, off after a blur. | Take `sneak = false` out of release(): it is a switch, not a held key. (It may have been meant; the owner of input.js should say.) |
| qa-1 (its test) | tests/smoke.mjs:266-267 | 95 | Nothing in play. The check "after a failed or closed room the game can pause again" passes even if close() leaves the room set: `__pause(true)` is a pause that was asked for, and that never looks at the room (src/main.js:369-370, 399). The same kind of fault as qa-7. | Always. | Send a lost focus instead, as tests/smoke.mjs:618 and 640 do: `dispatchEvent(new Event('blur'))`. |
| new (the old 90 s stop) | tests/smoke.mjs:334; tests/maze-shots.mjs:26, 34 | 85 | Nothing in play; a red run on a slow machine. See "the old 90 s timeout" below. | Fewer than about 1.2 frames a second: every frame drawn in software (SMOKE_DRAW=1, the old test), or a starved machine. | Wait in game time, like W() and walkCells do, or give it 180000 like W(). |
| new | tests/harness.mjs:40; tests/smoke.mjs:20, 487, 545 | 60 | Nothing in play; a section stops before its first check. `page.goto` has Playwright's own 30 s and ready() 60 s, both on the clock, and the game builds its whole world while the page loads. The last note in design/pause.md says a page once took over 60 s to open with another browser running. | Two jobs at once on four cores with software rendering. | `page.goto(url, { timeout: 180000 })` and the same limit in ready(). |
| input-2 (the note's own warning) | src/input.js:83; src/main.js:380, 446 | 85 | A player who leaves fullscreen on purpose is put back into it at every Go on and at every click on foot. After the first fullscreen there is no playing in a window and no button to choose. | Esc in fullscreen, then resume. | The note's kinder way: a Fullscreen button on the pause screen, and stop wanting fullscreen once the player has left it with the page in focus. |
| new | src/touchControls.js:73-83; src/main.js:455-460 | 45 | On a phone a stone being aimed flies by itself when the system takes the touch away (a pull on the notification bar, a call): a cancelled touch is treated as letting go. | Throw held, then a pointercancel, with a frame drawn before the page loses focus. | In `end`, on `pointercancel` of a throw finger, do not release: raise a flag that main.js answers with cancelAim(). |
| new | src/touchControls.js:56-71; src/main.js:378 | 70 | On a phone the view jumps at Go on if a finger moved on the look side, or on a held button, while the game was paused. | A finger down, pause with another finger, move, resume. | In resume(): `input._mx = input._my = 0` (the note on gameplay-5 offered it). |
| new | tests/rules.mjs:148-149 | 95 | Nothing in play. The corridor check for B3 at 8,33 never runs: that cell is a wall in the merged grid and the loop skips walls without a word (two checks fewer than the list says). | Always. | An open cell on its round, 8,32, or print "skipped". |
| new (seam CORE and SOUND) | src/main.js:279; src/tools.js:85; src/audio.js:150, 171 | 90 | A friend's beacon or broken crystal up to 150 m away sounds as loud as your own: the callers pass a volume, pickup() and shatter() take none. | Co-op, the friend acts within 150 m. | `pickup(v = 1)` and `shatter(v = 1)`, scaled by v. |
| new (the qa-9 fault, three files) | tests/hostile.mjs:39-146; tests/shaders.mjs:27-111; tests/sound.mjs:14-182 | 80 | Nothing in play. Every wait in these files is a top-level await: one timeout ends the file with a stack trace and the checks after it never run. | A slow page or one missing element. | A try and catch round each numbered part that records a FAIL and goes on, as tests/net.mjs:27-61 does. |
| qa-14 | tests/smoke.mjs:438-443, 450-465 against design/bridge.md:77 | 80 | Nothing today: the section skips. When the rooms come, "the first bridge can be sneaked across" runs with every beast blind (`reset(1e9)`), so it proves the planks and not the sneaking; "furious, but still and dark: not caught", "walking it: chased" and "the fury ends after 45 s" are not checked. | Bridge rooms in the grid. | Three more checks with the beasts awake, written with the rooms. |
| new (seam UI and KEYS) | src/comfort.js:28; src/main.js:394-398 | 80 | On the pause screen, with the keyboard on a checkbox, slider or button of the settings, P and Enter do nothing: a keyboard player must Tab back to Go on. | Pause, Tab into the settings, press P. | Let KeyP through the keydown stop on #cf. |
| new | tests/net.mjs:59-61 | 40 | Nothing in play. "A host that vanishes" only holds if closing the context sends no goodbye. A browser that still runs pagehide there sends bye, the guest never tries again, and the check fails for the wrong reason. | A browser or Playwright version. | Silence the goodbye first (`__aetheris.net.send = () => {}` in the page), then close. |
| director-12 | design/handover.md:143, 124-125 | 95 | Nothing in the game. The handover says "16. NOT FIXED: Ctrl+W" and three lines on "BUILT"; "All sound is still computed in code" and "all 64 checks passed" are from before the build. | A new session reading it. | Put the review's count in the list and drop the two old lines. |
| new | src/main.js:446 | 40 | Nothing seen in play. A refused mouse capture at the re-capture click becomes an unhandled promise error (a page error in any test that clicks the picture on foot). resume() guards the same call (src/main.js:379). | The browser refuses the lock: just after Esc, or headless. | The same `?.catch?.(() => {})`. |
| new | src/main.js:172-177 | 50 | After a create or join that fails at once, the start screen is left in fullscreen. | The refusal comes before fullscreen has opened (for example the network library did not load), so connecting(false) finds nothing to leave, and lock() then sets `wanted` again. | In lock(), leave fullscreen if the game is still at the start screen and nothing is connecting. |

Found at the merge commit `7d5d167` and already mended in `d239116` (I had them from reading before I saw that commit, so the two looks agree): the ending card in the section sky (the card now waits for four voices), "no pause while a friend is in the room" in coopmaze (a pause that is asked for is allowed now), the two last checks of hostleft (a dropped link now tries again instead of saying "host left"), and the tap on `#tb-exit` in phonemaze (hidden in the maze: a 30 s wait, then the rest of the section never ran). I read the mended versions: each checks what it says, and none waits on a paused page.

## tests: what the prompt asked
**What the TEST package delivered** (no report; from the git log): `tests/harness.mjs`, `tests/run.mjs`, `tests/smoke.mjs` in 24 sections, `tests/net.mjs`, picture groups in `tests/maze-shots.mjs`, the PeerJS licence, the Electron close fix, the README and the publish step. `rules.mjs` came with the beasts, `movement.mjs` with the maze, `shaders.mjs` and `hostile.mjs` with the core, `sound.mjs` with the sound.

**Does each test check what its name says, and can a check pass without the thing being true?** Yes to the first, with these exceptions, which are also the answers to the second: `tests/smoke.mjs:266-267` (proves nothing, see defects); `tests/rules.mjs:148-149` (two checks skipped in silence); `tests/smoke.mjs:443` (blind beasts, not active yet). I found no other check in `smoke.mjs`, `hostile.mjs`, `shaders.mjs`, `net.mjs`, `rules.mjs` or `movement.mjs` that holds without its claim. I did not weigh every level in `sound.mjs`.

**Does one hang take the others with it?** Not across sections or jobs: a section has its own pages, a 600 s limit and its contexts are closed (`tests/smoke.mjs:698-712`); `run.mjs` gives each its own process and kills it after 900 s (`tests/run.mjs:25-31`). Inside one section, or inside `hostile.mjs`, `shaders.mjs` and `sound.mjs`, the first throw or timeout loses every check after it. A hung job also holds one of the two slots for up to 15 minutes.

**Do the tests still match the merged game?** Element ids: every id used in `tests/` exists in `index.html` or is made by `touchControls.js` (scripted). Cells: 8,4 stone; 9,17 and 8,25 checkpoints; 14,23, 13,13, 12,15 and the rest are what the tests expect (run against `src/maze.js`). Climb and swing numbers agree with `src/hollow.js:89-107`. Texts and key names agree. The four mismatches at the merge commit are listed above.

**The old 90 s timeout.** It was the wait for the near miss, old line 262 (284 after KEYS), now `tests/smoke.mjs:334`: `waitForFunction(B2.close, { timeout: 90000 })` after `summon('B2')`. It is the only 90 s limit the old file had. Nothing in it can fail to come true: in a Node run of the real `stalkers.js`, set up as the test sets it up, B2 is at the player's face 5.2 to 5.4 s of game time after the summon, stays 5.6 s and never takes a still player. But the game never steps more than 0.05 s a frame (`src/main.js:414`), so the wait needs 108 frames inside 90 s of clock time. Under about 1.2 frames a second it times out, while the W() waits around it get 180 s for at most 60 frames. The old test drew every frame at 1280x720 in software. Today's harness draws about once a second at 640x360 (`tests/harness.mjs:29-36`), so it should hold unless SMOKE_DRAW=1 is set or the machine is starved. Inferred from the code and the Node run, not from a browser run.

**Waits that depend on the clock** (a limit in real seconds for something that takes game time or a page start):
- `tests/smoke.mjs:334`, `tests/maze-shots.mjs:26, 34`: 90 s for about 108 frames.
- `tests/smoke.mjs:514`: 30 s for the two-second room measurement (40 frames).
- `tests/smoke.mjs:126` (60 s) and `:131` (Playwright's 30 s): a run to the fissure, about 30 to 50 frames.
- `tests/harness.mjs:40` (60 s) and every `page.goto` (30 s): the page start.
- `tests/harness.mjs:58, 60`: 60 s for two fully drawn frames at 1280x720, including any shaders first seen.
- Every `click`, `tap` and `fill`: Playwright's 30 s.
- `tests/smoke.mjs:632` (15 s) and `:646` (90 s): real timers in `network.js`, so the clock is the right measure there.

**Waits that can never come true in some state:**
- `W()` (`tests/harness.mjs:21-24`) on a paused page: game time stands still, so it runs its full 180 s and throws. Used straight after a resume at `tests/smoke.mjs:255` and `:260`: if P or Enter ever fail to resume, the section stops on a timeout instead of printing a FAIL.
- `picture()` (`tests/harness.mjs:58`) on a paused page: a paused game draws once, the wait wants two frames. No section does this today.
- The loops that run inside the page (`tests/smoke.mjs:41, 161, 183, 225, 346, 369, 403, 417`) end on game time only and `page.evaluate` has no limit of its own: if game time stops, only the 600 s section limit ends them.
- `W()` on a page in the background: fine in the headless shell Playwright uses by default, where every page keeps drawing; in a headed or "new headless" browser the host page of coop and coopmaze would stand still.

One thing to know, not a fault: once ready() has thinned the drawing, the warm-up's "draw everything once" (`src/warmup.js`, drawAll) goes through the same thinned render and is usually dropped. The smoke test therefore never proves the warm-up; `tests/shaders.mjs` does, and it does not thin.

## wiring
| list, hunk | status | file:line | note |
|---|---|---|---|
| build-maze.md, hunk 8 (smoke waits for the ending card) | IN since d239116 (MISSING at the merge commit) | tests/smoke.mjs:415-427 | Waits in game time, wants the four last lines and the card within 33 s. Stronger than the hunk. |
| build-maze.md, hunk 9 (package.json test script) | SUPERSEDED | package.json:10; tests/run.mjs:15, 21 | `npm test` is `tests/run.mjs`, which runs movement and rules beside the smoke sections. |
| check-ai.md, hunk 5 (first stone at 8,4) | IN | tests/smoke.mjs:298, 471, 669 | Also in the Swedish and phone sections. The stone is at 8,4 in `src/maze.js:15`. |
| check-ai.md, hunk 8 (rules before the smoke test) | SUPERSEDED | tests/run.mjs:15, 21 | Not strictly before: rules is first in the queue and two jobs run at a time. |
| check-ui.md, Tests note 1 (`#tb-pick`, not `#tb-exit`) | IN since d239116 (MISSING at the merge commit) | tests/smoke.mjs:670-672 | Also checks that no Board button shows in the maze. |
| check-ui.md, Tests note 2 (`#noise` and `#threat-fill` gone; stubs for a Node test of Hud) | IN, nothing to change | tests/movement.mjs:16-20, 41 | No test names either id. No Node test loads `hud.js`; movement.mjs gives a stand-in hud and stubs document, matchMedia and localStorage. |

## not checked
- Whether the browser tests pass on `d239116`: every smoke section, `shaders.mjs`, `hostile.mjs`, `sound.mjs`, `net.mjs`, `maze-shots.mjs`. I ran none (the rule). A full run settles it. The chapter 1 sections (drive, trench, fissure, relic) and swing lean on world and rope numbers I did not trace.
- `tests/net.mjs` on this machine: the package `peer` is not on the NODE_PATH my shell has, so here the file prints "skipped". The commit message of `d239116` says it was run; I cannot confirm it.
- A real laptop with a touch screen: that it starts in mouse mode, that the first touch brings the buttons, and how often a stray touch happens. Needs the laptop, or a browser page with a touch screen and a fine pointer and no `?touch`.
- A real browser window: Esc in fullscreen pauses, Go on brings back the mouse, fullscreen and the keyboard lock in that order; Ctrl+W in a window and in fullscreen; Firefox and Safari, which have no keyboard lock. Needs a person at a browser.
- The pause as a whole in a browser: I read `src/main.js:366-399` and ran its two halves (`input.js`, `network.js`) in Node, but not `main.js` itself.
- Electron (the window closes during play) and the phone builds (the microphone notes): read only, nothing run, no device.
- director-12: whether the owner was told the count in Swedish. Only the chat shows that.
- Whether the tap-to-sneak switch is meant to end at every pause: the owner of `src/input.js` knows.
