# Sound plan

The one plan for all sound in the game. It replaces the older picks: where `design/sound.md` says something else, this file is right. Written 2026-12-25 from the review (sounddesign, soundeng, pacing-6/7, release-2/6/13) and a new measurement of all 50 clips. Checked and corrected the same day by a second sound designer, who measured the clips and rendered the recipes again (what changed: last section).

**Nobody has listened to anything here.** Clips are chosen by file name, source and numbers (length, peak, loudness, spectrum, silence at the ends). Whether a clip sounds like a beast or like a snoring man can only be settled by the owner's ears. The list to listen to is at the end.

**Built 2026-12-25.** Clips, layers and final gains now live in `src/sounds.js` (cut by `scripts/cut-sounds.mjs`, measured by `tests/sound.mjs`). Where a number here differs, the code is right: see "As built" before the last section.

## What it should feel like
1. **Uneasy from the first step.** You land in the maze and the air stops. What you hear is your own step, and once, a small stone that you did not touch.
2. **Quiet you strain to hear.** The bed lies low. Silence is used on purpose, before every big moment.
3. **Then something near, sudden and dry.** Far sounds are low, dark and echo. Near ones have no echo and full treble. That jump is the fright, more than the volume.
4. **It rises.** The bed gets darker and the gaps shorter towards the bridge rooms and the last door. After a chase it falls back, so there is somewhere to rise from.
5. **Fair.** A sound that means "a beast is there" always has a beast behind it. The game may unsettle you with a pebble, never with a false breath or a false claw. The same goes for the clips: a sound that tells you something shares no clip with one that means something else at the same pitch.
6. **Two voices.** The Listener is `monster_17`, snore and mud. The Stare is `scream_02`, cello and rock ticks. They never borrow from each other, so that you learn who it is.

## Decisions
- **Not used:** `angerdog1` (bursts 12 to 15 dB over its own quiet parts, and no notice of its own), `Growl 2`, `Voice 3` (no notice of their own). Also not used: `heartbeat.wav` (a synthesised sound by its maker's own list, a pure 57 Hz tone, silent on a laptop) and `80-CC0-creature-SFX/breath.ogg` (the same recording as `alvana-sfx/body/breath.wav`: correlation 1.00).
- **Stay computed:** heartbeat (must land on the red pulse), his gasps, cries, sobs, moans and panting (one real gasp among computed sobs would be two people), held breath, torch, throw, rope, falling.
- **Music and trench drone are silent in all of chapter 2**, set explicitly from the `maze` flag, not only through `abyss`.
- Every sound keeps its computed body. It plays when the file is missing, not loaded yet or cannot be decoded. No sound may be lost because of a file.
- The clip and the computed body are never both played, except where the table says "layer".
- The five `concrete` steps are nearly one sound (correlation 0.86 to 0.97), so three are used and the variation comes from rate, grit (start point and gain drawn anew each step) and left and right foot (pan -0.08 / 0.08).

## How to read the table
- **Cut** is seconds in the raw file. **Rate** 0.5 is half speed and one octave down. "rev" is played backwards. LP / HP are low-pass / high-pass in Hz. `+0.15 s` is the delay of a layer, dB after a clip its level against the first one.
- **Target** is the loudest 400 ms (LUFS) of one single play at the game's output with volume 1, straight ahead, with the peak in dBFS after the slash. Set the gain by the LUFS; the peak is only checked against the ceiling. Distance lowers it from there.
- **Volume by distance:** gain x vol for everything except the two breaths, which take gain x vol^0.6 x (1 + 0.9 x close) / 1.9. So the breath target is what you hear with the face at yours, about -28 at 4 m and -34 (level with the bed) at 8 m. Do not keep today's (1 + 1.4 x close) on top of the gain: that would be 7 dB over the target.
- **Gain** is the number to start from in the gain table. It comes from rendering these exact recipes outside the game (each cut normalised to -3 dBFS, 30 Hz high-pass, master 0.8 and sound bus 0.9 counted, echo and limiter not counted). The final value is what an own render in the browser gives.
- Every play varies: rate +-6 %, gain +-1.5 dB, and `pick()` never gives the same take twice in a row.
- **Status:** CLIP = cut and wire. NEW = there is no method today. KEEP = computed, unchanged. FIX = computed, changed as written.
- `far` = through the cave echo; `dry` = straight to the master, no echo; `near` = dry plus a fifth of the usual echo send. Your own steps are `near`: with the full echo each step comes back 0.37 s later at half strength and sounds like somebody walking behind you.

## The table

| Event | Method | Clip and cut | Rate, filter, layers | Target LUFS / peak | Gain | How often | Fallback | Status |
|---|---|---|---|---|---|---|---|---|
| **Beasts** | | | | | | | | |
| Listener breathes | `blindBreath(pan, vol, muffled, close, chase)` returns seconds | `snore_02` 0-0.74 | In: rev 0.6. Out +1.33 s: 0.55, LP 1800. Rattle under it: same clip 0.42, LP 320, -6 dB. Dry when close > 0.3. 3.1 s | -22 / -4 | 1.23 | Next = length + gap: patrol 1 to 2 s, at your face 0.6 to 1.2 s | now | CLIP |
| ... in a chase | same, `chase` | `snore_02` 0.20-0.55 rev, then 0.05-0.40 | 1.0 and 0.95, +0.38 s. Both cuts lie inside the sound: fade 20 ms in, 30 ms out. Every third breath only the second half. 0.75 s | -22 / -4 | 1.26 | Length + 0.1 to 0.35 s, never overlapping | two computed breaths of 0.35 s, gain x0.7 | CLIP |
| Stare breathes | `watcherBreath(...)` returns seconds | `Heavy Breathing` 0.30-0.55 and 0-0.28; `breath.wav` 0-0.40 | Catch: heavy b rev 0.9. Second catch +0.36 s: breath rev 0.75. Out +1.0 s: heavy a 0.42. All HP 400: thin, where the Listener is deep. 1.7 s | -21 / -6 | 0.96 | as above | now | CLIP |
| ... in a chase | same, `chase` | `breath.wav` 0-0.30 rev; heavy b | 1.05; 0.8 at +0.33 s; HP 500. Fades 20 / 30 ms. 0.65 s | -22 / -9 | 0.77 | as above | as above | CLIP |
| It smells you | `sniff(pan, vol, muffled, close)` returns seconds | `nose` 0-0.28 | 1 to 3 hits at 0.8 to 1.05, 0.2 to 0.3 s apart, each 0 to 4 dB weaker than the first; two times in three a long one after them: rev 0.5, -2 dB. HP 250. Dry when close | -23 / -6 | 1.26 | At your face: length + 1 to 2.2 s, taking turns with the jaw; searching every 3 to 5 s at 0.7. There is one nose clip, and it can stand there for 14 s: any denser and it turns comic | now | CLIP |
| Jaw opens | `jaw(pan, vol, 'open', muffled, close)` | `mud_18` 0.02-0.42; `bones_down` 0-0.30 | Mud 0.6; bone 0.7, +0.1 s, -3 dB. Dry when close | -24 / -9 | 0.68 | One in three of the sounds at your face, never twice in a row | now | CLIP |
| Jaw snaps | `jaw(.., 'snap')` | `wood_cracking_03` 0.01-0.17; `mud_02` 0.01-0.25 | Crack 0.8; mud 1.2, +0.02 s, -4 dB. Layer: today's falling 160 to 50 Hz tone | -23 / -4 | 1.19 | When a chase starts, in the scare, when caught. Never twice within 0.5 s | now | CLIP |
| Drool lands | `drool(pan, vol)` | `slime_09` 0.05-0.58; `slime-04` 0-0.28; `eat_02` 0.02-0.27 | 0.65 / 0.7 / 0.6, LP 2400, in rotation. Always dry | -30 / -11 | 0.77 / 1.0 / 0.52 | When a drop falls within 4.5 m, at most every 1.8 s | now, x6 | CLIP |
| Listener steps | `blindStep` | `concrete-000`; `mud_02` 0.01-0.25 | Concrete 0.5, LP 450; mud 0.8, +0.03 s, -9 dB. Every other step 1.5 dB weaker and a little slower: it limps | -25 / -5 | 1.12 | Every 1.9 m it walks | now | CLIP |
| Stare's claws | `watcherClaws` | `rock-falling-04` and `-06` 0-0.12, `-07` 0.03-0.15 | Three ticks at 0, 35 and 75 ms, rate 1.0 to 1.3. Not `-05`: that one is your stone. Muffled: add `concrete-002` at 1.3, -6 dB, since all the rest lies above 2 kHz | -28 / -6 (round a corner -34 / -8) | 0.94 (1.5) | Every 1.9 m; half volume outside a chase | now, plus a 600 Hz tick when muffled | CLIP |
| Listener clicks | `blindClick(pan, vol, hunting, muffled)` | `Tongue Click` 0-0.08, 0.54-0.62, 0.995-1.075; `eat_03` 0.02-0.10 | 3 to 7 clicks at 0.55 to 0.8, 0.11 s apart, HP 400. Only the first take is a clean click; the other two ring on and are 11 dB weaker in the file, so each click gets its own falling envelope (time constant 30 ms, hunting 12 ms). Hunting: 0.8 to 1.0, 0.05 s apart. `eat_03` 0.7, -12 dB on the first | -25 / -11 | 0.96 (hunting 1.7) | Every 2.5 to 6 s; chase 0.9 to 1.6 s | now | CLIP |
| Joints creak | `blindCreak` | `creak-3` 0.03-0.22; `creak-2` 0-0.20 | 0.45 to 0.6, LP 1200. Other cuts than the boards, so that a creak under your feet is never taken for a beast | -30 / -18 | 0.26 / 0.21 | Three in ten of its idle sounds | now | CLIP |
| Stare moans | `watcherMoan(pan, vol, muffled, long)` | `Monster Noise 7`, two takes: 0.18-1.70 and 0.62-1.94 | 0.55 and 0.48, LP 700, slow fade in 0.3 s. 2.8 s. `long`: first take 0.4, 3.8 s, fades into the wind | -27 / -15 (second -9) | 0.45 / 0.83 | On patrol every 9 to 16 s (two Stares walk the same quarter, so every 5 to 9 s would be a moan every 3 to 4 s). `long` twice in the game: the last ledge of the swing cave, and the last room behind you | now | CLIP |
| Stare shrieks | `watcherShriek` | `scream_02` 0-0.83; cello `A3 - Sforzando 1` 0.03-1.20 | Scream 0.7; cello 1.6, -6 dB. No `monster_17`: that is the Listener. 1.2 s | -17 / -3 | 0.90 | When it sees you. Once, never doubled, 6 s apart at least per beast (if it finds you again sooner: only the snap) | now, x1.9 | CLIP |
| It throws itself at the bars | `barsRattle` | `metal_falling_01` 0.10-1.43; `metal-hit-03` 0-0.29 | Full: 0.6 and 0.8, 2.2 s. Short: only `metal-hit-03` 0.75 to 0.9, 0.36 s, -6 dB | -20 / -7, short -26 / -6 | 0.89 / 1.05 | The game calls it every 0.7 s for as long as it stands there: full at most every 2.8 s, short in between. Otherwise three 2.2 s rattles lie on top of each other the whole time | now | CLIP |
| **Stones** | | | | | | | | |
| Stone lands (the lure) | `stoneHit(pan, vol, muffled)` | `rock-hit-01` 0-0.07; `rock-falling-05` 0-0.28; `concrete-000` | Take turns: a) hit 1.0, bounce rock-05 0.95 at +0.15 s, -3 dB. b) rock-05 0.9, bounce hit 0.85 at +0.17 s, -9 dB. Under both: concrete 0.7, LP 500, -4 dB, so it has weight. No fade in: the click is what you aim by. Never muffled. Ambience at 0.5 for 0.6 s | -32 / -6 and -10 (at 12 m -35, bed ducked to -41) | 0.66 / 0.70 | Every landing. A friend's stone at 0.6 | now, gains x4 | CLIP |
| Pick up | `stonePick` | `stones-02` 0-0.34 | 0.9 | -32 / -11 | 0.59 | Every pick-up | noise 0.12 to 0.3 | CLIP |
| Throw | `stoneThrow` | none: a whoosh is air, and the noise sweep is one | Gain 0.25 to 0.5 | -42 | | Every throw | | FIX |
| **You** | | | | | | | | |
| Your step, stone, walking | `footstep(hard, 'walk', surface)` | `concrete-000`, `-001`, `-002`; grit `stones-02` 0-0.10 | 0.95; grit 0.9, HP 1200, -14 dB (for small speakers). `near` | -35 / -11 | 0.56 | Every 2.6 m, 0.57 s apart | now +8 dB and a tick near 1.2 kHz, only in the maze | CLIP |
| ... running | `'run'` | same; grit `stones-02` 0-0.20 | 0.88; grit 0.85, -9 dB. `near` | -31 / -7 (row of steps -28) | 0.85 | Every 2.6 m, 0.35 s apart. It must sound like a mistake, but a chaser's breath and steps must still be heard through it | as above, +5 dB | CLIP |
| ... sneaking | `'sneak'` | `concrete-002` | 0.8, LP 900, no grit. `near` | -42 / -18 | 0.29 | Every 1.8 m. Heard by you, so that you believe in the silence. At -46 it lay 10 dB under the bed on a laptop: not heard at all | noise 0.06, LP 500 | NEW |
| ... on wet stone | surface `'wet'` | `wet-01` to `-03`, first 0.25 s of sound; running adds `concrete-000` -3 dB; sneaking LP 900 | 0.9. `near` | walk -34 / -13, run -30 / -13, sneak -42 / -18 | 0.44 / 0.45 / 0.55 | Swing cave, and where the maze tells us it is wet; otherwise stone | as stone | NEW |
| ... in chapters 1 and 3 | `footstep(hard)` without mode | | | as today | | | | KEEP |
| Landing | `footstep(true, 'run')` | as running | +2 dB when the fall is hard (over 9 m/s) | -31, hard -29 / -5 | 0.85 / 1.07 | In the maze after EVERY jump: the Listener hears a landing at 14 m, but today it makes no sound under 9 m/s, so the rule cannot be learnt. Elsewhere as today | now | CLIP |
| It grabs you | `grab()`, from the cue list in `fear.js` | `mud_02` 0.01-0.45; `concrete-000` | 0.7; concrete 0.5, LP 450. Dry: a wet hand and a jolt in the body | -24 / -10 | 0.65 | 0.2 s into the first scare, when the hand is seen | thud | NEW |
| Heartbeat | `heartbeat(v, held)` | none | Knock at 230 Hz: 0.4 to 0.9 and 0.07 to 0.1 s. The deep tone stays | first beat about -33, full fear about -25 | | By distance, in step with the red pulse. Starts at 16 m, not 24. Fades with time beside a sleeper that never moves | | FIX |
| Panting, gasps, cries | `pant`, `fearVoice` | none | As they are. Fewer cues after the first scare (below) | -25 to -29 | | `fear.js` | | KEEP |
| Holding your breath | `holdBreath` | none | As it is. Under it: ambience at 0.2 | -35 / -38 | | One comes within 3.2 m and stops | | KEEP |
| Rope | `rope` | `creak-2` 0.48-0.70 as a layer | Creak 0.9 under today's whip | as today; the creak -38 / -23 | 0.14 | Every new grip | now | CLIP |
| Torch on / off | `torch(on)` | none | Noise only, no notes. On: scratch 0.05 s, then a flame puff 400 to 1800 Hz in 0.25 s. Off: a dark puff falling in 0.15 s, then nothing | on -34, off -38 | | Every press; at most every 0.15 s | | NEW |
| Checkpoint | `checkpoint` | `rock-falling-01` 0-0.77 | 0.5, LP 600: a stone settling. Then his breath out (computed release), and under it one low D (147 Hz, 1.2 s, at -44), so that it is still the good sound of the maze and no far knock | -34 / -13 | 1.12 | First time at each | today's two notes at half volume | CLIP |
| Caught | `caught`, `breath` | see "Caught" | | | | | | CLIP |
| **Place** | | | | | | | | |
| Bed, upper maze | `mazeBed(level)` | `eerie_ambience` 2-24 | Loop of 20 s, 0.8, HP 60 and LP 1400 baked into the file. Today's 41 Hz drone stays under it at half gain | -36 / -22 | 0.18 | Always, except in a hush | now | CLIP |
| Bed, deep maze | same | `ominous` 4-22 | Loop of 16 s, 0.85, HP 45. Crossfades in with depth, over 8 s | -33 / -20 | 0.20 | From the galleries (checkpoint 8,25) on, full in the last bridge room | the bed +3 dB | CLIP |
| Wind from the way out | `wind(pan, vol)` | `eerie_wind` 4-26 | Loop of 20 s, 1.0, HP 200. Its own gusts (8 dB) are kept | -38 / -26 at vol 1 | 0.11 | Always, stronger near the exit. It is the guide out | now | CLIP |
| Drip | `drip` | `water_drops`: six drops, from 0.70, 1.445, 2.795, 4.745, 7.655 and 10.145, 0.5 to 0.7 s each | 0.7 to 1.1 | -40 / -18 | 0.24 | Every 3 to 9 s; every 1.5 to 5 s in the swing cave | now | CLIP |
| Far knock | `knock` | `bfh1_rock_falling_02` 0-0.30, twice | 0.5, then 0.42 at +0.75 s, -3 dB, LP 500, far. Not `rock-falling-01`: that is the checkpoint | -34 / -14 | 1.13 | Every 14 to 30 s | now | CLIP |
| Stone grinding, far off | `scrape` | saw `Scrape 02` 0.25-1.40 | 0.5, HP 150, LP 700, far, drifts slowly to one side. Never clear and close: that would be a false claw (rule 5). 2.3 s | -36 / -25 | 0.35 | Every 45 to 90 s, and never within 20 s of a drag: it is the same clip | now | CLIP |
| Something dragged, far off | `drag(pan, vol, after)` | same cut | 0.36, LP 450. 3.2 s. `after`: ends a silence, on the sound bus, not the closed ambience bus | -36 / -25, `after` -32 / -21 | 0.38 (0.60) | Every 30 to 60 s; once when a silence ends | now | CLIP |
| A pebble you did not touch | in `audio.update` | `rock-falling-01` 0.18-0.50 (the file from +0.18 s) | 1.3, LP 3000, to one side, dry. Rolls and stops. Not `-04` to `-07`: a single one of those is exactly the Stare's claw tick | -40 / -17 | 0.44 | Chapter 2 on foot: 1 to 2 s after you stop. First time in the first chamber, then 90 to 180 s apart, five in the whole maze: more often and stopping becomes a button that makes it play. Never while a beast is within 24 m or a stone is in the air | none: silence | NEW |
| Swing cave | `caveAmbience(dt, 'swing', k)` | bed, wind, drips | Bed 0.35, wind 0.3, drips. One `long` moan far below on the last ledge | about -40 | | Every frame outside the maze | same, computed | NEW |
| The climb | `caveAmbience(dt, 'climb', k)` | wind, bed | k 0 to 1 with height: bed 0.35 to 0, wind 0.3 to 1.2. The air gets lighter as the daylight comes | -40 to -36 | | as above | same, computed | NEW |
| **Bridge rooms** | | | | | | | | |
| Boards creak | `boardCreak(pan, vol)` | `creak-1` 0.08-0.50, `creak-2` 0.48-0.70; `concrete-000` | 0.8 to 0.95; under it concrete 0.7, LP 500, -4 dB. Never the same twice in a row, every fourth only the concrete. `near` | -28 / -14 | 0.35 / 0.44 | Walking every other step, running every step, sneaking none. The boards double your noise: it must be louder than the step itself | computed creak, higher | NEW |
| Stone down the drop | `stoneDrop(pan, vol)` | `rock-hit-01`; `rock-falling-04`, `-05`, `-06`, `-07`; `bfh1_rock_falling_02` | Hit 1.0; then 0.95, 0.85, 0.75, 0.65 at 0.3, 0.65, 1.1 and 1.65 s, each 3 to 4 dB weaker and darker (LP 4000 to 1500); last a far thud at 2.5 s, 0.55, LP 700. 3 s | -31 / -7 | 0.89 | Every stone over the edge | falling noise ticks | NEW |
| Fury howl, Listener | `howl('blind', pan, vol, muffled)` | `monster_17` 0.03-0.80; `snore_02` 0-0.74 | Rate 0.45 rising to 0.62; snore 0.5, LP 900, -6 dB. 1.5 s | -19 / -5 | 1.11 | Once per living beast within 60 m, the four nearest at most (`audio.howl` drops the fifth within 4 s). They answer each other, 0.4 to 1.2 s apart | shriek body, one octave down | NEW |
| Fury howl, Stare | `howl('watcher', ...)` | `scream_02` 0-0.83; cello `A3` | Rate 0.6 sinking to 0.48; cello 0.8, -10 dB. 1.5 s | -18 / -5 | 0.86 | as above | shriek body | NEW |
| It falls | `fallCry(pan, vol, muffled)` returns seconds | `monster_17` 0.03-0.80, again 0.03-0.45; `snore_02` 0-0.74; first `rock-falling-04`, `-06` | Only Listeners fall, so it is the Listener's voice, not the Stare's scream. Scrabbling: four ticks at 0.5 to 0.7, LP 1500, -30, in 0.3 s. Then the cry: 0.75 sinking to 0.55, LP 2600; second +0.45 s, 0.5 to 0.28, LP 1600, -3 dB; snore 0.8 to 0.35, LP 1200, -8 dB, fading. 1.8 s in all | -20 / -7 | 1.24 | Once per death | falling tone and noise | NEW |
| It lands, far below | `bodyFall(pan, vol)` | `mud_02` 0.01-0.45; `rock-falling-01` 0-0.77; `bones_down` 0-0.30 | 0.45, LP 700; 0.5, LP 600, +0.05 s; 0.6, LP 1500, +0.08 s, -10 dB. Far | -26 / -13 | 0.77 | After about 0.7 s of nothing. That gap is the point: keep it | low thud and noise | NEW |
| You fall | `playerFall()` | none | His cry (`vox`, 0.7 s, falling), rushing air rising for 1.2 s, then cut to nothing with the black | -20 | | Every fall | | NEW |
| **Friend** | | | | | | | | |
| A friend's steps | `friendStep(pan, vol)` | `concrete-000` to `-002` | 0.9, LP 2500, no grit, with echo: clearly not yours, clearly not a beast's (no mud, no low weight) | -41 / -17 | 0.31 | Every 2.6 m of his movement, none when he sneaks or jumps far in one update | computed step, soft | NEW |
| A friend's stone | `stoneHit` at 0.6 | | | -36 | | When it lands | | wiring |
| **Outside the maze** | | | | | | | | |
| Music, engine, chapters 1 and 3 | `update` | none | Music x0.4, engine x0.5: cruising was louder than the worst scare | cruising -23, boost -21 | | | | FIX |
| Scan, inside the maze | `scanPing` | none | As it is, NOT lowered: the Listener hears it at 60 m, so it must sound as loud as it is | -20 | | | | KEEP |
| Gate, pick-up, relic, scan outside the maze | `gate`, `pickup`, `relic`, `scanPing` | none | The last three -5 dB. The gate's two main notes go through the music and drop with it: raise them x1.6 | -26 to -24 | | | | FIX |
| Skiff switches, ignition, boom, shatter, thud, radio voices | as they are | none | Unchanged | | | | | KEEP |

## Loudness ladder
All at the game's output; every step must be heard as a step. This is what the measuring script checks.

| LUFS (loudest 400 ms) | What |
|---|---|
| under -50 | A hush: landing, just before the scare, after a silence drop |
| -42 to -40 | Your sneaking, drips, the pebble, a friend |
| -38 to -33 | Bed and wind, far things, your walk |
| -32 to -26 | Your run, the stone, claws, moan, boards, a landing |
| -25 to -20 | A beast at 1 to 4 m: breath, clicks, sniffs, steps, the bars |
| -20 to -17 | Howls, the shriek, the first scare |
| peak -4 dBFS | Ceiling for one single sound, before the limiter; the shriek and the snap when you are caught may reach -3 |

**The limiter must move.** Today it starts to work at -13 dBFS and holds from -10, so it would flatten nearly every single step, snap and stone here. Threshold -6, knee 3, ratio 12, attack 0.003; then measure its own make-up gain with a quiet tone and replace the 0.6 after it so that quiet sounds pass unchanged (about 0.7 expected, not measured).

**Against the bed.** What the game must teach has to be heard on a laptop (everything under 200 Hz gone). Measured there: bed with wind -37 (deep -36), walk -36, run -29, stone at 12 m -36 with the bed ducked to -43, Stare's breath 4 m round a corner about -30, sneaking -44 (meant to be barely heard).

## Scenes in time

**Landing in the maze** (`mazeEnter()`, called on landing in the first chamber, row 1 to 2, not at the door on row 7):
- 0 s: `hush(2.5)`. Bed, wind and drips to nothing in 0.3 s. No heartbeat and no panting for the first 2 s. Only your steps.
- 2.5 s: wind and bed come back over 6 s to half their level. 3 s: one drip. After your first stop: the pebble.
- Rows 6 to 7: `hush(12)`. Everything drops away again. It ends with the scare, or by itself. Only your steps, and your heart as you come near the cage.

**First scare** (row 8):
- 0 s: one shriek (volume 1, straight ahead), one snap, one rattle, his gasp. Nothing doubled. The hush ends.
- 0.2 s: the hand (`grab`). 0.2 to 2.5 s: cry, sob, sob. 3.2 s: he moans. The owner asked for moaning and panting, most of all this first time, so the moan stays; only the crowd after it is thinned: one whimper at 7.5 s, one last moan at 11 s, and he pants all the way.
- 4 s, as his moan dies: one breath behind you. Heavy breathing b reversed, then `breath.wav` at 0.6, LP 2500, target -34, gain 0.22. It comes from where the caged Stare really is (its pan, `side`, not dry): whoever has walked on has it behind him. Left out if that one is dead or more than 40 m away along the floor (rule 5). It cannot wait for the chord and the wail: at 4 s a walker is about 24 m from the cage and a runner 32 m, at 9.5 s a walker is 50 m away. His own breath catches for as long as it lasts.
- 5 s: the wrong chord. Cello `C2 - Sustain 1` 10.0-15.0, reversed, at 0.75 and 0.795 together (a semitone apart), LP 1000, 0.4 s fades, 6.7 s, target -30, gain 0.11. At half speed with LP 400 it was 10 dB weaker on a laptop: gone.
- 6.5 s: a far thin wail. `Monster Noise 7` 0.45-1.70 at 0.5, LP 900, fade in 60 ms, far left, target -36, gain 0.16.
- Each part is started by a timer in `audio.update`, never scheduled ahead, so that a pause or a restart stops it.

**At your face:** ambience at 0.2, music nothing, breath dry, sniff, jaw, one drop of saliva. Your heart is slower and heavier. When it leaves: his shaky breath out, and 2 s before the bed returns.

**Caught** (times from `caught()`; the picture goes dark from 0.8 s and is black at 1.5 s):
- 0 s: the sound bus falls to 0.15 in 0.1 s; heart and voice at half. Jaw opens, dry, -20, gain 1.1.
- 0.85 s: the snap, dry, -22 / -3, gain 1.33. After it nothing for 0.2 s.
- 1.2 s, as it goes black: `breath.wav` 0-0.40 at 0.6, LP 1400, dry, pan 0.8; at +0.62 s `slime_07` 0.01-0.23 at 0.7, -8 dB. 0.95 s in all, target -24, gain 1.0. It must be over by 2.2 s: the maze restarts at 1.5 s and the picture is coming back from 1.8 s, and a breath at your ear in a lit, empty corridor would be a false beast.
- The bus opens from 1.8 s over 0.8 s (own timer in `audio.update`, so it always opens).
- His gasp and cry come at 0 and 0.18 s as today and are over before the snap. This is heard at every death: `fear.scare(0.85)` keeps the gasp and the cry, one sob after 2.4 s, and drops the second sob and the moan.

**A death on the bridge:** stone down the drop, sniff at the edge, `fallCry` (begins with the scrabbling), 0.7 s of nothing, `bodyFall`, 1 s of nothing, then the howls answer each other from their own directions. The bed stays at 0.3 until the last howl is over.

**Rising through the maze:** `mazeBed(level, depth)`, depth 0 to 1 from the first row to the last. Bed +3 dB and darker, knocks and drags from every 30 to every 14 s, silence drops from every 60 to every 35 s. If depth is not given, today's behaviour.

**The last room** (row 38 in today's grid; the bridge rooms push it down, so the maze must find it as the first row after the last checkpoint `C` before `E`, not by number): 2 s hush, then the `long` moan from behind, sinking into the wind. Then the climb.

## Technique
- **Buses:** `master` -> limiter -> 0.6 -> `outG` (pause) -> speakers. `sfx` -> master and echo; `amb` -> sfx; `dry()` -> master. New: `outG`, and one hush clock. `ambLevel()` answers 0 while the hush lasts, since the maze calls it every frame.
- **Pause:** `setPaused(on)` takes `outG` to 0 in 0.15 s and back in 0.3 s. The context keeps running, since the microphone uses it. `outLevel()` answers -100 while paused. The music clock skips missed beats when it returns.
- **Volume:** `setVolume(v)` sets master to 0.8 x v x v. Mute, start and slider share one value.
- **Muffled:** low-pass 1500 Hz, Q 0.5, for beasts round a corner (650 Hz removed the Stare completely). Knock and drag keep 650 Hz.
- **Loading** (`src/sounds.js`): 4 s after the sound has started, one file at a time, with addresses relative to the module (the public page lies in a subfolder). It fails quietly, once per file, and never blocks play. Reversed copies are made once after decoding.
- **Loops:** cut a little longer than the loop and crossfade the ends 2 s with equal power. The file holds the loop plus 0.15 s of itself at each end, and `loopStart` / `loopEnd` lie inside, so the silence that MP3 adds at the ends is never played. The two beds are played slower than they were recorded (0.8 and 0.85), and their filters are baked in for that speed: one table, `LOOP_RATE` in `src/sounds.js`, is read by the player and by the cutter.
- **Cutting** (`scripts/cut-sounds.mjs`): ffmpeg to mono float at 48 kHz (twelve files pass full scale when mixed to mono, by up to 3 dB: never via 16 bit), cut, HP 30 Hz, fades by kind (below), peak to -3 dBFS, MP3 mono 96 kbps, loops 64 kbps. The script holds the same cut list as this table, so files can be made again from `raw/`.
- **Fades:** in 0.5 ms where the clip starts by itself (stone, rock, bones, crack: their peak lies 1 to 20 ms in, and 5 ms would shave off the hit); 3 ms for the concrete steps (peak at 1 ms: a little softer is kinder over a thousand steps); 20 ms in and 30 ms out where a cut lies inside the sound (chase breaths, wail, cello longer). Out 10 ms otherwise.
- **Start at once:** MP3 puts up to 50 ms of silence first, and not every browser takes it away. After decoding find the first sample above -50 dBFS and start 1 ms before it, or steps, stone and snap come late.
- **Room:** about 25 s of single sounds and 58 s of loops, estimated 0.8 MB. Limit 1.75 MB since the music of the ending came in (0.8 MB, `scripts/make-theme.py`).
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
| moan | `Monster Noise 7` | 0.18-1.94 (takes and the wail are played from inside it) |
| scream, monster | `scream_02`, `monster_17` | 0-0.83, 0.03-0.80 |
| stab, cello | `A3 - Sforzando 1`, `C2 - Sustain 1` | 0.03-1.20, 10.0-15.0 |
| bars-a, bars-b | `metal_falling_01`, `metal-hit-03` | 0.10-1.43, 0-0.29 |
| step-1, -2, -3, grit | `concrete-000`, `-001`, `-002`, `stones-02` | 0-0.10, 0-0.34 |
| wet-1, -2, -3 | `wet-01` to `-03` | 0-0.24, 0.05-0.34, 0.03-0.33 |
| stone, rock-1, -4, -5, -6, -7, knock | `rock-hit-01`, `rock-falling-01`, `-04` to `-07`, `bfh1_rock_falling_02` | 0-0.07, 0-0.77, 0-0.16, 0-0.28, 0-0.16, 0-0.24, 0-0.30 |
| creak-1, -2, -2b, -3 | `creak-1`, `-2` (two cuts), `-3` | 0.08-0.50, 0.48-0.70, 0-0.20, 0.03-0.22 |
| saw | `Scrape 02` | 0.25-1.40 |
| drip-1 to -6 | `water_drops` | from 0.70, 1.445, 2.795, 4.745, 7.655, 10.145 (20 ms before the drop) |
| bed, deep, wind | `eerie_ambience`, `ominous`, `eerie_wind` | 2-24, 4-22, 4-26 (loop 20, 16, 20 s) |

## Sources and licences
All CC0 1.0 according to their collections; no credit is required, and the game names them anyway.
- **rubberduck** (OpenGameArt): creatures, mud, slime, rock, metal, wood, wet steps, stones, the breath.
- **Kenney**: the concrete steps and the three creaks. **Ben Burnes**: tongue click, heavy breathing, Monster Noise 7, cello, saw. **garsipal**: ambience, wind, drops. **Karoryfer Samples**: bones.
- The proof for every used clip, file by file, is in `assets/audio/README.md`. The pages of all seven rubberduck packs were opened on 2026-12-25: each names rubberduck as author and CC0 as licence, so these packs no longer lean on the collection's word. The three dropped clips still do.

## Order of work
1. Loader, cutter, `pick()`, gain table, pause, volume, hush, muffle. 2. Stone and your steps. 3. Beast steps, claws, bars, clicks. 4. Jaw, sniff, drool, caught. 5. Shriek, moan, scare, entrance. 6. Bed, wind, drips, cave, climb. 7. Breaths. 8. Bridge rooms and the friend. 9. Measure everything again against the ladder.
A clip that measures worse than its computed body (out of its ladder step, or lost behind a corner) is not wired, and the status here says so.

## Weakest guesses, for the second pair of eyes
- `snore_02` as breath: 80 % of its energy is under 250 Hz. It may just be a sleeping man.
- `scream_02` carries the shriek and the Stare's howl: does it wear out? `monster_17` now carries howl and fall of the Listener, but fades fast (15 dB in 0.4 s), so the falling cry uses it twice.
- `Monster Noise 7` as a moan: its level jumps 10 to 20 dB inside the clip. It may gurgle rather than moan.
- The kit has only one real step sound, varied by grit.
- The pebble (rule 5): right side of unfair? If the owner ever takes it for a beast or a friend's stone, cut it.

## The owner should listen (headphones first, then the laptop)
1. The landing and the first twenty seconds: is it uneasy?
2. A Listener at your face: beast, or a snoring man?
3. The first scare, then the ten seconds after.
4. A Stare that sees the torch: fright or cartoon?
5. Your own walking, running and sneaking for one minute: tiring?
6. A stone: can you hear where it landed?
7. A death on the bridge, from the stone to the last howl.

## As built
Rendered in a headless browser through the game's own buses and limiter; nobody has listened. Every row above has its method in `src/audio.js`: all clips are within 2.5 dB of their target, none passes -2.5 dBFS alone, and every method also plays its computed body without files (the bodies lie between 12.5 dB under their clip and 5.7 dB over it).

**Not every row is called by the game.** Who calls a sound, and how often, is decided in `mazeRun.js`, `stalkers.js`, `story.js` and `main.js`. `tests/sound.mjs` does not test that; its first part lists the methods that have no caller. On 2026-12-25 an audit found eight rows without one (wet steps, boards, the stone down the drop, both howls, the falling cry, the body landing, your own fall: they wait for the bridge rooms), and callers that did not keep these "How often" values: sniff and jaw at your face, the shriek's 6 s, the moans, clicks in a chase, drips, knocks, scrape and drag, a friend's stone. What has been wired since is in the reports in `design/build-2026-12-25/`.
- **Gains:** all set again after that render. The table's Gain column is where they started; `src/sounds.js` holds the ones in use.
- **Limiter:** threshold -6, knee 3, then 0.785. A held quiet tone comes out 0.65 dB up, the same at -40 and at -20 dBFS (the 0.785 was set with a tone that was dying away). Every level here is measured after it.
- **Bed:** both beds play slower than they were recorded, the upper one at 0.8 and the deep one at 0.85, as their files are filtered for. Gains 0.0864 and 0.11 put the loudest moment of each loop alone on its target (-36.0 and -33.0; averages -40.2 and -36.8). With the drone under it the loudest moment is -34.4 (deep -32.0). With wind the bed averages -36.4 (deep -34.4), on a laptop -40.6 (deep -39.1); steps in a row: sneaking -40, walking -34.5, running -27; stone at 12 m -34 while the bed dips 4.4 dB (the cave echo fills in the rest of the 6).
- **Wind:** gain 0.11, as planned. Its loudest gust is -35.7, 2.3 dB over the table, and its average -40.6. Left there: it is the guide out, and at the exit it already lies under the deep bed.
- **At your face** means 2.5 m (Listener) and 2.6 m (Stare) from the body: that is where a sniffing beast stops. Closeness, counted by straight distance, is then 0.63 and 0.6: the breath is dry and at -25.1 and -24.2, and snorts and jaw are dry too when `stalkers.js` hands them the closeness. That is about 3 dB under the table's level, which is for volume 1 and closeness 1 and is never reached in play. At 8 m the breath is at -33.0 and -32.4.
- **First scare:** -14.1 LUFS, peak -4.0, with shriek, snap and bars as the table has them (-14.4 and -3.6 with the shriek from the right). It is louder than one shriek because hand, bars, snap and cry come with it. Flying -22, boosting -19 (music x0.33, engine x0.42: the limiter no longer holds them down).
- **After the first scare** the cues run in `fear.js`, so a restart clears them: hand 0.2 s, cry, two sobs, moan 3.2 s, the breath from the cage 4 s, chord 5 s, wail 6.5 s, whimper 7.5 s, moan 11 s. While the cage breathes he starts no pant of his own for 1.3 s: his panting is the same kind of sound and about 5 dB louder, and would cover it. In the ear on the cage's side the breath is then level with everything else above 300 Hz (-36.3 against -35.4); all of the rest together, mostly his heart, which lies lower, is 8 dB over it. `Fear.busy` is true until the last of the cues has started, for whatever must not talk over them.
- **Silences** have a gain of their own (`hushG`), and so has the dip under a stone (`duckG`), instead of `ambLevel()` answering 0: the maze can go on setting its level every frame. Their clocks stop with the game.
- **Landing** has a mode of its own, `footstep(hard, 'land')`: `hard` is also true while running, so the +2 dB needs to know which it is. The one drip 3 s after the landing does not go through the ambience, which has only begun to open again (there it added nothing to the -51 of that half second): it is at -40.
- **Saliva:** `drool()` itself lets one drop sound every 1.8 s at most, however many land.
- **The red ring and the heart** ease to half after 6 s within 16 m of a caged or a sleeping beast, and are whole again when you come back to it.
- **A friend's** broken crystal and beacon chime follow his distance, as his scan and his cannon do.
- **Lengths:** the breaths, `sniff`, `jaw`, `howl`, `fallCry`, `bodyFall`, `boardCreak`, `stoneDrop` and `playerFall` return their length in seconds (0 when nothing was played), so that a caller can wait for the end.
- **Boards:** every fourth creak is only the thud, at -32.
- **Files:** 52, 782 kB together. A file that is missing, cannot be decoded or decodes to silence (a loop too) is left out, and whatever is built from it plays its computed sound.
- **Not tried:** the desktop program itself (files from disk), Safari and iPhones, real speakers.

## What the second check changed
- **Peaks:** the first table showed all peaks 3 dB too low (the -3 dB of the cut files was counted twice), and its 5 ms fade in shaved the hit off the steps and stones. All levels are rendered again; targets are met by LUFS. The limiter would have flattened most of it and must move.
- **Rules heard:** stone levelled (its two takes were 5 dB apart), sneaking up 4 dB, running down 2 dB so that a chaser is heard through it, landing after a jump now sounds, scan in the maze not lowered, your own steps almost without echo.
- **Mistaken identity:** the fall used the Stare's scream though only Listeners fall; pebble and claw were the same clip; so were checkpoint and far knock, your boards and its joints; the near scrape was a false claw.
- **Wearing out:** bars, sniffs, moans, scrape, pebble, shriek, howls and drool come less often or vary more.
- **The owner's wish 11:** his moan at the first scare is back. **Wish 10:** the grab has a sound.
- **Cuts:** drops 1 to 6, the tongue clicks, the chord (was inaudible on a laptop), the chase breaths. **Timing:** the breath when caught is over before the light returns.
- **Bridge rooms:** row numbers replaced by places.
