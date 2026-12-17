'use strict';

// Builds the endless column of worlds and the sun motes between them.
// (pickPalette never repeats the previous colour, so world 1 is never moss.)

const TAU = Math.PI * 2;

const BLOOMS = [
  { name: 'moss', light: '#7ee08a', deep: '#2f8f55', petal: '#ffe08a' },
  { name: 'coral', light: '#ffb9a8', deep: '#d4566b', petal: '#fff0d6' },
  { name: 'marigold', light: '#ffdd85', deep: '#dd8430', petal: '#fff7cf' },
  { name: 'lilac', light: '#d3c1ff', deep: '#7a5fd0', petal: '#ffd3ec' },
  { name: 'lagoon', light: '#9be8d8', deep: '#2f8f93', petal: '#fff4d6' },
];

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rand(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

// 0 on the first world, creeping towards 1 and never quite reaching it,
// so the game keeps tightening however far a player gets.
function difficulty(index) {
  return 1 - Math.exp(-Math.max(0, index) / CFG.rampWorlds);
}

// One smooth curve for the whole climb, with no steps: flat and easy over the
// first ten worlds, then steeper, then levelling off near 1.
// 0 at world 0, about 0.08 at 10, 0.28 at 20, 0.52 at 30, 0.73 at 40, 0.95 at 60.
function ramp(index) {
  const k = Math.max(0, index) / CFG.rampScale;
  return 1 - Math.exp(-k * k);
}

function gapLevel(index) {
  return ramp(index);
}

function paceLevel(index) {
  return ramp(index);
}

// How far outside its drawn ring a world catches the astronaut: wide early, narrowing.
function slackOf(world) {
  return lerp(CFG.captureSlackEasy, CFG.captureSlack, ramp(world.index));
}

function pickPalette(previous) {
  let palette = previous;
  while (palette === previous) {
    palette = BLOOMS[Math.floor(Math.random() * BLOOMS.length)];
  }
  return palette;
}

function makeWorld(index, x, y, radius, previousPalette) {
  const patches = [];
  for (let i = 0; i < 5; i++) {
    patches.push({ angle: rand(0, TAU), dist: rand(0.15, 0.8), size: rand(0.16, 0.34) });
  }
  const dots = [];
  for (let i = 0; i < 9; i++) {
    dots.push({ angle: rand(0, TAU), dist: rand(0.1, 0.85) });
  }
  return {
    index,
    x,
    y,
    baseX: x,
    radius,
    orbitR: radius + CFG.ringGap,
    palette: pickPalette(previousPalette),
    bloomed: false,
    bloom: 0,             // 0 = bare rock, 1 = in full bloom
    bloomAngle: 0,        // where the seed touched down; the bloom spreads from here
    swayAmp: 0,
    swayRate: 0,
    swayPhase: 0,
    spin: Math.random() < 0.5 ? -1 : 1,
    petals: 9 + Math.floor(Math.random() * 4),
    petalPhase: rand(0, TAU),
    patches,
    dots,
  };
}

function createHomeWorld(index = 0) {
  // The run starts on the last green bloom left on the burning earth: it stands
  // on a stem straight out of the ground, and the seed leaps off it.
  const home = makeWorld(index, CFG.viewWidth / 2, 0, CFG.homeRadius, null);
  home.palette = BLOOMS[0];
  home.home = true;
  home.bloomed = true;
  home.bloom = 1;
  home.bloomAngle = -Math.PI / 2;
  return home;
}

function createNextWorld(previous) {
  const index = previous.index + 1;
  const level = difficulty(index);
  const margin = 86;
  let radius = lerp(40, 30, level) + rand(-3, 3);

  let x;
  let gap;
  if (index === 1) {
    // The first two worlds are big, close and keep to the right:
    // an easy opening, and room for the title on the left.
    x = 356;
    gap = 160;
    radius = 44;
  } else if (index === 2) {
    x = 352;
    gap = 190;
    radius = 44;
  } else {
    gap = lerp(CFG.gapStart, CFG.gapEnd, gapLevel(index)) + rand(-10, 18);
    x = previous.baseX;
    for (let tries = 0; tries < 12; tries++) {
      x = rand(margin, CFG.viewWidth - margin);
      const sideways = Math.abs(x - previous.baseX);
      if (sideways > 45 && sideways < 230) break;
    }
  }

  // Every tenth world is a space station: big, still and near the middle.
  if (index % CFG.stationEvery === 0) {
    const station = makeWorld(index, clamp(previous.baseX + rand(-110, 110), 150, CFG.viewWidth - 150), previous.y - Math.max(gap, 190), CFG.stationRadius, previous.palette);
    station.station = true;
    return station;
  }

  const world = makeWorld(index, x, previous.y - gap, radius, previous.palette);

  // Never two drifting worlds in a row: hopping between two moving targets
  // is unfair even with perfect timing.
  if (index > CFG.swayFromWorld && !previous.swayAmp && Math.random() < 0.4 * ramp(index)) {
    // Slow enough that a world moves less than half a ring during one flight.
    world.swayAmp = rand(22, 48);
    world.swayRate = TAU / rand(4.2, 6.5);
    world.swayPhase = rand(0, TAU);
    world.baseX = clamp(world.baseX, margin + world.swayAmp, CFG.viewWidth - margin - world.swayAmp);
    world.x = world.baseX;
  }

  // Crumbling worlds, from world crumbleFrom: the first always, then now and
  // then, never two in a row and never on a drifting world.
  if (index >= CFG.crumbleFrom && !previous.crumble && !world.swayAmp && (index === CFG.crumbleFrom || Math.random() < CFG.crumbleChance)) {
    world.crumble = true;
    world.cracks = [];
    for (let i = 0; i < 5; i++) world.cracks.push({ angle: (i / 5) * TAU + rand(-0.3, 0.3), bend: rand(-0.5, 0.5), reach: rand(0.55, 0.95) });
  }

  return world;
}

// A sun mote sits roughly on the flight path between two still worlds.
function createMote(from, to) {
  if (to.index < 3 || from.swayAmp || to.swayAmp || from.station || to.station) return null;
  if (Math.random() > CFG.moteChance) return null;

  const t = rand(0.4, 0.6);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const sideways = rand(-34, 34);
  return {
    x: lerp(from.x, to.x, t) + (-dy / length) * sideways,
    y: lerp(from.y, to.y, t) + (dx / length) * sideways,
    phase: rand(0, TAU),
    taken: false,
  };
}

// A fire wisp drifts from side to side half way between two worlds. It stays far
// enough above and below both rings that a seed circling a world is never touched:
// only a flight can run into it.
function createWisp(from, to) {
  if (to.index < CFG.wispFrom || from.station || to.station) return null;
  const t = clamp((to.index - CFG.wispFrom) / 30, 0, 1);
  const chance = CFG.wispChanceMax * t * t * (3 - 2 * t);   // from none, smoothly
  if (Math.random() > chance) return null;
  const y = (from.y + to.y) / 2;
  const clear = CFG.wispRadius + CFG.shipRadius + 10;
  if (from.y - y < from.orbitR + clear || y - to.y < to.orbitR + clear) return null;
  const amp = rand(60, 150);
  return {
    x: CFG.viewWidth / 2,
    y,
    baseX: clamp(rand(140, CFG.viewWidth - 140), 30 + amp, CFG.viewWidth - 30 - amp),
    amp,
    rate: TAU / rand(3.5, 6),
    phase: rand(0, TAU),
    alive: true,
  };
}
