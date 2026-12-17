'use strict';

// Orbit Bloom: game state, rules, input and the frame loop.
// Needs config.js, text.js, audio.js, world.js and render.js first.
(() => {
  const BEST_KEY = 'orbit-bloom-best';
  const STEER_KEY = 'orbit-bloom-steer-told';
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
    mode: 'title',       // 'title' | 'intro' | 'playing' | 'dead'
    paused: false,
    time: 0,
    score: 0,
    best: loadBest(),
    newBest: false,
    hops: 0,
    cause: '',
    deadFor: 0,
    worlds: [],
    motes: [],
    particles: [],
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
  let introSeen = false;

  function saveBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (err) {
      // Storage can be blocked; the best score then lasts for this visit only.
    }
  }

  // ---------- setting up a run ----------

  function newRun() {
    const home = createHomeWorld();
    state.score = 0;
    state.hops = 0;
    state.newBest = false;
    state.cause = '';
    state.deadFor = 0;
    state.worlds = [home];
    state.motes = [];
    state.particles = [];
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
      alive: true,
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
      const mote = createMote(top, next);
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
  }

  // ---------- the seed ----------

  function orbitSpeed() {
    return lerp(CFG.orbitSpeedStart, CFG.orbitSpeedEnd, paceLevel(state.score));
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
      if (world === ship.world || world.y + world.orbitR < ceiling) continue;
      // A drifting world will have moved by the time the seed gets there,
      // so judge the aim against where it will be, not where it is now.
      const reach = world.orbitR + CFG.captureSlack;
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
    ship.ignore = world;
    ship.world = null;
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

  function fly(dt) {
    const ship = state.ship;
    // A small sideways push on screen, then back to full flight speed, so
    // steering bends the path a little and never speeds the seed up or slows it.
    // The aim guide is only drawn while circling, from the unsteered tangent,
    // so steering can never make it lie.
    // The bend is capped, so a held key or finger can save a near miss but
    // cannot turn the seed round.
    if (state.steer) {
      ship.vx += state.steer * CFG.steerAccel * dt;
      let turn = Math.atan2(ship.vy, ship.vx) - ship.launchAngle;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const heading = ship.launchAngle + clamp(turn, -CFG.steerMaxAngle, CFG.steerMaxAngle);
      ship.vx = Math.cos(heading) * CFG.flightSpeed;
      ship.vy = Math.sin(heading) * CFG.flightSpeed;
      steerPuffs(dt);
      if (state.steerTip) hideSteerTip();
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // The world just left stays ignored until the start of this step is already
    // out of its catch range. The seed flies straight and only gets farther from
    // it, so the whole-step check below can never catch it again, at any frame
    // rate (a long 30 fps step used to look back into the ring it just left).
    if (ship.ignore) {
      const fromX = ship.x - ship.vx * dt;
      const fromY = ship.y - ship.vy * dt;
      const gone = Math.hypot(fromX - ship.ignore.x, fromY - ship.ignore.y);
      if (gone > ship.ignore.orbitR + CFG.captureSlack + 14) ship.ignore = null;
    }

    // Check the whole step, not only where the seed ends up: a path that only
    // grazes a ring could otherwise slip between two frames, even though the
    // aim guide said it would be caught.
    const stepX = ship.vx * dt;
    const stepY = ship.vy * dt;
    const stepLen2 = stepX * stepX + stepY * stepY || 1;
    for (const world of state.worlds) {
      if (world === ship.ignore) continue;
      const along = clamp(((world.x - (ship.x - stepX)) * stepX + (world.y - (ship.y - stepY)) * stepY) / stepLen2, 0, 1);
      const px = ship.x - stepX + stepX * along;
      const py = ship.y - stepY + stepY * along;
      const dx = px - world.x;
      const dy = py - world.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= world.orbitR + CFG.captureSlack) {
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

  function capture(world, dx, dy, dist) {
    const ship = state.ship;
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

    if (world.bloomed) {
      ring(ship.x, ship.y, 4, 22, 0.3, world.palette.petal, 2, 0.5);
      Sound.settle();
      return;
    }

    world.bloomed = true;
    world.bloomAngle = ship.angle;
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
    if (!calm) state.shake = Math.max(state.shake, 0.35);
    if (state.score % 25 === 0) celebrate(world);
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
      saveBest(state.best);
    }
    if (!calm) state.shake = 1;
    const burned = cause === 'fire';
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
    ui.overTitle.textContent = burned ? TEXT.burned : TEXT.lost;
    ui.overScore.textContent = TEXT.worlds(state.score);
    ui.overBest.textContent = state.newBest ? TEXT.newBest : TEXT.best(state.best);
    syncDom();
  }

  // ---------- the world around it ----------

  function advanceFire(dt) {
    // The fire waits until the first hop, so nobody is rushed on the home world.
    if (state.hops > 0) {
      state.fireY -= lerp(CFG.fireSpeedStart, CFG.fireSpeedEnd, paceLevel(state.score)) * dt;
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
    state.camY += (target - state.camY) * (1 - Math.exp(-dt * CFG.cameraEase));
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

  function updateTrail() {
    const ship = state.ship;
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
    const root = document.documentElement.style;
    root.setProperty('--u', `${scale}px`);
    root.setProperty('--col-w', `${CFG.viewWidth * scale}px`);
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
    } else if (state.mode === 'playing') {
      release();
    } else if (state.deadFor > CFG.restartDelay) {
      newRun();
      state.mode = 'playing';
      syncDom();
    }
  }

  // Steering. A key held counts at once. A finger steers by the half of the
  // screen it is on, but only once it has been held: a quick tap never steers.
  // The finger that launched the seed may keep pressing to steer that flight
  // (after holdLaunch); a finger put down in flight steers after holdNew.
  const steerKeys = { left: false, right: false };
  const steerTouches = new Map();   // pointer id -> { side, at, need }

  function readSteer() {
    let dir = (steerKeys.right ? 1 : 0) - (steerKeys.left ? 1 : 0);
    if (!dir) {
      let latest = -Infinity;
      for (const touch of steerTouches.values()) {
        if (state.time - touch.at >= touch.need && touch.at > latest) {
          latest = touch.at;
          dir = touch.side;
        }
      }
    }
    state.steer = state.mode === 'playing' ? dir : 0;
  }

  window.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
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
    steerTouches.clear();
    readSteer();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'KeyA' || event.code === 'ArrowLeft') steerKeys.left = false;
    else if (event.code === 'KeyD' || event.code === 'ArrowRight') steerKeys.right = false;
    else return;
    readSteer();
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyA' || event.code === 'ArrowLeft' || event.code === 'KeyD' || event.code === 'ArrowRight') {
      event.preventDefault();
      if (event.code === 'KeyA' || event.code === 'ArrowLeft') steerKeys.left = true;
      else steerKeys.right = true;
      readSteer();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'ArrowUp') {
      event.preventDefault();
      act();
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
  window.orbitBloom = { state, view, update, act, aim, release, newRun, steerKeys, readSteer };
})();
