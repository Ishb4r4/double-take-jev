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

export function correlation(red, width, ref, { x, y, w, h }) {
  const grid = ref.sample(w, h);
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

export function opticalRead(red, width, ref, icons) {
  const scores = icons.map((icon) => correlation(red, width, ref, icon));
  const [first, second] = scores.map((_, i) => i).sort((i, j) => scores[j] - scores[i]);
  const best = scores[first],
    runnerUp = scores[second];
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
