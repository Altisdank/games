# Orbit Bloom art bible

Owner: art director. Applies to every picture in the game. Code reads the specs below; art follows the look.
Goal: move from flat canvas vectors to pre-rendered, lit 2D art made in Blender, with canvas used for light,
glow, particles and UI only.

## 1. The look in one line

"Lit storybook miniatures": soft-shaded 3D shapes with chunky, toy-like proportions, painted textures,
rendered to 2D. Warm fire from below against a cool violet night. Nothing photoreal, nothing flat.

## 2. Light

- **Key light, everywhere outside: upper left** (sun hidden off-screen), cool white `#dfe6ff`, soft shadows.
- **Fire bounce, outside: from below**, orange `#ff7a2e`, strength grows as the fire gets closer
  (canvas does this live as a gradient overlay; baked art only gets a weak warm lower rim).
- **Inside the bar station**: one warm pendant lamp straight above the counter (`#ffcf86`, the main light),
  cool blue window light from the porthole on the right (`#7fb6ff`), pink neon rim from the left (`#ff6fb1`).
- **Lighting never rotates with a sprite.** Anything that spins (worlds, station, astronaut in orbit) is
  rendered with soft frontal light only. Direction comes from a separate, fixed shading overlay or from canvas.
- Ambient occlusion on, contact shadows under everything that stands or sits.

## 3. Materials

- Principled BSDF, roughness 0.5 to 0.8, no mirror shine except visor, glass and brass.
- Hand-painted or noise-driven colour variation on every large surface (wear, dust, grime). No flat fills.
- Bevel every hard edge (Bevel modifier, 2 to 3 segments) so edges catch the light.
- Station interior: scuffed gunmetal panels, brass trims, worn dark-wood counter top, padded leather stools.
- Worlds: matte soil and moss, waxy petals, soft subsurface on leaves.

## 4. Outline

- **Characters (astronaut, Grumbo Vex): yes**, inverted-hull outline about 2 px at display size, coloured
  as the darkest tone of that part (dark teal on skin, dark slate on suit). Never pure black.
- **Environments, worlds, station, backgrounds: no outline.** They separate by value and light.

## 5. Palette (render with View Transform "Standard" so these survive)

| Use | Colours |
|-----|---------|
| Night sky | `#120f22` `#1b1630` `#2a2148` `#3d2f5c` |
| Fire, danger only | `#ff4d1f` `#ff8a2a` `#ffd36b` |
| Blooms, life | `#2f8f57` `#3fbf6a` `#9be57a` petals `#f6e7c8` |
| Dormant worlds | `#4a4560` `#6a6386` seam light `#8fd3c7` |
| Astronaut | suit `#f2efe8` shade `#b9bccb` stripe `#ff8a2a` visor `#2f6f7a`→`#e8c46a` |
| Station metal | `#1f2336` `#2b3045` `#3c4360` brass `#c89b4a` |
| Bar wood, leather | `#4a2c20` `#6b4430` `#8a2f3a` |
| Grumbo Vex | skin `#4f8475` `#6fa695` belly `#c9a56a` dark `#22403a` apron `#3a2f2a` |
| Neon | pink `#ff6fb1` teal `#8fd3c7` |
| Collectibles | gold `#ffd36b` |

Rules: orange and red only mean fire or danger. Gold only means "pick me up". Teal is UI and seam light.

## 6. Shapes and depth

- Big, soft, heavy shapes. Bottom-heavy silhouettes feel solid. Avoid thin spindly details below 3 px.
- Characters: big hands, big boots, big head-to-body ratio (astronaut 1:2.2).
- Depth layers back to front: sky gradient, nebula, far debris, play layer, near particles, fire, UI.
  Far layers are darker, cooler, lower contrast and slightly blurred. Near layers are sharper and warmer.

## 7. Readability rules

1. The astronaut is the brightest, highest-contrast thing in the play area. Nothing else may be whiter.
2. Background layers stay below 35% value and low contrast; they must never compete with worlds.
3. Silhouette test: every gameplay sprite must read in solid black at 48 px height.
4. A world's state reads from colour alone: dormant = cool grey-violet, bloomed = green and cream, crumbling = cracks plus orange.
5. Text never sits on top of the keeper's face or the astronaut. Speech bubbles point at the speaker.
6. UI text contrast at least 4.5:1.

## 8. Technical rules

- Runtime folder: `orbit-bloom/art/`. Blender files and big PNG masters stay outside this public repo
  (in the Orbit Bloom source folder); only final WebP files ship.
- WebP, quality 80, alpha quality 90 (`cwebp -q 80 -alpha_q 90`). Sheets max 2048 px per side.
- Total new art budget: 2 MB. Every file has a size cap below; the art pass fails if the sum goes over.
- Render at 2x the logical size (logical canvas is 480 px wide). Code pre-scales each image once per resize
  into an offscreen canvas at the current pixel ratio and then draws it 1:1. No `shadowBlur` or `filter`
  on sprites per frame. Glow uses cached sprites with `lighter` blending.
- Every sheet has a JSON beside it: frame name, x, y, w, h, pivot x, pivot y (pivot in pixels).
- New files must be added to the cache list in `sw.js` (programmer).
- Blender: orthographic camera, Eevee, 64 samples, Film transparent for alpha layers, Standard view transform.
  The 4 GB card is enough at these sizes; render one layer at a time.
- Original art only. CC0 textures allowed; note the source in `orbit-bloom/art/CREDITS.md`.

## 9. Asset specs, in priority order

Logical units = canvas units (480 wide). Sizes in pixels are the WebP size.

### P1. Station interior (the bar)

The room is anchored on the **counter top line** (`counterTop` in `drawBar`). Everything is drawn relative to it,
so the short-screen layout moves the art up without a second version.

| Layer (back to front) | File | Pixels | Alpha | Cap | Notes |
|---|---|---|---|---|---|
| 0 Window view | `bar_window_view.webp` | 512x512 | no | 45 KB | Burning Earth curve, stars, a passing bloom vine. Code drifts it slowly for parallax |
| 1 Room | `bar_room.webp` | 1440x1024 | yes (window hole only) | 260 KB | Wall, ceiling pipes, big porthole (diameter 300 px) on the right, bottle shelf with lit bottles, back-bar mirror, floor in perspective. Covers 720x512 logical: 120 extra each side for landscape. Counter top line at y = 640 px. Top and bottom edges fade to `#120f22` so code can fill beyond them |
| 2 Lamp cone | canvas | | | | Warm radial cone from the pendant, `lighter`, subtle dust motes |
| 3 Grumbo Vex | `keeper.webp` (see P2) | | | | Stands behind the counter |
| 4 Counter front | `bar_counter.webp` | 1440x320 | yes | 90 KB | Wood top with glass rings and scratches, brass rail, riveted front with a dim pink neon strip, two stools. Top edge at y = 24 px |
| 5 Neon sign | `bar_neon.webp` | 512x256 | yes | 25 KB | 2 frames side by side, on and off: a cocktail glass with a small planet as the olive. No words in images |
| 6 Astronaut | `astro_bar.webp` (see P3) | | | | On the floor, in front of the counter |
| 7 Floor shade | canvas | | | | Darkens the lower half to `#120f22` so upgrade cards sit on a calm base |

Composition: the keeper is the centre of the upper half and fills at least 45% of the width on phones.
The porthole sits upper right, the neon upper left. The floor keeps no grid lines.

### P2. Grumbo Vex, the gruff keeper (redesign)

Character: a heavy, broad-shouldered alien barkeep who has heard every excuse. Barrel chest, no neck, small
head sunk between big shoulders, three heavy-lidded eyes, one chipped lower tusk, thick forearms. A dented
brass cap, a stained leather apron with the station patch, a mechanical right forearm he wipes glasses with.
Pose: leaning forward on the counter with his left fist planted, shoulders up, head low, looking down at the
player. Gruff, not cute: no smile in the base pose. Not a slug or blob: he has a clear torso, shoulders and arms.

Sheet `keeper.webp`, 1024x1024, alpha, cap 230 KB, plus `keeper.json`.

| Frame group | Frames | Size | Pivot |
|---|---|---|---|
| `body` | 1 | 600x560 | bottom centre on the counter line. Torso, head without eyes, mouth and right arm, left arm planted |
| `eyes_open` | 1 | 200x80 | eye centre line |
| `lids` | `half`, `closed` | 200x80 each | same as eyes. Blink each eye with a 40 ms stagger, every 3 to 6 s |
| `brows` | `flat`, `scowl`, `raised` | 220x60 each | above the eyes. `raised` when he recommends something |
| `mouth` | `shut`, `grumble`, `open`, `smirk` | 180x110 each | jaw hinge. Cycle `grumble`/`open` while the speech text types out |
| `arm_r` | `wipe1` to `wipe4`, `point` | 260x300 each | shoulder joint. Wipe loop at 6 fps when idle, `point` at a recommended card |

Code motion: breathing scales the body 1.0 to 1.012 vertically, the head layers ride on it. On a purchase:
a 120 ms downward nod of all head layers and `smirk`.

### P3. Astronaut pose frames

Keep the identity (white suit, orange stripe, teal-gold visor) but add volume: chunky boots, gloves, a backpack
with two visible thruster nozzles (they light up with the Thrusters upgrade), soft fabric folds.
Rendered with frontal light only (it rotates in flight). Canvas adds the fire rim from below.

`astro_flight.webp`, 1024x256, alpha, cap 110 KB: 8 frames of 128x128, pivot at the body centre.
`crouch`, `leap`, `stretch`, `tuck_left`, `tuck_right`, `land`, `flail1`, `flail2`.

`astro_bar.webp`, 1024x768, alpha, cap 120 KB: 12 frames of 256x256, pivot at the feet.
`idle1`, `idle2`, `walk1` to `walk6`, `wave`, `cheer`, `look_up`, `nozzle_glow` (separate overlay).

### P4. Station exterior

An original small bar station: a round hub with a domed glass top (the bar glows inside), two solar wings,
a docking ring underneath, a neon glass icon on the hull. Not a copy of any real station's layout.

| File | Pixels | Alpha | Cap | Notes |
|---|---|---|---|---|
| `station.webp` | 768x768 | yes | 120 KB | Body, frontal light, may rotate slowly |
| `station_lights.webp` | 512x256 | yes | 30 KB | 4 frames: window glow, nav light red, nav light green, docking ring glow. Drawn with `lighter`, blink in code |

The tractor beam stays canvas, teal `#8fd3c7` with a gold core while pulling.

### P5. Worlds, Earth horizon, sky

| File | Pixels | Alpha | Cap | Notes |
|---|---|---|---|---|
| `worlds.webp` | 2048x1024 | yes | 300 KB | 256x256 cells. Row 1: 4 bloomed world surfaces (moss, flowers, small craters). Row 2: 4 dormant worlds as closed stone buds with overlapping plates and faint teal seams (not vertical stripes, they must not read as onions). Row 3: crack overlays 3 stages, `shade` overlay, `rim` glow. Row 4: free |
| `earth_horizon.webp` | 1440x512 | yes | 110 KB | Curved Earth seen from orbit, oceans and land, burning patches with smoke plumes, thin blue atmosphere rim |
| `sky_nebula.webp` | 1024x2048 | no | 200 KB | Tiles vertically. Dark violet nebula and stars, under 35% value |
| `sky_far.webp` | 1024x2048 | yes | 140 KB | Tiles vertically. Far planets, drifting rock, dead seed stalks in silhouette, slight blur |

The `shade` overlay is a fixed terminator (lit upper left, warm lower rim) drawn over every rotating world surface.

Budget sum: about 1.8 MB. Keep 200 KB spare.

## 10. Review of current screenshots, fixes by priority

Checked: bar at 360x640 and 900 wide landscape (`g-360`, `g-900`, `sc3/m-bar`), flight (`sc3/l-beam`,
`sc2/h-perfect-combo`), title (`f-360`). Not checked: real phones, frame rate, motion.

1. **Bar room is empty and flat.** One gradient wall, a riveted box counter, a tiny porthole, a grey triangle
   for lamp light, and a huge empty grid floor. Fix: P1 layers; drop the floor grid; real lamp pool on the counter.
2. **Grumbo Vex reads as a cute blob, not a gruff keeper.** Smiling, no shoulders, features stuck on a
   gradient. Fix: P2 redesign with brows, heavier pose and the frame set above.
3. **Landscape bar leaves the left half empty** and the cards cut into the room. Fix: room art is 720 logical wide
   with bleed; shift the room left of the card column on wide screens (programmer).
4. **The speech bubble covers the keeper's head on phones** (360 wide). Fix: smaller bubble with a tail,
   placed upper left, never over the face.
5. **Astronaut is too small and plain** in the bar and almost unreadable in flight; it tints pink on "Perfect".
   Fix: P3 frames; keep the suit white and use a glow, not a tint, for feedback.
6. **Dormant worlds look like onions.** Fix: P5 stone buds with plates and seam light.
7. **The station is a generic clip-art satellite.** Fix: P4 bar station with lit dome and docking ring.
8. **Sky clutter:** thin black branches read as cracks on the screen; the ringed planet is cut at the edge.
   Fix: `sky_far.webp` silhouettes, lower contrast, nothing cut by the screen edge.
9. **Earth on the title is a flat disc.** Fix: `earth_horizon.webp` with atmosphere rim.
10. **Overlapping feedback text** ("Crumbling", "Perfect x2", "Perfect") stacks on the action. Fix: one
    message at a time, offset above the player, short (UI designer).
11. **Dashed rings everywhere** add noise. Fix: keep a dashed ring only on the target world; others get a faint
    solid orbit (programmer).
