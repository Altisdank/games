# Hollow maze: entrance and scripted moments

Goal: wrong from the first step; long, drooling things that come very close and do not find you while you are silent.
Cells are (col,row) from `src/maze.js`. South = higher row (the way forward), east = higher col (the player's right going south).
Sound hooks are the names in `design/sound-final.md`. All times and distances are untested starting values.

**What is in the game** (`moments()` in `src/mazeRun.js`): S1, S2, S8, and one visit in the galleries: on the first
step into rows 18-24 the nearest Blind (B2) comes to smell where you stand. S6 has no script; the ordinary near miss
(`sniff` in `src/stalkers.js`) does its work. S3, S4, S5 and S7 are **cut**: the ordinary beasts and the near misses fill
those places, and more scripts would wear the fear out. Their text stays below only as a record.

## Rules for every moment
- Once per page session, keyed by id. Mark it used when it **starts**, so dying never replays it.
- At least 30 s between S3-S7. Never start during a chase, with threat above 0.6, or in the 3 s respawn grace.
- A script moves and poses a real enemy; hearing, sight and catch rules stay on. Any noise (step, stone, microphone) or a seen torch ends the script and hands the beast to normal AI. No fake monsters.
- Staged distance clamp: body centre never under 1.8 m from the player, head/jaw never under 0.8 m. A silent, dark player cannot be caught by a script.
- No stinger, flash, screen shake or forced camera. Nothing scripted is louder than the normal creature voice.
- It must read with the torch off: eyes, teeth and drool glint are emissive and faint but visible.
- Cheap: no new lights or shadows. One small `scares.js` timeline, head/neck/arm poses on the existing bodies, one drop mesh, the torch intensity value.

## S1. The entrance (built)
Starts when the player lands in the first chamber (rows 0-5), not at the door: a walker then has about 6 s of only dread
before the bars. Never locks movement or closes a door.

| t (s) | Sound | Light / sight |
|---|---|---|
| 0.0 | The air stops for 2.5 s: bed, wind and drips go, his heart and his panting wait 2 s, only his steps are left (`mazeEnter`). One radio line: "Stop. Listen. Something down here is breathing." | The view closes in a little and eases over 9 s |
| 2.5-9 | The air creeps back to half. One drip at 3 s; nothing else small moves for the first 9 s. The wrong chord, the far wail and the breath are not here: they follow the first scare (S2) | |
| 4.5 | | Torch gutters to 45% and recovers over 1.5 s (never with reduced motion) |
| 8 or later | The two radio lines about eyes and feet, only in rows 0-4 or once the first scare is over | |
| rows 6-7 | The air stops once more, until the scare or 12 s (`hush`) | |

## S2. The thing behind bars (built; w0, (11,8), seen only from (8,8))
- Trigger: first step on row 8, always there: from (8,7) and (8,9) a wall hides it. Until then no warning gives it away.
- It hurls itself at the bars, one shriek, one snap, one rattle. Its face fills the view for 1 s, a hand reaches in and drags
  the player up to the bars. For 0.8 s walking, running and jumping do nothing (looking and pause do); then it lets go.
- Reduced motion: one cut to the cage, no drag, no shake; the face and the hand are there and the hold is the same.
- After it (`fear.js`), each with room around it: the hand at 0.2 s, his cry, two sobs and a moan; at 4 s one breath from the
  cage, at 5 s a slow wrong chord, at 6.5 s a far thin wail. The breath is the caged one's own, from where it stands, so whoever
  has walked on has it behind him, and his own panting stops while it lasts. It never comes from nowhere: not if that one is
  dead, nor from more than 40 m along the floor.
- Put the torch out or walk on: it settles. No text says that it cannot get out; the bars say it.
- **Quiet:** (8,9) checkpoint and row 10. Only drips.

## S3 (CUT). The hand over your head (b0, sealed, bars at (10,12))
- Trigger: first time the player is on row 13, cols 8-11, **sneaking or still**.
- b0 walks to (10,11) and leans to the bars. Over 3 s one long arm comes through and feels along the ceiling above the player; three drops of drool land beside them. It sniffs twice, withdraws, returns to its route. About 7 s.
- Noise: existing slam on the bars. It is caged, so this is the safe place to learn the microphone. Text once, mic on: "It can hear your voice." Mic off: "It heard you. Be still."
- **Quiet:** rows 13-16 up to the throw. No scripts in the throw room.

## S4 (CUT). It comes back to its door (b1, (9,16))
- Trigger: b1 finishes returning after a lure and the player is still at (9,17) or on row 18.
- Instead of facing north it stops, turns south over 2.5 s, and leans into the doorway, jaw hanging, 1.4 m at closest. Creak, wet breath, sniff. After 4 s it turns back.
- If the player has moved well on, they only hear the creak and breath behind them. No waiting is required.

## S5 (CUT). Something crosses ahead (W1, (10,21), seen from (10,18))
- Setup: hold W1 still and silent at (9,21), facing east, until first trigger (hearing stays on).
- Trigger: player at (10,18), looking south within 30 degrees (only column 10 has the sightline).
- W1 walks into view at (10,21), 12 m away, stooped and too tall for the 5 m roof, turns south and goes away. About 6 s. Sound: claws only, then one moan 4 s later.
- Safe even with the torch on: it is side-on, then back-turned (110 degree cone, near sight 6 m).
- Fallback: if the player reaches row 21 another way, release W1 silently.
- **Quiet:** 30 s minimum before S6.

## S6. The niche (B2, niche (15,23)) - no script, the ordinary near miss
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

## S7 (CUT). The visit (W2, bars at (8,27), seen from (8,25)-(8,26))
- Trigger: player first at (8,26) with torch off, or 15 s still at checkpoint (8,25) with torch off. The checkpoint stays quiet for those first seconds.
- W2 walks up to (8,28), folds down to the player's height and pushes its face between the bars (bars at the cell centre: jaw about 2 m away for a player right against them). Eyes search left, right, then stop on the player for 2 s. It does not see them. Drool runs down a bar. It unfolds and goes. About 9 s.
- Torch on at any time: normal sight; it shrieks and has to walk round (the twist).
- **Quiet:** then **no scripts for rows 28-38**. The twist and the last lure are real danger; the deeper bed (rows 30-39) is enough.

## S8. Goodbye (built; row 38)
- Trigger: first time on row 38, past the last sleeper. Two seconds of silence, then one long low call from behind that the wind
  takes over. No visual, no text. (Row 39 would be too late: it is under 2 s from there to the climb.)

## Microphone (being built separately)
Suggested mapping, to be matched with that work: room noise and breathing ignored; talking counts like `walk` (14 m), shouting like `run` (24 m); Blind only, unless the owner wants Watchers to hear voice too. Scripts need no extra code: a mic noise is just a noise. The game must be just as fair with the mic off.

## To check in play
- S1 and S2: does a walker, and a runner (about 3 s), feel the dread before the bars?
- S4, S6: the clamp holds when the player hugs the niche mouth or doorway. Today's unreachable-target lean (1.4 m toward you in `stalkers.js` `walk`) can put a body within 0.6 m of a player at the mouth of a niche, which counts as caught; limit it there too.
- Fear level, timings and sound have not been seen or heard by anyone.
