// End-to-end transport test. No network or API key. This second reader is
// deliberately independent of the solver. It sees only multipart PNGs,
// never the puzzle, seed, bounding boxes, ranking, receipt or chosen symbol.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import sharp from "sharp";
import { askJev, describe } from "../src/jev.mjs";
import { loadSource, plates } from "../src/vision.mjs";
import { localEvidence, receipt } from "../src/run.mjs";
import { evidenceArchive } from "../scripts/build.mjs";
import { unzipSync } from "fflate";

async function unpack(request) {
  const enc = request.headers.get("content-encoding");
  const body = Buffer.from(await request.arrayBuffer());
  const decompress = { gzip: zlib.gunzipSync, zstd: zlib.zstdDecompressSync, br: zlib.brotliDecompressSync };
  const form = await new Response(enc ? decompress[enc](body) : body, {
    headers: { "content-type": request.headers.get("content-type") },
  }).formData();
  const part = form.get("request");
  const doc = JSON.parse(typeof part === "string" ? part : await part.text());
  const png = new Map();
  for (const [ref, item] of Object.entries(doc.assets))
    png.set(ref, Buffer.from(await form.get(item.part).arrayBuffer()));
  return { doc, png };
}

// Cut the foreground from one square of the upload. Sample it on a fixed grid
// to compare the enlarged pink crops with the pink reference.
function square({ data, info }, col, row, unit) {
  const { width, height } = info;
  let left = width,
    top = height,
    right = 0,
    bottom = 0;
  for (let y = row * unit; y < (row + 1) * unit; y++)
    for (let x = col * unit; x < (col + 1) * unit; x++) {
      if (data[y * width + x] < 105) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  assert.ok(left < right && top < bottom, "Blank image in a question");
  const bits = Array.from({ length: 1024 }, (_, i) => {
    const x = Math.round(left + ((i % 32) * (right - left)) / 31);
    const y = Math.round(top + (Math.floor(i / 32) * (bottom - top)) / 31);
    return data[y * width + x] >= 105;
  });
  const box = {
    left: left / width,
    right: (right + 1) / width,
    top: top / height,
    bottom: (bottom + 1) / height,
  };
  return { bits, box };
}
async function choose({ doc, png }) {
  const read = async (ref) =>
    sharp(png.get(ref)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const target = await read(doc.state.target);
  const ref = square(target, 0, 0, target.info.width).bits;
  async function compare(key) {
    const raw = await read(key),
      unit = raw.info.width / 3;
    const cells = [];
    for (let y = 0; y < raw.info.height / unit; y++)
      for (let x = 0; x < 3; x++) {
        const { bits, box } = square(raw, x, y, unit);
        const hit = bits.filter((b, i) => b && ref[i]).length;
        const union = bits.filter((b, i) => b || ref[i]).length;
        cells.push({ box, score: hit / union });
      }
    return cells;
  }
  function best(cells) {
    cells.sort((a, b) => b.score - a.score);
    assert.ok(
      cells[0].score > 0.57 && cells[0].score - cells[1].score > 0.12,
      "A question lost the target or contains two copies: " + cells.map((c) => c.score.toFixed(3)).join(", "),
    );
    return cells[0];
  }
  const answers = {};
  for (const [id, q] of Object.entries(doc.questions)) {
    if (q.type !== "choice") continue;
    const options = [];
    for (const [choice, key] of Object.entries(q.criteria))
      for (const cell of await compare(key)) options.push({ ...cell, choice });
    assert.equal(options.length, 9);
    answers[id] = { type: "choice", choice: best(options).choice };
  }
  const atlas = await compare(doc.state.atlas);
  assert.equal(atlas.length, 9);
  const winner = best(atlas);
  answers.where = { type: "box", box: winner.box };
  answers.present = { type: "noul", noul: 1 };
  return { model: "jev-mock-pixel-reader", answers };
}

test("A blind reader finds the logo from the SDK's actual PNGs with default transport settings (mock HTTP)", async () => {
  const source = await loadSource("puzzle.jpg");
  for (const seed of [0, 901, 20261214, 4294967295]) {
    const assets = await plates(source, seed);
    const request = { mode: "local", seed, input: source.input, usesJev: false, plan: describe(assets) };
    const local = receipt(source, seed, "local", localEvidence(source, seed), assets);
    const files = unzipSync(evidenceArchive(local, assets, request));
    let calls = 0;
    const result = await askJev(assets, {
      apiKey: "mock-only",
      fetch: async (url, init) => {
        calls++;
        const upload = await unpack(new Request(url, init));
        const { doc, png } = upload;
        assert.equal(png.size, 14);
        for (const [name, path] of Object.entries(request.plan.state))
          assert.deepEqual(png.get(doc.state[name]), Buffer.from(files[path]));
        for (const [key, q] of Object.entries(request.plan.questions)) {
          assert.equal(doc.questions[key].instructions, q.instructions);
          for (const [label, path] of Object.entries(q.criteria ?? {}))
            assert.deepEqual(png.get(doc.questions[key].criteria[label]), Buffer.from(files[path]));
        }
        return Response.json(await choose(upload));
      },
    });
    assert.equal(calls, 1);
    const inspected = receipt(source, seed, "jev", result, assets);
    assert.equal(inspected.result.corrected, null);
    assert.deepEqual(inspected.result, local.result);
    assert.deepEqual(inspected.location, local.location);
    assert.throws(
      () => evidenceArchive(local, { ...assets, atlas: assets.target }, request),
      /Mismatched image/,
    );
  }
});
