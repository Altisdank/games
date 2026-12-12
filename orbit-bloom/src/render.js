'use strict';

// Draws one frame. It reads the game state and never changes it.
// Needs world.js first (TAU, clamp, lerp).
const Render = (() => {
  const TILE = 1600;
  const ASH = { light: '#cbc4d3', deep: '#4f485e' };
  const stars = [];
  const hazes = [
    { x: 0.18, y: 260, r: 0.75, rgb: '183,156,255' },
    { x: 0.86, y: 820, r: 0.9, rgb: '255,138,122' },
    { x: 0.42, y: 1350, r: 0.7, rgb: '143,227,212' },
  ];
  const rgbCache = new Map();

  // A fixed seed keeps the night sky the same on every visit.
  (function scatterStars() {
    let seed = 71993;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const layers = [
      { count: 80, par: 0.1, size: 0.7 },
      { count: 46, par: 0.22, size: 1.1 },
      { count: 20, par: 0.4, size: 1.6 },
    ];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        stars.push({
          x: next(),
          y: next() * TILE,
          r: layer.size * (0.7 + next() * 0.6),
          par: layer.par,
          phase: next() * TAU,
          rate: 0.5 + next() * 1.8,
          warm: next() < 0.3,
        });
      }
    }
  })();

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutBack(t) {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  }

  function rgbOf(hex) {
    let rgb = rgbCache.get(hex);
    if (!rgb) {
      const n = parseInt(hex.slice(1), 16);
      rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
      rgbCache.set(hex, rgb);
    }
    return rgb;
  }

  function drawSky(ctx, view, state) {
    const { cw, ch } = view;
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#140e2a');
    sky.addColorStop(0.6, '#2b1d55');
    sky.addColorStop(1, '#4a3274');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);

    const climbed = -state.camY * view.scale;

    for (const haze of hazes) {
      const r = haze.r * Math.max(cw, 520);
      const x = haze.x * cw;
      const y = mod(haze.y + climbed * 0.06, ch + r * 2) - r;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, `rgba(${haze.rgb},0.16)`);
      glow.addColorStop(1, `rgba(${haze.rgb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const tile = Math.max(TILE, ch + 40);
    const stretch = tile / TILE;
    for (const star of stars) {
      const y = mod(star.y * stretch + climbed * star.par, tile);
      if (y > ch + 4) continue;
      ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.time * star.rate + star.phase));
      ctx.fillStyle = star.warm ? '#ffe0aa' : '#e2dcff';
      ctx.beginPath();
      ctx.arc(star.x * cw, y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // One light source, up and to the left, for every world.
  function litGradient(ctx, world, light, deep) {
    const r = world.radius;
    const gradient = ctx.createRadialGradient(
      world.x - r * 0.4, world.y - r * 0.45, r * 0.1,
      world.x, world.y, r * 1.15
    );
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, deep);
    return gradient;
  }

  function drawPatches(ctx, world) {
    const r = world.radius;
    for (const patch of world.patches) {
      ctx.beginPath();
      ctx.arc(
        world.x + Math.cos(patch.angle) * patch.dist * r,
        world.y + Math.sin(patch.angle) * patch.dist * r,
        patch.size * r, 0, TAU
      );
      ctx.fill();
    }
  }

  function drawWorld(ctx, world, state, hint) {
    const { x, y, radius: r, palette } = world;
    const bloom = easeOutCubic(world.bloom);

    if (bloom > 0) {
      const rgb = rgbOf(palette.light);
      const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.1);
      halo.addColorStop(0, `rgba(${rgb},${0.3 * bloom})`);
      halo.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.1, 0, TAU);
      ctx.fill();
    }

    // The orbit ring: where the seed gets caught.
    ctx.save();
    ctx.setLineDash([2.5, 8]);
    ctx.lineDashOffset = -state.time * 6 * world.spin;
    ctx.lineWidth = 1.4 + hint * 1.4;
    ctx.strokeStyle = `rgba(255,244,214,${0.2 + hint * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, world.orbitR, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();

    // Bare rock first.
    ctx.fillStyle = litGradient(ctx, world, ASH.light, ASH.deep);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(40,32,58,0.28)';
    drawPatches(ctx, world);

    // Then the bloom, spreading from where the seed touched down.
    if (bloom > 0) {
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(world.bloomAngle) * r,
        y + Math.sin(world.bloomAngle) * r,
        bloom * r * 2.1, 0, TAU
      );
      ctx.clip();
      ctx.fillStyle = litGradient(ctx, world, palette.light, palette.deep);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = palette.deep;
      drawPatches(ctx, world);
      ctx.globalAlpha = clamp((world.bloom - 0.5) * 2, 0, 1);
      ctx.fillStyle = palette.petal;
      for (const dot of world.dots) {
        ctx.beginPath();
        ctx.arc(
          x + Math.cos(dot.angle) * dot.dist * r,
          y + Math.sin(dot.angle) * dot.dist * r,
          1.7, 0, TAU
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Petals pop out around the rim once the bloom has taken hold.
    const grown = clamp((world.bloom - 0.35) / 0.65, 0, 1);
    if (grown > 0) {
      const size = easeOutBack(grown);
      ctx.fillStyle = palette.petal;
      for (let i = 0; i < world.petals; i++) {
        const angle = world.petalPhase + (i / world.petals) * TAU + state.time * 0.25 * world.spin;
        ctx.save();
        ctx.translate(x + Math.cos(angle) * (r + 3), y + Math.sin(angle) * (r + 3));
        ctx.rotate(angle);
        ctx.scale(size, size);
        ctx.beginPath();
        ctx.ellipse(4, 0, 6.5, 3.4, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawMote(ctx, mote, time) {
    const pulse = 1 + Math.sin(time * 4 + mote.phase) * 0.18;
    const glow = ctx.createRadialGradient(mote.x, mote.y, 1, mote.x, mote.y, 22);
    glow.addColorStop(0, 'rgba(255,200,87,0.5)');
    glow.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, 22, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(mote.x, mote.y);
    ctx.rotate(time * 1.2 + mote.phase);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffc857';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const reach = i % 2 === 0 ? 8.5 : 3;
      const angle = (i / 8) * TAU;
      ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Dotted line showing where the seed would fly if released now.
  // Long for a beginner, short once the player has the hang of it.
  function drawGuide(ctx, state) {
    const aim = state.aim;
    if (state.mode !== 'playing' || !aim) return;
    const ship = state.ship;
    const length = lerp(300, 80, clamp(state.score / 12, 0, 1));
    ctx.fillStyle = '#fff4d6';
    for (let d = 18; d < length; d += 15) {
      ctx.globalAlpha = (1 - d / length) * 0.75;
      ctx.beginPath();
      ctx.arc(ship.x + aim.tx * d, ship.y + aim.ty * d, 1.9, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(ctx, state) {
    const ship = state.ship;
    const trail = ship.trail;
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = `rgba(255,244,214,${k * k * 0.5})`;
      ctx.lineWidth = 1 + k * 6;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    if (!ship.alive) return;

    const glow = ctx.createRadialGradient(ship.x, ship.y, 2, ship.x, ship.y, 24);
    glow.addColorStop(0, 'rgba(255,236,170,0.55)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 24, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#fff4d6';
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, CFG.shipRadius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ship.x - 2, ship.y - 2, 2.2, 0, TAU);
    ctx.fill();
  }

  function drawParticles(ctx, particles) {
    for (const p of particles) {
      const k = p.life / p.max;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFrost(ctx, view, state) {
    const left = -view.offsetX / view.scale - 10;
    const right = (view.cw - view.offsetX) / view.scale + 10;
    const bottom = state.camY + view.height + 30;
    const top = state.frostY;
    if (top - 80 > bottom) return;

    const t = state.time;
    const edge = (x) => top + Math.sin(x * 0.031 + t * 1.3) * 5 + Math.sin(x * 0.012 - t * 0.7) * 8;
    const traceEdge = () => {
      ctx.moveTo(left, edge(left));
      for (let x = left + 16; x < right; x += 16) ctx.lineTo(x, edge(x));
      ctx.lineTo(right, edge(right));
    };

    // Cold light creeping ahead of the edge.
    const chill = ctx.createLinearGradient(0, top - 80, 0, top);
    chill.addColorStop(0, 'rgba(205,238,255,0)');
    chill.addColorStop(1, 'rgba(205,238,255,0.24)');
    ctx.fillStyle = chill;
    ctx.fillRect(left, top - 80, right - left, 92);

    ctx.beginPath();
    traceEdge();
    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();
    const ice = ctx.createLinearGradient(0, top - 10, 0, top + 260);
    ice.addColorStop(0, 'rgba(222,244,255,0.9)');
    ice.addColorStop(0.25, 'rgba(160,205,240,0.86)');
    ice.addColorStop(1, 'rgba(92,120,190,0.92)');
    ctx.fillStyle = ice;
    ctx.fill();

    ctx.beginPath();
    traceEdge();
    ctx.strokeStyle = `rgba(255,255,255,${0.75 + state.frostFlash * 0.25})`;
    ctx.lineWidth = 2 + state.frostFlash * 4;
    ctx.stroke();

    // Glints in the ice.
    ctx.fillStyle = '#ffffff';
    const width = right - left;
    for (let i = 0; i < 14; i++) {
      const gx = left + mod(i * 97.3 + 31, width);
      const gy = top + 16 + ((i * 53) % 170);
      if (gy > bottom) continue;
      ctx.globalAlpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7));
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // On wide screens the playfield is a centred column; the sides fade to dark
  // so it is clear where the seed is lost.
  function drawCurtains(ctx, view) {
    if (view.offsetX < 1) return;
    const fade = Math.min(view.offsetX, 150);
    const dark = 'rgba(12,8,26,0.66)';
    const clear = 'rgba(12,8,26,0)';

    const leftEdge = view.offsetX;
    const leftFade = ctx.createLinearGradient(leftEdge, 0, leftEdge - fade, 0);
    leftFade.addColorStop(0, clear);
    leftFade.addColorStop(1, dark);
    ctx.fillStyle = leftFade;
    ctx.fillRect(0, 0, leftEdge, view.ch);

    const rightEdge = view.cw - view.offsetX;
    const rightFade = ctx.createLinearGradient(rightEdge, 0, rightEdge + fade, 0);
    rightFade.addColorStop(0, clear);
    rightFade.addColorStop(1, dark);
    ctx.fillStyle = rightFade;
    ctx.fillRect(rightEdge, 0, view.offsetX, view.ch);
  }

  // Darkens the top of the view behind the title and the game-over text.
  function drawScrim(ctx, view, state) {
    if (state.scrim < 0.01) return;
    const shade = ctx.createLinearGradient(0, 0, 0, view.ch * 0.62);
    shade.addColorStop(0, `rgba(16,10,34,${0.86 * state.scrim})`);
    shade.addColorStop(1, 'rgba(16,10,34,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, view.cw, view.ch * 0.62);
  }

  function draw(ctx, view, state) {
    const { dpr, scale } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(ctx, view, state);

    const jolt = state.shake * state.shake * 9;
    const jx = jolt ? (Math.random() - 0.5) * 2 * jolt : 0;
    const jy = jolt ? (Math.random() - 0.5) * 2 * jolt : 0;
    ctx.setTransform(
      dpr * scale, 0, 0, dpr * scale,
      dpr * (view.offsetX + jx),
      dpr * (-state.camY * scale + jy)
    );

    const top = state.camY - 160;
    const bottom = state.camY + view.height + 160;
    // The target ring lights up while the player is still learning.
    const coaching = state.mode === 'playing' ? clamp(1 - (state.score - 4) / 4, 0, 1) : 0;

    for (const world of state.worlds) {
      if (world.y < top || world.y > bottom) continue;
      const hint = state.aim && state.aim.world === world ? coaching : 0;
      drawWorld(ctx, world, state, hint);
    }
    for (const mote of state.motes) {
      if (mote.taken || mote.y < top || mote.y > bottom) continue;
      drawMote(ctx, mote, state.time);
    }
    drawGuide(ctx, state);
    drawShip(ctx, state);
    drawParticles(ctx, state.particles);
    drawFrost(ctx, view, state);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCurtains(ctx, view);
    drawScrim(ctx, view, state);
  }

  return { draw };
})();
