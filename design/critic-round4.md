# Critic, round 4 (harsh first-time player)

Headless 960x540, muted, a few staged spots plus older close-ups in tests/shots/maze. Not a full playthrough. Sound, microphone, touch and movement feel over time are unjudged.
What works: the objective is always clear, corridors are moody, the sniffing close-up with the torch off is genuinely eerie.

## The three biggest

1. **The first scare and grab do not read.** The beast is a thin, dim shape off to one side behind bars. No hand comes into view in any of five frames; the drag just looks like the camera sliding. Red edges and two text lines cover it.
   Fix: turn the view fully onto the head (not the body centre), bring w0's face to about 1 m at eye height, and bring a big hand in from the screen edge until it covers a third of the view for about 0.4 s, then rip back. Hide all text and markers for 2 s, drop the red to about 0.3 during the lunge, and light the face.

2. **Being chased and caught is an anticlimax.** Up close the Watcher shows only flat orange legs and hips, since its head is above the screen. Then the screen is simply black.
   Fix: on catch, about 0.8 s before the fade: pull the view up, drop its head into frame with the jaw opening and filling the screen, hard shake. While chasing up close, stoop it so the head stays at eye height, and darken and texture the body so torchlight does not turn it into orange plastic.

3. **The red pulse is a permanent red filter.** At the bars it sits at about 0.86 to 0.96 strength for as long as you stand there, caged beast included, so it stops meaning anything and hides the monster.
   Fix: thinner ring (only the outer 15 percent), near zero between beats and a sharp hit on each, cap about 0.6, and let it fall to about 0.3 after 6 s when the nearest one is caged and not coming.

## Also

4. The torch hardly seems needed: after a few seconds of dark the corridor reads almost as well. Make the adapted view show only the nearest 3 to 4 m (lower `dimLight` / `dimRange`, now 7 / 10).
5. HUD kills dread and overlaps: the radio box covers the Mic button and cuts a word; marker cross, distance, eye icon, Scanner and Sonic are all on screen in the maze. In the maze hide Scanner and Sonic until used, hide the distance marker, and move the radio above the Mic button.

Seen only in a teleported run, so check by hand: the "Hook in sight" rope tip was still showing at the first scare.

## Re-check (2026-12-17)

Own muted headless shots at 1280x720 (tests/maze-shots.mjs plus a few extra spots). No page errors.

1. First scare: fixed. The head fills the middle, the hand covers about a third, no text at the lunge or hold.
2. Catch: fixed. Jaws fill the screen for both the Stare and the Listener.
3. Red pulse: fixed. Thin ring, visibly weaker after 8 and 12 s at the bars. Beat rhythm over time is unjudged.
4. Torch-off sight: fixed. Fully adapted, only the near few metres read and the far corridor is black.
5. Maze HUD: fixed at 1280x720. No Scanner, Sonic or distance marker; radio sits above Mic. Other sizes not checked.

Small leftovers, not blocking: the lit close-ups look flat tan, like plastic (a chasing Stare up close too).
Untested: sound, microphone, touch, a full playthrough.
