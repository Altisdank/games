# Audio

- `raw/`: the 50 source clips, unchanged copies from free libraries. Never shipped (11 MB).
- `game/`: the finished files (mono MP3), made from `raw/` by `scripts/cut-sounds.mjs`. Only these are loaded by the game and shipped to the public page, the phone and the desktop build.

Make them again with `node scripts/cut-sounds.mjs` (all, or by name: `... snore bed`); it needs ffmpeg, and the same ffmpeg gives the same files. Each file is decoded to float, mixed to mono, cut, high-passed at 30 Hz, faded and levelled to a peak of -3 dBFS: 96 kbps, the three loops (`bed`, `deep`, `wind`) 64 kbps. A loop has its last 2 s laid over its first, and 0.15 s more of itself at both ends. The bed and the deep bed are filtered for the speed the game plays them at (`LOOP_RATE` in `src/sounds.js`, which the cutter reads): change it there and cut them again. 52 files, 782 kB; the limit is 1.5 MB.

To swap a clip: change its line in `scripts/cut-sounds.mjs`, cut it, run `node tests/sound.mjs --tune` and put the gain it prints in `src/sounds.js`. A new source needs a row below, and its maker a line in `src/soundCredits.js`.

What is cut from where and why: `design/sound-final.md`. How each event is built and how loud: `src/sounds.js`. Nobody has listened to any of it yet; clips were chosen by name and by measurement. The listening list for the owner is at the end of the plan.

## Licences: the proof for each used clip
All are CC0 1.0: no credit is required, but the game names the makers anyway. Checked 2026-12-25.

How the proof was read:
- **Page**: the maker's own page at opengameart.org was opened; it names rubberduck as author and CC0 as licence.
- **Index**: the index of the collection alvana-audio (github.com/seyedpouramir/alvana-audio, `index.json`) names the pack, maker and licence of that very file.
- **Notes**: `LICENSE-NOTES.md` of the collection free-sfx-library (github.com/Robj1925/free-sfx-library), which read each pack's own notice.
- **Same file**: all 28 files under `raw/free-sfx/` have the same SHA-256 as the entry with the same path in that collection's `CATALOG.csv`, so nothing was swapped on the way.

| Clips used | Maker and pack | Proof |
|---|---|---|
| `80-CC0-creature-SFX/`: `nose`, `scream_02`, `eat_02`, `eat_03` | rubberduck, 80 CC0 creature SFX | Page `/content/80-cc0-creature-sfx`; the files carry rubberduck's name |
| `alvana-sfx/body/breath` | rubberduck, the same pack (the same recording as its `breath.ogg`) | Index, and the page above |
| `80-CC0-creature-sfx-2/`: `snore_02`, `monster_17`, `slime_07` | rubberduck, 80 CC0 creture SFX #2 | Page `/content/80-cc0-creture-sfx-2` (spelled so); name in the files |
| `25-CC0-mud-sfx/`: `mud_02`, `mud_18` | rubberduck, 25 CC0 mud sfx | Page `/content/25-cc0-mud-sfx`; name in the files |
| `40-cc0-water-splash-slime-sfx/slime_09`, `alvana-sfx/water/slime-04` | rubberduck, 40 CC0 water / splash / slime SFX | Page `/content/40-cc0-water-splash-slime-sfx`; name in the file; Index |
| `100-CC0-wood-metal-SFX/`: `metal_falling_01`, `wood_cracking_03` | rubberduck, 100 CC0 metal and wood SFX | Page `/content/100-cc0-metal-and-wood-sfx`; name in the files |
| `75-cc0-breaking-falling-hit-sfx/bfh1_rock_falling_02`; `alvana-sfx/break/rock-falling-01`, `-04` to `-07`; `alvana-sfx/impact/rock-hit-01`, `metal-hit-03` | rubberduck, 75 CC0 breaking / falling / hit sfx | Page `/content/75-cc0-breaking-falling-hit-sfx`; Index |
| `alvana-sfx/foley/stones-02`; `alvana-sfx/footsteps/wet-01` to `-03` | rubberduck, 100 CC0 SFX #2 | Page `/content/100-cc0-sfx-2`; Index |
| `alvana-sfx/footsteps/concrete-000` to `-002` | Kenney, Impact Sounds (kenney.nl/assets/impact-sounds) | Index. Kenney's page refused the automatic check |
| `alvana-sfx/foley/creak-1` to `-3` | Kenney, RPG Audio (kenney.nl/assets/rpg-audio) | Index. As above |
| `BB_2HTC Samples Vol 4/`: Tongue Click, Heavy Breathing; `BB_Retail Therapy Sample Pack/Monster Noise 7`; `bb - Novice Cello/`: `A3 - Sforzando 1`, `C2 - Sustain 1`; `bb - Japanese Pull Saw/Scrape 02` | Ben Burnes | Notes quote his notice: "These sounds are public domain (Creative Commons 0)" |
| `redeclipse-ambience/`: `eerie_ambience`, `ominous`, `eerie_wind`, `water_drops` | garsipal | "License=CC0" and the name inside each file; his `read.txt` says the same |
| `stargate-sample-pack/karoryfer/percussion/bones_down` | Karoryfer Samples, in the Stargate sample pack | The pack's `LICENSE` is CC0 1.0 for all of it |

## The music of the ending
`game/theme.mp3` (stereo) has no source in `raw/`: it is written for the game as notes in `scripts/make-theme.py` and played by the instruments of the sound font FluidR3_GM by Frank Wen, MIT licence (Debian package `fluid-soundfont-gm`, its `copyright` file). The sound font itself is not in the repo.

## In `raw/` but not used
- `MissLavs Sounds/angerdog1`, `beast_or_animal/Growl 2`, `beast_or_animal/Voice 3`: no maker named and no notice of their own, only the collection's CC0. Do not use them.
- `alvana-sfx/body/heartbeat` (computed by the collection itself), `80-CC0-creature-SFX/breath` (double), `alvana-sfx/footsteps/concrete-003`, `-004` (nearly the same as the others).
