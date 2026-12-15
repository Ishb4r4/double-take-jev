// Regression controls for contradictory inputs. None of these are new Jev calls.
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { readJev } from "../src/jev.mjs";
import { receipt } from "../src/run.mjs";
import { loadSource } from "../src/vision.mjs";
import { opticalRead, components } from "../src/optics.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { albumPCM } from "../src/flight.mjs";
import { pressAlbum, waveFile, beat, pickup, rate } from "../src/music.mjs";
import { listen, readWav } from "../src/listen.mjs";
import { toChimes } from "../src/chimes.mjs";
import { xy, bassXY, pitchX, pitchY, chimeX, barSize, spine, readScore } from "../src/print.mjs";

const report = JSON.parse(await readFile("example/receipt.json"));
const { seed, deck, evidence, reading, location } = report;
const source = await loadSource();
const album = hiddenAlbum(report, seed ^ 9);

test("Choice probabilities may be rounded and distinct from confidence but must support the choice", () => {
  const read = (row, confidence = null) => {
    const e = structuredClone(evidence);
    Object.assign(e.answers.row1, row);
    e.answers.where.confidence = confidence;
    return readJev(e, deck);
  };
  assert.deepEqual(read({}), reading);
  assert.deepEqual(read({ probabilities: { A: 0.43, B: 0.33, C: 0.23 } }), reading);
  for (const confidence of [-1, 1.1, "1", Infinity, NaN]) {
    assert.throws(() => read({ confidence }), /confidence/);
    assert.throws(() => read({}, confidence), /Box/);
  }
  for (const probabilities of [
    { A: 0, B: 0, C: 1 },
    { A: 0.3, B: 0.48, C: 0.22 },
    { A: 0.33, B: 0.33, C: 0.3 },
    { A: 1, B: 0, C: -0.01 },
    { A: 1, B: 0, C: NaN },
    { A: 1, B: 0 },
    { A: 1, B: 0, C: 0, D: 0 },
    null,
  ])
    assert.throws(() => read({ probabilities }), /probabilities/);
});

test("An entirely black 31 × 31 Box in the right atlas cell is not spatial evidence", async () => {
  const crop = await sharp("example/plates/atlas.png")
    .extract({ left: 310, top: 590, width: 31, height: 31 })
    .removeAlpha()
    .raw()
    .toBuffer();
  assert.ok(crop.every((x) => x === 0));
  const e = structuredClone(evidence);
  e.answers.where.box = { left: 310 / 840, top: 590 / 840, right: 341 / 840, bottom: 621 / 840 };
  assert.deepEqual(readJev(e, deck), reading);
  assert.throws(() => receipt(source, seed, "jev", e, {}), /Box/);
});

test("A full copy of the winner vetoes a match even if it merges into a larger component", () => {
  const {
    input: { width, height },
    red,
    ref,
    icons,
  } = source;
  const { x, y, w, h } = location;
  const tracks = album.map((word) => ({ word, seed, bass: reading.rows }));
  const line = y * width + x;
  const edge = red.subarray(line, line + w).findIndex((v) => v >= 90);
  assert.ok(edge >= 0);
  for (const [l, t] of [
    [75, 70],
    [70, 100],
    [100, 100],
    [54, 81],
  ]) {
    for (const shape of ["isolated", "extended", "touching"]) {
      const copy = Uint8Array.from(red);
      if (shape !== "touching")
        for (let j = t - 8; j < t + h + 8; j++) copy.fill(0, j * width + l - 9, j * width + l + w + 9);
      for (let j = 0; j < h; j++) {
        const start = (y + j) * width + x;
        copy.set(red.subarray(start, start + w), (t + j) * width + l);
      }
      if (shape === "extended") for (let j = 1; j <= 3; j++) copy[(t - j) * width + l + edge] = 255;
      for (const baseline of [null, icons]) {
        const found = locate(copy, width, height, tracks, baseline);
        const result = opticalRead(copy, width, ref, found.icons);
        assert.equal(result.present, false);
        assert.equal(result.best, result.runnerUp);
        assert.equal(checkPixels(copy, width, ref, found), null);
      }
    }
  }
});

test("A touching duplicate remains ambiguous after lossy recompression", async () => {
  const {
    red,
    puzzle,
    ref,
    input: { width, height },
  } = source;
  const { x, y, w, h } = location;
  const rgb = await sharp(puzzle).removeAlpha().raw().toBuffer();
  for (const [original, channels] of [
    [red, 1],
    [rgb, 3],
  ]) {
    const copy = Buffer.from(original);
    for (let j = 0; j < h; j++) {
      const start = ((y + j) * width + x) * channels;
      original.copy(copy, channels * ((100 + j) * width + 100), start, start + w * channels);
    }
    for (const pixels of [original, copy]) {
      const jpeg = await sharp(pixels, { raw: { width, height, channels } }).jpeg({ quality: 30 }).toBuffer();
      const channel = await sharp(jpeg).extractChannel(0).raw().toBuffer();
      const result = opticalRead(channel, width, ref, components(channel, width, height));
      assert.equal(result.present, pixels === original);
    }
  }
});

test("The duplicate screen includes the bottom-right crop, odd strides and unaligned buffers", () => {
  const { input, red, ref } = source;
  const { x, y, w, h } = location;
  const first = { x: 0, y: 0, w, h };
  const icons = [first, { ...first, x: w + 1 }];
  for (let stride = 3 * w + 4; stride < 3 * w + 8; stride++)
    for (let pad = 0; pad < 4; pad++) {
      const height = 2 * h + 5;
      const view = new Uint8Array(stride * height + pad).subarray(pad);
      function stamp(point) {
        for (let j = 0; j < h; j++) {
          const start = (y + j) * input.width + x;
          view.set(red.subarray(start, start + w), point + j * stride);
        }
      }
      stamp(0);
      assert.equal(opticalRead(view, stride, ref, icons).present, true);
      stamp((height - h) * stride + stride - w);
      assert.equal(opticalRead(view, stride, ref, icons).present, false);
    }
});

test("Incompatible or partially erased bass cannot be mistaken for an older album", () => {
  function decode(pcm) {
    const sound = readWav(waveFile(pcm));
    return listen(sound.pcm, sound.hz, true);
  }
  const left = albumPCM(album, seed, [0, 2, 0, 1]);
  const right = albumPCM(album, seed, [2, 2, 1, 2]);
  for (const cut of [1, 4, 5, 8]) {
    const at = (cut * left.length) / 9;
    const mix = left.slice();
    mix.set(right.subarray(at), at);
    assert.throws(() => decode(mix), { code: "CONFLICT" });
  }
  const legacy = pressAlbum(album, seed);
  assert.ok(decode(legacy).every((track) => !track.bass));
  const erasure = pressAlbum(album, seed, reading.rows);
  for (let i = 0; i < 9; i++)
    for (const j of [3, 7]) {
      const at = (i * erasure.length) / 9 + Math.round((pickup + j * beat) * rate);
      erasure.set(legacy.subarray(at, at + Math.round(beat * rate)), at);
    }
  assert.throws(() => decode(erasure), { code: "CONFLICT" });
});

// Draw only the score's visible color samples, with no game UI or metadata.
test("A blank legacy target remains valid, any partial or ambiguous target is refused", () => {
  const data = new Uint8ClampedArray(540 * 675 * 4);
  const colors = [
    [255, 88, 161, 255],
    [98, 223, 255, 255],
    [213, 255, 120, 255],
    [170, 80, 255, 255],
    [0, 0, 0, 255],
  ];
  function patch(x, y, color, dx = 19, dy = 20) {
    for (let a = x - dx; a < x + dx; a++)
      for (let b = y - dy; b < y + dy; b++)
        data.set(colors[color], 4 * (Math.floor(a / 2) + 540 * Math.floor(b / 2)));
  }
  for (const [i, n] of toChimes(seed).entries())
    patch(chimeX(i), spine - barSize(n) / 2, 3, 12, barSize(n) / 2);
  for (const [i, word] of album.entries()) {
    const [x, y] = xy(i);
    word.forEach((n, j) => patch(x + pitchX(j), y + pitchY, n));
  }
  const read = () => readScore(data, 540, 675)[0];
  const target = () => reading.rows.forEach((note, i) => patch(...bassXY(i), note));
  assert.equal(read().bass, null);
  target();
  assert.deepEqual(read().bass, reading.rows);
  for (let i = 0; i < 4; i++) {
    target();
    patch(...bassXY(i), 4);
    assert.throws(read, { code: "CONFLICT" });
    const [x, y] = bassXY(i);
    patch(x - 10, y, 0, 10);
    patch(x + 10, y, 1, 10);
    assert.throws(read, { code: "CONFLICT" });
  }
});
