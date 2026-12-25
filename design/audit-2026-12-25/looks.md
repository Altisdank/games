# Second look: LOOKS (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: group `looks` (35 rows)

Read at commit 7d5d167. Two commits landed while I read (d239116, d3d1a95: warmup.js, network.js, main.js:128, tests).
`src/creatures.js`, `src/shots.js`, `src/look.js`, `src/world.js`, `src/menu.js` are byte-identical at d3d1a95, and every
line number below was checked again there (tests/perf.mjs and tests/smoke.mjs numbers are from d3d1a95).

How I know things, in the words used below:
- **read**: read in the merged code.
- **copy**: `src/creatures.js` cannot be imported in plain Node (it draws its eye textures on a canvas at import,
  creatures.js:524-553) and I did not stub a canvas. I cut the geometry code out of the file's text (helpers and maw
  :20-225, hand :353-439, skull :554-571, the head and chest lines of both bodies) into a scratch module outside the repo,
  ran it with `vendor/three.module.js` and measured that. `pose()` was never run.
- **stepped**: the real `src/shots.js` stepped at 60 frames a second in plain Node, with stand-in bodies and settings handed
  in by a loader hook (the way tests/movement.mjs does it). No document, no canvas.
- **text**: `src/look.js` imports cleanly in Node; I put the patched shaders together as three.js would and checked the
  text (balance against the stock shader, no holes, the wanted lines present). Nothing was compiled: no graphics here.
- No picture was looked at. Every "look" below is unjudged.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| art-1 | BUILT | src/look.js:438; src/main.js:71-73 | Angle factor 0.63662 gives four whole repeats; the vessels no longer use the angle at all (look.js:466). Read, not pictured. |
| art-2 | BUILT | src/world.js:556, :565, :578 | Mist 0x2c3335, density 0.007 in the city; dome, oceans and falls hidden below 0.02. Hollow fog untouched. Look needs shots 09-12, 16; possible pop at the switch. |
| art-4 | BUILT | src/look.js:60, :96-109, :196; src/creatures.js:26-32 | Rim scaled by point light that reaches it, gone by 13 m; hatch weakened, not removed; own key letter. Contrast at 6 and 8 m needs a greyscale picture. |
| creature-1 | BUILT | src/creatures.js:571, :593-599, :607-614 | Eyes fixed in open sockets, no close-up special case. Copy: 90-95% of each ball in view from the front. No brow shades them; ball 0.0205. |
| creature-2 | BUILT | src/creatures.js:63-80, :121-124 | Corners welded and shared; smooth sine noise by position. Copy: skull, dome and stones closed, no open edge. flatShading was not kept. |
| creature-4 | BUILT | src/creatures.js:350-439; src/shots.js:33, :117 | One skin per finger, knuckles, cords, nails, sculpted palm, skin shader. Hooks toward the eye up to 0.59 rad a joint (FIXNOTE: 0.3-0.4). Beast's own hands unchanged. |
| lighting-2 | BUILT | src/creatures.js:63-80, :121-124 | Same fix as creature-2, measured the same. |
| perf-2 | BUILT | src/world.js:336-337, :571; tests/perf.mjs:61-63 | castShadow set once; one rule decides when the map is redrawn. Nothing else in src writes it (list below). The sighting came from an older world.js. |
| art-11 | BUILT | src/world.js:348-349, :572 | Mirror has its own envMap, metal 0.9, rough 0.06, no ink. Oceans not in the reflection (an extra). The same line also changes the crystals: see defects. |
| art-3 | PARTLY | src/look.js:234-240, :244-266, :150; src/hollow.js:27 | In: wrapped cracks, softer warped strata (landmarks keep 0.09). Missing: no material asks for the second sample (`twice`), so walls still repeat every 3.57 m. |
| art-5 | BUILT | src/look.js:452-458 | Spread 0.006, jittered by grain; fire spared by redness and brightness; 60% grey kept elsewhere. Flame colour in a chase needs a picture. |
| art-8 | BUILT | src/world.js:276-281 | Kept at wallFactor 0.03-0.12, sunk 0.45; big ones lowest with solid boxes (skiff and walker both stop). Fewer rocks, so fewer boxes, on phones. |
| art-9 | PARTLY | src/world.js:491-500, :510-516; src/main.js:558; src/story.js:307 | In: splinter shard, lantern beacons, light moved aside. Missing: the marker and distance are still drawn over the shard at any range. |
| camera-3 | BUILT | src/shots.js:83-89, :108; src/mazeRun.js:196 | Stepped: the drawn body ends exactly where the beast stands (jump 0.00 m); rip is back to 0 by 1.02 s. |
| camera-5 | PARTLY | src/shots.js:41, :70-73, :103 | Scare: one cut to the cage, face centred. Catch: face follows the view only to 0.35 rad; at pitch -1.1 it still lands at y 1.94, off screen. |
| creature-13 | BUILT | src/creatures.js:772, :476, :828 | Looks 0.4 m down, idle jaw 0.4 with a slow gape; head size left alone, as the FIXNOTE allows. |
| creature-14 | PARTLY | src/creatures.js:454, :483-490, :650-715, :794-856 | Poses for reach, fall, howl and fury are in the bodies. Nothing sets the fields, so none can be seen in play. Waits for the bridge rooms. |
| creature-3 | BUILT | src/look.js:70-95, :120-136, :196; src/creatures.js:26-39 | One skin shader for skin, gum, tooth and hand; sized by object scale, instancing handled, made at load. Look needs lit close-up pictures. |
| creature-5 | BUILT | src/creatures.js:219-222, :276-279 | Six bridging strands; they fade from 0.70 to 0.95 m, drop a drop when they snap, thicken 1.5 times when wide open. |
| creature-6 | BUILT | src/shots.js:68 | up 0.05, aim 0. Stepped: eyes at y 0.43-0.45 (16:9), 0.24 (upright phone); the shake keeps them inside by arithmetic. |
| creature-7 | BUILT | src/shots.js:19-28, :78-89 | Body held 0.6 m behind the rods along their own axis, scare only; slides home; stop() still cuts. Chest top stands 0.3 m through; neck spans 3-4.6 m. |
| creature-8 | PARTLY | src/creatures.js:156, :164-169 | In: gum ridge fitted per kind, row raised. Copy (Stare): 57 of 59 roots seated; the two outer front teeth of both kinds still hang bare. |
| creature-9 | BUILT | src/creatures.js:171-175, :186-216, :505 | One bent bone with knobs that meet the skull (copy), torn cheek sheets parented to the head, flexed in the 12 fps tick. |
| lighting-3 | BUILT | src/shots.js:119-123 | Torch to 14%, side light 13 (8 with the torch out) low on the left; torchOn untouched. Skin as creature-3. Look needs pictures. |
| lighting-5 | BUILT | src/look.js:438 | Same edit as art-1. |
| access-5 | BUILT | src/look.js:469-474; src/fear.js:82; src/main.js:618; src/comfort.js:13 | Ring starts at 0.88, flush capped 0.45; 170 cap kept; reduced motion gives a steady ring. The flash measure was not repeated. |
| art-12 | BUILT | src/look.js:330-350, :418, :466-474 | Painted branching vessels, read only while the ring shows; even flush at most 0.45 of darker blood. Stretched on upright screens. Taste needs a picture. |
| creature-10 | BUILT | src/creatures.js:266-269 | Strands are hung anew when the first anchor moves over 0.5 m in a frame; covers both ends of a shot. |
| creature-12 | BUILT | src/look.js:44-47, :130-136, :178 | Skin hatch drawn in object space times scale, line direction from the same space; world position kept for distance. |
| lighting-10 | PARTLY | src/look.js:452-458; src/playerOnFoot.js:51 | In: jittered blur, fire keeps its colour. Missing: the embers are still untextured square points. |
| lighting-11 | BUILT | src/look.js:234-240, :261, :288 | Slabs and cracks are drawn again across every edge they cross. |
| lighting-13 | CUT | src/creatures.js:37-42 | No environment strip built. Gum roughness 0.55 to 0.42 and wet patches came with the skin shader. |
| newplayer-12 | BUILT | src/world.js:542 | Limit 0.02 south of z -1140, 0.3 elsewhere. |
| perf-13 | CUT | src/creatures.js:572-719 | Nothing merged. About 60 meshes a body as before, but far more triangles now (see defects). |
| perf-14 | PARTLY | src/world.js:571, :607; src/quality.js:8-13; src/main.js:87-91 | The shared rule and `shadowEvery` exist; no quality level ever sets it, so the map is redrawn every daylight frame as before. |

Count: BUILT 26, PARTLY 7, CUT 2. Of the 26, eight are in the code and wired but only a picture can say the fault is gone:
art-2, art-4, art-5, creature-3, creature-4, lighting-3, access-5, art-12.

## defects
Worst first. id-or-new | file:line | sure % | what the player experiences | trigger | smallest fix

1. art-3 | src/hollow.js:27 (the option: src/look.js:150) | 95 | Maze walls still show the same crack cluster every 3.57 m, two or three times across one wall. Only the strata are softer. | Any corridor, torch lit. | hollow.js:27: `{ tri: { ...tri(rockT, rockT, 0.28), twice: !mobile } }`. Chosen at load; the cache key already carries it (look.js:196).
2. art-9 | src/main.js:558; src/story.js:307, :324; src/hud.js:56-70 | 95 | Walking up to the Anchor Shard, the chalk cross and "5 m" are still printed over it. | Chapter 1 on foot, within 15 m of the shard. | story.js:324: `target: this.fade || G.won || (g.key === 'city' && dist < 15) ? null : target` (`dist` is already there at :308). Hatch and skiff markers are untouched; the smoke check after the pick-up still holds.
3. camera-5 | src/shots.js:70 | 90 (stepped) | Reduced motion, caught while looking at the floor: the eyes leave the top of the picture past 0.6 rad down, the whole head past 0.8; at -1.1 the head lands at y 1.94 and he sees floor. | `settings.calm` on, pitch under about -0.6 when caught. | In `camera()`, for a calm catch pin the view as well: `if (calm && !scare) foot.pitch = camera.rotation.x = clamp(foot.pitch, -0.35, 0.35);` One step, like the scare's cut.
4. new (side effect of art-11) | src/world.js:572; vendor/three.module.js:18570 | 75 | The crystal barrier in the dark trench is lit by the daylight sky at strength 1.4: pale lumps that shine where only the lamp should light them (art.md: crystals are not emissive). My estimate: about 0.18 linear against 0.04 before. Not pictured. | Fly down to about z -800 and look at the barrier (z -842) with the headlight off it. | world.js:572: give only the mirror its own map, or add `crystalMat.envMapIntensity = 1.4 * day;` in update() (a uniform, no shader is rebuilt).
5. lighting-10 | src/playerOnFoot.js:51 | 95 | The torch's sparks are still hard little squares. | Torch lit, on foot. | A small round alpha canvas texture as `map` on that PointsMaterial, made in createTorch at load.
6. new (seam with the sound wiring) | src/mazeRun.js:193; the cut: src/shots.js:41, :103 | 80 | Reduced motion: the snap and the rattle of the first scare come from hard right, while the picture has just cut to face the cage. | `settings.calm` on, first scare at (8,8). | mazeRun.js:193: `cry(0);` for everyone. design/scares.md:37 still says "no turn".
7. perf-14 | src/world.js:571, :607; src/main.js:87-91 | 95 | Nothing wrong on screen; a slow machine gets no relief, the shadow map is drawn every daylight frame at every level. | Any drive on a slow machine. | main.js:88: `world.shadowEvery = q.samples ? 1 : 2;` (or a field per level in ladder()).
8. creature-8 | src/creatures.js:168 | 85 (copy) | The two outer front upper teeth of both beasts hang with flat cut roots about a centimetre in front of the gum, at the tip of the snout that comes nearest the eye. | Sniff, scare and catch. | z = `len * (0.985 - 0.008 * (i - 2) ** 2)`. On the copy all five root middles then sit in the gum, both kinds.
9. new | src/shots.js:70-76 | 70 (geometry only) | Reduced motion: caught while facing a wall nearer than about 1.2 m, the head is put along the view and its back is inside the stone; under 0.67 m the Stare's eyes are too. A snout comes out of the wall. | `settings.calm` on, a wall close in front (hiding, a niche). | Start the calm catch from the beast's direction with one cut, as the scare does (shots.js:41 `yaw: there`, `cut: this.calm`). Needs a picture first.
10. new | src/creatures.js:593, :742, :154-178; src/look.js:74-95 | 60 that a weak machine drops frames; counts are from the copy | Each beast is far heavier than before: Stare head 21.6 thousand triangles (about 27 thousand with chest and spine, limbs on top), Listener head 19.3 thousand, the hand 14 thousand. Skin within about 3 m costs some 15 noise lookups a pixel, and the step-down is held during close-ups. | Galleries with two or three within 26 m; a face filling the screen. | Measure on a weak card first (tests/perf.mjs, maze rows). If needed: skull detail 19 to 12, dome 17 to 11.
11. new | src/creatures.js:784 | 85 | During a scan the Listener shows through walls without its ear fans (the old scan drew them). | Scan in the maze, a Listener behind a wall. | A see-through twin for the fan as the skin has, or accept.
12. art-2 | src/world.js:578 | 55 | Flying down the trench the strip of sky jumps in one frame from near black to the mist colour, about 20 to 30 levels of 255. | Skiff passing about z -718, and on the way up. | Needs a film. If seen: fade the dome to the fog colour, not to black, before hiding it.
13. creature-7 | src/shots.js:80 | 60 | In the scare the top of the chest and the shoulder hump stand 0.31 m through the rods (copy: they reach 0.91 m ahead of the middle, which is held 0.6 m back). Its ordinary stand at the bars is 0.4 m back (stalkers.js:302), so this is not new, and the head hides most of it. | First scare. | `tall ? 0.95 : 1.0` at shots.js:80 if a picture shows rods through the chest.
14. new, art | src/menu.js:148-161 | 90 | The start screen still paints the old Stare: a plate face on a pole with one eye. | Start screen. | Repaint as a long skull with two eyes, or leave.
15. other group's file, seen at the seam | src/main.js:285; src/mazeRun.js:316 | 80 | A `fell` message from a friend kills any beast by id, caged ones and sleepers included, though no bridge room exists. No honest game sends it today (`maze.onFell` is never called). | A bent client in co-op. | friendFell: return unless that beast can fall.
16. leftovers, no effect in play | 95 | - | - |
   - src/main.js:129-132 builds warm-up variants from `creatures.BODY_MATS`, which is no longer exported: always empty. The see-through shaders are now warmed by hidden spare meshes (creatures.js:53).
   - src/mazeRun.js:81-82 hands `settings.calm` to CloseShot and Fear, and :144 tries to assign `calm`: neither takes it now (shots.js:36 and fear.js:105 read the setting live).
   - maw()'s `skin` argument (creatures.js:147, :224) and `ctx.xray` (stalkers.js:397) are never read.
   - src/menu.js:49 `void 0`, :193 `inPoly()` never called; src/world.js:156 a cloud term multiplied by 0.0 (older than this build).
   - Comments that no longer fit: look.js:20 says the Hollow's ink is 7 (main.js:609 sets 3); world.js:570 says a quality level sets `shadowEvery` (none does).
   - creatures.js no longer imports in plain Node (:524-553); look.js guards its one canvas (:418). The Node tests replace the whole module, so nothing breaks; a guard would let the bodies be measured again.

## wiring
No list was given, and LOOKS wrote none. Lines its work needed in other packages' files, against the merged code:
| line needed | state | where | note |
|---|---|---|---|
| wall material asks for the second sample | MISSING | src/hollow.js:27 | defect 1 |
| ember texture | MISSING | src/playerOnFoot.js:51 | defect 5 |
| marker hidden near the shard | MISSING | src/story.js:324 or src/main.js:558 | defect 2 |
| a quality level sets `world.shadowEvery` | MISSING | src/main.js:87-91 | defect 7 |
| scare sound straight ahead with reduced motion too | MISSING | src/mazeRun.js:193 | defect 6 |
| something sets e.reach, e.fall, e.howl, e.fury | MISSING by plan | src/stalkers.js | bridge rooms |
| warm-up of the scan's look | SUPERSEDED | src/creatures.js:53 replaces src/main.js:129-132 | dead lines left in main.js |

## not checked
- **Every look.** A picture settles: scare (maze-shots group `fear`: 07a, 07, 07b, 08), catch (`catch`: 11, 12, both kinds), dark (13), each also with `REDUCE=1`; outdoors shots 08 (mirror), 09 and 10 (trench mist and the crystal barrier), 11, 12, 14, 16 (city, shard, marker), 22 and 23 (boulders); 20b and 20c (torch colour, pulse and veins); a wall at cell 8,25 (repeat).
- **A real graphics driver.** The skin and soot shaders were only checked as text. Three things software rendering forgives: `smoothstep` with the edges the wrong way round (look.js:80 is new; older ones in the sky and strata), which the GLSL rules leave undefined; derivatives inside `if (near > 0.0)` (look.js:81-92), which D3D flattens with a warning; and the size of the skin fragment (88 thousand characters), which is build time behind the start screen. `near` and `far` are used as names: legal in GLSL, renamed by ANGLE. No reserved word and no bare integer in a float place was found.
- **Frame cost** of the new bodies and skin on a weak card or a phone (defect 10).
- **pose() with the four fields set**: read only, never run. In the browser console: `e = __aetheris.story.maze.stalkers.list[4]; e.fury = 1` and so on, next to a Listener and a Stare.
- **The flash measure** for the new ring (access-5): the frame comparison the review used.
- **Whether the scan builds a shader in play** now that the variants list is empty: the `scan in the maze` stage of tests/shaders.mjs settles it (your run).
- **Sound pan** in the reduced-motion scare: ears.
- **Real poses for the eyes**: I measured head space only. From below by 30 degrees the far eye is hidden and the near one half hidden; the idle head looks 17 degrees down, so that view should not arise beyond 2 m, but I did not run it.

## asked for in the prompt

**Half-finished code.** No function in creatures.js, shots.js, look.js or world.js is defined and never called, and I found no commented-out block or debug line. What is half-done is at the edges: the `twice` sample nobody asks for, `shadowEvery` nobody sets, the four pose fields nobody sets, the embers, the marker, and the dead lines in defect 16. Two versions of one part: the grabbing hand (five bony fingers, one skin each, creatures.js:354-439) against the beast's own hands (four two-piece fingers with cone tips, creatures.js:126-132, :632): they do not match in count, build or colour.

**Geometry faults (copy).**
- Torn corners: gone. Skull 4002 corners and 8000 triangles, dome 3242 and 6480, stones 92 and 180: all indexed, no two corners in one place, no edge with only one triangle. On limbs the 46 doubled seam and cap corners still coincide after the push.
- Eyes buried: gone. Straight ahead 95% and 90% of the two balls, iris 100%, halo middle in view. At eye level, to the eye's own side 94-100% out to 80 degrees; across the nose 79% at 20 degrees, 45% at 40, 5% at 60. The ball's front stands 2 to 4 cm proud of the bone right above it and its back is 3 cm clear of the socket floor (head units, drawn 1.25 times): a ball in an open cup, not a deep-set eye.
- Teeth outside the snout: mostly gone. Stare: 39 roots wholly inside gum, palate or bone, 18 mostly, 2 bare (x ±0.032, z 0.611; root middle 11 mm from the gum, root half-width 8-9 mm). Listener: the same two front corners (x ±0.039); five second-row teeth sit flush with the palate, which is fine. About two thirds of the gum ridge shows below the bone.
- Jaw as two planks: gone. One bent tube hinge to hinge. Hinge knob radius 0.039 (Stare) and 0.047 (Listener); nearest skull surface 0.038 to 0.015 and 0.049 to 0.031 as the jaw opens from 0.3 to 1.22 rad, so the knob meets the head. Cheek sheets face the right way on all four sides.
- Hand as tubes: gone. Each finger is one skin of 34 rings by 12 sides with a closed tip; palm closed, 5780 triangles; forearm 1804. At full clench a finger's tip is 0.10-0.18 m toward the viewer from its root (0.05-0.07 at rest).

**The four pose fields** (read, not run). Who sets them today: nobody. In src they are only read (creatures.js:454, :650, :794); `Stalkers.reset` does not clear them (stalkers.js:51-54); the bridge section of tests/smoke.mjs reads `e.fury` but skips while the grid has no drop.
| field | range | what it does to the body |
|---|---|---|
| `e.reach` | 0..1 | Both kinds: head and neck stretch out and down over an edge (:483-486). Listener: one front arm gropes 2.5 m ahead and down to -0.6 m (:804-807); body 0.3 m forward, 0.12 m down, nose down 0.24 rad (:842); jaw wider (:829). Above 0.3 its drops fall for ever (:833). |
| `e.fall` | seconds since it stepped off, above 0 = falling | Listener only, the Stare ignores it. Limbs claw at the edge for 0.6 s, then flail (:795-802); jaw fixed 1.25 (:829); neck whips (:832); saliva hidden (:834); body slides 0.5 m forward, tips, then tumbles 1.5 rad a second (:843). It does not lower the body: the caller must move e.pos.y. |
| `e.howl` | 0..1 | Both: head thrown back and up (:487-490). Stare: jaw to 1.25, chest heaves, leans back 0.32 rad, arms flung wide with fingers spread (:662, :669-670, :709-715). Listener: jaw to 1.3, rises and tilts 0.3 rad, fans spread (:829, :842, :845). |
| `e.fury` | 0..1 | Both: twitches up to 4.5 times as often (:459), the jaw never closes (:442), faster and deeper breath, wetter. Stare: iris and halo go amber to red, per body, and the body jitters (:652-656, :686). Listener: shudders, fans pinned back above 0.5 (:839, :845). |
Traps for whoever drives them: the values are blend weights with no clamp, above 1 they overshoot; the Listener's front feet are planted 1.45 m ahead of its middle at floor height (:774, :808), so at an edge it must stop about 1.8 m short or a foot stands on air; a stepping foot is still given world height 0.02 (:815).

**Shaders.** Text of all six patch cases holds together and each has its own cache key (`lookIS`, `lookS`, `lookISR`, `lookTIS`, `lookTIS2`, `lookIK`). The skin block uses `pointLights` only under `#if NUM_POINT_LIGHTS > 0`, a constant loop bound, and three's own `getDistanceAttenuation`. Nothing in src writes `material.needsUpdate` or `defines`. In play only uniforms, `material.visible` (sky, oceans, falls: world.js:578), `object.material` swaps between materials made at load (creatures.js:57) and `map` swaps between two textures (stones.js:133) change. `mirror` and `crystalMat` get `envMap` in the first update, before the first draw (world.js:572), and it is the scene's own environment, so no new program either way. Risks left for a real card are under "not checked".

**perf-2: every place that touches castShadow, shadowMap or a light's visible.**
- `castShadow` on a light: src/world.js:336 only, at load. The old per-frame line `sun.castShadow = day > 0.05` (world.js:551) is still in the trees of the core, ai and maze merges (63aba4a, 2e2a73b, 0e5d2fe) and went with the looks merge (ee274f7). That is what the maze builder saw in its own worktree.
- `castShadow` on meshes, all at build time: world.js:120, :287, :296, :302, :310, :361, :377, :427, :457, :507; vehicle.js:55, :68, :70; remotePlayers.js:25 (a friend's figure, when he joins); warmup.js:32 (its own throw-away boxes).
- `shadowMap`: main.js:42-43, once.
- `shadow.*`: world.js:337-340 at load; world.js:571 `needsUpdate` each frame (a flag three reads at vendor/three.module.js:9015, no shader); warmup.js:67 during warm-up.
- A light's `visible`: only warmup.js:66 and :77, and :66 leaves lights as they were. It runs behind the start screen, or at the start click if the player is early (main.js:160).
- Parents of lights whose `visible` flips: none. Torch and dim light hang on the camera (playerOnFoot.js:101, :103), not on the hands rig (:100, :113, :121). The headlight hangs on the skiff group (vehicle.js:122), not on the cockpit (main.js:503, :509). The shard's light is under the relic group (world.js:516). Hollow, hatch and finale groups (story.js:144, :152, :272) hold no light.
- So: none can change in play. Six lights all the way: one hemisphere, one sun, three points, one spot.

**Reduced motion.** Scare: yes, the beast is on screen. One cut turns the view to the cage and level (shots.js:41, :103); stepped, the head sits at (0.00, 0.06) and the eyes at (±0.08, 0.30) for the whole shot, the hand shows from 0.16 to 0.92 s, the body stays 0.6 m behind the rods on a neck 4.6 m long (2.0 m is its ordinary reach; hidden behind the head from where he stands), and the shot ends in a cut of 0.46 m. Catch: yes while he looks within about 0.6 rad of level (eyes at y 0.43 from pitch 0 to -0.35, 0.98 at -0.6); no beyond that (head middle 1.03 at -0.8, 1.94 at -1.1, 4.19 at -1.45; looking up 0.8 is fine). See defects 3, 6 and 9.
