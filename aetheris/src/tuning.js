// Every feel number for movement, rope, stealth, guidance and the last flight.
export const TUNE = {
  foot: {
    walk: 8.5, run: 13.5, crouch: 4.6,
    groundAccel: 70, airAccel: 30, airDrag: 0.9,   // drag applies only with no direction held: let go to drop, hold to fly
    jump: 10.5, gravityRise: 11, gravityCut: 28, gravityFall: 13, terminal: 24,
    coyote: 0.14, buffer: 0.14,
    eye: 1.7, eyeCrouch: 1.0,
    torchRange: 70, torchPower: 90, torchDecay: 1.5, fov: 72,
  },
  rope: {
    range: 56, farRange: 84, minUp: 3, idealDist: 24, stick: 8,   // stick: another hook must score this much better to take the aim
    gravity: 15, pump: 13, pumpAgainst: 6,
    toward: 8, hop: 6, fallEase: -2, easeTime: 0.2,                  // on attach
    reel: 6, shorten: 0.82, climb: 15, minLength: 3, climbDamp: 1.6,
    releaseLift: 3, maxRise: 11, releaseBoost: 1.08, maxSpeed: 28,
  },
  // The Hollow maze (design/maze.md). Sound distances are metres along the floor.
  maze: {
    walk: 4.6, run: 7.4, sneak: 2.3, jump: 4.2,                      // jump 4.2 with gravityRise 11: apex 0.8 m
    fov: 55, fovPortrait: 68,
    tunnel: { clear: 30, black: 75, chasedClear: 24, chasedBlack: 62 },   // % of screen height
    torchRange: 18, torchPower: 34, torchDecay: 1.35, fog: 0.07, ambient: 0.04, dimLight: 7, dimRange: 7, adaptDelay: 0.8, adaptTime: 3.5,   // torch out: the eye adapts and the near stone comes back   // walls are close: a softer flame
    // scent: path metres at which one that does not perceive you still comes to smell you (near miss).
    // voiceEar: how well it hears your voice (microphone), times the voice radius below.
    watcher: { sight: 28, cone: 110, near: 6, fillNear: 0.6, fillFar: 1.2, hear: { stone: 28, run: 8, fall: 18 }, patrol: 1.6, investigate: 2.4, chase: 6.2, lose: 0.5, scent: 4, voiceEar: 0.7, sniffStop: 2.6, keepOff: 1.4 },
    blind: { hear: { sneak: 2.5, walk: 14, run: 24, air: 14, stone: 28, land: 14, fall: 30, scan: 60, sonic: 120 }, patrol: 1.8, investigate: 2.6, chase: 5.4, lose: 3, scent: 6, voiceEar: 1, sniffStop: 2.5, keepOff: 1.4 },
    investigateAt: 0.35, decay: 0.35, search: 4, spill: 4, spillCap: 0.9,
    catchLit: 1.3, catchAlways: 0.9, nicheMuffle: 0.3,
    // Near misses (per kind above, body centre to you): it stops sniffStop from you and lingers, the neck
    // brings the face the rest of the way; it never steps closer than keepOff unless chasing.
    // A sound or light within sniffSnap while it sniffs: caught. holdDist: you hold your breath.
    // faceWarn: seconds it stands close before any movement counts; then faceMove seconds of it and it snaps.
    // For snapTime after that it hears everything within snapHear. sniffRest: no smelling just after a retry.
    faceWarn: 0.8, faceMove: 0.35, snapTime: 2.2, snapHear: 4.5, sniffRest: 6, faceMin: 1.9,
    // freeze: silent this long and a charge stops at your face. rush: seconds it runs on to where it lost you.
    freeze: 0.3, rush: 4,
    // Lit or loud in a niche with it right outside (path metres) for this long: the arm reaches in.
    nicheReach: 4.5, nicheHold: 1.2,
    sniffSnap: 3, sniffLinger: 4, sniffMax: 14, visitMax: 30, sniffCooldown: 14, holdDist: 3.2, breathDist: 14,
    voice: { near: 4, far: 30 },                                     // metres heard: just over the threshold .. shouting
    blackout: 0.7, grace: 3, graceWait: 12,   // graceWait: how long the grace waits for your first step or light
    warnDist: 16, threatDist: 24,
    stone: { carry: 2, pickup: 1.8, speed: 20, up: 5, gravity: 18, regrow: 20 },
    scanAhead: 12, scanShow: 2.5,
    // The bridge rooms (design/bridge.md). fall: metres below the floor at which a fall ends (black, back on the bank).
    // boards: walking or running on the planks is heard this many times further (sneaking is not).
    // reach: seconds it gropes over the edge before it steps out. claw: seconds it hangs on at the lip.
    // plunge: seconds from the step into the air to the hit far below. Your own scream as you fall: hear.fall above.
    bridge: { fall: 6, boards: 2, reach: 1.2, claw: 0.6, plunge: 2.5 },
    // Fury, when one of them has died: within `range` metres along the floor they howl for `howl` seconds, run to
    // the edge where it went, and for `time` seconds chase `speed` times faster (still slower than your run), hear
    // walking and running `hear` times further, keep a lost trail `lose` times longer and search `search` seconds.
    // And they smell you: `scent` metres along the floor, round corners and in the dark, once they have been at the edge.
    // They come right up to you at `nose` times their chase speed, again and again. Still and silent you are not taken:
    // that rule never breaks.
    fury: { range: 60, howl: 1.5, time: 45, speed: 1.12, hear: 1.3, lose: 2, search: 7, sniffCooldown: 7, scent: 24, nose: 0.7 },
  },
  hintAfter: 25,
  flight: { climb: 24, ceiling: 170 },
};
