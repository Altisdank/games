# Hollow maze: entrance and scripted moments

Goal: wrong from the first step; long, drooling things that come very close and do not find you while you are silent.
Cells are (col,row) from `src/maze.js`. South = higher row (the way forward), east = higher col (the player's right going south).
Sound hooks are the names in `design/sound.md`. All times and distances are untested starting values.

## Rules for every moment
- Once per page session, keyed by id. Mark it used when it **starts**, so dying never replays it.
- At least 30 s between S3-S7. Never start during a chase, with threat above 0.6, or in the 3 s respawn grace.
- A script moves and poses a real enemy; hearing, sight and catch rules stay on. Any noise (step, stone, microphone) or a seen torch ends the script and hands the beast to normal AI. No fake monsters.
- Staged distance clamp: body centre never under 1.8 m from the player, head/jaw never under 0.8 m. A silent, dark player cannot be caught by a script.
- No stinger, flash, screen shake or forced camera. Nothing scripted is louder than the normal creature voice.
- It must read with the torch off: eyes, teeth and drool glint are emissive and faint but visible.
- Cheap: no new lights or shadows. One small `scares.js` timeline, head/neck/arm poses on the existing bodies, one drop mesh, the torch intensity value.

## S1. The entrance (first time on row 7, cell (8,7))
Never locks movement or closes a door. S2 and its sounds take priority from the moment the player is seen.

| t (s) | Sound | Light / sight |
|---|---|---|
| 0.0 | Wind, drips, ambience fade out over 0.5 s; creature voices held until 6.0 | Fog eases from the chamber value to the maze value over 2 s |
| 2.0 | Two slow wrong cello notes fade in (`mazeEnter`) | |
| 4.5 | One drip | A long drool drop falls from the ceiling at (8,8), 1.5 m beyond the player's side of the cell. No creature above it |
| 5.0 | | Torch gutters to 45% in 0.3 s, recovers over 1.2 s (skip with reduced motion) |
| 6.0 | Far thin wail, left, mostly echo | |
| 8.5 | One quiet Watcher breath directly behind | Nothing there if the player turns. Only breath-from-nowhere in the game |
| 9.0 | Ambience bed fades in over 6 s | |

## S2. The thing lying behind bars (w0, (11,8), seen from (8,8))
- Trigger: player on row 8. w0 starts **head down**, long arms folded, breathing slowly; only drool moves.
- When it has had sight of the torch for 0.3 s (first time only), force suspicion full: the head unfolds upward over 0.8 s, jaw opens (`jaw`), shriek, bar slam. It does this even if the player has already walked on to (8,9), so it is heard behind them.
- Torch off before that: it only lifts its head, sniffs toward the bars, lays it down.
- Bars are on the far side of (9,8), about 4.4 m from the closest point the player can stand: an arm reaches 2 m through them.
- **Quiet:** (8,9) checkpoint and row 10. Only drips.

## S3. The hand over your head (b0, sealed, bars at (10,12))
- Trigger: first time the player is on row 13, cols 8-11, **sneaking or still**.
- b0 walks to (10,11) and leans to the bars. Over 3 s one long arm comes through and feels along the ceiling above the player; three drops of drool land beside them. It sniffs twice, withdraws, returns to its route. About 7 s.
- Noise: existing slam on the bars. It is caged, so this is the safe place to learn the microphone. Text once, mic on: "It can hear your voice." Mic off: "It heard you. Be still."
- **Quiet:** rows 13-16 up to the throw. No scripts in the throw room.

## S4. It comes back to its door (b1, (9,16))
- Trigger: b1 finishes returning after a lure and the player is still at (9,17) or on row 18.
- Instead of facing north it stops, turns south over 2.5 s, and leans into the doorway, jaw hanging, 1.4 m at closest. Creak, wet breath, sniff. After 4 s it turns back.
- If the player has moved well on, they only hear the creak and breath behind them. No waiting is required.

## S5. Something crosses ahead (W1, (10,21), seen from (10,18))
- Setup: hold W1 still and silent at (9,21), facing east, until first trigger (hearing stays on).
- Trigger: player at (10,18), looking south within 30 degrees (only column 10 has the sightline).
- W1 walks into view at (10,21), 12 m away, stooped and too tall for the 5 m roof, turns south and goes away. About 6 s. Sound: claws only, then one moan 4 s later.
- Safe even with the torch on: it is side-on, then back-turned (110 degree cone, near sight 6 m).
- Fallback: if the player reaches row 21 another way, release W1 silently.
- **Quiet:** 30 s minimum before S6.

## S6. The niche (B2, niche (15,23)) - the centrepiece
- Trigger: player inside the niche, B2 patrolling and about to pass (14,23) (its own route). Torch may be on: the Blind cannot see it.

| t (s) | What happens |
|---|---|
| -4 | Wet footsteps approach; ambience ducks to 25%, heartbeat rises with the screen pulse |
| 0 | B2 stops at (14,23). Silence, 1.5 s |
| 1.5 | Neck turns into the niche; the head comes in slowly over 2 s to 0.8-1.4 m from the eye |
| 3.5 | Breathing with no filter; clicks right in front; a string of drool stretches and drops. Player's held-breath gasp once |
| 6.0 | Jaw opens (`jaw`), holds 1 s, shuts |
| 7.5 | Head withdraws, it walks on; shaky breath out; ambience returns over 4 s |

- Noise: it stays outside, clicking and clawing at the mouth of the niche (it never enters). Silence for 3 s sends it away.
- The same script may run at niche (1,23) if S6 has not fired: B2 takes one step from (2,24) to (2,23), then does this.

## S7. The visit (W2, bars at (8,27), seen from (8,25)-(8,26))
- Trigger: player first at (8,26) with torch off, or 15 s still at checkpoint (8,25) with torch off. The checkpoint stays quiet for those first seconds.
- W2 walks up to (8,28), folds down to the player's height and pushes its face between the bars (bars at the cell centre: jaw about 2 m away for a player right against them). Eyes search left, right, then stop on the player for 2 s. It does not see them. Drool runs down a bar. It unfolds and goes. About 9 s.
- Torch on at any time: normal sight; it shrieks and has to walk round (the twist).
- **Quiet:** then **no scripts for rows 28-38**. The twist and the last lure are real danger; the deeper bed (rows 30-39) is enough.

## S8. Goodbye (cell (8,39))
- Trigger: first time on (8,39). One long low call from deep behind, fading into the wind over 5 s. No visual. Then silence into the climb.

## Microphone (being built separately)
Suggested mapping, to be matched with that work: room noise and breathing ignored; talking counts like `walk` (14 m), shouting like `run` (24 m); Blind only, unless the owner wants Watchers to hear voice too. Scripts need no extra code: a mic noise is just a noise. The game must be just as fair with the mic off.

## To check in play
- S2: walking straight through still gets the shriek.
- S4, S6: the clamp holds when the player hugs the niche mouth or doorway. Today's unreachable-target lean (1.4 m toward you in `stalkers.js` `walk`) can put a body within 0.6 m of a player at the mouth of a niche, which counts as caught; limit it there too.
- S5, S6, S7 with torch off: the beast must actually be visible.
- Fear level, timings and sound have not been seen or heard by anyone.
