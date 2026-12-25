# Report: the sound of the ending

## built
Nobody has listened: the machine has no speakers. Everything here is judged from renders through the game's own buses and from a spectrum picture. Changed: `src/audio.js`, `src/sounds.js`, `tests/sound.mjs`. No new files: the clips are those already in `assets/audio/game/`.

**The seven calls**, names and signatures as in `design/ending.md`. LUFS is the loudest 400 ms at volume 1, with the files, then without.

| call | what it is | LUFS |
|---|---|---|
| `chainCreak(pan, vol)` | two slow, dull creaks, two takes | -27, -37 |
| `shardLeave()` | a held G, thin and high, 2.3 s | -26.5 (computed only) |
| `shardHome()` | stone set in stone, a deep C under it | -23, -23.5 |
| `ringLock(i)` | a blow and a struck bell on G, C, E (i = 0, 1, 2) | -21, -22 |
| `endFall(pan)` | the Stare's own cry (`scream`, `stab`) and torn air, 1.4 s; returns 1.4 | -17, -17 |
| `beamLight()` | a swell on open G and D | -24, -23 |
| `endTheme(on)` | the theme | -19 at its height, -21 |

The first scare, for comparison, is -14.1.

**The theme** is a table of notes, `THEME` in `src/sounds.js`: ten bars of 4 s in C, 40 s, then round again 3 dB lower.
- It begins on the maze's wrong chord: the same low string, a G and an A flat rubbing. In the first bar the A flat slides down into the G. That G leads home to C in bar 8, 28 to 32 s in, which is 42 to 46 s of the ending: about when the card comes. The rub is there on the first pass only.
- Low notes: the cello recording, bowed over and over. Its loudest partial is the twelfth, so it plays roots in octaves and never fifths: with fifths only 65 % of bar 8 was C, E and G, now 99 %. The upper strings are computed.
- The rings lock on G, C and E, the chord it comes home to. The clockwork starts with `ringLock(0)`, one beat a second, and the theme takes the beat over.

**How it is held together**
- Each bar is asked for by the one before it through the game's cues; its notes are set on the audio clock. A pause lets the notes go, and the rest of the bar is played when the game goes on.
- `endTheme(false)` fades in 1.1 s and also stops the clockwork. `endTheme(true)` while it plays does nothing.
- From `shardLeave` until `endTheme(false)` the flight music is silent and the engine low.
- `endFall` closes everything but itself for 2.4 s: 1.4 s of cry, then one second of nothing. `beamLight` opens it again; if it never comes, the clock does. For this all buses except the dry one now go through one more gain, `restG`, which is 1 otherwise.
- If the maze begins while the ending still sounds, it ends by itself.

## dropped
- `stab` in the theme: it belongs to the Stare's shriek. The cello clip is the only recorded string in it.
- A reverb for the theme: it uses a little of the echo the game has.

## checked
Browser runs went through the slot keeper.
- `node tests/sound.mjs`: 180 ok, 0 FAIL, "all sound checks passed", about two minutes. New part 13, "the ending", and seven rows in parts 2 and 3. It showed:
  - The whole ending on its beats: loudest -16.2, peak -5.0 (without files -17.2, -6.2). Rings -21.3, -20.5, -20.5; the fall -16.2; then digital silence for a second.
  - The fall crosses from ear to ear: 18 dB to one side, then 14 to 15 dB to the other, from either side.
  - The theme alone, every bar: -25.5 -26.8 -24.1 -23.0 -22.1 -20.5 -20.5 -21.9 -24.0 -26.2, then the second pass from -30.0 to -23.6. Never under -31.6, at most 3.1 dB from one second to the next (without files -33.0 and 4.1).
  - Clicks, ticks left out: the sharpest 3 ms over 5 kHz is 6.8 dB over its surroundings, at -68 dBFS (without files 11.0, at -59).
  - Started three times: no difference. Stopped: -72.5 two seconds later. An 11 s pause: silence, then the same bar goes on. Muted: silence, and back. Half volume: -12.0 dB. Skipped in the silence: it plays.
  - Five endings, one cut short and one paused: 512 sources started, none left, no timer left.
  - All of it at once, on top of the theme: peak -2.6, no clipping; -12.9 LUFS. That is over the first scare, and cannot happen in the game.
- The same test with six faults put into a copy: five were caught. The sixth, a pause that does not resume the bar, was missed because the pause came late in a bar; the pause now comes early in one, and that fault gives 1 FAIL.
- A spectrum picture of the whole ending: it showed a hard edge in the middle of the fall (two noises joined). Replaced by one; gone in the next picture.
- `node tests/run.mjs rules movement bridgerules bodies world pause sky caught`: 8 tests, 371 checks, 0 failed. `node --check` on the three files: pass.

## notVerified
- How any of it sounds: whether the theme moves anyone, whether the slide out of the wrong chord is noticed, whether the computed strings pass for strings beside the cello.
- The calls in the game: nothing calls them in this branch. The test plays the beats of `design/ending.md` itself.
- Under 20 frames a second the game's time runs slower than the audio clock, so bars come late and gaps appear between them. Not tried.
- `chainCreak` in flight: flying is about -22, and a creak at volume 0.6 about -31. It may not be heard at all. Volume 1 is safer.

## wiring
For the flow package, `src/story.js`; nothing breaks without it.
- Beats: `leave` to `shardLeave()`, `home` to `shardHome()`, `ring` to `ringLock(i)`, `drop` to `endFall(pan)`, `beam` to `beamLight()`, `sky` to `endTheme(true)`.
- `endFall(pan)`: only the sign counts, the side it comes from; it always ends at the other ear. 0 counts as left.
- `endTheme(false)` when the card is closed, always, also when the theme never began: it is what gives the flight its music back and stops the clockwork.
- A skip: call `endTheme(true)`, also if the sky's beat never came. Once is enough, twice does no harm.
- `finish()` plays `audio.relic()`, a D minor chord of 5 to 6 s. It has died away before the first ring, but overlaps the shard's held G. Leave it out if the ending should start quiet.
- `design/sound-final.md` has no rows for these sounds yet; the table above can be copied there.
