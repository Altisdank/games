# Bridge rooms (owner's wishes 12 to 14)

Big dark rooms where you cannot see the far side, a narrow bridge over a drop, sneak or be taken. A stone thrown down the drop lures a Listener over the edge to its death; the others hear it and hunt you harder. Written 2026-12-23, before the code. Numbers go in `TUNE.maze.bridge` and `TUNE.maze.fury`.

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
- A fall: a short scream, black, back on the bank you came from. Not a death, but whoever is near heard it.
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
Sneaking and standing still and dark work exactly as before: the rules you learned never break. Caged ones only throw themselves at the bars. Being caught ends the fury, so a death never leads to a harder retry.

The player must understand it without a manual: the howl, a line on the screen ("They know. Hide."), the heart beating harder, eyes and jaws redder and faster while it lasts.

## Picking up and throwing must be obvious
- Stones near you glint in a slow pulse and carry a small floating mark when within 6 m, also with the torch out.
- Within reach: a large line in the middle of the screen, "E: pick up the stone".
- In the hand: the stone is seen in your left hand, with "Hold left click: aim. Let go: throw" until you have thrown twice.
- Aiming draws the arc and a ring where it lands. Over the drop the ring turns red-brown and says "down the drop" the first time.
- In room 1, standing at the edge with a stone: "It hunts by sound. Drop a stone into the dark."

## Tests
Grid checks; the bridge is wide enough to walk and narrow enough to fall from; a fall returns to the bank; a stone over the drop makes noise and disappears; the room 1 Listener hears it, reaches the edge and dies; the others get furious and calm down after 45 s; furious, but the player still and dark: not caught; sneaking the whole bridge: not caught; walking it: chased; caught afterwards: the dead stay dead, no fury left. Counts: the rooms add no lights and no new shader programs after the maze has been shown once.
