// Independent reproduction of the submitted deal. Run in the repository.
// The only inputs are the photo, atlas, twelve strip PNGs and up to four letters.
// No seed, receipt, answer coordinates, target, reference or project imports.
import { strict as assert } from "node:assert";
import sharp from "sharp";
const answer = process.argv[2]?.toUpperCase();
assert.match(answer ?? "", /^[ABC-]{4}$/, "Pass four row choices, with - for an erased note");
const n = 208,
  step = 4,
  dimension = 280,
  edge = (dimension - n) / 2;
const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const labels = ["A", "B", "C"];
// Compare the red pixels. Each PNG has its own quantized palette.
function sample(data, stride, offset = 0) {
  const a = new Uint8Array((n / step) ** 2);
  let k = 0;
  for (let j = 0; j < n; j += step) for (let i = 0; i < n; i += step) a[k++] = data[offset + j * stride + i];
  return a;
}
function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / a.length);
}
async function image(name) {
  const {
    data,
    info: { width, height },
  } = await sharp("example/plates/" + name + ".png")
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(width, dimension * 3);
  return Array.from({ length: (height * 3) / dimension }, (_, i) =>
    sample(data, width, (edge + dimension * Math.floor(i / 3)) * width + edge + dimension * (i % 3)),
  );
}
const atlas = await image("atlas");
const rounds = [];
let maxBest = 0,
  minSecond = Infinity;
for (let j = 1; j <= 4; j++) {
  const lines = {};
  for (const label of labels) {
    lines[label] = (await image("r" + j + label)).map((a) => {
      const [best, second] = cells.map((i) => ({ i, d: distance(a, atlas[i]) })).sort((a, b) => a.d - b.d);
      maxBest = Math.max(maxBest, best.d);
      minSecond = Math.min(minSecond, second.d);
      return best.i;
    });
  }
  assert.deepEqual(Object.values(lines).flat().sort(), cells);
  rounds.push(lines);
}
assert(maxBest < minSecond);
console.log(
  "36 strip tiles matched to atlas cells. Worst winner RMS",
  maxBest.toFixed(2),
  "closest runner-up",
  minSecond.toFixed(2),
);
const word = (i) => rounds.map((r) => labels.find((l) => r[l].includes(i))).join("");
const candidates = (s, keep = [0, 1, 2, 3]) =>
  cells.filter((i) => keep.every((j) => rounds[j][s[j]].includes(i)));
let unique = 0;
for (let j = 0; j < 4; j++)
  for (let k = j + 1; k < 4; k++) {
    for (const a of labels)
      for (const b of labels) {
        const s = [];
        s[j] = a;
        s[k] = b;
        assert.equal(candidates(s, [j, k]).length, 1);
        unique++;
      }
  }
console.log("Two disclosed rows:", unique, "cases with a unique intersection across six position pairs");
const disclosed = [0, 1, 2, 3].filter((i) => answer[i] !== "-");
const keep = candidates(answer, disclosed);
console.log(
  "Matching atlas cells (1–9)",
  keep.map((i) => i + 1),
);
if (!keep.length) {
  console.error("Conflict. No exact intersection. No proposal.");
  process.exitCode = 1;
}
// Find all connected components directly in the photo. This is a flood
// fill, independent of the run-length implementation in the project.
const {
  data: rgb,
  info: { width: w, height: h, channels: c },
} = await sharp("puzzle.jpg").removeAlpha().raw().toBuffer({ resolveWithObject: true });
const marked = new Uint8Array(w * h),
  components = [];
for (let p = 0; p < w * h; p++) {
  if (marked[p] || rgb[c * p] < 90) continue;
  const queue = [p];
  marked[p] = 1;
  let x = w,
    y = h,
    right = 0,
    bottom = 0;
  for (let q = 0; q < queue.length; q++) {
    const xx = queue[q] % w,
      yy = Math.floor(queue[q] / w);
    x = Math.min(x, xx);
    y = Math.min(y, yy);
    right = Math.max(right, xx);
    bottom = Math.max(bottom, yy);
    for (let a = Math.max(0, yy - 2); a <= Math.min(h - 1, yy + 2); a++)
      for (let b = Math.max(0, xx - 2); b <= Math.min(w - 1, xx + 2); b++) {
        const k = a * w + b;
        if (marked[k] || rgb[k * c] < 90) continue;
        queue.push(k);
        marked[k] = 1;
      }
  }
  const width = right - x + 1,
    height = bottom - y + 1;
  if (Math.min(width, height) >= 15 && Math.max(width, height) <= 32)
    components.push({ x, y, width, height });
}
console.log("Regions in original photo:", components.length);
const scores = cells.map(() => []);
for (const box of components) {
  const { x, y, width, height } = box;
  const region = Buffer.alloc(width * height * c);
  for (let j = 0; j < height; j++)
    rgb.copy(region, j * width * c, ((j + y) * w + x) * c, ((j + y) * w + x + width) * c);
  const data = await sharp(region, { raw: { width, height, channels: c } })
    .resize(n, n, { fit: "contain", background: "black" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  const a = sample(data, n);
  for (const i of cells) scores[i].push({ d: distance(a, atlas[i]), box });
}
for (const ranking of scores) ranking.sort((a, b) => a.d - b.d);
assert.equal(new Set(scores.map((s) => s[0].box)).size, cells.length);
const worst = Math.max(...scores.map((s) => s[0].d)),
  runner = Math.min(...scores.map((s) => s[1].d));
console.log(
  "9 independent matches in the original. Worst winner RMS",
  worst.toFixed(2),
  "closest runner-up",
  runner.toFixed(2),
);
assert(worst < runner);
console.table(
  scores.map(([{ box }], i) => ({ atlas: i + 1, rows: word(i), ...box, matches: keep.includes(i) })),
);
if (keep.length === 1) {
  const { x, y, width, height } = scores[keep[0]][0].box;
  console.log(
    "Exact intersection",
    answer,
    "→ atlas cell",
    keep[0] + 1,
    "→ original crop",
    x,
    y,
    width,
    height,
  );
} else if (keep.length > 1) console.log("Ambiguous.", keep.length, "shapes agree. No proposal.");
