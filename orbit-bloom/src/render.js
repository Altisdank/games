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
  ];
  const stars = [];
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
  // Device pixels per playfield unit in the frame being drawn (for scaled sprites).
  let devNow = 1;
  // Playfield units per pixel of astro_flight.webp (frames are 128 px).
  const FLIGHT_UNIT = 0.93;   // drawn big for readability; the catch size is unchanged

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

  // A tall picture repeated down the screen, full width, moved by `offset` pixels.
  function tileDown(ctx, id, src, cw, ch, offset, dev) {
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    const th = cw * (sh / sw);
    for (let y = mod(offset, th) - th; y < ch; y += th) Art.drawCanvas(ctx, id, src, 0, y, cw, th, dev);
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
    const climbed = look.height;
    const colLeft = view.offsetX;
    const colW = CFG.viewWidth * scale;
    col.left = colLeft;
    col.width = colW;
    // The soft backdrop (colour bands, nebula, the dying sun, clouds) is drawn into a
    // small canvas and stretched over the screen in one go: it is all blur anyway,
    // and filling the whole screen several times a frame is what costs most on
    // phones without a fast graphics chip. Stars and everything sharp go on top.
    const k = Math.max(2, cw / 320);
    const lw = Math.ceil(cw / k);
    const lh = Math.ceil(ch / k);
    if (!lowSky || lowSky.width !== lw || lowSky.height !== lh) {
      lowSky = document.createElement('canvas');
      lowSky.width = lw;
      lowSky.height = lh;
    }
    const lc = lowSky.getContext('2d');
    lc.setTransform(lw / cw, 0, 0, lh / ch, 0, 0);
    drawBackdrop(lc, view, look, lw / cw);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lowSky, 0, 0, cw, ch);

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

  // The backdrop of the sky, in screen units (see drawSky); dev = pixels per unit.
  let lowSky = null;
  function drawBackdrop(ctx, view, look, dev) {
    const { cw, ch, scale } = view;
    const sky = look.sky;
    const fill = ctx.createLinearGradient(0, 0, 0, ch);
    fill.addColorStop(0, css(sky.top, 1));
    fill.addColorStop(0.55, css(sky.mid, 1));
    fill.addColorStop(1, css(sky.low, 1));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, cw, ch);

    const climbed = look.height;
    // A slow nebula behind everything, screened over the band's colours.
    {
      const art = Art.image('sky_nebula');
      const src = art || Paint.nebula();
      // 'lighter' (adding light) is the cheapest blend; the nebula is dark, so it only lifts.
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = art ? 0.75 : 0.85;
      tileDown(ctx, art ? 'art:sky_nebula' : 'paint:nebula', src, cw, ch, climbed * scale * 0.03, dev);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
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

  }

  // Big sleeping worlds far away. Flat and dim, with no ring, so they never read as a target.
  function drawFarWorlds(ctx, view, look, colLeft, colW) {
    const par = 0.07;
    const far = Art.image('sky_far');
    if (far) {
      ctx.globalAlpha = 0.85;
      tileDown(ctx, 'art:sky_far', far, view.cw, view.ch, look.height * view.scale * par, view.dpr);
      ctx.globalAlpha = 1;
      return;
    }
    const cell = 640;
    const offset = look.height * par;
    const reach = (view.ch * 0.5 + 200) / view.scale;
    const tint = css(look.sky.mid, 0.4);
    for (let k = Math.floor((offset - reach) / cell); k <= Math.floor((offset + reach) / cell); k++) {
      if (hash(k, 1) < 0.25) continue;
      const ly = k * cell + hash(k, 2) * cell * 0.8;
      const y = layerY(view, offset, ly);
      const r = (26 + hash(k, 3) * 48) * view.scale;
      const ringed = hash(k, 6) < 0.45;
      // Kept whole on the screen, ring and all: nothing far away is cut by the edge.
      const room = r * (ringed ? 1.8 : 1.1);
      let x = colLeft + (hash(k, 4) < 0.5 ? hash(k, 5) * 0.25 : 0.75 + hash(k, 5) * 0.25) * colW;
      x = clamp(x, room, Math.max(room, view.cw - room));
      if (y < -r * 2 || y > view.ch + r * 2) continue;
      const tilt = -0.3 + hash(k, 7) * 0.6;
      ctx.globalAlpha = 0.55 * sideFade(x);
      if (ringed) {
        // The back half of the ring, behind the planet.
        ctx.strokeStyle = css(mix(look.sky.haze, [220, 210, 240], 0.3), 0.22);
        ctx.lineWidth = Math.max(1.5, r * 0.09);
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.7, r * 0.34, tilt, Math.PI, TAU);
        ctx.stroke();
      }
      ctx.drawImage(Paint.planet(Math.floor(hash(k, 8) * 4)), x - r, y - r, r * 2, r * 2);
      // Haze of the band's own colour, so far planets sit back in the sky.
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (ringed) {
        ctx.strokeStyle = css(mix(look.sky.haze, [230, 220, 250], 0.4), 0.3);
        ctx.lineWidth = Math.max(1.5, r * 0.09);
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.7, r * 0.34, tilt, 0, Math.PI);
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
    let width = (13 + hash(k, 16) * 8) * s;
    // Soft and close to the sky's own colour: dark thin lines read as cracks in the screen.
    ctx.strokeStyle = css(mix(look.sky.mid, look.sky.top, 0.6), 0.5 * sideFade(x + dir * 100 * s));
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
      width *= 0.86;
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

    // The earth itself: the rendered horizon if there is one, else the one painted
    // in code (oceans, land, cloud, burn scars, air), drawn once and reused.
    const dev = view.dpr * view.scale;
    const art = Art.image('earth_horizon');
    if (art) {
      // 1440 x 512 at two pixels a unit; wider screens get it stretched to their width.
      const visible = view.cw / view.scale + 40;
      const w = Math.max(720, visible);
      const h = w * (art.naturalHeight / art.naturalWidth);
      Art.drawCanvas(ctx, 'art:earth_horizon', art, x - w / 2, top - 60 * (w / 720), w, h, dev);
    } else {
      const E = Paint.EARTH;
      Art.drawCanvas(ctx, 'paint:earth', Paint.earth(GROUND, LANDS, BURNS), E.left, top - E.above, E.width, E.above + E.depth, dev);
      // The wildfires on the land.
      for (let i = 0; i < BURNS.length; i++) {
        const b = BURNS[i];
        const by = arcTop(b.x) + b.d;
        drawTongues(ctx, b.x, by + 1, 4, 9, 13 + hash(i, 44) * 10, t + i * 1.7, i);
      }
    }
    // A slow pulse of firelight over the land.
    const pulse = state.calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.3);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,96,36,${0.04 + 0.04 * pulse})`;
    ctx.beginPath();
    ctx.arc(x, cy, radius, Math.PI * 1.2, Math.PI * 1.8);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Smoke going up from the code-drawn fires. The rendered horizon has its own
    // burns and plumes (in places BURNS does not know), so it gets none.
    for (let i = 0; i < (art ? 0 : BURNS.length); i++) {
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
    // The orbit ring: a dashed, moving ring only on the world to aim for; the
    // others keep a faint solid line, so the screen is not full of dashes.
    const warm = look.sky.warm;
    ctx.save();
    if (hint > 0.05) {
      ctx.lineWidth = 3.4 + hint * 2;
      ctx.strokeStyle = `rgba(20,10,36,${0.16 + warm * 0.18 + hint * 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, world.orbitR, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([2.5, 8]);
      ctx.lineDashOffset = -state.time * 6 * world.spin;
      ctx.lineWidth = 1.5 + hint * 1.4;
      ctx.strokeStyle = `rgba(255,244,214,${Math.min(1, 0.3 + warm * 0.3 + hint * 0.55)})`;
    } else {
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgba(255,244,214,${0.16 + warm * 0.14})`;
    }
    ctx.beginPath();
    ctx.arc(x, y, world.orbitR, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (world.station) {
      drawStation(ctx, world, state, burn, look);
      return;
    }

    // The surface turns with the world; the light over it does not.
    const turn = state.calm ? 0 : state.time * 0.25 * world.spin;
    const cell = (worldCell(palette) % 4) + 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();

    // A sleeping world is a closed stone bud, plates folded shut, light in the seams.
    if (world.bloom < 1) drawSurface(ctx, `bud${cell}`, Paint.bud(palette), `paint:bud-${palette.name}`, x, y, r, turn, look.dev);

    // Then the bloom, opening from where the seed touched down with a petal-shaped edge.
    if (bloom > 0) {
      ctx.save();
      const edge = bloom * r * 2.2;
      if (world.bloom < 1) {
        bloomEdge(ctx, world, edge);
        ctx.clip();
      }
      drawSurface(ctx, `bloom${cell}`, Paint.bloom(palette), `paint:bloom-${palette.name}`, x, y, r, turn, look.dev);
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

    // The fixed light: lit upper left, night side lower right, warm rim below.
    drawSurface(ctx, 'shade', Paint.shade(), 'paint:shade', x, y, r, 0, look.dev);
    // The rendered soft limb glow, if worlds.webp has one.
    const rimArt = Art.frame('worlds', 'rim');
    if (rimArt) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 0.6;
      Art.draw(ctx, 'worlds', 'rim', x, y, (2 * r) / rimArt.w, look.dev);
      ctx.globalAlpha /= 0.6;
      ctx.globalCompositeOperation = 'source-over';
    }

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

    // Firelight from below, stronger as the fire gets closer to this world.
    const glowUp = clamp(1 - (state.fireY - y) / 520, 0, 1);
    if (glowUp > 0.02 && burn < 1) {
      ctx.strokeStyle = `rgba(255,122,46,${0.5 * glowUp})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r - 1, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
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

  // Which of the four world cells a palette uses.
  const PALETTE_CELL = { moss: 0, coral: 1, marigold: 2, lilac: 3, lagoon: 0 };
  function worldCell(palette) {
    return PALETTE_CELL[palette.name] || 0;
  }

  // One round world picture (from worlds.webp, else the painted one) over the
  // world's disc, turned by `angle`.
  function drawSurface(ctx, key, painted, id, x, y, r, angle, dev) {
    const fr = Art.frame('worlds', key);
    if (angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      x = 0;
      y = 0;
    }
    if (!fr || !Art.draw(ctx, 'worlds', key, x, y, (2 * r) / fr.w, dev)) {
      Art.drawCanvas(ctx, id, painted, x - r, y - r, r * 2, r * 2, dev);
    }
    if (angle) ctx.restore();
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
    const stage = going ? 1 + Math.min(2, Math.floor((1 - left) * 3)) : 1;
    const crackArt = Art.frame('worlds', `crack${stage}`);
    if (crackArt) {
      Art.draw(ctx, 'worlds', `crack${stage}`, x, y, (2 * r) / crackArt.w, look.dev);
      if (going) {
        // The cracks glow hotter as the time runs out.
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.3 + 0.5 * (1 - left);
        Art.draw(ctx, 'worlds', `crack${stage}`, x, y, (2 * r) / crackArt.w, look.dev);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    for (let pass = 0; pass < (crackArt ? 0 : 2); pass++) {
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
    // Petals stay dimmer than the astronaut, so they never pull the eye from it.
    const dim = ctx.globalAlpha;
    ctx.globalAlpha = dim * 0.62;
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
    ctx.globalAlpha = dim;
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

  // The bar station, an original design: a round hub under a glowing glass dome,
  // two solar wings, a docking ring underneath. It sways a little; nav lights
  // blink, the dome lights up once docked, the docking ring glows in the beam.
  function drawStation(ctx, world, state, burn, look) {
    const { x, y, radius: r } = world;
    const t = state.calm ? 0 : state.time;
    const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.2);
    glow.addColorStop(0, `rgba(150,230,220,${0.32 * (1 - burn)})`);
    glow.addColorStop(1, 'rgba(150,230,220,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, TAU);
    ctx.fill();

    // The bar station, rendered or painted: a gentle sway, lights blinking on top.
    const dev = look.dev;
    const D = r * 4.6;   // the picture only: docking still uses the world's ring
    const sway = -0.06 + Math.sin(t * 0.5) * 0.1;
    const blink = state.calm ? 1 : (Math.sin(t * 4) > 0 ? 1 : 0.2);
    const blink2 = state.calm ? 1 : (Math.sin(t * 4 + Math.PI) > 0 ? 1 : 0.2);
    const dockGlow = state.beam && state.beam.world === world ? 1 : 0.35 + 0.25 * Math.sin(t * 2.4);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sway);
    const body = Art.frame('station');
    if (body) {
      Art.draw(ctx, 'station', null, 0, 0, D / body.w, dev);
      if (Art.ready('station_lights')) {
        // Light frames sit where their "at" point says (station pixels), else centred.
        const unit = D / body.w;
        ctx.globalCompositeOperation = 'lighter';
        const layers = [['window', world.bloomed ? 1 : 0.25], ['nav_red', blink], ['nav_green', blink2], ['dock', dockGlow]];
        for (const [key, a] of layers) {
          const fr = Art.frame('station_lights', key);
          if (!fr || a <= 0.01) continue;
          ctx.globalAlpha = a * (1 - burn);
          const lx = fr.ax !== undefined ? (fr.ax - body.px) * unit : 0;
          const ly = fr.ay !== undefined ? (fr.ay - body.py) * unit : 0;
          Art.draw(ctx, 'station_lights', key, lx, ly, unit, dev);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    } else {
      Art.drawCanvas(ctx, `paint:station-${world.bloomed}`, Paint.station(!!world.bloomed), -D / 2, -D / 2, D, D, dev);
      ctx.globalCompositeOperation = 'lighter';
      const k = D / 256;
      const dot = (gx, gy, rgb, a, size) => {
        if (a <= 0.01) return;
        ctx.globalAlpha = a * (1 - burn);
        ctx.drawImage(Art.glow(rgb), gx - size / 2, gy - size / 2, size, size);
      };
      dot(-124 * k, 6 * k, '255,90,80', blink, 16);
      dot(124 * k, 6 * k, '120,255,170', blink2, 16);
      dot(0, 50 * k, '143,211,199', dockGlow, 30);
      if (world.bloomed) dot(0, -14 * k, '255,207,134', 0.8, D * 0.5);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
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

  // The bar is drawn in its own units ("bar units"): the room picture is 720 x 512
  // of them (1440 x 1024 pixels at two a unit) with the counter top at y = 320.
  // Every layer is placed relative to that line, so one layout serves every screen.
  const BAR = {
    w: 720, h: 512, counter: 320,
    neon: { x: 215, y: 130 },             // neon sign centre if bar_room.json does not say
    feet: 478,                           // where the astronaut stands, in front of the counter
    px: 0.5,                              // bar units per pixel of the bar art
  };

  // Where the room goes on the screen. Phones: the room is centred and the cards
  // take the floor below it. Wide or short-and-wide screens: the cards stand in a
  // column on the right and the room fills the height of the rest.
  function barLayout(view) {
    const { cw, ch } = view;
    const side = ch <= 480 || view.offsetX >= 240;
    let s;
    let cx;
    let ct;
    let x0;
    if (side) {
      // The room fills the height and reaches in under the card column (to its
      // middle), so it never stops short of the cards on wide screens.
      const cards = Math.min(cw * 0.36, 380) + 16;
      const reach = cw - cards * 0.5;
      s = Math.max(ch / BAR.h, reach / BAR.w);
      ct = ch - (BAR.h - BAR.counter) * s;
      x0 = Math.min(0, reach - BAR.w * s);
    } else {
      // Low enough that the keeper's head is on the screen, high enough that the
      // astronaut stands clear of the cards.
      s = Math.max(view.scale, cw / BAR.w);
      ct = ch * 0.4;
      x0 = cw / 2 - (BAR.w / 2) * s;
    }
    const y0 = ct - BAR.counter * s;
    // The keeper stands a little right of the middle on narrow screens, so the
    // speech bubble (upper left) has room and never covers his face.
    const left = -x0 / s;
    const right = (cw - x0) / s;
    const keeperX = side ? BAR.w / 2 : clamp(left + (right - left) * 0.58, BAR.w / 2, BAR.w / 2 + 60);
    // On phones the cards start part way down the screen (style.css, .choices top):
    // the astronaut stands just above them.
    const bottom = (ch - y0) / s;
    const cards = side ? bottom : (ch * 0.58 - y0) / s;
    const feet = Math.min(BAR.feet, cards - 8);
    return { s, x0, y0, side, left, right, top: -y0 / s, bottom, keeperX, feet };
  }

  // Screen x of the left edge of the keeper's face (for the speech bubble).
  function barFaceLeft(view) {
    const L = barLayout(view);
    return L.x0 + (L.keeperX - 58) * L.s;
  }

  // The porthole, neon and lamp positions: from bar_room.json when the rendered
  // room is in use (it says where they are in its pixels), else the painted room's.
  let spotsFrom = null;
  function barSpots() {
    const meta = Art.image('bar_room') ? Art.meta('bar_room') : null;
    if (meta === spotsFrom && BAR.spots) return BAR.spots;
    spotsFrom = meta;
    const pt = (v, d) => (Array.isArray(v) && v.length > 1 ? { x: v[0] * BAR.px, y: v[1] * BAR.px } : d);
    const R = Paint.ROOM;
    const port = pt(meta && meta.porthole_centre_px, { x: R.port.x * BAR.px, y: R.port.y * BAR.px });
    port.r = ((meta && meta.porthole_diameter_px) || R.port.r * 2) * BAR.px * 0.5;
    BAR.spots = {
      port,
      neon: pt(meta && meta.neon_centre_px, meta ? BAR.neon : { x: 215, y: 150 }),
      // pendant_px is the top of the shade; the light comes from a little under it.
      lamp: meta && Array.isArray(meta.pendant_px)
        ? { x: meta.pendant_px[0] * BAR.px, y: meta.pendant_px[1] * BAR.px + 10 }
        : { x: R.lamp.x * BAR.px, y: R.lamp.y * BAR.px },
    };
    return BAR.spots;
  }

  // A whole bar picture: the art file if it has loaded, else the painted one.
  function barImage(ctx, name, painted, x, y, w, h, dev) {
    const img = Art.image(name);
    if (img) Art.drawCanvas(ctx, `art:${name}`, img, x, y, w, h, dev);
    else Art.drawCanvas(ctx, `paint:${name}`, painted(), x, y, w, h, dev);
  }

  function drawBar(ctx, view, state) {
    const bar = state.bar;
    if (bar.fade <= 0) return;
    const L = barLayout(view);
    const dev = view.dpr * L.s;
    ctx.setTransform(dev, 0, 0, dev, view.dpr * L.x0, view.dpr * L.y0);
    ctx.globalAlpha = bar.fade;
    const t = state.calm ? 0 : state.time;
    const CT = BAR.counter;

    // Night colour everywhere the room does not reach.
    ctx.fillStyle = '#120f22';
    ctx.fillRect(L.left - 2, L.top - 2, L.right - L.left + 4, L.bottom - L.top + 4);

    // 0. The view out of the porthole, drifting slowly behind the glass.
    const spots = barSpots();   // porthole, lamp (and the neon plate, unused)
    const P = spots.port;
    const drift = state.calm ? 0 : 1;
    const wx = P.x + Math.sin(t * 0.05) * 18 * drift;
    const wy = P.y + Math.cos(t * 0.04) * 10 * drift;
    barImage(ctx, 'bar_window_view', Paint.windowView, wx - 128, wy - 128, 256, 256, dev);

    // 1. The room.
    barImage(ctx, 'bar_room', Paint.room, 0, 0, BAR.w, BAR.h, dev);

    // 2. The lamp's light: a soft cone, a warm pool on the counter, dust in the beam.
    const lamp = spots.lamp;
    ctx.globalCompositeOperation = 'lighter';
    // Three nested cones, so the edge of the light is soft rather than a hard line.
    const cone = ctx.createLinearGradient(0, lamp.y, 0, CT + 4);
    cone.addColorStop(0, `rgba(255,207,134,${0.075 * bar.fade})`);
    cone.addColorStop(1, `rgba(255,207,134,${0.012 * bar.fade})`);
    ctx.fillStyle = cone;
    for (const k of [0.55, 0.78, 1]) {
      ctx.beginPath();
      ctx.moveTo(lamp.x - 30 * k, lamp.y);
      ctx.lineTo(lamp.x + 30 * k, lamp.y);
      ctx.lineTo(lamp.x + 190 * k, CT + 4);
      ctx.lineTo(lamp.x - 190 * k, CT + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.42 * bar.fade;
    ctx.drawImage(Art.glow('255,207,134'), lamp.x - 190, CT - 26, 380, 56);
    ctx.globalAlpha = bar.fade;
    ctx.fillStyle = 'rgba(255,236,200,0.7)';
    for (let i = 0; i < 16; i++) {
      const k = (hash(i, 501) + t * (0.015 + hash(i, 502) * 0.02)) % 1;
      const my = lamp.y + 20 + k * (CT - lamp.y - 30);
      const spread = 24 + (my - lamp.y) * 0.5;
      const mx = lamp.x + (hash(i, 503) - 0.5) * 2 * spread + Math.sin(t * 0.7 + i) * 6;
      ctx.globalAlpha = bar.fade * Math.sin(k * Math.PI) * 0.6;
      ctx.fillRect(mx, my, 1.6, 1.6);
    }
    ctx.globalAlpha = bar.fade;
    ctx.globalCompositeOperation = 'source-over';

    // The neon glass sign on the back wall, flickering now and then. The speech
    // bubble always covers the upper left (where bar_room.json puts the sign), so
    // the sign hangs right of the keeper, over the right-hand shelf.
    const lit = state.calm || Math.sin(t * 7.3) > -0.92;
    const N = { x: 548, y: 214 };
    const ns = L.side ? 112 : 92;
    const neonFrame = Art.frame('bar_neon', lit ? 'on' : 'off');
    if (lit) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 * bar.fade;
      ctx.drawImage(Art.glow('255,111,177'), N.x - ns * 0.86, N.y - ns * 0.86, ns * 1.72, ns * 1.72);
      ctx.globalAlpha = bar.fade;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (neonFrame) Art.draw(ctx, 'bar_neon', lit ? 'on' : 'off', N.x, N.y, ns / neonFrame.w, dev);
    else Art.drawCanvas(ctx, `paint:neon-${lit}`, Paint.neon(lit), N.x - ns / 2, N.y - ns / 2, ns, ns, dev);

    // 3. Grumbo Vex behind the counter.
    if (!drawKeeperArt(ctx, L.keeperX, CT, state, dev)) drawKeeper(ctx, L.keeperX, CT, 92, state);

    // 4. The counter front, its top edge on the counter line.
    barImage(ctx, 'bar_counter', Paint.counter, 0, CT - 24 * BAR.px, BAR.w, 320 * BAR.px, dev);

    // 6. The floor shade: the floor in front of the counter goes down into the
    // night colour, so the cards below sit on a calm, dark base.
    const shadeTop = CT + 130;
    const floor = ctx.createLinearGradient(0, shadeTop, 0, shadeTop + 110);
    floor.addColorStop(0, 'rgba(18,15,34,0)');
    floor.addColorStop(1, 'rgba(18,15,34,0.94)');
    ctx.fillStyle = floor;
    ctx.fillRect(L.left - 2, shadeTop, L.right - L.left + 4, 110);
    ctx.fillStyle = 'rgba(18,15,34,0.94)';
    if (L.bottom > shadeTop + 110) ctx.fillRect(L.left - 2, shadeTop + 110, L.right - L.left + 4, L.bottom - shadeTop - 108);

    // 7. The astronaut: walks in to the counter, waits, walks out.
    drawBarAstronaut(ctx, L, state, dev);

    // Wide screens: the edges of the room fade into the night colour.
    for (const [edge, dir] of [[0, 1], [BAR.w, -1]]) {
      if ((dir > 0 && L.left < edge) || (dir < 0 && L.right > edge)) {
        const fade = ctx.createLinearGradient(edge, 0, edge + dir * 130, 0);
        fade.addColorStop(0, '#120f22');
        fade.addColorStop(1, 'rgba(18,15,34,0)');
        ctx.fillStyle = fade;
        ctx.fillRect(Math.min(edge, edge + dir * 130), L.top, 130, L.bottom - L.top);
      }
    }
    ctx.globalAlpha = 1;
  }

  // The little astronaut in the bar: rendered frames from astro_bar.webp if
  // there, else the code-drawn one. Waves on arrival, looks up while the keeper
  // talks, cheers on a purchase; the backpack nozzles glow with Thrusters.
  function drawBarAstronaut(ctx, L, state, dev) {
    const bar = state.bar;
    const stand = L.keeperX - 122;   // at the counter, facing Vex
    const outside = L.left - 50;
    let ax = stand;
    let walking = false;
    let facing = 1;
    if (bar.phase === 'enter') {
      const k = clamp(bar.t / bar.entry, 0, 1);
      ax = lerp(outside, stand, 1 - Math.pow(1 - k, 2));
      walking = k < 1;
    } else if (bar.phase === 'leave') {
      const k = clamp(1 - bar.leaveT / 1.1, 0, 1);
      ax = lerp(stand, outside, k * k);
      walking = k > 0.25;
      facing = walking ? -1 : 1;
    }
    const feet = L.feet;
    const t = state.time;
    // Contact shadow.
    ctx.fillStyle = 'rgba(4,4,12,0.6)';
    ctx.beginPath();
    ctx.ellipse(ax, feet + 2, 34, 7, 0, 0, TAU);
    ctx.fill();
    if (Art.ready('astro_bar')) {
      let key;
      if (walking) key = `walk${1 + (Math.floor(t * 10) % 6)}`;
      else if (bar.phase === 'leave') key = 'cheer';
      else if (bar.phase === 'enter' || (bar.phase === 'shop' && state.time - bar.shopAt < 0.7)) key = 'wave';
      else if (bar.talk > 0) key = 'look_up';
      else key = Math.floor(t / 0.8) % 2 ? 'idle2' : 'idle1';
      if (state.calm && !walking) key = 'idle1';
      if (!Art.frame('astro_bar', key)) key = 'idle1';
      if (Art.draw(ctx, 'astro_bar', key, ax, feet, BAR.px, dev, facing < 0)) {
        // The nozzle glow is made to sit on the idle pose.
        if (state.up.thrust && (key === 'idle1' || key === 'idle2') && Art.frame('astro_bar', 'nozzle_glow')) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = state.bar.fade * (state.calm ? 0.8 : 0.6 + 0.4 * Math.sin(t * 6));
          Art.draw(ctx, 'astro_bar', 'nozzle_glow', ax, feet, BAR.px, dev, facing < 0);
          ctx.globalAlpha = state.bar.fade;
          ctx.globalCompositeOperation = 'source-over';
        }
        return;
      }
    }
    drawAstronautUpright(ctx, ax, feet, 3.3, walking ? t * 11 : 0, facing);
  }

  // Grumbo Vex from keeper.webp: the body leaning on the counter, then the arm,
  // eyes, lids, brows and mouth laid over it. Breathes, blinks (every 3 to 6 s),
  // grumbles while talking, raises a brow and points when he recommends a card,
  // nods and smirks on a purchase. False when the sheet is not there.
  function drawKeeperArt(ctx, kx, counterY, state, dev) {
    if (!Art.ready('keeper')) return false;
    const body = Art.frame('keeper', 'body');
    if (!body) {
      // Only the whole keeper in one picture: draw that, breathing.
      const full = Art.frame('keeper', 'full') || Art.frame('keeper');
      if (!full) return false;
      ctx.save();
      ctx.translate(kx, counterY);
      ctx.scale(1, 1 + (state.calm ? 0 : Math.sin(state.time * 1.4) * 0.012));
      Art.draw(ctx, 'keeper', full.name, 0, 0, BAR.px, dev);
      ctx.restore();
      return true;
    }
    const bar = state.bar;
    const meta = Art.meta('keeper') || {};
    const spx = typeof meta.spx === 'number' ? meta.spx : 280;   // sheet pixels per metre
    // keeper.json "anchors": where each layer's pivot sits, in pixels from the body
    // pivot. Without them, the Blender script's lines in metres (x right, z up).
    const anchors = meta.anchors || null;
    const lines = meta.anchors ? null : meta;
    const t = state.calm ? 0 : state.time;
    const breathe = 1 + Math.sin(t * 1.4) * 0.012;
    // A quick nod on a purchase.
    const since = bar.phase === 'leave' ? 1.1 - bar.leaveT : 9;
    const nod = since < 0.24 ? Math.sin((since / 0.24) * Math.PI) * 6 : 0;

    // Where a layer's pivot goes, in body pixels from the body's pivot.
    const place = (fr, group) => {
      if (fr.ax !== undefined && fr.ay !== undefined) return [fr.ax - body.px, fr.ay - body.py];
      if (fr.cx !== undefined && fr.cz !== undefined && body.cx !== undefined && body.cz !== undefined) {
        const cxp = (fr.cx - body.cx) * spx + body.w / 2 - body.px;
        const cyp = (body.cz - fr.cz) * spx + body.h / 2 - body.py;
        return [cxp + fr.px - fr.w / 2, cyp + fr.py - fr.h / 2];
      }
      if (anchors) {
        const a = anchors[group] || (group === 'lids' ? anchors.eyes : group === 'arm' ? anchors.arm_r : null);
        return Array.isArray(a) ? [a[0], a[1]] : null;
      }
      const line = { eyes: 'eye_line', lids: 'eye_line', brows: 'brow_line', mouth: 'jaw_hinge', arm: 'shoulder_r' }[group];
      const a = lines[line];
      return Array.isArray(a) ? [a[0] * spx, -a[1] * spx] : null;
    };
    const layer = (key, group, lift) => {
      const fr = Art.frame('keeper', key) || (group === 'arm' ? Art.frame('keeper', key.replace('arm_', 'arm_r_')) : null);
      if (!fr) return;
      key = fr.name;
      const at = place(fr, group);
      if (!at) return;
      Art.draw(ctx, 'keeper', key, at[0] * BAR.px, at[1] * BAR.px * breathe + (lift ? nod : 0), BAR.px, dev);
    };

    ctx.save();
    ctx.translate(kx, counterY);
    // Body, breathing from the counter line up.
    ctx.save();
    ctx.scale(1, breathe);
    Art.draw(ctx, 'keeper', 'body', 0, 0, BAR.px, dev);
    ctx.restore();
    // Face.
    layer('eyes_open', 'eyes', true);
    const cycle = Math.floor(t / 4.5);
    const into = t - cycle * 4.5 - hash(cycle, 601) * 1.5;
    const lid = state.calm ? '' : into > 0 && into < 0.04 ? 'half' : into >= 0.04 && into < 0.12 ? 'closed' : into >= 0.12 && into < 0.16 ? 'half' : '';
    if (lid) layer(`lids_${lid}`, 'lids', true);
    const brow = bar.recommend && bar.phase === 'shop' ? 'raised' : bar.talk > 0 ? 'scowl' : 'flat';
    layer(`brows_${brow}`, 'brows', true);
    let mouth = 'shut';
    if (bar.phase === 'leave') mouth = 'smirk';
    else if (bar.talk > 0 && !state.calm) mouth = Math.floor(t / 0.11) % 2 ? 'open' : 'grumble';
    else if (bar.talk > 0) mouth = 'grumble';
    layer(`mouth_${mouth}`, 'mouth', true);
    // Right arm, in front, wiping a glass. (The sheet's arm_point frame is cut off at
    // its edge, so it is not used until the art is fixed; the raised brow says it.)
    layer(`arm_wipe${1 + (Math.floor(t * 6) % 4)}`, 'arm', false);
    ctx.restore();
    return true;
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

  // The rendered astronaut in flight (astro_flight.webp), one pose frame at a
  // time, turned to its heading. Lit from the front only; the fire's warm light
  // from below is added here. False when the sheet is not there.
  function drawFlightArt(ctx, state, heading, since, tuck, flail, fireGap) {
    if (!Art.ready('astro_flight')) return false;
    const ship = state.ship;
    let key;
    if (flail > 0.5) key = Math.floor(state.time * 8) % 2 ? 'flail2' : 'flail1';
    else if (ship.world) key = ship.squash > 0.35 ? 'land' : 'crouch';
    else if (since < 0.14) key = 'leap';
    else if (tuck > 0.35 && state.steer) key = state.steer < 0 ? 'tuck_left' : 'tuck_right';
    else key = 'stretch';
    if (!Art.frame('astro_flight', key)) key = 'stretch';
    if (!Art.frame('astro_flight', key)) return false;
    const meta = Art.meta('astro_flight') || {};
    const sq = ship.squash * ship.squash;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(heading + (typeof meta.rotate === 'number' ? meta.rotate : 0));
    ctx.scale(1 - 0.3 * sq, 1 + 0.28 * sq);
    // A cream rim round the silhouette, so the astronaut reads against any sky.
    ctx.save();
    ctx.scale(1.1, 1.12);
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.85;
    Art.drawTinted(ctx, 'astro_flight', key, 0, 0, FLIGHT_UNIT, devNow * 1.1, '255,241,214');
    ctx.globalAlpha = alpha;
    ctx.restore();
    Art.draw(ctx, 'astro_flight', key, 0, 0, FLIGHT_UNIT, devNow);
    ctx.restore();
    // Firelight from below, as a warm glow that does not turn with the sprite.
    const heat = 0.25 + 0.5 * clamp(1 - fireGap / 400, 0, 1);
    const a0 = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a0 * heat;
    ctx.drawImage(Art.glow('255,122,46'), ship.x - 33, ship.y - 9, 66, 54);
    ctx.globalAlpha = a0;
    ctx.globalCompositeOperation = 'source-over';
    return true;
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

    if (drawFlightArt(ctx, state, heading, since, tuck, flail, fireGap)) return;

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

    // Layer 2: the rendered fire strips (fire.webp) if there, else code tongues.
    const tall = 1 - doused * 0.55;
    const art = Art.ready('fire') && Art.frame('fire', 'front1');
    if (art) drawFireStrips(ctx, left, right, top, t, tall);
    for (let row = 0; row < (art ? 0 : 2); row++) {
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
        const puff = art && Art.frame('fire', `smoke${1 + (i % 4)}`);
        if (puff) Art.draw(ctx, 'fire', puff.name, sx, sy, (r * 2) / puff.w, devNow);
        else ctx.drawImage(smokeSprite, sx - r, sy - r, r * 2, r * 2);
      }
    }
    // ... and embers rising off it.
    for (let i = 0; i < 26; i++) {
      const life = mod(t / (1.4 + hash(i, 87) * 1.4) + hash(i, 88), 1);
      const ex = left + mod(hash(i, 89) * width + Math.sin(t * 1.7 + i) * 12, width);
      const ey = top - 6 - life * (70 + hash(i, 90) * 110);
      ctx.globalAlpha = (1 - life) * 0.95;
      const spark = art && Art.frame('fire', `ember${1 + (i % 4)}`);
      if (spark) {
        ctx.globalCompositeOperation = 'lighter';
        Art.draw(ctx, 'fire', spark.name, ex, ey, 9 / spark.w, devNow);
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = i % 3 ? '#ffb02e' : '#fff1a8';
        ctx.fillRect(ex - 1.3, ey - 1.3, 2.6, 2.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  // The fire from fire.webp: three strips (back, mid, front) tiled along the fire
  // edge, each with its own frame offset and slow sideways drift. Their bases sit on
  // the edge; under them the code's coal gradient carries on.
  const FIRE_LAYERS = [
    { name: 'back', k: 1.15, alpha: 0.8, drift: 6, fps: 10, phase: 0, lift: 4 },
    { name: 'mid', k: 1, alpha: 1, drift: -9, fps: 11, phase: 2, lift: 8 },
    { name: 'front', k: 0.85, alpha: 1, drift: 13, fps: 12, phase: 4, lift: 13 },
  ];
  function drawFireStrips(ctx, left, right, top, t, tall) {
    for (const L of FIRE_LAYERS) {
      const frame = `${L.name}${1 + (Math.floor(t * L.fps + L.phase) % 6)}`;
      const fr = Art.frame('fire', frame);
      if (!fr) continue;
      const unit = 0.5 * L.k;
      const step = fr.w * unit - 1;   // one pixel of overlap hides the seams
      const offset = mod(t * L.drift, step);
      ctx.globalAlpha = L.alpha;
      ctx.save();
      ctx.translate(0, top + L.lift);
      ctx.scale(1, tall);
      for (let x = Math.floor((left - offset) / step) * step + offset; x < right + step; x += step) {
        Art.draw(ctx, 'fire', frame, x, 0, unit, devNow);
      }
      ctx.restore();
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

  // The game-over screen: the astronaut tumbling slowly, lost, under the text.
  function drawDeathPose(ctx, view, state) {
    if (state.mode !== 'dead' || state.scrim < 0.05 || !Art.ready('astro_flight')) return;
    const { cw, ch, dpr } = view;
    const t = state.calm ? 0 : state.time;
    const size = Math.min(cw, ch) * 0.3;   // css px across the frame
    const x = cw * 0.5 + Math.sin(t * 0.6) * size * 0.08;
    const y = ch * (view.offsetX >= 240 ? 0.5 : 0.64) + Math.sin(t * 0.9) * size * 0.05;
    const unit = size / 128;
    ctx.save();
    ctx.globalAlpha = clamp(state.scrim, 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(Art.glow('143,211,199'), x - size * 0.6, y - size * 0.6, size * 1.2, size * 1.2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(x, y);
    ctx.rotate(-0.6 + t * 0.35);
    const key = Math.floor(t * 2) % 2 ? 'flail2' : 'flail1';
    ctx.save();
    ctx.scale(1.08, 1.08);
    Art.drawTinted(ctx, 'astro_flight', key, 0, 0, unit, dpr * 1.08, '255,241,214');
    ctx.restore();
    Art.draw(ctx, 'astro_flight', key, 0, 0, unit, dpr);
    ctx.restore();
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
      dev: dpr * scale,
    };
    devNow = dpr * scale;

    // Inside the bar, once it covers the screen, nothing behind it needs drawing.
    if (state.bar.fade >= 1) {
      drawBar(ctx, view, state);
      return;
    }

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
    // Sparks and petals go under the astronaut, so no effect ever hides or tints it.
    drawParticles(ctx, state.particles);
    // In the beam the astronaut flickers, coming apart and back together.
    if (state.beam && !state.calm) ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 22));
    drawShip(ctx, state);
    ctx.globalAlpha = 1;
    drawPowers(ctx, state);
    drawSteer(ctx, state);
    drawPops(ctx, state);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawDeathBelow(ctx, view, look);
    drawFireNear(ctx, view, state);
    drawCurtains(ctx, view);
    drawTopShade(ctx, view, look);
    drawScrim(ctx, view, state);
    drawDeathPose(ctx, view, state);
    drawBar(ctx, view, state);
  }

  return { draw, barFaceLeft };
})();
