// Run from the repository root with "node scripts/gauntlet.mjs".
// Offline release checks. No API call, credential, file write or regenerated proof.
// A matching fixture establishes reproducibility, not the server's identity.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { deal, decode, encode, labels } from "../src/code.mjs";
import { describe } from "../src/jev.mjs";
import { digest, loadSource, rect } from "../src/vision.mjs";
import { receipt } from "../src/run.mjs";
import { audience } from "../web/video-code.js";

// This digest pins all fields of the original Jev result, ignoring JSON whitespace.
const original = "386867baceed02ae2e50daf15cb85e6566cc04e30add4a3a92533915697e2877";
const read = (name) => readFile("example/" + name);
const report = JSON.parse(await read("receipt.json"));
assert.equal(digest(JSON.stringify(report)), original, "The original Jev receipt changed");
const html = (await read("Double-Take.html")).toString();
const json = html.match(/<script\b[^>]*\bid=["']packet["'][^>]*>([^<]+)<\/script>/);
assert.ok(json, "No embedded evidence packet");
const packet = JSON.parse(json[1]);
const source = await loadSource();
assert.deepEqual(packet.report, report);
assert.deepEqual(
  packet.areas,
  source.icons.map((icon) => Object.values(rect(icon))),
);
assert.equal(digest(Buffer.from(packet.puzzle.split(",")[1], "base64")), report.input.puzzle);
assert.equal(
  digest(Buffer.from(packet.fallback.split(",")[1], "base64")),
  digest(await readFile("assets/solid.webp")),
);
const files = unzipSync(Buffer.from(packet.archive, "base64"));
const assets = {};
for (const [id, hash] of Object.entries(report.assets)) {
  assets[id] = files["plates/" + id + ".png"];
  assert.equal(digest(assets[id]), hash, id);
}
assert.equal(Object.keys(assets).length, 14);
assert.equal(Object.keys(files).length, 17);
for (const [path, bytes] of Object.entries(files)) {
  // Accommodate Git line-ending conversion for JSON files only.
  const normalize = (obj) =>
    path.endsWith(".json") ? Buffer.from(obj).toString().replaceAll("\r\n", "\n") : digest(obj);
  assert.equal(normalize(bytes), normalize(await read(path)), path);
}
assert.deepEqual(JSON.parse(await read("evidence.json")), report.evidence);
assert.deepEqual(JSON.parse(await read("request.json")), {
  mode: "jev",
  seed: report.seed,
  input: source.input,
  usesJev: true,
  plan: describe(assets),
});
const verify = (evidence) => receipt(source, report.seed, "jev", evidence, assets);
assert.deepEqual(verify(report.evidence), report);
console.log(
  "Original Jev result verified against the puzzle, reference, 1,430 areas and all 17 embedded files.",
);

// Exercise every answer word against every cell and both presence outcomes.
// Even a consistent but wrong word + box must be vetoed by the pixel check.
const words = Array.from({ length: 81 }, (_, n) => [...n.toString(3).padStart(4, "0")].map(Number));
const accepted = [0, 0, 0, 0, 0];
const rejected = [0, 0, 0, 0, 0];
for (const word of words) {
  const errors = word.flatMap((v, k) => (v === report.result.word[k] ? [] : [k]));
  const evidence = structuredClone(report.evidence);
  const a = evidence.answers;
  word.forEach((r, i) => {
    const reply = a["row" + (i + 1)];
    reply.choice = labels[r];
    reply.probabilities = { A: 0, B: 0, C: 0, [reply.choice]: 1 };
    reply.confidence = 1;
  });
  for (const [cell, id] of report.deck.atlas.entries()) {
    const x = cell % 3,
      y = Math.floor(cell / 3);
    a.where.box = { left: (x + 0.2) / 3, right: (x + 0.8) / 3, top: (y + 0.2) / 3, bottom: (y + 0.8) / 3 };
    for (const present of [false, true]) {
      a.present.noul = present ? 0.76 : 0.5;
      if (present && id === report.result.id && errors.length <= 1) {
        const r = verify(evidence);
        assert.deepEqual(r.location, report.location);
        assert.deepEqual(r.result, { ...report.result, corrected: errors[0] ?? null });
        accepted[errors.length]++;
      } else {
        assert.throws(() => verify(evidence), /unambiguous|disagree|corroborate/);
        rejected[errors.length]++;
      }
    }
  }
}
assert.deepEqual(accepted, [1, 8, 0, 0, 0]);
assert.deepEqual(rejected, [17, 136, 432, 576, 288]);
console.log(
  "1,458 synthetic input combinations → 1 exact, 8 repaired, 1,449 rejected. All 432 two-error cases rejected.",
);

// Independent oracle: use the published row positions, not a second call to deal().
const poster = ["639578412", "792561834", "286945731", "819764352"].map((line) =>
  line.match(/.../g).map((row) => [...row].map((v) => +v - 1)),
);
assert.deepEqual(audience.rounds, poster);
function check(deck) {
  const { rounds } = deck;
  const valid = (a) => assert.equal([...a].sort().join(""), "012345678");
  valid(deck.atlas);
  assert.equal(rounds.length, 4);
  for (const rows of rounds) {
    assert.equal(rows.length, 3);
    for (const row of rows) assert.equal(row.length, 3);
    valid(rows.flat());
  }
  const ideal = Array.from({ length: 9 }, (_, id) =>
    rounds.map((rows) => Math.floor(rows.flat().indexOf(id) / 3)),
  );
  for (let id = 0; id < 9; id++) {
    assert.deepEqual(encode(rounds, id), ideal[id]);
    for (let j = 0; j < id; j++) {
      assert.equal(ideal[id].filter((v, k) => v !== ideal[j][k]).length, 3);
    }
  }
  const totals = [0, 0, 0, 0, 0];
  for (const word of words) {
    const answer = decode(rounds, word);
    const correct = ideal[answer.id];
    assert.deepEqual(answer.word, correct);
    const diff = correct.flatMap((v, k) => (v === word[k] ? [] : [k]));
    assert.ok(diff.length <= 1);
    assert.equal(answer.corrected, diff[0] ?? null);
    totals[diff[0] ?? 4]++;
  }
  assert.deepEqual(totals, [18, 18, 18, 18, 9]);
}
check(audience);
check(report.deck);
console.log("All 81 words match the public image layout and all 81 match the separate Jev layout.");
const seeds = new Set([0, 1, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff]);
// Deterministic traversal spreads the sample over the full uint32 range.
for (let i = 1; seeds.size < 4096; i++) seeds.add(Math.imul(i, 0x9e3779b1) >>> 0);
for (const seed of seeds) {
  try {
    check(deal(seed));
  } catch (error) {
    throw new Error("Deal failed for seed " + seed, { cause: error });
  }
}
console.log(
  seeds.size +
    " shuffled deals × 81 words → " +
    seeds.size * 81 +
    " decoded. All symbol pairs differ in exactly three rounds.",
);
