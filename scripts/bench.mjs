import { loadSource } from "../src/vision.mjs";
import { components, rank } from "../src/optics.mjs";
import { strict as assert } from "node:assert";
// Time only segmentation and ranking of the decoded red channel.
const {
  red,
  input: { width: W, height: H },
} = await loadSource();
// Original flood fill and exhaustive all-pairs comparison, retained as a benchmark.
function v1() {
  // Each island of pink pixels gets a centered binary fingerprint.
  // Keep a 2px connection radius so small JPEG gaps don't split strokes.
  const seen = new Uint8Array(red.length),
    icons = [];
  for (let i = 0; i < red.length; i++) {
    if (seen[i] || red[i] < 90) continue;
    let x = W,
      y = H,
      r = 0,
      b = 0;
    const queue = [i];
    seen[i] = 1;
    for (const p of queue) {
      const u = p % W,
        v = Math.floor(p / W);
      x = Math.min(x, u);
      y = Math.min(y, v);
      r = Math.max(r, u);
      b = Math.max(b, v);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = p + dy * W + dx;
          if (u + dx >= 0 && u + dx < W && red[j] >= 90 && !seen[j]) {
            seen[j] = 1;
            queue.push(j);
          }
        }
    }
    const w = r - x + 1,
      h = b - y + 1;
    if (Math.min(w, h) < 15 || Math.max(w, h) > 32) continue;
    const mask = new Uint32Array(36);
    for (const p of queue)
      mask[Math.floor(p / W) - y + Math.floor((36 - h) / 2)] |= 1 << ((p % W) - x + Math.floor((32 - w) / 2));
    icons.push({ x, y, w, h, mask, area: queue.length, rarity: 1 });
  }
  function count(n) {
    n -= (n >>> 1) & 0x55555555;
    n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
    return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  // Rarity = distance to the nearest other silhouette (Dice distance).
  for (let i = 0; i < icons.length; i++)
    for (let j = 0; j < i; j++) {
      const a = icons[i],
        b = icons[j];
      let overlap = 0;
      for (let k = 0; k < 36; k++) overlap += count(a.mask[k] & b.mask[k]);
      const d = 1 - (2 * overlap) / (a.area + b.area);
      a.rarity = Math.min(a.rarity, d);
      b.rarity = Math.min(b.rarity, d);
    }

  return icons.sort((a, b) => b.rarity - a.rarity || a.y - b.y || a.x - b.x);
}
function v2() {
  return rank(components(red, W, H));
}
const results = [[], []],
  summary = [];
const comparison = (a) => a.map(({ x, y, w, h, area, rarity }) => [x, y, w, h, area, rarity]);
for (let i = 0; i < 35; i++) {
  const data = [];
  for (const k of i % 2 === 0 ? [1, 0] : [0, 1]) {
    const start = performance.now();
    const icons = (k === 0 ? v1 : v2)();
    const elapsed = performance.now() - start;
    data[k] = comparison(icons);
    if (i >= 5) results[k].push(+elapsed.toFixed(3));
  }
  assert.deepEqual(data[0], data[1]);
}
for (const r of results) {
  const nums = r.toSorted((a, b) => a - b);
  summary.push({ median: (nums[14] + nums[15]) / 2, p90: nums[26], min: nums[0] });
}
const comparisonReport = {
  task: "segment and rank decoded red channel / ms",
  runtime: process.version,
  warmups: 5,
  iterations: 30,
  original: summary[0],
  new: summary[1],
  speedup: summary[0].median / summary[1].median,
  raw: results,
};
console.log(comparisonReport.task, "on", comparisonReport.runtime);
console.table({ original: summary[0], optimized: summary[1] });
console.log(
  "Median speedup:",
  comparisonReport.speedup.toFixed(2) + "×. Every bounding box and distance agrees.",
);
if (process.argv.includes("--json")) console.log(JSON.stringify(comparisonReport, null, 2));
