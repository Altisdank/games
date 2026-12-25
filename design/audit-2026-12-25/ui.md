# Second look: UI (2026-12-25)

Read-only audit of the merged build at commits 7d5d167 to d3d1a95, by an agent that had not built it. No browser, no ears: what was read, what was run in plain Node and what was inferred is said per row.

# Second look: group ui (54 rows)

Read at commit 7d5d167 (the merged tree). While I read, commit d239116 landed (tests, network.js, warmup.js: no UI file) and
someone else had uncommitted edits in src/main.js:128, src/warmup.js and tests/perf.mjs: none of them in the lines below.

How I know things: "read" = I read the lines. "Node" = I stepped the real module in plain Node with stand-ins for the page
(src/hud.js for the radio order, src/input.js and src/settings.js for the sneak switch and look speed). "picture" = a file
in tests/shots/ written today 11:58 to 12:13 by the test run that was going on (software rendering, emulated phone).
Nothing was run in a browser by me. No phone, microphone, speakers or graphics card.

## rows
| id | status | evidence (file:line) | note |
|---|---|---|---|
| access-1 | BUILT | style.css:51-53, 248-249; src/settings.js:11, 25-26; src/hud.js:43, 117 | body.calm gives the toast a still 4.5 s keyframe; the old media rule is gone. Read, not measured. The smoke check the FIXNOTE asked for was not added. |
| access-2 | BUILT | src/hud.js:74-95; src/story.js:322-323; style.css:197 | New state Near. Heard only if one hears you or a Blind hunts. Picture: "Near" in 20-maze-dark.png and 20c-maze-near-miss.png. |
| input-4 | BUILT | src/touchControls.js:33, 56-62, 73-74, 95 | Each held button keeps its own finger in a Map and turns the view when dragged. Read; no fingers. |
| touch-2 | BUILT | src/touchControls.js:36-42, 56-62, 95 | Same change. Pointer captured for all four hold buttons; entry removed on pointerup and pointercancel. |
| ui-4 | BUILT | index.html:70; style.css:114 | Message stands above the room buttons and collapses while empty. Picture 01-lobby.png: whole start screen fits 1280x720. |
| access-4 | BUILT | index.html:62, 67, 91; src/comfort.js:13-20; src/settings.js:11, 25; src/main.js:136; src/fear.js:105; src/shots.js:36 | Switch on the pause screen and in the start screen's dialog, read live, body.calm, warning line. |
| access-8 | BUILT | style.css:17 | A global :focus-visible outline with !important beats #card's outline:none (style.css:101). Read; not tabbed through. |
| camera-11 | BUILT | index.html:95; src/comfort.js:22; src/settings.js:13; src/input.js:38 | Slider 0.3 to 3 on pause and in the start dialog, multiplied in addLook. Node: 2x doubles it, bad values clamp. No invert. |
| creature-11 | PARTLY | style.css:187, 55, 218-220, 236 | Desktop: warning at 6%, above the caged one's face in picture 28-swedish.png; the prompt stays under it at 14%, not hidden. Phone lying down: warning at 14-21%. Defect 2. |
| director-13 | CUT | index.html:72-75, 62 | As decided: Hunted button gone, Clash kept, horror line added. Unused name left in src/main.js:209. |
| input-14 | BUILT | index.html:95; src/input.js:38; src/comfort.js:22, 30-36 | Same slider. Reachable with friends and on phones (pause works in a room; start dialog). Inverted look not built. |
| newplayer-7 | PARTLY | index.html:38-46; src/hud.js:22-23, 120-143 | Noise bar removed everywhere. Still said: "Kill your noise. The dark below is listening." and "Stay as quiet as you can", and nothing in the trench answers noise. |
| release-3 | BUILT | index.html:10, 62; style.css:96 | One line in both languages and a new description. Headphones are named only in the microphone panel. |
| soundeng-3 | BUILT | src/audio.js:42-43, 88, 97, 491; src/main.js:374 | Gain after the limiter goes to 0, outLevel() is -100 while paused, missed notes are skipped. Not listened to. |
| touch-10 | BUILT | style.css:158-159; src/touchControls.js:40, 59-61, 119; src/main.js:601 | Jump beside Rope, called Climb on the rope; the Rope finger sliding onto it climbs and stops turning the view. Not tried by hand. |
| touch-14 | BUILT | index.html:49, 90-100; style.css:206-209; src/main.js:392 | 44 px pause button on touch; sound, microphone, volume, look speed on the pause screen. Picture 26-mobile-drive.png. |
| touch-4 | BUILT | src/touchControls.js:23-27, 122-127; style.css:156-165 | Own Pick up button, fixed places, no Board in the maze. Pictures 27c-mobile-stone.png, 27d-mobile-aim.png. |
| touch-5 | BUILT | style.css:245; src/shots.js:113-116 | Buttons fade with body.hush; hand 0.55 size and nearer the edge on narrow screens. Not seen on a phone-sized picture. |
| touch-6 | BUILT | style.css:218-229, 235-243; index.html:31-37 | On touch all messages stand in one column, so none can lie on another. Not the FIXNOTE's numbers, equally good. |
| touch-7 | BUILT | style.css:204-216 | --top follows the safe area; Sound and Mic hidden on touch (now on pause); room name under the objective. Cutouts need a phone. |
| ui-11 | BUILT | style.css:218-229, 235-243 | Same column; lying down it runs between the tools and the buttons, radio included. Pictures 26, 27c, 27d: no overlap. |
| ui-12 | PARTLY | style.css:36, 72 | Only the cheap part: Sound button at .85 and a dark backing behind the vitals. Text sizes still fixed px (dropped on purpose). |
| ui-5 | BUILT | src/panel.js:22-35; src/mic.js:101, 112 | An open dialog takes every key in capture on window; Esc closes; focus goes to Done when the pressed button hides. |
| ui-7 | PARTLY | src/main.js:384, 392-398; index.html:86-115 | In: P, Esc, leaving fullscreen and a touch button pause; sound, language, settings, key list. Missing: Back to start or restart (dropped on purpose). See defect 1. |
| ui-8 | BUILT | src/mazeRun.js:175, 182; src/hud.js:36, 49-50 | "Stop. Listen." fires on landing, the two rule lines at least 8 s later; waiting lines are kept. Node: all three shown. |
| ui-9 | BUILT | src/menu.js:13-21; src/main.js:146-148; style.css:113 | With ?room= the Join row moves above solo, Join is the main button, names the room and follows an edited code. Read. |
| writer-14 | BUILT | index.html:101-113; src/comfort.js:28-36; src/mazeRun.js:241-243, 284 | Key list on the pause screen and in the start screen's settings (hidden on touch); F is taught after a catch. |
| writer-3 | BUILT | src/hud.js:21-22, 26, 36, 46-52 | Kept lines for entrance/maze and relic/hollow, relic's third line removed, scanner line first. Node: "Ask her what year" survives. No test in the repo. |
| writer-6 | BUILT | style.css:248-249 | Same fix as access-1. |
| access-10 | BUILT | index.html:93; src/input.js:4, 32-33, 50-51; src/settings.js:15 | Sneak switch, on foot only; Shift and a pause clear it (Node). It survives a respawn and the lesson still says "Hold C" (defect 9). |
| access-11 | BUILT | src/hud.js:36, 49-50, 122-124; src/mazeRun.js:175, 182 | Rule line no longer lost; the radio also waits while a scare hides the HUD (Node). |
| access-13 | BUILT | style.css:36, 72 | Backing behind the vitals when not on foot, Sound button at .85. Picture 08-mirror-flats.png reads well. |
| access-14 | BUILT | index.html:67, 90-121; src/comfort.js:11-36; src/settings.js:10-22 | One set of controls on the pause screen, lent to a dialog on the start screen; kept in localStorage. |
| access-7 | BUILT | src/comfort.js:46-51; index.html:151 | Enter or Esc closes the card: no Space, no key repeat, not while paused or with a dialog open. Read. |
| art-10 | CUT | style.css:19-25 | Nothing built; the frost is unchanged. |
| gameplay-6 | BUILT | src/mazeRun.js:175, 182; src/hud.js:49-50 | As ui-8. |
| input-11 | BUILT | src/mic.js:112; src/panel.js:22-35 | Focus goes to Done when the pressed button hides; keys cannot reach the game behind the panel. |
| input-12 | BUILT | src/menu.js:10; src/main.js:173, 179 | Enter in the code field presses Join; a second press within 0.7 s is ignored, a later one cancels. |
| input-13 | CUT | src/input.js:50 | The short-tap latch was not built. The opt-in switch of access-10 does a similar job. |
| newplayer-6 | BUILT | src/hud.js:21-22 | Descent lines swapped: scanner first. Node: shown even when the trench line comes 4.5 s later. |
| pacing-9 | BUILT | src/mazeRun.js:175, 182; src/hud.js:49-50 | As ui-8. |
| perf-9 | BUILT | src/hud.js:39; src/touchControls.js:109-111; src/main.js:604 | setText helper; setPhase returns unless something changed; body phase written only on change. |
| qa-10 | BUILT | index.html:149-150; src/comfort.js:52; src/main.js:422; src/story.js:188 | Play again reloads without the browser's question and says that it leaves the room; solo save cleared. Picture 24-ending.png. |
| release-10 | BUILT | src/menu.js:12 | Back link removed under file: and in the phone app. Not run in the desktop build. |
| release-14 | CUT | index.html:10-11 | No og tags or icon. The old "hover-racing" search text is still on line 11. |
| release-4 | BUILT | index.html:82, 123-127; src/comfort.js:38-43; src/credits.js:4-8; src/soundCredits.js:5-11 | Credits dialog on the start screen: three.js, PeerJS and five sound makers, as in assets/audio/README.md. |
| security-6 | BUILT | src/mic.js:38-42, 93, 107-108 | A refused connection stops the tracks and says so in its own words; "Turn it off" shows while waiting. |
| security-8 | BUILT | index.html:81 | Note under the room buttons, both languages, FIXNOTE's meaning. README.md:38 still says the broker is only for the handshake. |
| security-9 | BUILT | src/mic.js:21, 54-57, 129; src/main.js:416 | Track muted in a hidden tab and outside chapter 2 on foot; only in state 'on', never with the panel open or while measuring. |
| soundeng-11 | BUILT | src/mic.js:77-78; src/audio.js:88 | Peak held, falling 30 dB a second. Its use needs a real microphone and speakers. |
| touch-13 | BUILT | style.css:89, 122 | #plate ignores the pointer; card shortened under 480 px of height. Not swiped. |
| touch-8 | BUILT | src/touchControls.js:127; src/main.js:601 | Picture 27d-mobile-aim.png shows "Throw 1". |
| writer-13 | BUILT | src/hud.js:23-24 | "Most of them have no eyes" and "Fire is quiet. But it can be seen." in both languages. |
| writer-9 | BUILT | src/hud.js:15, 19, 22, 23, 29; src/mazeRun.js:28, 37, 251-252 | Every named line rewritten; "Keep the needle low" is gone in English too. Other Swedish remarks: see languages. |

Count: BUILT 46, PARTLY 4, NOT BUILT 0, CUT 4, CANNOT TELL 0.

## defects
Ranked, worst first. All found by reading unless said.

1. new (touches ui-7, access-4) | src/comfort.js:28 with src/main.js:395-397 | 85% | After using any setting on the pause screen, P and Enter no longer go on with the game. A keyboard-only player has to find Shift+Tab back to "Go on". | Pause, click or Tab to a box, slider or button in the settings, press P. The settings block stops every key, and main.js skips INPUT targets anyway. | In that keydown handler: if the key is P (no repeat) and #pause is shown, click #resume; then stop it.
2. creature-11, what is left | style.css:236 (and 218-220), style.css:55 | 55% | On a phone lying down the warning line is probably on the tall one's face again: the column starts 54 px down, the line covers 14% to 21% of the height, and the finding puts the head at about 19%. Upright the warning is higher (13% to 17%) but a radio line under it lands at 17% to 27%. On a computer the warning is clear, but the teaching prompt was neither sent elsewhere nor hidden while a warning shows (the FIXNOTE asked for one of the two): it stands at 14% to 17%, which by my sum (eye 1.7 m, head taken as 2.7 to 3.3 m up, view 55 degrees) would be about the top of the head at 3 to 4 m. | A standing Watcher 3 to 5 m ahead with a warning up; for the computer case also a lesson or the stone prompt up. Inferred from the numbers, no picture. | Make pictures with W1 at 4 m at 1280x720 and 844x390 first. Then move #prompt down while a warning is up (it comes after #warn in the page: `#warn.show ~ #prompt:not(.big) { top: 62%; }`); hiding it would also hide the chase lessons, which show together with a warning. And give #warn its own place in landscape or start that column lower.
3. new (Continue) | src/main.js:167 with index.html:64-65 | 90% | With a saved run the start screen has two equally bright main buttons, "Continue where you were" and "Wake up and play solo". check-ui's note asked for solo to step back. | A save exists and there is no invite link. | After line 167: if #continue is shown, remove class primary from #solo.
4. new | style.css:141 with index.html:149 | 80% | In play, four presses of Tab put the keyboard on the invisible "Play again from the start" button; Enter then reloads the game. A browser asks first; the desktop build does not (electron/main.cjs:14). | Desktop: Tab four times (Sound, Mic, Menu, Play again), then Enter. | style.css: `#endcard:not(.show) { visibility: hidden; }`, as #lobby.hide does.
5. new | src/main.js:203 with style.css:210-212 | 85% | A host on a phone is told to tap the room name "at the top right"; on touch it stands at the top left under the objective. | Create a room on a touch screen. | Say "the room name at the top" in both languages.
6. newplayer-7 rest | src/hud.js:22-23 | 90% | The voices still tell you to be quiet in the trench, and nothing there listens. | Fly the trench loudly. | Reword the two lines, or build the far answer the FIXNOTE preferred.
7. new | src/panel.js:20 with src/mic.js:101 | 60% | After the microphone panel is opened from the HUD button and closed, the keyboard is on that hidden button under the pause screen: Enter opens the panel again instead of going on. P and a click work. | Desktop, in the skiff: click "Mic off", Done, Enter. Needs a browser that focuses a clicked button. | In close(): if #pause is shown and the old element is not inside it, focus #resume.
8. new | src/touchControls.js:122-123 | 85% | In the swing cave and the climb (chapter 2, outside the maze) a faint "Board" button stays on touch, though the skiff is a kilometre away. touch-4 hid it in the maze only. | Phone, chapter 2 outside the maze. | Hide Exit in all of chapter 2 on foot (pass a flag in setPhase).
9. new (access-10) | src/mazeRun.js:251; src/input.js:40, 50 | 85% | With the sneak switch on, the lesson still says "Hold C to sneak", and sneaking stays on through a catch and respawn. | Turn on "Tap C to start and stop sneaking", play the maze. | Lesson text by setting; clear the latch in respawn.
10. new (touch-10 seam) | src/story.js:21, 256 with src/touchControls.js:119 | 85% | Touch help says "Hold Rope, then Jump", but as soon as the rope holds, that button reads "Climb". | Phone, climb shaft. | "Hold Rope, then Climb" / "Håll Rep och sedan Klättra".
11. new | style.css:135 with src/main.js:118-122 | 75% | On a laptop with a touch screen, one touch of the screen turns on the phone layout: the key list and the sneak switch vanish from the pause screen, and Sound and Mic leave the corner. | Touch the screen once while playing with keys. | Hide #keys and the sneak row by `@media (pointer: coarse)` instead of body.touch.
12. judgement (access-2) | src/story.js:323 | 40% | A Watcher that chases you but has lost sight shows the half-closed "Near" eye while the warning says "Run! Then break its sight." check-ui's hunk counted every chase as Heard. | Torch out or a corner turned during a Watcher chase. | Decide: count a Watcher's chase as Seen until it gives up, or leave it.
13. new | src/menu.js:10 | 55% | Holding Enter in the code field starts a join, cancels it after 0.7 s, starts again, and so on. | Hold Enter down. | `if (e.key === 'Enter' && !e.repeat)`.
14. new | src/i18n.js:17 with src/main.js:174 | 80% | Changing language while a room is being opened or joined puts the button's own label back, though a click on it still cancels. | Create a room, press the language button while waiting. | After applyLang, set the pressed button to Cancel again.
15. new | style.css:125, 138, 229 | 90% (old browsers only) | Without :has() (Firefox before 121, Safari before 15.4) the HUD stays visible under the pause screen, the "in a room" lines never show, and an empty caption row stays on touch. | Old browser. | Put a class on body from setPaused and from the room line instead.
16. tests | tests/smoke.mjs | 95% | Nothing guards the new parts: no check of the toast with reduced motion (FIXNOTE of access-1), the radio order (writer-3), the Continue button, the settings, captions, the end card's keys, the invite layout, Run plus drag. | - | Add them to the smoke test; the radio order and the sneak switch can be plain Node tests.
17. fixed while I read | tests/smoke.mjs:630-631 at 7d5d167 | 90% | The phone maze section tapped #tb-exit, which is hidden in the maze, so it would stop there. | SMOKE_ONLY=phonemaze at 7d5d167. | Done in d239116 (tests/smoke.mjs:670-672 taps #tb-pick).
18. leftovers, harmless | src/mazeRun.js:81-82, 144; src/main.js:594, 209; src/hud.js:140 | 95% | Nothing for the player. Fear and CloseShot ignore the calm value handed to them and follow() never writes; hud.update is handed noise and abyss it does not use; a "hunted" name; vitals opacity .25 loses to style.css:70. | - | Remove when next in the files.

## wiring
| list, hunk | state | file:line | note |
|---|---|---|---|
| check-ui, main.js 1 | IN | src/main.js:23-24 | |
| check-ui, main.js 2 | IN | src/main.js:101 | |
| check-ui, main.js 3 | IN | src/main.js:146-147 | before applyLang() on 148, as asked |
| check-ui, main.js 4 | IN | src/main.js:391-392 | |
| check-ui, main.js 5 | IN | src/main.js:416 | |
| check-ui, main.js 6 | IN | src/main.js:600-601 | word for word |
| check-ui, main.js 7 | IN | src/main.js:648 | |
| check-ui, "Keep core's hud.pauseChanged?.(on)" | IN | src/main.js:373-374 | set in src/comfort.js:55 |
| check-ui, "Do not add the old openPause or comfort.refresh hunks" | IN (absent) | src/main.js | no such name in the file |
| check-ui, credits.js a | IN | src/credits.js:2-3 | src/soundCredits.js is there |
| check-ui, credits.js b | IN | src/credits.js:6-8 | |
| check-ui, story.js | SUPERSEDED | src/story.js:322-323 | narrower test: `e.hears \|\| (chase && kind === 'blind')`. The eye does say Heard. See defect 12. |
| check-ui, mazeRun.js | IN | src/mazeRun.js:68 | directly before onSlam |
| check-ui, stalkers.js a | IN | src/stalkers.js:17 | |
| check-ui, stalkers.js b | IN | src/stalkers.js:347-354 | |
| check-ui, stalkers.js c | IN | src/stalkers.js:334 | |
| check-ui, stalkers.js d | IN | src/stalkers.js:368 | |
| check-ui, stalkers.js e | IN | src/stalkers.js:379 | |
| check-ui notes, Continue before #solo with class primary | IN | index.html:64 | |
| check-ui notes, take primary off #solo while it shows | MISSING | src/main.js:167; index.html:65 | defect 3 |
| check-ui notes, id in connecting() | IN | src/main.js:173 | |
| check-ui notes, #again reloads, solo save cleared in finish() | IN | src/comfort.js:52; src/story.js:188 | |
| check-ui notes, smoke test taps #tb-pick | MISSING at 7d5d167, IN since d239116 | tests/smoke.mjs:670-672 | was tests/smoke.mjs:630-631 |
| check-ui notes, #noise and #threat-fill gone | nothing to do | - | no test or source names them; no Node test of Hud exists (tests/movement.mjs:41 uses a stand-in) |
| build-maze 1 (Continue button) | IN | index.html:64 | |
| build-maze 2 (import) | IN | src/main.js:7 | |
| build-maze 3 (show and click) | IN | src/main.js:167-168 | changed: also hidden when a room parameter is given; phase checked before begin() |
| build-maze 4 (locked while connecting) | IN | src/main.js:173 | |
| build-maze 7 (stones, onRope) | SUPERSEDED | src/main.js:601 | by check-ui hunk 6 |
| build-maze 8 (end card wait in the smoke test) | MISSING at 7d5d167, IN since d239116 | tests/smoke.mjs:416-427 | |

## ids
- Used from JavaScript but not in index.html: none. Checked every `$('…')`, `getElementById` and `#id` in a querySelector in src/ and the inline script. The ids made at run time exist too: marker3 (src/main.js:361), stick, knob, tbtns and the eleven tb- buttons (src/touchControls.js:15-27).
- In index.html and never looked up by id: hud, top, msgs, caps, speedbox, cds, card, horror, modes, roomnote, links, cf-sneakrow, keys, mic-meter (style only), comfort-title, credits-title, mic-title (aria-labelledby). Driven another way: marker (hud.mark is called with the name), cap-left, cap-mid, cap-right (name built in src/hud.js:113), mic (through class micbtn, src/mic.js:110, 118). None is left undriven that should be driven.

## languages
- Every tr() call in src/ has two different texts (166 pairs read by script, the rest by eye), and every data-sv has a data-en (62 elements).
- One language only: the start failure texts, English (index.html:159, 163, 164; src/main.js:39). The default name "Drifter" (src/main.js:115, 154, 241), shown to friends in Swedish too, where the voices say "flygare". PeerJS error codes after "Nätverksfel:" (src/network.js:86).
- Swedish that reads wrong or word for word. One reader's opinion:
  - src/mazeRun.js:218 "Spring! Bryt sedan dess sikt." Literal. Better: "Spring! Ta dig sedan ur dess synhåll."
  - src/story.js:253 (touch) "Dra till höger för att se dig om" means drag to the right; meant is on the right half. Better: "Dra på högra halvan av skärmen för att se dig om".
  - src/main.js:472-473 "hoppa i fart". Better: "ta sats och hoppa".
  - src/mazeRun.js:42 "Den hör till och med smygande så här nära." Stiff. Better: "Så här nära hör den dig även när du smyger."
  - src/stalkers.js:379 caption "sniffar": in Swedish mostly said of glue. Better: "nosar" or "vädrar" (the lessons already say vädrar).
  - index.html:95 "Hur fort du vrider dig" for look speed: understood, odd. Better: "Hur snabbt du ser dig om".
  - src/story.js:213 "Hålan där under": "därunder" is one word; or "Hålan under staden".
  - src/main.js:318 "Gå ner till marken först" for a flying craft: "Flyg ner till marken först".
- The rest reads as natural Swedish to me, the radio lines above all.

## continue button
- In index.html:64, directly before #solo, hidden by its own style.
- Shown only if loadRun() gives a run and the address has no room parameter (src/main.js:167). loadRun refuses a wrong version, chapter, checkpoint or a rebuilt maze (src/story.js:63-70).
- Locked while connecting: in the list of src/main.js:173.
- Click: src/main.js:168 runs begin() and continueRun(story, run) (src/story.js:72-94). Read through: the wake line is cleared, the body phase follows on the next frame, the mouse is captured on the first click.
- Place: both buttons keep class primary (defect 3). With an invite link Continue is hidden and Join is the main button (src/menu.js:20).
- A room parameter that is not four letters hides Continue although the invite layout is not used (src/main.js:146-147 against 167). Trivial.
- No test presses the button; tests/movement.mjs:199-205 calls continueRun() only.

## captions
- Default off (src/settings.js:14; Node: false). Switch: #cf-captions (index.html:92, src/comfort.js:13, 20), on the pause screen and in the start screen's dialog.
- Fed by the creatures: Stalkers.cue() (src/stalkers.js:347-354) from cry() at the start of a chase ("shrieking", "clicking fast", 334), from breathing within 14 m of floor ("wet breathing", 368) and from the voice within 46 m ("sniffing", "clicking", "moaning", 379); handed on in src/mazeRun.js:68 to hud.caption (src/hud.js:111-116): left or right arrow, "behind you", two seconds, not during a scare. At most one per creature every 2 s.
- Not written out: their steps and claws, the bars, jaw snaps, the first scare, stone hits, the far moans of the ambience, a friend's steps.
- They carry no distance: a beast 45 m away along the floor reads like one at 4 m. "sniffing" is written up to 46 m though that sound carries 16 m (src/stalkers.js:379-380). How it reads in play was not seen.

## reduced motion (settings.calm)
- Toast: base opacity 0 (style.css:51), `.show` runs "toast" (52-53); under body.calm it runs "toastStill", opacity 1 until 90% of 4.5 s (248-249). hud.js:43 takes `.show` off at the end of either. Visible.
- Warning: display none, block with `.show` (187, 190); under calm no animation (248). Visible.
- Prompt: opacity set by hud.prompt (src/hud.js:107), a 0.4 s fade (style.css:55). Visible.
- Radio: 0.5 s fade and a 6 px slide (43-47), which stays under calm. Captions: 0.3 s fade (62-63). Visible.
- On touch the three hide by display when not shown (225); nothing there depends on motion.
- No `prefers-reduced-motion` rule is left in style.css; only src/settings.js:4 reads the system setting, and body.calm follows the player's own choice too (src/settings.js:11, 25-26).
- Read, not measured: the computed opacity of #toast with the setting on would settle it for good.

## css
- No selector names an id or class that is gone (script over style.css against index.html and src/).
- Overridden: `#langbtn` font-size 14px loses to `#card button` (style.css:95 against 100-101, 119; older than the build). `.tb.on` loses to `#tb-pick`'s own background (165-166): Pick up shows no pressed state. `border-left: 0 !important` on #radio (45) has nothing to beat. class "minor" on the two lobby buttons (index.html:67-68) has no rule of its own.
- Against JavaScript: src/hud.js:140 sets the vitals to .25 on foot, style.css:70 forces 1 (older than the build). No display toggle fights: toast, prompt, radio, captions, threat, markers, touch buttons and #continue each have one owner.
- Hidden by opacity only, so still reachable by Tab: #endcard (141), defect 4. The pause screen is not a focus trap: Shift+Tab from "Go on" lands on the hidden HUD buttons.
- :has() is needed in three rules (defect 15).

## not checked
- Anything in a browser by me: focus after a click, P after using a setting, Tab reaching Play again, the Continue click from start to maze, the invite layout, the settings dialog borrowing the pause screen's controls, the credits dialog, the end card's keys, the toast's opacity with reduced motion. One run with a keyboard settles defects 1, 4 and 7.
- The warning against the tall one's face at 3 to 8 m, on desktop and on a phone in both directions (defect 2): pictures with W1 close.
- A real phone: thumbs on Run plus drag, Rope sliding to Climb, the pause button, sliders on the pause screen under the page's touch-action: none, camera cutouts, a swipe on the start picture.
- The start screen with the Continue button showing at 1280x650 and 844x390 (one more row; Join may leave the first screen).
- The room line with three or four players (it may wrap into Sound and Menu, or under a long warning).
- Captions in a real chase: how often they come and whether far and near can be told apart.
- A real microphone and speakers: muting outside the maze, the held peak, the refused connection, the browser's recording sign.
- Ears: the pause ramp and the volume slider.
- Firefox and Safari: Space on a focused HUD button, whether a clicked button takes focus, :has().
- The desktop and phone builds: back link gone, Play again reloading.
- Swedish by a second native reader.
