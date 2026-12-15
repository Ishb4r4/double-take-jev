import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { fromChimes, toChimes } from "../src/chimes.mjs";
import { playlist, grade, hiddenAlbum, performance, pack, unpack, isSet } from "../src/records.mjs";
import { restoreEcho } from "../web/echo.js";
import { locate, checkPixels } from "../src/blind.mjs";
import { compose, rate, pressAlbum } from "../src/music.mjs";
import { listen } from "../src/listen.mjs";
import { recover } from "../src/remix.mjs";
import { rng, ids, encode, deal } from "../src/code.mjs";
import { loadSource, rect } from "../src/vision.mjs";

const report = JSON.parse(await readFile("example/receipt.json"));
const phrase = (i) => [27, 9, 3, 1].map((div) => Math.floor(i / div) % 3);

test("16 chimes carry all 32 bits of a shuffle and a CRC. No answer sheets", () => {
  const rnd = rng(8801);
  for (const n of [
    0,
    1,
    0xffffffff,
    0x80000000,
    ...Array.from({ length: 5000 }, () => Math.floor(2 ** 32 * rnd())),
  ]) {
    const digits = toChimes(n);
    assert.equal(digits.length, 16);
    assert.equal(fromChimes(digits), n);
  }
  for (const n of [-1, 2 ** 32, NaN, 1.5]) assert.throws(() => toChimes(n));
  assert.throws(() => fromChimes([0, 0]));
  const p = toChimes(report.seed);
  p[15] = (p[15] + 1) % 6;
  assert.throws(() => fromChimes(p));
});
test("Audio fully determines a position before the reference check, even for a decoy", async () => {
  const {
    red,
    ref,
    input: { width, height },
    icons,
  } = await loadSource();
  for (const id of ids) {
    const seed = (0xbc451305 * id) >>> 0;
    const word = encode(deal(seed).rounds, id);
    word[id % 4] = (word[id % 4] + 2) % 3;
    const found = locate(red, width, height, listen(compose(word, seed), rate, true));
    assert.equal(found.seed, seed);
    const result = found.candidates[0];
    assert.equal(result.id, id);
    assert.equal(result.corrected, id % 4);
    assert.deepEqual(rect(result), rect(icons[id]));
    assert.equal(checkPixels(red, width, ref, found), id === report.result.id ? result : null);
  }
  assert.throws(() => locate(red, width, height, [{ seed: null, word: [0, 0, 1, 1] }]));
});
test("Each Echo target allows exactly eight off-by-one performances, all other 72 phrases miss", () => {
  for (let i = 0; i < 19; i++) {
    const list = playlist(report, i);
    assert.deepEqual(list[0].word, report.reading.rows);
    assert.equal(new Set(list.map((v) => v.id)).size, 9);
    for (const target of list) {
      let good = 0;
      for (let j = 0; j < 81; j++) {
        const g = grade(report.deck.rounds, target, phrase(j));
        assert.equal(g.changed.length <= 1, g.passed);
        if (g.passed) good++;
      }
      assert.equal(good, 9);
    }
  }
});
test("Challenge links, nine real audible tracks and exactly one accepted location", () => {
  for (let i = 0; i < 2000; i++) {
    const set = hiddenAlbum(report, i);
    assert.equal(isSet(report, set), true);
    const slug = pack(set);
    assert.deepEqual(unpack(report, slug), set);
    assert.equal(unpack(report, slug.slice(0, -1) + "!"), null);
    assert.equal(set.map((w) => recover(report, w)).filter((r) => r.accepted).length, 1);
  }
  const album = hiddenAlbum(report, report.seed ^ 9);
  const tracks = listen(pressAlbum(album, report.seed), rate, true);
  assert.equal(tracks.length, 9);
  assert.deepEqual(
    tracks.map((t) => t.word),
    album,
  );
  assert.ok(tracks.every((t) => t.seed === report.seed));
  const dups = Array(9).fill([0, 0, 1, 0]);
  assert.equal(unpack(report, pack(dups)), null);
  assert.throws(() => performance(report, 42, dups));
  for (const m of ["", "dig-", "lie-invalid", "<script>", "dig-" + "z".repeat(18) + "-00"])
    assert.equal(unpack(report, m), null);
});
test("Private game progress is validated before restoring", () => {
  const seed = 192;
  const good = {
    seed,
    tracks: playlist(report, seed).map((r) => r.word),
    stars: Array(9).fill(3),
    miss: 0,
    replays: 0,
  };
  assert.deepEqual(restoreEcho(good, report), good);
  for (const data of [
    null,
    [],
    { tracks: [null] },
    { ...good, stars: [4] },
    { ...good, tracks: Array(9).fill([0, 0, 1, 0]) },
    { ...good, seed: -3 },
    { ...good, replays: 12.2 },
  ]) {
    assert.equal(restoreEcho(data, report).tracks.length, 0);
  }
});
