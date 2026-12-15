import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { encode, ids } from "../src/code.mjs";
import { listen } from "../src/listen.mjs";
import { albumPCM } from "../src/flight.mjs";
import { rate, pressAlbum } from "../src/music.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { loadSource, rect } from "../src/vision.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { readMix } from "../studio/read-mix.mjs";
import { soundtrack, inputRate, tracklist, seconds } from "../studio/soundtrack.mjs";
const report = JSON.parse(await readFile("example/receipt.json"));
const tracks = hiddenAlbum(report, report.seed ^ 9);

test("Keep all nine leads fixed and change only the bass. All nine proposals move, eight fail the independent reference check", async () => {
  const {
      icons,
      red,
      input: { width, height },
      ref,
    } = await loadSource(),
    visited = new Set();
  for (const id of ids) {
    const bass = encode(report.deck.rounds, id);
    const encoded = albumPCM(tracks, report.seed, bass);
    const received = listen(encoded, rate, true);
    assert.deepEqual(received[0].bass, bass);
    assert.deepEqual(
      received.map((t) => t.word),
      tracks,
    );
    const found = locate(red, width, height, received);
    assert.deepEqual(rect(found.suggested), rect(icons[id]));
    visited.add(found.suggested.at);
    const verdict = checkPixels(red, width, ref, found);
    if (id === report.result.id) {
      assert.deepEqual(rect(verdict), report.location);
      assert.equal(verdict.at, 6);
    } else assert.equal(verdict, null);
  }
  assert.equal(visited.size, 9);
  const old = listen(pressAlbum(tracks, report.seed), rate, true);
  assert.ok(!old[0].bass, "Legacy albums must not invent a bass");
  assert.equal(locate(red, width, height, old).suggested, null);
});

test("A different sequence and a shuffled record order do not hardcode a winning slot", () => {
  for (const seed of [0xabcdef37, 0xfbbf10c0, 932174, 14]) {
    const album = hiddenAlbum(report, seed);
    const low = report.reading.rows;
    const encoded = pressAlbum(album, report.seed, low);
    const received = listen(encoded, rate, true);
    assert.deepEqual(
      received.map((t) => t.word),
      album,
    );
    assert.deepEqual(received[0].bass, low);
    assert.ok(received.every((r) => r.seed === report.seed));
  }
});

for (const mode of ["full", "pocket"])
  test("The " + mode + " stereo master carries the expected set, after mono downmix", () => {
    const buffer = soundtrack(report, mode);
    const hz = inputRate(mode);
    const data = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4);
    assert.equal(data.length, 2 * Math.round(hz * seconds(mode)));
    assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
    const pcm = Float32Array.from(
      { length: data.length / 2 },
      (_, i) => (data[2 * i] + data[2 * i + 1]) * 0.5,
    );
    const list = tracklist(report, mode);
    const actual = readMix(pcm, hz, report, mode);
    assert.deepEqual(
      actual,
      (mode === "full" ? list : [list[2]]).map((w) => w.map((v) => "ABC"[v]).join("")),
    );
    if (mode === "full")
      assert.throws(() => readMix(pcm, hz, { ...report, reading: { rows: [1, 2, 1, 0] } }, mode), /changed/);
    assert.throws(() => readMix(pcm, hz, { ...report, seed: (report.seed + 1) >>> 0 }, mode), /changed/);
  });
