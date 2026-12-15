import { test } from "node:test";
import { strict as assert } from "node:assert";
import sharp from "sharp";
import { toChimes } from "../src/chimes.mjs";
import { rng } from "../src/code.mjs";
import { glyphs, readCutScore } from "../src/print-cut.mjs";
import { readScore, ink, xy, pitchX, pitchY, bassXY, spine, barSize, chimeX } from "../src/print.mjs";

// Independent, flat rendering of the open layout. No Canvas, text fonts,
// game state, saved answer or audio. scripts/print-cut.mjs separately
// exercises the actual Canvas artwork through JPEG and H.264.
const palette = ["#ff529e", "#60e2ff", "#d4ff73", "#898898"];
const box = (x, y, w, h, fill) =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
const card = (width, body) =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        width +
        '" height="' +
        (width * 5) / 4 +
        '" viewBox="0 0 1080 1350">' +
        box(0, 0, 1080, 1350, "#0d0913") +
        body +
        "</svg>",
    ),
  );
function paper(width, word, seed, { letters = word, pitches = toChimes(seed), dots = true } = {}) {
  let body = "";
  if (dots)
    for (const x of [84, 996])
      for (const y of [1136, 1174]) body += '<circle cx="' + x + '" cy="' + y + '" r="10" fill="#efdfff"/>';
  pitches.forEach((note, i) => {
    if (note === null) return;
    const height = 20 + 17 * note;
    body += box(118 + 54 * i, 1208 - height, 34, height, "#c69aff");
  });
  word.forEach((v, i) => {
    const x = 216 * (1 + i);
    body += box(x - 92, 825, 184, 170, palette[v ?? 3]);
    body +=
      '<path transform="translate(' +
      x +
      ' 910)" fill="#130c1a" fill-rule="evenodd" d="' +
      glyphs[letters[i] ?? 3] +
      '"/>';
  });
  return card(width, body);
}
const pixels = (picture) => picture.ensureAlpha().raw().toBuffer();
const read = (data, w = 540) => readCutScore(data, w, (w * 5) / 4);

test("Cut score · all 16 rest masks and five shuffles survive JPEG and independent channel noise", async () => {
  const random = rng(933),
    widths = [320, 480, 540, 720],
    qualities = [40, 55, 70, 85, 95];
  const seeds = [0, 1, 0x80000000, 0xffffffff, 0x8d2afef1];
  for (const [i, seed] of seeds.entries())
    for (let mask = 0; mask < 16; mask++) {
      const word = Array.from({ length: 4 }, (_, k) => (mask & (1 << k) ? null : (k + i) % 3));
      const width = widths[(i + mask) % widths.length],
        quality = qualities[(i + mask) % qualities.length];
      const jpeg = await paper(width, word, seed).jpeg({ quality }).toBuffer();
      const data = await pixels(sharp(jpeg));
      assert.deepEqual(read(data, width), { word, seed });
      const noisy = new Uint8ClampedArray(data);
      for (let p = width * width * 3; p < data.length; p += 4)
        for (let k = 0; k < 3; k++) noisy[p + k] += random() * 30 - 15;
      assert.deepEqual(read(noisy, width), { word, seed });
    }
});

test("Cut score · a rest is printed explicitly, mismatched glyphs and colours always fail", async () => {
  const word = [0, 1, 2, null],
    conflict = { code: "CONFLICT" };
  const original = await pixels(paper(540, word, 0));
  assert.deepEqual(read(original), { word, seed: 0 });
  for (const [k, note] of word.entries())
    for (const other of word) {
      if (other === note) continue;
      const letters = word.slice();
      letters[k] = other;
      const data = await pixels(paper(540, word, 0, { letters }));
      assert.throws(() => read(data), conflict);
    }
  for (const pitches of [
    [...Array(15).fill(0), 1],
    [null, ...Array(15).fill(0)],
  ]) {
    const data = await pixels(paper(540, word, 0, { pitches }));
    assert.throws(() => read(data), conflict);
  }
  // Local damage to one key or one chime must not invent any other glyph.
  const raw = { width: 540, height: 675, channels: 4 };
  for (const [left, top, width, height] of [
    [62, 414, 92, 83],
    [171, 414, 92, 83],
    [278, 414, 92, 83],
    [386, 414, 92, 83],
    [57, 548, 22, 60],
  ]) {
    const patch = { left, top, width, height };
    const blurred = await sharp(original, { raw }).extract(patch).blur(6).png().toBuffer();
    const damaged = await pixels(sharp(original, { raw }).composite([{ input: blurred, left, top }]));
    assert.throws(() => read(damaged), conflict);
  }
  const transparent = Buffer.from(original);
  for (let j = 430; j < 475; j++) for (let i = 65; i < 150; i++) transparent[4 * (j * 540 + i) + 3] = 0;
  assert.throws(() => read(transparent), conflict);
});

test("Cut score · reject a working older score, missing calibration, an empty picture or invalid dimensions", async () => {
  let body = "";
  toChimes(0).forEach((n, i) => {
    body += box(chimeX(i) - 15, spine - barSize(n), 30, barSize(n), "#c89bff");
  });
  for (let i = 0; i < 9; i++) {
    const [x, y] = xy(i);
    for (let j = 0; j < 4; j++) body += box(x + pitchX(j) - 18, y + pitchY - 19, 36, 38, ink[(j + i) % 3]);
  }
  for (let j = 0; j < 4; j++) {
    const [x, y] = bassXY(j);
    body += box(x - 18, y - 19, 36, 38, ink[j % 3]);
  }
  const old = await pixels(card(540, body));
  assert.equal(readScore(old, 540, 675).length, 9);
  assert.throws(() => read(old));
  const partial = await pixels(paper(540, [0, 1, null, null], 1, { dots: false }));
  assert.throws(() => read(partial));
  assert.throws(() => read(Buffer.alloc(old.length, 255)));
  assert.throws(() => readCutScore(old.subarray(1), 540, 675));
  assert.throws(() => readCutScore(old, 675, 540));
});

// Assemble all 4⁴ visual words, independently of which ones are musically
// consistent. The optical reader must never complete or correct a chord.
test("Cut score · every word is transcribed literally, including discordant words", async () => {
  const symbols = [0, 1, 2, null],
    width = 320,
    seed = 5334;
  const plates = await Promise.all(symbols.map((n) => pixels(paper(width, Array(4).fill(n), seed))));
  const frame = Buffer.from(plates[0]);
  for (let code = 0; code < 256; code++) {
    const word = [];
    for (let i = 0; i < 4; i++) {
      const n = (code >> (2 * i)) & 3;
      word.push(symbols[n]);
      for (let y = 240; y < 300; y++) {
        const first = (y * width + 32 + i * 64) * 4;
        plates[n].copy(frame, first, first, first + 64 * 4);
      }
    }
    assert.deepEqual(read(frame, width), { word, seed });
  }
});

test("Cut score · random images, random letters and random chimes never become an answer", async () => {
  const random = rng(796658),
    width = 320;
  const clean = await pixels(paper(width, [2, null, 1, 0], 412));
  const corrupt = (left, top, w, h) => {
    const image = Buffer.from(clean);
    for (let y = top; y < top + h; y++) {
      for (let x = left; x < left + w; x++) {
        const i = (y * width + x) * 4;
        for (let k = 0; k < 3; k++) image[i + k] = random() * 256;
      }
    }
    return image;
  };
  for (let i = 0; i < 16; i++) {
    assert.throws(() => read(corrupt(0, 0, width, 400), width));
    // Keep the four calibration dots and replace just one glyph or chime.
    for (const region of [
      [47 + 64 * (i % 4), 253, 34, 34],
      [35 + 16 * i, 326, 10, 32],
    ]) {
      assert.throws(() => read(corrupt(...region), width), { code: "CONFLICT" });
    }
  }
});
