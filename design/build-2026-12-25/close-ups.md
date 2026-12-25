# Report: close-ups

Files: `src/shots.js`, `src/hands.js`, `src/creatures.js`, `tests/bodies.mjs`, `tests/looks-shots.mjs`. "Seen" means looked at in a
picture taken in this build (software rendering, 1280x720, and 414x896 for the phone). No sound, no motion, no real graphics card.

## built
THE STONE HAND (`src/hands.js`)
- A worn leather glove, palm up, seen from behind the wrist: thumb over the near side of the stone, four fingers closing over the
  far side, a strip of cloth and a sleeve. Fingers are one curved skin each, no capsules. The stone hides most of the hand.
- The stone is broken and irregular, dark grey. It takes 7.5 % of the width of the picture (about 12 before), and the hand with it
  is about 40 % smaller.
- By torchlight it is lit from the flame's side. With the torch out it is nearly black, darker than the stones on the floor.
- Both hands drop out of the picture in 0.12 s when a close-up starts and come up again in 0.35 s after it. Reduced motion: at once.

THE CATCH (`src/shots.js`): four views, each also mirrored, for both beasts.
| View | The Stare | The Listener |
|---|---|---|
| `side` | the three-quarter head as before | the same |
| `above` | he looks up, it stoops over him, snout down | its head hangs over him, jaw open, neck coming up from below |
| `low` | he is on the floor (0.6 m), the body towers behind the head | eyes at 0.42 m, the open jaws along the floor, elbows high above |
| `near` | one eye fills the middle, 0.2 m off | the open throat between the teeth, 0.36 m off |
- All four come before one comes back, never the same twice running (nor `side` straight after the first scare), and a view that
  comes back is turned over. The side light is turned over with it.
- The first scare keeps its staging. It is mirrored half the time, the grabbing hand too.
- Hugging a wall, the shot is turned so that the back of the head is on the open side. The head starts its rush nearer when there is
  a wall behind the beast: it used to begin inside the rock.
- `shot.start(kind, beast, [view, mirror])` asks for one picture. Without the third argument the shot chooses.

THE BODIES (`src/creatures.js`)
- Jaw hinge: the lower jaw was cut off flat behind the head, a plank on a peg. Its ends now turn up into the skull, a muscle lies
  over the hinge, and the bone is darker.
- The Listener's ears hung on one point like paper fans. Now a hollow shell with a broad root sunk in the head, fewer holes. Longer
  ears standing up were tried and dropped: a rabbit.
- The Stare's brow between the eyes is softer and darker: it stood out as a pale crumpled patch.
- The thumb of the grabbing hand: looked at again, it hooks over with the fingers. Left alone.
- `sculpt`, `tube` and `lump` moved from `creatures.js` to `hands.js`, which both use. The plain Node tests put a stub in the place of
  `creatures.js`, so `hands.js` cannot import from it.

## dropped
- Nothing on the list.
- Not mended: seen from the side the open ear of the Listener still trails a little like a fin.

## checked
- `node tests/run.mjs rules movement bridgerules bodies world`: 5 tests, 331 checks, 0 failed.
- `tests/bodies.mjs` has 51 checks. New: all 16 catch pictures, level, looking at the floor, a wall in front, the beast against a wall,
  an upright phone, with and without reduced motion: the head (in `near`: the eye or the throat) on the screen from the moment the
  view has turned; head and body never in rock; one cut with reduced motion; nothing nearer than the near plane; no jaw through the
  floor; no two views alike; 400 catches in a row; hugging a wall; the hands leaving and returning; size and darkness of the stone;
  the scare both ways round.
- The new checks were tried against five faults put in on purpose (no shorter rush, no turning by a wall, no guard against a repeat,
  no look up, eyes too low). Each made one fail.
- Through the slot keeper: `JOBS=1 node tests/run.mjs shaders maze watcher stones caught phonemaze coopmaze`: 7 tests, 84 checks,
  0 failed. After the last change of light and angle in the Stare's `near`: `shaders caught` again, 54 checks, 0 failed.
- `node tests/looks-shots.mjs` groups `views` and `phone` (both new), `scare`, `catch`, `hands`, `heads`, `range`, and
  `node tests/maze-shots.mjs catch`: no page error. Every view was looked at with both beasts, torch on and out (torch out: not
  mirrored), and on the phone (not mirrored).
- Triangles: Stare 35.8 thousand (33.7 before), Listener 35.8 (32.2), the stone hand 9.0 (1.5). Two more meshes a body. No new
  material and no new light.
- `node --check` on the five files: clean.

## notVerified
- Motion: the fall to the floor, the rush, the hands dropping. Only stills at 0.12, 0.25 and 0.75 s of `low` were seen.
- Whether it frightens. Speed on a real card or a phone.

## wiring
None.
