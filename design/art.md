# Aetheris art direction: "Soot Plate"

The world looks like an old expedition engraving that someone coloured by hand and then lit with fire.
Matte pigment, shadows drawn as ink strokes, chalk and iron. Horror comes from what the light fails to reach.
**Banned** (this is what makes our games look alike): neon or cyan glow, bloom, emissive outlines, wireframes, glowing rings and diamonds, glassy blurred panels, thin wide-spaced titles. Only fire and daylight are bright.
## Build order (most visual impact per effort first; section number in brackets)
1. Hatching + paper grain, remove bloom, repaint the palette (1, 2)
2. Torch, fog, darkness and tunnel vision in the maze (4, 5)
3. Walled maze with generated rock, gravel and wet floors (3)
4. The two enemies (6)
5. HUD and menu restyle (9)
6. Throwables with dust, shards and sound rings (7)
7. Maze props and wayfinding (8)
8. Outdoor world (10)
## 1. Palette
| Name | Hex | Use |
|---|---|---|
| Soot | #14100E | ink, hatching, darkest black (never pure #000 except the fade) |
| Night slate | #232530 | unlit stone, cave fog #0B0A0E |
| Bone | #DCD3BC | text, chalk, skin of the blind, highlights |
| Torch tallow | #FF9A45 | firelight only |
| Ochre | #B9823F | sunlit rock, rope, brass |
| Iron oxide | #8E2F22 | danger only: seen, caught, the Stare's eye rim |
| Verdigris | #4F7A68 | moss, old metal, safe places |
| Sea ink | #1E4A50 | sky oceans, deep water |
## 2. The signature: ink hatching (one shader chunk, every world material)
Extend `patchScan` (it already has `vWPos`); run it at `dithering_fragment`, where values are still linear.
```glsl
float ink(float c){ float w=fwidth(c); float f=abs(fract(c)-.5); return (1.-smoothstep(.12-w,.12+w,f))*(1.-smoothstep(.25,.5,w)); }
vec3 n=normalize(cross(dFdx(vWPos),dFdy(vWPos)));
vec2 p=abs(n.y)>.6?vWPos.xz:vec2(vWPos.x+vWPos.z,vWPos.y);
p+=.03*sin(p.yx*7.);                                   // hand-drawn wobble
float l=dot(gl_FragColor.rgb,vec3(.3,.59,.11));
float h=ink((p.x+p.y)*7.)*(1.-smoothstep(.08,.3,l)) + ink((p.x-p.y)*7.)*(1.-smoothstep(.02,.1,l));
gl_FragColor.rgb=mix(gl_FragColor.rgb, gl_FragColor.rgb*.35, min(h,1.));
```
Outdoors use frequency 1.2 so strokes read at distance. Set `THREE.NeutralToneMapping`, exposure 1. Delete `UnrealBloomPass`.
## 3. Maze build and materials
- Grid maze: cell 3.2 m, corridor 2.6 to 3 m, walls 3.4 m, ceiling closed. A few 1.4 m squeezes and 6 m chambers as landmarks.
- Collision stays flat boxes. Visual walls: one merged mesh per 8x8 cells, subdivided every 0.5 m, pushed along the normal by 3D noise of world position (max 0.25 m, so no seams; player radius is 0.5). `flatShading: true`.
- Textures: 512 px canvas, built once at load, mipmapped, repeat in metres.
  - Wall: Night slate base; 3 octaves of blotches; uneven horizontal strata; 40 crack polylines (random walk, Soot, 1 to 3 px); 3000 specks. Same canvas as height gives the normal map (Sobel).
  - Roll per chunk: dry, weeping (dark vertical streaks, roughness .35) or mossed (Verdigris patches low down).
  - Floor: packed earth (quiet); **gravel** = pale pebbles, instanced, loud underfoot; **wet flags** = dark, roughness .15, loud. Noisy floor must be readable by torchlight 4 m ahead, with a hard edge.
  - Ceiling: wall texture at 0.6 brightness plus instanced roots and short stalactites.
## 4. Light, fog, darkness
- Lights in the maze: the torch and one hemisphere (0.04). Never add or remove lights at runtime; set intensity to 0.
- Torch: `PointLight(0xff9a45, 28, 14, 1.6)`, **no shadows** (the light sits beside the eye, so shadows barely show and cost six renders). Flicker 15%: keep the current sine stack and add rare 80 ms gutters.
- Flame: replace the blue-to-orange cone with 3 crossed quads, noise-scrolled alpha, tallow with a sooty tip; 12 rising ember points.
- Fog: `FogExp2(0x0b0a0e, 0.13)`. Camera far 40. FOV 66 in the maze.
- Torch out: black for 1.5 s, then eyes adapt over 6 s: add bone-grey (max .06) to surfaces within 5 m, fading with distance, so hatching alone draws the corners. Relighting resets adaptation and takes a 0.7 s strike with 3 sparks.
## 5. Post: one ShaderPass before OutputPass (replaces bloom; keep shockwave only outdoors)
Uniforms `uFear` (0..1, from nearest or alert enemy), `uTorch`, `uTime`.
- **Tunnel vision:** elliptical clear radius = `mix(0.78, 0.38, uFear)`, minus 0.12 with torch out; soft edge 0.3 to Soot. Break the edge with noise so it looks like closing ink, not a round mask.
- Outside the clear area: desaturate 80%, 4-tap radial blur (skip on low setting).
- Heartbeat: radius pulses 3% in time with the audio beat when `uFear > .4`.
- Paper grain: 256 px canvas noise, multiply +-6%, redrawn offset 12 times a second.
- Reduced motion: no pulse, no grain movement, radius changes slowly.
- Performance in maze: pixel ratio max 1, offer "Low" (0.75, no blur). Target under 120 draw calls and 150k triangles.
## 6. Enemies (code geometry, matte, animated in 12 fps steps while the camera runs smooth)
Build from `LatheGeometry`, tapered `TubeGeometry` limbs and jittered icosahedrons; vertex colour grime; no smooth capsules.

**The Stare (sees light).** Silhouette: very tall and narrow, 2.9 m, stilt legs, head a flat vertical disc wider than the body, like a plate on a pole.
- Charcoal body, bone face disc with concentric carved grooves, one wet black eye 0.3 m (sphere, roughness .05) that catches the torch before the body is visible. Thin oxide rim appears when it sees you.
- Animation: walks with knees bending backward, slow; head turns on its own, up to 180 degrees, holds, snaps. Seeing light: stops dead 0.6 s, disc rotates to you, pupil widens, then long fast strides with head fixed level.
- Silent except wood-like creaks. Cannot see in the dark: may pass 1 m from you.

**The Listener (blind, hears).** Silhouette: low and wide, on all fours, 1.1 m high, 2.2 m across, two huge ribbed ear fans where a face should be.
- Bone-pale skin (#C9BBA2), visible ribs and knuckled spine, fans are thin double-sided fan geometry, translucent ochre when torch is behind.
- Animation: moves in bursts (0.5 s) and freezes to listen (1 to 2 s); fans swivel independently toward each sound; suspicious = both fans lock and body flattens; charge = scrambling gallop, fans pinned back. Clicks before each move.

Optional third later: **the Hanger**, a ceiling knot of cords over wet floor that drops if you splash. Retire the current `createBody` and its wireframe ghost.
## 7. Throwables (pick up with E, hold in lower left, throw with click; chalk dots show the arc)
| Object | Look | Lure radius | On impact |
|---|---|---|---|
| Stone | faceted dodecahedron | 16 m | dust puff, 1 bounce |
| Bone | lathe shaft, knobbed ends | 12 m | clatter, spins away |
| Clay jar | ochre lathe, painted band | 30 m | 14 shards that stay, dust cloud |
| Iron bell | rusted lathe + clapper | 40 m, rings 4 s | keeps wobbling |

- Lying objects sit in small clusters with contact-shadow decals; within 2 m and looked at: bone-coloured fresnel rim and a name label. No floating, no glow.
- Impact draws a **sound ring** on the floor: broken chalk circle expanding 0.6 s to 3 m. Alerted enemies turn visibly within 0.3 s.
## 8. Props: readable and creepy (instanced, placed by seed)
- Wayfinding: the earlier expedition's chalk arrows and tallies (canvas decals); stone cairns at junctions; one unique landmark per chamber (sunken ship's wheel, row of hanging boots, stopped clock face).
- The flame leans and dust drifts toward the exit: teach it once.
- Territory: long parallel scratches and a tripod print = Stare; broken jars and hand prints on the floor = Listener.
- Unsettling: chalk marks that turn wrong and end mid-stroke; a child-sized chair facing a wall; swaying cords with no wind; drips; one prop moved when you come back. No gore.
- Hiding niche: hung sacking and Verdigris moss, same shape everywhere.
## 9. HUD and menu
Font: `"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif` (system only). Sentence case, weight 400, no letter-spacing tricks.
Text is bone with a soot shadow, no boxes, no blur. Buttons: bone ink-stroke border drawn with an SVG `border-image`, flat soot fill.
```
 objective (top left, chalk underline)                        room
                         warning, one line
                               +  (2 px dot, only when aiming or looking at an item)
 held item                  STATE MARK                  radio note (bottom right)
                        key hint under the mark
```
| State | Mark (48 px, shape first, colour second) | Screen |
|---|---|---|
| Hidden | closed eye, bone, 40% | calm |
| Heard | three broken arcs on the side the sound reached them, ochre | hatched tick at that screen edge |
| Seen | eye opens wide, iron oxide | ink creeps in from the edges, tunnel closes |

- Maze hides speed, Flow, cooldowns, noise bar, danger bar and stats. Waypoint diamonds off in the maze; elsewhere a small chalk cross with distance.
- Menu: a full-bleed painted title plate (canvas: hatched maze mouth, one torch, two shapes barely visible), "Aetheris" large and heavy in bone at the left, choices as a left column. No centred glass card.
- Captions option for cues: "clicking, left".
## 10. Outdoor world
- Sky: 4 flat painted bands (bone horizon, pale ochre, dusty blue #7C93A0, slate) with hard noise edges and long ink-edged clouds; sun a flat disc with engraved rays.
- Terrain: replace smooth sine bands with 6 hard strata colours and a dark line at each boundary; darken gullies in vertex colour; hatch the shade side.
- Depth: 3 rings of far mesa silhouettes, each paler; 1500 instanced boulders and scree at wall feet; dead thorn brush; 3 huge landmarks (leaning tower, broken arch, ship hull).
- Sky oceans: heavy Sea ink, bone foam lines on the rim, slow swell, dripping dark threads (normal blending, not additive).
- Gates: iron hoops on ropes with cloth pennants. Rope hooks: rusted iron. Crystals: cloudy salt-glass, not emissive.
- Scanner: replace the cyan grid with expanding bone contour lines that fade like wet chalk.
## Readability check (test every screenshot)
1. In greyscale, both enemies are told apart by outline alone at 8 m.
2. Noisy floor is visible before you step on it. 3. State mark is readable in a 1280x720 screenshot.
4. Torch out: after 6 s you can still find the corridor. 5. No pixel glows that is not fire or sun.
