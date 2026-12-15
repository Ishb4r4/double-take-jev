import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { components, rank, reference, opticalRead } from "./optics.mjs";
import { deal, labels } from "./code.mjs";

export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const rect = ({ x, y, w, h }) => ({ x, y, w, h });
export async function loadSource(input = "puzzle.jpg") {
  const [puzzle, favicon] = await Promise.all([readFile(input), readFile("ref.png")]);
  return inspect(puzzle, favicon);
}
export async function inspect(puzzle, favicon) {
  const [source, brand] = await Promise.all([
    sharp(puzzle, { limitInputPixels: 4_000_000 })
      .removeAlpha()
      .toColourspace("srgb")
      .extractChannel(0)
      .raw()
      .toBuffer({ resolveWithObject: true }),
    sharp(favicon).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  const { width, height } = source.info;
  const ref = reference(brand.data, brand.info.width, brand.info.height);
  const icons = rank(components(source.data, width, height));
  if (icons.length < 9) throw Error("Not enough candidates in this image");
  const input = { width, height, puzzle: digest(puzzle), reference: digest(favicon) };
  return { input, puzzle, icons, ref, red: source.data };
}

export function audit({ red, input, icons, ref }) {
  return opticalRead(red, input.width, ref, icons);
}

const unit = 280;
export async function targetPNG(ref, size = unit) {
  // Render the official mark in the same polarity as the clues.
  const rgb = Buffer.alloc(ref.ink.length * 3);
  for (let i = 0; i < ref.ink.length; i++) if (ref.ink[i]) rgb.writeUIntBE(0xfa0a70, i * 3, 3);
  const pad = 32;
  return sharp(rgb, { raw: { width: ref.w, height: ref.h, channels: 3 } })
    .resize(size - 2 * pad, size - 2 * pad, { fit: "contain", background: "black" })
    .extend({ left: pad, right: pad, top: pad, bottom: pad, background: "black" })
    .png()
    .toBuffer();
}
export async function cutTiles({ icons, puzzle }, n = unit) {
  return Promise.all(
    icons
      .slice(0, 9)
      .map(({ x, y, w, h }) =>
        sharp(puzzle)
          .extract({ left: x, top: y, width: w, height: h })
          .resize(n, n, { fit: "contain", background: "black" })
          .removeAlpha()
          .png()
          .toBuffer(),
      ),
  );
}
export async function plates(source, seed) {
  const deck = deal(seed);
  const [tiles, target] = await Promise.all([cutTiles(source, 208), targetPNG(source.ref, 320)]);
  // One tile = 280 square. A strip is 840 x 280, atlas 840 x 840.
  // No source coordinates, rankings, answers or hidden ID labels reach Jev.
  function mount(items) {
    return sharp({
      create: { width: 3 * unit, height: (items.length / 3) * unit, channels: 3, background: "black" },
    })
      .composite(
        items.map((id, k) => ({
          input: tiles[id],
          left: unit * (k % 3) + 36,
          top: unit * Math.floor(k / 3) + 36,
        })),
      )
      .png({ palette: true, colours: 64, dither: 0 })
      .toBuffer();
  }
  const pending = [
    ["target", target],
    ["atlas", mount(deck.atlas)],
  ];
  deck.rounds.forEach((rows, i) =>
    rows.forEach((row, j) => pending.push(["r" + (i + 1) + labels[j], mount(row)])),
  );
  return Object.fromEntries(await Promise.all(pending.map(async ([k, p]) => [k, await p])));
}

export async function pinpoint({ input, puzzle, icons }, id) {
  const { width, height } = input,
    { x, y, w, h } = icons[id],
    cx = x + w / 2,
    cy = y + h / 2;
  const overlay = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <g transform="translate(${cx} ${cy})" fill="none">
      <circle r="38" stroke="#0b0611" stroke-width="10"/>
      <circle r="38" stroke="#ecff6e" stroke-width="4"/>
      <path d="M0 -60 v14 M0 46 v14 M-60 0h14 M46 0h14" stroke="#ecff6e" stroke-width="3"/>
    </g></svg>`);
  return sharp(puzzle)
    .composite([{ input: overlay }])
    .png()
    .toBuffer();
}
