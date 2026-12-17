'use strict';

// Pre-rendered art (WebP files in art/), loaded in the background.
// Nothing waits for it: until a file has loaded, or if it never does, the game
// draws its own vector version instead. Each picture is scaled once to the size
// it is shown at (an offscreen canvas per size) and then drawn 1:1, so frames
// stay cheap: no per-frame resampling of big images, no shadowBlur, no filters.
//
// Sheets have a JSON file beside them listing frames: name, x, y, w, h and a
// pivot in pixels. The reader accepts the usual shapes of that file (see readFrames).
const Art = (() => {
  const DIR = 'art/';
  // name: [has JSON, fallback frame grid [columns, rows, names] when the JSON is missing].
  // A sheet with a JSON but no grid cannot be cut up without it: if the JSON does
  // not load, the sheet counts as missing and the code-drawn version is used.
  const FILES = {
    bar_window_view: [false],
    bar_room: [true, null, 'optional'],   // the JSON only says where the porthole, neon and lamp are
    bar_counter: [false],
    bar_neon: [true, [2, 1, ['on', 'off']]],
    keeper: [true],
    astro_bar: [true, [4, 3, ['idle1', 'idle2', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'walk6', 'wave', 'cheer', 'look_up', 'nozzle_glow']]],
    astro_flight: [true, [8, 1, ['crouch', 'leap', 'stretch', 'tuck_left', 'tuck_right', 'land', 'flail1', 'flail2']]],
    station: [false],
    station_lights: [true, [4, 1, ['window', 'nav_red', 'nav_green', 'dock']]],
    // 256 px cells, 8 to a row: bloomed surfaces, dormant buds, then the overlays.
    worlds: [true, [8, 4, [
      'bloom1', 'bloom2', 'bloom3', 'bloom4', '', '', '', '',
      'bud1', 'bud2', 'bud3', 'bud4', '', '', '', '',
      'crack1', 'crack2', 'crack3', 'shade', 'rim', '', '', '',
    ]]],
    earth_horizon: [false],
    fire: [true],
    sky_nebula: [false],
    sky_far: [false],
  };

  const sheets = {};
  let cache = new Map();
  let cacheBytes = 0;
  const CACHE_LIMIT = 48e6;   // device pixels * 4 bytes, about 48 MB of scaled copies at most

  function num(v, d) {
    return typeof v === 'number' && isFinite(v) ? v : d;
  }

  // One frame entry, whatever its key names are.
  function readFrame(name, f) {
    if (!f || typeof f !== 'object') return null;
    const r = f.frame && typeof f.frame === 'object' ? f.frame : f;   // TexturePacker style
    const x = num(r.x, 0);
    const y = num(r.y, 0);
    const w = num(r.w, num(r.width, 0));
    const h = num(r.h, num(r.height, 0));
    if (!w || !h) return null;
    let px = w / 2;
    let py = h / 2;
    const p = f.pivot;
    if (Array.isArray(p)) { px = num(p[0], px); py = num(p[1], py); }
    else if (p && typeof p === 'object') { px = num(p.x, px); py = num(p.y, py); }
    px = num(f.px, num(f.pivotX, num(f.pivot_x, px)));
    py = num(f.py, num(f.pivotY, num(f.pivot_y, py)));
    // Pivots given as 0..1 fractions are turned into pixels.
    if (px > 0 && px <= 1 && py > 0 && py <= 1 && w > 2 && h > 2 && (f.pivotUnit === 'fraction' || (px !== Math.round(px) || py !== Math.round(py)))) {
      px *= w;
      py *= h;
    }
    // Where the frame belongs on its base picture (body or station pixels), if given.
    const at = f.at || f.anchor || f.offset || f.pos;
    let ax;
    let ay;
    if (Array.isArray(at)) { ax = num(at[0], undefined); ay = num(at[1], undefined); }
    else if (at && typeof at === 'object') { ax = num(at.x, undefined); ay = num(at.y, undefined); }
    // Or the frame's centre in the 3D scene (metres, x right and z up), as the
    // Blender scripts write it; art users turn that into pixels with the sheet's scale.
    const cx = num(f.cx, undefined);
    const cz = num(f.cz, undefined);
    return { name, x, y, w, h, px, py, ax, ay, cx, cz };
  }

  function readFrames(meta) {
    const out = {};
    const list = Array.isArray(meta) ? meta : meta && (meta.frames || meta.sprites || meta);
    if (Array.isArray(list)) {
      for (const f of list) {
        const name = f && (f.name || f.filename || f.id);
        const frame = name && readFrame(String(name).replace(/\.(png|webp)$/, ''), f);
        if (frame) out[frame.name] = frame;
      }
    } else if (list && typeof list === 'object') {
      for (const key of Object.keys(list)) {
        const value = list[key];
        const frame = readFrame(key.replace(/\.(png|webp)$/, ''), value);
        if (frame) out[frame.name] = frame;
        else if (value && typeof value === 'object' && !Array.isArray(value)) {
          // Groups: { lids: { half: {...}, closed: {...} } }
          for (const sub of Object.keys(value)) {
            const inner = readFrame(`${key}_${sub}`, value[sub]);
            if (inner) out[inner.name] = inner;
          }
        }
      }
    }
    return out;
  }

  function gridFrames(img, grid) {
    const [cols, rows, names] = grid;
    const w = Math.floor(img.naturalWidth / cols);
    const h = Math.floor(img.naturalHeight / rows);
    const out = {};
    names.forEach((name, i) => {
      if (name) out[name] ={ name, x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h, px: w / 2, py: h / 2 };
    });
    return out;
  }

  function load(name) {
    const [hasJson, grid, optional] = FILES[name];
    const sheet = { name, img: null, ready: false, failed: false, frames: null, meta: null };
    sheets[name] = sheet;
    const img = new Image();
    img.decoding = 'async';
    const json = hasJson
      ? fetch(`${DIR}${name}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null);
    img.onload = () => {
      json.then((meta) => {
        sheet.meta = meta;
        let frames = meta ? readFrames(meta) : null;
        if ((!frames || !Object.keys(frames).length) && grid) frames = gridFrames(img, grid);
        if (hasJson && !grid && !optional && (!frames || !Object.keys(frames).length)) {
          sheet.failed = true;
          return;
        }
        if (!frames || !Object.keys(frames).length) {
          frames = { full: { name: 'full', x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight, px: img.naturalWidth / 2, py: img.naturalHeight / 2 } };
        }
        sheet.frames = frames;
        sheet.img = img;
        sheet.ready = true;
      });
    };
    img.onerror = () => { sheet.failed = true; };
    img.src = `${DIR}${name}.webp`;
  }

  for (const name of Object.keys(FILES)) load(name);

  function ready(name) {
    const s = sheets[name];
    return !!(s && s.ready);
  }

  // A frame by name; tries group spellings too ("lids_half", "lids/half", "lids-half", "half").
  function frame(name, key) {
    const s = sheets[name];
    if (!s || !s.ready) return null;
    const f = s.frames;
    if (!key) return f.full || f[Object.keys(f)[0]];
    if (f[key]) return f[key];
    // Each lookup is worked out once and remembered, hit or miss.
    if (!s.found) s.found = new Map();
    if (s.found.has(key)) return s.found.get(key);
    const parts = key.split('_');
    const alt = [
      key.replace('_', '/'), key.replace('_', '-'), key.replace(/_/g, '/'), key.replace(/_/g, '-'),
      parts.slice(1).join('_'), parts.slice(2).join('_'), key.replace(/_?(\d+)$/, '$1'),
    ];
    let hit = null;
    for (const k of alt) {
      if (k && f[k]) {
        hit = f[k];
        break;
      }
    }
    s.found.set(key, hit);
    return hit;
  }

  function meta(name) {
    const s = sheets[name];
    return s && s.ready ? s.meta : null;
  }

  // The frame scaled to pw x ph device pixels, made once and kept.
  function scaled(sheet, fr, pw, ph) {
    const key = `${sheet.name}|${fr.name}|${pw}|${ph}`;
    let c = cache.get(key);
    if (c) return c;
    if (cacheBytes > CACHE_LIMIT) {
      cache = new Map();
      cacheBytes = 0;
    }
    c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // Big downscales go in halving steps, so thin edges do not shimmer.
    let src = sheet.img;
    let sx = fr.x;
    let sy = fr.y;
    let sw = fr.w;
    let sh = fr.h;
    while (sw > pw * 2.2 && sh > ph * 2.2) {
      const step = document.createElement('canvas');
      step.width = Math.ceil(sw / 2);
      step.height = Math.ceil(sh / 2);
      const sg = step.getContext('2d');
      sg.imageSmoothingQuality = 'high';
      sg.drawImage(src, sx, sy, sw, sh, 0, 0, step.width, step.height);
      src = step;
      sx = 0;
      sy = 0;
      sw = step.width;
      sh = step.height;
    }
    g.drawImage(src, sx, sy, sw, sh, 0, 0, pw, ph);
    cache.set(key, c);
    cacheBytes += pw * ph * 4;
    return c;
  }

  // Draws a frame with its pivot at (x, y), in the units of the current transform.
  // unit: how many of those units one source pixel covers. dev: device pixels per unit.
  // Returns false if the art is not there, so the caller can draw its fallback.
  function draw(ctx, name, key, x, y, unit, dev, flip) {
    const fr = frame(name, key);
    if (!fr) return false;
    const sheet = sheets[name];
    const w = fr.w * unit;
    const h = fr.h * unit;
    const pw = Math.max(1, Math.round(w * dev));
    const ph = Math.max(1, Math.round(h * dev));
    const img = pw * ph > 6e6 ? null : scaled(sheet, fr, pw, ph);
    if (flip) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(-1, 1);
      if (img) ctx.drawImage(img, -fr.px * unit, -fr.py * unit, w, h);
      else ctx.drawImage(sheet.img, fr.x, fr.y, fr.w, fr.h, -fr.px * unit, -fr.py * unit, w, h);
      ctx.restore();
    } else if (img) {
      ctx.drawImage(img, x - fr.px * unit, y - fr.py * unit, w, h);
    } else {
      ctx.drawImage(sheet.img, fr.x, fr.y, fr.w, fr.h, x - fr.px * unit, y - fr.py * unit, w, h);
    }
    return true;
  }

  // The same for a picture made in code (a canvas): drawn at x, y (top left), w x h
  // units, through a scaled copy. id names the picture in the cache.
  function drawCanvas(ctx, id, src, x, y, w, h, dev) {
    const pw = Math.max(1, Math.round(w * dev));
    const ph = Math.max(1, Math.round(h * dev));
    if (pw * ph > 6e6) {
      ctx.drawImage(src, x, y, w, h);
      return;
    }
    const fr = { name: 'full', x: 0, y: 0, w: src.naturalWidth || src.width, h: src.naturalHeight || src.height };
    ctx.drawImage(scaled({ name: id, img: src }, fr, pw, ph), x, y, w, h);
  }

  // The whole loaded picture (for files without frames), or null.
  function image(name) {
    const s = sheets[name];
    return s && s.ready ? s.img : null;
  }

  // Width and height of the whole picture, or null before it has loaded.
  function size(name) {
    const s = sheets[name];
    return s && s.ready ? { w: s.img.naturalWidth, h: s.img.naturalHeight } : null;
  }

  // The same frame as a flat silhouette in one colour (rgb "r,g,b"), for rims and
  // outlines. The tinted sheet is made once per colour.
  const tints = new Map();
  function drawTinted(ctx, name, key, x, y, unit, dev, rgb) {
    const fr = frame(name, key);
    if (!fr) return false;
    const id = `${name}#${rgb}`;
    let sheet = tints.get(id);
    if (!sheet) {
      const src = sheets[name].img;
      const c = document.createElement('canvas');
      c.width = src.naturalWidth;
      c.height = src.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = `rgb(${rgb})`;
      g.fillRect(0, 0, c.width, c.height);
      sheet = { name: id, img: c };
      tints.set(id, sheet);
    }
    const w = fr.w * unit;
    const h = fr.h * unit;
    const img = scaled(sheet, fr, Math.max(1, Math.round(w * dev)), Math.max(1, Math.round(h * dev)));
    ctx.drawImage(img, x - fr.px * unit, y - fr.py * unit, w, h);
    return true;
  }

  // Throws away the scaled copies, e.g. after the window changed size.
  function reset() {
    cache = new Map();
    cacheBytes = 0;
  }

  // Soft round glow sprites, made once per colour and drawn with 'lighter'.
  const glows = new Map();
  function glow(rgb) {
    let c = glows.get(rgb);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${rgb},1)`);
    grad.addColorStop(0.25, `rgba(${rgb},0.55)`);
    grad.addColorStop(0.6, `rgba(${rgb},0.16)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glows.set(rgb, c);
    return c;
  }

  return { ready, frame, meta, draw, drawTinted, drawCanvas, image, size, reset, glow, files: Object.keys(FILES) };
})();
