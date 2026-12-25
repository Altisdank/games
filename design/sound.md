# Hollow maze: sound picks (superseded by `design/sound-final.md`)

This is the first list of picks, kept as a record. Where the two differ, sound-final.md is right, and `src/sounds.js` holds what the game plays.

Picked from the owner's sound library by file name, pack notes, duration and level. **Nothing has been listened to. The owner must hear every pick before it is final.**

## Identity: wet, bowed, too close
The beasts are built from things that are not monsters: a sleeper's breath, a bowed saw, a cello, a tongue click, mud.
No library roars, no jumpscare stings, no canned heartbeat blip. Silence is part of the set: the player must be able to hear breathing.

- **Blind** (blind hunter): tongue clicks, slow heavy wet breath, mud jaw.
- **Watcher** (sees light): thin reversed intake, saw-blade whine, knife-edge claws.
- Note: `maze.md` still describes the Watcher as short and hunched. The owner now wants long, gangly, drooling beasts with big jaws, so these sounds assume both types are tall.

## Licence
All files below are **CC0 1.0**, no credit needed. Licence texts: in the owner's sound library. The collections state this; files were not verified one by one.
`Maximiliano-Stradex-Ambient` has no notice of its own (covered only by the collection licence), so it is marked "weaker" below.

`ROOT` in the tables means the owner's sound library, `LAV` its folder `free-sfx\lavender-cc0-sounds`.

## Creatures

| Event (hook) | File(s) | Licence | Why | Web Audio |
|---|---|---|---|---|
| Blind breath, near (`blindBreath`) | `LAV\80-CC0-creature-sfx-2\snore_02.ogg` (0.93 s); `LAV\beast_or_animal\Growl 2.wav` (2.9 s) | CC0 | A sleeper's snore slowed down reads as a huge wet chest; the growl is the rattle under it | Inhale: snore at rate 0.6. Exhale: snore reversed at rate 0.5. Growl at rate 0.55, lowpass 380 Hz, -10 dB under the exhale |
| Watcher breath, near (new `watcherBreath`) | `LAV\80-CC0-creature-SFX\breath.ogg` (0.67 s, quiet: +12 dB); `LAV\BB_2HTC Samples Vol 4\Weird\2022-04-16 Triple-C THICCC - Heavy Breathing.wav` (0.6 s, +8 dB) | CC0 | Short and thin, clearly not the Blind | Inhale: first file reversed, rate 0.75, bandpass 900 Hz Q 1.5. Exhale: second file, rate 0.7. Uneven gaps 0.3 to 1.4 s |
| Drool (new `drool`) | `ROOT\free-sfx\plinkfx\world\water-drop-1.ogg`; `LAV\40-cc0-water-splash-slime-sfx\slime_09.ogg` | CC0 | A thick drop, then the string of saliva | Drop at rate 0.55, lowpass 1800 Hz. Slime at rate 0.7, -12 dB. Only within 4 m, every 1.5 to 5 s, panned from the creature |
| Jaw opening / snap, chase and caught (new `jaw`) | `LAV\25-CC0-mud-sfx\mud_18.ogg` (0.59 s); `LAV\100-CC0-wood-metal-SFX\wood_cracking_03.ogg` | CC0 | Mud is the lips parting, the crack is the joint | Open: mud rate 0.6 + crack rate 0.5. Snap: crack rate 0.8 + mud rate 1.2, 40 ms later |
| Sniff, search state (new `sniff`) | `LAV\80-CC0-creature-SFX\nose.ogg` (0.35 s) | CC0 | The only real nose sound in the library | 2 to 4 quick hits, 0.14 to 0.3 s apart, rate 0.7 to 0.9, the last one reversed and longer (rate 0.5). Highpass 250 Hz |
| Blind echo clicks (`blindClick`) | `LAV\BB_2HTC Samples Vol 4\Drums\2023-08-02 What Will Remain - Tongue Click.wav`; `LAV\bb - Rubik's Cube (Feb 2021)\Big Cube - Click 1.wav` | CC0 | A human tongue in the dark is worse than any creature effect | Cut one click (trim to about 80 ms). 3 to 8 hits, rate 0.55 to 0.8, gaps 0.11 s (hunting 0.05 s). Add the cube click at -12 dB. +10 dB. A 90 ms delay at 0.25 gives a wall echo |
| Watcher shriek on sight (`watcherShriek`) | `LAV\bb - Japanese Pull Saw (Oct 2021)\Wobble 02.wav` (2.4 s); `LAV\80-CC0-creature-SFX\scream_02.ogg` (0.96 s) | CC0 | A bent saw blade bends like a voice that has no throat | Saw: rate ramps 1.2 to 2.4 over 0.9 s, highpass 500 Hz. Scream from 0.25 s, rate 0.65, -8 dB. Light waveshaper on the sum. +10 dB on the saw |
| Watcher patrol moan (`watcherMoan`) | `LAV\bb - Novice Cello (Nov 2021)\C2 - Sustain 2.wav` (22 s); `LAV\MMRetroArcadeSoundsPack1_0_5\Vocal\wav\InhumanMoan2.wav` (2.56 s) | CC0 | Scratchy amateur bowing is unsteady and unpleasant; the moan gives it a mouth | Random 2.5 s slice of the cello, rate 0.8 falling to 0.7, fade 0.6 s in and out, lowpass 500 Hz. Moan at rate 0.5, -10 dB, every third time |
| Blind footsteps (`blindStep`) | `LAV\25-CC0-mud-sfx\mud_02.ogg`; `ROOT\free-sfx\plinkfx\footstep\step-stone-1.ogg` | CC0 | Long bare wet feet: slap and weight | Stone at rate 0.5, lowpass 450 Hz; mud 30 ms later, rate 0.8, -9 dB. Uneven rhythm (long, short), rate jitter 0.08 |
| Watcher claws (`watcherClaws`) | `LAV\Micro Pack - Kitchen Knives\Serrated Knife - Scrape 3.wav`; `LAV\Micro Pack - Kitchen Knives\Big Knife - Scrape 1.wav` | CC0 | Hard points dragged on stone | Play 60 to 120 ms grains from random offsets, three per step, 30 ms apart, highpass 1500 Hz, rate 0.6 to 0.9. When chasing, add one long drag at rate 0.5 |
| Joint creak (`blindCreak`) | `ROOT\alvana-sfx\foley\creak-2.wav` | CC0 | Sells long thin limbs unfolding | Rate 0.45 to 0.7, lowpass 1200 Hz |
| Bars rattle (`barsRattle`) | `LAV\100-CC0-wood-metal-SFX\metal_falling_01.ogg`; `ROOT\free-sfx\plinkfx\horror\chains-rattle-1.ogg` | CC0 | Heavy iron being thrown about | Metal at rate 0.6; chains at -6 dB, rate 0.8 |

## Player

| Event | File(s) | Licence | Why | Web Audio |
|---|---|---|---|---|
| Heartbeat (`heartbeat`) | `ROOT\alvana-sfx\body\heartbeat.wav` (1.55 s) | CC0 | A body sound, not a UI blip | Cut one lub-dub. Lowpass 180 Hz. Trigger per beat from the game so it stays in step with the screen pulse: 60 to 140 bpm, gain follows threat. Keep the current sine as a sub layer |
| Held breath: catch, hold, release (new `holdBreath`) | `LAV\warfork-cc0\sounds\players\female\gasp.ogg` (1.0 s); `LAV\warfork-cc0\sounds\players\male\gasp.ogg` (1.55 s) | CC0 | A sharp intake when a beast is very close | When a creature is within 3 m and the player is still: gasp at -14 dB, lowpass 2500 Hz, cut after 0.4 s. Then duck ambience to 25% and music to 0 while close. When it leaves: same file reversed, lowpass 900 Hz, as a shaky release. Pick one voice and keep it. Owner should check that it does not sound like a game death |
| Caught: breath at your ear (`breath`) | `ROOT\alvana-sfx\body\breath.wav` (0.57 s); `LAV\80-CC0-creature-sfx-2\slime_07.ogg` | CC0 | Close, dry, then a wet mouth | No reverb send. Breath at rate 0.55, pan 0.8. Slime 0.5 s later at rate 0.6. All other sound cut 150 ms before |

## Place

| Event | File(s) | Licence | Why | Web Audio |
|---|---|---|---|---|
| Entrance (new `mazeEnter`, once, row 6 to 7) | `LAV\bb - Novice Cello (Nov 2021)\C2 - Sustain 1.wav`; `LAV\bb - Japanese Pull Saw (Oct 2021)\Wobble 06.wav` | CC0 | A slow wrong chord and a far thin wail, no bang | See the sequence below |
| Ambience bed, loop | `ROOT\free-sfx\redeclipse-ambience\eerie_ambience.ogg` (47 s); `LAV\bb - Fans and Drones (Jul 2021)\Air Vent.wav` (56 s) | CC0 | A dark bed plus real moving air | Both `loop = true`, different lengths hide the repeat. Ambience rate 0.8, lowpass 1400 Hz. Vent rate 0.4, lowpass 250 Hz. Total about -20 dB under creatures |
| Deeper bed, climax (rows 30 to 39) | `ROOT\free-sfx\redeclipse-ambience\ominous.ogg` (34 s); `LAV\Maximiliano-Stradex-Ambient\Ambient_2.mp3` (111 s, weaker licence) | CC0 | Raises pressure without a beat | Cross-fade in over 8 s, rate 0.85 |
| Drips (`drip`) | `ROOT\free-sfx\redeclipse-ambience\water_drops.ogg` (12 s, has gaps) | CC0 | Real irregular drops | Split at the gaps and play single drops at random pan and rate 0.7 to 1.1, with a long delay send |
| Distant knock (`knock`) | `LAV\75-cc0-breaking-falling-hit-sfx\bfh1_rock_falling_02.ogg`; `LAV\MissLavs Sounds\potsandpansclean.ogg` (27 s, split into hits) | CC0 | Something moved far away | Lowpass 500 Hz, delay send high, rate 0.5 to 0.7, every 25 to 60 s |
| Scrape behind you (`scrape`, max every 20 s) | `LAV\bb - Japanese Pull Saw (Oct 2021)\Scrape 02.wav`; `LAV\MissLavs Sounds\chairwheel.ogg` | CC0 | A drag, and a squeak that should not be down here | Rate 0.5, bandpass 800 Hz, pan hard to one side and drift |
| Way out (`wind`) | `ROOT\free-sfx\redeclipse-ambience\eerie_wind.ogg` (38 s) | CC0 | Keeps the guidance wind eerie | Loop, highpass 200 Hz, gain and pan from the existing call |

### Entrance sequence (seconds after crossing)
1. 0.0: music, wind and ambience fade to silence in 0.5 s.
2. 0.5 to 2.0: nothing at all.
3. 2.0: cello sustain 1 reversed, rate 0.5, 6 s fade in, lowpass 400 Hz. A second copy at rate 0.53 makes a slow beating.
4. 4.5: one drip.
5. 6.0: saw Wobble 06, rate 0.6, lowpass 1200 Hz, far left, mostly delay.
6. 8.5: one Watcher breath, quiet, directly behind (pan 0, lowpass 1500 Hz).
7. 9.0: ambience bed fades in over 6 s, cello fades out.

## How to wire it
- Copy only the used files into the project (for example `assets/audio/maze/`); never edit the library. The project is asset-free today, so update the header in `src/audio.js`, the README and the offline or publish file list.
- Trim each take, export mono, about 96 kbps. MP3 is the safest format across browsers. Saw, knife, cube and pans files are long or multi-take: cut single hits (split on silence).
- Load with `fetch` + `decodeAudioData` when the maze is near. Keep the procedural voice as fallback until the buffer is ready. Keep the current method signatures.
- Make reversed buffers once at load (`channelData.slice().reverse()`). `playbackRate` changes length too.
- Route everything through the existing `side()` and `master` so mute, pan and muffle still apply. Add a `DynamicsCompressorNode` before the output: several files peak at 0 dB and the quiet ones need +8 to +12 dB.
- Proximity: breathing starts at 12 m path distance and is full at 3 m; drool only under 4 m. Within 6 m, duck ambience by about 8 dB. Under 4 m, breathing has no lowpass and very little delay send.
- Never play the same sample twice the same way: rate jitter 0.06, random start gap.

## Microphone (owner's idea, not part of the sound picks)
Possible with `getUserMedia` and an `AnalyserNode`: volume above a calibrated room level counts as noise the Blind hears.
It must be opt-in, analysed only in the browser, never recorded or sent, and the game must work without it.
Game audio from laptop speakers can reach the mic: request `echoCancellation: true`, recommend headphones, and test this first.

## Not verified
- No file has been heard. Riskiest guesses: snore as Blind breath, saw as shriek, female or male gasp as held breath, drum-pack tongue click.
- Whether the ambience files loop without a seam.
- The library has few real creature breaths (all under 1 s); if the built breathing sounds thin, record one (the owner breathing into a phone would do).
