import { isDeepStrictEqual } from "node:util";
import { deal, crossCheck } from "./code.mjs";
import { localRead } from "./optics.mjs";
import { readJev } from "./jev.mjs";
import { rect, audit, digest } from "./vision.mjs";

export function localEvidence(source, seed) {
  return localRead(deal(seed), source.icons, source.ref);
}

export function receipt(source, seed, mode, evidence, assets) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw Error("Seed must be a uint32");
  const deck = deal(seed),
    { input, icons } = source;
  const check = audit(source);
  let reading;
  if (mode === "jev") reading = readJev(evidence, deck);
  else if (mode === "local") {
    if (!isDeepStrictEqual(evidence, localEvidence(source, seed))) throw Error("Local shape scores differ");
    reading = { rows: evidence.rows, spatial: check.first, present: check.present };
  } else throw Error("Unknown run mode");
  const result = crossCheck(deck, reading.rows, reading.spatial, reading.present);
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
