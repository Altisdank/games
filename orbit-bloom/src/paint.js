'use strict';

// Pictures painted once in code, used wherever a pre-rendered file in art/ is
// missing (see art.js). Each is built the first time it is asked for, kept, and
// then drawn as an image, so the per-frame cost is one drawImage, never the
// painting itself. They follow the art bible: soft light from the upper left,
// warm from below, no outlines on worlds and rooms, grain on every big surface.
// Needs world.js first (TAU, clamp, lerp).
const Paint = (() => {
  const made = new Map();

  function once(key, build) {
    let c = made.get(key);
    if (!c) {
      c = build();
      made.set(key, c);
    }
    return c;
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // A small seeded random source, so every picture comes out the same each time.
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Value noise that repeats every `period` cells, so tiles join without a seam.
  function noise(seed, period) {
    const rand = rng(seed);
    const grid = new Float32Array(period * period);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    return (x, y) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * (3 - 2 * xf);
      const v = yf * yf * (3 - 2 * yf);
      const x0 = ((xi % period) + period) % period;
      const y0 = ((yi % period) + period) % period;
      const x1 = (x0 + 1) % period;
      const y1 = (y0 + 1) % period;
      const a = grid[y0 * period + x0];
      const b = grid[y0 * period + x1];
      const c = grid[y1 * period + x0];
      const d = grid[y1 * period + x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  }

  // Several octaves of the noise above; result about 0..1. Repeats every `period`
  // at frequency f (period / f must be a whole number for a seamless tile).
  function fbm(n, x, y, octaves) {
    let sum = 0;
    let amp = 0.5;
    let total = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += n(x * f, y * f) * amp;
      total += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / total;
  }

  function hex(h) {
    const v = parseInt(h.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  function mixc(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function rgba(c, a) {
    return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  }

  // Multiplies every pixel by a noise value: dust, wear and grain on a surface.
  function grain(c, seed, scale, depth) {
    const g = c.getContext('2d');
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const n = noise(seed, 64);
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (!d[i + 3]) continue;
        const k = 1 - depth + depth * 2 * fbm(n, x / scale, y / scale, 3);
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k);
        d[i + 2] = Math.min(255, d[i + 2] * k);
      }
    }
    g.putImageData(img, 0, 0);
  }

  // A 128 px tile of soft grime (dark specks and smudges, alpha only), laid over
  // big surfaces as a pattern.
  function grime() {
    return once('grime', () => {
      const c = canvas(128, 128);
      const g = c.getContext('2d');
      const img = g.createImageData(128, 128);
      const n = noise(907, 16);
      const m = noise(311, 32);
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const i = (y * 128 + x) * 4;
          const smudge = fbm(n, x / 8, y / 8, 3);
          const speck = m(x / 4, y / 4);
          const a = Math.max(0, smudge - 0.45) * 1.6 + (speck > 0.82 ? (speck - 0.82) * 3 : 0);
          img.data[i] = 8;
          img.data[i + 1] = 6;
          img.data[i + 2] = 14;
          img.data[i + 3] = Math.min(255, a * 255);
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    });
  }

  function overlayGrime(g, x, y, w, h, alpha) {
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = g.createPattern(grime(), 'repeat');
    g.fillRect(x, y, w, h);
    g.restore();
  }

  // ---------- worlds ----------
  // Cells are 256 px, the world's disc filling the cell. The surface carries no
  // light of its own: it may turn, and the light (shade()) stays where it is.

  const CELL = 256;
  const MID = CELL / 2;

  // A bloomed world: moss and soil, small craters, flower clusters.
  function bloom(palette) {
    return once(`bloom-${palette.name}`, () => {
      const c = canvas(CELL, CELL);
      const g = c.getContext('2d');
      const light = hex(palette.light);
      const deep = hex(palette.deep);
      const moss = mixc(deep, [40, 70, 50], 0.35);
      const img = g.createImageData(CELL, CELL);
      const n = noise(hashName(palette.name), 32);
      const p = noise(hashName(palette.name) + 7, 32);
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const dx = x - MID + 0.5;
          const dy = y - MID + 0.5;
          if (dx * dx + dy * dy > MID * MID) continue;
          const i = (y * CELL + x) * 4;
          const k = fbm(n, x / 22, y / 22, 4);
          const patch = fbm(p, x / 40, y / 40, 3);
          let col = mixc(deep, light, clamp((k - 0.3) * 1.7, 0, 1));
          if (patch > 0.55) col = mixc(col, moss, clamp((patch - 0.55) * 5, 0, 0.7));
          img.data[i] = col[0];
          img.data[i + 1] = col[1];
          img.data[i + 2] = col[2];
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      const rand = rng(hashName(palette.name) * 3 + 1);
      g.save();
      g.beginPath();
      g.arc(MID, MID, MID, 0, TAU);
      g.clip();
      // Craters: a dark bowl with a soft lighter lip all round.
      for (let i = 0; i < 6; i++) {
        const a = rand() * TAU;
        const d = rand() * 0.75 * MID;
        const r = 8 + rand() * 16;
        const x = MID + Math.cos(a) * d;
        const y = MID + Math.sin(a) * d;
        g.fillStyle = rgba(mixc(deep, [20, 14, 30], 0.35), 0.55);
        g.beginPath();
        g.ellipse(x, y, r, r * 0.86, a, 0, TAU);
        g.fill();
        g.strokeStyle = rgba(mixc(light, [255, 250, 230], 0.3), 0.35);
        g.lineWidth = 2;
        g.stroke();
      }
      // Flower clusters: petals round a dark centre, in little groups.
      const petal = hex(palette.petal);
      for (let i = 0; i < 26; i++) {
        const a = rand() * TAU;
        const d = Math.sqrt(rand()) * 0.92 * MID;
        const cx = MID + Math.cos(a) * d;
        const cy = MID + Math.sin(a) * d;
        const count = 2 + Math.floor(rand() * 4);
        for (let j = 0; j < count; j++) {
          const fx = cx + (rand() - 0.5) * 18;
          const fy = cy + (rand() - 0.5) * 18;
          const s = 2.2 + rand() * 2.4;
          g.fillStyle = rgba(mixc(petal, light, rand() * 0.3), 0.95);
          for (let k = 0; k < 5; k++) {
            const pa = (k / 5) * TAU + j;
            g.beginPath();
            g.arc(fx + Math.cos(pa) * s, fy + Math.sin(pa) * s, s * 0.75, 0, TAU);
            g.fill();
          }
          g.fillStyle = rgba(deep, 0.9);
          g.beginPath();
          g.arc(fx, fy, s * 0.5, 0, TAU);
          g.fill();
        }
      }
      // Tufts of grass.
      g.strokeStyle = rgba(mixc(light, [230, 255, 200], 0.3), 0.6);
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 60; i++) {
        const x = MID + (rand() - 0.5) * CELL * 0.9;
        const y = MID + (rand() - 0.5) * CELL * 0.9;
        g.moveTo(x, y);
        g.lineTo(x - 2 + rand() * 4, y - 4 - rand() * 4);
      }
      g.stroke();
      g.restore();
      grain(c, hashName(palette.name) + 99, 5, 0.1);
      return c;
    });
  }

  // A sleeping world: a closed stone bud of overlapping plates, faint teal light
  // in the seams, and a spark of the colour it will bloom in at the centre.
  function bud(palette) {
    return once(`bud-${palette.name}`, () => {
      const c = canvas(CELL, CELL);
      const g = c.getContext('2d');
      const tint = hex(palette.deep);
      const stoneDark = mixc([92, 86, 118], tint, 0.16);
      const stoneLight = mixc([146, 138, 178], tint, 0.16);
      const seam = [143, 211, 199];
      const rand = rng(hashName(palette.name) + 41);
      g.save();
      g.beginPath();
      g.arc(MID, MID, MID, 0, TAU);
      g.clip();
      g.fillStyle = rgba(mixc(stoneDark, [20, 16, 34], 0.35), 1);
      g.fillRect(0, 0, CELL, CELL);
      // Rings of plates from the outside in; tips point to the centre, each ring
      // lies over the one outside it and is turned half a plate.
      const rings = [
        { n: 9, outer: 1.16, inner: 0.42, width: 0.5 },
        { n: 7, outer: 0.84, inner: 0.22, width: 0.56 },
        { n: 5, outer: 0.52, inner: 0.04, width: 0.66 },
      ];
      rings.forEach((ring, ri) => {
        const turn = ri * 0.5 + rand() * 0.3;
        for (let i = 0; i < ring.n; i++) {
          const a = ((i + turn) / ring.n) * TAU;
          const half = (Math.PI / ring.n) * (1 + ring.width);
          const ro = ring.outer * MID;
          const rin = ring.inner * MID;
          const shape = () => {
            g.beginPath();
            g.moveTo(MID + Math.cos(a) * rin, MID + Math.sin(a) * rin);
            g.quadraticCurveTo(
              MID + Math.cos(a - half) * ro * 0.86, MID + Math.sin(a - half) * ro * 0.86,
              MID + Math.cos(a - half * 0.7) * ro, MID + Math.sin(a - half * 0.7) * ro
            );
            g.quadraticCurveTo(
              MID + Math.cos(a) * ro * 1.08, MID + Math.sin(a) * ro * 1.08,
              MID + Math.cos(a + half * 0.7) * ro, MID + Math.sin(a + half * 0.7) * ro
            );
            g.quadraticCurveTo(
              MID + Math.cos(a + half) * ro * 0.86, MID + Math.sin(a + half) * ro * 0.86,
              MID + Math.cos(a) * rin, MID + Math.sin(a) * rin
            );
            g.closePath();
          };
          // Contact shadow on the plate underneath.
          g.save();
          g.translate(Math.cos(a) * 3, Math.sin(a) * 3);
          shape();
          g.fillStyle = 'rgba(10,8,20,0.45)';
          g.fill();
          g.restore();
          shape();
          const fill = g.createRadialGradient(MID, MID, rin, MID, MID, ro);
          const lift = 0.85 + rand() * 0.3;
          fill.addColorStop(0, rgba(mixc(stoneDark, [30, 26, 44], 0.2), 1));
          fill.addColorStop(1, rgba(mixc(stoneLight, [176, 170, 204], 0.25 * lift), 1));
          g.fillStyle = fill;
          g.fill();
          // Seam light along the plate edge.
          g.strokeStyle = rgba(seam, 0.42);
          g.lineWidth = 2.4;
          g.stroke();
          g.strokeStyle = rgba([210, 255, 246], 0.12);
          g.lineWidth = 0.8;
          g.stroke();
        }
      });
      // The life inside: a small glow where the tips meet.
      const glow = g.createRadialGradient(MID, MID, 0, MID, MID, 22);
      glow.addColorStop(0, rgba(hex(palette.light), 0.75));
      glow.addColorStop(1, rgba(hex(palette.light), 0));
      g.fillStyle = glow;
      g.fillRect(MID - 22, MID - 22, 44, 44);
      g.restore();
      grain(c, hashName(palette.name) + 5, 4, 0.16);
      return c;
    });
  }

  // The fixed light over every world: lit upper left, night side lower right, a
  // darker limb all round, a soft gloss, and a weak warm rim from the fire below.
  function shade() {
    return once('shade', () => {
      const c = canvas(CELL, CELL);
      const g = c.getContext('2d');
      g.beginPath();
      g.arc(MID, MID, MID, 0, TAU);
      g.clip();
      const night = g.createRadialGradient(MID * 0.62, MID * 0.56, MID * 0.2, MID * 0.86, MID * 0.86, MID * 1.45);
      night.addColorStop(0, 'rgba(18,8,36,0)');
      night.addColorStop(0.55, 'rgba(18,8,36,0.14)');
      night.addColorStop(1, 'rgba(18,8,36,0.6)');
      g.fillStyle = night;
      g.fillRect(0, 0, CELL, CELL);
      const limb = g.createRadialGradient(MID, MID, MID * 0.72, MID, MID, MID);
      limb.addColorStop(0, 'rgba(12,8,24,0)');
      limb.addColorStop(1, 'rgba(12,8,24,0.38)');
      g.fillStyle = limb;
      g.fillRect(0, 0, CELL, CELL);
      const gloss = g.createRadialGradient(MID * 0.58, MID * 0.5, 0, MID * 0.58, MID * 0.5, MID * 0.55);
      gloss.addColorStop(0, 'rgba(223,230,255,0.28)');
      gloss.addColorStop(1, 'rgba(223,230,255,0)');
      g.fillStyle = gloss;
      g.fillRect(0, 0, CELL, CELL);
      const warm = g.createRadialGradient(MID, CELL * 1.25, MID * 0.9, MID, CELL * 1.25, MID * 1.35);
      warm.addColorStop(0, 'rgba(255,122,46,0.12)');
      warm.addColorStop(1, 'rgba(255,122,46,0)');
      g.fillStyle = warm;
      g.fillRect(0, 0, CELL, CELL);
      return c;
    });
  }

  function hashName(name) {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // ---------- the sky ----------

  // A tall tile of dark violet nebula, repeating top to bottom. Kept under about
  // 35% brightness, so it never competes with the worlds.
  function nebula() {
    return once('nebula', () => {
      const W = 256;
      const H = 512;
      const c = canvas(W, H);
      const g = c.getContext('2d');
      const img = g.createImageData(W, H);
      const n = noise(5501, 16);
      const m = noise(7703, 16);
      const deep = [18, 15, 34];
      const violet = [61, 47, 92];
      const rose = [74, 38, 70];
      const teal = [26, 58, 70];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          // x and y both repeat: 16 cells over the width, 32 over the height.
          const a = fbm(n, x / 16, y / 16, 5);
          const b = fbm(m, x / 16 + 3.7, y / 16 + 1.3, 4);
          const cloud = clamp((a - 0.42) * 2.4, 0, 1);
          let col = mixc(deep, violet, cloud * 0.9);
          col = mixc(col, b > 0.55 ? rose : teal, clamp((b - 0.5) * 2, 0, 1) * cloud * 0.55);
          // Dust lanes: dark threads through the brightest parts.
          const lane = Math.abs(fbm(m, x / 8, y / 8, 3) - 0.5);
          if (lane < 0.05) col = mixc(col, deep, (0.05 - lane) * 12);
          img.data[i] = col[0];
          img.data[i + 1] = col[1];
          img.data[i + 2] = col[2];
          img.data[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      // Fine star dust, dim.
      const rand = rng(99);
      for (let i = 0; i < 260; i++) {
        const v = 90 + rand() * 80;
        g.fillStyle = `rgba(${v},${v},${v + 20},${0.4 + rand() * 0.5})`;
        g.fillRect(Math.floor(rand() * W), Math.floor(rand() * H), 1, 1);
      }
      return c;
    });
  }

  // A far planet: banded, lit from the upper left, soft at the edge. 128 px.
  function planet(i) {
    return once(`planet-${i}`, () => {
      const S = 128;
      const c = canvas(S, S);
      const g = c.getContext('2d');
      const kinds = [
        [[92, 84, 128], [140, 128, 170]],
        [[70, 96, 120], [120, 150, 168]],
        [[120, 84, 96], [170, 128, 132]],
        [[88, 92, 104], [136, 138, 150]],
      ];
      const [a, b] = kinds[i % kinds.length];
      const img = g.createImageData(S, S);
      const n = noise(1200 + i * 17, 16);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const dx = (x - S / 2 + 0.5) / (S / 2);
          const dy = (y - S / 2 + 0.5) / (S / 2);
          const d2 = dx * dx + dy * dy;
          if (d2 > 1) continue;
          const j = (y * S + x) * 4;
          // Bands follow the latitude, bent by noise.
          const band = 0.5 + 0.5 * Math.sin(dy * (i % 2 ? 9 : 6) + fbm(n, x / 14, y / 30, 3) * 4);
          let col = mixc(a, b, band * 0.8);
          // Light from the upper left, a dark limb.
          const z = Math.sqrt(1 - d2);
          const lit = clamp(-dx * 0.55 - dy * 0.6 + z * 0.6, 0, 1);
          col = mixc([16, 12, 28], col, 0.2 + lit * 0.8);
          img.data[j] = col[0];
          img.data[j + 1] = col[1];
          img.data[j + 2] = col[2];
          img.data[j + 3] = Math.min(255, (1 - d2) * 2200);
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    });
  }

  // ---------- the earth below ----------
  // Spans x from -320 to 800 and y from 70 above the horizon to 300 below it,
  // in playfield units at two pixels each. Its top edge is at horizon - 70.
  const EARTH = { left: -320, width: 1120, above: 70, depth: 300, px: 2 };

  function earth(ground, lands, burns) {
    return once('earth', () => {
      const P = EARTH.px;
      const c = canvas(EARTH.width * P, (EARTH.above + EARTH.depth) * P);
      const g = c.getContext('2d');
      g.scale(P, P);
      g.translate(-EARTH.left, EARTH.above);   // now the horizon top (at x = ground.x) is y = 0
      const { x, radius } = ground;
      const cy = radius;
      const arcTop = (px) => cy - Math.sqrt(Math.max(0, radius * radius - (px - x) * (px - x)));

      // The air above the horizon: a wide soft blue, then a thin bright band.
      const air = g.createRadialGradient(x, cy, radius - 6, x, cy, radius + 64);
      air.addColorStop(0, 'rgba(150,204,255,0.6)');
      air.addColorStop(0.12, 'rgba(110,170,240,0.4)');
      air.addColorStop(0.4, 'rgba(80,120,210,0.14)');
      air.addColorStop(1, 'rgba(80,120,210,0)');
      g.fillStyle = air;
      g.fillRect(EARTH.left, -EARTH.above, EARTH.width, EARTH.above + 40);

      g.save();
      g.beginPath();
      g.arc(x, cy, radius, 0, TAU);
      g.clip();
      // Sea: deep at the bottom, a lighter band where the light grazes the curve.
      const sea = g.createLinearGradient(0, 0, 0, 280);
      sea.addColorStop(0, '#4f8dbb');
      sea.addColorStop(0.08, '#2f6a98');
      sea.addColorStop(0.3, '#1d4570');
      sea.addColorStop(1, '#0a1626');
      g.fillStyle = sea;
      g.fillRect(EARTH.left, -10, EARTH.width, EARTH.depth + 10);
      // Sun glint on the water, upper left.
      const glint = g.createRadialGradient(80, 18, 0, 80, 18, 260);
      glint.addColorStop(0, 'rgba(220,236,255,0.22)');
      glint.addColorStop(1, 'rgba(220,236,255,0)');
      g.fillStyle = glint;
      g.fillRect(EARTH.left, -10, EARTH.width, 300);
      overlayGrime(g, EARTH.left, 0, EARTH.width, EARTH.depth, 0.12);

      // Land: shallow water round the coast, the land, darker hills inside it.
      const n = noise(4242, 16);
      const blob = (land, i, grow) => {
        const ly = arcTop(land.x) + land.d;
        g.beginPath();
        for (let j = 0; j <= 48; j++) {
          const a = (j / 48) * TAU;
          const wob = 0.62 + fbm(n, Math.cos(a) * 2 + i * 3.1, Math.sin(a) * 2 + i * 1.7, 3) * 0.8;
          const px = land.x + Math.cos(a) * land.w * wob * grow;
          const py = ly + Math.sin(a) * land.w * 0.26 * wob * grow + land.w * 0.12;
          if (j === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        return ly;
      };
      lands.forEach((land, i) => {
        blob(land, i, 1.12);
        g.fillStyle = 'rgba(96,170,190,0.3)';
        g.fill();
      });
      lands.forEach((land, i) => {
        const ly = blob(land, i, 1);
        const base = hex(land.c);
        const fill = g.createLinearGradient(land.x - land.w, ly - 20, land.x + land.w, ly + 40);
        fill.addColorStop(0, rgba(mixc(base, [190, 190, 140], 0.25), 1));
        fill.addColorStop(1, rgba(mixc(base, [30, 30, 20], 0.35), 1));
        g.fillStyle = fill;
        g.fill();
        g.save();
        g.clip();
        overlayGrime(g, land.x - land.w * 1.6, ly - 60, land.w * 3.2, 120, 0.5);
        // Hills: darker soft spots inside.
        for (let k = 0; k < 5; k++) {
          const hx = land.x + (hash2(i, k, 1) - 0.5) * land.w * 1.2;
          const hy = ly + (hash2(i, k, 2) - 0.3) * land.w * 0.22;
          const hr = land.w * (0.12 + hash2(i, k, 3) * 0.18);
          const hill = g.createRadialGradient(hx - hr * 0.3, hy - hr * 0.3, 0, hx, hy, hr);
          hill.addColorStop(0, 'rgba(210,200,150,0.16)');
          hill.addColorStop(0.6, 'rgba(40,40,24,0.22)');
          hill.addColorStop(1, 'rgba(40,40,24,0)');
          g.fillStyle = hill;
          g.beginPath();
          g.ellipse(hx, hy, hr, hr * 0.4, 0, 0, TAU);
          g.fill();
        }
        g.restore();
      });
      // Burn scars round the wildfires: charred ground with a glowing edge.
      burns.forEach((b, i) => {
        const by = arcTop(b.x) + b.d;
        const glow = g.createRadialGradient(b.x, by, 4, b.x, by, 46);
        glow.addColorStop(0, 'rgba(255,140,60,0.5)');
        glow.addColorStop(0.4, 'rgba(255,90,40,0.18)');
        glow.addColorStop(1, 'rgba(255,90,40,0)');
        g.fillStyle = glow;
        g.beginPath();
        g.ellipse(b.x, by, 46, 13, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(30,16,14,0.75)';
        g.beginPath();
        g.ellipse(b.x + 2, by + 1, 22 + hash2(i, 0, 4) * 10, 5.5, 0, 0, TAU);
        g.fill();
      });
      // Cloud: long soft streaks following the curve, thicker in a few swirls.
      for (let i = 0; i < 26; i++) {
        const cx = EARTH.left + hash2(i, 9, 5) * EARTH.width;
        const cyy = arcTop(cx) + 6 + hash2(i, 9, 6) * 120;
        const w = 30 + hash2(i, 9, 7) * 90;
        const k = 1 - (cyy - arcTop(cx)) / 160;
        g.fillStyle = `rgba(236,242,250,${0.1 + 0.18 * k})`;
        g.beginPath();
        g.ellipse(cx, cyy, w, 3 + hash2(i, 9, 8) * 5, -0.04 + (cx - x) * 0.0004, 0, TAU);
        g.fill();
      }
      // The ball turns away from the light: darker lower down.
      const deep = g.createLinearGradient(0, 30, 0, 300);
      deep.addColorStop(0, 'rgba(10,8,20,0)');
      deep.addColorStop(1, 'rgba(10,8,20,0.8)');
      g.fillStyle = deep;
      g.fillRect(EARTH.left, 30, EARTH.width, 280);
      // Haze along the limb, inside the curve.
      g.restore();
      g.save();
      g.beginPath();
      g.arc(x, cy, radius, 0, TAU);
      g.clip();
      const haze = g.createRadialGradient(x, cy, radius - 26, x, cy, radius);
      haze.addColorStop(0, 'rgba(140,196,255,0)');
      haze.addColorStop(1, 'rgba(160,210,255,0.42)');
      g.fillStyle = haze;
      g.fillRect(EARTH.left, -10, EARTH.width, 60);
      g.restore();
      // The bright rim of the air, strongest towards the light.
      const rim = g.createLinearGradient(EARTH.left, 0, EARTH.left + EARTH.width, 0);
      rim.addColorStop(0, 'rgba(200,232,255,0.3)');
      rim.addColorStop(0.35, 'rgba(210,236,255,0.95)');
      rim.addColorStop(0.7, 'rgba(190,226,255,0.6)');
      rim.addColorStop(1, 'rgba(190,226,255,0.2)');
      g.strokeStyle = rim;
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(x, cy, radius - 1, Math.PI * 1.25, Math.PI * 1.75);
      g.stroke();
      return c;
    });
  }

  function hash2(a, b, c) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // ---------- the bar ----------
  // Same sizes and anchors as the art bible's files: the room is 1440 x 1024 with
  // the counter top line at y = 640, the porthole a hole on the right.
  const ROOM = { w: 1440, h: 1024, counter: 640, port: { x: 1080, y: 300, r: 150 }, lamp: { x: 720, y: 96 } };

  function room() {
    return once('room', () => {
      const c = canvas(ROOM.w, ROOM.h);
      const g = c.getContext('2d');
      const W = ROOM.w;
      const CT = ROOM.counter;
      // Back wall: gunmetal panels, cooler and darker away from the lamp.
      const wall = g.createLinearGradient(0, 0, 0, CT + 200);
      wall.addColorStop(0, '#171a2a');
      wall.addColorStop(0.5, '#262b40');
      wall.addColorStop(1, '#1d2134');
      g.fillStyle = wall;
      g.fillRect(0, 0, W, ROOM.h);
      // Panels with bevelled edges: light catches the top, shadow under the bottom.
      for (let row = 0; row < 3; row++) {
        const y0 = 150 + row * 170;
        for (let x0 = -40 + (row % 2) * 90; x0 < W; x0 += 180) {
          const w = 172;
          const h = 162;
          g.fillStyle = row === 1 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
          g.fillRect(x0, y0, w, h);
          g.fillStyle = 'rgba(200,210,255,0.07)';
          g.fillRect(x0, y0, w, 2);
          g.fillStyle = 'rgba(4,4,12,0.45)';
          g.fillRect(x0, y0 + h - 3, w, 3);
          g.fillRect(x0 + w - 2, y0, 2, h);
          g.fillStyle = 'rgba(190,200,230,0.22)';
          for (const [rx, ry] of [[8, 8], [w - 10, 8], [8, h - 11], [w - 10, h - 11]]) {
            g.beginPath();
            g.arc(x0 + rx, y0 + ry, 2.6, 0, TAU);
            g.fill();
          }
        }
      }
      overlayGrime(g, 0, 0, W, ROOM.h, 0.6);

      // Ceiling: a dark band with two pipes and brass clamps.
      const ceil = g.createLinearGradient(0, 0, 0, 150);
      ceil.addColorStop(0, '#0e0f1b');
      ceil.addColorStop(1, '#1a1d2e');
      g.fillStyle = ceil;
      g.fillRect(0, 0, W, 150);
      for (const [py, pr] of [[70, 16], [118, 10]]) {
        const pipe = g.createLinearGradient(0, py - pr, 0, py + pr);
        pipe.addColorStop(0, '#5a6280');
        pipe.addColorStop(0.35, '#3c4360');
        pipe.addColorStop(1, '#141626');
        g.fillStyle = pipe;
        g.fillRect(0, py - pr, W, pr * 2);
        for (let x = 60 + py; x < W; x += 260) {
          const clampG = g.createLinearGradient(0, py - pr - 3, 0, py + pr + 3);
          clampG.addColorStop(0, '#b48a46');
          clampG.addColorStop(1, '#4a3418');
          g.fillStyle = clampG;
          g.fillRect(x, py - pr - 3, 14, pr * 2 + 6);
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, 148, W, 6);

      // Warm wash from the lamp on the back wall; cool from the porthole; a thin
      // pink from the neon on the left.
      const warm = g.createRadialGradient(ROOM.lamp.x, CT - 120, 20, ROOM.lamp.x, CT - 120, 560);
      warm.addColorStop(0, 'rgba(255,207,134,0.3)');
      warm.addColorStop(1, 'rgba(255,207,134,0)');
      g.fillStyle = warm;
      g.fillRect(0, 0, W, ROOM.h);
      const cool = g.createRadialGradient(ROOM.port.x, ROOM.port.y, ROOM.port.r, ROOM.port.x, ROOM.port.y, ROOM.port.r + 300);
      cool.addColorStop(0, 'rgba(127,182,255,0.22)');
      cool.addColorStop(1, 'rgba(127,182,255,0)');
      g.fillStyle = cool;
      g.fillRect(0, 0, W, ROOM.h);
      const pink = g.createRadialGradient(140, 380, 10, 140, 380, 320);
      pink.addColorStop(0, 'rgba(255,111,177,0.12)');
      pink.addColorStop(1, 'rgba(255,111,177,0)');
      g.fillStyle = pink;
      g.fillRect(0, 0, W, ROOM.h);

      // The back bar: a dark wood frame with a smoky mirror and two shelves.
      const bx = 200;
      const bw = 640;
      const by = 250;
      const bh = CT - by;
      g.fillStyle = '#2a1914';
      g.fillRect(bx - 22, by - 26, bw + 44, bh + 26);
      const mirror = g.createLinearGradient(bx, by, bx + bw, by + bh);
      mirror.addColorStop(0, '#2a3248');
      mirror.addColorStop(0.45, '#151a28');
      mirror.addColorStop(0.55, '#1d2436');
      mirror.addColorStop(1, '#0e111c');
      g.fillStyle = mirror;
      g.fillRect(bx, by, bw, bh);
      g.fillStyle = 'rgba(200,220,255,0.06)';
      g.beginPath();
      g.moveTo(bx + 80, by);
      g.lineTo(bx + 170, by);
      g.lineTo(bx + 20, by + bh);
      g.lineTo(bx - 70 + 0, by + bh);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(200,155,74,0.8)';
      g.fillRect(bx - 22, by - 26, bw + 44, 5);
      const shelves = [by + 120, by + 270];
      const rand = rng(77);
      shelves.forEach((sy, si) => {
        // Bottles in uneven groups, four shapes, most dark, a few lit.
        let x = bx + 24 + si * 30;
        while (x < bx + bw - 30) {
          const group = 2 + Math.floor(rand() * 3);
          for (let k = 0; k < group && x < bx + bw - 30; k++) {
            const kind = Math.floor(rand() * 4);
            const h = [70, 92, 56, 80][kind] + rand() * 14;
            const w = [26, 20, 34, 22][kind];
            const lit = rand() < 0.16;
            const hue = [[143, 211, 199], [255, 207, 134], [196, 170, 255], [170, 220, 150]][Math.floor(rand() * 4)];
            const body = mixc([30, 26, 40], hue, lit ? 0.7 : 0.28);
            const glass = g.createLinearGradient(x, 0, x + w, 0);
            glass.addColorStop(0, rgba(mixc(body, [255, 255, 255], 0.18), 0.95));
            glass.addColorStop(0.4, rgba(body, 0.95));
            glass.addColorStop(1, rgba(mixc(body, [0, 0, 0], 0.5), 0.95));
            g.fillStyle = glass;
            g.beginPath();
            const neck = kind === 2 ? 0.3 : 0.38;
            g.moveTo(x, sy);
            g.lineTo(x, sy - h * 0.62);
            g.quadraticCurveTo(x, sy - h * 0.74, x + w * (0.5 - neck / 2), sy - h * 0.8);
            g.lineTo(x + w * (0.5 - neck / 2), sy - h);
            g.lineTo(x + w * (0.5 + neck / 2), sy - h);
            g.lineTo(x + w * (0.5 + neck / 2), sy - h * 0.8);
            g.quadraticCurveTo(x + w, sy - h * 0.74, x + w, sy - h * 0.62);
            g.lineTo(x + w, sy);
            g.closePath();
            g.fill();
            g.fillStyle = 'rgba(255,255,255,0.35)';
            g.fillRect(x + 4, sy - h * 0.58, 2.5, h * 0.42);
            if (lit) {
              const halo = g.createRadialGradient(x + w / 2, sy - h * 0.35, 2, x + w / 2, sy - h * 0.35, 46);
              halo.addColorStop(0, rgba(hue, 0.3));
              halo.addColorStop(1, rgba(hue, 0));
              g.fillStyle = halo;
              g.fillRect(x + w / 2 - 46, sy - h * 0.35 - 46, 92, 92);
            }
            x += w + 6 + rand() * 6;
          }
          x += 26 + rand() * 40;
        }
        // The shelf: dark wood with a brass lip and a shadow under it.
        g.fillStyle = '#4a2c20';
        g.fillRect(bx - 10, sy, bw + 20, 12);
        g.fillStyle = 'rgba(200,155,74,0.55)';
        g.fillRect(bx - 10, sy, bw + 20, 2.5);
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(bx - 10, sy + 12, bw + 20, 10);
      });
      overlayGrime(g, bx - 22, by - 26, bw + 44, bh + 26, 0.35);

      // A coat of dark over everything far from the lamp, so the room has depth.
      const fall = g.createRadialGradient(ROOM.lamp.x, CT - 160, 200, ROOM.lamp.x, CT - 160, 900);
      fall.addColorStop(0, 'rgba(10,8,20,0)');
      fall.addColorStop(1, 'rgba(10,8,20,0.55)');
      g.fillStyle = fall;
      g.fillRect(0, 0, W, ROOM.h);

      // Porthole: a heavy steel ring with a brass trim and bolts, glass cut out.
      const P = ROOM.port;
      const ring = g.createRadialGradient(P.x - 30, P.y - 30, P.r * 0.8, P.x, P.y, P.r + 46);
      ring.addColorStop(0, '#525a78');
      ring.addColorStop(0.6, '#2b3045');
      ring.addColorStop(1, '#131624');
      g.fillStyle = ring;
      g.beginPath();
      g.arc(P.x, P.y, P.r + 42, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(127,182,255,0.35)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(P.x, P.y, P.r + 40, Math.PI * 1.1, Math.PI * 1.6);
      g.stroke();
      g.fillStyle = '#7f6232';
      g.beginPath();
      g.arc(P.x, P.y, P.r + 10, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(230,190,120,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(P.x, P.y, P.r + 8, Math.PI * 1.05, Math.PI * 1.7);
      g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const bx2 = P.x + Math.cos(a) * (P.r + 27);
        const by2 = P.y + Math.sin(a) * (P.r + 27);
        g.fillStyle = '#0d0f1a';
        g.beginPath();
        g.arc(bx2 + 1.5, by2 + 1.5, 6, 0, TAU);
        g.fill();
        g.fillStyle = '#6f7894';
        g.beginPath();
        g.arc(bx2, by2, 5.5, 0, TAU);
        g.fill();
      }
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(P.x, P.y, P.r, 0, TAU);
      g.fill();
      g.globalCompositeOperation = 'source-over';
      // A faint reflection on the glass (half see-through, over the view outside).
      g.save();
      g.beginPath();
      g.arc(P.x, P.y, P.r, 0, TAU);
      g.clip();
      g.fillStyle = 'rgba(200,225,255,0.08)';
      g.beginPath();
      g.moveTo(P.x - P.r, P.y - 20);
      g.lineTo(P.x - 20, P.y - P.r);
      g.lineTo(P.x + 30, P.y - P.r);
      g.lineTo(P.x - P.r, P.y + 30);
      g.closePath();
      g.fill();
      const inner = g.createRadialGradient(P.x, P.y, P.r * 0.75, P.x, P.y, P.r);
      inner.addColorStop(0, 'rgba(0,0,0,0)');
      inner.addColorStop(1, 'rgba(0,0,0,0.5)');
      g.fillStyle = inner;
      g.fillRect(P.x - P.r, P.y - P.r, P.r * 2, P.r * 2);
      g.restore();

      // The pendant lamp: cord, a dark brass shade, the bulb's lit underside.
      const L = ROOM.lamp;
      g.strokeStyle = '#2a2d3e';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(L.x, 150);
      g.lineTo(L.x, L.y - 40);
      g.stroke();
      g.strokeStyle = '#1a1c2a';
      g.beginPath();
      g.moveTo(L.x, 0);
      g.lineTo(L.x, 150);
      g.stroke();
      const shadeG = g.createLinearGradient(L.x - 70, 0, L.x + 70, 0);
      shadeG.addColorStop(0, '#3a2a18');
      shadeG.addColorStop(0.35, '#a07a3c');
      shadeG.addColorStop(1, '#2a1e12');
      g.fillStyle = shadeG;
      g.beginPath();
      g.moveTo(L.x - 22, L.y - 44);
      g.lineTo(L.x + 22, L.y - 44);
      g.lineTo(L.x + 72, L.y);
      g.lineTo(L.x - 72, L.y);
      g.closePath();
      g.fill();
      const bulb = g.createRadialGradient(L.x, L.y, 2, L.x, L.y, 60);
      bulb.addColorStop(0, 'rgba(255,244,214,1)');
      bulb.addColorStop(0.3, 'rgba(255,207,134,0.7)');
      bulb.addColorStop(1, 'rgba(255,207,134,0)');
      g.fillStyle = bulb;
      g.beginPath();
      g.ellipse(L.x, L.y, 66, 14, 0, 0, TAU);
      g.fill();

      // Floor in front of the counter, plates with faint joins, one lamp reflection.
      const floor = g.createLinearGradient(0, CT + 240, 0, ROOM.h);
      floor.addColorStop(0, '#1b1d2e');
      floor.addColorStop(1, '#120f22');
      g.fillStyle = floor;
      g.fillRect(0, CT + 240, W, ROOM.h - CT - 240);
      const shine = g.createRadialGradient(L.x, CT + 330, 10, L.x, CT + 330, 360);
      shine.addColorStop(0, 'rgba(255,207,134,0.12)');
      shine.addColorStop(1, 'rgba(255,207,134,0)');
      g.fillStyle = shine;
      g.beginPath();
      g.ellipse(L.x, CT + 330, 360, 60, 0, 0, TAU);
      g.fill();
      // Top and bottom fade into the night colour, so code can fill past them.
      const topFade = g.createLinearGradient(0, 0, 0, 60);
      topFade.addColorStop(0, '#120f22');
      topFade.addColorStop(1, 'rgba(18,15,34,0)');
      g.fillStyle = topFade;
      g.fillRect(0, 0, W, 60);
      const botFade = g.createLinearGradient(0, ROOM.h - 140, 0, ROOM.h);
      botFade.addColorStop(0, 'rgba(18,15,34,0)');
      botFade.addColorStop(1, '#120f22');
      g.fillStyle = botFade;
      g.fillRect(0, ROOM.h - 140, W, 140);
      return c;
    });
  }

  // The counter, 1440 x 320, top edge at y = 24: worn wood with rings and
  // scratches, a brass rail, a riveted front with a dim neon strip, two stools.
  function counter() {
    return once('counter', () => {
      const W = 1440;
      const c = canvas(W, 320);
      const g = c.getContext('2d');
      const top = 24;
      // Front panel.
      const front = g.createLinearGradient(0, top + 36, 0, 300);
      front.addColorStop(0, '#2b3045');
      front.addColorStop(1, '#151827');
      g.fillStyle = front;
      g.fillRect(0, top + 36, W, 300 - top - 36);
      for (let x = 0; x < W; x += 240) {
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(x, top + 40, 3, 260);
        g.fillStyle = 'rgba(200,210,255,0.06)';
        g.fillRect(x + 3, top + 40, 2, 260);
        g.fillStyle = 'rgba(200,190,170,0.28)';
        for (let y = top + 72; y < 290; y += 44) {
          g.beginPath();
          g.arc(x + 20, y, 3, 0, TAU);
          g.arc(x + 220, y, 3, 0, TAU);
          g.fill();
        }
      }
      // Padded leather band under the top.
      const pad = g.createLinearGradient(0, top + 36, 0, top + 80);
      pad.addColorStop(0, '#8a2f3a');
      pad.addColorStop(0.5, '#6a222c');
      pad.addColorStop(1, '#3a1218');
      g.fillStyle = pad;
      g.fillRect(0, top + 36, W, 44);
      g.fillStyle = 'rgba(20,6,10,0.5)';
      for (let x = 40; x < W; x += 80) {
        g.beginPath();
        g.arc(x, top + 58, 3.2, 0, TAU);
        g.fill();
      }
      // A dim pink neon strip, with its glow on the panel.
      const neonY = top + 96;
      const glow = g.createLinearGradient(0, neonY - 14, 0, neonY + 22);
      glow.addColorStop(0, 'rgba(255,111,177,0)');
      glow.addColorStop(0.45, 'rgba(255,111,177,0.22)');
      glow.addColorStop(1, 'rgba(255,111,177,0)');
      g.fillStyle = glow;
      g.fillRect(0, neonY - 14, W, 36);
      g.fillStyle = 'rgba(255,170,210,0.8)';
      g.fillRect(0, neonY, W, 3);
      overlayGrime(g, 0, top + 36, W, 300, 0.5);
      // Brass foot rail.
      const rail = g.createLinearGradient(0, 246, 0, 262);
      rail.addColorStop(0, '#d8b06a');
      rail.addColorStop(0.5, '#8a6630');
      rail.addColorStop(1, '#3a2812');
      g.fillStyle = rail;
      g.fillRect(0, 246, W, 14);
      // The wooden top: lit along its front edge, grain, rings and scratches.
      const wood = g.createLinearGradient(0, top, 0, top + 36);
      wood.addColorStop(0, '#8a5a3c');
      wood.addColorStop(0.3, '#6b4430');
      wood.addColorStop(1, '#3a2218');
      g.fillStyle = wood;
      g.fillRect(0, top, W, 36);
      const rand = rng(31);
      g.strokeStyle = 'rgba(30,14,8,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 18; i++) {
        const y = top + 3 + rand() * 30;
        g.moveTo(0, y);
        for (let x = 0; x <= W; x += 60) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 1.6);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,220,180,0.1)';
      for (let i = 0; i < 6; i++) {
        const x = rand() * W;
        g.beginPath();
        g.ellipse(x, top + 10 + rand() * 12, 14, 4, 0, 0, TAU);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,230,190,0.35)';
      g.fillRect(0, top, W, 2.5);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(0, top + 36, W, 4);
      // Two stools, not mirrored: one tall and near, one a little turned.
      for (const [sx, sy, s] of [[300, 196, 1], [1180, 206, 0.9]]) {
        g.save();
        g.translate(sx, sy);
        g.scale(s, s);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.beginPath();
        g.ellipse(0, 120, 70, 12, 0, 0, TAU);
        g.fill();
        const pole = g.createLinearGradient(-8, 0, 8, 0);
        pole.addColorStop(0, '#d8b06a');
        pole.addColorStop(1, '#4a3418');
        g.fillStyle = pole;
        g.fillRect(-7, 10, 14, 112);
        g.strokeStyle = '#a07a3c';
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(0, 78, 44, 9, 0, 0, TAU);
        g.stroke();
        const seat = g.createLinearGradient(0, -22, 0, 22);
        seat.addColorStop(0, '#b0414f');
        seat.addColorStop(0.5, '#7a2a34');
        seat.addColorStop(1, '#3a1218');
        g.fillStyle = seat;
        g.beginPath();
        g.ellipse(0, 0, 70, 22, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,200,200,0.2)';
        g.beginPath();
        g.ellipse(-16, -8, 34, 6, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      return c;
    });
  }

  // The view out of the porthole, 512 x 512: stars, a thin air rim and the night
  // side of the earth with fires and smoke.
  function windowView() {
    return once('window', () => {
      const S = 512;
      const c = canvas(S, S);
      const g = c.getContext('2d');
      g.fillStyle = '#07060f';
      g.fillRect(0, 0, S, S);
      const rand = rng(1234);
      for (let i = 0; i < 160; i++) {
        const v = 140 + rand() * 115;
        g.fillStyle = `rgba(${v},${v},${v + 10},${0.4 + rand() * 0.6})`;
        const r = rand() < 0.1 ? 1.6 : 0.9;
        g.beginPath();
        g.arc(rand() * S, rand() * S * 0.7, r, 0, TAU);
        g.fill();
      }
      const ex = S * 0.62;
      const ey = S * 1.55;
      const er = S * 1.0;
      const air = g.createRadialGradient(ex, ey, er - 4, ex, ey, er + 40);
      air.addColorStop(0, 'rgba(120,180,255,0.7)');
      air.addColorStop(1, 'rgba(120,180,255,0)');
      g.fillStyle = air;
      g.fillRect(0, 0, S, S);
      const body = g.createRadialGradient(ex - er * 0.3, ey - er * 0.9, 10, ex, ey, er);
      body.addColorStop(0, '#2e5f88');
      body.addColorStop(0.5, '#142a44');
      body.addColorStop(1, '#070d18');
      g.fillStyle = body;
      g.beginPath();
      g.arc(ex, ey, er, 0, TAU);
      g.fill();
      g.save();
      g.beginPath();
      g.arc(ex, ey, er, 0, TAU);
      g.clip();
      for (let i = 0; i < 9; i++) {
        const fx = S * 0.1 + rand() * S * 0.9;
        const fy = ey - Math.sqrt(Math.max(0, er * er - (fx - ex) * (fx - ex))) + 10 + rand() * 70;
        const r = 10 + rand() * 22;
        const fire = g.createRadialGradient(fx, fy, 0, fx, fy, r);
        fire.addColorStop(0, 'rgba(255,211,107,0.95)');
        fire.addColorStop(0.3, 'rgba(255,138,42,0.6)');
        fire.addColorStop(1, 'rgba(255,77,31,0)');
        g.fillStyle = fire;
        g.beginPath();
        g.ellipse(fx, fy, r * 1.6, r * 0.5, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(40,30,40,0.35)';
        g.beginPath();
        g.ellipse(fx + 14, fy - 14, r * 1.3, r * 0.35, -0.2, 0, TAU);
        g.fill();
      }
      g.restore();
      g.strokeStyle = 'rgba(190,226,255,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(ex, ey, er - 1, Math.PI * 1.25, Math.PI * 1.75);
      g.stroke();
      return c;
    });
  }

  // The neon glass sign: a cocktail glass with a little planet as the olive.
  // 256 x 256; `on` false gives the dark tube.
  function neon(on) {
    return once(`neon-${on}`, () => {
      const S = 256;
      const c = canvas(S, S);
      const g = c.getContext('2d');
      const path = () => {
        g.beginPath();
        g.moveTo(70, 70);
        g.lineTo(186, 70);
        g.lineTo(128, 140);
        g.closePath();
        g.moveTo(128, 140);
        g.lineTo(128, 196);
        g.moveTo(96, 200);
        g.lineTo(160, 200);
        g.moveTo(170, 58);
        g.arc(158, 58, 12, 0, TAU);
        g.moveTo(140, 60);
        g.lineTo(178, 56);
      };
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // Mounting plate.
      g.fillStyle = 'rgba(20,18,30,0.7)';
      g.fillRect(48, 36, 160, 184);
      if (on) {
        for (const [w, a] of [[22, 0.12], [12, 0.3]]) {
          g.strokeStyle = `rgba(255,111,177,${a})`;
          g.lineWidth = w;
          path();
          g.stroke();
        }
      }
      g.strokeStyle = on ? '#ff8cc4' : '#5a3348';
      g.lineWidth = 6;
      path();
      g.stroke();
      g.strokeStyle = on ? '#ffe3f0' : '#7a4a60';
      g.lineWidth = 2;
      path();
      g.stroke();
      return c;
    });
  }

  // ---------- the station ----------
  // An original little bar station, seen from the front: a round hub under a
  // glass dome with the bar glowing inside, two solar wings, a docking ring
  // underneath, a neon glass on the hull. 256 x 256, soft frontal light.
  function station(lit) {
    return once(`station-${lit}`, () => {
      const S = 256;
      const c = canvas(S, S);
      const g = c.getContext('2d');
      const cx = S / 2;
      const cy = S / 2 + 6;
      // Solar wings on struts.
      for (const side of [-1, 1]) {
        g.fillStyle = '#3c4360';
        g.fillRect(side > 0 ? cx + 30 : cx - 62, cy - 4, 32, 8);
        const x0 = side > 0 ? cx + 60 : cx - 124;
        const wing = g.createLinearGradient(x0, cy - 26, x0, cy + 26);
        wing.addColorStop(0, '#3a5a8a');
        wing.addColorStop(0.5, '#22385e');
        wing.addColorStop(1, '#162540');
        g.fillStyle = wing;
        g.fillRect(x0, cy - 24, 64, 48);
        g.strokeStyle = 'rgba(160,200,240,0.4)';
        g.lineWidth = 1.2;
        g.beginPath();
        for (let k = 1; k < 4; k++) {
          g.moveTo(x0 + k * 16, cy - 24);
          g.lineTo(x0 + k * 16, cy + 24);
        }
        g.moveTo(x0, cy);
        g.lineTo(x0 + 64, cy);
        g.stroke();
        g.strokeStyle = '#141626';
        g.lineWidth = 2;
        g.strokeRect(x0, cy - 24, 64, 48);
      }
      // Docking ring under the hub.
      g.fillStyle = '#1f2336';
      g.beginPath();
      g.ellipse(cx, cy + 44, 30, 10, 0, 0, TAU);
      g.fill();
      g.strokeStyle = lit ? '#8fd3c7' : '#3c4360';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(cx, cy + 44, 26, 8, 0, 0, TAU);
      g.stroke();
      // The hub.
      const hull = g.createRadialGradient(cx - 10, cy - 6, 6, cx, cy + 10, 52);
      hull.addColorStop(0, '#b8bfd2');
      hull.addColorStop(0.5, '#6a7290');
      hull.addColorStop(1, '#2b3045');
      g.fillStyle = hull;
      g.beginPath();
      g.ellipse(cx, cy + 10, 48, 30, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#c89b4a';
      g.fillRect(cx - 48, cy + 6, 96, 4);
      // Little windows round the hull.
      g.fillStyle = lit ? '#ffcf86' : '#2b3045';
      for (let k = -3; k <= 3; k++) {
        g.beginPath();
        g.arc(cx + k * 12, cy + 20, 2.6, 0, TAU);
        g.fill();
      }
      // The glass dome with the bar glowing inside.
      const dome = g.createRadialGradient(cx - 10, cy - 26, 4, cx, cy - 6, 40);
      if (lit) {
        dome.addColorStop(0, 'rgba(255,240,200,0.95)');
        dome.addColorStop(0.5, 'rgba(255,170,90,0.75)');
        dome.addColorStop(1, 'rgba(140,60,90,0.7)');
      } else {
        dome.addColorStop(0, 'rgba(180,200,230,0.6)');
        dome.addColorStop(1, 'rgba(40,50,80,0.85)');
      }
      g.fillStyle = dome;
      g.beginPath();
      g.ellipse(cx, cy + 4, 36, 36, 0, Math.PI, TAU);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(230,240,255,0.5)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy + 4, 33, Math.PI * 1.15, Math.PI * 1.45);
      g.stroke();
      // Neon glass on the hull front.
      g.strokeStyle = lit ? '#ff8cc4' : '#6a3a52';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(cx + 22, cy + 14);
      g.lineTo(cx + 34, cy + 14);
      g.lineTo(cx + 28, cy + 21);
      g.closePath();
      g.moveTo(cx + 28, cy + 21);
      g.lineTo(cx + 28, cy + 26);
      g.stroke();
      return c;
    });
  }

  return { EARTH, ROOM, bloom, bud, shade, nebula, planet, earth, room, counter, windowView, neon, station, grime };
})();
