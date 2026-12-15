import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { ids, deal, decode, encode, crossCheck, readBox, labels } from "../src/code.mjs";
import { inspect, plates, audit } from "../src/vision.mjs";
import { askJev, readJev } from "../src/jev.mjs";
import { receipt, localEvidence } from "../src/run.mjs";

const puzzle = await readFile("puzzle.jpg"),
  ref = await readFile("ref.png");
const source = await inspect(puzzle, ref);
const seed = 42,
  assets = await plates(source, seed),
  deck = deal(seed);
const proof = receipt(source, seed, "local", localEvidence(source, seed), assets);
const location = { x: 1176, y: 599, w: 21, h: 30 };

test("Every symbol, every single lie, every alternate answer, 1,000 different deals", () => {
  for (let s = 0; s < 1000; s++) {
    const { rounds } = deal(s);
    const observed = new Set();
    for (const id of ids) {
      const word = encode(rounds, id);
      assert.deepEqual(decode(rounds, word), { id, word, corrected: null });
      observed.add(word.join(""));
      for (let k = 0; k < 4; k++)
        for (let v = 0; v < 3; v++) {
          if (v === word[k]) continue;
          const answer = word.with(k, v);
          assert.deepEqual(decode(rounds, answer), { id, word, corrected: k });
          observed.add(answer.join(""));
        }
    }
    assert.equal(observed.size, 81);
  }
});

test("Two errors cannot be corrected and spatial disagreement is rejected", () => {
  for (const id of ids) {
    const word = encode(deck.rounds, id);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < i; j++)
        for (const a of [1, 2])
          for (const b of [1, 2]) {
            const twice = word.with(i, (word[i] + a) % 3).with(j, (word[j] + b) % 3);
            assert.throws(() => crossCheck(deck, twice, id, true), /disagree/);
          }
  }
});

test("Bad words and invalid, tiny, oversized or off-center boxes are rejected", () => {
  for (const a of [[0, 1, 2], ["A", 1, 0, 1], [0, 0, 0, 3], Array(4), null])
    assert.throws(() => decode(deck.rounds, a));
  const valid = { left: 0.05, right: 0.25, top: 0.04, bottom: 0.26 };
  assert.equal(readBox(valid, deck.atlas), deck.atlas[0]);
  for (const change of [
    { left: -0.01 },
    { left: "0.05" },
    { right: 1.1 },
    { right: NaN },
    { top: 0.3 },
    { left: 0.24 },
    { right: 0.52 },
    { left: 0.16, right: 0.5 },
  ])
    assert.throws(() => readBox({ ...valid, ...change }, deck.atlas));
});

test("Original image, no coordinates in the local reader", () => {
  assert.equal(proof.input.puzzle, "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b");
  assert.equal(proof.count, 1430);
  assert.deepEqual(proof.location, location);
  assert.ok(proof.check.best > 0.9 && proof.check.runnerUp < 0.46);
  assert.equal(proof.result.corrected, null);
});

test("Exact mask ranking matches brute-force nearest neighbor for all candidates", () => {
  const a = source.icons;
  const dist = a.map(() => 1);
  const lut = Uint8Array.from({ length: 65536 }, (_, i) => i.toString(2).split("1").length - 1);
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < i; j++) {
      let same = 0;
      for (let k = 0; k < 32; k++) {
        const both = a[i].mask[k] & a[j].mask[k];
        same += lut[both & 65535] + lut[both >>> 16];
      }
      const d = 1 - (2 * same) / (a[i].area + a[j].area);
      dist[i] = Math.min(dist[i], d);
      dist[j] = Math.min(dist[j], d);
    }
  assert.deepEqual(
    dist,
    a.map((v) => v.rarity),
  );
});

async function moveImage(dx, dy) {
  // Cyclic translations change the answer and leave the logo intact.
  const { width: w, height: h } = source.input;
  const raw = await sharp(puzzle).removeAlpha().raw().toBuffer();
  const shifted = Buffer.alloc(raw.length);
  for (let y = 0; y < h; y++) {
    const src = y * w * 3,
      dst = ((y + dy) % h) * w * 3;
    raw.copy(shifted, dst + dx * 3, src, src + (w - dx) * 3);
    raw.copy(shifted, dst, src + (w - dx) * 3, src + w * 3);
  }
  return inspect(
    await sharp(shifted, { raw: { width: w, height: h, channels: 3 } })
      .png({ compressionLevel: 1 })
      .toBuffer(),
    ref,
  );
}

test("Logo survives cyclic relocation to different quadrants", async () => {
  for (const [x, y] of [
    [200, 200],
    [630, 445],
    [995, 112],
    [52, 650],
  ]) {
    const shifted = await moveImage(x, y);
    const r = receipt(shifted, x, "local", localEvidence(shifted, x), {});
    assert.deepEqual(r.location, { ...location, x: (location.x + x) % 1671, y: (location.y + y) % 941 });
  }
});

test("No logo and duplicated logo both abstain", async () => {
  const { x, y, w, h } = location;
  const copy = await sharp(puzzle).extract({ left: x, top: y, width: w, height: h }).png().toBuffer();
  for (const stamp of [
    [{ input: { create: { width: w, height: h, channels: 3, background: "black" } }, left: x, top: y }],
    [
      { input: { create: { width: 46, height: 46, channels: 3, background: "black" } }, left: 64, top: 64 },
      { input: copy, left: 76, top: 70 },
    ],
  ]) {
    const altered = await inspect(await sharp(puzzle).composite(stamp).png().toBuffer(), ref);
    assert.equal(audit(altered).present, false);
    assert.throws(() => receipt(altered, seed, "local", localEvidence(altered, seed), {}), /unambiguous/);
  }
});

function testReply() {
  const id = proof.result.id,
    k = deck.atlas.indexOf(id);
  const x = k % 3,
    y = Math.floor(k / 3);
  return {
    model: "jev-test-transport",
    usage: { input_tokens: null, output_tokens: null },
    answers: {
      ...Object.fromEntries(
        proof.result.word.map((v, i) => ["row" + (i + 1), { type: "choice", choice: labels[v] }]),
      ),
      where: {
        type: "box",
        box: { left: (x + 0.2) / 3, right: (x + 0.8) / 3, top: (y + 0.1) / 3, bottom: (y + 0.9) / 3 },
      },
      present: { type: "noul", noul: 0.95 },
    },
  };
}
test("Real JS SDK serializes six typed questions, 14 legal PNG assets, one POST and no coordinates (mock HTTP)", async () => {
  let calls = 0;
  const reply = testReply();
  reply.answers.row1.choice = labels[(proof.result.word[0] + 1) % 3];
  const evidence = await askJev(assets, {
    apiKey: "test-only",
    compression: false,
    fetch: async (url, init) => {
      calls++;
      assert.equal(url, "https://api.typesafe.ai/v1/systemone");
      assert.equal(init.method, "POST");
      const request = new Request(url, init);
      assert.equal(request.headers.get("TypeSafe-Danger-Zone-Images"), "true");
      const parts = await request.formData();
      const head = parts.get("request");
      const body = JSON.parse(typeof head === "string" ? head : await head.text());
      assert.equal(body.model, "jev-preview");
      assert.deepEqual(Object.keys(body.state).sort(), ["atlas", "target"]);
      assert.equal(Object.keys(body.assets).length, 14);
      assert.deepEqual(
        Object.values(body.questions)
          .map((q) => q.type)
          .sort(),
        ["box", "choice", "choice", "choice", "choice", "noul"],
      );
      for (const { part } of Object.values(body.assets)) {
        const file = parts.get(part);
        const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
        assert.equal(meta.format, "png");
        for (const d of [meta.width, meta.height]) assert.ok(d >= 280 && d <= 1568);
      }
      return Response.json(reply, { headers: { "x-typesafe-request-id": "test-id" } });
    },
  });
  assert.equal(calls, 1);
  assert.equal(evidence.requestId, "test-id");
  const r = receipt(source, seed, "jev", evidence, assets);
  assert.equal(r.result.corrected, 0);
  assert.deepEqual(r.location, location);
});

test("Transport fails closed without retries, invalid results cannot pass", async () => {
  let calls = 0;
  await assert.rejects(() =>
    askJev(assets, {
      apiKey: "test-only",
      fetch: async () => {
        calls++;
        return Response.json({ error: "offline" }, { status: 503 });
      },
    }),
  );
  assert.equal(calls, 1);
  const e = testReply();
  e.answers.present.noul = 0.2;
  assert.throws(() => receipt(source, seed, "jev", e, assets), /unambiguous/);
  e.answers.row2.choice = "Z";
  assert.throws(() => readJev(e, deck), /Choice/);
});

test("Fifteen JPEG quality levels and five brightness changes stay within 2 pixels", async () => {
  const variants = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 0.7, 0.8, 0.9, 1.1, 1.2];
  for (const f of variants) {
    const bytes = await (
      f > 2 ? sharp(puzzle).jpeg({ quality: f }) : sharp(puzzle).linear(f, 0).png({ compressionLevel: 1 })
    ).toBuffer();
    const changed = await inspect(bytes, ref);
    const r = receipt(changed, seed, "local", localEvidence(changed, seed), {});
    for (const key of ["x", "y", "w", "h"])
      assert.ok(Math.abs(r.location[key] - location[key]) <= 2, "variant " + f);
  }
});

test("The film code CABC reveals symbol 02 with the third row changed", async () => {
  const { audience } = await import("../web/video-code.js");
  const answer = decode(audience.rounds, [2, 0, 1, 2]);
  assert.deepEqual(answer, { id: 1, corrected: 2, word: [2, 0, 0, 2] });
  assert.deepEqual(proof.candidates[answer.id], location);
});

test("The blind-test reader gets only pixels, a reference and a deal seed", async () => {
  const { analyze } = await import("../web/lab.js");
  const shifted = await moveImage(811, 391);
  const result = analyze(shifted.red, shifted.input.width, shifted.input.height, shifted.ref, 712);
  assert.equal(result.hit.x, (location.x + 811) % 1671);
  assert.equal(result.hit.y, (location.y + 391) % 941);
});
