# AETHERIS: The Chrono-Drift

Game 1 of a trilogy. Year 2480: **The Sundering** lifted Earth's oceans into the sky and dropped its cities into fog-choked trenches. You wake in a frost-covered cockpit in a hanging cliff-station, pull three levers, and launch.

Three chapters: fly the canyon and rope-swing through the drowned city to the Anchor Shard; drop into the Hollow Below and cross its walled maze, where Watchers see your torch and the Blind hear your steps; climb out, call your skiff and fly the shard up to the Core Anchor. The maze is a horror game: sudden scares, shaking and flashing (the settings can turn most of that down).

Three.js r187, plain ES modules, **no build step**. The same files run on GitHub Pages, in Electron (Windows `.exe`) and in Capacitor (Android / iOS). The game starts in English; Swedish is a button on the start screen and on the pause screen.

## Play

```bash
npm start          # http://localhost:8080  (or open with any static server)
```

| | Keyboard / mouse | Touch |
|---|---|---|
| Ignition | click the levers or `1` `2` `3` | tap them |
| Fly | `WASD` / arrows | left stick |
| Drift | `Space` (hold) | Drift |
| Flow boost | `Shift` | Flow |
| Acoustic scanner | `Q` | Scan |
| Sonic pulse cannon (silent in the maze) | click or `X` | Sonic |
| Step out of the skiff / board it | `E` | Exit / Board |
| On foot | click to capture the mouse, `WASD`, `Shift` run, `Space` jump (hold for longer); the arrow keys turn | stick, Run, Jump, drag the right side to look |
| Rope (only in the enclosed dark) | hold `R` or the right mouse button; `Space` reels you up | hold Rope; Climb reels you up (press it, or slide the thumb on to it) |
| Torch | `F` | Torch |
| Sneak | hold `C` | Sneak (stays on until tapped again) |
| Pick up a stone / throw it (maze) | `E` / hold left click or `G` to aim, let go to throw | Pick up / hold Throw, drag to aim, let go |
| Call the skiff (open sky only) | `V` | Call |
| Final flight | `Space` climb, `C` sink | Up / Down |
| Pause | `P` or `Esc`; `P`, `Enter` or a click goes on | the pause button, top right |
| Sound on or off | `M` | on the pause screen |

- **Ctrl and fullscreen.** `Ctrl+W` closes a browser tab and a page cannot stop it. So the game asks for fullscreen on the click that starts it, locks `W` and `Ctrl` where the browser can (Chrome, Edge), and asks before the page is left during play. `Ctrl` sneaks only while that lock holds; otherwise it only says "Sneak with C".
- **Pause.** Alone, the game also pauses when the window loses focus. In a room only a pause you ask for holds: your creatures stand still, your friends play on and are told.
- **Settings**, on the pause screen and under "Comfort and settings" on the start screen: less shake and flashing (follows the system's reduced-motion setting until you choose), captions for the creatures' sounds, tap `C` to start and stop sneaking instead of holding it, volume, look speed, sound, microphone, language. They are kept in the browser between visits.
- **Saved run.** A solo game saves itself on the way down into the Hollow, at every checkpoint in the maze and under the open sky. "Continue where you were" on the start screen picks it up; it is not offered to someone who comes by an invite link, and it is cleared when the game is finished. It lives in this browser only.
- **Microphone** (optional, off until you turn it on in its panel): talk out loud in the maze and the creatures hear you. Only the loudness is read; nothing is recorded, stored or sent. Browsers allow it only on https or localhost.

## Multiplayer with a friend

1. Open the public page, https://altisdank.github.io/games/aetheris/.
2. **Create a room** → you get a 4-letter code. Click the room line at the top of the screen to copy an invite link (`…/?room=ABCD`).
3. Your friend opens the link (or types the code) and presses **Join**.

Up to four play in one room (Co-op, or Clash, where sonic pulses shove each other's skiffs). Each player meets their own creatures.

It is peer-to-peer WebRTC through PeerJS: the players' browsers connect straight to each other, so **the host and each guest can see each other's internet address**. Play with people you trust. PeerJS's public broker introduces the players, a public STUN server helps them find each other, and PeerJS's relay servers carry the link when no direct one can be made. Two tabs on one machine can test sync with no internet at all by adding `?net=local` to the URL.

## Deploy to GitHub Pages

The public page is the folder `aetheris/` on the branch `main` of this repo; the root of `main` is the start page for all the games. Never push this branch there: it is published by copying, and only when the owner says yes. The steps are in `design/handover.md` under "Where things are".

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

`android/` and `ios/` are made fresh by `cap add` and are not in the repo. For the optional microphone, add these by hand once after each `cap add`; without them Android refuses without asking, and iOS closes the app:

- `android/app/src/main/AndroidManifest.xml`, inside `<manifest>`:
  ```xml
  <uses-permission android:name="android.permission.RECORD_AUDIO" />
  <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
  ```
- `ios/App/App/Info.plist`, inside `<dict>`:
  ```xml
  <key>NSMicrophoneUsageDescription</key>
  <string>Only if you turn it on: the creatures hear how loud you talk. Nothing is recorded or sent.</string>
  ```

Neither has been tried on a phone.

## Tests

```bash
npm test                              # everything, two at a time (JOBS=1: one at a time)
node tests/run.mjs maze climb rules   # only these parts
SMOKE_ONLY=coop npm run smoke         # one part of the game, output as it goes
npm run shots -- sniff                # pictures of the creatures, one group
```

`npm test` is `tests/run.mjs`: every part in its own process, one summary at the end, exit code 1 if anything failed.

| Part | What it checks | Needs |
|---|---|---|
| `rules` | what the creatures sense and do: sight, hearing, near misses, lures, fairness after a retry | Node only, seconds |
| `movement` | walking, rope and climb at three frame rates, the texts, checkpoints, the saved run | Node only, seconds |
| `shaders` | no shader is built during play, and the lights never change in number or kind; the automatic quality step-down | a browser |
| `hostile` | a broken, old or hostile player cannot stop the game, change its rules or take its goals | a browser |
| `net` | two and three players over real WebRTC, with a PeerJS broker on this machine | a browser and the npm package `peer` |
| `sound` | how loud each sound is against its table, clipping, silence, missing files | a browser |
| `ui` | the start and pause screens, the settings, captions, the keys of the end card, touch | a browser |
| smoke sections | the game itself, played through the real keys and buttons: `lobby drive trench fissure relic` (chapter 1), `swing maze pause watcher sneak stones caught run climb sky bridge` (chapters 2 and 3), `swedish broken waits mic`, `coop coopmaze hostleft` (two players, over a local channel and a stand-in for PeerJS), `phone phonemaze` | a browser |

- **A browser** is Playwright with its Chromium, installed outside this folder (`npm i playwright`, `npx playwright install chromium`) and found through `NODE_PATH`. `CHROMIUM` names another browser binary. `peer` is installed the same way; without it `net` is left out and the summary says what it needs.
- **Graphics.** Without a graphics card the browser renders in software: slow, and it says nothing about speed on a real card. `SMOKE_GPU=1` uses the machine's own card (Windows, Direct3D 11). On four cores without a card the whole run takes about 7 minutes two at a time and about a quarter of an hour with `JOBS=1`; a third browser at once makes waits time out.
- **Waits** are measured in game time, so a slow machine is not a failure. A game that stands still (paused, or no frame for a minute) ends a wait at once and says so; the section `waits` checks that.
- **The smoke test never proves the warm-up**: between pictures it lets only about one drawn frame a second through, and the warm-up's own drawing goes through the same gate. `tests/shaders.mjs` proves it: it draws every frame and counts each shader that is built.
- **Pictures.** The smoke test writes to `tests/shots/`, `npm run shots` (`tests/maze-shots.mjs`: the groups `stare sniff watcher chase fear catch dark bridge`, `REDUCE=1` for reduced motion) to `tests/shots/maze/`. Look at them: a picture is the only check of how something looks. `bridge` leaves itself out, in both, until the bridge rooms are in the maze.
- **`tests/perf.mjs` measures, it does not test**, and is not part of `npm test`: `node tests/perf.mjs <folder of the game> <port> [low|high]` counts the shaders built, the lights, the draw calls and the longest frame after each thing that used to freeze the game. The counts before and after the lag work are in `design/lag-2026-12-25.md`.
- **Settings** are listed at the top of `tests/harness.mjs`, `tests/smoke.mjs` and `tests/run.mjs`.

What no test here can tell: how anything sounds, a real phone, a real microphone, a real graphics card, two real networks, and `Ctrl+W` in a real browser window.

## Layout

```
index.html  style.css        page, HUD, start screen, pause screen
src/main.js                  bootstrap, game loop, camera, pause, net glue
src/world.js                 terrain, sky-oceans, station, gates, crystals, drowned city, atmosphere
src/vehicle.js               Aether-Skiff mesh + hover-drift physics + Harmonic Flow
src/playerOnFoot.js          first-person controller, rope swing, the torch
src/hands.js                 the player's own hands: torch and stone
src/story.js                 objectives, marker, hints, chapters, the saved run, ending
src/hollow.js                the Hollow Below (swing cave, maze, climb shaft), the hatch and the Core Anchor
src/maze.js                  the maze grid (pure data): sight lines, sound distances, paths, design checks
src/mazeRun.js               one run through the maze: checkpoints, guidance, warnings, lessons, ambience
src/stalkers.js              Watchers and the Blind: see / hear, patrol, investigate, chase, smell, search
src/creatures.js             their bodies, jaws and saliva, and the hand that grabs
src/shots.js  src/fear.js    the two close-ups (first scare, caught); the player's heart, breath and voice
src/stones.js                stones to pick up and throw
src/tuning.js                movement, rope, stealth and hint numbers
src/tools.js                 acoustic scanner, sonic pulse cannon, shockwave post-pass
src/look.js                  the art kit: palette, painted textures, ink shaders, the screen pass
src/scenePass.js  src/quality.js  src/warmup.js   edge smoothing; the automatic step-down; every shader built before play
src/audio.js                 music computed in code; the creatures and the maze from recorded sounds, with a computed stand-in for each
src/sounds.js                which recorded sounds, how they are cut together and how loud
src/mic.js                   the optional microphone
src/network.js  src/netGuard.js   PeerJS rooms (star topology) + local test transport; the gate every incoming message passes
src/remotePlayers.js         snapshot interpolation of other players
src/input.js  src/touchControls.js   keyboard/mouse + auto-detected touch UI
src/hud.js                   HUD + radio script (Vesper, the Lamplighter)
src/menu.js  src/comfort.js  src/panel.js  src/settings.js   start screen, settings, dialogs, the player's choices
src/i18n.js  src/credits.js  src/soundCredits.js   English and Swedish; who made what
assets/audio/game/           the finished sounds (raw/ is the sources, never published)
scripts/                     build-www.mjs (the phone build's folder), cut-sounds.mjs (raw clips to finished sounds)
vendor/                      three.js r187, postprocessing addons, peerjs (so it works offline), their licences
electron/main.cjs            desktop shell          capacitor.config.json   mobile shell
tests/                       see Tests
design/                      the notes: handover.md first
```
