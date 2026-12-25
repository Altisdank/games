# Second looks, 25 December 2026

Seven builders built `design/review-2026-12-23.md` at the same time; several ended without a report and without their independent check. Eight agents that had built nothing then went through all 308 rows of the review against the merged code, one group each, and checked the builders' wiring lists line by line. They read the code and ran short plain-Node snippets of the real modules; they did not run the game in a browser, and nobody has listened to anything.

| group | rows | built | partly | not built | cut |
|---|---|---|---|---|---|
| [KEYS and TEST](keys-test.md) | 41 | 38 | 3 | 0 | 0 |
| [CORE](core.md) | 42 | 31 | 7 | 0 | 4 |
| [MAZE, first third](maze-a.md) | 38 | 31 | 1 | 6 | 0 |
| [MAZE, middle third](maze-b.md) | 38 | 28 | 2 | 6 | 2 |
| [MAZE, last third](maze-c.md) | 36 | 28 | 1 | 2 | 5 |
| [SOUND](sound.md) | 24 | 21 | 3 | 0 | 0 |
| [LOOKS](looks.md) | 35 | 26 | 7 | 0 | 2 |
| [UI](ui.md) | 54 | 46 | 4 | 0 | 4 |
| **all** | 308 | 249 | 28 | 14 | 17 |

"Built" means: the fault is gone in the way the second agent's note asked for, and the fix is reached in play. It never means that it looks, sounds or feels right. Twelve of the fourteen "not built" rows are the bridge rooms (wishes 12 to 14); the other two are the text after a catch, which named the wrong cause.

Each file has four parts: `rows` (one line per review row), `defects` (new faults found on the way, with file, line, trigger and the smallest fix), `wiring` (the builders' lists, hunk by hunk: in, missing or superseded) and `not checked`. The state of each row is also in the last column of the tables in `design/review-2026-12-23.md`.

What was done about the defects is in `design/build-2026-12-25/fix-*.md`.
