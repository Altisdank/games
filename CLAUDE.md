# Spel: the game page

This repository is the website at https://altisdank.github.io/spel/. GitHub Pages serves it from the
`main` branch. It holds only finished files, nothing here is built by GitHub.

| Path | What it holds |
|------|---------------|
| `index.html` | The start page where a game is picked. One file, Swedish and English, no dependencies |
| `bilder/` | The picture of each game and the picture shown when the link is shared |
| `vinga-3d/`, `vinga/` | Web exports from Godot 4.7.2. Never edit these by hand, export again instead |
| `orbit-bloom/` | A copy of the Orbit Bloom browser game (plain JavaScript) |
| `aetheris/` | A copy of the Aetheris browser game (JavaScript, Three.js r187 and PeerJS bundled in `aetheris/vendor/`). Its source, tests and Electron/Capacitor setup live on the `aetheris-source` branch |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

The games themselves are developed in the Gamedev project folder on the owner's computer, which has its own
`CLAUDE.md` with the build commands. This folder is `D:\GameDev\Webbsida`.

## Rules

- Keep the Godot web exports without threads (`variant/thread_support=false`): GitHub Pages cannot send the headers threads need.
- Text on the page follows the owner's design rules: no labels in capitals, no small label above a heading, no strings joined with middle dots. Every string exists in Swedish and English.
- Try a change locally before pushing: `python -m http.server 5174 --directory D:/GameDev/Webbsida`.

## Graphify rule

Always build a graphify knowledge graph (`/graphify`) of this repo before answering questions about it or changing anything. If `graphify-out/` exists, query it first and rebuild/update it after changes. If graphify isn't available in the session, say so explicitly or set it up instead of skipping it.

The source of the games, and the graph that covers it, lives in the Gamedev project folder. `graphify-out/` is ignored by git here so that it is not published.
