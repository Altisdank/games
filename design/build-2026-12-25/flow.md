# Flow: lessons, warnings, the retry and the ending

## built
- Fissure: near a fissure its own line wins over every lesson. A lesson cut off early may come back later. When the bridge has been seen, the line says to walk across it.
- Hook: the ring is drawn only round a hook in the picture. For a hook outside it, a small arrow at the edge points the way. At the fissure neither hangs at the edge.
- Warnings: while one shows, only a lesson that agrees with it may show, and no new radio line begins.
- Bridge rooms: "Hide. Stay quiet." is now "Stay quiet. Sneak, or stand still." there.
- Key labels: "stand still" is no longer drawn as a key. No line can begin with the mark that follows a key.
- Ending: with the shard home, the skiff glides to a berth 29 m before the Core Anchor and stops. The view turns to the anchor and stays until the card is closed. With reduced motion it is one cut. The keys are the player's again when the card is closed.
- Retry: the verdict stands alone, then radio and lessons follow. Old radio lines are dropped, but the lines of the story are kept, and one cut off in the middle is said again. The eye is already used to the dark when the black lifts. No light was added.
- Objectives: "Follow the handprints to the next door". "Get past the sleeper" waits until the first scare is over; until then it is "Follow the passage".
- All new texts are in English and Swedish.

## dropped
- The red veins of fear are still on the screen after some retries. They fade by themselves. They belong to `src/fear.js`.

## checked
- `node tests/flow.mjs` (new): 20 ok, 0 failed. 17 checks failed before the change.
- `node tests/ui.mjs`: 106 checks, 0 failed. Its new parts 16 to 20 were also run on the old code: 10 checks failed there.
- `node tests/run.mjs rules movement bridgerules bodies world`: 314 checks, 1 failed. The one is in `movement` and expects the old order after a retry, see wiring.
- `node tests/run.mjs` with shaders, ui, fissure, relic, swing, maze, pause, watcher, sneak, stones, caught, run, climb, sky, bridge, swedish, coopmaze, phone, phonemaze: 233 checks, 1 failed. The one is in `shaders`: it boosts the skiff while the ending has the controls, see wiring. No shader was built in play and the lights stayed the same.
- With the three hunks under wiring in a copy: movement 88, flow 20, shaders 50, none failed.
- `node --check` on every changed file: no errors.
- Pictures were retaken and looked at: the fissure, the second bridge room, the hall walk, the ear beast close, the retry at three checkpoints and in the first hall, the ending with and without reduced motion, the hook out of view. The other views were retaken and only their texts were read.
- Mean brightness of the middle of the picture as the black lifts, old to new (0 to 255): first hall 17.7 to 18.6, second door 19.3 to 23.4, first bridge 18.9 to 20.1, ring hall 18.2 to 21.3.

## notVerified
- The first hall is still nearly black after a retry: floor, hand and lamps can be seen, the walls cannot. The eye is fully used to the dark there, so more needs light or brighter walls.
- Nobody has played it. How the turn at the end feels, and whether the pauses are the right length, is not known.
- The ending was tested from the south side and from one speed only.
- In a shared game the ending was not tested with a friend in the seat or flying alongside.

## wiring
`tests/movement.mjs`, the check "after the retry":
- old: `story.respawnAfter(W1); play(1.5); assert(/lights the torch/`
- new: `story.respawnAfter(W1); play(11.5); assert(/lights the torch/`

`tests/shaders.mjs`, part "reduced motion":
- old: `  const still = await boost(true), moved = await boost(false);`
- new:
```
  await ev(() => { __aetheris.story.ending = null; });   // the ending has the controls until its card is closed
  const still = await boost(true), moved = await boost(false);
```

`tests/run.mjs`, the list `own`:
- old: `'bodies', 'world', 'shaders'`
- new: `'bodies', 'world', 'flow', 'shaders'`
