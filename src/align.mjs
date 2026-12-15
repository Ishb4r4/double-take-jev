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
