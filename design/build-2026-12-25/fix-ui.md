# Report: fix-ui

Mended after the second look (`out-ui`, `out-keys-test`, `out-maze-c`). Every fault was first seen to fail in the new
test `tests/ui.mjs`, run against the commit before this work, and then seen to pass. No real phone, touch laptop,
fullscreen key or Ctrl+W was used: see notVerified.

## built
**From the UI look**
- **1. P and Enter after a setting.** The settings' own key handler (`src/comfort.js`) now lets P go on. Enter goes on too,
  unless Tab has put the keyboard on a button: then Enter is that button's. A button pressed with the mouse does not keep
  Enter. Found on the way: when the game went on from a box or a slider, that hidden control kept the keyboard, and the
  game ignores keys aimed at an input, so W, A, S, D and P did nothing until a click. The pause screen now lets go of the
  keyboard when it closes.
- **2. Messages on the creature's face.** Pictures first, then moves: see "what the pictures showed".
- **4. Play again.** The end card is `visibility: hidden` until shown, with the same delayed fade as the start screen.
- **6. Radio in the trench.** The two lines no longer ask for silence where nothing listens. "… don't answer her. Farther
  down, the dark listens." / "… svara henne inte. Längre ner lyssnar mörkret." and "… They wait under the city." /
  "… De väntar under staden."
- **7. Microphone panel.** Closed under the pause screen, a dialog gives the keyboard to Go on, not to a HUD button
  (`src/panel.js`). The fault was real: Enter opened the panel again.
- **8. Board under the city.** `setPhase` takes `hollow`; Board is hidden in all of chapter 2. One value added to the call.
- **11. Key list and sneak switch.** Hidden only where the main pointer is coarse (a phone), not by one touch on a laptop.
- **13. Enter held in the code field.** A repeating key is ignored (`src/menu.js`).
- **14. Language while joining.** The waiting button says Cancel again in the new language (`src/menu.js`, through `onLang`).
  It reads which button is waiting from main.js's own locking: every start button disabled but one.
- **15. `:has()`.** Gone from the style sheet. `body.paused` (set in `hud.pauseChanged`), `body.inroom` (set in
  `hud.update`, only on change) and `#caps.on` do the three jobs. Paused, the HUD and the touch buttons are also
  `visibility: hidden`, so Shift+Tab from Go on no longer lands on them.
- **16. Test.** `tests/ui.mjs`: 15 parts, 94 checks, exit code 1 on any FAIL, each part caught and limited in time.
  Parts 1 and 2 are plain Node (the real `hud.js` and `input.js` with stand-ins for the page). `UI_ONLY=3,7` runs
  only those parts.
- **18, hud.js part.** The opacity that `hud.update` wrote to the vitals every frame is gone, and so is the style rule
  that existed only to beat it.

**From the keys look**
- **1. Touch laptop.** The controls follow the last input used (`src/touchControls.js`). A touch brings the buttons and
  the touch texts; a key press or a real move of the captured mouse brings back the keys, their texts, Sound and Mic in
  the corner, the right-click menu and the Ctrl warning. Typing a name is not a key press. A phone never leaves the
  buttons. A Sneak left on by touch ends when the keys take over, because its button is gone.
- **2. Sneak switch.** A pause, a lost focus or an opened panel no longer ends it (`src/input.js`). Shift still does. It
  already stayed through a catch; nothing there clears it. Found on the way: presses of C made while the switch was off
  could leave it on for the moment it was turned on, and a C pressed on the pause screen flipped it. Both mended.
- **6. Fullscreen.** Left with the page in focus, it is no longer wanted back at Go on or at a click. Lost with the
  window, it still is. The pause screen has a button "Fullscreen on/off" with the line "In a window, Ctrl+W closes the
  tab." / "I fönsterläge stänger Ctrl+W fliken." The line is hidden on touch and removed in the desktop and phone builds.
  The button is not in the start screen's settings.
- **7. Cancelled throw.** A touch on Throw that the system cancels drops the aim (`onCancel`, answered in main.js with
  `cancelAim()`). The fault was real: the stone flew.
- **8. Look during a pause.** `input.release()` drops what was gathered.

**From the maze look**
- **2. Stick at rest.** Dead zone 0.2: up to 11 px from where the thumb went down is no step. The numbers: outside it the
  slowest push is 0.92 m/s walking and 0.46 m/s with Sneak on (measured in the page at stick 0.24: 1.11 and 0.56 m/s).
  Both are over the 0.35 m/s that `playerOnFoot.js` counts as moving, so both are heard as a sneak and there is no silent
  creep. The task note said "must stay under"; with 0.2 it is over, which is what the auditor asked for.

**Also**
- "Look speed" in Swedish: "Hur snabbt du ser dig om" (the auditor's wording).
- A non-primary `#solo` beside Continue needs no new rule: it gets the ink border of every other start button. Looked
  at with the class taken off by hand, at the three sizes, in both languages.

**What the pictures showed (defect 2)**
A Watcher standing 4 m, 6 m and 8 m ahead, the caged one at the bars, and both kinds with the face at yours, at 1280x720,
844x390 and 390x844, before and after.
- At 4 m the tall one's head fills the top centre from the edge down to a quarter of the height. No centred line above
  that can miss it. From about 5 m on, at the bars and with the face at yours, the top is clear.
- On a computer the warning (6 %) stays. The lesson lay across the lower teeth at 4 m. While a warning shows it now stands
  at the left, under the objective. The auditor's place (62 %) would have put it on both faces when they sniff you.
- On a phone lying down the eye mark sat on the forehead, the warning on the teeth, and with the face at yours the
  lesson lay on the open mouth. Now the warning has the top row, between the objective and the pause button, and the eye
  mark is under the pause button, as upright. Only on low screens (480 px or less).
- On both phone layouts the lesson goes up under the warning while one of them is at your face. `hud.warn(text, close)`
  takes that as a second value; until story.js passes it (wiring 2), every warning counts as close.

## dropped
- **The warning at 3.5 to 5 m.** It still crosses the upper teeth of a Watcher standing dead ahead at that distance, on
  every screen. Any other centred place is worse at another distance.
- **The eye mark on a computer.** At the bottom centre (art.md 9) it lies on the open mouth when one sniffs you. Seen in
  the pictures, not on my list, not moved.
- **A voice on a phone lying down.** Its box starts 54 px down and covers a face 5 to 8 m off. Voices rarely speak while
  one is near, so it stays.
- **A lesson already on screen** keeps its wording when the input changes (story.js picks the text when it starts).
- **Sneak across inputs.** It is not carried from the touch button to the keys or back.
- **The first second after the start.** Tab can still find the fading start screen's buttons.

## checked
All browser runs in software rendering, through the slot keeper, one browser at a time.
- `node tests/ui.mjs` on this branch: 94 ok, 0 FAIL, exit 0, about 6 minutes. The run before it had two FAILs that
  were the test's own (a beast's sound was written while the caption row was timed; a greeting voice pushed the lesson
  15 px past the middle on a 667 px phone). Both were set right in the test and the whole file run again.
- The same file on the commit before this work (a scratch copy): 48 ok, 40 FAIL, exit 1. Every fault named above has at
  least one FAIL there. Two parts stopped early there (the keys had stuck on a hidden slider; the Fullscreen button did
  not exist), so eight checks never ran.
- Parts 3, 14 and 15 of it in a scratch copy with wiring hunk 2 applied: 21 ok, 0 FAIL.
- `node tests/run.mjs lobby pause maze sneak swedish mic phone phonemaze sky coopmaze hostile` with JOBS=1:
  11 tests, 79 checks, 0 failed, 316 s.
- `node tests/rules.mjs`: 93 ok, "all rules hold". `node tests/movement.mjs`: 51 ok, "all good".
- `node --check` on every changed file: no output.
- Pictures read: 15 of the creature scenes before, 15 after, the crowded maze in both languages at three sizes, the
  pause screen (also with the key list open), the start screen with a saved run, the end card in a room.

## notVerified
- A real phone: thumbs on the stick, a call or the notification bar taking a touch (the test sends the browser's own
  touch-cancel), camera cutouts. A 667 px wide phone lying down was measured (no clash, a long warning takes two lines
  there) but not looked at.
- A real laptop with a touch screen. The test sends touch pointer events to a page with a fine pointer.
- Real fullscreen: Esc and F11 were not pressed; the test calls `document.exitFullscreen()` with and without focus.
  Real Ctrl+W. In a browser that does not hand over the keyboard (Firefox, Safari) Esc both pauses and leaves
  fullscreen; by the rule above it then stays left until the button is pressed.
- Firefox and Safari, and a browser without `:has()`: the style sheet no longer uses it, checked by reading it.
- Whether the lesson jumping to the left when a warning comes is pleasant in play. Nobody played.
- The desktop and phone builds.

## wiring
1. `tests/run.mjs`, the list of own tests. Old: `['rules', 'movement', 'shaders', 'hostile', 'net', 'sound']`.
   New: `['rules', 'movement', 'shaders', 'hostile', 'net', 'sound', 'ui']`.
2. `src/story.js`, in `update`. Old: `hud.warn(warn);` New: `hud.warn(warn, !!maze.stalkers.closest);`
   Then the lesson moves up on a phone only while one is at your face, and stays low at 4 m, where the face is high.
   Without the hunk every warning moves it. The test passes both ways (see checked).
3. `src/main.js`, in `resume()`. Old: `if (G.phase === 'foot' && usesMouse) { try { canvas.requestPointerLock` New:
   `if (G.phase === 'foot' && usesMouse && !story.mobile) { try { canvas.requestPointerLock` (the rest of the line as it is).
   On a touch laptop a tap on Go on otherwise takes the mouse, as it did before; the next nudge of it then hides the buttons.
4. `src/main.js`, the fissure toast. Old: `    : mobile ? tr('Klyftan är för bred att springa över. Skanna för att se bron,`
   New: `    : story.mobile ? tr('Klyftan är för bred att springa över. Skanna för att se bron,` (the rest of the line as it
   is), so that this text follows the input too.
5. `src/main.js`, the call of `hud.update`: `noise, abyss: world.state.abyss,` and `phase: G.phase,` are no longer read.
   Harmless; remove when there.
