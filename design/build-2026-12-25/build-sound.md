# Report: build:sound

## report
The sound package is built and committed on branch wt-sound (d9ff485 code and clips, 99b1a58 docs). `node tests/sound.mjs` passes every check. NOBODY HAS LISTENED: everything is judged by numbers, so how loud is known, how good is not.

BUILT
- `scripts/cut-sounds.mjs` cuts 52 mono MP3 files (782 kB, limit 1.5 MB) from raw/ into `assets/audio/game/`. Two runs gave identical files.
- `src/sounds.js` holds the clip table, gains, targets and loader. Loading starts 4 s after play starts, one file at a time, with addresses relative to the module. It never throws. It trims the silence MP3 adds, and tries XHR if fetch refuses file://.
- `src/audio.js`: every maze event plays clips with a small random pitch and level, and never the same take twice in a row. The computed sound plays if a file is missing. All methods in the brief are there, plus `hush`, `grab` and `caveAmbience`. `setVolume` follows `settings.volume` live by itself. `outLevel` answers -100 when paused or muted.
- `src/fear.js`: the first scare ends the hush. Then come the hand, cry, two sobs and moan, followed by the chord, a far wail and a breath from the real caged Stare. Fear starts at 16 m instead of 24. Ring and heart ease to half after 6 s beside a caged beast or an unaware sleeper. No heart or panting for 2 s after landing. It reads `settings.calm` live.
- Also `src/soundCredits.js` (`SOUND_CREDITS`, `what` follows the language), shipping in `build-www.mjs` and `package.json` (never raw/), and an updated README and plan (new section "As built").

IDS
- Done in full: sounddesign-2, 4, 5, 10, 11, 13; soundeng-1, 2, 4, 7, 8, 9, 10, 13; release-2, 6; pacing-6 and the audio part of pacing-7.
- Finished here, but the player only gets them with the wiring below: sounddesign-1, 3, 6, 7, 8, 9, 12, 14; soundeng-3, 5, 6, 12.
- Not ours: soundeng-11 (mic.js) and the remaining paths in design/sound.md (release-13).
- Left out on the verdict's advice: a higher heartbeat floor.

MEASURED (offline render through the game's own buses and limiter, about a minute and a half)
- Every clip is within 2.5 dB of its target, and none peaks above -2.5 dBFS alone.
- Bed with wind averages -36.5 LUFS (deep maze -34.4).
- Steps in a row: sneaking -40, walking -34, running -26.
- Stone at 12 m: -34, while the bed dips 4.5 dB.
- Beast at your face -21 to -22, at 8 m -32 to -34. Round a corner at 4 m both kinds are heard over the bed.
- First scare -14.6, peak -4: louder than one shriek because everything lands together. Flying -22, boosting -19.
- Landing hush -63. Pause is digital silence.
- In the real game (headless): all 52 files loaded, the hush worked, the scare sequence ran in order, the sound came back after being caught, and there were no page errors.

CHANGED FROM THE PLAN
- All gains were set again. The two room beds came out about 7 dB too loud and were cut.
- The number after the limiter is 0.785, not 0.7. Music and engine were lowered a little more, because the moved limiter no longer holds them down.
- Landing has its own mode, 'land', because `hard` is also true while running.
- The hush and the dip under a stone have their own gains, so the maze can keep setting `ambLevel` every frame.

NOT CHECKED
- How any of it sounds. The plan ends with a listening list for the owner; the breath made from a snore is the weakest guess.
- The desktop program loading from disk, Safari and iPhones, real speakers, a real microphone.
- `tests/smoke.mjs` was not run.

Until the stalkers.js wiring is in, breaths at your face overlap: a clip breath is 3.1 s and today's timer is 1.5 to 2 s.

Graphify was queried before the work; the code graph was updated after it (documents are not in it).

## wiring
Everything can be called with `?.`. This replaces the two earlier SOUND wiring lists.

MAZE, src/mazeRun.js
1. moments(): on landing in the first chamber (r >= 1, pos.y < 4), once: `this.audio.mazeEnter()`. Remove mazeEnter from the r >= 7 line. Hold back the radio lines 'maze' and 'entrance' until the scare has settled (for example when `this.later` is shown).
2. moments(): first time r >= 6, once: `this.audio.hush?.(12)`. fear.scare(1) and fear.reset() end it by themselves.
3. First scare: replace `this.audio.jaw(0.6, 1, 'snap'); this.audio.barsRattle(0.6, 1);` with `const pan = calm ? 0.6 : 0; this.audio.jaw(pan, 1, 'snap'); this.audio.barsRattle(pan, 1);` (better: with calm, the creature's own pan). fear.js plays the grab, chord, wail and breath.
4. `new Fear(audio)`: the second argument is no longer read.
5. ambience(): replace the quiet/drag lines with
   `const was = a.quiet; a.quiet = Math.max(0, was - dt); const quiet = a.quiet > 0; if (was > 0 && !quiet) A.drag(Math.random() < 0.5 ? -0.8 : 0.8, 0.6, true);`
   `A.mazeBed(st.closest ? 0.3 : 1, depth);` with depth = r / last row, 0..1. Drop the `this.entered ? ... : 0.4` part.
   Timers: knock and drag every 30 s falling to 14 s with depth; silence drops every 60 s falling to 35 s; drip 3 to 9 s; scrape 45 to 90 s and never within 20 s of a drag.
6. idle(): replace `this.audio.wind(0, 0); this.audio.mazeBed(0); this.audio.ambLevel(1);` with `this.audio.caveAmbience?.(dt, this.foot.pos.z > HALL_Z ? 'swing' : 'climb', k);` where k is 0..1 climb height. It sets bed, wind, drips and ambLevel itself.
7. Last ledge of the swing cave, once: `audio.watcherMoan(0, 0.3, true, true)`. First row after the last checkpoint C before E, once: `audio.hush?.(2)`, then `audio.watcherMoan(0, 0.8, false, true)` when it is over.
8. A friend's stone: `stoneHit(pan, vol * 0.6, false)`. A stone over the edge: `stoneDrop(pan, vol)`.
9. Boards: `boardCreak(pan, vol)` every other step walking, every step running, none sneaking.

MAZE, src/stalkers.js, voice()
1. Breath:
   `let len = 0; const B = (p, v, m, c) => { len = (e.kind === 'blind' ? A.blindBreath(p, v, m, c, chase) : A.watcherBreath(p, v, m, c, chase)) || 0; };`
   `this.sound(e, B, TUNE.maze.breathDist); e.breathT = (len || 1) + (chase ? 0.1 + Math.random() * 0.25 : e.close ? 0.6 + Math.random() * 0.6 : 1 + Math.random());`
   The breath distance check stays as it is.
2. At the face: `A.sniff(p, v, m, c)` (returns its length) and `A.jaw(p, v, 'open', m, c)`. Jaw one time in three, never twice in a row. Next = length (about 1 s for the jaw) + 1 to 2.2 s.
3. Searching: sniff every 3 to 5 s. watcherMoan every 9 to 16 s. blindClick in a chase every 0.9 to 1.6 s.
4. lunge(): give go() a quiet flag, so the shriek and the snap are not played twice.
5. cry(): a shriek at most every 6 s per beast (keep the time on `e`); sooner than that, only the snap.
6. Bridge: `const len = audio.fallCry(pan, vol, muffled)` (about 1.8 s, scrabbling included; it dips the bed for 9 s by itself). `bodyFall(pan, vol)` 0.7 s after it ends. Then `howl(e.kind, pan, vol, muffled)` from about 1 s later, 0.4 to 1.2 s apart, nearest first, four at most. Your own fall: `playerFall()`.
barsRattle can still be called every 0.7 s: audio.js picks the long or the short one.

MAZE, src/playerOnFoot.js
- Call onStep while sneaking too, every 1.8 m, and pass the mode: `onStep(run, sneaking ? 'sneak' : run ? 'run' : 'walk', surface)`, surface 'stone' or 'wet' (optional).

MAZE, src/story.js
- Line 55: `this.foot.onLand = (vy) => { const m = this.stage === 'maze'; if (m || vy < -9) this.audio.footstep(vy < -9, m ? 'land' : undefined); if (m) this.maze.loud('land'); };` This is CHANGED from the earlier list: 'land', not 'run'.
- enterSky(), once: `this.audio.wind(0, 0); this.audio.mazeBed(0);`. Required, or the bed goes on through chapter 3.
- caught(): `this.audio.breath()` can be dropped (harmless if left). The timing assumes 0.8 s taken plus 0.7 s fade: tell SOUND if that changes.

CORE
- main.js: `foot.onStep = (hard, mode, surface) => audio.footstep(hard, G.chapter === 2 ? mode : undefined, surface);` It must be in together with the onStep change in playerOnFoot.js.
- main.js, torch key: `audio.torch(foot.torchOn)` instead of `audio.click(foot.torchOn)`.
- main.js, setPaused: `audio.setPaused?.(on)`.
- Volume needs no call: audio.js follows `settings.volume`.
- main.js must keep passing `maze: G.chapter === 2` to audio.update (it does today).
- remotePlayers.js: add up a friend's movement and call `audio.friendStep(pan, vol)` every 2.6 m. Skip it when he sneaks or jumps far in one update.

UI
- Credits panel: `import { SOUND_CREDITS } from './soundCredits.js'`, entries `{name, what, licence, url}`. `url` can be empty. Read `what` when drawing the panel, since it follows the language.
- Volume slider: `settings.set('volume', 0..1)`.
- mic.js (soundeng-11): `this.leak = Math.max(this.audio.outLevel(), (this.leak ?? -100) - 30 * dt);`, then `this.leak - 22`.

TEST, lead and docs
- package.json scripts: `"test:sound": "node tests/sound.mjs"`.
- The publish step must copy `assets/audio/game/` to the public page.
- Try the desktop build once: if the files do not load from disk, the console says "sound: N files not loaded" and the computed sounds play.
- design/sound.md lines 3, 14 and 17 still name local PC folders: replace them with "the owner's sound library" and add "Superseded by sound-final.md" at the top.
