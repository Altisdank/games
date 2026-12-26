# Report: the scene of the ending

## built
New: `src/finale.js`, `tests/finale.mjs`, `tests/ending-shots.mjs`. Changed: `src/hollow.js` (only the move; it still hands out `buildFinale`), `src/world.js` (the sky). `src/warmup.js` needed nothing.

- **The keel**: two stone halves with a dark crack between them. The shard has the shape, colour and glass of the one on the plinth, flies in from the skiff's nose, and the halves close on it.
- **The rings**: teeth, bolts and engraved clock marks. Each swings level, overshoots a little and is locked by four bars. A hand on the keel then moves on by one mark a second.
- **The chains**: real links, a collar and an iron yoke.
- **The follower**: the Stare's own body, clinging on the shadow side from the second way ring on, with amber eyes. It slips at each lock, then falls past the skiff.
- **The beam**, and a ring of light that runs out over the desert.
- **The sky**: `world.mend(k)` draws the sea apart, brings stars and a low sun, and darkens the desert. It holds its last state from 24 s on.

Everything is worked out from one number, `finale.t`, so a pause, a skip and a reset need no care of their own.

`finale.look` is extra: the point the view should turn to.

Good to know:
- `whole = true` shows the last state only if no ceremony was started (`finale.t < 0`). During the ceremony it changes nothing.
- `onBeat` gets `i = 0` for every beat but the rings. `end()` calls no beat.
- The shard leaves from the live nose of the skiff if `skiff` is passed, else from `from`.

## dropped
- Nothing asked for was dropped. Three things differ from the plan: the follower is drawn about twice its size in the maze, or it would not be seen at that distance; it fills about 40 % of the view's height in the fall, not a third; the innermost ring casts no shadow, to keep the cost down.
- The shard's shape is written a second time in `src/finale.js`, since `src/world.js` was to change for the sky only. A test compares the two.

## checked
- `node tests/finale.mjs`: every check ok. Beats once each, in order, on time at 20 and 60 frames a second; `end()` and `reset()` from many moments; the fall passes about 9 m from the skiff (hull 4 m) from three sides, and never nearer than 25 m with reduced motion; no light; materials the same all the way; at most 11 draws more than the plain anchor, shadows counted, and about 73 thousand triangles at the worst moment.
- `node tests/ending-shots.mjs`, all six groups over several runs: no shader built, the same 6 lights, no page errors. The pictures were looked at and the scene changed after them four times.
- `node tests/run.mjs rules movement bridgerules bodies world flow`: 382 checks, 0 failed. `sky climb`: 7 checks, 0 failed. `shaders`: 50 checks, 0 failed (run before the last small edit to `src/finale.js`, a guard for tests that replace the body).
- `node tests/run.mjs ui`: 106 checks, 0 failed (with the old story, before the flow branch).
- Chapter 1 before and after (lobby, canyon, mirror flats, sky): no difference seen by eye. No two runs are the same to the pixel, not even of the same code. After a light blur the mean difference before/after is 0.09 to 0.11 %, and between two runs of the old code 0.09 to 0.15 %.
- Together with the flow branch (c97952b), in a scratch copy: its `story.js` runs the whole ceremony, beats on time, card over the mended sky at 43 to 44.5 s, no page errors, with and without reduced motion. **One thing did not fit**: its lean goes down before the follower has fallen that far, so from about 11.35 to 11.65 s none of it is in the picture. With hunk 1 below all of it is in view until it is past the skiff. With hunks 1 and 2 its `tests/flow.mjs` gives 59 ok, 0 failed.

## notVerified
- Frame rate on a real graphics card or a phone: everything here was drawn in software.
- The scene together with the sound branch.
- The joined ceremony was stepped and stopped for pictures, not watched as it runs. The view of the fall (hunk 1) was looked at on a wide screen only.
- Whether the ending moves or frightens anyone.

## wiring
All on top of the flow branch. `hollow.js` passes `buildFinale` on, so its import need not change.

1. `src/story.js`, in `gazeAt`:
   - old: `    this.lift = calm ? want : damp(this.lift, want, 4, dt);`
   - new:
```
    if (!calm && t > 10.6 && t < 14 && this.finale.look) return gaze.copy(this.finale.look);   // the scene knows where the falling thing is
    this.lift = calm ? want : damp(this.lift, want, 4, dt);
```
2. `tests/flow.mjs` (else it stops: `finale.t` is read-only):
   - old: `  let t = -1; F.t = -1;`
   - new: `  let t = -1; F.look = null;   // the stand-in does not say where the falling thing is`
3. `tests/run.mjs`, the list `own`:
   - old: `'world', 'flow',`
   - new: `'world', 'finale', 'flow',`

# Second round, after the review

## built
- **The fall**: quick out of the chains, slow where it is near, quick again below. Large in view from about 11.6 to 12.7 s, and gone from the picture by 13. `look` follows it down from about 11.8, furthest (27 degrees down) at 12.7, and is back on the anchor before 14. With reduced motion as before.
- **The beam**: nearly six times as strong by day, down to its old level between 15 and 19 s.
- **The ring of light**: fades out over its whole height above and below, lower, over at 15 s.
- **The sea**: foam, ink line and torn edge have cut edges from the first second of the opening. The dark smudge was the sun's soft glint on the water; it goes out as the sea opens.
- **The rings**: while the shard crosses, each leans straight toward the eye or away from it, so the middle is open. They are steered there gently from 0 to 4 s.
- **The follower**: its shaded side is hatched like everything else out there. One more shader, built while loading.

## checked
- `node tests/run.mjs finale flow world rules movement bodies`: 389 checks, 0 failed. `sky shaders`: 58 checks, 0 failed. `finale` now also checks that at least 95 % of the follower is in view until 12.6 s on three screen shapes, and that no ring passes in front of the shard from 4 to 6.4 s, from six different starts, without a jump.
- Frozen pictures of the real game with its own camera, 1280x720, 390x844 and 844x390: the fall (every 0.1 s from 12 to 12.8, every 0.2 s from 11), the shard, the beam, the sky; and with reduced motion. The head is whole at 12.6 on all three.
- `node tests/ending-shots.mjs wide,calm,close,after`: no shader built in play, the same 6 lights, no page errors.
- Chapter 1 against the pictures from before the ending: mean difference 0.08 to 0.10 %, as between two runs of the same code.

## notVerified
- The fall was judged from frozen pictures, not watched as it runs, so how the slowing near the eye feels is open.
- Not run in this round: `ui`, `coop`, `sound`.

## for the others
- **Sound**: `endFall` should begin about 0.5 s later, at 11.1. It is loudest 0.55 to 0.7 s in and has crossed to the other ear after 1 s, while the shape is now nearest from 12.2 to 12.7. It would then end at 12.5 and still leave half a second of silence before the beam.
- **Screen**: on an upright phone "Turn the phone sideways to see more." lies over the picture during the ending (seen at 4.8, 6.2 and 11 s).
