# Bridge rooms (owner's wishes 12 to 14)

Big dark rooms where you cannot see the far side, a narrow bridge over a drop, sneak or be taken. A stone thrown down the drop lures a Listener over the edge to its death; the others hear it and hunt you harder. Written 2026-12-23, before the code; built 2026-12-25 (see "As built" at the end, which wins where the two differ). Numbers are in `TUNE.maze.bridge` and `TUNE.maze.fury`.

## New tiles (`src/maze.js`)
| Tile | Means | Player | Enemy body | Sight and sound |
|---|---|---|---|---|
| `~` | the drop | can step off and fall | never paths over it | pass |
| `+` | bridge, 1.6 m wide down the middle of the cell, over the drop | yes, can fall off the side | yes, at any speed | pass |

Checks that must hold (`checkMaze`): start reaches the exit without touching `~`; every stone and checkpoint is reachable; each bridge touches both banks; no patrol leg crosses `~`.

## Where they go
The first room comes after the test in the galleries (after checkpoint 8,25). The second comes after the last sleeper's door, as the climax before the daylight. Rows below an insert move down; nothing else in the grid changes. `CLIMB_Z` follows from the number of rows and the climb shaft moves with it.

```
Room 1: "learn it" (10 rows, inserted after row 25)
##.............##     near bank
##..o.......o..##     two stones, in the light of a dying lamp
##~~~~~~+~~~~~~##
##~~~~~~+~~~~~~##     five bridge cells: 20 m, about 9 s of sneaking,
##~~~~~~+~~~~~~##     longer than the torch reaches
##~~~~~~+~~~~~~##
##~~~~~~+~~~~~~##
##.............##     far bank: one Listener paces here, left and right
##.............##
########C########

Room 2: "use it" (inserted after the checkpoint behind the last door)
##.............##
##.o.........o.##
##~~~+~~~~~~~~~##
##~~~+~~~~~~~~~##
##~~~+~~~~~~~~~##
##~~~+++o+++~~~##     an island in the middle with one stone
##~~~~~~~~~+~~~##
##~~~~~~~~~+~~~##
##~~~~~~~~~+~~~##
##.............##     far bank: one Listener paces, one Stare looks out over the drop
##.............##
########C########
```
Rooms have a high roof (14 m), so sound and light fall away and you feel the size. The drop is 30 m of rock wall going black. No checkpoint closer than three cells to where a beast stands still.

## The bridge
- Planks and rope, no rail to lean on. The boards carry sound: walking on them is heard at twice the normal distance, running too; sneaking is not louder than on stone. Boards creak under you when you walk.
- A fall: a short scream, black, back on the bank you came from. Not a death, but whoever is near heard it. With one after you it counts as taken: back to the checkpoint (the owner's decision).
- A beast that chases you will follow you out on the bridge. There is nowhere to step aside: run or go still.
- Two ways across, both fair: sneak in the dark when the beast is at the far end of its walk, or kill it first and pay for it.

## The lure and the fall
1. A stone that passes 1 m below the floor in a `~` cell is heard as a stone (one clear knock, then a long rattle down). It is gone; the stones on the bank grow back.
2. A Listener that hears it goes to the edge cell nearest **itself** that faces the drop where the stone went, not nearest the sound.
3. At the edge it leans out, sniffs, reaches with one arm for 1.2 s. If nothing else has caught its ear it steps out, scrabbles, and falls. A long cry, then a hit far below.
4. A Watcher does not fall: it has eyes. It comes to the lip and looks down, then at you if you carry light.
5. Killing is never needed to get past. It is a gain with a price.

States: `fall` is the only new one (Listeners only). In `fall` it does not perceive, catch or keep its distance. Afterwards `e.dead = e.off = true`. The dead stay dead when you are caught and come back; a new run brings them back.

## Fury
When one dies, every living beast within 60 m along the floor:
- stands still and howls for 1.5 s (this is your time to hide),
- runs to the edge where it died, not to you,
- is furious for 45 s: chase speed x1.12 (still slower than your run of 7.4), hears walking and running x1.3, gives up half as fast, searches 7 s.

- smells you (the owner's wish): 24 m along the floor, round corners and in the dark, once it has been at the edge. It comes right up to your face, and again after 7 s. Not at a checkpoint.

Standing still and silent still saves you, also with one at your face: the rules you learned never break. Caged ones only throw themselves at the bars. Being caught ends the fury, so a death never leads to a harder retry.

The player must understand it without a manual: the howl, a line on the screen ("They are furious. Now they can even smell you. Go dark. Stand still.", then "It has your scent. Stand dead still." while one follows its nose to you), the heart beating harder, eyes and jaws redder and faster while it lasts.

## Picking up and throwing must be obvious
- Stones near you glint in a slow pulse and carry a small floating mark when within 6 m, also with the torch out.
- Within reach: a large line in the middle of the screen, "E: pick up the stone".
- In the hand: the stone is seen in your left hand, with "Hold left click: aim. Let go: throw" until you have thrown twice.
- Aiming draws the arc and a ring where it lands. Over the drop the ring turns red-brown and says "down the drop" the first time.
- In room 1, standing at the edge with a stone: "It hunts by sound. Drop a stone into the dark."

## Tests
Grid checks; the bridge is wide enough to walk and narrow enough to fall from; a fall returns to the bank; a stone over the drop makes noise and disappears; the room 1 Listener hears it, reaches the edge and dies; the others get furious and calm down after 45 s; furious, but the player still and dark: not caught; sneaking the whole bridge: not caught; walking it: chased; caught afterwards: the dead stay dead, no fury left. Counts: the rooms add no lights and no new shader programs after the maze has been shown once.

## As built (2026-12-25)
Where: `src/maze.js` (grid, tiles, `PITS`, `ROOMS`, `bridgeDeck`, `floorAt`), `src/hollow.js` (`buildRooms`: floor in stretches, pits, island, planks, platforms, roofs; the fall), `src/stones.js` (a stone over the edge), `src/stalkers.js` (`edgeFor`, the states `reach` and `fall`, `enrage`, `rage`), `src/mazeRun.js` (texts, `stoneFell`, `fell`, `friendFell`, `playerFell`, `planks`), `src/tuning.js`. Tests: `tests/bridge.mjs` (plain Node) and the smoke section `bridge`.

What differs from the text above, or was not decided there:
- **The grid has 63 rows.** Room 1 is rows 26 to 34 (pit 28 to 32), room 2 rows 48 to 58 (pit 50 to 56). `CLIMB_Z` follows the number of rows. Six gates: door, sleeper, galleries, bridge, last door, chasm.
- **A stone down a pit is heard by everyone in that room, wherever they stand** (and by others within the ordinary 28 m). Without that, a throw while the Listener was at the far end of its walk did nothing, and the stone was gone. Each goes to the edge nearest itself, so one from the galleries behind you comes to your own bank.
- **The Listener of room 1 paces the edge row itself**, so it is at the lip within a second or two: lean 1.2 s, cry, and the body lands 2.5 s after it stepped out. The whole thing takes 4 to 5 s. Running or walking near it while it leans turns it on you instead.
- **A fall ends 6 m down**, not at the bottom: a scream, black, and you stand on the bank (or the island) you last stood on. Below the floor only the pit is open, so nobody drifts in under a bank. The scream is heard at 30 m by Listeners and 18 m by Stares; they come to look at where you fell, they do not chase.
- **A beast is `dead`, never `off`.** A retry keeps the dead dead and ends the fury; a new run brings everyone back. A continued run (Continue on the start screen) does not remember the dead yet.
- **Fury**: 60 m along the floor from the edge, howls from 1 s after the body lands and 0.4 to 1.2 s apart (four voices at most), 1.5 s standing, then a run to the edge (each its own cell along the bank), 45 s from the howl. Chase 1.12 times faster, a walk or a run heard 1.3 times further, a lost trail kept twice as long, 7 s of searching. A sleeper leaves its door for it and goes back afterwards. The screen says "They are furious. Now they can even smell you. Go dark. Stand still.", then "It has your scent. Stand dead still." while one follows its nose to you for the first six seconds.
- **Planks**: 1.6 m wide, boards across with a gap here and there, a beam under each side, a rope up into the dark at each cell, two posts and a small oil lamp where they meet a bank. A walk or a run on them is heard twice as far and creaks; a sneak does not.
- **With a friend**: his stone down a pit is heard by your beasts too. When one of his falls, yours hear the cry and are furious; your own copy lives on.
- **Not built**: the cold light is only a faint haze standing in the pit (nobody has judged it on a real screen); the "dying lamp" gives no light of its own (no light may be added: only its flame is seen); the Stare of room 2 paces, it does not stand and look out.

Not verified by anybody: whether the rooms frighten, whether 45 s of fury is too long or too short, how the falling cry and the howls sound, and the look on a real graphics card. All numbers are first guesses and want a playtest by the owner.

## After the review (2026-12-25)
Nine agents that had not built the rooms went through them: 34 findings, 32 of them attacked by a second agent and confirmed. Mended: a crash that froze the picture (a step on the planks in the last moment of the groping), a beast that stood in front of you on the bridge for ever, a second fall while the key was still held, being taken in mid-fall, beasts standing on air, two in one spot, a lured one that rose again after a retry, stones lost against the pit wall, a room emptied by a friend's kill, and the texts. Changed numbers: B5 paces columns 5 to 11, W3 columns 2 to 5, the stones of the first room lie beside the bridge head, a furious Stare also hears a walk. A continued run wakes with the torch out from row 7 on.
Decided by the owner afterwards: a fall while one chases you counts as taken. Being taken after a kill ends the fury while the dead stay dead: he decided to keep it so.
