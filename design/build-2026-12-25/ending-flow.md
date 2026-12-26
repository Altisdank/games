# Report: the flow of the ending

## built
Changed: `src/story.js`, `src/hud.js`, `src/main.js`, `index.html`, `style.css`, `tests/flow.mjs`, `tests/smoke.mjs` (sections `sky` and `coop`). `src/menu.js` needed nothing.

**The timeline**, in seconds of game time after `finish()`. A line waits for its moment, and until the one before has been read.

| t | line |
|---|---|
| 5.8 | Vesper: It is home. Hold still … it is waking. |
| 10.3 to 13.3 | nobody speaks; the cry comes 0.5 s after the drop (11.1) |
| 13.4 | Lamplighter: One of them climbed all the way up with you. It is gone now. |
| 17.6 to 21.2 | no words while the sky opens |
| 21.2 | Vesper: There are stars behind the sea. I had forgotten them. |
| 25.8 | Lamplighter: Ask her now, Drifter. Ask her what year it is. |
| 30.4 | Vesper: The winter you fell asleep. It is always … no. My clock just moved. |
| 36.4 | Lamplighter: The clocks stopped that winter, and so did we. Only you woke. Now time runs again. |
| 43.6 | the card, in both languages |

With all four beacons two more lines, and the card at 58:
- Vesper: The beacons remember what I forgot. It is 2480. You slept for forty winters.
- Lamplighter: They called me the Lamplighter. I lit the beacons, and went down before you. I never came up. (Here the label changes from Unknown voice to Lamplighter.)

Whoever finds the fourth beacon by flying on after the end hears these two lines then, once.

**The thread through the other lines**
- `relic`: the shard is "the piece the Core Anchor is missing", no longer the "first key".
- `wake`: Vesper said "Forty winters asleep". She cannot know that if her clock stopped that winter. Now: "One night asleep, and the frost already likes you." The true number is told by the beacons.
- The other lines about the shard, the city, the sky and the flight were read; none contradicts the ending.

**The view**: it follows the falling shape (`finale.look`), goes up as the sky opens (the anchor stays at the foot of the picture) and is back on the anchor from about 35 s. A small jolt on each ring and on the fall. From 33 s the eye draws slowly back, on under the card. With four beacons it rises to the stars again during the two extra lines. Reduced motion: none of that, one cut up, one cut back, no lean, no jolts.

**Sounds**: every beat calls its sound as `ending-sound.md` asks. `endTheme(false)` always when the card closes, also if the theme never began, and on Play again. `audio.relic()` is no longer played at the end. The chains creak twice from the second way ring, at volume 1.

**Skip**: after 3 s Enter, a click or a tap shows "Press again to skip" ("Tap again" on touch); a second within 3 s goes to the card and calls `finale.end()`. In the card's first 0.8 s no press closes it or presses a button on it, so a third tap does not throw the card away.

**On the screen**: speed, goal, marks and touch buttons go; the voices and the pause button stay. The words stand low in the picture on a dark strip, on phones too, with the skip hint under them. The keys of the flight are told before the first way ring only. Under the card nothing. The keys do nothing to the skiff until the card is closed.

**A friend**: each has his own ending. If a friend's skiff lies at the berth, yours lies beside it (9 m or more), as near the anchor. Two who arrive together turn opposite ways: the host, then the lower id, goes first on both machines.

**The card**: "The end", what was done, time, times caught, beacons, how many are still dark and that together they know the year, Play again, fly on, thanks and the credits.

**After the review**
- A pause in the card's first moment no longer locks the game.
- The saved run is kept until the card, so a page lost in the ceremony continues in chapter 3 and gets the whole ending.
- The card follows a beacon found by a friend while it is up.
- After the end a mark leads to the nearest dark beacon, and within 60 m the scan is told.
- The year is no longer told on the start screen or in the README.
- "Turn the phone sideways" is not said in the ending.

## dropped
- Nothing asked for was dropped.

## checked
- `node tests/run.mjs rules flow movement finale sky coop phone ui swedish hostleft shaders`: 11 tests, 512 checks. One failed: the new check of the mark to the beacon in `sky` measured from the skiff, while marks count from the camera. The check was corrected and `sky` run again alone: 11 checks, 0 failed. No game code was changed after the first run.
- `flow` has 74 checks, `sky` 11, `movement` 90. For the pause lock, the mark, the cry and the phone hint the browser or node test was first seen to fail on the old code; most of the other new checks in `flow` were not.
- The pause in the card's first moment was also run by touch: Resume works, the card stays, a tap closes it.
- Pictures looked at, by day and with the stars out, and the card: 1280x720, 390x844, 844x390 in English; 1280x720 (four beacons), 360x640, 740x360 in Swedish. The words lie clear of the chains at all of them. On a phone lying down the strip covers the tail of the skiff.

## notVerified
- This branch has the scene as it was before its own last round.
- Two players arriving at the same moment were run with stand-ins in `tests/flow.mjs`, not over a real connection.
- Nobody has listened to the cry at its new moment.
- Whether the lines move anyone, and whether a first-time player understands them.

## wiring
Nothing is left to do.
