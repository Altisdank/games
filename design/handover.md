# Aetheris: handover (work moved to a cloud session, 2026-12-23)

Read this first, then `design/pause.md` (the builders' notes, newest at the end). Keep this file current: while the work is in the cloud it stands in for the note on the owner's PC.

## STATUS 2026-12-25: read this before the brief
A new cloud session takes over from here. The review (step 1) and Open work 1 are finished. Seven builders then worked at the same time; the owner asked for a handover before they were all done. Everything they had committed is merged on `aetheris-source`, and the wiring between the packages is mostly in.

**Built and merged** (one report per finished builder in `design/build-2026-12-25/`; the git log has the rest):
| Package | State |
|---|---|
| CORE: lag, quality steps, warm-up of all shaders, guard on co-op messages | built, no written report; its second look was never done |
| MAZE-A: senses and fairness of the beasts, grid | built and checked by a second agent |
| MAZE-B: stones, texts, dread, movement, climb, save and continue | built; the second look was stopped near its end |
| LOOKS: skulls, eyes, hand, skin, city | built, no written report; stopped while looking at pictures; second look never done |
| UI: comfort panel, credits, captions, phone layout | built and checked by a second agent |
| SOUND: 50 clips cut to `assets/audio/game/`, loader, fallbacks | built and measured; the last independent sound check was stopped |
| TEST: smoke test in sections, `tests/run.mjs` runs everything | built, no written report; second look never done |

**Checked on the merged game** (software rendering, no graphics card): `tests/rules.mjs`, `movement.mjs`, `hostile.mjs` and `sound.mjs` pass, and so do the smoke sections lobby, pause, maze, watcher, sneak and stones. The game boots through start screen, swing cave and pause with no page errors. Before the builders, the old quick smoke test gave 27 ok and then stopped on a 90 s timeout at a wait in the maze part; that wait has not been looked into.

**Not checked:** all other sections of `tests/run.mjs` on the merged game, the lag counts (`tests/shaders.mjs`, `tests/perf.mjs`), pictures of the creatures after the merge. Nobody has listened to a sound, and no real phone, microphone, graphics card or pair of machines has been used.

**Do next, in this order**
1. Run `tests/run.mjs` in full, two jobs at a time, and mend what fails. Then the missing second looks: CORE, LOOKS, TEST, SOUND, the end of MAZE-B, and the wiring lists in `design/build-2026-12-25/` line by line (the notes on breath, jaw, sniff and lunge timing in `build-sound.md` are the likeliest to be missing).
2. Go through the table in `design/review-2026-12-23.md` and mark each row built or not built. Builders ended without reports, so do not assume.
3. Measure the lag before (commit 4ba7c48) and after, solo and with a friend, and write the numbers down.
4. Bridge rooms, wishes 12 to 14: design in `design/bridge.md`, with the review's corrections (level-10 to 12, ai-11, ai-12, qa-11, art-14, creature-14, physics-10). Nothing of it is built. The sounds for it exist, and so do the hooks `stalkers.kill(id)`, `maze.onFell`, `maze.friendFell` and the pose fields `e.reach`, `e.fall`, `e.howl`, `e.fury`.
5. Looks: "much prettier", same theme, science fiction and horror. `design/chatgpt-prompts.md` has picture prompts for the owner to paste into ChatGPT.
6. Full verification (Open work 6 and the brief below), then the final report in Swedish.

**New orders from the owner, 2026-12-25**
- The new session runs Fable 5.2 at max effort with ultracode, and swarms the build with many agents.
- Keep the theme: science fiction and horror. Make it prettier.
- When something needs designing, a character or a monster, write a prompt for ChatGPT. He pastes it himself.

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
- Public page: https://altisdank.github.io/games/aetheris/ is the folder `aetheris/` on `main` (GitHub Pages). It shows the state of commit `aa85b1a` (2026-12-17).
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
- All sound is still computed in code (`src/audio.js`, `src/fear.js`).
- Tests: `tests/smoke.mjs` (all 64 checks passed on 2026-12-17), `tests/maze-shots.mjs` (screenshots), `tests/perf.mjs` (frame and shader measurements).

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
12. NOT BUILT: big rooms in the maze where you cannot see far, with something to cross, such as a narrow bridge over a drop. You must sneak across or they come and take you.
13. NOT BUILT: throw things down the drop so that a beast follows, falls and dies. The others hear it, are furious that their friend died, and want you even more.
14. Picking up and throwing must be obvious (he reminded us twice).
15. NOT FIXED: the game lags a lot, most of all with two players.
16. NOT FIXED: Ctrl+W (sneak and forward) makes the browser ask to leave the page.

## Open work, in order
1. **Ctrl+W.** BUILT 2026-12-25 (C sneaks; Ctrl only while the browser has handed over the keyboard; fullscreen comes back after a pause; P pauses, Enter or a click goes on). Real Ctrl+W in a real browser window cannot be tested here. The old note: A page cannot stop Ctrl+W. Make C the sneak key in the game and in every text (EN and SV); allow Ctrl only in fullscreen with the keyboard locked; keep the leave-page question during play. The plan with line numbers is at the end of `design/pause.md`.
2. **Lag.** BUILT 2026-12-25, not yet measured after the merge. The old note: Measured headless on his PC (8 GB RAM, RTX 3050): the steady frame rate was fine there (over 200 fps), but the game froze 3.1-3.4 s when a friend joined and 1.6-1.9 s when stepping out of the skiff, and the shader programs grew from 35 to 91 during a run. Likely causes are listed at the end of `design/pause.md`: a SpotLight on every remote skiff, lights switched with `visible`, antialias wasted behind the composer, DOM writes every frame, nothing disposed when a friend leaves, no automatic quality step-down. Not measured: weak graphics, a phone as the second player (he tried the game on his phone the same day), two real machines. Fix the causes, add a quality step-down that reacts to a low frame rate, and prove it with counts (shader programs, lights, draw calls, compile hitches): frame rates from a cloud machine without a graphics card say nothing about his PC.
3. **Bridge rooms** (wishes 12 to 14). Design first: the rooms, the bridge, the drop, where the stones lie, how a beast is lured over the edge, what "furious" changes in the others. Then build, then test. `tests/maze-shots.mjs` already has a `bridge` slot.
4. **Real sounds.** BUILT 2026-12-25, measured, heard by nobody. The old note: The 50 chosen clips are in `assets/audio/raw/`; the list and treatment are in `design/sound-final.md` (read `assets/audio/README.md` first). The last sound check (`design/soundcheck-round4.md`) was applied as gain changes but never measured again, and nobody has listened. Torch, pick-up and throw, checkpoint and "caught" have no clips yet.
5. **Looks the critic still found weak** (first pass BUILT 2026-12-25, not judged after the merge) (`design/critic-round4.md`): the grabbing hand is smooth and puppet-like; lit close-ups of face and jaw look flat tan, like plastic; the eyes sit mostly off screen in the catch shot; the shake may still be small in real play.
6. **Never verified:** a real microphone on the https page, a real phone and the touch layout, a full playthrough from start to end, sound by ear, co-op between two real machines.

## Running and testing
- `PORT=5175 node tests/serve.mjs` serves the folder (no dependencies).
- `tests/smoke.mjs` and `tests/maze-shots.mjs` need Playwright. Install it outside the repo (`npm i playwright`, `npx playwright install chromium`), point `NODE_PATH` at that `node_modules`, and leave `CHROMIUM` unset unless a specific browser binary is needed. Without `SMOKE_GPU=1` they render in software (SwiftShader), which is what a cloud machine has: the full smoke test took 6 minutes with a graphics card and will take much longer without one. `SMOKE_QUICK=1` skips chapter 1.
- `tests/perf.mjs` was written for his Windows graphics card (`--use-angle=d3d11`): change the flags before using it elsewhere.
- Screenshots go to `tests/shots/` (git-ignored). Look at them: several faults (a panel covering the start screen, a scare that did not read) were found only by looking.
- Co-op uses the public PeerJS service. If the network blocks it, simulate the friend with fed 'state' messages (`tests/perf.mjs` does this with `?net=local`) or run a PeerJS server on the machine.
