'use strict';

// Draws one frame. It reads the game state and never changes it.
// Needs world.js first (TAU, clamp, lerp).
//
// The story in one line: the earth is on fire beneath you, and the blooms are the
// only living things left to jump between. The run starts on the last green
// bloom, on a stem straight out of the earth's blue horizon. A fire climbs after
// the seed: a little of it always licks at the bottom edge, more as it closes in,
// and everything it reaches chars and smoulders: the earth, the stem, the worlds
// left behind, the scenery. The dead scenery changes with height: burnt roots,
// bare seed clocks, withered petals, broken shards, a dying red sun, the void.
const Render = (() => {
  const TILE = 1600;
  const ASH = { light: '#cbc4d3', deep: '#4f485e' };
  const STEM = '#2c6a4c';
  const STEM_LIGHT = '#7fc489';
  const LEAF = '#4c9d63';
  const CHAR = '#2a1a17';
  const GROUND = { x: CFG.viewWidth / 2, radius: 1300 };
  // Land on the earth below: centre x, depth under the horizon, half width.
  const LANDS = [
    { x: -150, d: 30, w: 150, c: '#5f6b3c' },
    { x: 250, d: 10, w: 120, c: '#4f6e40' },
    { x: 120, d: 70, w: 90, c: '#7a6440' },
    { x: 470, d: 46, w: 140, c: '#6b5e3e' },
    { x: 700, d: 18, w: 120, c: '#5a6640' },
    { x: 360, d: 120, w: 110, c: '#6e5a3a' },
  ];
  // Wildfires burning on the land, and the smoke going up from them.
  const BURNS = [
    { x: -60, d: 22 }, { x: 70, d: 44 }, { x: 150, d: 8 }, { x: 345, d: 14 },
    { x: 430, d: 36 }, { x: 560, d: 10 }, { x: 760, d: 26 },
  ];  const stars = [];
  const pollen = [];
  const rgbCache = new Map();

  // Sky by height climbed (world units). Each stop is a band of scenery.
  const SKIES = [
    // Dusk over the dying earth. The deep space colour is #141024.
    { at: 0, top: [20, 16, 36], mid: [42, 32, 62], low: [70, 48, 70], haze: [150, 120, 170], warm: 0 },
    // Falling ash.
    { at: 2000, top: [18, 16, 30], mid: [34, 32, 50], low: [54, 50, 64], haze: [130, 130, 150], warm: 0 },
    // Withered petals.
    { at: 4600, top: [24, 16, 32], mid: [46, 30, 46], low: [68, 46, 56], haze: [160, 115, 130], warm: 0 },
    // Cold stone.
    { at: 7600, top: [14, 18, 34], mid: [24, 36, 54], low: [38, 54, 72], haze: [110, 140, 170], warm: 0 },
    // Under a dying sun.
    { at: 11000, top: [24, 12, 22], mid: [50, 24, 32], low: [74, 38, 40], haze: [170, 80, 70], warm: 0 },
    // The void.
    { at: 15000, top: [12, 10, 22], mid: [20, 18, 32], low: [30, 28, 44], haze: [100, 100, 130], warm: 0 },
  ];
  const BAND_EDGES = [2000, 4600, 7600, 11000, 15000];
  // Where the playfield column is on screen; scenery fades near its middle.
  const col = { left: 0, width: 1 };

  // A fixed seed keeps the night sky the same on every visit.
  (function scatter() {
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
    for (let i = 0; i < 28; i++) {
      pollen.push({ x: next(), y: next(), r: 0.8 + next() * 1.6, rise: 6 + next() * 16, sway: next() * TAU });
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

  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Same number in, same number out: lets the endless scenery be built on the fly.
  function hash(k, salt) {
    let h = Math.imul(k | 0, 374761393) ^ Math.imul(salt | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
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

  function mix(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  function css(c, alpha) {
    return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
  }

  function skyAt(height) {
    let i = 0;
    while (i < SKIES.length - 1 && height > SKIES[i + 1].at) i++;
    const a = SKIES[i];
    const b = SKIES[Math.min(i + 1, SKIES.length - 1)];
    // Bands hold their colour and blend over the last stretch before the next one.
    const span = b.at - a.at;
    const t = span > 0 ? smooth((height - a.at - span * 0.55) / (span * 0.45)) : 0;
    return {
      top: mix(a.top, b.top, t),
      mid: mix(a.mid, b.mid, t),
      low: mix(a.low, b.low, t),
      haze: mix(a.haze, b.haze, t),
      warm: lerp(a.warm, b.warm, t),
    };
  }

  // 1 at the start, falling to 0: how much light the earth below still gives.
  function earthLife(height) {
    return clamp(Math.exp(-Math.max(0, height - 700) / 2200), 0, 1);
  }

  function bandOf(height) {
    let band = 0;
    while (band < BAND_EDGES.length && height > BAND_EDGES[band]) band++;
    return band;
  }

  // ---------- the sky and the scenery behind the worlds ----------

  // Scenery keeps to the outer parts of the playfield: half strength near the middle.
  function sideFade(x) {
    const off = Math.abs(x - (col.left + col.width / 2)) / (col.width / 2);
    return 0.5 + 0.5 * smooth((off - 0.25) / 0.45);
  }

  // Converts a layer position to screen pixels. Layers move slower than the worlds.
  function layerY(view, offset, ly) {
    return view.ch * 0.5 + (offset - ly) * view.scale;
  }

  function drawSky(ctx, view, state, look) {
    const { cw, ch, scale } = view;
    const sky = look.sky;
    const fill = ctx.createLinearGradient(0, 0, 0, ch);
    fill.addColorStop(0, css(sky.top, 1));
    fill.addColorStop(0.55, css(sky.mid, 1));
    fill.addColorStop(1, css(sky.low, 1));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, cw, ch);

    const climbed = look.height;
    const colLeft = view.offsetX;
    const colW = CFG.viewWidth * scale;
    col.left = colLeft;
    col.width = colW;

    // A dying sun: big, dim and red, seen only on the way past it.
    const sunK = smooth((climbed - 9500) / 2500) * (1 - smooth((climbed - 15500) / 2500));
    if (sunK > 0.01) {
      const r = Math.min(cw, ch * 0.6) * 0.3;
      const sx = col.left + col.width * 0.78;
      const sy = ch * 0.22 + (climbed - 12500) * scale * 0.03;
      const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 2.4);
      halo.addColorStop(0, `rgba(150,50,36,${0.22 * sunK})`);
      halo.addColorStop(1, 'rgba(150,50,36,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sx - r * 2.4, sy - r * 2.4, r * 4.8, r * 4.8);
      const disc = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, r * 0.1, sx, sy, r);
      disc.addColorStop(0, `rgba(160,62,42,${0.75 * sunK})`);
      disc.addColorStop(1, `rgba(84,26,24,${0.75 * sunK})`);
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();
    }

    // The last light of the earth below, going out as you climb.
    const life = earthLife(climbed);
    if (life > 0.01) {
      const h = ch * 0.5;
      const glow = ctx.createLinearGradient(0, ch, 0, ch - h);
      glow.addColorStop(0, `rgba(170,96,64,${0.34 * life})`);
      glow.addColorStop(1, 'rgba(170,96,64,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, ch - h, cw, h);
    }

    // Soft colour clouds in the band's own tint.
    for (let i = 0; i < 3; i++) {
      const r = (0.7 + i * 0.12) * Math.max(cw, 520);
      const x = (0.18 + i * 0.34) * cw;
      const y = mod(260 + i * 560 + climbed * scale * 0.06, ch + r * 2) - r;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, css(sky.haze, 0.08));
      glow.addColorStop(1, css(sky.haze, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Stars fade out as the sky warms.
    const starLight = 1 - sky.warm * 0.8;
    const tile = Math.max(TILE, ch + 40);
    const stretch = tile / TILE;
    for (const star of stars) {
      const y = mod(star.y * stretch + climbed * scale * star.par, tile);
      if (y > ch + 4) continue;
      const twinkle = state.calm ? 0.7 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.time * star.rate + star.phase));
      ctx.globalAlpha = twinkle * starLight * 0.75;
      ctx.fillStyle = star.warm ? '#bdb6c2' : '#d2cfdb';
      ctx.beginPath();
      ctx.arc(star.x * cw, y, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawFarWorlds(ctx, view, look, colLeft, colW);
    drawScenery(ctx, view, state, look, colLeft, colW);
    drawPollen(ctx, view, state, look);
  }

  // Big sleeping worlds far away. Flat and dim, with no ring, so they never read as a target.
  function drawFarWorlds(ctx, view, look, colLeft, colW) {
    const par = 0.07;
    const cell = 640;
    const offset = look.height * par;
    const reach = (view.ch * 0.5 + 200) / view.scale;
    const body = mix(look.sky.top, [196, 186, 228], 0.16 + look.sky.warm * 0.1);
    const lit = mix(body, [255, 240, 220], 0.18);
    for (let k = Math.floor((offset - reach) / cell); k <= Math.floor((offset + reach) / cell); k++) {
      if (hash(k, 1) < 0.25) continue;
      const ly = k * cell + hash(k, 2) * cell * 0.8;
      const y = layerY(view, offset, ly);
      const r = (26 + hash(k, 3) * 48) * view.scale;
      const x = colLeft + (hash(k, 4) < 0.5 ? -0.1 + hash(k, 5) * 0.4 : 0.7 + hash(k, 5) * 0.4) * colW;
      if (y < -r * 2 || y > view.ch + r * 2) continue;
      ctx.globalAlpha = sideFade(x);
      ctx.fillStyle = css(body, 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = css(lit, 0.3);
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.96, Math.PI * 1.02, Math.PI * 1.62);
      ctx.stroke();
      if (hash(k, 6) < 0.45) {
        ctx.strokeStyle = css(lit, 0.18);
        ctx.lineWidth = Math.max(1, r * 0.04);
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.7, r * 0.34, -0.3 + hash(k, 7) * 0.6, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // The middle layer: what grows at each height. The kind of each piece comes
  // from the height it belongs to, so the bands blend where they meet.
  function drawScenery(ctx, view, state, look, colLeft, colW) {
    const par = 0.3;
    const cell = 300;
    const offset = look.height * par;
    const reach = (view.ch * 0.5 + 260) / view.scale;
    const s = view.scale;
    const t = state.calm ? 0 : state.time;
    for (let k = Math.floor((offset - reach) / cell); k <= Math.floor((offset + reach) / cell); k++) {
      const ly = k * cell + hash(k, 11) * cell * 0.6;
      const y = layerY(view, offset, ly);
      if (y < -320 * s || y > view.ch + 320 * s) continue;
      const band = bandOf(ly / par);
      const left = hash(k, 12) < 0.5;
      // How close the fire is: pieces it reaches char and catch alight.
      const heat = clamp(1 - (look.fireScreen - y) / (200 * s), 0, 1);
      let x = -1;
      if (band === 0) x = drawRoot(ctx, k, y, s, left, colLeft, colW, look, heat);
      else if (band === 1) x = drawSeedClock(ctx, k, y, s, left, colLeft, colW, look, t);
      else if (band === 2) x = drawDriftPetal(ctx, k, y, s, left, colLeft, colW, look, t);
      else if (band === 3 || band === 4) x = drawShard(ctx, k, y, s, left, colLeft, colW, look, t);
      else if (hash(k, 13) < 0.3) x = drawShard(ctx, k, y, s, left, colLeft, colW, look, t);
      ctx.globalAlpha = 1;
      if (x >= 0 && heat > 0.15) {
        ctx.globalAlpha = heat * sideFade(x);
        drawTongues(ctx, x, y + 6 * s, 3, 9 * s, (10 + 16 * heat) * s, t * 1.3 + k, 0);
        ctx.globalAlpha = 1;
      }
    }
  }

  // A little bunch of flame tongues standing on a point (any space; sizes given).
  // layer 0 draws red under orange under yellow; it is one path per colour.
  const FLAME = ['rgba(255,90,31,0.92)', 'rgba(255,176,46,0.94)', 'rgba(255,241,168,0.96)'];
  function drawTongues(ctx, x, base, count, spread, tall, t, seed) {
    for (let layer = 0; layer < 3; layer++) {
      const shrink = 1 - layer * 0.3;
      ctx.fillStyle = FLAME[layer];
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const cx = x + (i - (count - 1) / 2) * spread * 0.8;
        const w = spread * 0.55 * shrink;
        const h = tall * shrink * (0.7 + 0.3 * Math.sin(t * 9 + i * 2.1 + seed)) * (i === (count >> 1) ? 1 : 0.7);
        const lean = Math.sin(t * 5 + i + seed) * w * 0.5;
        ctx.moveTo(cx - w, base);
        ctx.quadraticCurveTo(cx - w * 0.3, base - h * 0.55, cx + lean, base - h);
        ctx.quadraticCurveTo(cx + w * 0.3, base - h * 0.55, cx + w, base);
      }
      ctx.fill();
    }
  }

  // Broken pieces of dead worlds tumbling slowly past.
  function drawShard(ctx, k, y, s, left, colLeft, colW, look, t) {
    const x = colLeft + (left ? -0.04 + hash(k, 71) * 0.26 : 0.78 + hash(k, 71) * 0.26) * colW;
    const size = (16 + hash(k, 72) * 30) * s;
    ctx.globalAlpha = sideFade(x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hash(k, 73) * TAU + t * 0.03 * (left ? 1 : -1));
    const n = 5 + Math.floor(hash(k, 74) * 3);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const reach = size * (0.55 + hash(k * 13 + i, 75) * 0.5);
      if (i === 0) ctx.moveTo(Math.cos(a) * reach, Math.sin(a) * reach);
      else ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
    }
    ctx.closePath();
    ctx.fillStyle = css(mix(look.sky.mid, [70, 70, 80], 0.5), 0.75);
    ctx.fill();
    ctx.strokeStyle = css(mix(look.sky.haze, [200, 200, 210], 0.3), 0.3);
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.stroke();
    ctx.restore();
    return x;
  }

  // Burnt roots of the old plant reaching in from the edges, embers on their tips.
  function drawRoot(ctx, k, y, s, left, colLeft, colW, look, heat) {
    const dir = left ? 1 : -1;
    let x = left ? colLeft - 30 * s : colLeft + colW + 30 * s;
    let py = y;
    let angle = left ? -0.35 - hash(k, 13) * 0.5 : Math.PI + 0.35 + hash(k, 13) * 0.5;
    const length = (150 + hash(k, 14) * 140) * s;
    const steps = 9;
    const bend = (hash(k, 15) - 0.5) * 0.5;
    let width = (10 + hash(k, 16) * 7) * s;
    ctx.strokeStyle = css(mix(look.sky.top, [0, 0, 0], 0.25), 0.62);
    ctx.lineCap = 'round';
    const tips = [];
    for (let i = 0; i < steps; i++) {
      const step = length / steps;
      const nx = x + Math.cos(angle) * step;
      const ny = py + Math.sin(angle) * step;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      if (i === 4 || i === 6) {
        // A side root.
        const side = angle + (i === 4 ? 0.9 : -0.8) * dir;
        const sx = nx + Math.cos(side) * step * 1.6;
        const sy = ny + Math.sin(side) * step * 1.6;
        ctx.lineWidth = width * 0.5;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo(nx + Math.cos(side) * step, ny + Math.sin(side) * step * 0.6, sx, sy);
        ctx.stroke();
        tips.push(sx, sy);
      }
      x = nx;
      py = ny;
      angle += bend * dir;
      width *= 0.8;
    }
    tips.push(x, py);
    // Embers smouldering on the tips, brighter as the fire comes.
    ctx.fillStyle = `rgba(255,${(150 - heat * 40) | 0},70,${0.45 + heat * 0.5})`;
    for (let i = 0; i < tips.length; i += 2) {
      ctx.beginPath();
      ctx.arc(tips[i], tips[i + 1], (2 + heat * 1.6) * s, 0, TAU);
      ctx.fill();
    }
    return x;
  }

  // Seed clocks stripped almost bare: most of the seeds blew away long ago.
  function drawSeedClock(ctx, k, y, s, left, colLeft, colW, look, t) {
    const x = colLeft + (left ? 0.02 + hash(k, 21) * 0.24 : 0.74 + hash(k, 21) * 0.24) * colW;
    const r = (26 + hash(k, 22) * 34) * s;
    ctx.globalAlpha = sideFade(x);
    const spin = t * 0.04 * (hash(k, 23) < 0.5 ? 1 : -1) + hash(k, 24) * TAU;
    const n = 18;
    const ink = mix(look.sky.haze, [200, 198, 205], 0.4);
    ctx.strokeStyle = css(ink, 0.22);
    ctx.lineWidth = Math.max(1, 0.9 * s);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (hash(k * 31 + i, 26) > 0.3) continue;
      const a = spin + (i / n) * TAU;
      const reach = r * (0.82 + hash(k * 31 + i, 25) * 0.25);
      ctx.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16);
      ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    }
    ctx.stroke();
    ctx.fillStyle = css(ink, 0.32);
    for (let i = 0; i < n; i++) {
      if (hash(k * 31 + i, 26) > 0.3) continue;
      const a = spin + (i / n) * TAU;
      const reach = r * (0.82 + hash(k * 31 + i, 25) * 0.25);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * reach, y + Math.sin(a) * reach, 1.8 * s, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = css(look.sky.top, 0.6);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.16, 0, TAU);
    ctx.fill();
    // A thin stalk hanging down out of view.
    ctx.strokeStyle = css(ink, 0.12);
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.16);
    ctx.quadraticCurveTo(x + (left ? 20 : -20) * s, y + r * 2.2, x + (left ? -6 : 6) * s, y + r * 4.5);
    ctx.stroke();
    return x;
  }

  // Withered petals as big as worlds, dried brown and grey, drifting past.
  function drawDriftPetal(ctx, k, y, s, left, colLeft, colW, look, t) {
    const x = colLeft + (left ? -0.05 + hash(k, 31) * 0.3 : 0.75 + hash(k, 31) * 0.3) * colW;
    const size = (60 + hash(k, 32) * 70) * s;
    ctx.globalAlpha = sideFade(x);
    const tint = mix(look.sky.haze, [120, 100, 92], 0.6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hash(k, 33) * TAU + t * 0.05 * (left ? 1 : -1));
    ctx.fillStyle = css(tint, 0.2);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.62, -size * 0.55, size * 0.5, size * 0.55, 0, size * 0.9);
    ctx.bezierCurveTo(-size * 0.5, size * 0.55, -size * 0.62, -size * 0.55, 0, -size);
    ctx.fill();
    ctx.strokeStyle = css(tint, 0.18);
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.8);
    ctx.quadraticCurveTo(size * 0.08, 0, 0, size * 0.75);
    ctx.stroke();
    ctx.restore();
    return x;
  }

  // Fine ash close to the camera, falling slowly towards the dying earth.
  function drawPollen(ctx, view, state, look) {
    const { cw, ch } = view;
    const t = state.calm ? 0 : state.time;
    const tone = mix(mix(look.sky.haze, [160, 156, 160], 0.6), [255, 150, 80], look.near * 0.7);
    ctx.fillStyle = css(tone, 1);
    for (const p of pollen) {
      const y = mod(p.y * (ch + 40) + look.height * view.scale * 0.55 + t * p.rise * 0.7 * view.scale, ch + 40) - 20;
      const x = p.x * cw + Math.sin(t * 0.7 + p.sway) * 6;
      ctx.globalAlpha = 0.2 + 0.1 * Math.sin(p.sway + t);
      ctx.beginPath();
      ctx.arc(x, y, p.r * Math.max(1, view.scale), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- the ground and the stem (world space) ----------

  // The earth the seed starts from, seen as a wide blue horizon far below the
  // first worlds. The horizon sits high enough above the bottom of the start
  // view that the start prompt stays on the ground, clear of the horizon line.
  function groundTop(view) {
    return clamp(view.height * (1 - CFG.anchor) - 105, 110, 175);
  }

  function drawGround(ctx, state, view) {
    if (!state.onEarth) return;   // a run started at a station is far from the ground
    const bottom = state.camY + view.height;
    const top = groundTop(view);
    if (bottom < top - 60) return;
    const { x, radius } = GROUND;
    const cy = top + radius;
    const t = state.calm ? 0 : state.time;
    const arcTop = (px) => cy - Math.sqrt(Math.max(0, radius * radius - (px - x) * (px - x)));

    // Blue air over the horizon: the one look that says "this is the earth".
    const air = ctx.createRadialGradient(x, cy, radius - 4, x, cy, radius + 54);
    air.addColorStop(0, 'rgba(140,196,255,0.55)');
    air.addColorStop(0.35, 'rgba(96,150,220,0.22)');
    air.addColorStop(1, 'rgba(96,150,220,0)');
    ctx.fillStyle = air;
    ctx.fillRect(-320, top - 60, 1120, 140);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, cy, radius, 0, TAU);
    ctx.clip();
    // Sea.
    const sea = ctx.createLinearGradient(0, top, 0, top + 280);
    sea.addColorStop(0, '#3d76a4');
    sea.addColorStop(0.18, '#22507a');
    sea.addColorStop(1, '#0c1a2a');
    ctx.fillStyle = sea;
    ctx.fillRect(-320, top, 1120, 300);
    // Land, flattened by the curve of the ground.
    for (let i = 0; i < LANDS.length; i++) {
      const land = LANDS[i];
      const ly = arcTop(land.x) + land.d;
      ctx.fillStyle = land.c;
      ctx.beginPath();
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * TAU;
        const wob = 0.72 + hash(i * 17 + j, 41) * 0.45;
        const px = land.x + Math.cos(a) * land.w * wob;
        const py = ly + Math.sin(a) * land.w * 0.26 * wob + land.w * 0.12;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    // Thin cloud.
    ctx.fillStyle = 'rgba(236,240,246,0.3)';
    for (let i = 0; i < 5; i++) {
      const cx = mod(i * 190 + t * 4, 1100) - 300;
      ctx.beginPath();
      ctx.ellipse(cx, arcTop(cx) + 14 + i * 13, 70, 5, -0.03, 0, TAU);
      ctx.fill();
    }
    // Scorched ground round the wildfires, then the flames themselves.
    for (let i = 0; i < BURNS.length; i++) {
      const b = BURNS[i];
      const by = arcTop(b.x) + b.d;
      ctx.fillStyle = 'rgba(255,110,40,0.28)';
      ctx.beginPath();
      ctx.ellipse(b.x, by, 34, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(40,20,16,0.6)';
      ctx.beginPath();
      ctx.ellipse(b.x, by + 1, 22, 5, 0, 0, TAU);
      ctx.fill();
      drawTongues(ctx, b.x, by + 1, 4, 9, 13 + hash(i, 44) * 10, t + i * 1.7, i);
    }
    // Shadow deeper down, so the ground reads as a ball.
    const deep = ctx.createLinearGradient(0, top + 40, 0, top + 300);
    deep.addColorStop(0, 'rgba(10,8,20,0)');
    deep.addColorStop(1, 'rgba(10,8,20,0.75)');
    ctx.fillStyle = deep;
    ctx.fillRect(-320, top + 40, 1120, 260);
    ctx.restore();

    // The bright rim of the air.
    ctx.strokeStyle = 'rgba(190,226,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, cy, radius - 1, Math.PI * 1.3, Math.PI * 1.7);
    ctx.stroke();

    // Smoke going up from the fires.
    for (let i = 0; i < BURNS.length; i++) {
      const b = BURNS[i];
      const by = arcTop(b.x) + b.d;
      for (let j = 0; j < 3; j++) {
        const k = mod(t * 0.18 + j / 3 + hash(i, 45), 1);
        ctx.fillStyle = `rgba(46,38,44,${0.2 * (1 - k) * Math.min(1, k * 4)})`;
        ctx.beginPath();
        ctx.arc(b.x + k * 26 + Math.sin(t + j) * 3, by - 12 - k * 70, 7 + k * 18, 0, TAU);
        ctx.fill();
      }
    }

    // Burnt stalks standing on the ground, embers on their tips.
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const gx = -120 + i * 47 + hash(i, 51) * 20;
      if (Math.abs(gx - x) < 92) continue;   // keep clear of the home world's ring
      const baseY = arcTop(gx) + 2;
      const h = 18 + hash(i, 52) * 34;
      const lean = (hash(i, 53) - 0.5) * 18;
      ctx.strokeStyle = '#1f1620';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, baseY);
      ctx.quadraticCurveTo(gx + lean * 0.3, baseY - h * 0.6, gx + lean, baseY - h);
      ctx.stroke();
      const glow = state.calm ? 0.7 : 0.55 + 0.45 * Math.sin(t * 3 + i * 1.9);
      ctx.fillStyle = `rgba(255,140,60,${0.5 + 0.4 * glow})`;
      ctx.beginPath();
      ctx.arc(gx + lean, baseY - h, 2.2, 0, TAU);
      ctx.fill();
    }
  }

  function stemPoint(a, b, c, t, out) {
    const u = 1 - t;
    out.x = u * u * a.x + 2 * u * t * c.x + t * t * b.x;
    out.y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
    return out;
  }

  function drawLeaf(ctx, x, y, angle, size, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.5, -size * 0.42, size, 0);
    ctx.quadraticCurveTo(size * 0.5, size * 0.42, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  const P = { x: 0, y: 0 };
  const Q = { x: 0, y: 0 };

  // The run's stem: one curve into every world in bloom, growing as it blooms.
  function drawStem(ctx, state, view) {
    const worlds = state.worlds;
    let prev = null;
    // The first piece grows straight out of the earth into the home bloom.
    if (worlds.length && worlds[0].index === 0) {
      prev = { x: worlds[0].x + 6, y: groundTop(view) + 6, index: -1 };
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const world of worlds) {
      if (!world.bloomed) continue;
      if (prev) drawStemPiece(ctx, prev, world, state);
      prev = world;
    }
  }

  function drawStemPiece(ctx, a, b, state) {
    // The stem reaches the new world within a fifth of a second, so it is never
    // seen hanging in mid-air.
    const grow = a.index < 0 ? 1 : easeOutCubic(clamp(b.bloom * 2.5, 0, 1));
    if (grow <= 0) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const side = b.index % 2 ? 1 : -1;
    const c = {
      x: (a.x + b.x) / 2 + (-dy / length) * length * 0.2 * side,
      y: (a.y + b.y) / 2 + (dx / length) * length * 0.2 * side,
    };
    const steps = 14;
    const end = Math.max(1, Math.ceil(steps * grow));

    ctx.strokeStyle = STEM;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i <= end; i++) {
      stemPoint(a, b, c, Math.min(grow, i / steps), P);
      if (i === 0) ctx.moveTo(P.x, P.y);
      else ctx.lineTo(P.x, P.y);
    }
    ctx.stroke();
    ctx.strokeStyle = STEM_LIGHT;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= end; i++) {
      stemPoint(a, b, c, Math.min(grow, i / steps), P);
      if (i === 0) ctx.moveTo(P.x - 1.4, P.y - 0.6);
      else ctx.lineTo(P.x - 1.4, P.y - 0.6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Where the fire has reached, the stem is burnt black, with embers on the line.
    const burnLine = state.burnY - 40;   // the highest the fire reached: burnt stays burnt
    if (Math.max(a.y, b.y) > burnLine) {
      ctx.strokeStyle = CHAR;
      ctx.lineWidth = 7;
      ctx.beginPath();
      let open = false;
      let lastX = 0;
      let lastY = 0;
      for (let i = 0; i <= end; i++) {
        stemPoint(a, b, c, Math.min(grow, i / steps), P);
        if (P.y > burnLine) {
          if (!open) ctx.moveTo(i ? lastX : P.x, i ? lastY : P.y);
          ctx.lineTo(P.x, P.y);
          open = true;
        } else {
          if (open) ctx.lineTo(P.x, P.y);
          open = false;
        }
        lastX = P.x;
        lastY = P.y;
      }
      ctx.stroke();
      // A small flame where the burn is creeping up the stem.
      for (let i = 1; i <= end; i++) {
        stemPoint(a, b, c, Math.min(grow, (i - 1) / steps), Q);
        stemPoint(a, b, c, Math.min(grow, i / steps), P);
        if ((Q.y > burnLine) !== (P.y > burnLine)) {
          drawTongues(ctx, (P.x + Q.x) / 2, (P.y + Q.y) / 2 + 3, 3, 5, 14, state.calm ? 0 : state.time + i, b.index);
        }
      }
    }

    // Leaves and one bud along the way.
    const sway = state.calm ? 0 : Math.sin(state.time * 1.6 + b.index) * 0.12;
    const marks = [0.3, 0.5, 0.68];
    for (let m = 0; m < marks.length; m++) {
      const t = marks[m];
      if (grow < t) continue;
      const size = clamp((grow - t) * 5, 0, 1);
      stemPoint(a, b, c, t, P);
      stemPoint(a, b, c, t + 0.02, Q);
      const along = Math.atan2(Q.y - P.y, Q.x - P.x);
      const burnt = P.y > burnLine;
      if (burnt) {
        drawLeaf(ctx, P.x, P.y, along + (m === 0 ? side : -side) * 0.9, 12 * size, CHAR);
      } else if (m === 1) {
        const petal = b.palette ? b.palette.petal : '#ffe08a';
        const bx = P.x + Math.cos(along - side * 1.3) * 8 * size;
        const by = P.y + Math.sin(along - side * 1.3) * 8 * size;
        ctx.strokeStyle = STEM;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(P.x, P.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = petal;
        ctx.beginPath();
        ctx.arc(bx, by, 3.6 * size, 0, TAU);
        ctx.fill();
      } else {
        const flip = m === 0 ? side : -side;
        drawLeaf(ctx, P.x, P.y, along + flip * 0.9 + sway, 15 * size, LEAF);
      }
    }
  }

  // ---------- worlds ----------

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

  function drawCraters(ctx, world, fill, rim) {
    const r = world.radius;
    for (const patch of world.patches) {
      const cx = world.x + Math.cos(patch.angle) * patch.dist * r;
      const cy = world.y + Math.sin(patch.angle) * patch.dist * r;
      const size = patch.size * r;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(cx, cy, size, 0, TAU);
      ctx.fill();
      if (rim) {
        // Light catches the lower right lip of each crater.
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, size - 0.6, Math.PI * -0.1, Math.PI * 0.6);
        ctx.stroke();
      }
    }
  }

  function drawWorld(ctx, world, state, hint, look) {
    const { x, y, radius: r, palette } = world;
    const bloom = easeOutCubic(world.bloom);
    // A world the fire is reaching chars black and catches alight.
    const burn = clamp(1 - (state.burnY - y - 40) / 170, 0, 1);

    // Blooms are the only warm light left, so they glow well past their rim.
    if (bloom > 0 && burn < 1) {
      const rgb = rgbOf(palette.light);
      const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.8);
      halo.addColorStop(0, `rgba(${rgb},${0.5 * bloom * (1 - burn)})`);
      halo.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.8, 0, TAU);
      ctx.fill();
    }

    if (world.swayAmp) drawSwayTrack(ctx, world);

    // The orbit ring: where the seed gets caught. A dark edge under the dashes
    // keeps it readable on every sky, from night to the sun side.
    ctx.save();
    ctx.lineWidth = 3.4 + hint * 2;
    const warm = look.sky.warm;
    ctx.strokeStyle = `rgba(20,10,36,${0.16 + warm * 0.18 + hint * 0.2})`;
    ctx.beginPath();
    ctx.arc(x, y, world.orbitR, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([2.5, 8]);
    ctx.lineDashOffset = -state.time * 6 * world.spin;
    ctx.lineWidth = 1.5 + hint * 1.4;
    ctx.strokeStyle = `rgba(255,244,214,${Math.min(1, 0.3 + warm * 0.3 + hint * 0.55)})`;
    ctx.beginPath();
    ctx.arc(x, y, world.orbitR, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (world.station) {
      drawStation(ctx, world, state, burn);
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();

    // A sleeping world is a closed bud, folded shut, faintly in its own colour.
    // (Stations are drawn by drawStation instead; see drawWorld's start.)
    if (world.bloom < 1) drawBud(ctx, world);

    // Then the bloom, opening from where the seed touched down with a petal-shaped edge.
    if (bloom > 0) {
      ctx.save();
      const edge = bloom * r * 2.2;
      if (world.bloom < 1) {
        bloomEdge(ctx, world, edge);
        ctx.clip();
      }
      ctx.fillStyle = litGradient(ctx, world, palette.light, palette.deep);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 0.4;
      drawCraters(ctx, world, palette.deep, null);
      ctx.globalAlpha = clamp((world.bloom - 0.5) * 2, 0, 1);
      ctx.fillStyle = palette.petal;
      for (const dot of world.dots) {
        ctx.beginPath();
        ctx.arc(
          x + Math.cos(dot.angle) * dot.dist * r,
          y + Math.sin(dot.angle) * dot.dist * r,
          1.9, 0, TAU
        );
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      if (world.bloom < 1) {
        bloomEdge(ctx, world, edge);
        ctx.strokeStyle = palette.petal;
        ctx.globalAlpha = 0.8 * (1 - world.bloom);
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Night side: shade towards the lower right, so each world reads as a ball.
    const shade = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.45, x - r * 0.1, y - r * 0.1, r * 1.3);
    shade.addColorStop(0, 'rgba(18,8,36,0)');
    shade.addColorStop(1, 'rgba(18,8,36,0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    if (burn > 0) {
      ctx.fillStyle = `rgba(30,16,14,${0.8 * burn})`;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // A flash of light as the bloom takes hold.
    if (world.bloomed && world.bloom < 0.6) {
      ctx.fillStyle = `rgba(255,252,236,${(1 - world.bloom / 0.6) * 0.6})`;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();

    // Rim light, and a thin coloured air once in bloom.
    ctx.strokeStyle = 'rgba(255,250,236,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r - 0.7, Math.PI * 1.05, Math.PI * 1.6);
    ctx.stroke();
    if (bloom > 0) {
      ctx.strokeStyle = `rgba(${rgbOf(palette.light)},${0.55 * bloom})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.6, 0, TAU);
      ctx.stroke();
    }

    // The closed tip of the bud, gone once it opens.
    if (world.bloom < 1) {
      const tint = budColours(palette);
      ctx.globalAlpha = 1 - bloom;
      ctx.fillStyle = tint.deep;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.3, y - r * 0.93);
      ctx.quadraticCurveTo(x - r * 0.05, y - r * 1.12, x + r * 0.06, y - r * 1.3);
      ctx.quadraticCurveTo(x + r * 0.12, y - r * 1.08, x + r * 0.3, y - r * 0.93);
      ctx.fill();
      // One spark of colour at the tip: the life still asleep inside.
      ctx.fillStyle = tint.spark;
      ctx.beginPath();
      ctx.arc(x + r * 0.06, y - r * 1.22, 2.4, 0, TAU);
      ctx.fill();
      // Dry sepals cupping the bud from below, so it reads as a plant.
      ctx.fillStyle = '#4b5249';
      ctx.strokeStyle = 'rgba(16,40,26,0.6)';
      ctx.lineWidth = 1;
      for (const side of [-1, 0, 1]) {
        const bx = x + side * r * 0.42;
        const by = y + r * (side ? 0.86 : 1.0);
        ctx.beginPath();
        ctx.moveTo(bx - r * 0.2, by + r * 0.08);
        ctx.quadraticCurveTo(bx + side * r * 0.25, by - r * 0.05, bx + side * r * 0.32, by - r * 0.42);
        ctx.quadraticCurveTo(bx + side * r * 0.05, by - r * 0.08, bx + r * 0.2, by + r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (burn < 0.95) {
      ctx.globalAlpha = 1 - burn * 0.9;
      drawFlora(ctx, world, state);
      ctx.globalAlpha = 1;
    }

    // Burning: a glowing rim and flames standing on top.
    if (burn > 0.05) {
      const t = state.calm ? 0 : state.time;
      const flicker = 0.75 + 0.25 * Math.sin(t * 11 + world.index);
      ctx.strokeStyle = `rgba(255,120,48,${burn * flicker * 0.85})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r + 1, 0, TAU);
      ctx.stroke();
      if (burn > 0.3) drawTongues(ctx, x, y - r * 0.82, 4, r * 0.32, r * 0.75 * burn, t + world.index, world.index);
    }
  }

  // A crumbling world: cracks show from afar; once landed on, it shakes harder
  // and harder, glows through the cracks, and a ring counts down the time left.
  function drawCrumbling(ctx, world, state, hint, look) {
    const left = world.crumbleT === undefined ? 1 : clamp(world.crumbleT / world.crumbleMax, 0, 1);
    const going = world.crumbleT !== undefined;
    const shakeAmp = going && !state.calm ? (1 - left) * 3.2 : 0;
    const bx = world.x;
    const by = world.y;
    world.x += shakeAmp ? Math.sin(state.time * 61) * shakeAmp : 0;
    world.y += shakeAmp ? Math.cos(state.time * 47) * shakeAmp * 0.6 : 0;
    drawWorld(ctx, world, state, hint, look);
    const { x, y, radius: r } = world;
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? (going ? `rgba(255,176,46,${0.5 + 0.5 * (1 - left)})` : 'rgba(255,241,168,0.35)') : 'rgba(18,10,24,0.85)';
      ctx.lineWidth = pass ? 1.3 : 3;
      ctx.beginPath();
      for (const c of world.cracks) {
        const ax = x + Math.cos(c.angle) * r * 0.15;
        const ay = y + Math.sin(c.angle) * r * 0.15;
        const reach = r * c.reach * (going ? 0.75 + 0.25 * (1 - left) : 0.75);
        const mx = x + Math.cos(c.angle + c.bend * 0.6) * reach * 0.55;
        const my = y + Math.sin(c.angle + c.bend * 0.6) * reach * 0.55;
        ctx.moveTo(ax, ay);
        ctx.lineTo(mx, my);
        ctx.lineTo(x + Math.cos(c.angle - c.bend * 0.3) * reach, y + Math.sin(c.angle - c.bend * 0.3) * reach);
      }
      ctx.stroke();
    }
    if (going) {
      // Time left: an amber arc on the orbit ring, shrinking, red at the end.
      ctx.strokeStyle = 'rgba(18,10,24,0.6)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(x, y, world.orbitR + 6, 0, TAU);
      ctx.stroke();
      const beat = left < 0.35 && !state.calm ? 0.6 + 0.4 * Math.sin(state.time * 20) : 1;
      ctx.strokeStyle = left > 0.35 ? '#ffb02e' : `rgba(255,90,31,${beat})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, world.orbitR + 6, -Math.PI / 2, -Math.PI / 2 + TAU * left);
      ctx.stroke();
    }
    world.x = bx;
    world.y = by;
  }

  // The dark gathering below as the earth goes out: stronger the higher you climb.
  function drawDeathBelow(ctx, view, look) {
    const dark = 1 - earthLife(look.height);
    if (dark < 0.02) return;
    const h = view.ch * 0.3;
    const veil = ctx.createLinearGradient(0, view.ch, 0, view.ch - h);
    veil.addColorStop(0, `rgba(4,4,8,${0.45 * dark})`);
    veil.addColorStop(1, 'rgba(4,4,8,0)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, view.ch - h, view.cw, h);
  }

  const budCache = new Map();
  function budColours(palette) {
    let tint = budCache.get(palette.name);
    if (!tint) {
      const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
      tint = {
        light: css(mix(hex(ASH.light), hex(palette.light), 0.14), 0.95),
        deep: css(mix(hex(ASH.deep), hex(palette.deep), 0.2), 1),
        spark: palette.light,
        fold: css(mix(hex(ASH.deep), hex(palette.deep), 0.3), 0.7),
      };
      budCache.set(palette.name, tint);
    }
    return tint;
  }

  // Five folded petals wrapped round each other, drawn inside the world's circle.
  function drawBud(ctx, world) {
    const { x, y, radius: r, palette } = world;
    const tint = budColours(palette);
    ctx.fillStyle = litGradient(ctx, world, tint.light, tint.deep);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    const order = [-1, 1, -0.5, 0.5, 0];
    for (let i = 0; i < order.length; i++) {
      const f = order[i];
      const top = x + f * r * 0.35;
      const left = x + f * r * 1.05 - r * 0.62;
      const right = x + f * r * 1.05 + r * 0.62;
      ctx.beginPath();
      ctx.moveTo(x + f * r * 0.2, y + r * 1.02);
      ctx.quadraticCurveTo(left, y + r * 0.1, top, y - r * 1.02);
      ctx.quadraticCurveTo(right, y + r * 0.1, x + f * r * 0.2, y + r * 1.02);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(20,10,40,0.1)';
      ctx.fill();
      ctx.strokeStyle = tint.fold;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  // The edge of a bloom that is still opening: a ring of rounded petal lobes.
  function bloomEdge(ctx, world, size) {
    const cx = world.x + Math.cos(world.bloomAngle) * world.radius;
    const cy = world.y + Math.sin(world.bloomAngle) * world.radius;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * TAU;
      const reach = size * (0.82 + 0.2 * Math.abs(Math.sin(a * 4 + world.petalPhase)));
      const px = cx + Math.cos(a) * reach;
      const py = cy + Math.sin(a) * reach;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // A drifting world shows the line it slides along, so its motion can be read at a glance.
  function drawSwayTrack(ctx, world) {
    const y = world.y + world.orbitR + 10;
    const from = world.baseX - world.swayAmp;
    const to = world.baseX + world.swayAmp;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(20,10,36,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(to, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,214,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(to, y);
    ctx.moveTo(from, y - 5);
    ctx.lineTo(from, y + 5);
    ctx.moveTo(to, y - 5);
    ctx.lineTo(to, y + 5);
    ctx.stroke();
    ctx.fillStyle = '#fff4d6';
    ctx.beginPath();
    ctx.arc(world.x, y, 3.5, 0, TAU);
    ctx.fill();
  }

  // Flowers, petals and grass come up around the rim, starting where the seed landed.
  function drawFlora(ctx, world, state) {
    if (world.bloom < 0.25) return;
    const { x, y, radius: r, palette } = world;
    const n = world.petals;
    const turn = state.time * 0.25 * world.spin;
    for (let i = 0; i < n; i++) {
      const base = world.petalPhase + (i / n) * TAU;
      let gap = Math.abs(mod(base - world.bloomAngle + Math.PI, TAU) - Math.PI) / Math.PI;
      const grown = clamp((world.bloom * 1.7 - 0.35 - gap * 0.6) / 0.6, 0, 1);
      if (grown <= 0) continue;
      const size = easeOutBack(grown);
      const angle = base + turn;
      const sway = state.calm ? 0 : Math.sin(state.time * 2.2 + i * 1.3) * 0.14;
      ctx.save();
      ctx.translate(x + Math.cos(angle) * (r + 1), y + Math.sin(angle) * (r + 1));
      ctx.rotate(angle + sway);
      ctx.scale(size * 1.5, size * 1.5);
      const kind = i % 3;
      if (kind === 0) {
        // A flower on a stalk.
        const tall = 10 + (i * 7) % 6;
        ctx.strokeStyle = palette.deep;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(tall * 0.5, 2, tall, 0);
        ctx.stroke();
        ctx.fillStyle = palette.petal;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * TAU;
          ctx.beginPath();
          ctx.ellipse(tall + Math.cos(a) * 3, Math.sin(a) * 3, 2.8, 1.9, a, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = palette.deep;
        ctx.beginPath();
        ctx.arc(tall, 0, 1.7, 0, TAU);
        ctx.fill();
      } else if (kind === 1) {
        // The big round petal Orbit Bloom has always had.
        ctx.fillStyle = palette.petal;
        ctx.beginPath();
        ctx.ellipse(4.5, 0, 7, 3.6, 0, 0, TAU);
        ctx.fill();
      } else {
        // A tuft of grass.
        ctx.strokeStyle = palette.light;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -2.5);
        ctx.lineTo(7, -4.5);
        ctx.moveTo(0, 0);
        ctx.lineTo(9, 0.5);
        ctx.moveTo(0, 2.5);
        ctx.lineTo(6.5, 4.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawMote(ctx, mote, state) {
    const time = state.time;
    const pulse = state.calm ? 1 : 1 + Math.sin(time * 4 + mote.phase) * 0.18;
    const glow = ctx.createRadialGradient(mote.x, mote.y, 1, mote.x, mote.y, 26);
    glow.addColorStop(0, 'rgba(255,214,110,0.6)');
    glow.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, 26, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(mote.x, mote.y);
    // Thin rays turning the other way.
    ctx.rotate(-time * 0.6 + mote.phase);
    ctx.strokeStyle = 'rgba(255,226,150,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * (i % 2 ? 15 : 19), Math.sin(a) * (i % 2 ? 15 : 19));
    }
    ctx.stroke();
    ctx.rotate(time * 1.8);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffc857';
    ctx.strokeStyle = 'rgba(120,60,20,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const reach = i % 2 === 0 ? 9 : 3.2;
      const angle = (i / 8) * TAU;
      ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // A space station, in its own made-up design: a long truss with blue solar
  // wings, a white living module across it and blinking lights at the ends.
  // It turns slowly. Lit windows once docked.
  function drawStation(ctx, world, state, burn) {
    const { x, y, radius: r } = world;
    const t = state.calm ? 0 : state.time;
    const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.2);
    glow.addColorStop(0, `rgba(150,230,220,${0.32 * (1 - burn)})`);
    glow.addColorStop(1, 'rgba(150,230,220,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.25 + t * 0.12 * world.spin);
    const ink = 'rgba(20,14,36,0.9)';
    // Truss.
    ctx.fillStyle = '#8d97a8';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-r * 1.25, -2, r * 2.5, 4);
    ctx.strokeRect(-r * 1.25, -2, r * 2.5, 4);
    // Solar wings, two on each side.
    for (const side of [-1, 1]) {
      for (const up of [-1, 1]) {
        const px = side > 0 ? r * 0.5 : -r * 1.2;
        const py = up > 0 ? 4 : -18;
        ctx.fillStyle = '#2f5f9a';
        ctx.fillRect(px, py, r * 0.7, 14);
        ctx.strokeRect(px, py, r * 0.7, 14);
        ctx.strokeStyle = 'rgba(140,190,240,0.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let g = 1; g < 4; g++) {
          ctx.moveTo(px + (r * 0.7 * g) / 4, py);
          ctx.lineTo(px + (r * 0.7 * g) / 4, py + 14);
        }
        ctx.moveTo(px, py + 7);
        ctx.lineTo(px + r * 0.7, py + 7);
        ctx.stroke();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
      }
    }
    // The module across the truss, and a round docking hub.
    const hull = ctx.createLinearGradient(0, -r * 0.45, 0, r * 0.45);
    hull.addColorStop(0, '#f2f4f8');
    hull.addColorStop(1, '#9aa4b4');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.rect(-6, -r * 0.5, 12, r);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // Windows: dark until docked, then warm.
    ctx.fillStyle = world.bloomed ? '#ffd27a' : '#3a4458';
    for (const wy of [-r * 0.36, -r * 0.2, r * 0.2, r * 0.36]) {
      ctx.fillRect(-2, wy - 1.6, 4, 3.2);
    }
    // Blinking lights at the ends of the truss.
    const blink = state.calm ? 1 : (Math.sin(t * 4) > 0 ? 1 : 0.25);
    ctx.fillStyle = `rgba(255,90,80,${blink})`;
    ctx.beginPath();
    ctx.arc(-r * 1.25, 0, 2.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(120,255,170,${blink})`;
    ctx.beginPath();
    ctx.arc(r * 1.25, 0, 2.2, 0, TAU);
    ctx.fill();
    if (burn > 0) {
      ctx.fillStyle = `rgba(30,16,14,${0.7 * burn})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Fire wisps: living embers with two dark eyes, drifting along a faint track.
  function drawWisps(ctx, state, top, bottom) {
    const t = state.calm ? 0 : state.time;
    for (const wisp of state.wisps) {
      if (!wisp.alive || wisp.y < top || wisp.y > bottom) continue;
      ctx.strokeStyle = 'rgba(255,150,80,0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(wisp.baseX - wisp.amp, wisp.y);
      ctx.lineTo(wisp.baseX + wisp.amp, wisp.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const { x, y } = wisp;
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 24);
      halo.addColorStop(0, 'rgba(255,120,40,0.5)');
      halo.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, TAU);
      ctx.fill();
      const flick = 1 + Math.sin(t * 13 + wisp.phase) * 0.12;
      for (let layer = 0; layer < 3; layer++) {
        const k = 1 - layer * 0.3;
        ctx.fillStyle = FLAME[layer];
        ctx.beginPath();
        ctx.moveTo(x - 8.5 * k, y + 3);
        ctx.quadraticCurveTo(x - 8 * k, y - 8 * k, x + Math.sin(t * 6 + wisp.phase) * 2, y - 17 * k * flick);
        ctx.quadraticCurveTo(x + 8 * k, y - 8 * k, x + 8.5 * k, y + 3);
        ctx.arc(x, y + 3, 8.5 * k, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = '#2a0e0a';
      ctx.beginPath();
      ctx.ellipse(x - 3, y, 1.6, 2.3, 0, 0, TAU);
      ctx.ellipse(x + 3, y, 1.6, 2.3, 0, 0, TAU);
      ctx.fill();
    }
  }

  // The station's tractor beam: a shimmering column of light from the station to
  // the astronaut, who flickers out and back in as it is pulled along it.
  function drawBeam(ctx, state) {
    const beam = state.beam;
    if (!beam) return;
    const ship = state.ship;
    const w = beam.world;
    const t = state.time;
    const grow = clamp(beam.t / 0.15, 0, 1);
    const fade = clamp((CFG.beamTime - beam.t) / 0.2, 0, 1);
    const dx = ship.x - w.x;
    const dy = ship.y - w.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const ex = w.x + dx * grow;
    const ey = w.y + dy * grow;
    ctx.save();
    ctx.globalAlpha = 0.5 * fade;
    const fill = ctx.createLinearGradient(w.x, w.y, ex, ey);
    fill.addColorStop(0, 'rgba(155,232,216,0.15)');
    fill.addColorStop(1, 'rgba(200,255,245,0.6)');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(w.x + nx * 6, w.y + ny * 6);
    ctx.lineTo(ex + nx * 18, ey + ny * 18);
    ctx.lineTo(ex - nx * 18, ey - ny * 18);
    ctx.lineTo(w.x - nx * 6, w.y - ny * 6);
    ctx.closePath();
    ctx.fill();
    // Rings running down the beam.
    ctx.strokeStyle = 'rgba(230,255,250,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const k = ((i / 5 + t * 1.6) % 1) * grow;
      const cx = w.x + dx * k;
      const cy = w.y + dy * k;
      const half = 6 + 12 * k;
      ctx.moveTo(cx + nx * half, cy + ny * half);
      ctx.lineTo(cx - nx * half, cy - ny * half);
    }
    ctx.stroke();
    // Sparkles round the astronaut.
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#eafffb';
    for (let i = 0; i < 14; i++) {
      const a = hash(i, 301) * TAU + t * (2 + hash(i, 302) * 3);
      const r = 6 + hash(i, 303) * 14;
      const tw = 0.5 + 0.5 * Math.sin(t * 25 + i);
      ctx.globalAlpha = fade * tw;
      ctx.fillRect(ship.x + Math.cos(a) * r - 1, ship.y + Math.sin(a) * r - 1, 2, 2);
    }
    ctx.restore();
  }

  // Upgrades that show on the astronaut: the energy ring charging, the brake's fuel.
  function drawPowers(ctx, state) {
    const ship = state.ship;
    if (!ship.alive) return;
    if (state.up.ring) {
      const full = Math.max(CFG.blastCooldownMin, CFG.blastCooldown - CFG.blastCooldownPerLevel * (state.up.ring - 1));
      const k = 1 - state.blastCd / full;
      const beat = state.calm || k < 1 ? 0.5 : 0.4 + 0.3 * Math.sin(state.time * 5);
      ctx.strokeStyle = `rgba(155,232,216,${k < 1 ? 0.35 : beat})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 15, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
    }
    if (state.up.brake && !ship.world && state.brake) {
      const full = CFG.brakeFuel + CFG.brakeFuelPerLevel * (state.up.brake - 1);
      ctx.fillStyle = 'rgba(20,10,36,0.7)';
      ctx.fillRect(ship.x - 12, ship.y + 15, 24, 4);
      ctx.fillStyle = '#9be8d8';
      ctx.fillRect(ship.x - 11, ship.y + 16, 22 * (ship.fuel / full), 2);
    }
  }

  // ---------- inside the space station: the bar ----------
  //
  // A dim metal room with a porthole onto the burning earth, a neon glass sign,
  // a shelf of glowing bottles, a lamp over the counter, and behind the counter
  // Grumbo Vex: a huge, lazy, teal-grey alien with three heavy-lidded eyes, an
  // underbite with two small tusks, a crooked little cap, a stained maroon vest
  // and a mug he never puts down. The little astronaut walks in up to the counter.
  // Everything is drawn in playfield units, with y measured from the top of the screen.

  function drawAstronautUpright(ctx, x, feet, size, walk, facing) {
    ctx.save();
    ctx.translate(x, feet);
    ctx.scale(size * facing, size);
    const swing = Math.sin(walk) * 0.5;
    const bob = Math.abs(Math.sin(walk)) * -0.8;
    ctx.translate(0, bob);
    const ink = 'rgba(24,16,40,0.9)';
    ctx.lineCap = 'round';
    // Legs and arms: an outline pass then the suit.
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#f4f2ee' : ink;
      ctx.lineWidth = pass ? 3.6 : 5.6;
      ctx.beginPath();
      ctx.moveTo(-2, -8);
      ctx.lineTo(-2 + swing * 4, -1.5);
      ctx.moveTo(2, -8);
      ctx.lineTo(2 - swing * 4, -1.5);
      ctx.moveTo(-4.5, -15);
      ctx.lineTo(-6 - swing * 3, -9);
      ctx.moveTo(4.5, -15);
      ctx.lineTo(6 + swing * 3, -9);
      ctx.stroke();
    }
    // Backpack, body, chest stripe.
    ctx.fillStyle = '#b9c2d0';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-7.5, -18, 3.5, 9);
    ctx.strokeRect(-7.5, -18, 3.5, 9);
    ctx.fillStyle = '#f4f2ee';
    ctx.beginPath();
    ctx.ellipse(0, -12.5, 5.2, 6, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ff9a3d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.6, -13);
    ctx.lineTo(3.6, -13);
    ctx.stroke();
    // Helmet and visor, looking ahead.
    ctx.fillStyle = '#f7f8fb';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -23, 5.6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    const visor = ctx.createLinearGradient(0, -26, 4, -20);
    visor.addColorStop(0, '#ffd27a');
    visor.addColorStop(1, '#2f6f8f');
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(1.8, -22.8, 3.4, 3.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(2.8, -24.2, 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawKeeper(ctx, kx, counterTop, R, state) {
    const t = state.calm ? 0 : state.time;
    const bar = state.bar;
    const breathe = 1 + Math.sin(t * 1.4) * 0.025;
    const by = counterTop - R * 0.5;
    const ink = 'rgba(16,12,24,0.9)';
    // Body and head in one big lump.
    ctx.save();
    ctx.translate(kx, by);
    ctx.scale(1, breathe);
    const skin = ctx.createRadialGradient(-R * 0.35, -R * 0.5, R * 0.1, 0, 0, R * 1.2);
    skin.addColorStop(0, '#86b8ad');
    skin.addColorStop(1, '#3c625d');
    ctx.fillStyle = skin;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 1.1, R * 0.6);
    ctx.bezierCurveTo(-R * 1.2, -R * 0.4, -R * 0.7, -R * 1.05, 0, -R * 1.05);
    ctx.bezierCurveTo(R * 0.7, -R * 1.05, R * 1.2, -R * 0.4, R * 1.1, R * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Darker spots.
    ctx.fillStyle = 'rgba(30,60,56,0.45)';
    for (const [sx, sy, sr] of [[-0.6, -0.55, 0.08], [0.55, -0.7, 0.06], [0.75, -0.2, 0.09], [-0.8, -0.1, 0.07]]) {
      ctx.beginPath();
      ctx.arc(sx * R, sy * R, sr * R, 0, TAU);
      ctx.fill();
    }
    // A stained maroon vest and a gold chain across it.
    ctx.fillStyle = '#7a2e3a';
    ctx.beginPath();
    ctx.moveTo(-R * 1.06, R * 0.6);
    ctx.quadraticCurveTo(-R * 0.95, R * 0.05, -R * 0.45, R * 0.05);
    ctx.lineTo(-R * 0.25, R * 0.6);
    ctx.closePath();
    ctx.moveTo(R * 1.06, R * 0.6);
    ctx.quadraticCurveTo(R * 0.95, R * 0.05, R * 0.45, R * 0.05);
    ctx.lineTo(R * 0.25, R * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8b84a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 0.45, R * 0.12);
    ctx.quadraticCurveTo(0, R * 0.42, R * 0.45, R * 0.12);
    ctx.stroke();
    // Three heavy-lidded eyes, lids lower when bored; now and then a slow blink.
    const blink = !state.calm && Math.sin(t * 0.9) > 0.985 ? 1 : 0;
    for (const [ex, ey, er] of [[-0.38, -0.6, 0.15], [0, -0.78, 0.13], [0.38, -0.6, 0.15]]) {
      const X = ex * R;
      const Y = ey * R;
      const r = er * R;
      ctx.fillStyle = '#f4ecd0';
      ctx.beginPath();
      ctx.arc(X, Y, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#7a3c8a';
      ctx.beginPath();
      ctx.arc(X + r * 0.15, Y + r * 0.2, r * 0.45, 0, TAU);
      ctx.fill();
      // The lid: covers the top half, or all of it in a blink.
      ctx.fillStyle = '#4f7f78';
      ctx.beginPath();
      ctx.arc(X, Y, r + 0.5, Math.PI, TAU);
      if (blink) ctx.arc(X, Y, r + 0.5, 0, Math.PI);
      else ctx.lineTo(X - r - 0.5, Y + r * 0.1);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(X, Y, r, 0, TAU);
      ctx.stroke();
    }
    // Underbite: the mouth opens while he talks; two small tusks stick up.
    const open = bar.talk > 0 && !state.calm ? 0.35 + 0.35 * Math.abs(Math.sin(t * 16)) : bar.talk > 0 ? 0.4 : 0.08;
    ctx.fillStyle = '#2a1020';
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.2, R * 0.42, R * 0.22 * open + 1, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 0.5, -R * 0.22 + R * 0.22 * open);
    ctx.quadraticCurveTo(0, -R * 0.02 + R * 0.25 * open, R * 0.5, -R * 0.22 + R * 0.22 * open);
    ctx.stroke();
    ctx.fillStyle = '#f2e6c4';
    for (const side of [-1, 1]) {
      const tx = side * R * 0.3;
      const ty = -R * 0.16 + R * 0.2 * open;
      ctx.beginPath();
      ctx.moveTo(tx - R * 0.05, ty);
      ctx.lineTo(tx, ty - R * 0.17);
      ctx.lineTo(tx + R * 0.05, ty);
      ctx.fill();
    }
    // A crooked little cap.
    ctx.save();
    ctx.translate(R * 0.25, -R * 1.02);
    ctx.rotate(0.25);
    ctx.fillStyle = '#3b2a4a';
    ctx.fillRect(-R * 0.2, -R * 0.16, R * 0.4, R * 0.16);
    ctx.fillRect(-R * 0.28, -R * 0.02, R * 0.56, R * 0.05);
    ctx.restore();
    ctx.restore();

    // Two fat arms grow out of his sides and rest on the counter; a third,
    // lower down, holds his mug. Each arm: dark outline, then skin, then the hand.
    const sip = !state.calm && bar.talk <= 0 ? Math.max(0, Math.sin(t * 0.7)) : 0;
    const mx = kx + R * 1.15;
    const my = counterTop - R * 0.12 - sip * R * 0.35;
    const arms = [
      [kx - R * 0.98, by - R * 0.05, kx - R * 1.25, counterTop - R * 0.3, kx - R * 0.75, counterTop - R * 0.06],
      [kx + R * 0.98, by - R * 0.05, kx + R * 1.2, counterTop - R * 0.35, kx + R * 0.75, counterTop - R * 0.06],
      [kx + R * 1.02, by + R * 0.3, kx + R * 1.3, my + R * 0.2, mx - R * 0.15, my - R * 0.08],
    ];
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#5f948a' : ink;
      ctx.lineWidth = R * (pass ? 0.2 : 0.2 + 4 / R);
      ctx.beginPath();
      for (const [x0, y0, cx, cy, x1, y1] of arms) {
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#5f948a';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(kx + side * R * 0.75, counterTop - R * 0.06, R * 0.32, R * 0.15, side * 0.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#c9c2b0';
    ctx.fillRect(mx - R * 0.13, my - R * 0.3, R * 0.26, R * 0.32);
    ctx.strokeRect(mx - R * 0.13, my - R * 0.3, R * 0.26, R * 0.32);
    ctx.fillStyle = '#b8e05a';   // something green and fizzy
    ctx.fillRect(mx - R * 0.11, my - R * 0.28, R * 0.22, R * 0.08);
    ctx.beginPath();
    ctx.fillStyle = '#5f948a';
    ctx.arc(mx - R * 0.15, my - R * 0.08, R * 0.12, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  function drawBar(ctx, view, state) {
    const bar = state.bar;
    if (bar.fade <= 0) return;
    const { dpr, scale } = view;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * view.offsetX, 0);
    ctx.globalAlpha = bar.fade;
    const H = view.height;
    const left = -view.offsetX / scale;
    const right = (view.cw - view.offsetX) / scale;
    const t = state.calm ? 0 : state.time;
    // On short screens the room sits higher, leaving the cards more of the floor.
    const short = view.ch < 700;
    const counterTop = H * (short ? 0.34 : 0.4);
    const floorY = H * (short ? 0.43 : 0.5);

    // Wall.
    const wall = ctx.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#262a46');
    wall.addColorStop(1, '#171a2c');
    ctx.fillStyle = wall;
    ctx.fillRect(left, 0, right - left, floorY);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = Math.floor(left / 64) * 64; x < right; x += 64) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, floorY);
    }
    ctx.moveTo(left, H * 0.05);
    ctx.lineTo(right, H * 0.05);
    ctx.stroke();

    // Porthole onto space and the burning earth.
    const px = 400;
    const py = counterTop - H * 0.2;
    ctx.fillStyle = '#05060c';
    ctx.beginPath();
    ctx.arc(px, py, 26, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 26, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#d2cfdb';
    for (let i = 0; i < 7; i++) ctx.fillRect(px - 20 + hash(i, 201) * 40, py - 20 + hash(i, 202) * 26, 1.4, 1.4);
    ctx.fillStyle = '#2b5878';
    ctx.beginPath();
    ctx.arc(px - 6, py + 46, 34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255,120,40,${0.7 + 0.2 * Math.sin(t * 3)})`;
    ctx.beginPath();
    ctx.arc(px - 6, py + 46, 34, Math.PI * 1.2, Math.PI * 1.7);
    ctx.lineTo(px - 6, py + 46);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#8d97a8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(px, py, 27, 0, TAU);
    ctx.stroke();

    // A neon glass on the wall, flickering now and then.
    const neon = state.calm || Math.sin(t * 7.3) > -0.92 ? 1 : 0.3;
    ctx.strokeStyle = `rgba(255,111,177,${0.9 * neon})`;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'rgba(255,111,177,0.8)';
    ctx.shadowBlur = 10 * scale * dpr;
    ctx.beginPath();
    ctx.moveTo(60, (counterTop - H * 0.09));
    ctx.lineTo(96, (counterTop - H * 0.09));
    ctx.lineTo(78, (counterTop - H * 0.09) + 20);
    ctx.closePath();
    ctx.moveTo(78, (counterTop - H * 0.09) + 20);
    ctx.lineTo(78, (counterTop - H * 0.09) + 34);
    ctx.moveTo(68, (counterTop - H * 0.09) + 34);
    ctx.lineTo(88, (counterTop - H * 0.09) + 34);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Shelf of bottles behind the counter.
    const shelfY = counterTop - H * 0.13;
    ctx.fillStyle = '#4a3a3a';
    ctx.fillRect(170, shelfY, right - 170, 5);
    const colours = ['#9be8d8', '#ffb45e', '#d3c1ff', '#b4e89a', '#ff8a8a', '#ffe39a'];
    for (let i = 0; i < 9; i++) {
      const bx = 182 + i * 32;
      const bh = 16 + hash(i, 203) * 14;
      ctx.fillStyle = colours[i % colours.length];
      ctx.globalAlpha = bar.fade * 0.85;
      ctx.fillRect(bx, shelfY - bh, 10, bh);
      ctx.fillRect(bx + 3, shelfY - bh - 6, 4, 6);
    }
    ctx.globalAlpha = bar.fade;

    // The lamp over the counter and its warm light.
    ctx.strokeStyle = '#555b70';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(300, 0);
    ctx.lineTo(300, H * 0.07);
    ctx.stroke();
    const cone = ctx.createLinearGradient(0, H * 0.08, 0, counterTop);
    cone.addColorStop(0, 'rgba(255,210,140,0.22)');
    cone.addColorStop(1, 'rgba(255,210,140,0.04)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(285, H * 0.08);
    ctx.lineTo(315, H * 0.08);
    ctx.lineTo(430, counterTop);
    ctx.lineTo(170, counterTop);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(286, H * 0.085);
    ctx.lineTo(314, H * 0.085);
    ctx.lineTo(306, H * 0.07);
    ctx.lineTo(294, H * 0.07);
    ctx.closePath();
    ctx.fill();

    // The keeper.
    const R = Math.min(100, H * 0.12);
    drawKeeper(ctx, 320, counterTop, R, state);

    // Counter: a worn wooden top over a metal front with neon strips.
    ctx.fillStyle = '#6b4a3a';
    ctx.fillRect(36, counterTop, right - 36, 10);
    ctx.fillStyle = 'rgba(255,230,190,0.25)';
    ctx.fillRect(36, counterTop, right - 36, 2);
    ctx.fillStyle = '#2e3348';
    ctx.fillRect(44, counterTop + 10, right - 44, floorY - counterTop - 10);
    ctx.fillStyle = `rgba(255,111,177,${0.75 * neon})`;
    ctx.fillRect(44, counterTop + 12, right - 44, 2.5);
    ctx.fillStyle = 'rgba(155,232,216,0.6)';
    ctx.fillRect(44, floorY - 5, right - 44, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = 60; x < right; x += 40) {
      ctx.beginPath();
      ctx.arc(x, counterTop + 24, 1.6, 0, TAU);
      ctx.arc(x, floorY - 14, 1.6, 0, TAU);
      ctx.fill();
    }
    // A dirty glass on the counter.
    ctx.strokeStyle = 'rgba(220,230,240,0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(150, counterTop - 14, 9, 14);

    // Floor.
    ctx.fillStyle = '#12142a';
    ctx.fillRect(left, floorY, right - left, H - floorY);
    ctx.strokeStyle = 'rgba(155,232,216,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) {
      ctx.moveTo(240 + i * 30, floorY);
      ctx.lineTo(240 + i * 140, H);
    }
    for (let k = 1; k < 6; k++) {
      const y = floorY + (H - floorY) * (k / 6) * (k / 6);
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();

    // The little astronaut: walks in to the counter, waits, walks out.
    // Standing out on the floor, a step in front of the counter: a little bigger, as it is nearer.
    const size = (H * 0.11) / 28;
    const stand = 175;
    let ax = stand;
    let walk = 0;
    let facing = 1;
    if (bar.phase === 'enter') {
      const k = clamp(bar.t / bar.entry, 0, 1);
      ax = lerp(-40, stand, 1 - Math.pow(1 - k, 2));
      walk = k < 1 ? bar.t * 11 : 0;
    } else if (bar.phase === 'leave') {
      const k = clamp(1 - bar.leaveT / 1.1, 0, 1);
      ax = lerp(stand, -40, k * k);
      walk = k > 0.15 ? bar.leaveT * 11 : 0;
      facing = k > 0.15 ? -1 : 1;
    }
    // Feet planted on the floor, with a soft shadow under them.
    const feet = floorY + H * 0.07;
    ctx.fillStyle = 'rgba(4,4,12,0.55)';
    ctx.beginPath();
    ctx.ellipse(ax, feet + size * 0.6, size * 9, size * 2.2, 0, 0, TAU);
    ctx.fill();
    drawAstronautUpright(ctx, ax, feet, size, walk, facing);
    ctx.globalAlpha = 1;
  }

  // Dotted line showing where the seed would fly if released now.
  // Long for a beginner, short once the player has the hang of it.
  function drawGuide(ctx, state) {
    const aim = state.aim;
    if (state.mode !== 'playing' || !aim) return;
    const ship = state.ship;
    // A drifting target: a faint ring where it will be when the seed arrives.
    if (aim.world && aim.world.swayAmp) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(255,244,214,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(aim.x, aim.world.y, aim.world.orbitR, 0, TAU);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,244,214,0.7)';
      ctx.beginPath();
      ctx.arc(aim.x, aim.world.y + aim.world.orbitR + 10, 3.5, 0, TAU);
      ctx.fill();
    }
    const length = lerp(300, 80, clamp(state.score / 12, 0, 1));
    for (let d = 18; d < length; d += 15) {
      const fade = (1 - d / length) * 0.8;
      const gx = ship.x + aim.tx * d;
      const gy = ship.y + aim.ty * d;
      ctx.globalAlpha = fade * 0.45;
      ctx.fillStyle = '#1c0f30';
      ctx.beginPath();
      ctx.arc(gx, gy, 3.1, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#fff4d6';
      ctx.beginPath();
      ctx.arc(gx, gy, 1.9, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The leap trail: a glowing ribbon that tapers to nothing behind the astronaut.
  // A wide warm glow added on top of the scene, then a thin bright core.
  function drawTrail(ctx, state) {
    const trail = state.ship.trail;
    if (trail.length < 2) return;
    const tint = state.anchor && state.anchor.palette ? rgbOf(state.anchor.palette.petal) : '255,241,168';
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = `rgba(255,176,46,${k * k * 0.22})`;
      ctx.lineWidth = 2 + k * 14;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.strokeStyle = `rgba(${k > 0.55 ? '255,241,168' : tint},${k * k * 0.85})`;
      ctx.lineWidth = 0.6 + k * 5;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
  }

  // Limb points for each pose, in the astronaut's own frame: x along the way it
  // faces (the helmet), y towards its belly; -y is the back with the backpack.
  // [back leg knee, foot, front leg knee, foot, back hand, front hand]
  const POSE = {
    fly: [[-9, -1.6], [-13.5, -2.4], [-9, 2.2], [-13, 3.4], [3, -7], [3.5, 6.5]],
    crouch: [[-3.5, 5], [-9, 3.2], [-2.5, 6.6], [-8, 5.6], [2, -6], [0.5, 7.2]],
    stretch: [[-10.5, -0.8], [-16.5, -1.2], [-10.5, 1.2], [-16.5, 1.8], [11, -2.6], [11.5, 2.2]],
    tuck: [[0.5, 4.4], [-5, 2.6], [1.5, 6], [-4, 5.2], [2.5, 7.4], [4, 5.6]],
  };
  const LIMBS = POSE.fly.map(() => [0, 0]);
  const SUIT = '#f4f2ee';
  const SUIT_ORANGE = '#ff9a3d';
  const INK = 'rgba(18,10,30,0.95)';

  function blendPose(weights) {
    for (let i = 0; i < LIMBS.length; i++) {
      let x = 0;
      let y = 0;
      let total = 0;
      for (const [name, w] of weights) {
        if (w <= 0) continue;
        x += POSE[name][i][0] * w;
        y += POSE[name][i][1] * w;
        total += w;
      }
      LIMBS[i][0] = x / total;
      LIMBS[i][1] = y / total;
    }
  }

  function drawShip(ctx, state) {
    const ship = state.ship;
    drawTrail(ctx, state);
    if (!ship.alive) return;

    const glow = ctx.createRadialGradient(ship.x, ship.y, 2, ship.x, ship.y, 34);
    glow.addColorStop(0, 'rgba(255,241,168,0.55)');
    glow.addColorStop(1, 'rgba(255,241,168,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 34, 0, TAU);
    ctx.fill();

    // Steering jets: a flame out of the side away from the turn, bigger with each
    // thruster level, so even level 1 can be seen working.
    if (state.steer && !ship.world && state.mode === 'playing') {
      const level = state.up.thrust;
      const len = (10 + level * 7) * (state.calm ? 1 : 0.85 + 0.15 * Math.sin(state.time * 50));
      const side = -state.steer;
      const fx = ship.x + side * 13;
      ctx.fillStyle = level ? 'rgba(255,176,46,0.9)' : 'rgba(255,241,168,0.6)';
      ctx.beginPath();
      ctx.moveTo(fx, ship.y - 3 - level * 0.6);
      ctx.lineTo(fx + side * len, ship.y);
      ctx.lineTo(fx, ship.y + 3 + level * 0.6);
      ctx.fill();
      if (level) {
        ctx.fillStyle = '#fff1a8';
        ctx.beginPath();
        ctx.moveTo(fx, ship.y - 1.5);
        ctx.lineTo(fx + side * len * 0.55, ship.y);
        ctx.lineTo(fx, ship.y + 1.5);
        ctx.fill();
      }
    }

    // The astronaut faces where it is going: along its flight, or along its orbit.
    let heading;
    if (ship.world) heading = ship.angle + (Math.PI / 2) * ship.dir;
    else heading = ship.heading || Math.atan2(ship.vy, ship.vx);

    // Pose: crouched ready on a world, stretched out right after a leap, tucked
    // while steering, squashed on landing, flailing when the fire is close.
    const since = state.time - ship.leftAt;
    const stretch = ship.world ? 0 : clamp(1 - since / 0.4, 0, 1);
    const crouch = ship.world ? 1 : 0;
    const tuck = ship.world ? 0 : ship.tuck * (1 - stretch);
    blendPose([['fly', Math.max(0.001, 1 - crouch - stretch - tuck)], ['crouch', crouch], ['stretch', stretch], ['tuck', tuck]]);
    const fireGap = state.fireY - ship.y;
    const flail = state.mode === 'playing' && !state.calm ? clamp((170 - fireGap) / 90, 0, 1) : 0;
    if (flail > 0) {
      for (const [i, sign, ph] of [[4, -1, 0], [5, 1, 2.1]]) {
        const a = 1.1 + Math.sin(state.time * 19 + ph) * 0.9;
        LIMBS[i][0] = lerp(LIMBS[i][0], 1 + Math.cos(a) * 7, flail);
        LIMBS[i][1] = lerp(LIMBS[i][1], sign * (2.5 + Math.sin(a) * 6), flail);
      }
    }
    const wobble = state.calm || ship.world ? 0 : Math.sin(state.time * 22) * 0.18 * (1 - stretch);

    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(heading);
    // Drawn half again as big as before (the catch size is unchanged).
    const sq = ship.squash * ship.squash;
    ctx.scale(1.875 * (1 - 0.3 * sq + 0.12 * stretch), 1.875 * (1 + 0.28 * sq - 0.06 * stretch));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const kick = wobble * 6;
    const L = LIMBS;
    const limbs = () => {
      ctx.beginPath();
      ctx.moveTo(-5, -2);
      ctx.lineTo(L[0][0], L[0][1]);
      ctx.lineTo(L[1][0], L[1][1] + kick * 0.3);
      ctx.moveTo(-5, 2);
      ctx.lineTo(L[2][0], L[2][1]);
      ctx.lineTo(L[3][0], L[3][1] - kick * 0.3);
      ctx.moveTo(0.5, -3);
      ctx.lineTo(L[4][0], L[4][1]);
      ctx.moveTo(0.5, 3);
      ctx.lineTo(L[5][0], L[5][1]);
    };
    // Thick dark outline round everything first, then the suit on top.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.6;
    limbs();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-8, -8.4, 9.5, 5.2, 1.4) : ctx.rect(-8, -8.4, 9.5, 5.2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-2, 0, 7.1, 5.7, 0, 0, TAU);
    ctx.arc(5, 0, 6.3, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = SUIT;
    ctx.lineWidth = 3.2;
    limbs();
    ctx.stroke();
    // Boots and gloves in orange.
    ctx.fillStyle = SUIT_ORANGE;
    for (const i of [1, 3, 4, 5]) {
      ctx.beginPath();
      ctx.arc(L[i][0], L[i][1] + (i === 1 ? kick * 0.3 : i === 3 ? -kick * 0.3 : 0), 1.7, 0, TAU);
      ctx.fill();
    }
    // Backpack with its jet nozzle.
    ctx.fillStyle = '#c3cad6';
    ctx.fillRect(-7, -7.6, 7.5, 3.6);
    ctx.fillStyle = '#6f7888';
    ctx.fillRect(-8.6, -6.9, 1.8, 2.2);
    // Body with an orange stripe.
    ctx.fillStyle = SUIT;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 6, 4.6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = SUIT_ORANGE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-1, -3.8);
    ctx.lineTo(-1, 3.8);
    ctx.stroke();
    // Helmet and visor.
    ctx.fillStyle = '#fbfaf7';
    ctx.beginPath();
    ctx.arc(5, 0, 5.2, 0, TAU);
    ctx.fill();
    const visor = ctx.createLinearGradient(5, -3.4, 8.5, 3.4);
    visor.addColorStop(0, '#ffd27a');
    visor.addColorStop(1, '#2f6f8f');
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(6.6, 0.3, 2.9, 3.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(7.4, -1.5, 0.9, 0, TAU);
    ctx.fill();
    // Warm rim light on the side facing the fire below.
    const rim = Math.atan2(Math.cos(heading), Math.sin(heading));
    const heat = 0.55 + 0.45 * clamp(1 - fireGap / 400, 0, 1);
    ctx.strokeStyle = `rgba(255,154,61,${heat})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(5, 0, 4.6, rim - 0.9, rim + 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-2, 0, 5.4, 4, 0, rim - 0.8, rim + 0.8);
    ctx.stroke();
    ctx.restore();
  }

  // Floating words: "Perfect" and its combo, the crumbling warning.
  function drawPops(ctx, state) {
    if (!state.pops.length) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const p of state.pops) {
      const k = p.life / p.max;
      const grow = easeOutBack(clamp((1 - k) / 0.25, 0, 1));
      ctx.globalAlpha = clamp(k / 0.3, 0, 1);
      ctx.font = `700 ${Math.round((p.big ? 24 : 20) * (0.6 + 0.4 * grow))}px system-ui, sans-serif`;
      ctx.strokeStyle = 'rgba(18,10,30,0.9)';
      ctx.lineWidth = 5;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawRings(ctx, rings) {
    for (const ring of rings) {
      const k = 1 - ring.life / ring.max;
      const radius = lerp(ring.from, ring.to, easeOutCubic(k));
      ctx.globalAlpha = (1 - k) * ring.alpha;
      ctx.strokeStyle = ring.colour;
      ctx.lineWidth = ring.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(ctx, particles) {
    for (const p of particles) {
      const k = p.life / p.max;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.colour;
      if (p.kind === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.75, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'puff') {
        // A soft jet puff that swells and fades.
        ctx.globalAlpha = k * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (1 - k) * 1.8), 0, TAU);
        ctx.fill();
      } else if (p.kind === 'streak' || p.kind === 'shard') {
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const reach = p.kind === 'shard' ? p.size * 2.2 : Math.min(18, speed * 0.05) + p.size;
        ctx.strokeStyle = p.colour;
        ctx.lineWidth = p.kind === 'shard' ? p.size * 0.8 : p.size * 0.7;
        ctx.lineCap = p.kind === 'shard' ? 'butt' : 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - (p.vx / speed) * reach, p.y - (p.vy / speed) * reach);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
  }

  // ---------- fire sprites, drawn once and reused every frame ----------
  // A flame tongue in FIRE_FRAMES poses of one curl: red-orange outside, amber, then
  // a white-yellow core. Drawing them as images keeps the fire cheap on phones.
  const FIRE_FRAMES = 8;
  const FIRE_W = 96;     // two pixels per unit, so the tongues stay sharp on phones
  const FIRE_H = 224;
  let fireSheet = null;
  let smokeSprite = null;

  function tonguePath(c, w, h, bend, curl) {
    // Base centred at (0, 0), tip at (bend, -h), the tip curling over to one side.
    c.beginPath();
    c.moveTo(-w, 0);
    c.bezierCurveTo(-w * 1.05, -h * 0.35, -w * 0.3 + bend * 0.4, -h * 0.6, bend + curl, -h);
    c.bezierCurveTo(bend * 0.7 + w * 0.5, -h * 0.65, w * 1.1, -h * 0.3, w, 0);
    c.quadraticCurveTo(0, h * 0.08, -w, 0);
  }

  function buildFire() {
    fireSheet = document.createElement('canvas');
    fireSheet.width = FIRE_W * FIRE_FRAMES;
    fireSheet.height = FIRE_H * 2;   // second row: the same tongues mirrored
    const c = fireSheet.getContext('2d');
    for (let f = 0; f < FIRE_FRAMES * 2; f++) {
      const ph = ((f % FIRE_FRAMES) / FIRE_FRAMES) * TAU;
      const row = f >= FIRE_FRAMES ? 1 : 0;
      c.save();
      c.translate(FIRE_W * (f % FIRE_FRAMES) + FIRE_W / 2, FIRE_H * (row + 1) - 8);
      c.scale(row ? -2 : 2, 2);
      const bend = Math.sin(ph) * 7;
      const curl = Math.sin(ph + 1.2) * 6;
      c.shadowColor = 'rgba(255,90,31,0.8)';
      c.shadowBlur = 6;
      c.fillStyle = '#ff5a1f';
      tonguePath(c, 15, 100, bend, curl);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#ffb02e';
      tonguePath(c, 10, 70, bend * 0.8, curl * 0.7);
      c.fill();
      c.fillStyle = '#fff1a8';
      tonguePath(c, 5.5, 40, bend * 0.5, curl * 0.4);
      c.fill();
      c.restore();
    }
    smokeSprite = document.createElement('canvas');
    smokeSprite.width = smokeSprite.height = 64;
    const sc = smokeSprite.getContext('2d');
    const g = sc.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(70,56,62,0.9)');
    g.addColorStop(1, 'rgba(70,56,62,0)');
    sc.fillStyle = g;
    sc.fillRect(0, 0, 64, 64);
  }

  // One tongue: base centre (x, base), width w and height h in the current space.
  function tongue(ctx, x, base, w, h, frame, flip) {
    const sx = (((frame % FIRE_FRAMES) + FIRE_FRAMES) % FIRE_FRAMES) * FIRE_W;
    const dw = w * 2 * (FIRE_W / 32);
    ctx.drawImage(fireSheet, sx, flip ? FIRE_H : 0, FIRE_W, FIRE_H, x - dw / 2, base - h * 1.04, dw, h * 1.08);
  }

  // The fire climbing after the astronaut, in world space, in three layers:
  // a soft glow ahead of it, curling tongues with a white-yellow core along its
  // edge, and embers and thin smoke rising off it. Under the edge: coals going
  // down into black ash. The smoke stays thin and low, so it never hides the
  // astronaut or a world.
  function drawFire(ctx, view, state) {
    const left = -view.offsetX / view.scale - 10;
    const right = (view.cw - view.offsetX) / view.scale + 10;
    const bottom = state.camY + view.height + 30;
    const top = state.fireY;
    if (top - 160 > bottom) return;
    if (!fireSheet) buildFire();

    const t = state.calm ? state.time * 0.25 : state.time;
    const doused = state.fireFlash;   // a sun mote just beat it back: lower, smokier
    const edge = (x) => top + Math.sin(x * 0.029 + t * 1.6) * 4 + Math.sin(x * 0.011 - t * 0.8) * 7;

    // Layer 1: the glow ahead of the edge.
    const heat = ctx.createLinearGradient(0, top - 160, 0, top);
    heat.addColorStop(0, 'rgba(255,90,31,0)');
    heat.addColorStop(1, `rgba(255,90,31,${0.36 * (1 - doused * 0.6)})`);
    ctx.fillStyle = heat;
    ctx.fillRect(left, top - 160, right - left, 170);

    // The coals.
    ctx.beginPath();
    ctx.moveTo(left, edge(left));
    for (let x = left + 16; x < right; x += 16) ctx.lineTo(x, edge(x));
    ctx.lineTo(right, edge(right));
    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();
    const coals = ctx.createLinearGradient(0, top - 6, 0, top + 300);
    coals.addColorStop(0, 'rgba(255,176,46,0.7)');
    coals.addColorStop(0.08, 'rgba(255,90,31,0.75)');
    coals.addColorStop(0.4, 'rgba(96,24,16,0.92)');
    coals.addColorStop(1, 'rgba(22,8,8,0.98)');
    ctx.fillStyle = coals;
    ctx.fill();

    // Layer 2: tongues, a back row (smaller, dimmer) and a front row.
    const tall = 1 - doused * 0.55;
    for (let row = 0; row < 2; row++) {
      const step = row ? 17 : 23;
      ctx.globalAlpha = row ? 1 : 0.7;
      const first = Math.floor(left / step);
      for (let i = first; i * step < right + step; i++) {
        const cx = i * step + hash(i, 81 + row) * 8;
        const lick = 0.65 + 0.35 * Math.sin(t * (5 + hash(i, 84 + row) * 4) + hash(i, 85) * TAU);
        const h = (row ? 26 + hash(i, 86) * 30 : 40 + hash(i, 87) * 34) * lick * tall;
        const frame = Math.floor(t * (9 + hash(i, 88) * 5) + hash(i, 89) * FIRE_FRAMES);
        tongue(ctx, cx, edge(cx) + (row ? 8 : 4), row ? 9 : 11, h, frame, hash(i, 90 + row) < 0.5);
      }
    }
    ctx.globalAlpha = 1;

    // Layer 3: thin smoke, thicker for a moment when a sun mote pushes it back...
    const width = right - left;
    if (!state.calm) {
      for (let i = 0; i < 5; i++) {
        const life = mod(t / (3 + hash(i, 91) * 2) + hash(i, 92), 1);
        const sx = left + mod(hash(i, 93) * width + Math.sin(t * 0.6 + i) * 20, width);
        const sy = top - 20 - life * 110;
        const r = 18 + life * 34;
        ctx.globalAlpha = Math.sin(life * Math.PI) * (0.16 + 0.4 * doused);
        ctx.drawImage(smokeSprite, sx - r, sy - r, r * 2, r * 2);
      }
    }
    // ... and embers rising off it.
    for (let i = 0; i < 26; i++) {
      const life = mod(t / (1.4 + hash(i, 87) * 1.4) + hash(i, 88), 1);
      const ex = left + mod(hash(i, 89) * width + Math.sin(t * 1.7 + i) * 12, width);
      const ey = top - 6 - life * (70 + hash(i, 90) * 110);
      ctx.globalAlpha = (1 - life) * 0.95;
      ctx.fillStyle = i % 3 ? '#ffb02e' : '#fff1a8';
      ctx.fillRect(ex - 1.3, ey - 1.3, 2.6, 2.6);
    }
    ctx.globalAlpha = 1;
  }

  // 0 when the fire is far below the view, 1 when it is at the bottom edge.
  function fireNear(view, state) {
    return clamp(1 - (state.fireY - (state.camY + view.height)) / 300, 0, 1);
  }

  // A little fire always licks at the bottom edge of the screen, so the threat is
  // never out of sight; it grows and glows as the real fire closes in, and pulses
  // when it is about to arrive. It stays low, well clear of the seed's orbit.
  function drawFireNear(ctx, view, state) {
    const near = fireNear(view, state);
    const { cw, ch, scale } = view;
    const t = state.calm ? state.time * 0.25 : state.time;
    const pulse = state.calm || near < 0.75 ? 1 : 0.8 + 0.2 * Math.sin(state.time * 8);
    const h = (40 + 150 * near) * scale;
    const glow = ctx.createLinearGradient(0, ch, 0, ch - h);
    glow.addColorStop(0, `rgba(255,96,36,${(0.22 + 0.4 * near) * pulse})`);
    glow.addColorStop(0.45, `rgba(214,62,30,${(0.06 + 0.14 * near) * pulse})`);
    glow.addColorStop(1, 'rgba(214,62,30,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, ch - h, cw, h);

    // Plain paths here, not the sprites: this strip is on screen all the time,
    // and three filled paths cost less than a row of scaled images.
    const tall = (10 + 42 * near) * scale * (1 - state.fireFlash * 0.4);
    for (let layer = 0; layer < 3; layer++) {
      const step = (20 - layer * 3) * scale;
      const shrink = 1 - layer * 0.3;
      ctx.fillStyle = FLAME[layer];
      ctx.beginPath();
      for (let i = 0; i * step < cw + step; i++) {
        const cx = i * step + hash(i, 91 + layer) * step * 0.5;
        const w = step * 0.6;
        const lick = 0.55 + 0.45 * Math.sin(t * (7 + hash(i, 94) * 4) + hash(i, 95) * TAU);
        const hh = tall * shrink * lick * (0.6 + hash(i, 96 + layer) * 0.6);
        const lean = Math.sin(t * 3 + i * 0.9) * w * 0.4;
        ctx.moveTo(cx - w, ch);
        ctx.quadraticCurveTo(cx - w * 0.25, ch - hh * 0.55, cx + lean, ch - hh);
        ctx.quadraticCurveTo(cx + w * 0.25, ch - hh * 0.55, cx + w, ch);
      }
      ctx.fill();
    }
  }

  // While steering in flight, a small chevron on that side of the seed.
  function drawSteer(ctx, state) {
    const ship = state.ship;
    if (!state.steer || ship.world || !ship.alive || state.mode !== 'playing') return;
    const d = state.steer;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Two chevrons on the side it is being pushed to, dark edge under cream.
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#fff4d6' : 'rgba(20,10,36,0.6)';
      ctx.lineWidth = pass ? 2.6 : 5.5;
      ctx.beginPath();
      for (let n = 0; n < 2; n++) {
        const x = ship.x + d * (17 + n * 8);
        ctx.moveTo(x, ship.y - 9);
        ctx.lineTo(x + d * 7, ship.y);
        ctx.lineTo(x, ship.y + 9);
      }
      ctx.stroke();
    }
  }

  // Before the first jump, the first bud is marked so it is clear where to go.
  function drawFirstTarget(ctx, state) {
    if (state.hops > 0 || state.mode === 'dead') return;
    const first = state.worlds.find((w) => w.index === 1);
    if (!first) return;
    const beat = state.calm ? 0.6 : 0.5 + 0.5 * Math.sin(state.time * 4);
    ctx.save();
    ctx.lineWidth = 3 + beat * 2;
    ctx.strokeStyle = `rgba(255,236,170,${0.35 + beat * 0.45})`;
    ctx.beginPath();
    ctx.arc(first.x, first.y, first.orbitR + 4 + beat * 6, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Every 25 worlds: a glow from the new bloom that washes over the view.
  function drawMilestone(ctx, state) {
    const m = state.milestone;
    if (m <= 0 || !state.milestoneAt) return;
    const { x, y, palette } = state.milestoneAt;
    const k = state.calm ? m * 0.6 : m;
    const reach = state.calm ? 420 : lerp(700, 260, m);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, `rgba(${rgbOf(palette.light)},${0.45 * k})`);
    glow.addColorStop(1, `rgba(${rgbOf(palette.light)},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  }

  // On wide screens the playfield is a centred column; the sides fade to dark
  // so it is clear where the seed is lost.
  function drawCurtains(ctx, view) {
    if (view.offsetX < 1) return;
    const fade = Math.min(view.offsetX, 150);
    const dark = 'rgba(12,8,26,0.62)';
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
    // Dark behind the title, intro and game-over text, so worlds behind never fight it.
    const shade = ctx.createLinearGradient(0, 0, 0, view.ch * 0.72);
    shade.addColorStop(0, `rgba(14,8,26,${0.88 * state.scrim})`);
    shade.addColorStop(0.6, `rgba(14,8,26,${0.62 * state.scrim})`);
    shade.addColorStop(1, 'rgba(14,8,26,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, view.cw, view.ch * 0.72);
  }

  // Keeps the score readable on the bright skies higher up.
  function drawTopShade(ctx, view, look) {
    if (look.sky.warm < 0.15) return;
    const h = Math.min(view.ch * 0.22, 200);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, `rgba(20,10,30,${0.45 * look.sky.warm})`);
    shade.addColorStop(1, 'rgba(20,10,30,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, view.cw, h);
  }

  function draw(ctx, view, state) {
    const { dpr, scale } = view;
    const height = -state.camY;
    const look = {
      height,
      sky: skyAt(height),
      fireScreen: (state.burnY - state.camY) * scale,
      near: fireNear(view, state),
    };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(ctx, view, state, look);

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
    // The ring the aim would reach lights up while the player learns: fully up
    // to world 10, then fading out over the next five.
    const coaching = state.mode === 'playing' ? clamp(1 - (state.score - 10) / 5, 0, 1) : 0;
    // The next world to wake always stands out a little more than the rest.
    let next = null;
    for (const w of state.worlds) {
      if (!w.bloomed && !w.gone && state.anchor && w.y < state.anchor.y) {
        next = w;
        break;
      }
    }

    drawGround(ctx, state, view);
    drawStem(ctx, state, view);
    for (const world of state.worlds) {
      if (world.y < top || world.y > bottom || world.gone) continue;
      let hint = state.aim && state.aim.world === world ? coaching : 0;
      if (world === next && state.mode === 'playing') hint = Math.max(hint, 0.35);
      if (world.crumble) drawCrumbling(ctx, world, state, hint, look);
      else drawWorld(ctx, world, state, hint, look);
    }
    for (const mote of state.motes) {
      if (mote.taken || mote.y < top || mote.y > bottom) continue;
      drawMote(ctx, mote, state);
    }
    drawFirstTarget(ctx, state);
    drawMilestone(ctx, state);
    drawRings(ctx, state.rings);
    // The fire goes under the guide and the seed, so it never hides them.
    drawFire(ctx, view, state);
    drawWisps(ctx, state, top, bottom);
    drawGuide(ctx, state);
    drawBeam(ctx, state);
    // In the beam the astronaut flickers, coming apart and back together.
    if (state.beam && !state.calm) ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 22));
    drawShip(ctx, state);
    ctx.globalAlpha = 1;
    drawPowers(ctx, state);
    drawSteer(ctx, state);
    drawParticles(ctx, state.particles);
    drawPops(ctx, state);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawDeathBelow(ctx, view, look);
    drawFireNear(ctx, view, state);
    drawCurtains(ctx, view);
    drawTopShade(ctx, view, look);
    drawScrim(ctx, view, state);
    drawBar(ctx, view, state);
  }

  return { draw };
})();
