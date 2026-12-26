# Aetheris: handover (work moved to a cloud session, 2026-12-23)

Read this first, then `design/pause.md` (the builders' notes, newest at the end). Keep this file current: while the work is in the cloud it stands in for the note on the owner's PC.

## STATUS 2026-12-25, evening: read this before the brief
The second cloud session took over at commit `7d5d167`. What it has done is pushed on `aetheris-source` up to the commit that changes this file; the git log has the detail.

**Done and pushed**
| What | Where it is written down |
|---|---|
| The whole test suite run on the merged game, and what failed mended: one shader was still built in play (the shadow shader for the terrain), four checks tested rules the game had since changed, and the real-network test ran for the first time | commit `d239116` |
| The lag measured before (`4ba7c48`) and after, alone and with a simulated friend: 36 and 59 shaders built during play before, none now; a second cause of long frames found and mended (the warm-up drew without edge smoothing) | `design/lag-2026-12-25.md` |
| Every row of the review marked built or not, by eight agents that had built nothing: 249 built, 28 partly, 14 not built, 17 cut. They also listed about ninety new defects | last column in `design/review-2026-12-23.md`, evidence in `design/audit-2026-12-25/` |
| The bridge rooms (wishes 12 to 14), first build: two rooms, the lure over the edge, the fall, the fury, your own fall, creaking planks | `design/bridge.md` ("As built"), `tests/bridge.mjs` |
| Two new picture prompts for the owner; the first (the maze corridor) was given to him in the chat | `design/chatgpt-prompts.md` |

| Every builder's package merged, on top of the rooms: maze, sound, core, screen and keys, tests, creatures, and the maze's new look (the cellars of a drowned city) | `design/build-2026-12-25/fix-*.md`, `art-maze.md` |
| The ending, finished (2026-12-26): the shard set in its crack, rings that lock, what followed you up and falls past you, the sea drawn apart over stars, a theme, six or eight lines, a skip, a card that says The end. Two reviewers who had built nothing; what they found is mended. NOT on the public page yet: that needs the owner's yes. Nobody has listened to it | `design/ending.md`, `design/build-2026-12-25/ending-*.md`, `tests/finale.mjs`, `tests/ending-shots.mjs` |
| Three second looks by agents that had built nothing (bridge rooms, core and screen, maze with sound and art) and their findings mended | `design/bridge.md` (last section), the commit messages |

| A first-time player's walk through the whole game by an agent that had built nothing, and its findings mended in five packages: the maze's looks (round 3), the drowned city as a street with a story, help and ending, the title plate, the close-ups and the hand with the stone | `design/build-2026-12-25/art-maze.md`, `world-looks.md`, `flow.md`, `close-ups.md` |
| A last second look at those packages, four defects mended: a player could be locked in the fissure after sliding into it at high speed, the planks lesson was lost after a retry, a Stare's head went through a steel shutter, and in co-op the fissure's line vanished when a friend took the shard | commit messages |

**The tests**: `node tests/run.mjs` runs everything (36 parts). The last run of the whole suite was on the finished game, in two halves at the same time: 36 parts, 876 checks, 0 failed (commit `4fdffd9`). After it the owner decided that a fall off the bridge while chased counts as taken, that furious beasts can smell you (24 m, with a text), and that being taken still ends the fury; built, and the Node tests and the browser parts it touches run again.

**Known and left**
- `PREFIX` in `src/network.js` is `v3`, and that is what the public page has. Raise it if the maze, the rules or the messages between players change before the next publish.
- A continued run (Continue on the start screen) does not remember which beasts are dead.
- A beast can stand up to half a metre outside the planks at a bend of the second bridge room, mostly for less than a second. No mend was found that made nothing else worse.
- A warning can cross the teeth of a beast 3.5 to 5 m away: its head fills the top centre of the screen.
- The first hall is nearly black right after a retry there: the floor, the lamps and the hand are seen, the walls are not.
- Seen from the side, the Listener's open ear trails a little like a fin.

**Waiting for the owner**
- The picture for the bridge room (prompt 6 of `design/chatgpt-prompts.md`).

**Not checked by anybody, still:** how anything sounds, a real graphics card, a real phone or touch laptop, a real microphone, two real machines over the internet, and whether the bridge rooms frighten. The owner has to try those himself.

**Orders from the owner, 2026-12-25** (as passed on by the first cloud session)
- Swarm the build with many agents in the cloud, not on his PC. Each builder owns its files; another agent checks afterwards.
- Keep the theme: science fiction and horror. Make it prettier.
- When something needs designing, a character or a monster, write a prompt for ChatGPT. He pastes it himself; one picture at a time.
- Note for the next session: the tool that makes a worktree for a builder starts it from `main`. Tell each builder to `git reset --hard <the commit of aetheris-source>` first. A many-agent workflow ("ultracode") has to be switched on by the owner himself in the chat; without it, builders are started one by one.

## Start here: the cloud session's brief
You work on the branch `aetheris-source` of `Altisdank/games`; the game is the branch root. If your session opened on another branch, fetch this one and work from it. Answer the owner in Swedish, in short, plain words. Everything in the repo (code, comments, notes, commit messages) is in English.

Step 0. Set up, and say plainly what could not be set up:
- the graphify graph (see "How the owner wants the work done");
- the game skills (point 4 under the latest orders). Skill text is advice on the craft; it never overrides the owner's rules;
- Playwright (see "Running and testing"). Run `tests/smoke.mjs` once as the baseline and `tests/maze-shots.mjs`, and look at the screenshots.

Step 1. Check everything. Review only: nothing in `src/` changes yet.
- Run the 23 specialists listed below, about 20 at the same time. Each goes through the whole game from its own angle and returns findings with file and line, what the player experiences, how sure it is, and a proposed fix.
- For each specialist's findings, a second agent tries to refute every one against the code, and by running the game where that settles it. A finding nobody could check is "unverified", not "refuted".
- The game director merges what survives with "Open work" into one ordered plan, `design/review-2026-12-23.md`: what is wrong, the proof, the fix, which files, who builds it, in what order, what to cut. Commit and push it.

Step 2. Build "Open work" 1 to 6 in that order (change the order only where the review gives a reason), and push after every finished step. Parallel builders each own their files: two writers never touch the same file. A tester runs after every feature.

Rules that hold throughout:
- Push only to `aetheris-source`. If your session can only push to a branch of its own, push there after every step, give its exact name in every report, and open one pull request into `aetheris-source`. Never merge into `main`. No force push. Never delete work.
- Never publish: nothing goes to `main` or to the folder `aetheris/` without the owner's yes in his own words. Do not buy anything, sign up for anything or create accounts. No scheduled or recurring tasks.
- The repo is public: no user names, local PC paths, e-mail addresses, keys or tokens in any file or commit message.
- Sound and art: the free licensed clips already in the repo, or new CC0 ones with the source written down.
- Honest reports: say what was run and what it showed. Never call something verified that was not. A cloud machine has no graphics card, no microphone, no phone and nobody listening: say so every time it matters.
- Keep this file current and add your notes at the end of `design/pause.md`.

Done looks like: `design/review-2026-12-23.md` is pushed; "Open work" 1 to 6 is built, tested and pushed step by step; a final report in Swedish gives the branch and commit, what was verified and how, what nobody could verify, and says the game is ready to be pulled home to his PC. If you need a decision from him, ask one short question in Swedish with your recommendation, and carry on with everything that does not depend on it.

## The owner's latest orders (2026-12-23): these come first
His words:
- "det är viktigt att det läggs upp på GitHub när det uppdateras"
- "jag vill att du ska kolla över allting med modellen du har. Alla skills du behöver och allt du kan tänka dig användas ska användas nu. Alla subagenter du kan tänka dig att du behöver, ifall du vill ha 20 stycken samtidigt, det spelar ingen roll. Kör på det. En game developer, en game critic, en game director, en whatever. Bara kör en till varje skill"
- "Starta alla subagenter via molnet givetvis, så att du inte använder dig av subagenter eller ens använder min dator i det här projektet, alltså Atheris. Utan använd nu molndelen."

What that means:
1. Everything for Aetheris runs in the cloud: every subagent and every test. His PC is not used; the chat there only passes on his orders and pulls the finished game home.
2. Push to GitHub after every finished step, not only at the end.
3. Start by checking everything. Run about 20 specialists at the same time, one per specialty (list below), each going through the whole game from its own angle: code, design notes, tests and screenshots. He set no limit: 20 at once is fine. Run them on the strongest model you have; he asked for the check to be done "med modellen du har", not handed down to cheaper models.
4. One skill per specialist. His game skills are the public plugin `gamedev` from the marketplace `gamedev-skills/awesome-gamedev-agent-skills` on GitHub. Install it if your session can; otherwise clone that repo outside the project and have each specialist read the matching `SKILL.md` before it starts (begin with its `router` skill). His other skills and his custom agents are only on the PC: where there is no skill, give the subagent the specialty as its role.
5. Before a finding counts, a second agent tries to refute it. The game director then merges what survives with "Open work" below into one ordered plan in `design/review-2026-12-23.md`. Push it.
6. Then build with parallel builders that each own their files, then tester, critic and sound check, pushing after each step.

The specialists, one subagent each (matching `gamedev` skill in brackets):
1. Game director: is it one whole, what matters most, what to cut.
2. Gameplay programmer: correctness, edge cases, softlocks across `src/` [`game-loop`].
3. Performance engineer: the freezes and the lag [`performance-optimization`].
4. Co-op and network engineer: PeerJS rooms, state sync, join and leave, what a second player costs.
5. Input engineer: keys, Ctrl+W, pointer and keyboard lock, touch [`input-systems`].
6. Creature AI designer: sight, hearing, sniffing, chase, fairness, the fury after a death [`game-ai`, `ai-behavior-trees-utility-ai`].
7. Level designer: the maze, checkpoints, the new bridge rooms [`level-design`].
8. Horror pacing director: dread, the first scare, the near misses, the rhythm of tension and rest.
9. Art director: the whole look against "much prettier" [`game-visuals`].
10. Creature artist: silhouettes, jaws, drool, the grabbing hand.
11. Lighting, materials and shaders: torch, darkness, the plastic close-ups, the pulse [`threejs-materials-lighting`, `shader-programming`].
12. Camera and game feel: first-person camera, shake, the scare and catch shots [`camera-systems`, `game-feel`].
13. Movement and physics: rope, ledges, collisions, getting stuck [`physics-tuning`].
14. UI and UX designer: menu, HUD, hints, obvious pick-up and throw, the microphone panel [`game-ui-ux`].
15. Accessibility: reduced motion, flashing and shake, contrast, play without sound.
16. Phone and touch: layout, controls and speed on a phone.
17. Sound designer: the sound plan from `design/sound-final.md` [`audio-design`].
18. Sound engineer: levels, clipping, loops, the limiter, measured.
19. Privacy and security: the microphone, PeerJS data, anything a stranger in a room could abuse.
20. QA tester: run the tests, extend them, hunt softlocks and broken saves [`web-game-playtest`, `save-systems`].
21. Harsh first-time player: clear, fair, frightening, fun to move?
22. Writer: every text in English and Swedish, the radio lines, the tone.
23. Release checker: licences, credits, what ships to the public page.

## How the owner wants the work done
- He writes Swedish and is answered in Swedish: short, plain words. The game starts in English; Swedish is a choice inside the game (`src/i18n.js`, `data-sv` / `data-en`).
- Nothing is published without his yes. Tell him when a build is ready and wait for his answer.
- He moved the work to the cloud to use many subagents at once. Give each one its own files so two writers never touch the same file, and keep the hard parts (new mechanics across files, bugs with an unclear cause) for the strongest model.
- Before he is told a build can be played: a tester (smoke test and screenshots), a harsh first-time-player critic, and a sound check. Say plainly what nobody could verify (nobody hears the sound; no real phone; no real microphone).
- Sound: a sound plan first, then a second pair of eyes on the plan and on the result. Real free clips before sounds computed in code. Name the creators in the game.
- Commit and push to `aetheris-source` as you go. When the game is finished he wants it brought back to his PC: that is a pull of this branch into his local folder, done by a chat on the PC.
- `graphify-out/` is git-ignored, so build the graph first: `pip install graphifyy`, then `graphify update .`; query it before changes and update it after. If it cannot be installed, say so.
- His shared board, diary, notes and sound library are on his PC and cannot be reached from the cloud. Say so once and carry on.

## Where things are
- Source: branch `aetheris-source` of `Altisdank/games`. The game is the branch root: `index.html`, `style.css`, `src/`, `vendor/` (three.js), `tests/`, `design/`, `assets/`.
- Public page: https://altisdank.github.io/games/aetheris/ is the folder `aetheris/` on `main` (GitHub Pages). It shows the state of commit `7b72464`, published 2026-12-25 on the owner's yes (`f3630c9` on `main`). It starts in English for everybody, as he asked. A new publish needs a new yes.
- To publish (only on his yes): copy `index.html`, `style.css`, all of `src/`, all of `vendor/` and `assets/audio/game/` into `aetheris/` on `main`. Never `assets/audio/raw/`, `design/` or `tests/`. Other games live on `main` too: touch only `aetheris/`.
  - Copy `vendor/` whole, with both licence files, every time: the copy there only holds what an earlier version used, so a new three.js add-on would work in every test here and stop the public page. If it is ever pruned, keep `peerjs.min.js`: nothing imports it, but `index.html` loads it with a script tag.
  - If the maze, the messages between players or the rules have changed since the last publish, `PREFIX` in `src/network.js` must have a new number, so that a friend with an old copy gets "no room found" and not a different maze.
  - Then open the public page once and look at the console: no missing file, no error.

## The game now
Three.js, no build step, PeerJS for co-op. You wake in a skiff, fly to the sunken city, go on foot (rope and ledges) and enter the hollow: a walled maze seen through your own eyes. Spec: `design/maze.md`. Look: `design/art.md`. Scripted scares: `design/scares.md`.
- Two kinds of creature (`src/creatures.js`, `src/stalkers.js`, numbers in `src/tuning.js`): the Stare (Watcher) sees your torch; the Listener (Blind) has no eyes and hears. Both are tall and gangly with big drooling jaws. They can come to an arm's length and sniff you: stand still and silent and they leave.
- Torch on and off, sneak, run, stones to pick up and throw as a lure, checkpoints (`src/mazeRun.js`, `src/stones.js`, `src/playerOnFoot.js`).
- Fear (`src/fear.js`, `src/look.js`, `src/shots.js`): heartbeat by distance, a thin red pulse at the screen edges on every beat while one lurks near, panting and whimpers, the first scare (the view turns to the face, a clawed hand grabs from the side, the screen shakes, you are dragged toward the bars) and a catch shot where the jaw fills the screen.
- Optional microphone (`src/mic.js`): off until the player turns it on; only the loudness is used; talking is heard by the creatures. Browsers allow it only on https or localhost.
- Sound: 52 clips cut from free recordings (`assets/audio/game/`, makers named in the game), each with a computed fallback (`src/audio.js`, `src/sounds.js`, `src/fear.js`). Nobody has listened to any of it.
- Tests: `node tests/run.mjs` runs everything (about 30 parts: the smoke sections and `rules`, `movement`, `bridge`, `shaders`, `hostile`, `net`, `sound`); `tests/maze-shots.mjs` takes the creature pictures; `tests/perf.mjs` counts shaders, lights and draw calls.

## What the owner asked for (everything, in his order)
1. Much prettier: design and graphics, everything.
2. The rope (hold to swing) works "somewhat": it should work better.
3. A real maze with walls, seen ahead like tunnel vision, in first person.
4. Light is a must, but an enemy that sees the torch sees you, so you have to put it out.
5. Pick things up from the ground and throw them to change where the enemies go.
6. The enemies that do not see, hear. Hold Shift to run and hold a key to sneak; while you sneak they do not hear you unless you are close.
7. Creepy enemy sounds. It should feel uneasy to be in there, most of all when you first come in.
8. Creatures much scarier: long, thin, gangly beasts with big drooling jaws. You hear them breathe when they are near. They can come very close without seeing you, and then you must be dead quiet.
9. Optional: the laptop microphone, so that talking is heard by them.
10. The first scare shakes the whole screen, grabs you and shows how frightened the character is.
11. The pulse, "dunk, dunk, dunk", seen around the screen as if the screen were his eyes, every time a monster lurks in the dark. He moans and pants, most the first time, and breathes heavier every time an enemy comes.
12. BUILT 2026-12-25, first build, played by nobody: big rooms in the maze where you cannot see far, with something to cross, such as a narrow bridge over a drop. You must sneak across or they come and take you.
13. BUILT 2026-12-25, first build, played by nobody: throw things down the drop so that a beast follows, falls and dies. The others hear it, are furious that their friend died, and want you even more.
14. Picking up and throwing must be obvious (he reminded us twice).
15. MENDED AS FAR AS CAN BE MEASURED HERE (no shader is built in play any more; `design/lag-2026-12-25.md`); his own PC has to say whether the freezes are gone: the game lags a lot, most of all with two players.
16. BUILT 2026-12-25 (C sneaks; Ctrl only while the browser has handed over the keyboard); a real Ctrl+W in a real window is untested: Ctrl+W (sneak and forward) makes the browser ask to leave the page.

## Open work, in order
1. **Ctrl+W.** BUILT 2026-12-25 (C sneaks; Ctrl only while the browser has handed over the keyboard; fullscreen comes back after a pause; P pauses, Enter or a click goes on). Real Ctrl+W in a real browser window cannot be tested here. The old note: A page cannot stop Ctrl+W. Make C the sneak key in the game and in every text (EN and SV); allow Ctrl only in fullscreen with the keyboard locked; keep the leave-page question during play. The plan with line numbers is at the end of `design/pause.md`.
2. **Lag.** BUILT 2026-12-25, not yet measured after the merge. The old note: Measured headless on his PC (8 GB RAM, RTX 3050): the steady frame rate was fine there (over 200 fps), but the game froze 3.1-3.4 s when a friend joined and 1.6-1.9 s when stepping out of the skiff, and the shader programs grew from 35 to 91 during a run. Likely causes are listed at the end of `design/pause.md`: a SpotLight on every remote skiff, lights switched with `visible`, antialias wasted behind the composer, DOM writes every frame, nothing disposed when a friend leaves, no automatic quality step-down. Not measured: weak graphics, a phone as the second player (he tried the game on his phone the same day), two real machines. Fix the causes, add a quality step-down that reacts to a low frame rate, and prove it with counts (shader programs, lights, draw calls, compile hitches): frame rates from a cloud machine without a graphics card say nothing about his PC.
3. **Bridge rooms** (wishes 12 to 14). BUILT 2026-12-25, first build (`design/bridge.md`, "As built"). The old note: Design first: the rooms, the bridge, the drop, where the stones lie, how a beast is lured over the edge, what "furious" changes in the others. Then build, then test. `tests/maze-shots.mjs` already has a `bridge` slot.
4. **Real sounds.** BUILT 2026-12-25, measured, heard by nobody. The old note: The 50 chosen clips are in `assets/audio/raw/`; the list and treatment are in `design/sound-final.md` (read `assets/audio/README.md` first). The last sound check (`design/soundcheck-round4.md`) was applied as gain changes but never measured again, and nobody has listened. Torch, pick-up and throw, checkpoint and "caught" have no clips yet.
5. **Looks the critic still found weak** (first pass BUILT 2026-12-25, not judged after the merge) (`design/critic-round4.md`): the grabbing hand is smooth and puppet-like; lit close-ups of face and jaw look flat tan, like plastic; the eyes sit mostly off screen in the catch shot; the shake may still be small in real play.
6. **Never verified:** a real microphone on the https page, a real phone and the touch layout, a full playthrough from start to end, sound by ear, co-op between two real machines.

## Running and testing
- `PORT=5175 node tests/serve.mjs` serves the folder (no dependencies).
- `tests/smoke.mjs` and `tests/maze-shots.mjs` need Playwright. Install it outside the repo (`npm i playwright`, `npx playwright install chromium`), point `NODE_PATH` at that `node_modules`, and leave `CHROMIUM` unset unless a specific browser binary is needed. Without `SMOKE_GPU=1` they render in software (SwiftShader), which is what a cloud machine has: the full smoke test took 6 minutes with a graphics card and will take much longer without one. `SMOKE_QUICK=1` skips chapter 1.
- `tests/perf.mjs` was written for his Windows graphics card (`--use-angle=d3d11`): change the flags before using it elsewhere.
- Screenshots go to `tests/shots/` (git-ignored). Look at them: several faults (a panel covering the start screen, a scare that did not read) were found only by looking.
- Co-op uses the public PeerJS service. If the network blocks it, simulate the friend with fed 'state' messages (`tests/perf.mjs` does this with `?net=local`) or run a PeerJS server on the machine.
