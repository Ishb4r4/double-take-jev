// Hold the saved song fixed while the photograph changes. Only the scorer
// knows the old position. These transformations are in-memory fixtures, not
// more Jev requests, independent original puzzles or a new leaderboard.
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
import sharp from "sharp";
import { rng } from "../src/code.mjs";
import { readWav, listen } from "../src/listen.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { loadSource } from "../src/vision.mjs";
import { opticalRead } from "../src/optics.mjs";
const {
  red,
  ref,
  icons: original,
  input: { width: w, height: h },
  puzzle,
} = await loadSource();
const { pcm, hz } = readWav(await readFile("example/Hidden-Tracks.wav"));
const messages = listen(pcm, hz, true);
const random = rng(0xcd812fa);
const truth = JSON.parse(await readFile("example/receipt.json")).location;
const { x, y, w: tw, h: th } = truth;
const rgb = await sharp(puzzle).removeAlpha().toColourspace("srgb").raw().toBuffer();
const results = {};
function evaluate(tag, channel, expected) {
  const result = (results[tag] ??= {
    trials: 0,
    rarest: 0,
    topNine: 0,
    optical: 0,
    proposed: 0,
    confirmed: 0,
    abstain: 0,
    aligned: 0,
    regVeto: 0,
    wrong: 0,
  });
  result.trials++;
  const found = locate(channel, w, h, messages);
  const check = opticalRead(channel, w, ref, found.icons);
  const correct = (box) =>
    Boolean(
      expected &&
      box &&
      Math.abs(box.x - expected.x) <= 2 &&
      Math.abs(box.y - expected.y) <= 2 &&
      Math.abs(box.w - tw) <= 4 &&
      Math.abs(box.h - th) <= 4,
    );
  result.rarest += +correct(found.icons[0]);
  result.topNine += +found.icons.slice(0, 9).some(correct);
  result.proposed += +correct(found.suggested);
  result.optical += +(check.present && correct(found.icons[check.first]));
  const registered = locate(channel, w, h, messages, original);
  const validated = checkPixels(channel, w, ref, registered);
  if (!validated) result.regVeto++;
  else if (correct(validated)) result.aligned++;
  else result.wrong++;
  const accepted = checkPixels(channel, w, ref, found);
  if (!accepted) result.abstain++;
  else if (correct(accepted)) result.confirmed++;
  else result.wrong++;
}
// Translate the whole board cyclically, including the target, so every
// expected position is known but the new component order isn't.
function offset(input, dx, dy, n = 1) {
  const out = Buffer.alloc(input.length),
    stride = w * n;
  for (let i = 0; i < h; i++) {
    const src = i * stride,
      dest = ((i + dy) % h) * stride;
    input.copy(out, dest + dx * n, src, src + stride - dx * n);
    input.copy(out, dest, src + stride - dx * n, src + stride);
  }
  return out;
}
function box(channel, a, b, w0, h0, from = null) {
  for (let j = 0; j < h0; j++) {
    const k = (b + j) * w + a;
    if (!from) channel.fill(0, k, k + w0);
    else from.copy(channel, k, (y + j) * w + x, (y + j) * w + x + w0);
  }
}
evaluate("input", red, truth);
for (let i = 0; i < 48; i++) {
  const xp = 18 + Math.floor(random() * (w - tw - 36)),
    yp = 18 + Math.floor(random() * (h - th - 36));
  const dx = (xp - x + w) % w,
    dy = (yp - y + h) % h;
  const moved = offset(red, dx, dy);
  evaluate("shift", moved, { x: xp, y: yp });
  if (i < 16) {
    const absent = Buffer.from(moved),
      both = Buffer.from(moved);
    box(absent, xp - 2, yp - 2, tw + 4, th + 4);
    evaluate("erased", absent, null);
    const a = xp < w / 2 ? w - 85 : 60,
      b = yp < h / 2 ? h - 85 : 60;
    box(both, a - 9, b - 8, tw + 18, th + 16);
    box(both, a, b, tw, th, red);
    evaluate("doubled", both, null);
    const color = offset(rgb, dx, dy, 3);
    for (const quality of [95, 80, 55]) {
      const jpg = await sharp(color, { raw: { channels: 3, width: w, height: h } })
        .jpeg({ quality, chromaSubsampling: "4:2:0" })
        .toBuffer();
      const compressed = await sharp(jpg).extractChannel(0).raw().toBuffer();
      evaluate("jpeg" + quality, compressed, { x: xp, y: yp });
    }
  }
}
console.log("Offline image controls. Same sound in every trial.");
console.table(results);
assert.equal(results.input.confirmed, 1);
assert.equal(results.input.rarest, 0);
assert.equal(results.shift.optical, 48);
for (const k of ["erased", "doubled"]) assert.equal(results[k].abstain, results[k].trials);
assert.ok(Object.values(results).every((v) => v.wrong === 0));

for (const set of ["shift", "jpeg95", "jpeg80", "jpeg55"])
  assert.equal(results[set].aligned, results[set].trials);
