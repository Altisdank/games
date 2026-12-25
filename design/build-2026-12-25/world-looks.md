# Report: world looks (the drowned city on foot, the fissure, the shard, the glass)

Files: `src/world.js`, `src/look.js`, `tests/world.mjs`; new `src/city.js`, `tests/city.mjs`. `src/warmup.js` is unchanged: nothing new
casts a shadow. "Seen" means looked at in a still picture, 1280x720, software rendering. No motion was watched, no sound added.

## built
THE STREET (`src/city.js`)
- The floor is painted in the terrain's own shader, inside the cavern only: flagstones, a road of setts with tram rails, kerbs and worn
  lines, cracks (more of them toward the fissure), rippled silt. No extra draw call. The canyon, the sky and the flats get no new paint.
- The road runs to where the hidden bridge is and then bends to the pillar. A player who walks straight at the marker takes another
  line, up to 14 m beside it. Both lines are kept free.
- Beside them: street lamps 3.5 m high with a hanging lantern (six burning, two toppled; they replace the candles), two trams, house
  fronts with doors and windows, two ships' skeletons, two wrecked skiffs, handcarts, a bench, broken columns, tilted slabs, silt, a
  broken gate before the shrine, doors of a man's height at the feet of the towers, rubble.
- Solid things have boxes that follow them where they stand askew. Rubble is kept low enough to step over.
- The ribs of a ship are solid as one hull: you cannot walk in between them.

THE THING IN THE TRAM (`buildDread` in `src/city.js`)
- Past the fissure, between the two lines, a pale long-fingered hand hangs over the sill of a tram. At 10 to 11 m the fingers let go and
  it is drawn in over the sill and down, about 1.3 s in all. Once in a run. It touches no rule of the game and has no light.
- It is the sculpted hand from `creatures.js`, baked in five positions at load, one drawn at a time.
- Reduced motion: it stands still and is then gone.
- It stood first in the tram before the fissure. The natural walk never set it off there, and the skiff's lamp showed it from the start.

THE FISSURE
- Pale broken slabs over darker masonry along both edges, stumps of a railing, and the gap itself painted dark. Seen from ten metres.
- The drawn ground (corners 4 m apart) and the ground you stand on did not agree at the edge. The slabs now end where the floor gives way.

THE SHARD
- The foot of the beam thins out for an eye nearer than 48 m and is gone at 16 m; from afar it still reaches the ground.
- The shard is cut stone with points at both ends, breaks inside it, and pale daylight caught in them against the orange torch.

THE GLASS
- New option `glass` in `patchLook`: clear where you look straight in, denser at the edges, planes and flaws inside. What it gives back of
  a lamp is capped, so the headlight shows facets and no white disc. Seen by day and in the trench.

## dropped
- Ribs you can walk between: the gaps are too narrow for the player's radius to feel right.
- A sound for the hand: the audio files are not mine. See `wiring`.

## checked
- `node tests/world.mjs`: 28 checks, all ok (5 old, 23 new from `tests/city.mjs`, which it runs last): both lines, the run-up, the landing
  and the bridge are free a metre to either side; beacons can be reached; the tram stops you; the lip follows the edge; no new light or
  shadow caster; the hand goes once on both lines at a walk and at a run, waits while your back is turned, does not come back, does not
  move with reduced motion. The same checks also passed once on the phone version of the world.
- `JOBS=1 node tests/run.mjs rules movement bridgerules bodies world shaders drive trench fissure relic climb swing`: 12 tests, 416 checks,
  0 failed. `shaders`: 79 built behind the start screen, 0 in play, the same lights all the way.
- The street is 12 draw calls at most, hand and lantern flames included. On foot in the city 39 to 47 calls were counted in all.
- Pictures of the critic's views were taken again and looked at: on foot, the fissure, the city, the shard, the canyon glass, the trench.

## notVerified
- Speed on a real graphics card or a phone. The floor and the glass do more work per pixel than before; not measured.
- How the hand reads in motion: only stills were seen. On the straight line the player's own flame can cover part of it.
- Load time: more geometry is built at load; not measured.

## wiring
None needed. If the audio builder wants a sound for the hand: `world.city.dread.state` goes from `'waiting'` to `'drawn'` when it starts.
