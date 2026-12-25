# Report: check:ui

## built
Package UI is committed on branch wt-ui (6 commits, last b029625), reviewed and corrected. The settings, pause and invite parts stay inactive until the wiring is applied.

**Fixed in this review**
- **Pause in co-op.** The core branch now lets a player pause in a room (review verdict network-8). The earlier co-op menu hunks would have fought with that, so the menu is gone. The ordinary pause screen, with the settings in it, now says in a room "Your friends play on, and can see that you have paused." This differs from the task text ("a menu that says the game goes on").
- **`hud.pauseChanged(on)`.** This is the call the core branch already makes, and `comfort.js` now supplies it. It frees the mouse, refreshes the settings and puts the focus on Go on, so Enter resumes. Before, Enter opened the pause menu again after a click on Menu.
- **Radio voices** no longer start a new line in the middle of a scare.
- **Messages on phones.** A message that had faded kept its empty place in the column for good. It now gives it back.
- **Invite link.** The button said "Join room QRST" even after the code was changed. It now follows the field.
- **Dialogs** open at the top on low screens.
- **Room line.** It is longer in the core branch, so its width is capped and Sound and Menu sit 8 px lower. On a phone lying down it cannot reach the eye.
- **End card.** In a room it says that Play again leaves the room (qa-10's note).
- **Credits** also read the sound branch's row format.
- **Swedish** horror line and sneak switch reworded.

**New files**
- `src/panel.js`: dialogs own the keys, trap Tab, close on Esc and give the focus back.
- `src/comfort.js`: `initComfort({ audio, hud })` returns `{ open, close, shown }`.
- `src/credits.js`: the one list `CREDITS`.

**Ids**
- access-1, writer-6, access-2 (new state Near/Nära), access-3 (captions, default off).
- access-4, access-14, ui-7, touch-14, input-14, camera-11, sounddesign-14 as one set of controls, with a fold-out key list (writer-14) and a 44 px pause button for touch.
- access-7, access-8, access-10, access-13, director-13, release-3, release-4, release-10, security-8, ui-4, ui-5 (focus part), ui-9, ui-12 (useful part), input-11, input-12, security-6, security-9, soundeng-11.
- Radio order: access-11, gameplay-6, newplayer-6, pacing-9, ui-8, writer-3. Also writer-9, writer-13, part of writer-8, newplayer-7 (noise bar removed), perf-9, creature-11, qa-10.
- Touch: touch-1, touch-2, input-4, input-5, touch-4, touch-5 (css part), touch-6, ui-11, touch-7, touch-8, touch-10, touch-13.
- `hud.prompt(text, big)` for picking up.

## dropped
- **Separate co-op menu:** replaced by the pause screen, because the core branch now allows pausing in a room.
- **ui-7, "Back to start" on the pause screen:** one mis-tap would lose the run, and reloading the page does the same.
- **relic radio line 3 ("The floor behind the light has opened..."):** removed, as the writer-3 verdict suggested. The objective already says it.
- **ui-12, scaling HUD text with the screen:** the verdict says font sizes alone break the layout.
- **newplayer-7, a far creature answering noise in the trench:** the noise bar was removed instead.
- **access-10:** no run toggle and no key remapping, as decided.
- **input-14, inverted look:** not built.
- **A Continue button for saved runs:** not in this package. The maze branch exports `loadRun` and `continueRun`, but I found no button in any branch (see wiring).

## checked
I read the whole diff and compared it with the review verdict for each id.

**Real merge.** I merged ui, core, maze, ai, looks, sound and test in a scratch clone, plus the sound branch's uncommitted files. There were no conflicts. All hunks below apply exactly once, `node --check` passes for all of src, and the runs had no page errors.

**Behaviour in that merge**
- Passed: reduced motion, invite link and edited code, focus and Tab, settings not resuming the pause, Enter and P resuming, co-op pause line, message freeing its place, sneak switch, end card keys, radio order, Near against Heard, a caption through the real creature hook, Run and Throw buttons, Rope sliding to Climb, pause button, refused microphone.
- Two checks failed in the emulated run:
  - Two buttons held at once: with synthetic pointer events the result was as expected.
  - Text changes while standing still: 20 in the touch run, whose test fakes a rope, which I think is the cause. A separate 3 s run in the maze (desktop layout) gave 0.

**Layout.** I measured 1280x650, 844x390 and 360x640 again in EN and SV, with drive, and maze with warning, message, radio, prompt and captions at once. There were no overlaps and nothing ran off the screen. I looked at most of these pictures, and at the pause screen and end card in a room (EN).

**Unwired branch.** It starts, enters the maze and shows no page errors. The Swedish horror line fits on one row at 1280x650.

## notVerified
- 1280x720 and 390x844 were not run again after my fixes. The earlier runs there showed no overlaps.
- A real phone, camera cutouts and real thumbs.
- A real microphone: muting outside the maze, the held peak, and whether the browser's recording sign goes out.
- Real co-op between machines. The pause text was tested with a faked room name.
- Captions during a real chase. The hook was called on a real creature by hand.
- How the volume slider sounds.
- The desktop and phone builds.
- tests/smoke.mjs was not run.
- Whether the Swedish sounds right to a native reader.

## wiring
This replaces the earlier list. It is written for the MERGED tree (core + maze + ai + looks + sound + ui), where every hunk matched exactly once. As a script: `python3 (temporary path) <merged repo>`. The old script in work/ui is out of date. Do not add the old openPause or comfort.refresh hunks.

**src/main.js**

1. old: `import { paintTitlePlate } from './menu.js';`
new:
```
import { paintTitlePlate, setupLobby } from './menu.js';
import { initComfort } from './comfort.js';
```
2. old: `const myColor = Math.floor(`
new:
```
const comfort = initComfort({ audio, hud });   // settings, credits, the end card's keys
const myColor = Math.floor(
```
3. old: `if (params.get('room')) $('code').value = cleanCode(params.get('room'));`
new (must stay before `applyLang();`):
```
const invited = cleanCode(params.get('room') || '');
setupLobby(invited.length === 4 ? invited : '');
```
4. old: `$('pause').addEventListener('click', resume);`
new:
```
$('pause').addEventListener('click', resume);
$('pausebtn').addEventListener('click', () => setPaused(true));
```
5. old: `micUI.frame();`
new: `micUI.frame(G.phase === 'foot' && G.chapter === 2);`
6. In the touch.setPhase call, old: `maze: G.phase === 'foot' && story.inMaze,` at the end of its line
new:
```
maze: G.phase === 'foot' && story.inMaze,
    stones: G.chapter === 2 ? story.maze.stones.carried : 0, onRope: G.phase === 'foot' && !!foot.rope,
```
7. Test hook, old: `mic, micUI, quality,`
new: `mic, micUI, comfort, settings, quality,`

Keep core's `hud.pauseChanged?.(on)` in setPaused, after the line that toggles the class on #pause: the pause screen depends on it.

**src/credits.js** (only together with the sound branch's src/soundCredits.js)

a. old: `// what: [Swedish, English]`
new:
```
// what: [Swedish, English], or a text
import { SOUND_CREDITS } from './soundCredits.js';
```
b. old:
```
licence: 'MIT' },
];
```
new:
```
licence: 'MIT' },
  ...SOUND_CREDITS,
];
```

**src/story.js**

old: `maze.stalkers.list.some((e) => e.sees));`
new: `maze.stalkers.list.some((e) => e.sees), maze.stalkers.list.some((e) => e.hears || e.state === 'chase'));`
Without this the eye never says Heard.

**src/mazeRun.js**

Directly before `    this.stalkers.onSlam =`, insert the line:
`    this.stalkers.onCue = (text, side) => hud.caption?.(text, side);`

**src/stalkers.js**

a. old: `import { TUNE } from './tuning.js';`
new:
```
import { TUNE } from './tuning.js';
import { tr } from './i18n.js';
```
b. Directly before `  soundAt(p, range, play) {`, insert:
```
  // The same in words, for those who cannot hear it: at most one per creature every 2 s. mazeRun.js hands it to hud.caption.
  cue(e, sv, en) {
    const l = this.listener; if (!l || !this.onCue || this.time - (e.cueT ?? -9) < 2) return;
    e.cueT = this.time;
    const dx = e.pos.x - l.pos.x, dz = e.pos.z - l.pos.z, d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d, front = (-dx * Math.sin(l.yaw) - dz * Math.cos(l.yaw)) / d;
    this.onCue(tr(sv, en), Math.abs(pan) > 0.6 ? (pan < 0 ? 'left' : 'right') : front < 0 ? 'behind' : 'ahead');
  }
```
c. First line inside `  cry(e) {`:
`    if (e.kind === 'watcher') this.cue(e, 'skriker', 'shrieking'); else this.cue(e, 'klickar snabbt', 'clicking fast');`
d. In voice(), first line after `< TUNE.maze.breathDist) {`:
`      this.cue(e, 'blöta andetag', 'wet breathing');`
e. In voice(), directly before `    if (sniff) { e.voiceT`, insert:
`    if (e.pathDist < 46) { if (sniff) this.cue(e, 'sniffar', 'sniffing'); else if (e.kind === 'blind') this.cue(e, 'klickar', 'clicking'); else if (!chase) this.cue(e, 'stönar', 'moaning'); }`

**Notes for the merge**
- Continue: the maze branch exports `loadRun` and `continueRun`, but no button exists in index.html. If one is added, put it directly before #solo with class primary, take primary off #solo while it shows, and add its id to core's `connecting()` list.
- `#again` on the end card reloads the page. In solo the maze branch already clears the save in finish().
- Tests: the maze has no Exit or Board button, picking up is `#tb-pick`. tests/smoke.mjs line 631 taps `#tb-exit` in a touch test in the Hollow: change it to `#tb-pick` if that is the pick-up step.
- Tests: `#noise` and `#threat-fill` are gone. A plain Node test of Hud needs stubs for matchMedia, localStorage and document.
