# Aetheris redesign (2026-12-16)

The owner's feedback: the game is boring. Finding the beacons means long, slow walks. After the last
pickup the player walked into the pillar of light and did not know how to go on. Wanted: clear guidance,
it should be scary, blind creatures in the dark, put out the torch and hide, a way to continue, call the
skiff back, and rope swinging like a web-slinger with floaty low gravity in the caves (not in the open).

English is the starting language; Swedish stays as the opt-in choice (`tr(sv, en)`).

## 1. Guidance (whole game)
- One current objective on screen at all times, plus a world marker with distance; an edge arrow when it is off screen.
- Teach each new verb once, at the moment it is needed, with the key (and the touch button).
- If the player makes no progress for about 25 s, Vesper gives a concrete radio hint.
- Never a dead end: every chapter ends by visibly pointing at the next.

## 2. Movement on foot
- Clearly faster run; low, floaty gravity with a long, controllable jump and good air control.
- Rope swing (hold right mouse or R; touch button): attaches to anchors ahead and above, pendulum with
  momentum carried into the release. Show a reticle on the anchor that would be grabbed.
- Enclosed places (trench, drowned city, caves): there is always an anchor within reach along the route.
  Open sky: no anchors, the reticle is absent.
- Falling into a gap returns the player to the last safe spot.
- Shorten the walking: beacons closer together and on the route, reachable by swinging.

## 3. After the relic: no end card, the game goes on
- Chapter 2, "The Hollow Below": the pillar of light opens the floor or a gate. A radio line and the marker lead in.
- A vertical cave to swing through (teaches the rope).
- The Blind: tall pale creatures that cannot see. They hunt sound and the roar of the torch flame.
  Warnings before danger: "Something is moving in the dark. Put out your torch." / "Hide. Stay quiet."
  Torch off (F), crouch (C) to move silently, alcoves to hide in. Running, jumping, sonic pulse and a lit
  torch draw them. A scan shows their outline for a moment but is loud. Mostly unseen: heard (positional
  audio, footsteps, clicking breaths, heartbeat) and glimpsed. A warning meter shows how close they are.
  Caught: brief dark, restart at the last checkpoint. Frightening, not gory.
- Chapter 3: climb out to a huge open cavern or the sky. "Call your skiff" (V): it flies to the player
  from any open place. Fly to a final goal, then an ending card that says what was achieved.

## Keep
Cockpit start, canyon flight, existing controls, sound on/off memory, reduced motion (no camera shake),
quiet hidden tab, multiplayer rooms (must not break), touch controls, plain ES modules with no build step,
everything procedural (no asset files), runs on a modest PC (8 GB, integrated graphics).

## Start screen robustness
The owner once saw a start screen with every label empty (script not yet run or failed). Put English text
in the HTML itself and show a short readable message if the game fails to start or WebGL is unavailable.

## Done when
A solo run can be played from the cockpit to the ending card, `tests/smoke.mjs` covers the new beats
through `window.__aetheris`, and there are no console errors.
