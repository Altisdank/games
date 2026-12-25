# Report: art:maze

## built
New file `src/dressing.js`; `src/hollow.js` changed; new picture script `tests/art-shots.mjs`. The owner's concept picture of the corridor came in during the work and was taken as the target.

WALLS, FLOOR, ROOF (the Hollow's materials, `makeMaterials`)
- The walls are cast panels of the old city, two metres by one, with joints, tie holes, rust runs, pores, hairline cracks and patches where the skin has broken off (`castTexture`). The side walls of the first hall stay the cave's rock.
- The second, stretched texture sample is off: it made the thick black veins and the coarse specks.
- Wall vertices carry colour: damp patches, runs from the roof, soot under it, and the mark the water left. It is dark and green below a pale crust line. Each part has its own water height (`PARTS[].tide`), so nothing large repeats every few metres.
- Stone colours are cooler (slate), so the torch gives grey-brown and not orange, and unlit stone is night slate with the torch out.
- Floor: poured slabs two metres square with chipped joints and more standing water (`slabTexture`). Roof: the cast texture, dark.
- Walls are one mesh for each part and kind, as before in number (10 against 8).

WHAT HANGS IN THE MAZE (`dressMaze`, seeded from the grid, the same for every player)
- Steel ribs with girders and gussets at the cell edges of corridors. Steel angles on outer corners, striped yellow and dark in the switch hall and at the last door.
- Cable bundles on hooks, some torn and hanging. Pipes with flanges, brackets, bends into wall or roof, broken ends, hand wheels. A thick verdigris pipe at hip height with green stains under it. Two thick pipes under the roof. Cable trays.
- At eye height: riveted plates with stencilled section numbers or a water warning, junction boxes on conduits, wall terminals with a cracked dark screen, round hatches, louvres. Rubble along the wall feet.
- Paint is one sheet of stencil letters, stripes, stains and screen cracks (`signTexture`), used as alpha, coloured by vertex.
- Seven bulkhead doorways replace the timber frames: steel wall, opening with rounded upper corners, rim, rivets, yellow bars on both posts, number over it (A-01 to X-07), two dead signal lamps, cables looping across, a striped band on the floor. The lamp hangs in the opening as a dish on chains (flame at 2.95 m, before 4.1 m).
- Bridge rooms: planks with their own tones, beams, thin dark hangers, steel posts with lashings, stays and floor plates, a tin under each lamp. The pit lip is flush with the edge you step off; the top half metre is the old floor in section; reinforcing bars, broken girder ends and cable ends stick out. The island is clad in rock.
- Checkpoints: a steel cover and three tallow lamps in tins instead of a flagstone and bone candles. Ring and flames are unchanged.
- One thing to name in each part: the stopped clock, the fan, the switchboard, the hook, the tanks, the vault door, the lift, the hanging boots.
- Dust: 56 small lit triangles round the eye, drifting toward the way out. One draw call.
- Parts further than 46 m in thick fog are hidden. Walls are never hidden: a far flame would shine through.

MOVED OUT OF `hollow.js` INTO MERGED MESHES: gate frames, bridge boards and ropes, checkpoint plates and candles, clock, boots, chair. Bones go from 40 to 14.

## dropped
- Grime on the old instanced rubble, cairns and bones: each would need a new shader. The planks, posts and the new rubble have vertex colours through the one new dressing shader.
- Stencils painted straight on the cast walls: a flat decal floats over the uneven wall. Numbers sit on plates, cabinets, bulkheads and tanks.
- An air duct was built and taken out again: the concept picture shows pipes under the roof.
- No thinner dressing for phones.

## checked
- `node tests/art-shots.mjs --check`: 0 problems, "the walking room is clear" (nothing below 2.2 m further than 0.45 m from a wall, nothing in cages, niches or at stones, eight things to name). It caught one real fault on the way (a stripe decal 2.6 m wide across a doorway). 76 thousand triangles hung in all.
- `node tests/bridge.mjs`: "the bridge rooms hold".
- `node tests/rules.mjs`: 78 ok, 23 fail. `node tests/movement.mjs`: 48 ok, 3 fail. Both the same as before my change (the known row faults).
- `node --check` on the three files.
- `tests/shaders.mjs` before: 74 shaders built at the start, all ok. After: 76 built, "No shader is built during play", the same lights all the way (Point 3, Hemisphere 1, Directional 1, Spot 1), no page errors.
- `SOLO=1 tests/perf.mjs`, maze: before 115 draw calls and 93 thousand triangles, after 127 and 122 thousand.
- `tests/art-shots.mjs`, 39 views: the most in one view before 192 draw calls and 146 thousand triangles, after 154 and 189 thousand.
- Smoke sections maze (9 checks) and stones (4 checks): all passed. Section bridge (5 checks): all passed.
- Pictures looked at, lit and dark: corridor, cage, galleries, bulkheads, fan, switchboard, tanks, bridge head, hook, lift.

## notVerified
- Nothing was seen on a real graphics card. Software rendering only.
- The last small changes (unused code removed) ran only the Node tests, not the browser.
- The lift is plain from close by. The tanks are a flat green. Dust motes may be too faint or too strong on a real screen.
- The standing water on the floor has a hard edge.
- Whether the lower lamp in the doorways reads as well from far as the old one at 4.1 m.
- Phones: more triangles than before, not measured.

## wiring
None is needed. Offered:
1) `src/look.js`: export `noise2`, `fbmTile` and `tex`, so `src/dressing.js` can drop its own `tileNoise` and `canvasTexture`.
2) Any test may call `story.hollow.dress.check()` after setting `globalThis.auditDressing = true` before the maze is built; it returns a list of faults (empty when clear).
3) `tests/maze-shots.mjs` and smoke pictures need no change.

## round 2 (after the lead's look, on top of the merge of the reviewed bridge rooms)
Merged `aetheris-source` (the last gate is now 8,46). Nothing hung was in the way: `--check`, `tests/bridge.mjs`, `tests/rules.mjs` ("all rules hold") and `tests/movement.mjs` ("all good") pass.
- Floor: the water is nearly black, lies along the joints and cracks and in a few low places, about a fifth of the floor at first, a third in the second galleries, nearly none toward the way out (three floor materials, one shader). Slabs have cracks, chipped corners and their own tones.
- Why no highlight showed: the wet path in `patchLook` was reached, but the torch is beside the eye, so a mirror's highlight lies under the feet and never in view. `glint()` in `hollow.js` adds a warm streak ahead in the water, broken by ripples, scaled by the point lights that reach it: nothing with the torch out. It replaces the floor's shader with one variant.
- Pipes: rust brown first, verdigris in patches, darker underneath, wide dark collars with two rings.
- Stripes: a pale greenish yellow, which reads yellow under the torch.
- Daylight on the floor of the last chamber: a wash with no edge instead of a slab. It may now be too faint.
- Lift and tanks: darker; tanks are rust with verdigris and riveted bands.
- Walls: the canvas no longer has anything that marks one panel out. Cracks, stains and runs are decals, each placed once.
- Dust motes fade out within 1.4 m of the eye: close ones showed as small triangles.
- The concept view is now from 8,47 looking back at the bulkhead of the last door, the only straight corridor toward a gate.

Checked in round 2: `tests/shaders.mjs`: 77 built at the start (74 before any of this), "No shader is built during play", the same lights, no page errors. `SOLO=1 tests/perf.mjs` maze: 129 draw calls, 131 thousand triangles. `tests/art-shots.mjs`: the most in one view 154 draw calls, 197 thousand triangles. Smoke maze (9), stones (4), bridge (5): 0 problems.
Not verified: the streak in the water and the daylight wash on a real graphics card; the last dust change has two pictures only.

## round 3 (after the first-time player's critic)
All four mended, in `src/dressing.js`, `src/hollow.js` and `tests/art-shots.mjs`. `src/maze.js` is untouched: same grid, checkpoints and saved runs.

THE SECOND BRIDGE ROOM
- What pulled you into the pit: the lamp of door K-06 straight across, the pale daylight behind it, and the end of a broken girder at the edge that looked like a first plank. The lamp now hangs inside the door by the west wall and is seen from the last stretch of planks on. A torn tarpaulin (first a stuck roller shutter) hangs in that doorway and hides the daylight from the far side. The checkpoint's three candles there stand behind the jambs. The girder before the door is gone.
- What shows the way: a signpost with an arrow and a lamp at the edge before the door, a worn arrow on the floor, two posts with lamps and a pale rope to the first planks, a lamp on both posts of the bridge head, pale rope along both edges of the planks, one lamp halfway to the first bend, a post with arrow and lamp at each bend, a lamp where the planks leave the island.
- The lamps after the first bend have a bent tin screen toward the door, so none of them calls from across the pit.
- They are flames in the one existing draw call. No light was added.
- The first bridge room was looked at the same way: door, planks and far lamp lie on one line. Left as it was.

HANDPRINTS
- From checkpoint 8,35 on, every checkpoint has pairs of prints on the floor from three metres ahead, and dry ones on the walls beside the way. Also on the wall inside the last door and door K-06. A hand with a broad palm and spread fingers; the old faint ones remain.

TANKS AND LIFT
- Tanks: the wavy outline was the uneven wall cutting through the tank's sides. Now courses of riveted plate with hoops, upright angle irons that cover the joint with the wall, a bolted manhole, gauge glass, dial, footing and a feed pipe. Less orange, rust in smaller patches.
- Lift: riveted plate to the chest, bars above, corner irons, a folding gate stuck half shut, header plate K-2, crosshead with its wheel, and the two rails it ran on.

THE WALL WITH THE REPEATED CRACKS
- The side walls of the first hall (rows 0 to 5) used the cave's rock canvas, which has the cracks painted in. They now use the cast panels like the other walls. Nothing hangs on them.

Checked:
- `node tests/art-shots.mjs --check`: 0 problems, "the walking room is clear, and the way is shown". New in it: straight lines through the real meshes test that no flame across the pit is within 12 degrees of straight ahead at the door, that a lamp shows the way at the door, the bridge head, both bends, the island and the far bank, and that handprints are in view at 8,35, 4,44, 12,44, 8,45, 8,47 and 8,58. On the code before this round the flame test and four of the lamp tests fail (its handprint lines fail there too, but only because the old mesh has no name to find it by).
- `node tests/run.mjs rules movement bridgerules bodies world`: 314 checks, 0 failed.
- `JOBS=1 node tests/run.mjs shaders maze stones bridge`: 69 checks, 0 failed. No shader built during play, the same lights all the way.
- Pictures looked at, lit: the door, the bank, both bends, the island, the far bank, the six handprint places, tanks, lift, the first hall, the first bridge room, and the Stare before the hall wall. With the torch out: the door, the bank, both bends, the lift.
- Triangles hung in the maze: 97 thousand before, 114 thousand after. The heaviest view tried (beside the lift): 261 to 289 thousand triangles, 144 to 145 draw calls.

Not verified:
- Nothing was seen on a real graphics card or a phone, and no new player has tried the room.
- After the second look: a Stare's head went through the steel shutter in K-06 (measured: 3.2 to 3.3 m against 2.24 m). A torn tarpaulin hangs there instead, which a head may push through.
- The posts, ropes and signs stop nobody: you can walk through them, as with the older bridge posts.
- The floor arrow is weak where the water lies. The signpost carries the message.

Wiring: none.
