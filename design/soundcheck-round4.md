# Sound check, round 4 (maze, procedural sound)

**Verdict: reject, fix 1 to 3.** Nothing clips today, but a sub drone buries everything and the creature breathing is close to inaudible.

## How it was measured
- `src/audio.js` rendered in OfflineAudioContext, 48 kHz, headless Chromium, stereo after `master`. Game code not changed.
- "LUFS" = loudest 400 ms, K-weighted. "laptop" = same after a 200 Hz high-pass.
- Scenes: real `fear.js` with fake stalkers; creature timing copied from `stalkers.voice()`. Not a recording of real play.
- That the maze runs with `abyss = 1` comes from the code (`world.js` `update`: cave gives t = 1).
- **Nothing was listened to.**

## Music in the maze: fixed
The Dm9/maj7 pad, arpeggio, bass and cello do **not** play in the maze or swing cave. Music bus alone: silent; 4 s after leaving the surface: -89 LUFS or lower. The note in `sound-final.md` is out of date.

## Findings, ranked

### 1. The trench drone plays all through the maze (worst)
`abyss = 1` also turns on the 36.7 + 38.2 Hz sines, radio static and random `whisper()`.
- Drone: -16 LUFS, peak -8 dBFS. Louder than every breath, heartbeat and voice.
- The two sines beat at 1.5 Hz: a second slow pulse against the heartbeat.
- It goes straight to `master`, so `mazeEnter` silence, the held-breath duck and the 4 to 7 s silence drops never happen. The entrance "nothing at all" measures -18 LUFS.
- **Fix:** pass a `maze` flag (chapter 2) to `audio.update`; then `abyG` target 0 (not `p.abyss * 0.5`) and no `whisper()`. In the trench: `subG` 0.5 -> 0.2.

### 2. Creature breathing is far too quiet
| Sound | Now LUFS (peak) | After fix LUFS (peak) |
|---|---|---|
| Blind breath, at face (vol 1, close 1) | -33 (-23) | -17 (-6) |
| Watcher breath, at face | -33 (-22) | -16 (-6) |
| Blind breath, 8 m | -59 (-47) | -33 (-21) |
| Watcher breath, 8 m | -52 (-41) | -30 (-19) |
| For comparison: gasp / cry / pant(1) | -23 / -21 / -25 | -4 dB (see below) |

The real face distance (d = 2) is about 3 dB lower than the "at face" row. So his own voice is 10 to 15 dB over the creatures, against the intent "never over the creatures".
- **Fix, `blindBreath`:** `wet` vol 0.2 -> **0.9**, 0.24 -> **1.1**, Q 2.5/3 -> **1.5**; rattle 0.05 -> **0.14**.
- **Fix, `watcherBreath`:** 0.14 -> **0.55**, 0.17 -> **0.65**, Q 3/3/1.6 -> **2/2/1.2**.
- **Fix, both:** `k = vol ** 0.6 * (1 + close * 1.4)` (flatter distance curve).
- **Fix, his voice:** in `vox`, `vol *= 0.63` (-4 dB). This covers pant, gasp, cry, sob, whimper and moan.

### 3. Inaudible sounds, and a heartbeat that laptops lose
| Method | Now LUFS | Change | After |
|---|---|---|---|
| `heartbeat` v=1 | -34 (laptop **-60**) | sine 0.5/0.7 -> 1.0/1.2; knock 118->70 Hz becomes 230->140, vol 0.16->0.4, lp 900; noise 0.08->0.3, lp 600 | -25 (laptop -34) |
| `heartbeat` v=0.31 (first) | -43 (laptop -70) | same | -34 |
| `holdBreath` catch / release | -50 / -58 | 0.09->0.5; 0.05->0.35 | -35 / -38 |
| `sniff` | -41 | 0.32->1.0; 0.22->0.7 | -26 |
| `jaw` open | -44 | 0.25->0.9; 0.06->0.22; 0.12->0.45 | -31 |
| `blindClick` | -47 | 0.55->2.0 | -33 |
| `blindCreak` | -44 | 0.06->0.2 | -31 |
| `watcherShriek` | -33 | 0.12->0.4 (both layers) | -19 |
| `stoneHit` (the lure) | -49 | 0.4->1.2; 0.18->0.55 | -39 |
| `stoneThrow` | -56 | 0.08->0.25 | -46 |
| `scrape` / `drag` | -59 / -54 | 0.1->0.5; 0.16->0.6 | -44 / -39 |
| `knock` | laptop -66 | add tone 240->150 Hz, 0.12 s, vol 0.18*vol | laptop -38 |
| `blindStep` | laptop -51 | noise lowpass 420->900; also noise 0.28->0.6 (second change not measured) | laptop -45 before the second change |

### 4. One painfully sharp transient, and no safety net
- `jaw('snap')` peaks at -6 dBFS with a 50 ms high-passed burst: the sharpest sound in the game, 20 dB over the breathing. **0.6 -> 0.3** (-10.5 peak).
- **Add a limiter:** `master -> DynamicsCompressor (threshold -10, knee 6, ratio 12, attack 0.003, release 0.25) -> gain 0.6 -> destination`. Chrome's compressor adds about +4.4 dB makeup gain by itself; the 0.6 cancels it. The "after" figures above and below were measured **without** the 0.6, so expect them about 4.4 dB lower, which puts face breathing near -21.

### 5. Ambience
- `mazeBed(1)` alone: -28 LUFS, fine in type but high next to quiet events. `level * 0.5` -> **`level * 0.35`** (-3 dB).
- Held breath (amb 0.2, bed 0.3): -51 LUFS. Good, once the drone is gone.
- Wind -39 to -51, drip -48, breath at ear -43: acceptable as background. `breath()` (caught) is weak under `caught()`: owner to judge.

## Peaks in scenes (dBFS, no clipping anywhere)
| Scene | Now | With the fixes and limiter (before the 0.6) |
|---|---|---|
| Explore | -5.8 (drone) | -15.6 |
| Face to face, holding breath | -4.3 (drone) | -3.0 |
| Chase with scare | -2.3 | -1.8 |
| Everything at once | -3.2 | -2.1 |

## Not checked
- Loop seams, the chapter 1 and 3 mix, mobile speakers, real play timing.
- Retest the microphone after the changes: louder creatures raise `outLevel()` and so the voice bar; losing the drone lowers it.
- `panic()` appears unused. No sound files yet, so no licences or credits to check.

## Owner must listen (headphones, then laptop speakers)
1. Maze entrance after fix 1: is it really silent, then the chord?
2. Creature at your face: beast, or just hiss? (Levels measured, character unknown.)
3. Heartbeat from 30 s of calm to a chase.
4. The first scare: ten seconds of gasp, cry, sobs and moan. Too much?
5. Panting during a long chase (every 0.55 s): tiring?
6. Claws and clicks repeated: irritating?
