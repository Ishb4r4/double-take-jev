// All geometry here is derived from pixels. Coordinates use the top left
// corner, inclusive, and a width/height, exclusive at the far edge.
export function components(red, width, height) {
  if (red.length !== width * height) throw Error("Expected a single byte channel");
  // Run-length labelling. Merge pink pixels within Chebyshev distance 2,
  // including across one dark JPEG pixel or a missing scan line.
  const spans = [],
    parents = [],
    rows = [[], [], []];
  function root(k) {
    while (parents[k] !== k) k = parents[k] = parents[parents[k]];
    return k;
  }
  for (let y = 0; y < height; y++) {
    const row = rows[y % 3],
      prev = rows[(y + 2) % 3],
      above = rows[(y + 1) % 3];
    row.length = 0;
    const start = y * width;
    let a = 0,
      b = 0;
    for (let x = 0; x < width;) {
      if (red[start + x] < 90) {
        x++;
        continue;
      }
      const l = x++;
      while (x < width && red[start + x] >= 90) x++;
      const r = x - 1,
        k = spans.length;
      spans.push({ l, r, y });
      const last = row.at(-1);
      parents.push(last !== undefined && l - spans[last].r <= 2 ? root(last) : k);
      while (a < prev.length && spans[prev[a]].r < l - 2) a++;
      while (b < above.length && spans[above[b]].r < l - 2) b++;
      for (let j = a; j < prev.length && spans[prev[j]].l <= r + 2; j++) parents[root(prev[j])] = root(k);
      for (let j = b; j < above.length && spans[above[j]].l <= r + 2; j++) parents[root(above[j])] = root(k);
      row.push(k);
    }
  }
  const groups = new Map();
  for (let k = 0; k < spans.length; k++) {
    const key = root(k),
      { l, r, y } = spans[k];
    if (!groups.has(key)) groups.set(key, { x: l, y, right: r, bottom: y, area: 0, spans: [] });
    const g = groups.get(key);
    g.x = Math.min(g.x, l);
    g.right = Math.max(g.right, r);
    g.bottom = y;
    g.area += r - l + 1;
    g.spans.push(spans[k]);
  }
  const out = [];
  for (const { x, y, right, bottom, area, spans: runs } of groups.values()) {
    const w = right - x + 1,
      h = bottom - y + 1;
    if (Math.min(w, h) < 15 || Math.max(w, h) > 32) continue;
    const mask = new Uint32Array(32);
    const dx = ((32 - w) >> 1) - x,
      dy = ((32 - h) >> 1) - y;
    for (const { l, r, y: row } of runs) mask[row + dy] |= (0xffffffff >>> (31 - r + l)) << (l + dx);
    out.push({ x, y, w, h, area, mask, rarity: 1 });
  }
  return out;
}

// Population counts for both halfwords of a 32-pixel row.
const pop = new Uint8Array(1 << 16);
for (let i = 1; i < pop.length; i++) pop[i] = pop[i >>> 1] + (i & 1);

export function rank(icons) {
  // Dice distance is also the number of differing pixels divided by the
  // sum of the areas. Both the area difference and any partial XOR count
  // are lower bounds on the numerator. Early exits preserve exact ranks.
  const ordered = [...icons].sort((a, b) => a.area - b.area);
  const n = ordered.length;
  const masks = new Uint32Array(32 * n);
  const area = new Uint16Array(n);
  const nearest = new Float64Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    area[i] = ordered[i].area;
    masks.set(ordered[i].mask, 32 * i);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 32,
      size = area[i];
    let best = nearest[i];
    // Visit similarly sized shapes first to tighten the bound quickly.
    for (let j = i - 1; j >= 0; j--) {
      const sum = size + area[j];
      const limit = Math.max(best, nearest[j]) * sum;
      if (size - area[j] >= limit) continue;
      const b = j * 32;
      let differences = 0;
      // The middle rows contain the most ink in a centered crop.
      for (let k = 8; k < 24; k++) {
        const row = masks[a + k] ^ masks[b + k];
        differences += pop[row >>> 16] + pop[row & 65535];
      }
      if (differences >= limit) continue;
      for (let k = 0; k < 8; k++) {
        const top = masks[a + k] ^ masks[b + k];
        const bottom = masks[a + 31 - k] ^ masks[b + 31 - k];
        differences += pop[top >>> 16] + pop[top & 65535] + pop[bottom >>> 16] + pop[bottom & 65535];
      }
      const distance = 1 - (sum - differences) / sum;
      best = Math.min(best, distance);
      nearest[j] = Math.min(nearest[j], distance);
    }
    nearest[i] = best;
  }
  for (let i = 0; i < n; i++) ordered[i].rarity = nearest[i];
  return icons.sort((a, b) => b.rarity - a.rarity || a.y - b.y || a.x - b.x);
}

// Extract the black strokes of the supplied favicon, ignoring the pink disc
// and transparent corners. Build an integral image for area downsampling.
export function reference(rgba, width, height) {
  const mask = new Uint8Array(width * height);
  let l = width,
    t = height,
    r = -1,
    b = -1;
  for (let i = 0; i < mask.length; i++) {
    if (rgba[4 * i + 3] < 128 || rgba[4 * i] >= 120) continue;
    mask[i] = 1;
    const x = i % width,
      y = Math.floor(i / width);
    l = Math.min(l, x);
    t = Math.min(t, y);
    r = Math.max(r, x);
    b = Math.max(b, y);
  }
  if (r < l || b < t) throw Error("No dark strokes in reference");
  const w = r - l + 1,
    h = b - t + 1,
    stride = w + 1;
  const integral = new Uint32Array((w + 1) * (h + 1)),
    ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const on = mask[(y + t) * width + x + l];
      row += on;
      ink[y * w + x] = on * 255;
      integral[(y + 1) * stride + x + 1] = row + integral[y * stride + x + 1];
    }
  }
  const cache = new Map();
  function sample(tw, th) {
    const key = tw + "x" + th;
    if (cache.has(key)) return cache.get(key);
    const grid = new Float32Array(tw * th);
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        const x0 = Math.round((x * w) / tw),
          x1 = Math.round(((x + 1) * w) / tw);
        const y0 = Math.round((y * h) / th),
          y1 = Math.round(((y + 1) * h) / th);
        const sum =
          integral[y1 * stride + x1] -
          integral[y0 * stride + x1] -
          integral[y1 * stride + x0] +
          integral[y0 * stride + x0];
        grid[y * tw + x] = sum / ((x1 - x0) * (y1 - y0));
      }
    cache.set(key, grid);
    return grid;
  }
  return { w, h, ink, sample };
}

export function correlation(red, width, ref, rect) {
  return gridScore(red, width, ref.sample(rect.w, rect.h), rect);
}
function gridScore(red, width, grid, { x, y, w, h }) {
  let a = 0,
    b = 0,
    ab = 0,
    aa = 0,
    bb = 0;
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      const p = red[(y + v) * width + x + u],
        q = grid[v * w + u];
      a += p;
      b += q;
      ab += p * q;
      aa += p * p;
      bb += q * q;
    }
  const n = w * h;
  return (n * ab - a * b) / (Math.sqrt((n * aa - a * a) * (n * bb - b * b)) || 1);
}

// A neighbouring mark or a few extra pixels can push a duplicate outside
// the component size filter. Check a second time at every translation of
// the winning crop, regardless of connectedness. This veto detects exact
// copies at that scale, plus some noisy copies. A separate pass below
// covers resampling.
//
// Choose high-contrast probes in nine regions of the actual crop. All
// offsets are multiples of four so the screen can test four translations
// at once. Any exact copy necessarily passes all probes. Only the full
// reference correlation can veto a match.
function copyScore(red, width, ref, { x, y, w, h }, best) {
  const origin = y * width + x,
    light = [],
    dark = [];
  for (let v = 0; v < 3; v++)
    for (let u = 0; u < 3; u++) {
      let high = -1,
        low = -1;
      for (let j = Math.floor((v * h) / 3); j < Math.floor(((v + 1) * h) / 3); j++)
        for (let i = Math.floor((u * w) / 3); i < Math.floor(((u + 1) * w) / 3); i++) {
          const offset = j * width + i;
          if (offset % 4) continue;
          if (high < 0 || red[origin + offset] > red[origin + high]) high = offset;
          if (low < 0 || red[origin + offset] < red[origin + low]) low = offset;
        }
      if (high >= 0 && red[origin + high] >= 90) light.push(high / 4);
      if (low >= 0 && red[origin + low] < 90) dark.push(low / 4);
    }

  // Probe luminance tolerates compression. For each red-channel byte,
  // require >= 64 at a light point (high bit in n | n << 1) or < 128
  // at a dark point. Only the four high bits are inspected. The overlap
  // around the segmentation threshold of 90 admits slightly noisy copies.
  const lit = (n) => n | (n << 1);
  const bytes = red.BYTES_PER_ELEMENT === 1 && !(red.byteOffset % 4) ? red : Uint8Array.from(red);
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length >>> 2);
  const end = red.length - (h - 1) * width - w + 1;
  const [a, b = a, c = a, d = a] = light;
  // Very flat midtones can pass both loose bounds. Require one bright
  // peak to stay bright if the first four probes included a vivid pixel.
  const vivid = light.slice(0, 4).some((k) => red[origin + 4 * k] >= 160);
  for (let k = 0; k < end; k += 4) {
    // Always check the partial final word.
    if (k + 4 <= end) {
      const i = k >>> 2;
      let bits = 0x80808080;
      if (light.length) {
        const A = words[i + a],
          B = words[i + b],
          C = words[i + c],
          D = words[i + d];
        bits &= lit(A) & lit(B) & lit(C) & lit(D);
        if (vivid) bits &= A | B | C | D;
      }
      if (!bits) continue;
      for (let j = 4; j < light.length && bits; j++) bits &= lit(words[i + light[j]]);
      for (let j = 0; j < dark.length && bits; j++) bits &= ~words[i + dark[j]];
      if (!bits) continue;
    }
    for (let t = k; t < k + 4 && t < end; t++) {
      const u = t % width,
        v = Math.floor(t / width);
      if (u + w > width || (Math.abs(u - x) < w / 2 && Math.abs(v - y) < h / 2)) continue;
      const score = correlation(red, width, ref, { x: u, y: v, w, h });
      if (best - score < 0.14) return score;
    }
  }
  return -Infinity;
}

// A second check for resized marks. Search the red plane directly. A
// pasted mark can touch a neighbour or simply be taller than 32 pixels
// and never appear among the connected components. This pass is veto-only.
// It cannot change the winning ID, crop or score, or recover a missing icon.
function resizedCopyScore(red, width, ref, winner, best) {
  const height = red.length / width;
  const ratio = winner.w / winner.h;
  // Two overlapping thresholds tolerate antialiasing. Each bit represents
  // one translation, so a probe can rule out 32 windows at once.
  const stride = Math.ceil(red.length / 32) + 1;
  const packed = new Int32Array(2 * stride);
  for (let z = 0; z < red.length; z += 32) {
    let bright = 0,
      dark = 0;
    for (let j = 0; j < 32; j++) {
      const p = red[z + j];
      bright |= (p >= 64) << j;
      dark |= (p < 128) << j;
    }
    packed[z >>> 5] = bright;
    packed[stride + (z >>> 5)] = dark;
  }

  // Probe both ink and gaps in each ninth of the supplied reference.
  // Prefer points with support from their four direct neighbours.
  const bases = new Int32Array(18),
    shifts = new Uint8Array(18);
  function probes(w, h) {
    const grid = ref.sample(w, h);
    let n = 0;
    const shades = [];
    function add(dx, dy, dark) {
      const z = dy * width + dx;
      shifts[n] = z & 31;
      bases[n++] = (z >>> 5) + (dark ? stride : 0);
    }
    for (let v = 0; v < 3; v++)
      for (let u = 0; u < 3; u++) {
        let hi = -1,
          lo = 2,
          light,
          shade;
        for (
          let j = Math.max(1, Math.floor((v * h) / 3));
          j < Math.min(h - 1, Math.floor(((v + 1) * h) / 3));
          j++
        ) {
          for (
            let i = Math.max(1, Math.floor((u * w) / 3));
            i < Math.min(w - 1, Math.floor(((u + 1) * w) / 3));
            i++
          ) {
            const k = j * w + i;
            const tone = (8 * grid[k] + grid[k - 1] + grid[k + 1] + grid[k - w] + grid[k + w]) / 12;
            if (tone > hi) {
              hi = tone;
              light = k;
            }
            if (tone < lo) {
              lo = tone;
              shade = k;
            }
          }
        }
        if (hi > 0.6) add(light % w, Math.floor(light / w), false);
        if (lo < 0.35) shades.push(shade);
      }
    for (const shade of shades) add(shade % w, Math.floor(shade / w), true);
    return n;
  }

  // A resize can shift stroke centres by half a pixel. Check nearby
  // integer bounds against the full reference. Only strong correlations
  // within the original winner's ambiguity margin are grounds for veto.
  const threshold = Math.max(0.68, best - 0.14);
  // Upsampling a sharp edge can introduce a half-pixel phase. Only
  // retry a close runner. Shift the reference, with zero ink beyond
  // its bounds. Every pixel from the photograph stays untouched.
  function subpixel(rect) {
    const { w, h } = rect;
    const grid = ref.sample(w, h),
      shifted = new Float32Array(grid.length);
    function at(x, y) {
      return x < 0 || x >= w || y < 0 || y >= h ? 0 : grid[y * w + x];
    }
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++)
            shifted[y * w + x] = (at(x, y) + at(x + dx, y) + at(x, y + dy) + at(x + dx, y + dy)) / 4;
        const score = gridScore(red, width, shifted, rect);
        if (score > threshold) return score;
      }
    return -Infinity;
  }
  function refine(x, y, w, h) {
    let close = null,
      peak = threshold - 0.08;
    for (let dh = -2; dh <= 2; dh++)
      for (let dw = -2; dw <= 2; dw++) {
        const tw = w + dw,
          th = h + dh;
        const x0 = x - dw / 2,
          y0 = y - dh / 2;
        for (let v = Math.max(0, Math.ceil(y0 - 1)); v <= Math.min(height - th, Math.floor(y0 + 1)); v++)
          for (let u = Math.max(0, Math.ceil(x0 - 1)); u <= Math.min(width - tw, Math.floor(x0 + 1)); u++) {
            const rect = { x: u, y: v, w: tw, h: th };
            const score = correlation(red, width, ref, rect);
            if (score > threshold) return score;
            if (score > peak) {
              peak = score;
              close = rect;
            }
          }
      }
    return close ? subpixel(close) : -Infinity;
  }
  // Two shifts avoid JavaScript's shift-by-32 wraparound for aligned reads.
  function lanes(base, q) {
    return (packed[base] >>> q) | ((packed[base + 1] << 1) << (31 - q));
  }
  // Return all 32 translations which passed at least three of four tests.
  const threeOfFour = (a, b, c, d) => ((a | b) & c & d) | (a & b & (c | d));
  // Sample more closely at small sizes where a pixel changes more of the
  // silhouette. Try the nearest scales first to resolve duplicates early.
  const sizes = [];
  for (let h = winner.h; h >= Math.max(15, winner.h * 0.5); h -= h >= 27 ? 3 : 2) sizes.push(h);
  for (let h = winner.h + 3; h <= winner.h * 1.5; h += 3) sizes.push(h);
  sizes.sort((a, b) => Math.abs(a - winner.h) - Math.abs(b - winner.h));
  for (const h of sizes) {
    const w = Math.round(ratio * h);
    if (w < 10 || w > width || h > height) continue;
    const n = probes(w, h);
    // At most nine dark probes. Four bright probes are guaranteed.
    if (n < 14) continue;
    const end = red.length - (h - 1) * width - w + 1;
    for (let z = 0; z < end; z += 32) {
      // Check the first eight probes in two groups. One group must
      // match in full and at least three tests in the other must pass.
      const p = z >>> 5;
      const a = lanes(p + bases[0], shifts[0]),
        b = lanes(p + bases[1], shifts[1]);
      const c = lanes(p + bases[2], shifts[2]),
        d = lanes(p + bases[3], shifts[3]);
      const e = lanes(p + bases[4], shifts[4]),
        f = lanes(p + bases[5], shifts[5]);
      const g = lanes(p + bases[6], shifts[6]),
        m = lanes(p + bases[7], shifts[7]);
      const left = a & b & c & d,
        right = e & f & g & m;
      let all = left & right,
        near = (left & threeOfFour(e, f, g, m)) | (right & threeOfFour(a, b, c, d));
      // All probes must match except, at most, one damaged sample.
      for (let j = 8; j < n && near; j++) {
        const k = p + bases[j],
          q = shifts[j];
        const hit = lanes(k, q);
        near = all | (near & hit);
        all &= hit;
      }
      if (!near) continue;
      // Flat midtone fields satisfy both thresholds. At least one of the
      // first bright probes must be outside this overlap.
      let peaks = 0;
      for (let j = 0; j < 4; j++) peaks |= ~lanes(p + bases[j] + stride, shifts[j]);
      near &= peaks;
      while (near) {
        const pos = z + 31 - Math.clz32(near & -near);
        near &= near - 1;
        if (pos >= end) break;
        const x = pos % width,
          y = Math.floor(pos / width);
        if (x + w > width) continue;
        // Re-fitting the same mark at a neighbouring scale is not a copy.
        if (
          Math.abs(2 * (x - winner.x) + w - winner.w) < winner.w &&
          Math.abs(2 * (y - winner.y) + h - winner.h) < winner.h
        )
          continue;
        const score = correlation(red, width, ref, { x, y, w, h });
        if (score > threshold) return score;
        if (score >= 0.45) {
          const value = refine(x, y, w, h);
          if (value > threshold) return value;
        }
      }
    }
  }
  return -Infinity;
}

export function opticalRead(red, width, ref, icons) {
  let first = -1,
    best = -Infinity,
    runnerUp = -Infinity;
  for (let i = 0; i < icons.length; i++) {
    const score = correlation(red, width, ref, icons[i]);
    if (score > best) {
      runnerUp = best;
      best = score;
      first = i;
    } else if (score > runnerUp) runnerUp = score;
  }
  if (runnerUp === -Infinity) return { first, best, runnerUp: undefined, present: false };
  if (best >= 0.63 && best - runnerUp >= 0.14) {
    runnerUp = Math.max(runnerUp, copyScore(red, width, ref, icons[first], best));
    if (best - runnerUp >= 0.14)
      runnerUp = Math.max(runnerUp, resizedCopyScore(red, width, ref, icons[first], best));
  }
  return { first, best, runnerUp, present: best >= 0.63 && best - runnerUp >= 0.14 };
}

// In local mode each strip competes on binary shape Dice, independently
// of the full-image intensity correlation. Neither is a Jev prediction.
export function silhouette(icon, ref) {
  const { mask, w, h, area } = icon,
    grid = ref.sample(w, h);
  let count = 0,
    overlap = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (grid[y * w + x] < 0.5) continue;
      count++;
      overlap += (mask[y + ((32 - h) >> 1)] >>> (x + ((32 - w) >> 1))) & 1;
    }
  return (2 * overlap) / (count + area);
}

export function localRead(deck, icons, ref) {
  const shape = icons.slice(0, 9).map((icon) => silhouette(icon, ref));
  const scores = deck.rounds.map((rows) => rows.map((row) => Math.max(...row.map((id) => shape[id]))));
  return { scores, rows: scores.map((s) => s.indexOf(Math.max(...s))) };
}
