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
