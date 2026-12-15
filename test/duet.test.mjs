import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { deal, encode, ids } from "../src/code.mjs";
import { plane, overlap } from "../src/plane.mjs";
import { narrow } from "../src/cut.mjs";
import { addVoice, beatSuffix, bits, handoff, readInvite, cutLineup } from "../src/duet.mjs";
import { phraseAt, responseAt } from "../src/encore.mjs";
import { recordedFilm } from "../src/film.mjs";
import { beat, pickup, rate, loopSeconds } from "../src/music.mjs";
const receipt = JSON.parse(await readFile(new URL("../example/receipt.json", import.meta.url)));

test("Release film belongs to the recorded photo, reference, deal and uncorrected choices", () => {
  assert.ok(recordedFilm(receipt));
  const variations = [
    (r) => (r.mode = "local"),
    (r) => (r.input.puzzle = "other"),
    (r) => (r.input.reference = "other"),
    (r) => r.seed++,
    (r) => (r.result.id = 0),
    (r) => (r.result.corrected = 0),
    (r) => r.reading.rows.pop(),
    (r) => (r.reading.rows[2] = 2),
    (r) => (r.result.word[0] = 1),
    (r) => delete r.result.word[1],
    (r) => delete r.reading,
    (r) => delete r.input,
    (r) => delete r.result,
  ];
  for (const vary of variations) {
    const clone = structuredClone(receipt);
    vary(clone);
    assert.equal(recordedFilm(clone), false);
  }
  assert.equal(recordedFilm(null), false);
});

test("All 15 cut masks and 257 possible drum states round-trip. Reject malformed invites", () => {
  let runs = 0;
  for (let mask = 1; mask < 16; mask++) {
    const word = receipt.result.word.map((v, i) => (mask & (1 << i) ? null : v));
    const cuts = bits(word);
    for (let taps = -1; taps < 256; taps++) {
      const rhythm = taps < 0 ? null : taps.toString(2).padStart(8, "0");
      assert.deepEqual(readInvite("cut-" + cuts + beatSuffix(rhythm)), { cuts, rhythm });
      runs++;
    }
  }
  assert.equal(runs, 3855);
  for (const bad of [
    "cut",
    "cut-",
    "cut-112",
    "cut-42",
    "cut-0",
    "cut-125",
    "cut-2-bAA",
    "cut-124-b3",
    "cut-124-bb",
    "cut-4-ble",
    "cut-2-b120",
    "cut-1234-b01-x",
    "cut--b23",
    "cut--",
    "cut-1-",
  ])
    assert.equal(readInvite(bad), null, bad);
  for (const bad of ["", "110", "12345678", "000111001", "hello", 11111111])
    assert.throws(() => beatSuffix(bad));
});

test("Across 64 shuffles the drawn lines, intersections and row sets agree for all 256 scores", () => {
  for (let i = 0; i < 64; i++) {
    const seed = Math.imul(i, 0x9e3779b1) >>> 0;
    const { rounds } = deal(seed);
    const { grid, lines } = plane(rounds);
    for (const [r, choices] of lines.entries())
      for (const [choice, { hits, segments }] of choices.entries()) {
        assert.deepEqual(hits.map((k) => grid[k].id).sort(), [...rounds[r][choice]].sort());
        const sameEnd = ([, , x, y], [x2, y2]) => x % 6 === x2 % 6 && y % 6 === y2 % 6;
        for (const [j, seg] of segments.entries()) {
          const at = hits[j];
          assert.deepEqual(
            [seg[0] + seg[2], seg[1] + seg[3]],
            [2 + 4 * (at % 3), 2 + 4 * Math.floor(at / 3)],
          );
          assert.ok(sameEnd(seg, segments[(j + 1) % 3]));
        }
      }
    for (let id = 0; id < 256; id++) {
      const notes = Array.from({ length: 4 }, (_, k) => [0, 1, 2, null][(id >> (2 * k)) & 3]);
      assert.deepEqual(
        overlap(grid, notes)
          .map(({ id }) => id)
          .sort(),
        narrow(seed, notes),
      );
    }
  }
});

test("A relay visits every solo once and cannot smuggle a vote from a previous player", () => {
  const { rounds } = receipt.deck;
  for (const id of ids) {
    const row = { id, word: encode(rounds, id) };
    const [x, y, z] = handoff([null, null, null, null], addVoice([null, null, null, null], row));
    assert.equal(x[0], row.word[0]);
    assert.equal(y[1], row.word[1]);
    assert.deepEqual(z, [row.word[0], row.word[1], null, null]);
    const start = [null, null, row.word[2], null];
    let solo = start;
    const positions = new Set();
    for (let j = 0; j < 4; j++) {
      positions.add(bits(solo));
      const both = addVoice(solo, row);
      const [a, b, c] = handoff(solo, both);
      assert.deepEqual(a, solo);
      assert.deepEqual(c, both);
      assert.deepEqual(narrow(receipt.seed, both), [id]);
      const trio = narrow(receipt.seed, b).map((id) => ({ id }));
      assert.equal(trio.length, 3);
      assert.deepEqual(cutLineup(receipt.seed, b, trio), cutLineup(receipt.seed, b, trio.slice().reverse()));
      solo = b;
    }
    assert.deepEqual(solo, start);
    assert.equal(positions.size, 4);
  }
  assert.throws(() => handoff([0, null, null, null], [1, null, 2, null]));
  assert.throws(() => handoff([null, null, null, null], [null, null, null, null]));
});

test("The change of solo and start of the duet are sample-aligned, including pickup and tail", () => {
  const sample = 1 / rate;
  const time = (t) => {
    const { part, slot } = phraseAt(t);
    return [part, slot];
  };
  assert.deepEqual(time(0), [0, -1]);
  assert.deepEqual(time(pickup), [0, 0]);
  assert.deepEqual(time(responseAt - sample), [0, 3]);
  assert.deepEqual(time(responseAt), [1, 0]);
  assert.deepEqual(time(loopSeconds - sample), [1, -1]);
  assert.deepEqual(time(loopSeconds), [2, -1]);
  for (let i = 0; i < 8; i++) {
    const c = loopSeconds + pickup + i * beat;
    assert.deepEqual(time(c), [2, i % 4]);
    assert.deepEqual(time(c + beat - sample), [2, i % 4]);
  }
  assert.deepEqual(time(2 * loopSeconds - sample), [2, -1]);
});
