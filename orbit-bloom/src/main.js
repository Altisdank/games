'use strict';

// Orbit Bloom: game state, rules, input and the frame loop.
// Needs config.js, text.js, audio.js, world.js and render.js first.
(() => {
  const BEST_KEY = 'orbit-bloom-best';
  const STEER_KEY = 'orbit-bloom-steer-told';
  const CHECK_KEY = 'orbit-bloom-checkpoint';
  // Testing aid: ?level=N starts each run just below world N (10 = the first station).
  const START_LEVEL = Math.max(1, Math.min(500, parseInt(new URLSearchParams(location.search).get('level'), 10) || 1));
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const ui = {
    score: document.getElementById('score'),
    best: document.getElementById('best'),
    sound: document.getElementById('sound'),
    hint: document.getElementById('hint'),
    steerTip: document.getElementById('steer-tip'),
    intro1: document.getElementById('intro-1'),
    intro2: document.getElementById('intro-2'),
    intro3: document.getElementById('intro-3'),
    introSkip: document.getElementById('intro-skip'),
    tagline: document.getElementById('tagline'),
    startBest: document.getElementById('start-best'),
    startPrompt: document.getElementById('start-prompt'),
    overTitle: document.getElementById('over-title'),
    overScore: document.getElementById('over-score'),
    overBest: document.getElementById('over-best'),
    overPrompt: document.getElementById('over-prompt'),
    pausedTitle: document.getElementById('paused-title'),
    pausedPrompt: document.getElementById('paused-prompt'),
    stationTitle: document.getElementById('station-title'),
    stationSub: document.getElementById('station-sub'),
    stationKeys: document.getElementById('station-keys'),
    choices: document.getElementById('choices'),
    barLine: document.getElementById('bar-line'),
    continueBtn: document.getElementById('continue'),
    againStation: document.getElementById('again-station'),
    againEarth: document.getElementById('again-earth'),
    barName: document.getElementById('bar-name'),
  };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // How the 480-unit playfield maps onto the window.
  const view = {
    cw: 0,
    ch: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    height: CFG.viewWidth * CFG.minAspect,
  };

  const state = {
    mode: 'title',       // 'title' | 'intro' | 'playing' | 'station' | 'dead'
    paused: false,
    time: 0,
    score: 0,
    top: 0,              // the highest world index reached this run
    best: loadBest(),
    newBest: false,
    hops: 0,
    cause: '',
    deadFor: 0,
    worlds: [],
    motes: [],
    particles: [],
    pops: [],            // floating words: "Perfect", "Crumbling"
    combo: 0,            // perfect landings in a row
    rings: [],           // light rings that spread out on landing, launch and pickup
    calm,                // reduced motion: the renderer keeps the scenery still
    ship: null,
    anchor: null,        // the world the camera rests on
    aim: null,           // where the seed would fly if released now
    camY: 0,             // world y at the top of the view
    fireY: 0,            // world y of the fire's edge; the seed burns below it
    fireFlash: 0,        // 1 when a sun mote has just beaten the fire back
    introT: 0,           // seconds into the opening
    introFrom: 0,        // where the fire starts and ends during the opening
    introTo: 0,
    steer: 0,            // -1 left, 0 none, 1 right: the sideways nudge in flight
    steerPuff: 0,
    steerTip: false,     // the one-time steering tip is on screen
    burnY: 0,            // the highest the fire has reached this run: what burnt stays burnt
    brake: false,        // the player is asking to stand still (needs the brake upgrade)
    up: { thrust: 0, brake: 0, ring: 0 },   // upgrade levels for this run
    offer: [],           // the upgrades offered at the station the seed is docked at
    // Inside the station: walk in, the keeper talks, pick a card, walk out.
    beam: null,          // the station's tractor beam pulling the astronaut in
    bar: { phase: '', t: 0, entry: 0, shopAt: 0, leaveT: 0, fade: 0, talk: 0, visits: 0, line: '', recommend: false },
    wisps: [],
    blastCd: 0,          // seconds until the energy ring can burst again
    shake: 0,
    scrim: 1,
    milestone: 0,        // 1 right after every 25th world, fading to 0
    milestoneAt: null,
  };

  function loadBest() {
    try {
      return Math.max(0, parseInt(localStorage.getItem(BEST_KEY), 10) || 0);
    } catch (err) {
      return 0;
    }
  }

  // The steering tip is shown from the second flight until the player has steered once, ever.
  let steerTold = false;
  try {
    steerTold = localStorage.getItem(STEER_KEY) === 'yes';
  } catch (err) {
    // Without storage the tip shows once per visit.
  }
  // The opening plays once per visit, never again on a retry.
  let introSeen = START_LEVEL > 1;

  // Stations are checkpoints: the last one docked at, with the score and the
  // upgrades held there, survives closing the game.
  function loadCheckpoint() {
    try {
      const data = JSON.parse(localStorage.getItem(CHECK_KEY));
      const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
      if (!data || typeof data !== 'object' || !whole(data.index, CFG.stationEvery, 100000) || data.index % CFG.stationEvery) return null;
      if (!whole(data.score, 0, data.index) || !data.up || typeof data.up !== 'object') return null;
      const up = {};
      // 'steer' is the old steering jets, now part of the thrusters: saved levels add up.
      for (const key of ['steer', 'thrust', 'brake', 'ring']) {
        const level = data.up[key] === undefined ? 0 : data.up[key];
        if (!whole(level, 0, 50)) return null;
        if (key === 'steer') continue;
        up[key] = level;
      }
      up.thrust = Math.min(50, up.thrust + (data.up.steer || 0));
      return { index: data.index, score: data.score, up };
    } catch (err) {
      return null;
    }
  }

  function saveCheckpoint(world) {
    if (START_LEVEL > 1) return;   // test runs never leave a checkpoint
    if (checkpoint && checkpoint.index >= world.index) return;   // keep the furthest station
    checkpoint = { index: world.index, score: state.score, up: { ...state.up } };
    try {
      localStorage.setItem(CHECK_KEY, JSON.stringify(checkpoint));
    } catch (err) {
      // Without storage the checkpoint lasts for this visit only.
    }
  }

  let checkpoint = START_LEVEL > 1 ? null : loadCheckpoint();

  function saveBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (err) {
      // Storage can be blocked; the best score then lasts for this visit only.
    }
  }

  // ---------- setting up a run ----------

  // from: a checkpoint to start at its station, or nothing to start on the earth.
  function newRun(from) {
    const home = createHomeWorld(from ? from.index : START_LEVEL - 1);
    if (from) home.station = true;
    state.onEarth = !from && START_LEVEL === 1;
    ui.hint.textContent = from ? TEXT.hintStation : TEXT.hint;
    state.score = from ? from.score : START_LEVEL - 1;
    state.top = home.index;   // the highest world reached this run: drives the pace
    state.hops = 0;
    state.newBest = false;
    state.cause = '';
    state.deadFor = 0;
    state.worlds = [home];
    state.motes = [];
    state.wisps = [];
    state.beam = null;
    state.up = from ? { ...from.up } : { thrust: 0, brake: 0, ring: 0 };
    state.bar.visits = from ? 1 : 0;
    state.bar.fade = 0;
    state.blastCd = 0;
    state.brake = false;
    state.particles = [];
    state.pops = [];
    state.combo = 0;
    state.crumbleTold = false;
    state.rings = [];
    state.milestone = 0;
    state.anchor = home;
    state.aim = null;
    state.shake = 0;
    state.fireFlash = 0;
    state.steerPuff = 0;
    state.ship = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      world: home,       // the world it is circling, or null while flying
      ignore: null,      // the world it just left, so it is not caught again at once
      angle: Math.PI * 0.75,
      dir: 1,            // 1 = clockwise on screen, -1 = anticlockwise
      dist: home.orbitR,
      heading: 0,        // direction of flight
      launchAngle: 0,    // direction it was let go in; steering bends away from it only so far
      speed: 0,
      fuel: 0,           // seconds of brake left this flight
      alive: true,
      leftAt: -9,        // when it last leapt: the stretched pose right after
      squash: 0,         // 1 right on landing, easing back to 0
      tuck: 0,           // 0..1, knees pulled in while steering
      jetT: 0,           // time to the next backpack puff
      trail: [],
    };
    state.camY = home.y - view.height * CFG.anchor;
    state.fireY = state.camY + view.height + (introSeen ? CFG.fireStartGap : CFG.fireIntroGap);
    state.burnY = state.fireY;
    state.steerTip = false;
    placeOnOrbit();
    fillWorlds();
    showScore();
  }

  function fillWorlds() {
    let top = state.worlds[state.worlds.length - 1];
    while (top.y > state.camY - CFG.spawnAhead) {
      const next = createNextWorld(top);
      const wisp = createWisp(top, next);
      const mote = wisp ? null : createMote(top, next);
      if (wisp) state.wisps.push(wisp);
      if (mote) state.motes.push(mote);
      state.worlds.push(next);
      top = next;
    }

    const floor = state.camY + view.height + CFG.cullBelow;
    while (
      state.worlds.length > 3 &&
      state.worlds[0].y > floor &&
      state.worlds[0] !== state.ship.world &&
      state.worlds[0] !== state.anchor
    ) {
      state.worlds.shift();
    }
    if (state.motes.length && (state.motes[0].taken || state.motes[0].y > floor)) {
      state.motes.shift();
    }
    if (state.wisps.length && (!state.wisps[0].alive || state.wisps[0].y > floor)) {
      state.wisps.shift();
    }
  }

  // ---------- the seed ----------

  function orbitSpeed() {
    return lerp(CFG.orbitSpeedStart, CFG.orbitSpeedEnd, paceLevel(state.top));
  }

  function placeOnOrbit() {
    const ship = state.ship;
    ship.x = ship.world.x + Math.cos(ship.angle) * ship.dist;
    ship.y = ship.world.y + Math.sin(ship.angle) * ship.dist;
  }

  function orbit(dt) {
    const ship = state.ship;
    ship.angle += ship.dir * orbitSpeed() * dt;
    ship.dist += (ship.world.orbitR - ship.dist) * Math.min(1, dt * 12);
    placeOnOrbit();
  }

  // Which way the seed would leave, and which world it would reach.
  function aim() {
    const ship = state.ship;
    const tx = -Math.sin(ship.angle) * ship.dir;
    const ty = Math.cos(ship.angle) * ship.dir;
    const ceiling = state.camY - CFG.topMargin;
    const floor = state.camY + view.height + CFG.bottomMargin;
    let target = null;
    let nearest = Infinity;
    let targetX = 0;
    for (const world of state.worlds) {
      if (world === ship.world || world.gone || world.y + world.orbitR < ceiling || aboveGate(world)) continue;
      // A drifting world will have moved by the time the seed gets there,
      // so judge the aim against where it will be, not where it is now.
      const reach = world.orbitR + slackOf(world);
      let wx = world.x;
      if (world.swayAmp) {
        for (let i = 0; i < 4; i++) {
          const ex = wx - ship.x;
          const ey = world.y - ship.y;
          const side = ex * ty - ey * tx;
          const entry = ex * tx + ey * ty - Math.sqrt(Math.max(0, reach * reach - side * side));
          wx = swayX(world, state.time + Math.max(0, entry) / CFG.flightSpeed);
        }
      }
      const dx = wx - ship.x;
      const dy = world.y - ship.y;
      const along = dx * tx + dy * ty;
      if (along <= 0 || along >= nearest) continue;
      const miss = Math.abs(dx * ty - dy * tx);
      // Where the seed would first touch the ring must still be on screen,
      // or it would be lost off the top before it gets there.
      const entryY = ship.y + ty * (along - Math.sqrt(Math.max(0, reach * reach - miss * miss)));
      if (entryY < ceiling + 40) continue;
      // The same for the bottom and the sides: a jump down to a world whose ring
      // starts below the view would be lost before it gets there.
      const entryX = ship.x + tx * (along - Math.sqrt(Math.max(0, reach * reach - miss * miss)));
      if (entryY > floor - 40 || entryX < -CFG.edgeMargin + 20 || entryX > CFG.viewWidth + CFG.edgeMargin - 20) continue;
      // The guide promises a catch only with a little room to spare, so a
      // jump it lights up is never lost to rounding on a grazing path.
      if (miss <= reach - 3) {
        target = world;
        nearest = along;
        targetX = wx;
      }
    }
    return { tx, ty, world: target, x: targetX };
  }

  // A station not yet docked at is a gate: nothing above it can be aimed at or
  // caught until the seed has docked there, so no station is ever skipped.
  function aboveGate(world) {
    for (const w of state.worlds) {
      if (w.station && !w.bloomed) return world.y < w.y;
    }
    return false;
  }

  function swayX(world, time) {
    return world.baseX + Math.sin(time * world.swayRate + world.swayPhase) * world.swayAmp;
  }

  function release() {
    const ship = state.ship;
    const world = ship.world;
    if (!world) return;
    const tx = -Math.sin(ship.angle) * ship.dir;
    const ty = Math.cos(ship.angle) * ship.dir;
    ship.vx = tx * CFG.flightSpeed;
    ship.vy = ty * CFG.flightSpeed;
    ship.launchAngle = Math.atan2(ty, tx);
    ship.heading = ship.launchAngle;
    ship.speed = CFG.flightSpeed;
    ship.fuel = state.up.brake ? CFG.brakeFuel + CFG.brakeFuelPerLevel * (state.up.brake - 1) : 0;
    ship.ignore = world;
    ship.world = null;
    ship.leftAt = state.time;
    ship.squash = 0;
    state.aim = null;
    state.hops += 1;
    if (!steerTold && state.hops >= 2 && !state.steerTip) showSteerTip();
    spray(ship.x, ship.y, 7, {
      colours: ['#fff4d6', world.palette.petal],
      heading: Math.atan2(-ty, -tx),
      spread: 0.9,
      speed: [40, 150],
      life: [0.25, 0.55],
      size: [1.5, 3],
      kind: 'streak',
    });
    ring(ship.x, ship.y, 4, 26, 0.35, '#fff4d6', 2, 0.6);
    Sound.launch();
    syncDom();
  }

  // The next station up not yet docked at: its beam guards it.
  function beamGate() {
    for (const w of state.worlds) {
      if (w.station && !w.bloomed) return state.anchor && state.anchor.y > w.y ? w : null;
    }
    return null;
  }

  function startBeam(world) {
    const ship = state.ship;
    state.beam = { t: 0, x0: ship.x, y0: ship.y, world };
    ship.vx = 0;
    ship.vy = 0;
    ship.speed = 0;
    Sound.beam();
  }

  // Pulled along the beam to the station's ring, shimmering, then docked.
  function runBeam(dt) {
    const ship = state.ship;
    const beam = state.beam;
    const world = beam.world;
    beam.t += dt;
    const a = Math.atan2(beam.y0 - world.y, beam.x0 - world.x);
    const tx = world.x + Math.cos(a) * world.orbitR;
    const ty = world.y + Math.sin(a) * world.orbitR;
    const k = clamp((beam.t - 0.15) / 0.75, 0, 1);
    const eased = k * k * (3 - 2 * k);
    ship.x = lerp(beam.x0, tx, eased);
    ship.y = lerp(beam.y0, ty, eased);
    if (beam.t >= CFG.beamTime) {
      state.beam = null;
      capture(world, ship.x - world.x, ship.y - world.y, world.orbitR);
    }
  }

  function fly(dt) {
    const ship = state.ship;
    if (state.beam) {
      runBeam(dt);
      return;
    }
    // A small sideways push on screen, then back to full flight speed, so
    // steering bends the path a little and never speeds the seed up or slows it.
    // The aim guide is only drawn while circling, from the unsteered tangent,
    // so steering can never make it lie.
    // The bend is capped, so a held key or finger can save a near miss but
    // cannot turn the seed round, until thrusters raise the cap.
    // The push is sideways on screen: what it does to the heading is the part of
    // it across the flight (none when already flying straight that way).
    if (state.steer && !(state.brake && ship.fuel > 0)) {
      const accel = CFG.steerAccel * (1 + CFG.steerPerLevel * state.up.thrust);
      const bend = Math.min(CFG.bendMax, CFG.steerMaxAngle + CFG.bendPerLevel * state.up.thrust);
      let turn = ship.heading + (state.steer * accel * dt * -Math.sin(ship.heading)) / CFG.flightSpeed - ship.launchAngle;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      ship.heading = ship.launchAngle + clamp(turn, -bend, bend);
      steerPuffs(dt);
      if (state.steerTip) hideSteerTip();
    }
    // The brake: stop for a moment while fuel lasts, then off again at full speed.
    if (state.brake && ship.fuel > 0) {
      ship.fuel = Math.max(0, ship.fuel - dt);
      ship.speed = Math.max(0, ship.speed - (CFG.flightSpeed / 0.15) * dt);
      brakePuffs(dt);
    } else {
      ship.speed = Math.min(CFG.flightSpeed, ship.speed + (CFG.flightSpeed / 0.1) * dt);
    }
    ship.vx = Math.cos(ship.heading) * ship.speed;
    ship.vy = Math.sin(ship.heading) * ship.speed;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    jetPuffs(dt);

    // The world just left stays ignored until the start of this step is already
    // out of its catch range. The seed flies straight and only gets farther from
    // it, so the whole-step check below can never catch it again, at any frame
    // rate (a long 30 fps step used to look back into the ring it just left).
    if (ship.ignore) {
      const fromX = ship.x - ship.vx * dt;
      const fromY = ship.y - ship.vy * dt;
      const gone = Math.hypot(fromX - ship.ignore.x, fromY - ship.ignore.y);
      if (gone > ship.ignore.orbitR + slackOf(ship.ignore) + 14) ship.ignore = null;
    }

    // Check the whole step, not only where the seed ends up: a path that only
    // grazes a ring could otherwise slip between two frames, even though the
    // aim guide said it would be caught.
    const stepX = ship.vx * dt;
    const stepY = ship.vy * dt;
    const stepLen2 = stepX * stepX + stepY * stepY || 1;
    for (const world of state.worlds) {
      if (world === ship.ignore || world.gone || aboveGate(world)) continue;
      const along = clamp(((world.x - (ship.x - stepX)) * stepX + (world.y - (ship.y - stepY)) * stepY) / stepLen2, 0, 1);
      const px = ship.x - stepX + stepX * along;
      const py = ship.y - stepY + stepY * along;
      const dx = px - world.x;
      const dy = py - world.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= world.orbitR + slackOf(world)) {
        ship.x = px;
        ship.y = py;
        capture(world, dx, dy, dist);
        return;
      }
    }

    for (const mote of state.motes) {
      if (mote.taken) continue;
      if (Math.hypot(ship.x - mote.x, ship.y - mote.y) <= CFG.moteRadius + CFG.shipRadius) {
        collect(mote);
      }
    }

    const lost =
      ship.x < -CFG.edgeMargin ||
      ship.x > CFG.viewWidth + CFG.edgeMargin ||
      ship.y < state.camY - CFG.topMargin ||
      ship.y > state.camY + view.height + CFG.bottomMargin;
    // No flight gets past a station not yet docked at: its tractor beam takes the
    // astronaut in, whether the flight overshoots it or flies off the screen.
    const gate = beamGate();
    // Passing its height always triggers it; leaving the screen does when the
    // station is no more than a screen away (a wild throw far below it just fails).
    if (gate && (ship.y < gate.y - 6 || (lost && ship.y - gate.y < view.height))) {
      startBeam(gate);
      return;
    }
    if (lost) die('space');
  }

  // Little puffs out of the side away from the turn, so the nudge can be seen.
  function steerPuffs(dt) {
    state.steerPuff -= dt;
    if (state.steerPuff > 0) return;
    state.steerPuff = 0.05;
    const ship = state.ship;
    spray(ship.x - state.steer * 5, ship.y, 2, {
      colours: ['#fff4d6', '#b4e89a'],
      heading: state.steer > 0 ? Math.PI : 0,
      spread: 0.8,
      speed: [50, 110],
      life: [0.15, 0.3],
      size: [1.2, 2],
      kind: 'streak',
    });
  }

  // The backpack jet: soft puffs left behind along the flight, so a leap reads as pushed.
  function jetPuffs(dt) {
    const ship = state.ship;
    ship.jetT -= dt;
    if (ship.jetT > 0 || ship.speed < 1) return;
    ship.jetT = calm ? 0.12 : 0.045;
    const back = ship.heading + Math.PI;
    // The pack sits behind the astronaut's back: a little behind and to the side.
    const bx = ship.x + Math.cos(back) * 9 + Math.cos(ship.heading - Math.PI / 2) * 8;
    const by = ship.y + Math.sin(back) * 9 + Math.sin(ship.heading - Math.PI / 2) * 8;
    spray(bx, by, 1, {
      colours: ['#fff1a8', '#ffb02e', '#f4f2ee'],
      heading: back,
      spread: 0.5,
      speed: [30, 70],
      life: [0.25, 0.45],
      size: [2.2, 3.6],
      kind: 'puff',
    });
  }

  // A floating word over the play, in world space.
  function pop(x, y, text, colour, big) {
    state.pops.push({ x, y, text, colour, big, life: 1.1, max: 1.1 });
    if (state.pops.length > 6) state.pops.shift();
  }

  function brakePuffs(dt) {
    state.steerPuff -= dt;
    if (state.steerPuff > 0) return;
    state.steerPuff = 0.05;
    const ship = state.ship;
    spray(ship.x + Math.cos(ship.heading) * 6, ship.y + Math.sin(ship.heading) * 6, 2, {
      colours: ['#fff4d6', '#9be8d8'],
      heading: ship.heading,
      spread: 0.7,
      speed: [60, 130],
      life: [0.15, 0.3],
      size: [1.2, 2],
      kind: 'streak',
    });
  }

  function capture(world, dx, dy, dist) {
    const ship = state.ship;
    // How close the flight line passes the world's centre: through the middle is perfect.
    const speed = Math.hypot(ship.vx, ship.vy);
    const miss = speed > 1 ? Math.abs(dx * ship.vy - dy * ship.vx) / speed : Infinity;
    const perfect = !state.beam && !world.bloomed && miss < world.orbitR * CFG.perfectMiss;
    // Landing: squash, a quick shock ring and a small jolt.
    ship.squash = 1;
    // The side the seed comes in on decides which way round it circles.
    ship.dir = dx * ship.vy - dy * ship.vx >= 0 ? 1 : -1;
    ship.world = world;
    ship.ignore = null;
    ship.angle = Math.atan2(dy, dx);
    ship.dist = dist;
    ship.vx = 0;
    ship.vy = 0;
    state.anchor = world;
    // A finger held from this flight must not steer the next one.
    steerTouches.clear();
    readSteer();

    ring(ship.x, ship.y, 6, 44, 0.28, '#fff1a8', 3, 0.85);
    startCrumble(world);

    if (world.bloomed) {
      state.combo = 0;   // back on a world already awake: the perfect run ends
      ring(ship.x, ship.y, 4, 22, 0.3, world.palette.petal, 2, 0.5);
      Sound.settle();
      return;
    }

    world.bloomed = true;
    world.bloomAngle = ship.angle;
    state.top = Math.max(state.top, world.index);
    state.score += 1;
    showScore();
    bumpScore();
    spray(ship.x, ship.y, 16, {
      colours: [world.palette.light, world.palette.petal, world.palette.deep],
      speed: [60, 230],
      life: [0.5, 1.1],
      size: [2, 4.5],
    });
    // Petals thrown off the world as it wakes up.
    spray(world.x + Math.cos(ship.angle) * world.radius, world.y + Math.sin(ship.angle) * world.radius, 14, {
      colours: [world.palette.petal, world.palette.light],
      heading: ship.angle,
      spread: 2.2,
      speed: [70, 210],
      life: [0.7, 1.3],
      size: [2.4, 4],
      kind: 'petal',
    });
    ring(world.x, world.y, world.radius, world.orbitR * 1.75, 0.6, world.palette.light, 4, 0.6);
    ring(world.x, world.y, world.radius * 0.8, world.orbitR * 1.25, 0.45, '#fffbea', 2, 0.5);
    Sound.land(state.score);
    if (!calm) state.shake = Math.max(state.shake, 0.3);
    // Sparks out of the touch point, away from the world.
    spray(ship.x, ship.y, 10, {
      colours: ['#fff1a8', '#ffb02e', '#ffffff'],
      heading: ship.angle,
      spread: 1.8,
      speed: [120, 280],
      life: [0.2, 0.45],
      size: [1.4, 2.4],
      kind: 'streak',
    });
    if (perfect) {
      state.combo += 1;
      pop(ship.x, ship.y - 30, TEXT.perfect(state.combo), '#fff1a8', state.combo > 1);
      ring(world.x, world.y, world.orbitR, world.orbitR * 2.1, 0.5, '#fff1a8', 3, 0.9);
      spray(world.x, world.y, 10 + Math.min(state.combo, 5) * 3, {
        colours: ['#fff1a8', '#7ee08a', '#ffffff'],
        speed: [90, 260],
        life: [0.5, 1],
        size: [2, 3.5],
        kind: 'petal',
      });
      Sound.perfect(state.combo);
    } else {
      state.combo = 0;
    }
    if (state.score % 25 === 0) celebrate(world);
    if (world.station) dock(world);
  }

  // ---------- the space station: one upgrade, while the fire waits ----------

  // Every upgrade, in the order they open up. Those not open yet are shown
  // greyed out, so the player can see what is coming. from: station number, or 0 for later.
  const UPGRADES = [
    { key: 'thrust', from: 1 },
    { key: 'ring', from: CFG.ringFrom / CFG.stationEvery },
    { key: 'brake', from: CFG.brakeFrom / CFG.stationEvery },
    { key: 'shield', from: 0 },
    { key: 'magnet', from: 0 },
  ];

  function isOpen(entry, station) {
    return entry.from > 0 && station >= entry.from;
  }

  // The energy ring is recommended once wisps are on the way, until it is owned.
  function recommended(key, station) {
    return key === 'ring' && !state.up.ring && station >= CFG.ringFrom / CFG.stationEvery;
  }

  function pick(lines) {
    return lines[Math.floor(Math.random() * lines.length)];
  }

  function say(line) {
    state.bar.line = line;
    state.bar.talk = 0.35 + line.length * 0.03;
    ui.barLine.textContent = line;
    Sound.grunt(2 + Math.min(5, Math.round(line.length / 8)));
  }

  function dock(world) {
    state.mode = 'station';
    const bar = state.bar;
    bar.visits += 1;
    bar.world = world;
    bar.phase = 'enter';
    bar.t = 0;
    bar.entry = bar.visits === 1 ? 1.9 : 0.8;   // quick on later visits
    bar.leaveT = 0;
    const station = world.index / CFG.stationEvery;
    bar.station = station;
    state.offer = UPGRADES.filter((u) => isOpen(u, station)).map((u) => u.key);
    ui.stationTitle.textContent = TEXT.stationNo(station);
    ui.stationKeys.textContent = TEXT.keyHint(state.offer.length);
    ui.choices.textContent = '';
    for (const entry of UPGRADES) {
      const key = entry.key;
      const open = isOpen(entry, station);
      const [name, what] = TEXT.upgrades[key];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = open ? 'choice' : 'choice locked';
      const head = document.createElement('span');
      head.className = 'choice-name';
      head.textContent = name;
      const level = document.createElement('span');
      level.className = 'choice-level';
      if (open) {
        button.dataset.key = key;
        level.textContent = TEXT.level(state.up[key] + 1);
      } else {
        // Locked: greyed, out of the tab order, and no touch, click or key reaches it.
        button.disabled = true;
        button.tabIndex = -1;
        level.textContent = entry.from ? TEXT.fromStation(entry.from) : TEXT.comingLater;
      }
      button.append(head, level);
      if (open && recommended(key, station)) {
        button.classList.add('recommended');
        const tag = document.createElement('span');
        tag.className = 'choice-tag';
        tag.textContent = TEXT.recommended;
        button.append(tag);
      }
      if (open) {
        const body = document.createElement('span');
        body.className = 'choice-what';
        body.textContent = what;
        button.append(body);
        // Pointer clicks only; keys are handled in the keydown handler, so a held
        // or repeating Space or Enter can never press a card.
        button.addEventListener('click', (event) => {
          if (event.detail === 0) return;
          if (cardsOpen() && pressAt >= state.bar.shopAt + CFG.cardLock) choose(key);
        });
      }
      ui.choices.append(button);
    }
    // Locked cards go two to a row; an odd one out takes the whole row.
    const locked = ui.choices.querySelectorAll('.locked');
    if (locked.length % 2) locked[locked.length - 1].classList.add('wide');
    ui.choices.scrollTop = 0;
    syncDom();
    requestAnimationFrame(markScroll);
  }

  // Cards take no input that started before they appeared, nor in their first moments.
  function cardsOpen() {
    return state.mode === 'station' && state.bar.phase === 'shop' && state.time - state.bar.shopAt >= CFG.cardLock;
  }

  function openShop() {
    const bar = state.bar;
    bar.phase = 'shop';
    bar.shopAt = state.time;
    // The keeper raises a brow and points while he talks about a recommended card.
    bar.recommend = state.offer.some((key) => recommended(key, bar.station || 0));
    // Once wisps are coming and the ring is not owned, he says so (gruffly).
    if (recommended('ring', bar.station || 0)) say(pick(TEXT.warn));
    else say(pick(bar.visits === 1 ? TEXT.keeper.greet : TEXT.keeper.again));
    syncDom();
  }

  function choose(key) {
    if (!cardsOpen() || !state.offer.includes(key)) return;
    state.up[key] += 1;
    state.bar.phase = 'leave';
    state.bar.leaveT = 1.1;
    say(pick(TEXT.keeper.buy));
    Sound.mote();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    syncDom();
  }

  function undock() {
    saveCheckpoint(state.bar.world);
    state.mode = 'playing';
    state.bar.phase = '';
    const ship = state.ship;
    ring(ship.x, ship.y, 6, 60, 0.5, '#9be8d8', 3, 0.8);
    syncDom();
  }

  function runBar(dt) {
    const bar = state.bar;
    bar.t += dt;
    bar.talk = Math.max(0, bar.talk - dt);
    if (bar.phase === 'enter' && bar.t >= bar.entry) openShop();
    if (bar.phase === 'leave') {
      bar.leaveT -= dt;
      if (bar.leaveT <= 0) undock();
    }
  }

  // ---------- fire wisps and the energy ring ----------

  function updateWisps(dt) {
    const ship = state.ship;
    let near = false;
    const reach = CFG.blastRadius + CFG.blastPerLevel * (state.up.ring - 1);
    for (const wisp of state.wisps) {
      if (!wisp.alive) continue;
      wisp.x = wisp.baseX + Math.sin(state.time * wisp.rate + wisp.phase) * wisp.amp;
      const d = Math.hypot(wisp.x - ship.x, wisp.y - ship.y);
      if (state.mode === 'playing' && ship.alive && d < CFG.wispRadius + CFG.shipRadius - 1) {
        die('wisp');
        return;
      }
      // Only in flight: a seed circling a world is out of every wisp's reach anyway.
      if (d < reach - 10 && !ship.world) near = true;
    }
    state.blastCd = Math.max(0, state.blastCd - dt);
    if (state.up.ring && near && state.blastCd <= 0 && state.mode === 'playing' && ship.alive) blast(reach);
  }

  // The energy ring bursts out by itself: no aiming and no button.
  function blast(reach) {
    const ship = state.ship;
    state.blastCd = Math.max(CFG.blastCooldownMin, CFG.blastCooldown - CFG.blastCooldownPerLevel * (state.up.ring - 1));
    ring(ship.x, ship.y, 8, reach, 0.45, '#9be8d8', 6, 0.9);
    ring(ship.x, ship.y, 4, reach * 0.7, 0.35, '#fffbea', 2, 0.8);
    if (!calm) state.shake = Math.max(state.shake, 0.3);
    for (const wisp of state.wisps) {
      if (!wisp.alive || Math.hypot(wisp.x - ship.x, wisp.y - ship.y) > reach) continue;
      wisp.alive = false;
      spray(wisp.x, wisp.y, 14, {
        colours: ['#ffd27a', '#ff8a3c', '#fff4d6'],
        speed: [60, 200],
        life: [0.3, 0.7],
        size: [1.5, 3],
        kind: 'streak',
      });
    }
    Sound.mote();
  }

  // Every 25 worlds: a wave of light from the new bloom and petals falling
  // through the whole view. Calm mode keeps only a soft glow and a few petals.
  function celebrate(world) {
    state.milestone = 1;
    state.milestoneAt = { x: world.x, y: world.y, palette: world.palette };
    ring(world.x, world.y, world.radius, 520, 1.3, world.palette.petal, 7, 0.7);
    ring(world.x, world.y, world.radius, 380, 1.0, '#fffbea', 3, 0.6);
    for (let i = 0; i < 8; i++) {
      spray(30 + i * 60 + rand(-20, 20), state.camY + rand(-10, 60), 5, {
        colours: [world.palette.petal, world.palette.light, '#fff4d6'],
        heading: Math.PI / 2,
        spread: 1.2,
        speed: [30, 120],
        life: [1.6, 2.6],
        size: [2.6, 4.2],
        kind: 'petal',
      });
    }
  }

  function collect(mote) {
    mote.taken = true;
    state.fireY += CFG.motePushback;
    state.fireFlash = 1;
    if (!calm) state.shake = Math.max(state.shake, 0.45);
    spray(mote.x, mote.y, 18, {
      colours: ['#ffc857', '#fff4d6', '#ffe39a'],
      speed: [90, 280],
      life: [0.35, 0.8],
      size: [1.6, 3],
      kind: 'streak',
    });
    ring(mote.x, mote.y, 8, 90, 0.6, '#ffd36b', 4, 0.9);
    Sound.mote();
  }

  function die(cause) {
    const ship = state.ship;
    ship.alive = false;
    ship.world = null;
    state.mode = 'dead';
    state.cause = cause;
    state.deadFor = 0;
    state.aim = null;
    if (state.score > state.best) {
      state.best = state.score;
      state.newBest = true;
      if (START_LEVEL === 1) saveBest(state.best);   // test runs (?level=N) never set a best
    }
    if (!calm) state.shake = 1;
    const burned = cause === 'fire' || cause === 'wisp';
    spray(ship.x, ship.y, 26, {
      colours: burned ? ['#ffd27a', '#ff8a3c', '#e0452a'] : ['#fff4d6', '#ffc857'],
      heading: burned ? -Math.PI / 2 : null,
      spread: burned ? 2.2 : TAU,
      speed: [80, 260],
      life: [0.5, 1.2],
      size: [2, 4.5],
      kind: 'streak',
    });
    ring(ship.x, ship.y, 6, 70, 0.6, burned ? '#ffb45e' : '#fff4d6', 3, 0.8);
    Sound.lose();
    state.steerTip = false;   // told again next run, unless it was already used
    ui.overTitle.textContent = cause === 'wisp' ? TEXT.wisp : burned ? TEXT.burned : TEXT.lost;
    ui.overScore.textContent = TEXT.worlds(state.score);
    ui.overBest.textContent = state.newBest ? TEXT.newBest : TEXT.best(state.best);
    syncDom();
  }

  // ---------- the world around it ----------

  function advanceFire(dt) {
    if (state.beam) return;   // the fire holds while the beam brings the astronaut in
    // The fire waits until the first hop, so nobody is rushed on the home world.
    if (state.hops > 0) {
      // By the highest world reached, like the worlds themselves, so skipping
      // worlds does not keep the slow early fire.
      const speed = lerp(CFG.fireSpeedStart, CFG.fireSpeedEnd, paceLevel(state.top));
      state.fireY -= speed * dt;
    }
    state.fireY = Math.min(state.fireY, state.camY + view.height + CFG.fireMaxLag);
    state.burnY = Math.min(state.burnY, state.fireY);
    if (state.ship.alive && state.ship.y + CFG.shipRadius > state.fireY) die('fire');
  }

  // ---------- the opening ----------

  function startIntro() {
    state.mode = 'intro';
    state.introT = 0;
    state.introFrom = state.fireY;
    state.introTo = state.camY + view.height + CFG.fireStartGap;
    syncDom();
  }

  // The fire climbs into view while the three lines appear.
  function runIntro(dt) {
    state.introT += dt;
    const k = clamp((state.introT - 0.2) / 1.6, 0, 1);
    const eased = 1 - Math.pow(1 - k, 3);
    state.fireY = lerp(state.introFrom, state.introTo, eased);
    state.burnY = Math.min(state.burnY, state.fireY);
    // A jolt as the flames reach the bottom of the view.
    if (!calm && state.introT > 1.8 && state.introT - dt <= 1.8) state.shake = Math.max(state.shake, 0.5);
    if (state.introT >= CFG.introTime) endIntro();
  }

  function endIntro() {
    introSeen = true;
    state.fireY = state.introTo;
    state.burnY = Math.min(state.burnY, state.fireY);
    state.mode = 'playing';
    syncDom();
  }

  function showSteerTip() {
    state.steerTip = true;
    syncDom();
  }

  function hideSteerTip() {
    state.steerTip = false;
    steerTold = true;
    try {
      localStorage.setItem(STEER_KEY, 'yes');
    } catch (err) {
      // Fine: it is then told again next visit.
    }
    syncDom();
  }

  function moveCamera(dt) {
    const ship = state.ship;
    let target = state.anchor.y - view.height * CFG.anchor;
    if (!ship.world && ship.alive) target += clamp((ship.y - state.anchor.y) * 0.3, -90, 50);
    let ease = CFG.cameraEase;
    // In the tractor beam the camera follows the astronaut up to the station,
    // so it never leaves the screen on the way.
    if (state.beam) {
      target = Math.min(target, ship.y - view.height * 0.35);
      ease *= 2.5;
    }
    state.camY += (target - state.camY) * (1 - Math.exp(-dt * ease));
    if (state.beam) state.camY = clamp(state.camY, ship.y - view.height + 90, ship.y - 90);
  }

  function spray(x, y, count, options) {
    const { colours, speed, life, size, heading = null, spread = TAU, kind = 'dot' } = options;
    const n = calm ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const angle = heading === null ? rand(0, TAU) : heading + rand(-spread / 2, spread / 2);
      const velocity = rand(speed[0], speed[1]);
      const max = rand(life[0], life[1]);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: max,
        max,
        size: rand(size[0], size[1]),
        colour: colours[Math.floor(Math.random() * colours.length)],
        kind,
        rot: rand(0, TAU),
        spin: kind === 'petal' ? rand(-7, 7) : 0,
      });
    }
    if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
  }

  function updateParticles(dt) {
    const drag = Math.exp(-dt * 2.6);
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      // Petals drift down a little as they slow, like real ones.
      if (p.kind === 'petal') p.vy += 40 * dt;
    }
  }

  // A ring of light spreading out from a point. Calm mode keeps them small and short.
  function ring(x, y, from, to, life, colour, width, alpha) {
    if (calm) {
      to = from + (to - from) * 0.4;
      life *= 0.7;
    }
    state.rings.push({ x, y, from, to, life, max: life, colour, width, alpha });
    if (state.rings.length > 24) state.rings.shift();
  }

  function updateRings(dt) {
    for (let i = state.rings.length - 1; i >= 0; i--) {
      state.rings[i].life -= dt;
      if (state.rings[i].life <= 0) state.rings.splice(i, 1);
    }
  }

  // A crumbling world starts to break when the astronaut first lands on it, and
  // holds for a set number of trips round it: the first one in a run, longer.
  function startCrumble(world) {
    if (!world.crumble || world.crumbleT !== undefined) return;
    const first = !state.crumbleTold;
    world.crumbleT = (TAU / orbitSpeed()) * CFG.crumbleOrbits * (first ? 1.6 : 1) + 0.5;
    world.crumbleMax = world.crumbleT;
    Sound.crack();
    if (first) {
      state.crumbleTold = true;
      pop(world.x, world.y - world.orbitR - 26, TEXT.crumble, '#ffb02e', true);
    }
  }

  function updateCrumbles(dt) {
    for (const world of state.worlds) {
      if (world.crumbleT === undefined || world.gone) continue;
      world.crumbleT -= dt;
      if (world.crumbleT > 0) continue;
      world.gone = true;
      ring(world.x, world.y, world.radius, world.orbitR * 1.6, 0.5, '#c9b8a8', 4, 0.6);
      spray(world.x, world.y, 22, {
        colours: ['#8a7a70', '#5e5048', '#c9b8a8', world.palette.deep],
        speed: [40, 200],
        life: [0.6, 1.2],
        size: [2.5, 5],
        kind: 'shard',
      });
      Sound.crumble();
      if (!calm) state.shake = Math.max(state.shake, 0.4);
      // Still on it: thrown off along the way it was going.
      if (state.ship.world === world && state.mode === 'playing') release();
    }
  }

  function updateTrail() {
    const ship = state.ship;
    ship.squash = Math.max(0, ship.squash - state.dt * 4);
    ship.tuck += ((!ship.world && state.steer ? 1 : 0) - ship.tuck) * Math.min(1, state.dt * 12);
    for (let i = state.pops.length - 1; i >= 0; i--) {
      const p = state.pops[i];
      p.life -= state.dt;
      p.y -= 26 * state.dt;
      if (p.life <= 0) state.pops.splice(i, 1);
    }
    if (ship.alive) {
      ship.trail.push({ x: ship.x, y: ship.y });
      if (ship.trail.length > 24) ship.trail.shift();
    } else if (ship.trail.length) {
      ship.trail.shift();
    }
  }

  // ---------- one step of the game ----------

  function update(dt) {
    state.time += dt;
    state.dt = dt;
    readSteer();
    const ship = state.ship;

    for (const world of state.worlds) {
      if (world.swayAmp) {
        world.x = swayX(world, state.time);
      }
      if (world.bloomed && world.bloom < 1) {
        world.bloom = Math.min(1, world.bloom + dt / CFG.bloomTime);
      }
    }

    if (state.mode === 'dead') state.deadFor += dt;
    else if (ship.world) orbit(dt);
    else fly(dt);

    if (state.mode === 'intro') runIntro(dt);
    if (state.mode === 'station') runBar(dt);
    // The bar scene fades in on docking and out as the astronaut leaves.
    const inside = state.mode === 'station' && !(state.bar.phase === 'leave' && state.bar.leaveT < 0.3);
    state.bar.fade = clamp(state.bar.fade + (inside ? dt : -dt) / 0.3, 0, 1);
    // Music: the flight tune speeds up as the fire nears the seed; the bar has its own.
    const heat = clamp(1 - (state.fireY - state.ship.y - 40) / 420, 0, 1);
    const tune = state.paused ? null : state.mode === 'station' ? 'station' : state.mode === 'playing' || state.mode === 'intro' ? 'flight' : null;
    Sound.music(tune, heat);
    if (state.mode !== 'dead') updateWisps(dt);
    if (state.mode === 'playing') updateCrumbles(dt);
    if (state.mode === 'playing') {
      advanceFire(dt);
      state.aim = state.mode === 'playing' && ship.world ? aim() : null;
    }

    moveCamera(dt);
    fillWorlds();
    updateTrail();
    updateParticles(dt);
    updateRings(dt);
    state.shake = Math.max(0, state.shake - dt * 3);
    state.fireFlash = Math.max(0, state.fireFlash - dt * 1.5);
    state.milestone = Math.max(0, state.milestone - dt / 1.8);
    state.scrim += ((state.mode === 'playing' ? 0 : 1) - state.scrim) * Math.min(1, dt * 6);
  }

  // ---------- page elements ----------

  function syncDom() {
    const body = document.body;
    body.dataset.mode = state.mode;
    body.dataset.paused = state.paused ? 'yes' : 'no';
    body.dataset.hops = state.hops > 0 ? 'some' : 'none';
    body.dataset.steerTip = state.steerTip ? 'on' : 'off';
    body.dataset.barPhase = state.mode === 'station' ? state.bar.phase : '';
    body.dataset.checkpoint = checkpoint ? 'yes' : 'no';
    if (checkpoint) {
      ui.continueBtn.textContent = TEXT.continueFrom(checkpoint.index / CFG.stationEvery);
      ui.againStation.textContent = TEXT.againFrom(checkpoint.index / CFG.stationEvery);
    }
    ui.overPrompt.textContent = checkpoint ? TEXT.againHint : TEXT.again;
  }

  function showScore() {
    ui.score.textContent = String(state.score);
    const best = state.best > 0 ? TEXT.best(state.best) : '';
    ui.best.textContent = best;
    ui.startBest.textContent = best;
  }

  function bumpScore() {
    ui.score.classList.remove('bump');
    void ui.score.offsetWidth;   // restart the animation
    ui.score.classList.add('bump');
  }

  function showSound() {
    const muted = Sound.isMuted();
    ui.sound.setAttribute('aria-pressed', String(!muted));
    ui.sound.setAttribute('aria-label', muted ? TEXT.soundOff : TEXT.soundOn);
  }

  function toggleSound() {
    Sound.unlock();
    Sound.toggle();
    showSound();
  }

  function setPaused(on) {
    if (on && state.mode !== 'playing') return;
    if (on) Sound.music(null, 0);
    state.paused = on;
    syncDom();
  }

  function fitToWindow() {
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    if (!cw || !ch) return;
    // Up to 3 device pixels per CSS pixel, so phones get sharp edges. If frames
    // run slow, the frame loop lowers dprCap and calls this again.
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const scale = Math.min(cw / CFG.viewWidth, ch / (CFG.viewWidth * CFG.minAspect));
    view.cw = cw;
    view.ch = ch;
    view.dpr = dpr;
    view.scale = scale;
    view.offsetX = (cw - CFG.viewWidth * scale) / 2;
    view.height = ch / scale;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.imageSmoothingQuality = 'high';
    Art.reset();   // scaled copies of the art are made again at the new size
    const root = document.documentElement.style;
    root.setProperty('--u', `${scale}px`);
    root.setProperty('--col-w', `${CFG.viewWidth * scale}px`);
    root.setProperty('--side', `${view.offsetX}px`);
    // Room beside the playfield: the title and game-over text move out there,
    // clear of the home world and the astronaut.
    document.body.dataset.wide = view.offsetX >= 240 ? 'yes' : 'no';
    fitBubble();
  }

  // The keeper's speech bubble ends left of his face, wherever that is on screen.
  function fitBubble() {
    const panel = document.getElementById('station');
    if (!panel) return;
    const face = Render.barFaceLeft(view);
    const left = panel.querySelector('.station-top').getBoundingClientRect().left;
    document.documentElement.style.setProperty('--bubble-max', `${Math.max(150, Math.round(face - left - 24))}px`);
  }

  // Cards that do not all fit say so: a fade and an arrow at the bottom until scrolled down.
  function markScroll() {
    const c = ui.choices;
    c.dataset.more = c.scrollHeight - c.clientHeight - c.scrollTop > 4 ? 'yes' : 'no';
  }

  // ---------- input ----------

  // One action does everything: start, let go, continue, try again.
  function act() {
    Sound.unlock();
    if (state.paused) {
      setPaused(false);
      return;
    }
    if (state.mode === 'title') {
      if (introSeen) {
        state.mode = 'playing';
        syncDom();
      } else {
        startIntro();
      }
    } else if (state.mode === 'intro') {
      if (state.introT >= CFG.introLock) endIntro();
    } else if (state.mode === 'station') {
      // A tap skips the walk in or the walk out; the cards take their own taps.
      if (state.bar.phase === 'enter') state.bar.t = state.bar.entry;
      else if (state.bar.phase === 'leave') state.bar.leaveT = Math.min(state.bar.leaveT, 0.05);
    } else if (state.mode === 'playing') {
      release();
    } else if (state.deadFor > CFG.restartDelay) {
      restart(checkpoint);
    }
  }

  // Start a run, from a checkpoint's station or (from = null) from the earth.
  function restart(from) {
    if (state.mode === 'dead' && state.deadFor <= CFG.restartDelay) return;
    if (from) introSeen = true;
    newRun(from);
    if (introSeen) {
      state.mode = 'playing';
      syncDom();
    } else {
      startIntro();
    }
  }

  // Steering. A key held counts at once. A finger steers by the half of the
  // screen it is on, but only once it has been held: a quick tap never steers.
  // The finger that launched the seed may keep pressing to steer that flight
  // (after holdLaunch); a finger put down in flight steers after holdNew.
  const steerKeys = { left: false, right: false, brake: false };
  const steerTouches = new Map();   // pointer id -> { side, at, need }

  // With the brake upgrade, both sides at once (or S, or A and D together) mean "stop".
  function readSteer() {
    let dir = (steerKeys.right ? 1 : 0) - (steerKeys.left ? 1 : 0);
    let brake = steerKeys.brake || (steerKeys.left && steerKeys.right);
    if (!dir && !brake) {
      let latest = -Infinity;
      let sides = 0;
      for (const touch of steerTouches.values()) {
        if (state.time - touch.at < touch.need) continue;
        sides |= touch.side < 0 ? 1 : 2;
        if (touch.at > latest) {
          latest = touch.at;
          dir = touch.side;
        }
      }
      if (sides === 3 && state.up.brake) {
        brake = true;
        dir = 0;
      }
    }
    const playing = state.mode === 'playing';
    state.brake = playing && brake && state.up.brake > 0;
    state.steer = playing ? dir : 0;
  }

  // When the latest press started, in game time: cards ignore presses older than themselves.
  let pressAt = -Infinity;
  window.addEventListener('pointerdown', () => {
    pressAt = state.time;
  }, true);

  window.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button') || event.target.closest('.choices')) return;
    event.preventDefault();
    const ship = state.ship;
    const side = event.clientX < window.innerWidth / 2 ? -1 : 1;
    if (state.mode === 'playing' && !state.paused && ship.alive && !ship.world) {
      steerTouches.set(event.pointerId, { side, at: state.time, need: CFG.holdNew });
      return;
    }
    const launching = state.mode === 'playing' && !state.paused && ship.alive && ship.world;
    act();
    if (launching && !state.ship.world) {
      steerTouches.set(event.pointerId, { side, at: state.time, need: CFG.holdLaunch });
    }
  });

  const liftPointer = (event) => {
    if (steerTouches.delete(event.pointerId)) readSteer();
  };
  window.addEventListener('pointerup', liftPointer);
  window.addEventListener('pointercancel', liftPointer);
  window.addEventListener('blur', () => {
    steerKeys.left = false;
    steerKeys.right = false;
    steerKeys.brake = false;
    steerTouches.clear();
    readSteer();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') steerKeys.left = false;
    else if (event.code === 'KeyD' || event.code === 'ArrowRight') steerKeys.right = false;
    else if (event.code === 'KeyS' || event.code === 'ArrowDown') steerKeys.brake = false;
    else return;
    readSteer();
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (state.mode === 'station') {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^Digit[1-3]$/.test(event.code)) {
        const key = state.offer[Number(event.code.slice(5)) - 1];
        if (key) choose(key);
        return;
      }
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();   // no native button press: only fresh key presses count
        const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key;
        if (state.bar.phase === 'shop' && focused) choose(focused);
        else act();
        return;
      }
    }
    if (event.code === 'KeyS' || event.code === 'ArrowDown') {
      event.preventDefault();
      steerKeys.brake = true;
      readSteer();
      return;
    }
    if (event.code === 'KeyA' || event.code === 'ArrowLeft' || event.code === 'KeyD' || event.code === 'ArrowRight') {
      event.preventDefault();
      if (event.code === 'KeyA' || event.code === 'ArrowLeft') steerKeys.left = true;
      else steerKeys.right = true;
      readSteer();
      return;
    }
    if (event.repeat) return;
    // A focused button (Continue, Start from Earth...) takes Space and Enter itself.
    const focused = document.activeElement;
    if ((event.code === 'Space' || event.code === 'Enter') && focused && focused.tagName === 'BUTTON' && focused !== ui.sound) return;
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'ArrowUp') {
      event.preventDefault();
      act();
    } else if (event.code === 'KeyC' && state.mode === 'title' && checkpoint) {
      Sound.unlock();
      restart(checkpoint);
    } else if (event.code === 'KeyE' && state.mode === 'dead') {
      restart(null);
    } else if (event.code === 'KeyM') {
      toggleSound();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      setPaused(!state.paused);
    }
  });

  ui.sound.addEventListener('click', () => {
    toggleSound();
    ui.sound.blur();   // hand Space back to the game
  });

  window.addEventListener('resize', fitToWindow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
    Sound.sleep(document.hidden);
  });

  // ---------- start ----------

  let dprCap = 3;

  document.documentElement.lang = TEXT.lang;
  canvas.setAttribute('aria-label', TEXT.stage);
  ui.tagline.textContent = TEXT.tagline;
  ui.startPrompt.textContent = TEXT.start;
  ui.hint.textContent = TEXT.hint;
  ui.steerTip.textContent = TEXT.steer;
  ui.intro1.textContent = TEXT.intro1;
  ui.intro2.textContent = TEXT.intro2;
  ui.intro3.textContent = TEXT.intro3;
  ui.introSkip.textContent = TEXT.skip;
  ui.stationTitle.textContent = TEXT.station;
  ui.barName.textContent = TEXT.keeper.name;
  ui.againEarth.textContent = TEXT.fromEarth;
  ui.continueBtn.addEventListener('click', () => {
    Sound.unlock();
    if (state.mode === 'title' && checkpoint) restart(checkpoint);
  });
  ui.againStation.addEventListener('click', () => {
    if (state.mode === 'dead' && checkpoint) restart(checkpoint);
  });
  ui.againEarth.addEventListener('click', () => {
    if (state.mode === 'dead') restart(null);
  });
  ui.stationSub.textContent = TEXT.stationSub;
  ui.overPrompt.textContent = TEXT.again;
  ui.pausedTitle.textContent = TEXT.paused;
  ui.pausedPrompt.textContent = TEXT.resume;

  fitToWindow();
  newRun();
  showSound();
  syncDom();

  let last = performance.now();
  // Sharpness guard. Slow frames alone are not enough to lower sharpness: a phone
  // in battery saver runs at a steady 30 fps however little is drawn. So a step
  // down is a trial: if frames do not get clearly faster with fewer pixels,
  // drawing was not the problem, the old sharpness comes back and it stops trying.
  const guard = { span: 0, frames: 0, trial: null, done: false };
  function watchFrames(raw) {
    if (guard.done || state.paused || document.hidden || raw > 0.25) return;
    if ((window.devicePixelRatio || 1) <= 1.5) {
      guard.done = true;
      return;
    }
    guard.span += raw;
    guard.frames += 1;
    if (guard.span < 2) return;
    const average = guard.span / guard.frames;
    guard.span = 0;
    guard.frames = 0;
    if (guard.trial) {
      const trial = guard.trial;
      guard.trial = null;
      if (average > trial.before * 0.85) {
        dprCap = trial.cap;
        fitToWindow();
        guard.done = true;
      }
      return;
    }
    if (average > 0.021 && dprCap > 1.5) {
      guard.trial = { cap: dprCap, before: average };
      dprCap = Math.max(1.5, Math.min(dprCap, window.devicePixelRatio || 1) - 0.75);
      fitToWindow();
    }
  }

  function frame(now) {
    const raw = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.033, raw);
    last = now;
    watchFrames(raw);
    if (!state.paused) update(dt);
    Render.draw(ctx, view, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // On a web server the game also works offline and can be installed as an app.
  // (Not from a double-clicked file or the desktop app, where it is local anyway.)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const register = () => {
      navigator.serviceWorker.register('sw.js').catch((err) => {
        console.warn('Offline support is off: ' + err.message);
      });
    };
    // Wait until the page has finished loading; registering earlier can be refused.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }

  // Handle for playtesting from the browser console.
  ui.choices.addEventListener('scroll', markScroll, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(markScroll));

  window.orbitBloom = { state, view, update, act, aim, release, newRun, steerKeys, readSteer, choose, dock };
})();
