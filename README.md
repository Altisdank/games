# AETHERIS: The Chrono-Drift

Game 1 of a trilogy. Year 2480: **The Sundering** lifted Earth's oceans into the sky and dropped its cities into fog-choked trenches. You wake in a frost-covered cockpit in a hanging cliff-station, flip three switches, and launch.

Three chapters: fly the canyon and rope-swing through the drowned city to the Anchor Shard; drop into the Hollow Below and cross its walled maze, where Watchers see your torch and the Blind hear your steps; climb out, call your skiff and fly the shard up to the Core Anchor.

Three.js r187, plain ES modules, **no build step**. The same files run on GitHub Pages, in Electron (Windows `.exe`) and in Capacitor (Android / iOS).

## Play

```bash
npm start          # http://localhost:8080  (or open with any static server)
```

| | Keyboard / mouse | Touch |
|---|---|---|
| Ignition | click the holo-switches or `1` `2` `3` | tap them |
| Fly | `WASD` / arrows | left stick |
| Drift | `Space` (hold) | DRIFT |
| Flow boost | `Shift` | FLOW |
| Acoustic scanner | `Q` | SCAN |
| Sonic pulse cannon | click or `X` | SONIC |
| Exit / board skiff | `E` | EXIT / BOARD |
| On foot | click to capture mouse, `WASD`, `Shift` run, `Space` jump (hold for longer) | stick, RUN, JUMP, drag right side to look |
| Rope swing (only in the enclosed dark) | hold `R` or right mouse; `Space` reels in | ROPE, then JUMP |
| Torch / sneak | `F` / hold `Ctrl` or `C` | TORCH / SNEAK |
| Pick up / throw a stone (maze) | `E` / hold click or `G`, let go to throw | PICK UP / THROW |
| Call the skiff (open sky only) | `V` | CALL |
| Final flight | `Space` climb, `C` sink | UP / DOWN |
| Mute | `M` | SOUND button |

## Multiplayer with a friend

1. Publish to GitHub Pages (below) and open the URL.
2. **Create Room** → you get a 4-letter code. Click the room tag (top right) to copy an invite link (`…/?room=ABCD`).
3. Your friend opens the link (or types the code) and presses **Join Room**.

It is peer-to-peer WebRTC via PeerJS; the public PeerJS broker is only used for the initial handshake. Two tabs on one machine can test sync with no internet at all by adding `?net=local` to the URL.

## Deploy to GitHub Pages

Push this folder to a repo, then *Settings → Pages → Deploy from branch → `main` / root*. Nothing to build.

## Windows `.exe`

```bash
npm install
npm run desktop        # run in Electron
npm run build:win      # dist/AetherisChronoDrift.exe (run on Windows, or Linux/macOS with Wine)
```

## Android / iPhone

```bash
npm install
npm run cap:add:android   # once   (needs Android Studio)
npm run android           # sync + open Android Studio
npm run cap:add:ios       # once   (needs a Mac with Xcode)
npm run ios
```

## Layout

```
index.html  style.css        page, HUD, lobby
src/main.js                  bootstrap, game loop, camera, story triggers, net glue
src/world.js                 terrain, sky-oceans, station, gates, crystals, drowned city, atmosphere
src/vehicle.js               Aether-Skiff mesh + hover-drift physics + Harmonic Flow
src/playerOnFoot.js          first-person controller, rope swing, shadow-casting plasma torch
src/story.js                 objectives, marker, hints, chapters, checkpoints, ending
src/hollow.js                the Hollow Below, the hatch and the Core Anchor
src/maze.js                  the maze grid (pure data): sight lines, sound distances, paths, design checks
src/mazeRun.js               one run through the maze: checkpoints, guidance, warnings, ambience
src/stalkers.js              Watchers and the Blind: see / hear, patrol, investigate, chase, search
src/stones.js                stones to pick up and throw
src/tuning.js                movement, rope, stealth and hint numbers
src/tools.js                 acoustic scanner, sonic pulse cannon, shockwave post-pass
src/audio.js                 procedural music + SFX (Web Audio, no asset files)
src/network.js               PeerJS rooms (star topology) + local test transport
src/remotePlayers.js         snapshot interpolation of other players
src/input.js  src/touchControls.js   keyboard/mouse + auto-detected touch UI
src/hud.js                   HUD + radio script (Vesper, the Lamplighter)
vendor/                      three.js r187, postprocessing addons, peerjs (so it works offline)
electron/main.cjs            desktop shell          capacitor.config.json   mobile shell
tests/smoke.mjs              headless end-to-end test (npm test; SMOKE_GPU=1 for the real GPU)
```
