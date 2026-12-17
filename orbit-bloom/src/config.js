'use strict';

// Tuning values for Orbit Bloom.
// Distances are in world units: the playfield is always 480 units wide,
// and "up" is negative y.
const CFG = {
  viewWidth: 480,
  minAspect: 1.5,        // view height / width; wider windows get side curtains
  anchor: 0.68,          // where the current world sits in the view (0 = top)
  cameraEase: 5,

  shipRadius: 6.5,
  flightSpeed: 440,      // units per second after letting go
  orbitSpeedStart: 2.5,  // radians per second on the first worlds
  orbitSpeedEnd: 4.6,    // radians per second the game creeps towards
  rampWorlds: 35,        // world size and how often worlds drift: about half way by world 25
  // Harder the longer you play, in two steps. First the gaps widen (over the
  // first ~15 worlds); then, once the player is comfortable, the pace picks up:
  // orbit speed and the rising fire start to climb after world paceFrom.
  gapStart: 175,
  gapEnd: 215,
  gapWorlds: 12,
  paceFrom: 10,
  paceWorlds: 30,
  homeRadius: 40,        // the first bloom, on a stem straight out of the burning earth
  ringGap: 30,           // orbit ring distance from a world's surface
  captureSlack: 8,       // a ring catches the seed a little outside its drawn line
  captureSlackEasy: 15,  // ... and further out on the easy stretch up to the first station
  easyUntil: 10,         // worlds 1-9 are the easy stretch: gentle gaps, slow fire, wide catch

  bloomTime: 0.45,       // seconds for a world to bloom
  swayFromWorld: 10,     // worlds start drifting sideways after this one
  moteChance: 0.4,
  moteRadius: 22,
  motePushback: 110,     // how far a sun mote shoves the fire down

  fireSpeedEasy: 12,     // up to the first station: about 20 s of rest on a world on a phone
  fireSpeedStart: 22,    // after it, climbing towards fireSpeedEnd
  fireSpeedEnd: 66,
  fireStartGap: -30,     // the fire starts just inside the bottom of the view (negative = inside)
  fireIntroGap: 170,     // where it starts before the intro brings it up
  fireMaxLag: -10,       // the fire never falls further behind than this: its wall stays in view
  introTime: 3.2,        // seconds of the opening, shown once per visit; a tap skips it
  introLock: 0.5,        // no skipping before this, so a double tap on the title does not skip it

  // Steering in flight: a small sideways push, a last chance, not free flight.
  steerAccel: 500,       // units per second squared, sideways on screen
  steerMaxAngle: 0.45,   // the flight never bends more than this (radians) from where it was aimed
  holdLaunch: 0.25,      // the launching finger steers only once held this long (a tap never steers)
  holdNew: 0.15,         // a finger put down in flight steers once held this long

  edgeMargin: 50,        // how far past the sides the seed may drift
  topMargin: 60,
  bottomMargin: 40,
  spawnAhead: 900,
  cullBelow: 600,
  restartDelay: 0.6,     // seconds before a new run can start

  // Space stations: every stationEvery worlds the world is a station. Docking
  // there pauses the fire and offers one upgrade for the rest of the run.
  stationEvery: 10,
  stationRadius: 44,
  cardLock: 0.6,
  beamTime: 1.0,         // seconds the station's tractor beam takes to bring the astronaut in         // seconds the upgrade cards ignore input after they appear
  ringFrom: 20,          // the energy ring is offered from this station on, before the wisps come
  brakeFrom: 30,         // the brake is offered from this station on
  // Upgrades: small at level 1, growing with each pick.
  steerPerLevel: 0.22,   // extra steering strength per level (x steerAccel)
  bendPerLevel: 0.16,    // thrusters: extra radians the flight may bend per level
  bendMax: 1.5,
  brakeFuel: 0.5,        // seconds of standing still per flight at level 1
  brakeFuelPerLevel: 0.35,
  // Fire wisps: drifting embers between worlds from this world on; touching one burns you.
  wispFrom: 25,
  wispChance: 0.25,
  wispChanceMax: 0.45,
  wispRadius: 8,
  // Energy ring: bursts out by itself when a wisp comes close, then recharges.
  blastRadius: 70,
  blastPerLevel: 22,
  blastCooldown: 5,
  blastCooldownPerLevel: 0.9,
  blastCooldownMin: 2.4,
};
