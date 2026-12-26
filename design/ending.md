# The ending, finished

The owner asked whether the ending is finished. It was not: the skiff stops, four lines are said, a card comes. The shard is never seen
to be set, "the sky is mending" is only said, nothing frightens after the maze, and there is no music. This is what it becomes.
Tone: the relief of daylight, one last fright, then something large and quiet. About forty seconds, then the card.

## The story it tells
You carried the shard home. Something followed you up out of the Hollow and hangs in the chains of the Core Anchor, in its shadow.
The shard goes home, the rings lock one after another, the clocks start. What clung there cannot hold on: it screams and falls past
you. The beam lights, the sea in the sky opens, and there are stars behind it. Vesper learns what year it is.
"The first key" (radio line `relic`) promised more keys that never come: the shard is the missing piece, and the only one.

## Beats, in seconds of game time after `story.finish()`
| t | beat | seen | heard |
|---|---|---|---|
| flight | | from the second ring on, a long pale shape high in the chains on the dark side of the anchor, two amber eyes that follow the skiff. Easy to miss, never named | a far chain creak, once or twice |
| 0 | | the skiff glides to its berth, the view turns (as built) | the wind falls away |
| 3.5 | `leave` | the shard leaves the nose of the skiff and floats across, 2 s | a held note |
| 5.5 | `home` | it goes into the crack in the keel; the crack closes with light | a deep set of stone |
| 7, 8.3, 9.6 | `ring` 0, 1, 2 | the rings stop turning and lock level, inner first, each with a jolt | three great clangs, rising, clockwork begins to tick |
| 10.6 | `drop` | the shape lets go, screams, falls past the skiff close enough to fill a third of the view, and is gone below | `fallCry` close, then nothing |
| 13 | `beam` | the beam lights, a wide pale ring runs out over the desert | a low swell |
| 14 to 24 | `sky` | the sky darkens to dusk, the sea overhead draws apart, stars behind it | the theme, strings, slow |
| from 6 | | the radio lines, each at its beat, none during `drop` | |
| 36 to 44 | card | when the last line has been read | the theme goes on softly under the card |

Reduced motion (`calm`): no jolts, no camera shake; the shape falls further off; otherwise the same.
Skipping: after 3 s Enter or a tap shows "Press again to skip", a second one within 3 s jumps to the card with everything in its last state.
All four beacons found: one more exchange before the card (the true year, and who the Lamplighter is), and the card says so.
Fewer: the card says how many are still dark, so there is a reason to play again. Never a riddle about where they are.

## Hard rules
No shader is built in play and no light is added, removed or switched: everything exists hidden from the start and is warmed up
(`src/warmup.js`, `tests/shaders.mjs`). No new downloaded files. Texts through `tr(sv, en)`. The game's clock, never the wall clock:
a pause stops the ending. Everything the ending does ends when the card is closed, and "Play again", Continue, a friend in the room
and flying off afterwards all still work. After the card the world stays mended: stars, beam, level rings, no shape in the chains.

## Who owns what, and how the parts meet
**Scene** (`src/finale.js`, new: `buildFinale` moved out of `src/hollow.js`; the sky in `src/world.js`; `src/warmup.js`; `tests/finale.mjs`):
- `finale.group, path, goal` as before.
- `finale.update(t, whole, dt, { skiff, calm })` every frame of chapter 3: rings, pennants, the watcher in the chains.
- `finale.start({ from, calm })`: the ceremony begins; `from` is a Vector3, the nose of the skiff. `finale.onBeat = (name, i, pos) => {}` is called once per beat.
- `finale.end()`: at once the last state (skip, or a finished game). `finale.reset()`: as new.
- `finale.t`: seconds since `start`, -1 before. `BEATS` is exported: the times in the table.
- `world.mend(k)`: 0 the day as it is, 1 dusk, the sea drawn apart, stars. Called by the scene's own `update` through a function given to `buildFinale(scene, { mend })`.
**Flow** (`src/story.js`, `src/hud.js`, `src/main.js`, `src/menu.js`, `index.html`, `style.css`, `tests/flow.mjs`): calls the above, places the radio lines on the beats, moves the view
(it may lean to follow the fall), connects `onBeat` to the sounds, the skip, the card, the beacons' ending, the relic line.
**Sound** (`src/audio.js`, `src/sounds.js`, `tests/sound.mjs`): `chainCreak(pan, vol)`, `shardLeave()`, `shardHome()`, `ringLock(i)`, `beamLight()`, `endTheme(on)` (loops softly until told to stop),
`endFall(pan)` (the cry close by). All safe to call before the sound is started, after a skip and while muted. Only recordings already in `assets/audio/game/`, and synthesis.
Callers use `audio.name?.()`, the scene is called with `?.` too, so each part runs before the others are in.

## As built, and where it differs
- The follower lets go quickly and falls slowest where it is near: large from about 11.6 to 12.7 s, gone by 13. Its cry starts at 11.1 s.
- 3.5 s without words while the sky opens (17.6 to 21.2 s). The card comes at 43.6 s, at 58 s with all four beacons.
- From 33 s a very slow pull back; with four beacons the view rises to the stars again. The save is cleared when the card comes, not before.
- After the end a mark leads to the nearest beacon that is still dark. The year is not told before the ending any more.
- The theme is a music box (`scripts/make-theme.py`), chosen by the owner out of three on 2026-12-26; he found the first, computed theme bad. That one plays only if the file is missing.
