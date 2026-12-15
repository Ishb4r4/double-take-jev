import { isDeepStrictEqual } from "node:util";
import { deal, crossCheck } from "./code.mjs";
import { localRead } from "./optics.mjs";
import { readJev } from "./jev.mjs";
import { rect, audit, digest } from "./vision.mjs";

export function localEvidence(source, seed) {
  return localRead(deal(seed), source.icons, source.ref);
}

// A correct atlas cell alone is insufficient. Intersect the reported
// rectangle with the *projected crop* in that cell, in atlas pixels.
// plates() fits each crop into a centered 208 × 208 area on a 280 px tile.
// This 50% IoU gate is specific to that layout, not a confidence score.
function checkBox(box, cell, { w, h }) {
  const scale = 208 / Math.max(w, h);
  const x = 280 * ((cell % 3) + 0.5),
    y = 280 * (Math.floor(cell / 3) + 0.5);
  const left = 840 * box.left,
    right = 840 * box.right;
  const top = 840 * box.top,
    bottom = 840 * box.bottom;
  const overlap = (start, end, center, radius) =>
    Math.max(0, Math.min(end, center + radius) - Math.max(start, center - radius));
  const intersection = overlap(left, right, x, (w * scale) / 2) * overlap(top, bottom, y, (h * scale) / 2);
  const union = w * h * scale * scale + (right - left) * (bottom - top) - intersection;
  if (intersection < 0.5 * union) throw Error("Box does not corroborate the projected symbol");
}

export function receipt(source, seed, mode, evidence, assets) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error("Seed must be a uint32");
  const deck = deal(seed),
    { input, icons } = source;
  let reading, check;
  if (mode === "jev") reading = readJev(evidence, deck);
  else if (mode === "local") {
    if (!isDeepStrictEqual(evidence, localEvidence(source, seed))) throw Error("Local shape scores differ");
    check = audit(source);
    reading = { rows: evidence.rows, spatial: check.first, present: check.present };
  } else throw Error("Unknown run mode");
  const result = crossCheck(deck, reading.rows, reading.spatial, reading.present);
  if (mode === "jev") {
    checkBox(evidence.answers.where.box, deck.atlas.indexOf(result.id), icons[result.id]);
    check = audit(source);
  }
  if (!check.present || check.first !== result.id)
    throw Error("Could not corroborate the result against the full image");
  return {
    version: 2,
    mode,
    input,
    seed,
    count: icons.length,
    candidates: icons.slice(0, 9).map(rect),
    deck,
    assets: Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, digest(v)])),
    evidence,
    reading,
    check,
    result,
    location: rect(icons[result.id]),
  };
}
