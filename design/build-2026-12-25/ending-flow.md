# Report: the flow of the ending

## built
Changed: `src/story.js`, `src/hud.js`, `src/main.js`, `index.html`, `style.css`, `tests/flow.mjs`, `tests/smoke.mjs` (sections `sky` and `coop`). `src/menu.js` needed nothing.

**The timeline**, in seconds of game time after `finish()`. A line waits for its moment, and until the one before has been read.

| t | line |
|---|---|
| 5.8 | Vesper: It is home. Hold still … it is waking. |
| 10.3 to 13.3 | nobody speaks |
| 13.4 | Lamplighter: One of them climbed all the way up with you. It is gone now. |
| 19.3 | Vesper: There are stars behind the sea. I had forgotten them. |
| 24.9 | Lamplighter: Ask her now, Drifter. Ask her what year it is. |
| 30.0 | Vesper: The winter you fell asleep. It is always … no. My clock just moved. |
| 36.3 | Lamplighter: The clocks stopped that winter, and so did we. You walked on. Now time runs again. |
| 43.4 | the card (Swedish 43.6), while the theme comes home to its chord |

With all four beacons two more lines, and the card at 58:
- Vesper: The beacons remember what I forgot. It is 2480. You slept for forty winters.
- Lamplighter: They called me the Lamplighter. I lit the beacons, and went down before you. I never came up.

Whoever finds the fourth beacon by flying on after the end hears these two lines then, once.

**The thread through the other lines**
- `relic`: the shard is "the piece the Core Anchor is missing", no longer the "first key".
- `wake`: Vesper said "Forty winters asleep". She cannot know that if her clock stopped that winter. Now: "One night asleep, and the frost already likes you." The true number is told by the beacons.
- The other lines about the shard, the city, the sky and the flight were read; none contradicts the ending.

**The view**: moor and eye as before. It leans down after the fall, up as the sky opens (the anchor stays at the foot of the picture) and is back on the anchor from about 35 s. A small jolt on each ring and on the fall. Reduced motion: one cut up, one cut back, no lean, no jolts.

**Sounds**: every beat calls its sound as `ending-sound.md` asks. `endTheme(false)` always when the card closes, also if the theme never began, and on Play again. `audio.relic()` is no longer played at the end. The chains creak twice from the second way ring, at volume 1.

**Skip**: after 3 s Enter, a click or a tap shows "Press again to skip" ("Tap again" on touch); a second within 3 s goes to the card and calls `finale.end()`. In the card's first 0.8 s no press closes it or presses a button on it, so a third tap does not throw the card away.

**On the screen**: speed, goal, marks and touch buttons go; the voices and the pause button stay. Under the card nothing. The keys do nothing to the skiff until the card is closed.

**A friend**: each has his own ending. If a friend's skiff lies at the berth, yours lies beside it (9 m or more), as near the anchor.

**The card**: "The end", what was done, time, times caught, beacons, how many are still dark, Play again, fly on, thanks and the credits.

## dropped
- Nothing asked for was dropped.

## checked
- `node tests/flow.mjs`: 59 ok, 0 failed. 36 checks are new: order, times and reading time of the lines (both languages, with and without the beacons), silence during the fall, the card's figures, a sound for every beat, the end of the theme (also one that never began), the skip from 31 moments, the gaze with and without reduced motion, a friend at the berth, the fourth beacon found late, the creaks, the thread in the other lines.
- `node tests/run.mjs rules movement bridgerules bodies world flow sky coop swedish hostleft phone relic`: 12 tests, 453 checks; only `movement` failed, with the 2 checks named under wiring. With the hunk below in a copy: 88 ok, 0 failed.
- `sky` flies up with the real keys, pauses in the middle, waits for the card (43.4 s), opens and closes the credits, closes the card and flies on. In `coop` both players end, one after the other, 9.7 m apart, and skip to their cards.
- `node tests/run.mjs sky shaders`, before the last text and sound changes: 58 checks, 0 failed; no shader built in play.
- `tests/ui.mjs` with the hunk below in a copy: 106 ok, 0 failed.
- `node --check` on every changed script: pass.

Pictures looked at: the card at 1280x720 in English and Swedish, 390x844, 360x640 in Swedish, 740x360 in Swedish; the ending at the shard, the fall and the sky; "Tap again to skip" on an upright phone; two skiffs side by side; the flight afterwards. No card needs scrolling at any of these sizes, nor at 844x390 in English (also looked at).

## notVerified
- The real ceremony (`src/finale.js`) was not there. The beats in `tests/flow.mjs` come from a stand-in with the times of `design/ending.md`; in the browser the plain finale was used. So nobody has seen whether the lean catches the fall, or the card over a night sky with stars.
- The sounds were not joined with this branch, and nobody has listened.
- Whether the lines move anyone, and whether a first-time player understands them.

## wiring
**Scene**: `src/story.js` still takes `buildFinale` from `./hollow.js`. When `src/finale.js` is in (unless `hollow.js` passes it on):
- old: `import { HX, HALL_Z, CLIMB_Z, EXIT_Y, buildHollow, buildHatch, buildFinale } from './hollow.js';`
- new: `import { HX, HALL_Z, CLIMB_Z, EXIT_Y, buildHollow, buildHatch } from './hollow.js';` and `import { buildFinale } from './finale.js';`

What the scene gets: `buildFinale(scene, { mend })`; `finale.reset()` on coming up under the open sky; `finale.start({ from, calm })` inside `finish()`, `from` being the nose of the skiff at its berth; `finale.update(t, whole, dt, { skiff, calm })`, where **`whole` is true from `finish()` on, also during the ceremony**: it must not by itself mean the last state.

`tests/movement.mjs` (two checks expect all lines at once, and fail until this is in):
- old:
```
  m.story.finish(); assert(loadRun() === null && m.radio.length === 4 && !node('endcard').classList.contains('show'), 'the end: voices first, and nothing left to continue');
  m.story.update(0.05); assert(node('endcard').classList.contains('show'), 'then the card');
```
- new:
```
  m.radio.length = 0; m.story.finish(); assert(loadRun() === null && !node('endcard').classList.contains('show'), 'the end: nothing left to continue, and no card yet');
  for (let t = 0; t < 50 && !node('endcard').classList.contains('show'); t += 0.05) m.story.update(0.05);
  assert(m.radio.length === 6 && node('endcard').classList.contains('show'), 'the last words first, then the card');
```

`tests/ui.mjs`, the part "the ending" (the card used to come before 33 s):
- old: `document.getElementById('endcard').classList.contains('show'), null, 40); const secs = 6`
- new: `document.getElementById('endcard').classList.contains('show'), null, 45); const secs = 6`
- old: `check(secs < 33, `
- new: `check(secs >= 36 && secs < 46, `
- old: `await page.keyboard.up('w'); await page.keyboard.press('Enter'); await W(page, 300);` (followed by `await page.keyboard.down('a')`)
- new: `await page.keyboard.up('w'); await W(page, 900); await page.keyboard.press('Enter'); await W(page, 300);   // a press in the card's first moment is not taken for it`
