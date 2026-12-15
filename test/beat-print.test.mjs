import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { drawBeat, readBeat } from "../src/beat-print.mjs";
import { glyphs, readCutScore } from "../src/print-cut.mjs";
import { toChimes } from "../src/chimes.mjs";
import { rng } from "../src/code.mjs";

// Record the actual circles and connector in SVG. This exercises the
// painter without a browser. The rest of the score is drawn independently.
const rectangle = (x, y, w, h, colour) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${colour}"/>`;
const circle = (x, y, r, colour) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`;
const line = (pattern) => {
  let result = "",
    shape;
  drawBeat(
    {
      save() {},
      restore() {},
      beginPath() {},
      fillRect(x, y, w, h) {
        assert.ok(y >= 1010 && y + h <= 1088);
        result += rectangle(x, y, w, h, this.fillStyle);
      },
      arc(x, y, r) {
        assert.ok(y - r >= 1010 && y + r <= 1088);
        shape = [x, y, r];
      },
      fill() {
        result += circle(...shape, this.fillStyle);
      },
    },
    pattern,
  );
  return result;
};
const offer = { word: [null, null, 1, null], seed: 0xfedcba98 };
let card = rectangle(0, 0, 1080, 1350, "#0b0710");
offer.word.forEach((n, i) => {
  const x = 216 + 216 * i;
  card += rectangle(x - 92, 825, 184, 170, n === null ? "#898898" : "#60e2ff");
  card += `<path transform="translate(${x} 910)" fill="#130c1a" fill-rule="evenodd" d="${glyphs[n ?? 3]}"/>`;
});
for (const x of [84, 996]) for (const y of [1136, 1174]) card += circle(x, y, 10, "#efdfff");
toChimes(offer.seed).forEach((v, i) => {
  const h = 20 + 17 * v;
  card += rectangle(118 + 54 * i, 1208 - h, 34, h, "#c69aff");
});
const sheet = (width, ink) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${(width * 5) / 4}" viewBox="0 0 1080 1350">${card}${ink}</svg>`,
    ),
  );
const rgba = (source) => source.ensureAlpha().raw().toBuffer();
function check(bytes, width, expected) {
  const height = (width * 5) / 4;
  assert.deepEqual(readCutScore(bytes, width, height), offer);
  assert.equal(readBeat(bytes, width, height), expected);
}

test("Printed drums • every eight-tap pattern is independent of the visible score", async () => {
  // All 256 combinations from one full and one hollow plate.
  const source = await Promise.all(["0", "1"].map((bit) => rgba(sheet(320, line(bit.repeat(8))))));
  const data = Buffer.from(source[0]);
  for (let index = 0; index < 256; index++) {
    const bits = index.toString(2).padStart(8, "0");
    for (let i = 0; i < 8; i++)
      for (let y = 300; y < 322; y++) {
        const start = (y * 320 + 32 * (i + 1)) * 4;
        source[Number(bits[i])].copy(data, start, start, start + 32 * 4);
      }
    check(data, 320, bits);
  }
});

test("Printed drums • JPEG 4:2:0, reduction, channel noise and recomposition", async () => {
  const random = rng(1536);
  for (const width of [320, 480, 540, 720])
    for (const quality of [40, 55, 75, 95]) {
      for (const bits of ["00000000", "11111111", "10010010", "01011001"]) {
        const jpeg = await sheet(width, line(bits)).jpeg({ quality, chromaSubsampling: "4:2:0" }).toBuffer();
        const data = await rgba(sharp(jpeg));
        check(data, width, bits);
        const noisy = new Uint8ClampedArray(data);
        for (let i = width * width * 3; i < noisy.length; i += 4)
          for (let k = 0; k < 3; k++) noisy[i + k] += random() * 30 - 15;
        check(noisy, width, bits);
        if (quality === 40 && width !== 540) check(await rgba(sharp(jpeg).resize(540)), 540, bits);
      }
    }
});

test("Printed drums • blank, legacy, obscured and contradictory marks leave the main score intact", async () => {
  assert.equal(line(null), "");
  const bits = "10010010",
    ink = line(bits);
  for (const changed of [
    "",
    ink + rectangle(250, 1020, 56, 56, "#0b0710"),
    ink + circle(162, 1049, 11, "#191122"),
    ink + circle(270, 1049, 12, "#d7ff7c"),
    ink + rectangle(320, 1015, 294, 69, "#6ce1ff"),
    ink.replaceAll("#d7ff7c", "#6ce1ff"),
  ]) {
    check(await rgba(sheet(540, changed)), 540, null);
  }
  const data = await rgba(sheet(540, ink));
  for (let y = 514; y < 535; y++) for (let x = 72; x < 90; x++) data[4 * (y * 540 + x) + 3] = 0;
  check(data, 540, null);
  assert.equal(readBeat(null, 540, 675), null);
  assert.equal(readBeat(data, 675, 540), null);
  assert.equal(readBeat(data.subarray(1), 540, 675), null);
  assert.throws(() => line("0001001x"));
});
