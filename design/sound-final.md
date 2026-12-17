# Hollow maze: sound verdict and final list (critic)

Written when Aetheris was paused. **Nothing has been listened to.** Judgements rest on file names, pack names and ffmpeg measurements (duration, peak, mean, low and high band). Code was read while another agent was editing it, and was not changed.

`ROOT` = `D:\Claude\Audio\GameDev`, `LAV` = `ROOT\free-sfx\lavender-cc0-sounds`, `A` = `ROOT\alvana-sfx`.
All CC0 as the collections state it. `MissLavs Sounds` and `beast_or_animal` have no notice of their own (weaker).

## Fix first
1. **The sweet music still plays in the maze.** `audio.js` `update()` sets music gain from `1 - abyss` and `power`; the maze (z -166 and on) has abyss 0, so the Dm9 / Bbmaj7 / Fmaj7 / Cmaj9 pad and random triangle arpeggios keep playing. No maze mute was found. Force music to 0 inside the maze. This matters more than any file.
2. **Breathing is the weakest material.** The library has no real long creature breath (the candidates are under 1 s, two of them at -32 to -33 dB mean). Record it: the owner's phone, 10 minutes, slow inhales and wet exhales close to the mic, plus a few held-breath catches. Until then use the fallback below.
3. **Get rid of synthetic, toy and kitchen sources** (table below).

## Rejected
| Proposal | Why | Replacement |
|---|---|---|
| `plinkfx` water drop, stone step, chains (and any plinkfx horror) | Code-generated blip library: clean, fits any game | `A\water\slime-04.wav`; `A\footsteps\concrete-000.wav`; `A\impact\metal-hit-03.wav` (all real-sounding names and fuller measurements; unheard) |
| `InhumanMoan2` (MMRetroArcade) as patrol moan | Arcade pack in a painted, matte game | `LAV\beast_or_animal\Voice 3.wav` (3.95 s, dark) |
| Cello as patrol moan | An instrument reads as score, not as a body in the next corridor | same as above; cello stays for the entrance only |
| Saw `Wobble 02` as shriek | Musical saw wobble with a rising rate is the cartoon ghost; little top end (-46 dB above 2 kHz) | `LAV\80-CC0-creature-SFX\scream_02.ogg` + `LAV\bb - Novice Cello (Nov 2021)\A3 - Sforzando 1.wav` |
| Saw `Wobble 06` in the entrance | Same theremin-ghost cliche, and very quiet (-36 dB) | `LAV\beast_or_animal\Voice 3.wav`, far off |
| Kitchen knife scrapes as claws | Blade on metal: slasher or chef, not claws on rock | `A\break\rock-falling-04.wav` to `-07.wav` |
| Rubik's cube click | Plastic toy | `LAV\80-CC0-creature-SFX\eat_03.ogg` (wet mouth tick) |
| warfork female/male gasp as held breath | A shooter's player voice; fires at every close pass, so it gets tiring and may read as death | `LAV\80-CC0-creature-SFX\breath.ogg` (soft, short) |
| `potsandpansclean` as distant knock | Kitchen in a cave | `A\break\rock-falling-01.wav` |
| `chairwheel` in scrape | Office chair squeak, likely comic | drop it, saw scrape alone |
| `Ambient_2.mp3` | 111 s, weaker licence, peaks at 0 dB, unknown content | `ominous.ogg` alone |
| `Air Vent.wav` | 56 s of household vent to make rumble the code's drone already makes | none |
| Growl 2 alone under the Blind | Very dull (-53 dB above 2 kHz), one growl on repeat | rotate with `LAV\MissLavs Sounds\angerdog1.ogg` slices |

## Final list
| Event (method) | Files | Treatment |
|---|---|---|
| `blindBreath` (fallback) | `LAV\80-CC0-creature-sfx-2\snore_02.ogg`; rattle: `LAV\MissLavs Sounds\angerdog1.ogg`, `LAV\beast_or_animal\Growl 2.wav` | Inhale 0.6, exhale reversed 0.5. Rattle slice 0.55, lowpass 600, -10 dB, different offset each time |
| `watcherBreath` (fallback) | `A\body\breath.wav`; `LAV\BB_2HTC Samples Vol 4\Weird\2022-04-16 Triple-C THICCC - Heavy Breathing.wav` | Inhale: first reversed 0.75. Exhale: alternate the two at 0.65 |
| `drool` | `LAV\40-cc0-water-splash-slime-sfx\slime_09.ogg`; `A\water\slime-04.wav`; `LAV\80-CC0-creature-SFX\eat_02.ogg` | Rate 0.6 to 0.8, rotate |
| `jaw` open / snap | `LAV\25-CC0-mud-sfx\mud_18.ogg`; `LAV\100-CC0-wood-metal-SFX\wood_cracking_03.ogg`; `ROOT\free-sfx\stargate-sample-pack\karoryfer\percussion\bones_down.wav` (cut one hit) | Open: mud 0.6 + bone 0.7. Snap: crack 0.8 + mud 1.2 |
| `sniff` | `LAV\80-CC0-creature-SFX\nose.ogg` | As proposed |
| `blindClick` | `LAV\BB_2HTC Samples Vol 4\Drums\2023-08-02 What Will Remain - Tongue Click.wav`; `eat_03.ogg` at -12 dB | As proposed |
| `watcherShriek` | `scream_02.ogg`; cello `A3 - Sforzando 1.wav`; `LAV\80-CC0-creature-sfx-2\monster_17.ogg` | Scream 0.7; cello 1.6; monster 0.8 at -6 dB |
| `watcherMoan` | `LAV\beast_or_animal\Voice 3.wav`; `LAV\BB_Retail Therapy Sample Pack\Monster Noise 7.wav` | Rate 0.55 to 0.7, lowpass 700 |
| `blindStep` | `LAV\25-CC0-mud-sfx\mud_02.ogg`; `A\footsteps\concrete-000.wav` | Concrete 0.5 + mud 30 ms later |
| `watcherClaws` | `A\break\rock-falling-04.wav` to `-07.wav` | Three ticks, 30 ms apart, rate 0.8 to 1.3 |
| `blindCreak` | `A\foley\creak-1.wav`, `creak-2.wav`, `creak-3.wav` | Rotate, rate 0.45 to 0.7 |
| `barsRattle` | `LAV\100-CC0-wood-metal-SFX\metal_falling_01.ogg`; `A\impact\metal-hit-03.wav` | 0.6 and 0.8 |
| `heartbeat` | `A\body\heartbeat.wav` | Keep the sine layer: the file has almost nothing above 2 kHz and may vanish on laptop speakers |
| `holdBreath` | `LAV\80-CC0-creature-SFX\breath.ogg` | Catch: forward, -14 dB. Release: reversed, 0.8 |
| `breath` (caught) | `A\body\breath.wav`; `LAV\80-CC0-creature-sfx-2\slime_07.ogg` | As proposed, rate 0.55 (lower than the Watcher) |
| `mazeEnter` | cello `C2 - Sustain 1.wav` (two copies, 0.50 and 0.53, reversed); then tongue clicks far off; `Voice 3.wav` far; one breath behind | Keep the proposed timing; replace saw with the voice |
| Ambience | `ROOT\free-sfx\redeclipse-ambience\eerie_ambience.ogg`; climax `ominous.ogg` | As proposed |
| `drip` | `redeclipse-ambience\water_drops.ogg` split | As proposed |
| `knock` | `LAV\75-cc0-breaking-falling-hit-sfx\bfh1_rock_falling_02.ogg`; `A\break\rock-falling-01.wav` | As proposed |
| `scrape` / `drag` | `LAV\bb - Japanese Pull Saw (Oct 2021)\Scrape 02.wav` | 0.45 to 0.5 |
| `wind` | `redeclipse-ambience\eerie_wind.ogg` | As proposed |
| Player steps (missing in proposal) | stone `A\footsteps\concrete-001.wav` to `-004.wav`; wet flags `A\footsteps\wet-01.wav` to `-03.wav`; gravel `A\foley\stones-02.wav` | Quiet; sneak -12 dB. Loud floors must sound loud |
| `stoneHit` (missing) | `A\impact\rock-hit-01.wav`; `A\break\rock-falling-05.wav` | This is the lure: keep it clear and unfiltered |

Cut one take, trim, level by ear, never ship the long files whole. Rotate with rate jitter.

## Gaps (not done)
- Torch on/off, stone pick-up and throw, checkpoint and `caught()`: no picks; they stay procedural. The checkpoint triangle chime may sound too sweet.
- Replacement files were measured only in part for character; `eat_03` as a click and `Voice 3` as a moan are the riskiest (guesses from names).
- Loop seams not checked. Licences not verified file by file. Same-pack overlap with the owner's other games not checked.

## Owner must listen (in this order)
1. `angerdog1.ogg`: does it read as a beast or as a dog? Any barking?
2. `snore_02.ogg` and `breath.wav` slowed: chest, or a snoring person?
3. `Voice 3.wav`: unknown content.
4. `scream_02.ogg` with the cello stab: fright or cartoon?
5. Tongue click and `eat_03`.
6. `eerie_ambience.ogg` and `ominous.ogg`: seams and any melody.
