/* Sprite slicer: keys out magenta and finds sprites on a sheet. */
const Slicer = (() => {
  function keyImage(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h), p = d.data, n = w * h;
    const mask = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      if (p[j + 3] < 128) continue;              // already cut out (pre-keyed asset)
      const r = p[j], g = p[j + 1], b = p[j + 2];
      const m = Math.min(r, b) - g;            // how magenta the pixel is
      if (m > 50 && p[j + 3] === 255 && b > 120) {
        const a = m >= 140 ? 0 : 1 - (m - 50) / 90;
        p[j + 1] = Math.max(g, Math.min(r, b));  // despill: pink fringe -> neutral
        p[j + 3] = Math.round(a * 255);
        if (a > 0.5) mask[i] = 1;
      } else mask[i] = 1;
    }
    x.putImageData(d, 0, 0);
    return { canvas: c, mask, w, h };
  }

  // connected components on a 4x downsampled grid, with dilation to join loose bits
  function components(k, dil = 2, minCells = 6) {
    const F = 4, gw = Math.ceil(k.w / F), gh = Math.ceil(k.h / F);
    const g = new Uint8Array(gw * gh);
    for (let y = 0; y < k.h; y++) {
      const gy = (y / F) | 0, row = y * k.w;
      for (let x = 0; x < k.w; x++) if (k.mask[row + x]) g[gy * gw + ((x / F) | 0)]++;
    }
    const solid = new Uint8Array(gw * gh);
    for (let i = 0; i < g.length; i++) solid[i] = g[i] >= 2 ? 1 : 0;
    let grown = solid;
    for (let it = 0; it < dil; it++) {
      const nx = new Uint8Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        if (!grown[y * gw + x]) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) nx[yy * gw + xx] = 1;
        }
      }
      grown = nx;
    }
    const lab = new Int32Array(gw * gh), out = [], q = new Int32Array(gw * gh);
    let id = 0;
    for (let s = 0; s < grown.length; s++) {
      if (!grown[s] || lab[s]) continue;
      id++; let qh = 0, qt = 0; q[qt++] = s; lab[s] = id;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cells = 0, sx = 0, sy = 0;
      while (qh < qt) {
        const c = q[qh++], cx = c % gw, cy = (c / gw) | 0;
        if (solid[c]) { cells++; sx += cx; sy += cy; if (cx < x0) x0 = cx; if (cy < y0) y0 = cy; if (cx > x1) x1 = cx; if (cy > y1) y1 = cy; }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = cx + dx, yy = cy + dy;
          if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
          const nn = yy * gw + xx;
          if (grown[nn] && !lab[nn]) { lab[nn] = id; q[qt++] = nn; }
        }
      }
      if (cells >= minCells) out.push({ x: x0 * F, y: y0 * F, w: (x1 - x0 + 1) * F, h: (y1 - y0 + 1) * F, cells, cx: (sx / cells) * F, cy: (sy / cells) * F });
    }
    return out;
  }

  const union = (a, b) => {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
    const cells = a.cells + b.cells;
    return { x, y, w: x1 - x, h: y1 - y, cells, cx: (a.cx * a.cells + b.cx * b.cells) / cells, cy: (a.cy * a.cells + b.cy * b.cells) / cells };
  };

  function maskBox(k, x0, y0, x1, y1) {
    let a = 1e9, b = 1e9, c = -1, d = -1, n = 0, sx = 0, sy = 0;
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(k.w, x1 | 0); y1 = Math.min(k.h, y1 | 0);
    for (let y = y0; y < y1; y++) { const row = y * k.w; for (let x = x0; x < x1; x++) if (k.mask[row + x]) { n++; sx += x; sy += y; if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } }
    return n < 200 ? null : { x: a, y: b, w: c - a + 1, h: d - b + 1, cells: n / 16, cx: sx / n, cy: sy / n };
  }

  // a cut-off piece can keep a sliver of its neighbour along one edge: drop a small bit
  // that an empty gap separates from the rest
  function dropStrays(k, b) {
    if (!b) return b;
    for (const vertical of [true, false]) {
      const a = vertical ? b.x : b.y, len = vertical ? b.w : b.h, counts = new Int32Array(len);
      let total = 0;
      for (let i = 0; i < len; i++) { counts[i] = lineCount(k, b, a + i, vertical); total += counts[i]; }
      const edge = dir => {                      // how far in the main part starts, seen from one side
        let mass = 0, gap = 0;
        for (let j = 0; j < len * 0.3; j++) {
          const n = counts[dir > 0 ? j : len - 1 - j];
          if (n === 0) { if (++gap >= 4 && mass > 0 && mass < total * 0.06) return j + 1; } else { if (gap >= 4 && mass > 0) break; gap = 0; mass += n; }
        }
        return 0;
      };
      const lo = edge(1), hi = edge(-1);
      if (lo || hi) return dropStrays(k, maskBox(k, vertical ? b.x + lo : b.x, vertical ? b.y : b.y + lo, vertical ? b.x + b.w - hi : b.x + b.w, vertical ? b.y + b.h : b.y + b.h - hi));
    }
    return b;
  }

  // regular grid: every component goes to the cell its centre of mass is in.
  // A component much wider/taller than a cell (two poses joined by a flame, say) is cut at the cell lines.
  // number of solid pixels on one line across a box (a column when vertical, else a row)
  function lineCount(k, c, p, vertical) {
    let n = 0; p = p | 0;
    if (vertical) { if (p < 0 || p >= k.w) return 0; const y1 = Math.min(k.h, c.y + c.h); for (let y = Math.max(0, c.y); y < y1; y++) n += k.mask[y * k.w + p]; }
    else { if (p < 0 || p >= k.h) return 0; const x1 = Math.min(k.w, c.x + c.w), row = p * k.w; for (let x = Math.max(0, c.x); x < x1; x++) n += k.mask[row + x]; }
    return n;
  }
  // where to cut a component that reaches over a cell line: the emptiest line near it,
  // so a flame or a thrown thing stays with the figure it belongs to
  function bestCut(k, c, line, win, vertical) {
    const a = vertical ? c.x : c.y, b = a + (vertical ? c.w : c.h);
    let best = line, bn = lineCount(k, c, line, vertical) + lineCount(k, c, line + 1, vertical);
    for (let p = Math.ceil(line - win); p <= line + win; p += 2) {
      if (p <= a + 8 || p >= b - 8) continue;
      const n = lineCount(k, c, p, vertical) + lineCount(k, c, p + 1, vertical);
      if (n < bn || (n === bn && Math.abs(p - line) < Math.abs(best - line))) { bn = n; best = p; }
    }
    return best;
  }

  // regular grid: every component goes to the cell its centre of mass is in.
  // A component much wider/taller than a cell (two poses joined by a flame, say) is cut near the cell lines.
  function sliceGrid(k, cols, rows) {
    const comps = components(k, 2, 6), cw = k.w / cols, ch = k.h / rows;
    const cells = new Array(cols * rows).fill(null);
    const put = (i, c) => { cells[i] = cells[i] ? union(cells[i], c) : c; };
    for (const c of comps) {
      if (c.w > cw * 1.35 || c.h > ch * 1.35) {
        const c0 = Math.max(0, (c.x / cw) | 0), c1 = Math.min(cols - 1, ((c.x + c.w - 1) / cw) | 0);
        const r0 = Math.max(0, (c.y / ch) | 0), r1 = Math.min(rows - 1, ((c.y + c.h - 1) / ch) | 0);
        const xs = [c.x], ys = [c.y];
        for (let ci = c0 + 1; ci <= c1; ci++) xs.push(bestCut(k, c, ci * cw, cw * 0.3, true));
        for (let ri = r0 + 1; ri <= r1; ri++) ys.push(bestCut(k, c, ri * ch, ch * 0.3, false));
        xs.push(c.x + c.w); ys.push(c.y + c.h);
        for (let ri = r0; ri <= r1; ri++) for (let ci = c0; ci <= c1; ci++) {
          const x0 = xs[ci - c0], x1 = xs[ci - c0 + 1], y0 = ys[ri - r0], y1 = ys[ri - r0 + 1];
          if (x1 - x0 < cw * 0.12 || y1 - y0 < ch * 0.12) continue;
          const b = dropStrays(k, maskBox(k, x0, y0, x1, y1)); if (b) put(ri * cols + ci, b);
        }
        continue;
      }
      const ci = Math.min(cols - 1, Math.max(0, (c.cx / cw) | 0)), ri = Math.min(rows - 1, Math.max(0, (c.cy / ch) | 0));
      put(ri * cols + ci, c);
    }
    return cells;
  }

  // irregular sheet: cluster into rows, then merge neighbours until each row has the expected count
  function sliceRows(k, expect, dil = 3) {
    let comps = components(k, dil, 10).sort((a, b) => a.y - b.y);
    const rows = [];
    for (const c of comps) {
      let best = null;
      for (const r of rows) {
        const ov = Math.min(r.y1, c.y + c.h) - Math.max(r.y0, c.y);
        if (ov / Math.min(c.h, r.y1 - r.y0) > 0.45) { best = r; break; }
      }
      if (best) { best.items.push(c); best.y0 = Math.min(best.y0, c.y); best.y1 = Math.max(best.y1, c.y + c.h); }
      else rows.push({ y0: c.y, y1: c.y + c.h, items: [c] });
    }
    rows.sort((a, b) => a.y0 - b.y0);
    const out = [];
    rows.forEach((r, ri) => {
      let it = r.items.sort((a, b) => a.x - b.x);
      const want = expect && expect[ri];
      while (want && it.length > want) {
        let bi = 0, bg = 1e9;
        for (let i = 0; i < it.length - 1; i++) { const gap = it[i + 1].x - (it[i].x + it[i].w); if (gap < bg) { bg = gap; bi = i; } }
        it.splice(bi, 2, union(it[bi], it[bi + 1]));
      }
      out.push(it);
    });
    return out;
  }

  function crop(k, r, pad = 2) {
    const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
    const w = Math.min(k.w - x, r.w + pad * 2), h = Math.min(k.h - y, r.h + pad * 2);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d', { willReadFrequently: true }).drawImage(k.canvas, x, y, w, h, 0, 0, w, h);
    return { c, w, h, sx: x, sy: y, ax: r.cx - x, bottom: y + h };
  }
  return { keyImage, components, sliceGrid, sliceRows, crop, union, maskBox, dropStrays };
})();
