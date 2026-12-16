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
  rampWorlds: 35,        // how gently it gets harder: about half way by world 25
  ringGap: 30,           // orbit ring distance from a world's surface
  captureSlack: 8,       // a ring catches the seed a little outside its drawn line

  bloomTime: 0.45,       // seconds for a world to bloom
  swayFromWorld: 10,     // worlds start drifting sideways after this one
  moteChance: 0.4,
  moteRadius: 22,
  motePushback: 110,     // how far a sun mote shoves the frost down

  frostSpeedStart: 12,
  frostSpeedEnd: 62,
  frostStartGap: 160,    // below the bottom of the view at the start
  frostMaxLag: 200,      // the frost never falls further behind than this

  edgeMargin: 50,        // how far past the sides the seed may drift
  topMargin: 60,
  bottomMargin: 40,
  spawnAhead: 900,
  cullBelow: 600,
  restartDelay: 0.6,     // seconds before a new run can start
};
