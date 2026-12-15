import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { loadSource, rect } from "../src/vision.mjs";
import { correlation, opticalRead } from "../src/optics.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { readWav, listen } from "../src/listen.mjs";

const {
  input: { width, height },
  icons,
  red,
  ref,
} = await loadSource();
const original = opticalRead(red, width, ref, icons);
const target = rect(icons[original.first]);
const crop = (icon) => {
  const out = Buffer.alloc(icon.w * icon.h);
  for (let i = 0; i < icon.h; i++) {
    const start = (icon.y + i) * width + icon.x;
    red.copy(out, i * icon.w, start, start + icon.w);
  }
  return out;
};

async function resize(icon, w, h, kernel = "lanczos3") {
  return sharp(crop(icon), { raw: { width: icon.w, height: icon.h, channels: 1 } })
    .resize(w, h, { kernel, fit: "fill" })
    .extractChannel(0)
    .raw()
    .toBuffer();
}

function stamp(out, stride, x, y, tile, w, h) {
  for (let j = 0; j < h; j++) out.set(tile.subarray(j * w, j * w + w), (y + j) * stride + x);
}

test("Resized copies • full-board veto with and without a separation from neighbours", async () => {
  const saved = JSON.parse(await readFile("example/receipt.json"));
  assert.equal(original.present, true);
  assert.deepEqual(original, saved.check);
  assert.deepEqual(target, saved.location);
  const { pcm, hz } = readWav(await readFile("example/Hidden-Tracks.wav"));
  const tracks = listen(pcm, hz, true);
  for (const [w, h] of [
    [19, 27],
    [22, 31],
    [23, 33],
  ]) {
    const tile = await resize(target, w, h);
    for (const halo of [0, 2]) {
      const x = Math.floor(width / 3),
        y = Math.floor(height / 4);
      const changed = Buffer.from(red);
      if (halo)
        for (let j = y - halo; j < y + h + halo; j++)
          changed.fill(0, j * width + x - halo, j * width + x + w + halo);
      stamp(changed, width, x, y, tile, w, h);
      const found = locate(changed, width, height, tracks, icons);
      const result = opticalRead(changed, width, ref, found.icons);
      assert.equal(result.present, false);
      assert.equal(checkPixels(changed, width, ref, found), null);
      // Even a proposal held fixed at the untouched original is vetoed.
      const held = opticalRead(changed, width, ref, icons);
      assert.equal(held.first, original.first);
      assert.equal(held.best, original.best);
      assert.equal(held.present, false);
      assert.ok(held.best - held.runnerUp < 0.14);
    }
  }
});

// Model a fused copy missing from the component list. Only the original
// and an unrelated crop are visible to the initial ranking. Search must
// work on an unaligned view, up to and including the final legal pixel.
const stride = 118,
  rows = 119;
const scene = crop({ x: Math.floor(width / 6), y: Math.floor(height / 5), w: stride, h: rows });
const anchors = [
  { ...target, x: 3, y: 2 },
  { x: 33, y: 64, w: 15, h: 15 },
];
stamp(scene, stride, 3, 2, crop(target), target.w, target.h);
function places(w, h) {
  return [
    [stride - w, 0],
    [0, rows - h],
    [stride - w, rows - h],
    [50, 50],
    [35, 0],
    [0, 50],
  ];
}
function check(tile, w, h, want, label) {
  for (const [x, y] of places(w, h)) {
    const frame = new Uint8Array(scene.length + 1).subarray(1);
    frame.set(scene);
    stamp(frame, stride, x, y, tile, w, h);
    const actual = opticalRead(frame, stride, ref, anchors);
    assert.equal(actual.first, 0);
    assert.equal(actual.present, want, label + " at " + x + "," + y);
  }
}
test("Resized copies • 846 combinations of scale, placement and sampling kernel", async () => {
  assert.equal(opticalRead(scene, stride, ref, anchors).present, true);
  // Width and height round independently. Include each distinct integer
  // size from 60% to 150%, including the edge of the 150% interval.
  const sizes = new Set([0.6, 1.5]);
  for (const side of [target.w, target.h]) {
    for (let k = Math.ceil(0.6 * side - 0.5); k + 0.5 < 1.5 * side; k++) sizes.add((k + 0.5 + 1e-6) / side);
  }
  const shapes = new Set();
  for (const scale of sizes) {
    const w = Math.round(scale * target.w),
      h = Math.round(scale * target.h);
    const name = w + "x" + h;
    if (shapes.has(name)) continue;
    shapes.add(name);
    for (const kernel of ["nearest", "linear", "lanczos3"])
      check(await resize(target, w, h, kernel), w, h, false, kernel + " " + name);
  }
  assert.equal(shapes.size, 47);
});

test("Resized copies • no false veto on 480 instances of the 20 closest other symbols", async () => {
  const others = icons
    .filter((_, i) => i !== original.first)
    .map((icon) => ({ icon, score: correlation(red, width, ref, icon) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  for (const { icon } of others)
    for (const h of [21, 30, 33, 39]) {
      const w = Math.round((h * target.w) / target.h);
      check(await resize(icon, w, h), w, h, true, "Other symbol " + icon.x + "," + icon.y);
    }
});
