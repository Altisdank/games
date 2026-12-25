# Report: fix:core

Second pass on the core package (game loop, network, the guard on messages, the quality step-down, the warm-up), after the audit of the first build. Based on commit `d3d1a95`.

## built
Every defect the task gave to this package is mended. For each one the cause was found first, then a check was written and run against the old code to see it fail, then the code was changed. "hostile", "shaders" and "net" below are `tests/hostile.mjs`, `tests/shaders.mjs` and `tests/net.mjs`.

**The five-byte packet (first row of the core audit)**
- Reproduced before anything was changed. The cost, with the vendored unpacker loaded in Node: five bytes that declare 16.7 million entries take 174 ms and 128 MB; five bytes that declare 67 million take 3.7 s and 1.1 GB. The header can declare 4.3 billion.
- The delivery, over real WebRTC with a broker on this machine, old code: a page that holds only the PeerJS file opened a link to the host, never said hello, and sent six such packets. The host's page stood still for 1.27 s. The same to a guest's own id: 1.20 s. No line, no change in the count of friends.
- Cause: PeerJS unpacks its own packed format before the game sees a message, and the one who connects picks the format. A guest's Peer answered any call by itself.
- Fix (`src/network.js`): every link speaks JSON. A guest asks for it and shuts whoever calls him. The host shuts a link in any other format in the `connection` event, before a channel can open. In PeerJS the JSON path is `JSON.parse` of the bytes that came: nothing in it declares a length. `PREFIX` is now `v3`.
- After: the same stranger's link never opens, to the host or to a guest, and the longest pause of either page was 95 ms (an ordinary frame here).
- Checks: hostile, in Node with a made-up Peer: "a link in PeerJS's own packed format is shut at the door" and "a guest asks the host for JSON, and shuts whoever calls him". net, real channel: "one who speaks PeerJS's packed format gets none, and nobody gets one to a guest".
- An old and a new copy in one room, both ways round, real broker: the guest reads "No room XXXX found. Is your friend still hosting, with the same version of the game?" and has his start buttons back.

**The door (`src/network.js`)**
- A link that had not opened yet was dropped as "silent" after 10 s, though it is meant to have 20 s. Now only an open link can be silent, and its clock starts when it opens. Check: hostile "a link that takes fifteen seconds to open is still let in".
- Three links that said nothing made the room "full". A place is now taken by a hello, not by a knock. At most four wait at the door; when a fifth comes, the one that has waited longest goes. A fourth hello is told "full", also when the last place went while it stood at the door. Checks: hostile "six links that say nothing do not fill the room", "three friends are in: the fourth is told", "two at the door and one place left".

**The gate (`src/netGuard.js`)**
- An array with a hole in it (`[1, , 3]`) passed as three numbers, because `every()` skips holes; the same hole passed through the lists of a welcome. Each of the three places is now asked for. Checks: hostile "a list with a hole in it is not three numbers", and the hole is in the junk every field is tried with.
- `fell` (agreed with the bridge rooms): `i` is one letter w, b, W or B and one digit; `o` is three real numbers or missing. Checks: hostile "a fallen beast is named by one letter and one digit", "where it fell".

**The game loop (`src/main.js`)**
- **Scan, pulse and stone from where the friend is not.** The origin was never compared with the sender's place. Now each counts only within 15 m of where he last said he was, like the shard and the beacons. So that an honest player never loses one after a retry or a new chapter, his place goes out first, in the same breath (`sendFrom`). Checks: hostile "a scan and a pulse that claim to start beside you, from a friend who is 400 m away", "a stone thrown beside you by a friend 88 m away"; net "the host's scan, made right after a jump, where it was made".
- **A beast that fell.** Taken only in chapter 2, only from a sender whose place is `maze`, one per sender in five seconds, and handed on as `friendFell(id, place or null)`. Sent as `{ k: 'fell', i, o }` with the place rounded to 0.1 m. Checks: hostile "a friend who is not in the maze cannot make your beasts fall" (8 of 8 got through before), "one who is: one beast in five seconds", "a beast of yours that falls is told to the others with the place".
- **The player's own fall into a drop**: `foot.fell === 'drop'` calls `story.maze.playerFell?.(foot.fellAt)` and shows no line. Check: hostile "a fall into a drop is handed to the maze".
- **The name marker through the rock.** A friend in the caves got a marker 1200 m to the side while you were above ground, and the other way round. Now only when both are in the Hollow or both outside it. Check: hostile "a name marker for a friend in the canyon, none through the rock".
- **A stream of lines about a friend.** One line per friend in ten seconds. Check: hostile "a friend who flickers between paused and back thirty times is announced once" (30 lines before).
- **The room name without a clipboard** (plain http on a home network): the invitation is shown as a line to copy by hand. Check: hostile "the room name gives the invitation without a clipboard too".
- **"At the top right"** is "at the top" in both languages ("högst upp"). Check: hostile "the host is told where the room name is".
- **A phone host never saw "Turn the phone sideways"**: the room's message replaced it in the same instant. In a room the hint now comes six seconds later, and only if the phone is still upright. Check: hostile "the host reads the room message first".
- **Continue beside "play solo"**: with a saved run `#solo` loses the class `primary`. Check: hostile "with a saved run Continue is the one main button".
- **Fullscreen left on after a room that failed at once.** The refusal came before the browser had opened fullscreen, so there was nothing to leave yet. The game now leaves it when it arrives while the start screen is up and nothing is connecting. Check: hostile "it leaves the start screen as it was, and not in fullscreen" (fullscreen stayed on before, also in this headless browser).
- **A refused mouse capture** at the click on foot was an unhandled error. Both places now use one guarded call. Check: hostile "a click the browser will not give the mouse for is no page error".
- **Reduced motion**: a boost no longer widens the view, and a sonic pulse no longer bends the picture (the rings still fly). Checks: shaders "a boost widens the view by 9.9 degrees, and by 0.1 with reduced motion" (the numbers of the last run), "a sonic pulse bends the picture, and not with reduced motion".
- **A step in resolution wiped the picture for one frame**: the canvas is cleared when it changes size, and the step came after the frame was drawn. The frame is drawn again at once. Check: shaders "a step in resolution leaves a drawn picture, not a wiped canvas".
- **The step-down waits** during a near miss (`threat > 0.3`) and the hush after a scare (`hushT > 0`). Checks: shaders "the step-down is free in quiet play and waits through the hush", "it waits while one stands three metres away".
- **Alone after the host**: after "The host left" and "Could not get back in contact" the game is a solo game (`G.mode = 'solo'`) and the run is saved at once. Check: hostile "left alone, the game is a solo game from then on and the run is saved at once".
- **The dead warm-up list**: `creatures.BODY_MATS` does not exist, so `variants` was always empty and every chapter was drawn twice into each kind of target for nothing. The list is gone from `main.js`, and `src/warmup.js` draws a second time only when there are variants. The scan still builds no shader: shaders, stage "scan in the maze, a stone", and a new check that the stage really drew beasts through the walls (3).

**What else depends on the mode** (asked for in the task). `story.js` saves only in solo and clears the save at the end only in solo: both now hold for the one left behind. In `main.js`: the knock-back from a pulse and the "Rivals" line need `clash`, so they stop; the mode in a welcome and in the corner text is only used with a room, and there is none. Fullscreen is asked for at the start only, so nothing changes there. A host whose guests all leave still has his room and stays in his mode: he gets no save.

**The quality step-down (`src/quality.js`)**
- A hold (a new place, a fade, a chase) between a step and its verdict let the next window, in another scene, judge the step. A heavier scene read as "no gain", and the machine got the full picture back for good. A hold now drops the verdict. Check: shaders, Node part, "a heavier place right after a step: the step is kept".
- Frames over 250 ms were thrown away, so a machine under four frames a second never filled a window. A long frame now counts with its real length but adds at most 250 ms to the window: one freeze fills nothing, eight slow frames do. Checks: shaders "under four frames a second: stepped all the way down", "... the steps are tried, then the picture is given back". The audit's own one-line fix (cap the reading at 250 ms) was tried and not taken: both readings are then 250, the step looks useless, and such a machine ends at full quality again.

**A push from below (`src/vehicle.js`)**: in Clash a pulse from straight below threw the skiff up. The push can no longer make it rise faster than 12 m/s (or than it already rose). Check: hostile "in Clash two pulses from straight below lift the skiff 0.8 m" (24.5 m and still rising before).

**A friend's torch lights the walls (`src/remotePlayers.js`, the optional row)**
- Done, inside the rule: no light is added, hidden or changed in kind. The relic's point light is in every shader already and dark once the shard is taken. In chapter 2 it is lent to the nearest friend on foot whose torch burns: only its place, colour, reach and strength change, and those are numbers a shader reads.
- It never shines through a wall: it is lit only for a friend the player has a straight line to on the grid, or nearly (0.7 m to either side, so one who stands just round a corner lights the corner). Reach 8 m, falling off with the square of the distance. It fades in and out and changes hands only when dark.
- Proof: shaders shows the same lights at all 25 stages (3 point, 1 hemisphere, 1 directional, 1 spot) and no shader built in the 24 stages of play, with the friend four metres ahead in the maze and the light on ("strength 30, 1.6 m from his feet, reach 8 m"); under the open sky it is dark again.
- Looked at: all 16 pictures, eight scenes on the old and the new code, own torch out in seven of them. Old: a flame, a visor and a glowing disc on a black floor. New: he stands in a pool of warm light, walls, roof and floor lit round him, dark between him and you. Behind three cells of wall and twelve metres round a corner: nothing lit.

**Tests**
- `tests/hostile.mjs` and `tests/shaders.mjs` run in parts; a part that stops is written down as a FAIL and the next one starts. Page starts get 180 s.
- `tests/net.mjs`: the host's goodbye is silenced before he "vanishes"; a stranger with only the PeerJS file knocks in both formats, at the host and at a guest.
- `tests/perf.mjs`: prints the draw calls and the time of the hidden draw, and the made-up friend stays eight metres ahead of the player on foot, also in the maze.
- `tests/hostile.mjs` now also loads `src/network.js` itself in Node, with a made-up Peer and a clock moved by hand.

## dropped
- **`shatter()` and `pickup()` volume, the stale sentences in `design/maze.md` and `src/world.js`**: other packages, as the task says.
- **Short aliases instead of peer ids in relayed messages** (the audit's "later"): not built. A guest now shuts every call, which closes the hole the aliases were for. Guests still learn each other's PeerJS ids.
- **A word for a friend who is pushed out of the waiting line**: none. He reads "The room was closed." It takes four other links arriving while he is still connecting.
- **The leftovers in `main.js` that the UI audit lists as harmless** (`noise` and `abyss` handed to `hud.update`, the `hunted` mode name): left. The first sits three lines above the `touch.setPhase` call that belongs to another package.

## checked
All browser runs through the slot keeper, one browser at a time, software rendering.
- Before any change: `node tests/rules.mjs` "all rules hold"; `node tests/movement.mjs` "all good"; `node tests/hostile.mjs` 32 ok; `node tests/shaders.mjs` 39 ok (72 shaders built behind the start screen, 0 in play); `node tests/net.mjs` 13 ok.
- The new checks against the old code, before the code was changed. Node parts: the step-down 3 of 3 new checks FAIL; the gate 4 FAIL; the door 5 FAIL (2 more hold on the old code too). In the browser, with the old `main.js`, `remotePlayers.js`, `vehicle.js` and `warmup.js`: hostile 45 ok and 16 FAIL, shaders 43 ok and 7 FAIL. The new `tests/net.mjs` on the old code: 16 ok and 1 FAIL (all three of the stranger's links opened).
- After, one run of `JOBS=1 node tests/run.mjs` with everything but `sound`: 29 tests, 372 checks, 0 failed, 1031 s. `rules` 93, `movement` 51, `shaders` 50, `hostile` 61, `net` 17, and the 24 smoke sections 100 (`bridge` printed "skipped": the grid has no bridge rooms yet).
- `shaders` in that run: 72 shaders built behind the start screen, +0 at each of the 24 stages of play, the same lights at all 25 stages, 5 kinds of shadow caster, geometries 768 -> 741 -> 741 after friends, every quality level without a shader built.
- `node --check` on every changed file: no errors.
- Pictures of a friend's torch (a scratch script on top of `tests/harness.mjs`, not in the repo): eight scenes, old and new code, 1280 x 720. All 16 looked at; what they show is under "built".
- Scratch runs outside the repo, for the reproductions under "built": the vendored unpacker in Node; the packet over a real channel on the old and the new code; an old and a new copy in one room, both ways round; the step-down's two faults, and the audit's own fix for the second, as Node scripts; the hidden draw counted on old and new code (4191 and 2279 draw calls).
- `tests/perf.mjs`, old and new code, alone and with a friend: the numbers are in `design/lag-2026-12-25.md`, last section.

## notVerified
- Anything on a real graphics card: what the lent light costs and how it looks there, whether the wiped frame at a resolution step was ever visible, the step-down on a slow machine. The logic of the step-down is tested in Node only.
- Two real machines: a link that really takes fifteen seconds to open, JSON links between two different browsers (only Chromium ran here, no Firefox or Safari), a real home network without a clipboard.
- A real phone: the turn hint after the room message was run in a 180 x 320 page with `?touch`.
- Fullscreen in a real window: the check ran in the headless browser, where fullscreen opens without a visible window.
- The friend's torch with two or three friends at once, and with a friend in the swing cave or the climb: one friend in the maze was run and looked at.
- Nobody has played a room between two people.

## wiring
Hunks for files of other packages. This package runs without each of them.

1. `src/world.js` (the lead). Name the relic's light, so that `main.js` need not find it by where it hangs. Until then `main.js` takes the one point light that is not on the camera. If a second such light is ever added at load, this hunk is needed (and every shader then counts four point lights: `tests/shaders.mjs` prints the count).
   - old: `  const relicState = { pos: new THREE.Vector3(rx, ry + 2, rz), taken: false };`
   - new: `  const relicState = { pos: new THREE.Vector3(rx, ry + 2, rz), taken: false, light: relicLight };`
2. `src/mazeRun.js` and `src/playerOnFoot.js` (the lead, bridge rooms). The other half of the three agreements; my half is in and tested with stand-ins.
   - `friendFell(id, at)`: `at` is the edge as a `THREE.Vector3`, or null. It is a vector `main.js` uses again for the next message: copy it to keep it. `main.js` lets a `fell` through only in chapter 2, from a sender whose place is `maze`, one per sender in five seconds.
   - `onFell(id, at)`: call it with the edge (a `Vector3`) or without. It is sent with the place rounded to 0.1 m, and not sent while a friend's `fell` is being handled.
   - `playerFell(at)`: called with `foot.fellAt` in the frame in which `foot.fell === 'drop'`. No "You fell" line is shown then. Until `playerFell` exists such a fall shows nothing.
3. `src/tuning.js` (the lead). The friend's torch has its numbers at the top of `src/remotePlayers.js`: `LAMP = { colour: 0xffa257, power: 36, reach: 8, decay: 2, far: 150 }`. They can move to `TUNE.maze` if every feel number should be in one place.
4. `design/handover.md` (the lead), the publish step: `PREFIX` in `src/network.js` is `aetheris-cd-v3-` now. The bridge rooms change the maze, so it must be raised once more before the next publish.
5. `README.md` (TEST-FIX), line 35: "Click the room tag (top right)". On a phone the room name is at the top left. Suggested: "Click the room name at the top".
6. `style.css` (UI-FIX), as agreed: `#solo` has no class `primary` while `#continue` shows, and needs a look for that.
7. `tests/smoke.mjs` (TEST-FIX): nothing has to change. Section `hostleft` could also read `__aetheris.G.mode === 'solo'` after the host's goodbye.

For the lead to look at himself:
- **The friend's light is light for the eye only.** Your beasts do not see it, as they never saw his flame. Now that it lights the walls round you, a player may expect a Watcher to see him standing in it.
- **The save when the host leaves** is written at once and replaces an older solo save, if the one left behind is in chapter 2 or 3.
- **The pictures** of the friend's torch are in `tests/shots/friend/` of this worktree (not in git): `before-*` and `after-*`, eight scenes.
