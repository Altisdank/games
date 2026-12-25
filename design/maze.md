# The Hollow maze (Chapter 2, round 2)

The dark hall becomes a walled maze: first person, tunnel vision. Swing cave, climb shaft, outdoors and flight stay.
Two rules the player learns: **light is seen, noise is heard.** New numbers go in `TUNE.maze`; put the grid in `src/maze.js`.

## Grid
17 columns x 41 rows, 4 m cells. Cell (c,r) centre: x = HX + 4c - 32, z = -166 - 4r (row 0 starts at HALL_Z; row 40 stretches to CLIMB_Z).
`#` wall, `.` floor, `=` bars (blocks bodies; passes sight and sound), `n` hiding niche, `o` stone, `C` checkpoint,
`w` Watcher, `b` Blind, `E` exit. `o C w b E n` stand on floor. Rows 0-5 keep the high roof (swing landing); rows 7-40 have a 5 m ceiling.
```
    01234567890123456
 0  #...............#      landing chamber
 1  #...............#
 2  #...............#
 3  #.......C.......#
 4  #.......o.......#      a first stone, on the way to the door
 5  #...............#
 6  ########.########      this whole wall is 30 m tall
 7  ########.########      A  torch lesson
 8  ########.=.w.####
 9  ########C########
10  ##.......########
11  ##.######..b.####         sneak lesson
12  ##.#######=######
13  ##.............##
14  ##############C##
15  #####......oo..##         throw lesson
16  #####.###b#######
17  #########C#######
18  ##o.........o..##      B  test
19  ##.###.###.###.##
20  ##.###.###.###.##
21  ##...#.....#...##
22  ##.###.###.###.##
23  #n.###.###.###.n#
24  ##.............##
25  ########C########      C  twist
26  ##.............##
27  ##.#####=#####.##
28  ##.###.....###.##
29  ##.###.###.###.##
30  ##...o.###.o...##
31  #n.###.###.###.n#
32  ##.###.....###.##
33  ##.....###.....##
34  ####C#######C####      a save before the last door
35  ####.o.....o.####
36  ########b########
37  ########C########
38  ######.....######
39  ########E########
40  ########.########      opens into the climb shaft
```

## Movement, camera, dark
- Maze only (rows 6-40): walk 4.6, run 7.4, sneak 2.3 m/s, jump 4.2 (apex 0.8 m). **The current jump 10.5 (apex 5.0 m) would clear the walls**; also give wall colliders maxY 40. Swing cave, city and climb keep today's numbers.
- Collision: `walkable` = no `#`/`=` within 0.5 m of the player (the existing full-move/one-axis slide then works; no seam snags). Enemies radius 0.6, path on cell centres (BFS).
- Camera: vertical FOV 55 (was 72), black vignette clear to 30% of screen height, black by 75%; narrows to 24% when chased (static with reduced motion). Portrait touch: FOV 68.
- Torch on: light range 18 m, fog density 0.06. Torch off: hemisphere 0.04; only moss marks, stone glints, Watcher eyes and about 2 m of dim floor show. No fuel limit. Move the light to within 0.35 m of the eye so it never sits inside a wall.
- No rope under the low ceiling (no reticle, no attach to the swing-cave hook through walls).

## Enemies
All distances for sound are **path metres** (BFS through floor and bars), so sound turns corners and never crosses walls.
Sight is a straight grid ray: `#` blocks it, `=` does not, a ray through a wall corner is blocked.

| | Watcher (new: short, hunched, two amber eyes) | Blind (existing body) |
|---|---|---|
| Sees | lit torch: LOS, 28 m, 110 degree cone; any direction within 6 m | nothing, light never matters (drop today's torch roar) |
| Hears | stones 28 m, run 8 m | sneak 2.5, walk 14, run 24, in the air 14, stone 28, landing 14, scan 60, sonic 120 m |
| Patrol / investigate / chase speed | 1.6 / 2.4 / 6.2 | 1.8 / 2.6 / 5.4 |

- Player run 7.4 beats every chaser; walk 4.6 does not; sneak is heard only within 2.5 m. Niche: your noise x0.3, enemies never enter; a lit torch can still be seen. Lit or heard for 1.2 s with a chaser right outside (4.5 m): the arm reaches in and it has you. Dark and silent: safe.
- **Patrol -> investigate:** Watcher suspicion fills while it sees light (full in 0.6 s close, 1.2 s at 28 m); Blind fills at 0.3 + 1.1 x (1 - d/radius) per second. Above 0.35: walk to the spot. A stone sets investigate at once, and beats the smell of you: a lure works from 2 m away. Blocked by you for 1 s on the way: it searches there instead.
- **Chase:** suspicion full. Follows the last seen/heard point by path. Stones do not break a Watcher's chase while it sees the torch.
- **Freeze:** silent and unseen for 0.3 s and it no longer runs you down: it charges to your face, stops (never closer than 1.4 m), smells and leaves. With it already on you, freezing comes too late.
- **Lose -> search:** Watcher loses you 0.5 s after LOS or light is gone; Blind after 3 s of silence. Each runs on at chase speed (at most 4 s) to the last point, searches 4 s (turns, sniffs), returns. Suspicion decays 0.35/s.
- **Light spill:** no LOS to you, but LOS to a torch-lit cell within 4 m of you: investigate only, never chase.
- **Caught:** within 1.3 m while you are lit (Watcher) or noisy (Blind) or it is chasing and sees/hears you; or within 0.9 m if you move or it has perceived you in the last 0.3 s. A still, dark, silent player is never taken.
- **At your face** (`sniff`, both kinds): 0.8 s to read the warning, then 0.35 s of any movement, sneaking too, and it snaps; for 2.2 s it then hears everything within 4.5 m. Walking near a Blind, light near a Watcher, or your voice snaps at once. Turning on the spot is free; running for it still works.
- **In your way:** it keeps 1.4 m off and squeezes past you if there is room; if not, it walks its round the other way. It is never pushed into a niche. No beast stays with a still player, except a sleeper whose post you are standing at.
- **Why it caught you:** `e.why` is light, sound, voice or touch: the light now, else the last cue that drove it, else you walked into it. The line after the retry says it (read before the retry, which wipes it), and comes when the picture is back.
- **Before the first scare** the caged Watcher gets nothing of your light from the last cell before its cage (row 7): nothing gives its moment away. The scare fires on row 8 also in the quiet seconds after a retry.
- **Outside the maze** (the caves above, the climb shaft) a scan, the cannon or a landing is not heard in it.
- **Off and dead:** `off` leaves a creature out (tests, sleepers behind your checkpoint); `dead` is set by `kill(id)` and lasts until a new run.

| Enemy | Route (col,row), looping there and back |
|---|---|
| w0, sealed (11,8) | faces west through the bars; cannot get out |
| b0, sealed (11,11) | wanders (9-12,11); rattles the bars at (10,12) when it hears you |
| b1 sleeper (9,16), b4 sleeper (8,36) | stand still; after a lure walk back to the post. Gone after a retry at a checkpoint below them |
| W1 | (6,21) (10,21) (10,24) (6,24) |
| B2 | (12,21) (14,21) (14,24) (2,24) |
| W2 | starts (8,28) facing south: (8,28) (6,28) (6,30) (2,30) (6,30) (6,32) (10,32) (10,28) |
| B3 | the outer ring: (14,26) (14,33) (10,33) (10,32) (6,32) (6,33) (2,33) (2,26). Both lanes need timing; the guided one (east) is the kinder for a sneaker |

## Pacing: teach, test, twist
| Beat | What happens | Intensity |
|---|---|---|
| Landing | Silence, drips, pick up a first stone, wind from the far end | 0.1 |
| Teach torch | w0 sees the lit torch, shrieks and slams the bars. Put it out: it loses you. No danger | 0.3 |
| Teach sneak | Walking under the bars makes b0 hurl itself at them; sneaking does not. No danger | 0.3 |
| Teach throw | b1 fills the only door. Stand in row 15, columns 10-14; throw west | 0.5 |
| Rest | Door checkpoint (9,17), quiet | 0.2 |
| Test | W1 and B2 share looping corridors: dark for W1, slow for B2; niches, two stones | 0.7 |
| Rest | Checkpoint (8,25); W2's eyes visible below through the bars | 0.3 |
| Twist | W2 can see you through bars but must walk round: douse, choose west or east. B3 makes running in the dark costly | 0.85 |
| Climax | b4 blocks the last door: lure it along row 35 while W2 is near | 1.0 |
| Release | Wind, daylight, climb | 0.2 |

Throw check: b1 is heard-lured from anywhere within 28 m; from the stones' cells about 10 to 25 degrees up works, higher hits the roof. A stone landing at column 5 gives about 16 s away from the door; sneaking from (12,15) takes about 7 s. b4: stone near column 5 gives about 19 s; sneaking from (12,35) takes about 10 s.

## Throwables
- Stones at every `o`; carry 2. E (or tap Pick up) within 1.8 m. Left click or G throws; hold to see the dotted arc.
- Speed 20 m/s along view + 5 degrees, gravity 18: flat about 11 m, 30 degrees up about 22 m, apex under the 5 m ceiling. Noise at the **first** hit (floor, wall or ceiling), then it drops.
- Thrown stones stay and can be reused. Each `o` regrows 20 s after being taken, so a sleeper can never become impassable. A stone does no damage.

## Checkpoints and death
`C` cells: entering one saves, but only forward: a plate on an earlier row than the one you hold does nothing. Caught: its jaws fill the view (0.8 s), 0.7 s to black with a breath at your ear (no gore), then respawn there, torch **off**, hands holding at least 1 stone, all enemies back to start positions and states. They perceive nothing for 3 s, counted from your first step, light, jump or scan (it waits at most 12 s). A stone thrown before that is still heard and does not start the clock. Nothing comes to smell you while you stand on a checkpoint, unless a script sends it; they still hear. Sleepers above your checkpoint are gone, the dead stay dead. Open sections are never locked behind you.
When the picture is back (1.1 s after the respawn) a line says what gave you away; the two sleepers always say "throw a stone", and after two catches in a row by the same beast the line is about that beast. It asks to stay up by its length (4.5 to 9 s). After four in a row the way out is drawn on the floor, without a sound.
A solo run is saved at every checkpoint, on landing and under the open sky, and "Continue where you were" on the start screen picks it up: at the plate, torch lit, a stone in hand, with what lies behind it already done. A save from a maze with another grid (other row count, or no plate where it was saved) goes on from the top of the Hollow.

## Finding the way
- The objective names the next gate only: "Cross to the door" (8,6), "Get past the sleeper" (9,16), "Cross the galleries" (8,25), "Follow the handprints to the last door" (the plate behind the last sleeper), then "Get out". It names what is seen, never a sound. No marker in the maze.
- Teal moss handprints on the floor every 2 cells along one safe-enough route (faint in the dark), and chalk arrows on the walls beside it. Gate frames glow; wind is panned toward the exit.
- Q scan: enemy outlines 2.5 s and the route drawn 12 m ahead, but loud: every Listener within 60 m of floor comes. "They heard the scan." is said once, the first time a scan sets one on you.
- Stuck (no 3 m of progress toward the gate): a radio line of help for that place, at most twice each, never while you hide or are hunted. 25 s the first time in the first sleeper's room (from two rows before its door), otherwise 60 s. The corridors before that room and the way out after the last door have none. The second line in the galleries offers the scan, but not while a free Listener is within 28 m.

## Fear (sound and sight)
The clips and their levels: `design/sound-final.md`. How often each comes is set in `stalkers.js` (`voice`, `cry`) and `mazeRun.js` (`ambience`).
- Blind: clicks every 2.5 to 6 s (0.9 to 1.6 s on your heels), wet breathing, joint creaks. Watcher: a low moan every 9 to 16 s on patrol, a rising shriek on sight (at most one every 6 s per beast; sooner, only its jaw snaps), claws on stone when chasing.
- Muffled (low-pass) without LOS, panned by direction, quieter by distance: along the floor, or straight when it is in sight, so that a cell line between you changes nothing.
- At your face: the breath, and snorts and the working jaw one after the other (the next waits for the last one and 1 to 2.2 s more; the jaw one time in three, never twice running), all dry at the ear. Coming to smell you it snorts every 3 to 5 s.
- The first scare: one shriek, one snap, one rattle, all straight ahead (the view turns to the cage, or cuts to it with less shake). No radio voice in the held air before it, nor until his cries, the chord, the wail and the breath behind him are over.
- Ambience: a drip every 3 to 9 s; far knocks and something dragged every 30 s by the door, every 14 s in the last rows; silences every 60 s falling to 35 s, each ended by one drag; a far scrape every 45 to 90 s and never within 20 s of a drag (it is the same recording). Heartbeat by threat.
- A friend's stone sounds at 0.6 of your own and is never muffled. A landing has its own sound, harder after a long fall.
- Scratches and bones on walls. No sudden volume above the mute/volume setting.

## Rope fixes (swing cave, climb, drowned city; `playerOnFoot.js`)
| Wrong now | Fix |
|---|---|
| `kick` 6 is added along view yaw on every attach; stacks on re-grabs | Raise speed toward the hook to 8 only if it is lower |
| `lift` snaps any fall to +4 upward; reads as a jolt | Ease vy to -2 over 0.2 s; from the ground, hop 6 |
| Auto reel jumps between 3 and 12 m/s and forces that inward speed | Ease length to target at 6 m/s; only remove outward velocity |
| `pump` pushes along the ground, fights the arc | Project input onto the plane across the rope; 13 with the motion, 6 against |
| `release` caps vy at 11, slowing a fast upward release | `vy = max(vy, min(vy+3, 11))`; horizontal x1.08 |
| Aim ignores pitch, flickers between hooks | Score with 3D view direction; keep current aim unless another is 8 better |
| Press slightly early does nothing until in range | Allowed already while held: add reticle "out of reach" in grey so the player knows |
| `range` 48 leaves no hook at the back of climb ledges (up to 55.2 m needed) | range 56 (no new hooks needed) |
| Trench hooks sit outside the cavern | Caves only: drop anchors with z > -860 |
| You can stay hanging above the hook | Auto release when higher than hook - 1 |

Low gravity stays (rope 15). Run-jumps already clear gaps 2 and 3 of the swing cave (about 32 and 37 m reach); allowed as a shortcut.

## Controls
| Action | Keys | Touch |
|---|---|---|
| Move / look | WASD, arrows, mouse | stick, drag |
| Run / sneak | hold Shift / hold C (or C as a switch: the player's choice on the pause screen) | Run held / Sneak toggle |
| Torch / pick up / throw | F / E / click or G | Torch / Pick up (when near) / Throw |
| Scan / rope | Q / R or right mouse | Scan / Rope (hidden in maze) |

Ctrl+W: on the click that starts play, request fullscreen then `navigator.keyboard.lock(['KeyW','ControlLeft','ControlRight'])` where it exists; set `beforeunload` confirmation while playing; `preventDefault` other Ctrl combos (Ctrl+R, S, D, A, F). If the lock is unavailable or fullscreen ends, show the warning below. C always sneaks.

## In-game text (English; add Swedish pairs for `tr`)
- "Sneak with C. Ctrl+W closes the tab."
- "It sees your light. Put out your torch (F)." / "It heard you. Be still."
- "Hold C to sneak. Very close, even that is heard." With the sneak switch on: "Tap C to sneak, and again to stop."
- "A stone that glints. Walk up and press E. They follow the sound of it." Then, until thrown twice: "Hold left click or G to aim, let go to throw".
- "Hide. Stay quiet." / "Run! Then break its sight." (Watcher chase) / "It follows your steps. Run clear, then freeze." (Blind chase)

## Multiplayer and tests
- `node tests/rules.mjs` (no browser, some seconds) steps the real beasts, stones and player and checks every rule above, and how often they give voice. Run it after any change to `TUNE.maze`, the grid or `stalkers.js`. `node tests/movement.mjs` does the same for the player's body, the texts, the scripted moments, the small sounds of the place and the saved run. In both, rows below the first galleries are counted from the grid (the routes in `ENEMIES`, `EXIT`), never written as numbers: rooms put into the maze move them.
- `node tests/rules.mjs random 400 150 300` (about a minute) is the long pass at random over the one rule that must never break: 400 spots where a still, silent, dark player stands for 150 s with every beast awake and stones landing about, and 300 wild players who must each be taken for a cause that can be told. A short one runs with the rules every time. Run the long one after any change to the senses.
- Grid and routes are literals: identical for all. Enemies stay simulated per client (as today), so friends may see them in different places. A friend's `throw` is drawn, and where it lands it is a noise for your own beasts too.
- Test: flood fill S -> E with `#=` closed; every `C`, `o`, `n` reachable; no patrol leg crosses `#`. Replace the hall checks in `tests/smoke.mjs` (torch roar, alcoves at x 27, sneak run) with: each lesson, both lures, one full run.
- Not yet tested: timings, swing feel and fear level need a playtest.
