# Sound plan

The one plan for all sound in the game. It replaces the older picks: where `design/sound.md` says something else, this file is right. Written 2026-12-25 from the review (sounddesign, soundeng, pacing-6/7, release-2/6/13) and a new measurement of all 50 clips.

**Nobody has listened to anything here.** Clips are chosen by file name, source and numbers (length, peak, loudness, spectrum, silence at the ends). Whether a clip sounds like a beast or like a snoring man can only be settled by the owner's ears. The list to listen to is at the end.

## What it should feel like
1. **Uneasy from the first step.** You land in the maze and the air stops. What you hear is your own step, and once, a small stone that you did not touch.
2. **Quiet you strain to hear.** The bed lies low. Silence is used on purpose, before every big moment.
3. **Then something near, sudden and dry.** Far sounds are low, dark and echo. Near ones have no echo and full treble. That jump is the fright, more than the volume.
4. **It rises.** The bed gets darker and the gaps shorter towards the bridge rooms and the last door. After a chase it falls back, so there is somewhere to rise from.
5. **Fair.** A sound that means "a beast is there" always has a beast behind it. The game may unsettle you with a pebble, never with a false breath or a false claw.

## Decisions
- **Not used:** `angerdog1` (bursts 12 to 15 dB over its own quiet parts, and no notice of its own), `Growl 2`, `Voice 3` (no notice of their own). Also not used: `heartbeat.wav` (a synthesised sound by its maker's own list, a pure 57 Hz tone, silent on a laptop) and `80-CC0-creature-SFX/breath.ogg` (the same recording as `alvana-sfx/body/breath.wav`: correlation 1.00).
- **Stay computed:** heartbeat (must land on the red pulse), his gasps, cries, sobs, moans and panting (one real gasp among computed sobs would be two people), held breath, torch, throw, rope, falling.
- **Music and trench drone are silent in all of chapter 2**, set explicitly from the `maze` flag, not only through `abyss`.
- Every sound keeps its computed body. It plays when the file is missing, not loaded yet or cannot be decoded. No sound may be lost because of a file.
- The clip and the computed body are never both played, except where the table says "layer".
- The five `concrete` steps are nearly one sound (correlation 0.86 to 0.97), so three are used and the variation comes from rate, grit and gain.

## How to read the table
- **Cut** is seconds in the raw file. **Rate** 0.5 is half speed and one octave down. "rev" is played backwards. LP / HP are low-pass / high-pass in Hz. `+0.15 s` is the delay of a layer, dB after a clip its level against the first one.
- **Target** is the loudest 400 ms (LUFS) at the game's output with volume 1, straight ahead, with the peak in dBFS after the slash. For clicks and steps the peak counts, for the rest the LUFS. Distance lowers it from there.
- **Gain** is the number to start from in the gain table. It comes from rendering these exact recipes outside the game (each cut normalised to -3 dBFS, 30 Hz high-pass, master 0.8 and sound bus 0.9 counted, limiter not counted). The final value is what an own render in the browser gives.
- Every play varies: rate +-6 %, gain +-1.5 dB, and `pick()` never gives the same take twice in a row.
- **Status:** CLIP = cut and wire. NEW = there is no method today. KEEP = computed, unchanged. FIX = computed, changed as written.
- `far` = through the cave echo; `dry` = straight to the master, no echo.

## The table

| Event | Method | Clip and cut | Rate, filter, layers | Target LUFS / peak | Gain | How often | Fallback | Status |
|---|---|---|---|---|---|---|---|---|
| **Beasts** | | | | | | | | |
| Listener breathes | `blindBreath(pan, vol, muffled, close, chase)` returns seconds | `snore_02` 0-0.74 | In: rev 0.6. Out +1.33 s: 0.55, LP 1800. Rattle under it: same clip 0.42, LP 320, -6 dB. Dry when close > 0.3. 3.1 s | -21 / -6 | 1.4 | Next = length + gap: patrol 1 to 2 s, at your face 0.6 to 1.2 s | now | CLIP |
| ... in a chase | same, `chase` | `snore_02` 0.20-0.55 rev, then 0.05-0.40 | 1.0 and 0.95, +0.38 s. 0.75 s | -21 / -6 | 1.4 | Length + 0.1 s, never overlapping | two computed breaths of 0.35 s, gain x0.7 | CLIP |
| Stare breathes | `watcherBreath(...)` returns seconds | `Heavy Breathing` 0.30-0.55 and 0-0.28; `breath.wav` 0-0.40 | Catch: heavy b rev 0.9. Second catch +0.36 s: breath rev 0.75. Out +1.0 s: heavy a 0.42. All HP 400: thin, where the Listener is deep. 1.7 s | -20 / -8 | 1.1 | as above | now | CLIP |
| ... in a chase | same, `chase` | `breath.wav` 0-0.30 rev; heavy b | 1.05; 0.8 at +0.33 s; HP 500. 0.65 s | -21 / -11 | 0.86 | Length + 0.1 s | as above | CLIP |
| It smells you | `sniff(pan, vol, muffled, close)` | `nose` 0-0.28 | 2 to 4 hits at 0.8 to 1.05, 0.2 to 0.3 s apart, then a long one: rev 0.5, -2 dB. HP 250. Dry when close | -22 / -8 | 1.4 | At your face every 0.9 to 2 s together with the jaw; searching every 2 to 4 s at 0.7 | now | CLIP |
| Jaw opens | `jaw(pan, vol, 'open', muffled, close)` | `mud_18` 0.02-0.42; `bones_down` 0-0.30 | Mud 0.6; bone 0.7, +0.1 s, -3 dB. Dry when close | -24 / -11 | 0.58 | One in three of the sounds at your face | now | CLIP |
| Jaw snaps | `jaw(.., 'snap')` | `wood_cracking_03` 0.01-0.17; `mud_02` 0.01-0.25 | Crack 0.8; mud 1.2, +0.02 s, -4 dB. Layer: today's falling 160 to 50 Hz tone | -22 / -6 | 1.3 | When a chase starts, in the scare, when caught. Never twice within 0.5 s | now | CLIP |
| Drool lands | `drool(pan, vol)` | `slime_09` 0.05-0.58; `slime-04` 0-0.28; `eat_02` 0.02-0.27 | 0.65 / 0.7 / 0.6, LP 2400, in rotation. Always dry | -30 / -14 | 0.75 / 1.0 / 0.5 | When a drop falls within 4.5 m, at most every 1.2 s | now, x6 | CLIP |
| Listener steps | `blindStep` | `concrete-000`; `mud_02` 0.01-0.25 | Concrete 0.5, LP 450; mud 0.8, +0.03 s, -9 dB. Every other step 1.5 dB weaker and a little slower: it limps | -24 / -8 | 1.1 | Every 1.9 m it walks | now | CLIP |
| Stare's claws | `watcherClaws` | `rock-falling-04`, `-05`, `-06` 0-0.12, `-07` 0.03-0.15 | Three ticks at 0, 35 and 75 ms, rate 0.8 to 1.2. Muffled: add `concrete-002` at 1.3, -6 dB, since all the rest lies above 2 kHz | -28 / -10 (round a corner -34) | 0.87 (1.1) | Every 1.9 m; half volume outside a chase | now, plus a 600 Hz tick when muffled | CLIP |
| Listener clicks | `blindClick(pan, vol, hunting, muffled)` | `Tongue Click` 0-0.08, 0.54-0.62, 0.995-1.075; `eat_03` 0.02-0.10 | 3 to 7 clicks at 0.55 to 0.8, 0.11 s apart (hunting 0.05 s); `eat_03` 0.7, -12 dB on the first | -25 / -17 | 0.37 | Every 2.5 to 6 s; chase 0.9 s | now | CLIP |
| Joints creak | `blindCreak` | `creak-1` 0.08-0.50; `creak-2` 0.48-0.70; `creak-3` 0.03-0.22 | 0.45 to 0.6, LP 1200 | -30 / -20 | 0.40 / 0.38 / 0.26 | Three in ten of its idle sounds | now | CLIP |
| Stare moans | `watcherMoan(pan, vol, muffled, long)` | `Monster Noise 7` 0.18-1.70 | 0.55, LP 700, slow fade in 0.3 s. 2.8 s. `long`: 0.4, 3.8 s, fades into the wind | -27 / -18 | 0.45 | On patrol every 5 to 9 s. `long` twice in the game: the last ledge of the swing cave, and row 38 behind you | now | CLIP |
| Stare shrieks | `watcherShriek` | `scream_02` 0-0.83; cello `A3 - Sforzando 1` 0.03-1.20; `monster_17` 0.03-0.80 | Scream 0.7; cello 1.6, -6 dB; monster 0.8, +0.1 s, -6 dB. 1.2 s | -17 / -7 | 0.86 | When it sees you. Once, never doubled, 3 s apart at least per beast | now, x1.9 | CLIP |
| It throws itself at the bars | `barsRattle` | `metal_falling_01` 0.10-1.43; `metal-hit-03` 0-0.29 | 0.6 and 0.8. 2.2 s | -20 / -10 | 0.89 | At most every 0.7 s (exists) | now | CLIP |
| **Stones** | | | | | | | | |
| Stone lands (the lure) | `stoneHit(pan, vol, muffled)` | `rock-hit-01` 0-0.07; `rock-falling-05` 0-0.28; `concrete-000` | Take turns: a) hit 1.0, bounce rock-05 0.95 at +0.15 s, -9 dB. b) rock-05 0.9, bounce hit 0.85 at +0.17 s. Under both: concrete 0.7, LP 500, -4 dB, so it has weight. Never muffled. Ambience at 0.5 for 0.6 s | -30 / -10 (about -13 peak at 12 m) | 0.71 / 0.97 | Every landing. A friend's stone at 0.6 | now, gains x4 | CLIP |
| Pick up | `stonePick` | `stones-02` 0-0.34 | 0.9 | -32 / -14 | 0.59 | Every pick-up | noise 0.12 to 0.3 | CLIP |
| Throw | `stoneThrow` | none: a whoosh is air, and the noise sweep is one | Gain 0.25 to 0.5 | -42 | | Every throw | | FIX |
| **You** | | | | | | | | |
| Your step, stone, walking | `footstep(hard, 'walk', surface)` | `concrete-000`, `-001`, `-002`; grit `stones-02` 0-0.10 | 0.95; grit 0.9, HP 1200, -14 dB (for small speakers) | -35 / -15 | 0.46 | Every 2.6 m, 0.57 s apart | now +8 dB and a tick near 1.2 kHz, only in the maze | CLIP |
| ... running | `'run'` | same; grit `stones-02` 0-0.20 | 0.88; grit 0.85, -9 dB | -29 / -7 | 0.92 | Every 2.6 m, 0.35 s apart. It must sound like a mistake | as above, +6 dB | CLIP |
| ... sneaking | `'sneak'` | `concrete-002` | 0.8, LP 900, no grit | -46 / -26 | 0.14 | Every 1.8 m. Heard by you, so that you believe in the silence | noise 0.04, LP 500 | NEW |
| ... on wet stone | surface `'wet'` | `wet-01` to `-03`, first 0.25 s of sound; running adds `concrete-000` -3 dB | 0.9 | walk -34 / -16, run -28 / -14, sneak -46 | 0.44 / 0.56 / 0.11 | Swing cave, and where the maze tells us it is wet; otherwise stone | as stone | NEW |
| ... in chapters 1 and 3 | `footstep(hard)` without mode | | | as today | | | | KEEP |
| Landing | `footstep(true)` | as running | +2 dB | -27 | 1.1 | Falls faster than 9 m/s | now | CLIP |
| Heartbeat | `heartbeat(v, held)` | none | Knock at 230 Hz: 0.4 to 0.9 and 0.07 to 0.1 s. The deep tone stays | first beat about -33, full fear about -25 | | By distance, in step with the red pulse. Starts at 16 m, not 24. Fades with time beside a sleeper that never moves | | FIX |
| Panting, gasps, cries | `pant`, `fearVoice` | none | As they are. Fewer cues after the first scare (below) | -25 to -29 | | `fear.js` | | KEEP |
| Holding your breath | `holdBreath` | none | As it is. Under it: ambience at 0.2 | -35 / -38 | | One comes within 3.2 m and stops | | KEEP |
| Rope | `rope` | `creak-2` 0.48-0.70 as a layer | Creak 0.9 at -10 dB under today's whip | as today | 0.1 | Every new grip | now | CLIP |
| Torch on / off | `torch(on)` | none | Noise only, no notes. On: scratch 0.05 s, then a flame puff 400 to 1800 Hz in 0.25 s. Off: a dark puff falling in 0.15 s, then nothing | on -34, off -38 | | Every press; at most every 0.15 s | | NEW |
| Checkpoint | `checkpoint` | `rock-falling-01` 0-0.77 | 0.5, LP 600: a stone settling. Then his breath out (computed release). No notes | -34 / -16 | 1.1 | First time at each | today's two notes at half volume | CLIP |
| Caught | `caught`, `breath` | see "Caught" | | | | | | CLIP |
| **Place** | | | | | | | | |
| Bed, upper maze | `mazeBed(level)` | `eerie_ambience` 2-24 | Loop of 20 s, 0.8, HP 60 and LP 1400 baked into the file. Today's 41 Hz drone stays under it at half gain | -36 / -25 | 0.18 | Always, except in a hush | now | CLIP |
| Bed, deep maze | same | `ominous` 4-22 | Loop of 16 s, 0.85, HP 45. Crossfades in with depth, over 8 s | -33 / -23 | 0.20 | From row 26, full in the last bridge room | the bed +3 dB | CLIP |
| Wind from the way out | `wind(pan, vol)` | `eerie_wind` 4-26 | Loop of 20 s, 1.0, HP 200. Its own gusts (8 dB) are kept | -38 / -29 at vol 1 | 0.11 | Always, stronger near the exit. It is the guide out | now | CLIP |
| Drip | `drip` | `water_drops`: six drops, from 0.62, 1.42, 2.74, 4.68, 7.58 and 9.85, 0.5 to 0.7 s each | 0.7 to 1.1 | -40 / -22 | 0.21 | Every 3 to 9 s; every 1.5 to 5 s in the swing cave | now | CLIP |
| Far knock | `knock` | `bfh1_rock_falling_02` 0-0.30; `rock-falling-01` 0-0.77 | 0.5 and 0.55 at +0.5 s, LP 500, far | -34 / -17 | 1.1 | Every 14 to 30 s | now | CLIP |
| Scrape behind you | `scrape` | saw `Scrape 02` 0.25-1.40 | 0.5, HP 200, LP 1500, drifts from one side. 2.3 s | -36 / -27 | 0.19 | Every 30 to 60 s | now | CLIP |
| Something dragged, far off | `drag(pan, vol, after)` | same cut | 0.36, LP 450. 3.2 s. `after`: ends a silence, on the sound bus, not the closed ambience bus | -36, `after` -28 / -20 | 0.38 (0.94) | Every 30 to 60 s; once when a silence ends | now | CLIP |
| A pebble you did not touch | in `audio.update` | `rock-falling-04` to `-07`, one | 0.9, LP 3000, to one side, dry | -40 / -17 | 0.58 | Chapter 2 on foot: 1 to 2 s after you stop, at most every 50 to 90 s, first time in the first chamber. Never while a beast is within 24 m, so it is never mistaken for one | none: silence | NEW |
| Swing cave | `caveAmbience(dt, 'swing', k)` | bed, wind, drips | Bed 0.35, wind 0.3, drips. One `long` moan far below on the last ledge | about -40 | | Every frame outside the maze | same, computed | NEW |
| The climb | `caveAmbience(dt, 'climb', k)` | wind, bed | k 0 to 1 with height: bed 0.35 to 0, wind 0.3 to 1.2. The air gets lighter as the daylight comes | -40 to -36 | | as above | same, computed | NEW |
| **Bridge rooms** | | | | | | | | |
| Boards creak | `boardCreak(pan, vol)` | `creak-1`, `-2`, `-3` as above; `concrete-000` | 0.8 to 0.95 (the joints use 0.45 to 0.6, so they do not blend); under it concrete 0.7, LP 500, -4 dB | -28 / -18 | 0.34 | Walking every other step, running every step, sneaking none | computed creak, higher | NEW |
| Stone down the drop | `stoneDrop(pan, vol)` | `rock-hit-01`; `rock-falling-04`, `-05`, `-06`, `-07`; `bfh1_rock_falling_02` | Hit 1.0; then 0.95, 0.85, 0.75, 0.65 at 0.3, 0.65, 1.1 and 1.65 s, each 3 to 4 dB weaker and darker (LP 4000 to 1500); last a far thud at 2.5 s, 0.55, LP 700. 3 s | -31 / -8 | 1.07 | Every stone over the edge | falling noise ticks | NEW |
| Fury howl, Listener | `howl('blind', pan, vol, muffled)` | `monster_17` 0.03-0.80; `snore_02` 0-0.74 | Rate 0.45 rising to 0.62; snore 0.5, LP 900, -6 dB. 1.5 s | -19 / -8 | 1.1 | Once per living beast within 60 m. They answer each other, 0.2 to 1.2 s apart | shriek body, one octave down | NEW |
| Fury howl, Stare | `howl('watcher', ...)` | `scream_02` 0-0.83; `monster_17` | Rate 0.6 sinking to 0.48; monster 0.7, -8 dB. 1.5 s | -18 / -9 | 0.89 | as above | shriek body | NEW |
| It falls | `fallCry(pan, vol, muffled)` | `scream_02` 0-0.83 | Rate 0.72 sinking to 0.3, LP 2200 closing to 500, fading. 1.6 s | -20 / -8 | 1.1 | Once per death | falling tone and noise | NEW |
| It lands, far below | `bodyFall(pan, vol)` | `mud_02` 0.01-0.45; `rock-falling-01` 0-0.77; `bones_down` 0-0.30 | 0.45, LP 700; 0.5, LP 600, +0.05 s; 0.6, LP 1500, +0.08 s, -10 dB. Far | -26 / -16 | 0.73 | After about 0.7 s of nothing. That gap is the point: keep it | low thud and noise | NEW |
| You fall | `playerFall()` | none | His cry (`vox`, 0.7 s, falling), rushing air rising for 1.2 s, then cut to nothing with the black | -20 | | Every fall | | NEW |
| **Friend** | | | | | | | | |
| A friend's steps | `friendStep(pan, vol)` | `concrete-000` to `-002` | 0.9, LP 2500, no grit, with echo: clearly not yours, clearly not a beast's (no mud, no low weight) | -41 / -21 | 0.26 | Every 2.6 m of his movement, none when he sneaks or jumps far in one update | computed step, soft | NEW |
| A friend's stone | `stoneHit` at 0.6 | | | -34 | | When it lands | | wiring |
| **Outside the maze** | | | | | | | | |
| Music, engine, chapters 1 and 3 | `update` | none | Music x0.4, engine x0.5: cruising was louder than the worst scare | cruising -23, boost -21 | | | | FIX |
| Gate, pick-up, relic, scan | `gate`, `pickup`, `relic`, `scanPing` | none | The last three -5 dB. The gate's two main notes go through the music and drop with it: raise them x1.6 | -26 to -24 | | | | FIX |
| Skiff switches, ignition, boom, shatter, thud, radio voices | as they are | none | Unchanged | | | | | KEEP |

## Loudness ladder
All at the game's output; every step must be heard as a step. This is what the measuring script checks.

| LUFS (loudest 400 ms) | What |
|---|---|
| under -50 | A hush: landing, just before the scare, after a silence drop |
| -46 to -40 | Your sneaking, drips, a friend |
| -38 to -33 | Bed and wind, far things, your walk |
| -30 to -26 | Your run, the stone (peak counts), claws, moan, boards |
| -25 to -20 | A beast at 1 to 4 m: breath, clicks, sniffs, steps, the bars |
| -20 to -17 | Howls, the shriek, the first scare |
| peak -6 dBFS | Nothing goes over it by itself. The limiter is for pile-ups, not for single sounds |

## Scenes in time

**Landing in the maze** (`mazeEnter()`, called on landing in the first chamber, row 1 to 2, not at the door on row 7):
- 0 s: `hush(2.5)`. Bed, wind and drips to nothing in 0.3 s. No heartbeat and no panting for the first 2 s. Only your steps.
- 2.5 s: wind and bed come back over 6 s to half their level. 3 s: one drip. After your first stop: the pebble.
- Rows 6 to 7: `hush(12)`. Everything drops away again. It ends with the scare, or by itself.

**First scare** (row 8):
- 0 s: one shriek (volume 1, straight ahead), one snap, one rattle, his gasp. Nothing doubled. The hush ends.
- 0.2 to 2.5 s: cry, sob, sob. Then he only pants: the moan and the later sobs are dropped, except one whimper at 7.5 s.
- 4.5 s: the wrong chord. Cello `C2 - Sustain 1` 10.0-13.5, reversed, at 0.5 and 0.53 together, LP 400, 7 s, target -30, gain 0.11.
- 6 s: a far thin wail. `Monster Noise 7` 0.45-1.70 at 0.5, LP 900, far left, target -36, gain 0.15.
- 9 s: one breath behind you. Heavy breathing b reversed, then `breath.wav` at 0.6, LP 2500, dry, target -34, gain 0.22. Only if the caged Stare is still within 24 m; otherwise it is left out (rule 5).
- Each part is started by a timer in `audio.update`, never scheduled ahead, so that a pause or a restart stops it.

**At your face:** ambience at 0.2, music nothing, breath dry, sniff, jaw, one drop of saliva. Your heart is slower and heavier. When it leaves: his shaky breath out, and 2 s before the bed returns.

**Caught** (times from `caught()`; the picture goes dark from 0.8 s and is black at 1.5 s):
- 0 s: the sound bus falls to 0.15 in 0.1 s; heart and voice at half. Jaw opens, dry, -20.
- 0.85 s: the snap, dry, full level. After it nothing.
- 1.5 s, in the black: `breath.wav` 0-0.40 at 0.5, LP 1400, dry, pan 0.8; at +0.95 s `slime_07` 0.01-0.23 at 0.6, -8 dB. Target -24, gain 0.9.
- The bus opens again when the maze restarts, and by itself after 4 s, whichever comes first.

**A death on the bridge:** stone down the drop, sniff at the edge, scrabbling claws, `fallCry`, 0.7 s of nothing, `bodyFall`, 1 s of nothing, then the howls answer each other from their own directions. The bed stays at 0.3 until the last howl is over.

**Rising through the maze:** `mazeBed(level, depth)`, depth 0 to 1 from the first row to the last. Bed +3 dB and darker, knocks and drags from every 30 to every 14 s, silence drops from every 60 to every 35 s. If depth is not given, today's behaviour.

**Row 38:** 2 s hush, then the `long` moan from behind, sinking into the wind. Then the climb.

## Technique
- **Buses:** `master` -> limiter -> 0.6 -> `outG` (pause) -> speakers. `sfx` -> master and echo; `amb` -> sfx; `dry()` -> master. New: `outG`, and one hush clock. `ambLevel()` answers 0 while the hush lasts, since the maze calls it every frame.
- **Pause:** `setPaused(on)` takes `outG` to 0 in 0.15 s and back in 0.3 s. The context keeps running, since the microphone uses it. `outLevel()` answers -100 while paused. The music clock skips missed beats when it returns.
- **Volume:** `setVolume(v)` sets master to 0.8 x v x v. Mute, start and slider share one value.
- **Muffled:** low-pass 1500 Hz, Q 0.5, for beasts round a corner (650 Hz removed the Stare completely). Knock and drag keep 650 Hz.
- **Loading** (`src/sounds.js`): 4 s after the sound has started, one file at a time, with addresses relative to the module (the public page lies in a subfolder). It fails quietly, once per file, and never blocks play. Reversed copies are made once after decoding.
- **Loops:** cut a little longer than the loop and crossfade the ends 2 s with equal power. The file holds the loop plus 0.15 s of itself at each end, and `loopStart` / `loopEnd` lie inside, so the silence that MP3 adds at the ends is never played.
- **Cutting** (`scripts/cut-sounds.mjs`): ffmpeg to mono float at 48 kHz (twelve files pass full scale when mixed to mono, by up to 3 dB: never via 16 bit), cut, HP 30 Hz, 3 to 5 ms fade in and 10 ms out, peak to -3 dBFS, MP3 mono 96 kbps, loops 64 kbps. The script holds the same cut list as this table, so files can be made again from `raw/`.
- **Room:** about 23 s of single sounds and 58 s of loops, estimated 0.75 MB. Limit 1.5 MB.
- **Shipping:** only `assets/audio/game/` goes into `www/` and the desktop build. `raw/` (11 MB) never does. The desktop build opens the page from disk: whether loading works there must be tried once in the real program; if not, the computed sounds play.

## Files to cut
Each source is cut once; rate, filter and reversal are done when played.

| File (mp3) | Source | Cut |
|---|---|---|
| snore | `80-CC0-creature-sfx-2/snore_02` | 0-0.74 |
| breath | `alvana-sfx/body/breath` | 0-0.42 |
| heavy-a, heavy-b | `Weird/... Heavy Breathing` | 0-0.28, 0.30-0.58 |
| nose | `80-CC0-creature-SFX/nose` | 0-0.28 |
| mud-a, mud-b | `mud_18`, `mud_02` | 0.02-0.42, 0.01-0.45 |
| bones | `bones_down` | 0-0.30 |
| crack | `wood_cracking_03` | 0.01-0.17 |
| slime-a, -b, -c, -d | `slime_09`, `slime-04`, `eat_02`, `slime_07` | 0.05-0.58, 0-0.28, 0.02-0.27, 0.01-0.23 |
| tongue-1, -2, -3, tick | `Tongue Click` x3, `eat_03` | 0-0.08, 0.54-0.62, 0.995-1.075, 0.02-0.10 |
| moan | `Monster Noise 7` | 0.18-1.70 |
| scream, monster | `scream_02`, `monster_17` | 0-0.83, 0.03-0.80 |
| stab, cello | `A3 - Sforzando 1`, `C2 - Sustain 1` | 0.03-1.20, 10.0-13.5 |
| bars-a, bars-b | `metal_falling_01`, `metal-hit-03` | 0.10-1.43, 0-0.29 |
| step-1, -2, -3, grit | `concrete-000`, `-001`, `-002`, `stones-02` | 0-0.10, 0-0.34 |
| wet-1, -2, -3 | `wet-01` to `-03` | 0-0.24, 0.05-0.34, 0.03-0.33 |
| stone, rock-1, -4, -5, -6, -7, knock | `rock-hit-01`, `rock-falling-01`, `-04` to `-07`, `bfh1_rock_falling_02` | 0-0.07, 0-0.77, 0-0.16, 0-0.28, 0-0.16, 0-0.24, 0-0.30 |
| creak-1, -2, -3 | `creak-1` to `-3` | 0.08-0.50, 0.48-0.70, 0.03-0.22 |
| saw | `Scrape 02` | 0.25-1.40 |
| drip-1 to -6 | `water_drops` | from 0.62, 1.42, 2.74, 4.68, 7.58, 9.85; trimmed to 20 ms before the drop |
| bed, deep, wind | `eerie_ambience`, `ominous`, `eerie_wind` | 2-24, 4-22, 4-26 (loop 20, 16, 20 s) |

## Sources and licences
All CC0 1.0 according to their collections; no credit is required, and the game names them anyway.
- **rubberduck** (OpenGameArt): creatures, mud, slime, rock, metal, wood, wet steps, stones, the breath.
- **Kenney**: the concrete steps and the three creaks. **Ben Burnes**: tongue click, heavy breathing, Monster Noise 7, cello, saw. **garsipal**: ambience, wind, drops. **Karoryfer Samples**: bones.
- The rubberduck and Kenney files in `raw/alvana-sfx/` come through the collection alvana-audio, whose own index names the source of each file; it was read for this plan.
- The numbered rubberduck packs lie in the lavender collection without a notice of their own, but they are published under CC0 at OpenGameArt under the same names, so they are not in the same position as the three clips that were dropped. The pages themselves were not opened here.

## Order of work
1. Loader, cutter, `pick()`, gain table, pause, volume, hush, muffle. 2. Stone and your steps. 3. Beast steps, claws, bars, clicks. 4. Jaw, sniff, drool, caught. 5. Shriek, moan, scare, entrance. 6. Bed, wind, drips, cave, climb. 7. Breaths. 8. Bridge rooms and the friend. 9. Measure everything again against the ladder.
A clip that measures worse than its computed body (out of its ladder step, or lost behind a corner) is not wired, and the status here says so.

## Weakest guesses, for the second pair of eyes
- `snore_02` as breath: 80 % of its energy is under 250 Hz. It may just be a sleeping man.
- `scream_02` carries the shriek, the Stare's howl and the falling cry. Three uses of one second: does it wear out?
- `Monster Noise 7` as a moan: its level jumps 10 to 20 dB inside the clip. It may gurgle rather than moan.
- The kit has only one real step sound, varied by grit.
- The pebble (rule 5): right side of unfair?

## The owner should listen (headphones first, then the laptop)
1. The landing and the first twenty seconds: is it uneasy?
2. A Listener at your face: beast, or a snoring man?
3. The first scare, then the ten seconds after.
4. A Stare that sees the torch: fright or cartoon?
5. Your own walking, running and sneaking for one minute: tiring?
6. A stone: can you hear where it landed?
7. A death on the bridge, from the stone to the last howl.
