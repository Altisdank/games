# Report: fix:looks

Files: `src/creatures.js`, `src/shots.js`, `src/look.js`, `src/world.js`, `src/hands.js`; new `tests/bodies.mjs`, `tests/world.mjs`,
`tests/looks-shots.mjs`. Everything below marked "seen" was looked at in a picture taken in this build (software rendering,
1280x720). No sound, no motion, no real graphics card: all judgements are of stills.

## judged from pictures (before any change)
| What | What the picture showed | Did the old complaint hold? |
|---|---|---|
| The grabbing hand (creature-4) | Bony fingers with knuckles, a lumpy palm, long claws. No tubes with collars, no egg. But stiff: a flat fan held up, the hooking toward the eye did not show, thick bulging knuckles like bamboo, the same grey as the face. | Not in its old form. Still a prop hand. |
| Lit close-ups (creature-3, lighting-3) | No tan or orange plastic. Grey modelling clay instead: seen straight down the snout the Stare was an egg with two round yellow eyes, a ball of a nose, thick red lips (the gum ridge) and a row of organ pipes hanging from a box; a seam ran down the middle of its forehead. The Listener was a mushroom cap with two black dot eyes (its nostrils) over a letterbox. A puppet in both cases. | Plastic gone, puppet stayed. Worse than the complaint said. |
| The Stare against the wall (art-4) | At 3 and 6 m a dark, clear outline against the lit wall; at 9 m dim but readable; at 12 m only eyes and teeth. In a corridor with darkness behind it, only eyes and teeth from 9 m on. Both kinds are told apart by outline at 8 m. | No. |
| Eyes in the catch (creature-6) | Both eyes on the screen, in the upper quarter. The face itself: a wide toad with tusks (the head was stretched sideways). | No, but the shot was not frightening. |
| Catch with reduced motion (audit 3, 9) | Looking at the floor: floor, and the tip of a jaw at the top edge. Wall 0.9 m in front: a snout coming out of the stone. | Both confirmed. |
| First scare at 0.3 s (maze-a 2, audit 13) | From the eye the neck is hidden behind the head in both modes. From the side (camera inside the rock): two straight sticks with beads, 3 m long, 4.5 m with reduced motion: a desk lamp. The shoulder hump stood in front of the rods. From the eye two small arms seemed to grow out of the neck. | Both confirmed. |
| The red pulse (art-12, access-5) | Branching vessels growing in from every edge, a soft flush at the rim. Not a frame, no speckle. Measured: see `checked`. | No. Left as it is. |
| Torch flame in the blur (art-5) | Cream and orange, soft, no second edge. Paler while chased, still warm. | No. Left as it is. |
| The drowned city on foot (art-2) | Brown towers with windows against blue-grey mist, the pillar of light, street lamps. Dark, but a place. | No. Left as it is. |

Other faults the pictures showed, not on any list: the ear fans of the Listener could not be seen from in front (they stood edge-on
behind the head); its body seen from in front was an open ring (a lathe with no ends); saliva hung in long loops like harp strings; a
body lifted off the floor stood on stilts that reached down to it.

## built
THE CLOSE-UPS (`src/shots.js`)
- The head is never shown straight on. In both shots it is turned 40 to 50 degrees across the picture and rolled crown toward
  the player, so the jaws open sideways across the screen and read as jaws. Seen: both eyes, the whole tooth row, tongue, the lower
  jaw running down to the left. The sideways stretch of the head in the catch is gone.
- Both shots face the beast. With reduced motion that is one cut (audit 3 and 9): a catch while looking at the floor, or with a wall
  in front, now shows the head. Seen in both cases.
- The body in the scare is held 1.05 m behind the rods (was 0.6): the chest is inside, arms and neck come through (audit 13). Seen
  from the side. A body that would be drawn inside rock is pulled back toward the player.
- Smaller gapes (0.72 and 0.85 rad): a lower jaw hanging straight down read as a post. The Listener gets less of the side light:
  its pale skin burnt out.

THE BODIES (`src/creatures.js`)
- Stare: lower crown; eyes sunk in sockets under a brow ridge, with a low bridge between them so both show from 35 degrees to
  either side; painted with white all round a small iris; the eye glow is a small ember, two points and not one lamp. The fold down
  the forehead is gone (a mirrored push was not zero on the midline). The two black balls on the nose are gone (the nostrils are
  dents, painted dark).
- Listener: ears of its own skin, ribbed and torn, lying back along the neck, spread toward the player when it listens, flat in a
  charge; they are in the scan outline (audit 11). Nostrils are two slits sunk in the snout. Both torsos are closed at the ends.
- Both: teeth are set along the very line their gum follows, so every root is seated whatever the jaw's shape (audit 8, and seven more
  bare roots the test found); thinner gums; the jaw bone wears the dark hide of the skull; cheeks only at the back of the jaw; the
  neck is four bones along an arc; thinner shafts between the same knobs on every limb; weaker vein lines; saliva is taut, lets go
  sooner and is fainter.
- Near miss: the head is cocked 30 to 40 degrees to one side and now and then snaps over to the other. The Listener turns an ear.
- The hand: thinner, longer fingers, smaller knuckles, the palm turned down so the hooking shows. A slit along the claws' seam is
  closed.
- The four poses are clamped to 0..1. A new field `e.floor` (a number, or a function of x and z): saliva falls that far, and the
  Listener sets no hand down where the floor is more than 0.4 m lower. A stepping foot uses the body's own height.
  Fury now reddens the Stare's eyes in torchlight too. The howl's arms are bent, claws up beside the head.
- The file imports in plain Node again.

SKIN SHADER (`src/look.js`): every screen-space difference is taken before the branch, the reversed smoothstep is turned round, `near`
and `far` are no longer used as names. Fold lines are lighter. Same number of shaders.

WORLD (`src/world.js`): `shadowEvery` counts anything that is not a whole number from 1 up as 1; the crystals and the mirror are
dimmed with the daylight (audit 4: they had the sky's reflection at full strength in the dark); the dead cloud term is gone.

PLAYER'S HANDS (`src/hands.js`): they trail a turn of the view instead of running ahead of it (maze-c 9: measured +2.1 cm ahead,
now 2.1 cm behind). The glove is painted round, corner by corner; the stone keeps its faces.

## seen after the fixes
- First scare, 0.14 to 0.76 s, with and without reduced motion: a long dark skull through the bars, turned across the picture, two
  staring eyes with white round a small iris, a row of needle teeth, the lower jaw running down to the left with the tongue in
  it, a bony hand with hooked fingers and claws from the right. No text in the way while it lasts. From the side: the neck is an
  arc of four knobbed bones, the hump is behind the rods, both arms and the neck come through.
- Catch, both kinds, 0.4 and 0.8 s, torch on and out, reduced motion level, looking down and against a wall: the head fills the
  middle of the picture every time. The Stare: both eyes, teeth, the open jaws, the body behind. The Listener: an eyeless dome of
  folded skin over a ring of fangs, an ear at the side.
- Near miss: the Listener's head in three-quarter view with one torn ear spread toward the player; the Stare in the dark with
  two small glowing eyes, not one orange lamp.
- At 3 to 12 m: as before the fixes, with a curved neck. A scan shows the Listener through a wall with both ears.
- The poses: see the table under `wiring`.
- Still not right, in my eyes: the two eyes of the Stare are round balls set close together, and in the catch they can be read as
  comic by someone who wants to; the fingers of the hand are a little like jointed tubes and its thumb is thick; on the pale limbs
  of the Listener the fold lines of the skin still look a little like the veins in marble; the lower jaws are plain bars seen
  from outside. None of it is the puppet of before, but the lead should look at `after-catch-stare.png` and
  `after-scare-0.5s-hand.png` himself.

## dropped
- Audit 10: nothing thinned. Counts in `checked`.
- Audit 12 (the sky strip in the trench): two pictures, one on each side of the line where the dome is put away, differ by 3 to 7
  levels of 255 in the strip. Not a jump anybody would see. Code left alone.
- A cut of the player's place in the reduced-motion scare. He is not dragged, so the neck is 4.5 m long there. From his eye it lies
  behind the head.
- A colour cue for the Listener's fury. The mouth materials are shared by all bodies. Its fury is the jaw, the shudder and the
  ears lying flat.
- The sockets of the Stare still have a few folded faces under the brow (a push straight forward on a slope). They are painted
  dark and I could not see them in any picture.
- The torch has no hand: it would be below the screen.

## checked
- `node tests/bodies.mjs` (new, plain Node, about 3 s): 32 checks pass. Run against the code as it was, these fail: the import
  (a canvas at import), 17 of 180 tooth roots bare, the Stare's forehead folded 179 degrees along its middle, a slit of 36 open
  edges along each claw, a lifted Listener's feet at 0.02 m, a hand set down on air 39 times, a snout 1 cm from the player's eye
  when he is run down, the hands 2.1 cm ahead of a turn, and five of the nine close-up checks (looking at the floor, wall in front,
  body in the rock, body 0.6 m behind the rods, reduced-motion scare).
- `node tests/world.mjs` (new, plain Node, about 2 s): 5 checks pass. Before: `shadowEvery` undefined, 0 or NaN stopped the shadow
  map for good (0 of 12 frames), and the crystals gave back the sky at 1.40 in the dark trench.
- `node tests/rules.mjs`: all rules hold. `node tests/movement.mjs`: all good. `node --check` on all eight files: clean.
- Through the slot keeper, one browser at a time:
  - `node tests/shaders.mjs`: "No shader is built during play." 71 shaders are built at the start (72 before: the Listener's ears
    no longer have a material of their own), 65 alive, the same six lights all the way.
  - `JOBS=1 node tests/run.mjs maze watcher sneak stones caught coopmaze phonemaze`: 7 tests, 35 checks, 0 failed.
  - `SOLO=1 node tests/perf.mjs . 5197` (software rendering, counts only): 71 shaders before play, 0 built at every step; maze
    112 draw calls and 88 thousand triangles (123 and 97 in the log of the lag work, but the two runs do not stand at the same
    moment of the scare, so the difference is not mine).
  - `node tests/looks-shots.mjs` (new): nine groups, no page error. It printed, for the red pulse at full strength: torch on, a
    beat changes 6.3 % of the screen past the red-flash threshold, 11.5 % of the worst window (a third of the picture each way;
    the limit is 25 %); torch out 5.3 % and 10.4 %; the second thump 1.3 % and 1.9 %. No brightness flash (0.4 %). The review
    measured 11.7 % and 22.6 % before the ring was narrowed. The rate is unchanged, 2.83 a second at most.
  - `node tests/maze-shots.mjs stare,sniff,watcher,chase,fear,dark` and `REDUCE=1 ... fear`: no page error. The group `catch`
    fails as it did before my changes: see `wiring`.
- Triangles, counted in Node on the built bodies: Stare 33.1 thousand (32.7 before; head 23.2), Listener 32.2 (30.0 before: the
  ears are 2.0, the two extra neck bones 0.4), the hand 14.0 (unchanged). Meshes: 54 and 53 a body (54 and 51).
- Pictures: every one named in this report was opened and looked at. Before and after are in the lead's scratch folder (names in
  my reply). `tests/looks-shots.mjs` takes them all again.
- `graphify update .` was run before and after.

## notVerified
- Motion. Every judgement is of a still: the cocking of the head, the ears opening, the hands trailing, the fall, the fury.
- A real graphics driver. The skin shader was only compiled by software rendering.
- The poses in a real bridge room: there is none. They were seen on a beast lifted 1.2 m off the floor in the first hall.
- Speed. Triangles and draw calls are counted; nothing here says what they cost on a card or a phone.
- Upright phones: the Node test says the whole head is on the screen; no picture was taken at that shape.

## wiring
Hunks for files that are not mine. Nothing of mine breaks while they are missing.

1. `src/main.js`, in the Quality callback (audit 7). Any step down, and every phone, then draws the sun's shadows every second frame.
   - old: `  scenePass.samples = q.samples; S.uBlur.value = q.blur;`
   - new: `  scenePass.samples = q.samples; S.uBlur.value = q.blur; world.shadowEvery = q.samples ? 1 : 2;`
2. `src/main.js`, the four lines `variants: Object.entries(creatures.BODY_MATS || {}) ... }),` in the call of `warmup`: delete them.
   `BODY_MATS` does not exist; `variants` defaults to an empty list.
3. `src/stalkers.js`, line 21: the four poses must be cleared by `reset()` and `kill()` (they all go through `GONE`).
   - old: `... snapT: 0, d: Infinity, pathDist: Infinity };`
   - new: `... snapT: 0, d: Infinity, pathDist: Infinity, reach: 0, fall: 0, howl: 0, fury: 0 };`
4. `src/stalkers.js`, in `walk`: a caged beast stands with its shoulders through the rods (seen in `08-first-scare-later.png`:
   the rods are 2.15 m from the middle of its cell, the Stare's hump reaches 1.0 m ahead of its middle).
   - old: `const L = (along) => (bars && along ? 1.75 : 1.4);`
   - new: `const L = (along) => (bars && along ? 1.1 : 1.4);` Then run `tests/rules.mjs`.
5. `src/mazeRun.js`, in `moments` (audit 6, still open): the view is cut to the cage with reduced motion too, so the snap and the
   rattle belong straight ahead for everybody.
   - old: `if (w && calm) this.soundAt(w.pos, cry); else cry(0);`
   - new: `cry(0);`
6. `tests/run.mjs`, line 15: add the two new Node tests.
   - old: `const own = ['rules', 'movement', 'shaders', 'hostile', 'net', 'sound']`
   - new: `const own = ['rules', 'movement', 'bodies', 'world', 'shaders', 'hostile', 'net', 'sound']`
7. `tests/maze-shots.mjs`, group `catch`: a Listener stops and sniffs a player who stands still, so the wait for the catch runs
   out after 30 s and `12-catch-listener.png` is never taken.
   - old: `await page.waitForFunction(() => __aetheris.story.maze.shot.kind === 'catch', null, { timeout: 30000, polling: 'raf' });`
   - new: `await ev((id) => { const a = __aetheris; if (a.story.maze.shot.kind !== 'catch') a.story.caught(a.story.maze.stalkers.list.find((e) => e.id === id)); }, id);`
8. `design/scares.md`, S2: "Reduced motion: no turn, no drag, no shake" should read "one cut to the cage, no drag, no shake".
   The same holds for being caught: one cut to the beast.

THE POSES FOR THE BRIDGE ROOMS. Set these on the beast `e` in `src/stalkers.js`; the bodies read them every frame and clamp
them, so a value outside its range does no harm.
| field | range | what it shows (seen in pictures) | how to drive it |
|---|---|---|---|
| `e.reach` | 0..1 | Both kinds stretch head and neck out and down and look down. The Listener also shifts 0.3 m forward, sinks a little, opens its jaw, and gropes with one front arm 2.5 m ahead and 0.35 to 0.85 m below its floor. | Ease to 1 in about 0.6 s at the edge, hold while it reaches, ease back to 0 in 0.4 s or go on to `fall`. |
| `e.fall` | seconds, above 0 = falling | Listener only (the Stare ignores it). For 0.6 s the limbs claw up and back at the edge, then all four are flung about; the body tips nose down and tumbles 1.5 rad a second; jaw wide; no saliva; the neck whips. | Count it up from the step off. Move `e.pos.y` down yourself (the body follows `e.pos`), for instance nothing for 0.35 s and then free fall. `stalkers.kill(id)` when it is out of sight. |
| `e.howl` | 0..1 | Head thrown back and up, jaw at its widest. Stare: leans back, chest heaves, elbows down and claws up beside the head. Listener: front rises, both ears spread wide and shiver. | 0 to 1 in 0.2 s, hold about 1.1 s, to 0 in 0.3 s. |
| `e.fury` | 0..1 | The jaw never closes and works all the time, twitches up to 4.5 times as often, faster and deeper breath, more saliva. Stare: eyes go from amber to red and burn in torchlight too, the body jitters. Listener: shudders, ears flat back above 0.5. | Ease in over a second, hold, ease out over two. |
| `e.floor` | a number, or `(x, z) => height` | Saliva falls to that height (into the drop where there is one), and the Listener sets no hand down where the floor is more than 0.4 m below where it stands. | Set it once per beast when the rooms have holes, for instance from the Hollow's own ground function. Unset: the floor is where it stands, and while `reach` is over 0.3 its saliva falls out of sight. |
- With `e.floor` given as a function it may stand as near an edge as you like. Without it, stop the Listener's middle 1.8 m short:
  its front hands are planted 1.45 m ahead.
- The body is drawn at `e.pos`, height included, and a stepping foot keeps the body's height. `tests/bodies.mjs` holds all of this.
- `ctx.xray` in `stalkers.animate` is read by nothing and can go.

SEEN IN OTHER PEOPLE'S FILES, not touched:
- `src/hollow.js`: the same cluster of cracks repeats across every wall (audit 1). The rods stand 0.33 m apart and the Stare's
  skull is 0.32 m wide: strictly its head cannot come through. Nobody will count, but one wider gap in front of w0 would make it true.
- `src/playerOnFoot.js`: the torch's sparks are orange squares in every picture (audit 5).
- `src/vehicle.js`: on foot beside the skiff its hull is one flat bright orange plate in the torchlight (`city-on-foot-right`).
- `tests/maze-shots.mjs`, group `chase`: the picture shows a dark passage and one eye glint; the Stare is 9 m off and has not begun to run.

## after the merge (by the lead)
The Stare's eyes read as a cartoon's surprise: a small iris in clean white. Now a wide animal iris, a white gone yellow
and bloodshot, and a slanting upper lid of its own hide (`LID`, one small mesh per eye, the skull's material). Seen in the scare
and the catch, torch on and out. `e.floor` is set by `stalkers.js`; the wiring above is applied where it still held.
