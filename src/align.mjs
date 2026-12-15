// Optional input registration. Use every finalist from a *separate*
// source picture equally, without a logo template, seed, positional prior,
// or winning ID. Never use this to upgrade a bad match to a positive check.
const count = new Uint8Array(65536);
for (let i = 1; i < count.length; i++) count[i] = count[i >>> 1] + (i & 1);

function overlap(left, right) {
  if (Math.abs(left.w - right.w) > 5 || Math.abs(left.h - right.h) > 5) return -1;
  // Component bounds can move one pixel on either edge after compression.
  // Compare each pair on an integer grid with 9 possible offsets.
  let best = 0;
  for (let dy = -1; dy <= 1; dy++) {
    let a = 0,
      b = 0,
      c = 0;
    for (let i = Math.max(0, -dy); i < Math.min(32, 32 - dy); i++) {
      const l = left.mask[i],
        r = right.mask[i + dy];
      const A = (l << 1) & r,
        B = l & r,
        C = (l >>> 1) & r;
      a += count[A & 65535] + count[A >>> 16];
      b += count[B & 65535] + count[B >>> 16];
      c += count[C & 65535] + count[C >>> 16];
    }
    best = Math.max(best, a, b, c);
  }
  return (2 * best) / (left.area + right.area);
}
export function alignIcons(baseline, scan) {
  if (!Array.isArray(baseline) || baseline.length < 9 || scan.length < 9)
    throw Error("Expected nine source shapes");
  const used = new Set(),
    alignment = [];
  const slots = Array(9).fill(null);
  const choices = baseline.slice(0, 9).map((sample, slot) => {
    let first = -1,
      second = -1,
      index = -1;
    for (let j = 0; j < scan.length; j++) {
      const score = overlap(sample, scan[j]);
      if (score > first) {
        second = first;
        first = score;
        index = j;
      } else if (score > second) second = score;
    }
    return { index, slot, score: first, margin: first - second };
  });
  // Lock only distinct and well-separated shapes. Fill unused slots
  // deterministically so the optical check can still inspect *every* icon.
  // A provisional slot is never a valid positive result.
  for (const item of choices.sort((a, b) => b.score - a.score || a.slot - b.slot)) {
    const { index, slot, score, margin } = item;
    const reliable = score >= 0.76 && margin >= 0.045 && !used.has(index);
    alignment[slot] = { score, margin, reliable };
    if (!reliable) continue;
    used.add(index);
    slots[slot] = scan[index];
  }
  const rest = scan.filter((x, j) => !used.has(j));
  let k = 0;
  for (let i = 0; i < 9; i++) slots[i] ??= rest[k++];
  return { icons: slots.concat(rest.slice(k)), alignment };
}

// Rigid matching after connected-component labelling. A touching neighbour can
// swallow an intact crop. Look only for *exact* binary masks of the unmatched
// source finalists, before hearing the question or seeing the brand reference.
// A 15-bit row index lets all nine shapes share one pass over the board.
function exactCrops(source, alignment, red, width, height) {
  const index = new Uint16Array(1 << 15);
  const probes = alignment.map(({ score }, i) => {
    if (score === 1) return null;
    const { w, h, mask, area } = source[i];
    const px = (32 - w) >> 1,
      py = (32 - h) >> 1;
    let best = -1,
      gate = 0,
      dx = 0,
      dy = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x <= w - 15; x++) {
        const row = (mask[py + y] >>> (px + x)) & 32767;
        const edges = count[(row ^ (row >>> 1)) & 16383];
        if (edges > best) {
          best = edges;
          gate = row;
          dx = x;
          dy = y;
        }
      }
    }
    index[gate] |= 1 << i;
    return { w, h, area, mask, px, py, dx, dy, matches: 0 };
  });
  function exact(p, x, y) {
    for (let row = 0; row < p.h; row++) {
      const bits = p.mask[p.py + row] >>> p.px,
        base = (y + row) * width + x;
      for (let col = 0; col < p.w; col++) {
        if (((bits >>> col) & 1) !== +(red[base + col] >= 90)) return false;
      }
    }
    return true;
  }
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row = (row >>> 1) | ((red[y * width + x] >= 90) << 14);
      let slots = index[row];
      while (slots) {
        const flag = slots & -slots,
          p = probes[31 - Math.clz32(flag)];
        slots ^= flag;
        const left = x - 14 - p.dx,
          top = y - p.dy;
        if (left < 0 || top < 0 || left + p.w > width || top + p.h > height) continue;
        if (!exact(p, left, top)) continue;
        p.x = left;
        p.y = top;
        if (++p.matches > 1) index[row] ^= flag;
      }
    }
  }
  const extra = probes.flatMap((p) => {
    if (p?.matches !== 1) return [];
    const { x, y, w, h, area, mask } = p;
    return [{ x, y, w, h, area, mask: mask.slice(), rarity: 0 }];
  });
  return { extra, probes };
}

// An exact crop and the larger connected component which contains *every*
// one of its lit pixels are two views of the same ink. Keep the precise
// view. Distinct shapes always remain competitors, even if boxes overlap.
function containsInk(region, crop) {
  const dx = crop.x - region.x,
    dy = crop.y - region.y;
  if (dx < 0 || dy < 0 || dx + crop.w > region.w || dy + crop.h > region.h) return false;
  const ax = ((32 - region.w) >> 1) + dx,
    ay = ((32 - region.h) >> 1) + dy;
  const bx = (32 - crop.w) >> 1,
    by = (32 - crop.h) >> 1;
  for (let j = 0; j < crop.h; j++) {
    const a = region.mask[ay + j] >>> ax,
      b = crop.mask[by + j] >>> bx;
    if ((a & b) >>> 0 !== b) return false;
  }
  return true;
}

export function registerIcons(source, sorted, red, width, height) {
  const first = alignIcons(source, sorted);
  if (first.alignment.every((a) => a.score === 1)) return first;
  const { extra, probes } = exactCrops(source, first.alignment, red, width, height);
  let result = first;
  if (extra.length) {
    const other = sorted.filter((region) => !extra.some((crop) => containsInk(region, crop)));
    result = alignIcons(source, other.concat(extra));
  }
  // Two exact crops are a tie even if neither survived as an isolated
  // component. Never fall back to a weaker, apparently unique candidate.
  probes.forEach((p, i) => {
    if (p?.matches > 1) result.alignment[i] = { score: 1, margin: 0, reliable: false };
  });
  return result;
}
