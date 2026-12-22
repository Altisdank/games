# Audio

`raw/` holds the 50 source clips picked in `design/sound-final.md`, copied unchanged from free libraries so the sound work can be done on any machine. In that file `ROOT` = `assets/audio/raw`, `LAV` = `raw/free-sfx/lavender-cc0-sounds` and `A` = `raw/alvana-sfx`.

Do not ship `raw/` with the game. Cut one take from each clip, trim it, level it and save the result as OGG in `assets/audio/`; the game loads only those finished files, and only they are copied to the public page.

## Licences and sources
All clips are CC0 as their collections state it. No credit is required; the sources are named anyway, and the game's own credits should name them too.
- `raw/alvana-sfx/`: alvana-audio, CC0, github.com/seyedpouramir/alvana-audio
- `raw/free-sfx/lavender-cc0-sounds/`, `raw/free-sfx/redeclipse-ambience/`, `raw/free-sfx/stargate-sample-pack/`: free-sfx-library, CC0, github.com/Robj1925/free-sfx-library
- Weaker evidence: `MissLavs Sounds` and `beast_or_animal` (inside `lavender-cc0-sounds`) carry no licence notice of their own. Check them at the source before the game ships with them, or pick another clip.

Nobody has listened to any of these yet. The owner must hear the picks; the order is at the end of `design/sound-final.md`.
