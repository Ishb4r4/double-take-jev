import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { twins } from "../src/twins.mjs";
import { toChimes } from "../src/chimes.mjs";
import { deal, encode, ids, rng } from "../src/code.mjs";
import { cutPCM, hearCut, narrow } from "../src/cut.mjs";
import { listen, readWav } from "../src/listen.mjs";
import { beat, compose, pickup, rate, waveFile } from "../src/music.mjs";
import { toMosaic, fromMosaic, mosaicPCM, muteBeats, hearMosaic } from "../src/mosaic.mjs";

const { seed, result } = JSON.parse(readFileSync(new URL("../example/receipt.json", import.meta.url)));
const pairs = [3, 5, 6, 9, 10, 12],
  low = [0, 1, 2, 4, 8, ...pairs],
  high = [7, 11, 13, 14, 15];
const at = (i) => Math.round(rate * (pickup + i * beat));
const part = (word, m) => word.map((v, i) => (m & (1 << i) ? null : v));
const rest = (chimes, m) => chimes.map((n, i) => (m & (1 << (Math.floor(i / 4) % 4)) ? null : n));

test("Mosaic • all pair geometries recover the original 16 bells and CRC", () => {
  const random = rng(461);
  for (let j = 0; j < 4096; j++) {
    const s = [0, 0xffffffff, seed][j] ?? Math.floor(random() * 2 ** 32);
    const coded = toMosaic(s);
    assert.deepEqual(
      coded.filter((_, k) => k % 2 === 0),
      toChimes(s),
    );
    for (const mask of low) assert.equal(fromMosaic(rest(coded, mask)), s);
  }
  for (const m of high) assert.throws(() => fromMosaic(rest(toMosaic(seed), m)), /Too few/);
  const code = toMosaic(seed);
  for (let i = 0; i < 32; i++) {
    assert.throws(() => fromMosaic(code.with(i, null)), /Incomplete/);
    for (let n = 0; n < 6; n++)
      if (n !== code[i]) assert.throws(() => fromMosaic(code.with(i, n)), /Contradict/);
  }
});

test("Mosaic • a cut silences every sample of those beats and leaves all others untouched", () => {
  const master = mosaicPCM(result.word, seed);
  const original = master.slice();
  for (let k = 0; k <= 8; k++) {
    assert.equal(Math.abs(master[at(k)]), 0);
    assert.equal(Math.abs(master[at(k) - 1]), 0);
  }
  for (let mask = 0; mask < 16; mask++) {
    const output = muteBeats(master, rate, mask);
    assert.notEqual(output.buffer, master.buffer);
    const expected = master.slice();
    for (let k = 0; k < 8; k++) if (mask & (1 << (k % 4))) expected.fill(0, at(k), at(k + 1));
    assert.deepEqual(output, expected);
    const { pcm, hz } = readWav(waveFile(output));
    if (high.includes(mask)) assert.throws(() => hearMosaic(pcm, hz), /Too few/);
    else {
      const read = hearMosaic(pcm, hz);
      assert.deepEqual(read, { word: part(result.word, mask), seed });
      assert.deepEqual(narrow(read.seed, read.word), [result.id]);
    }
    assert.throws(() => hearCut(pcm, hz));
    assert.throws(() => listen(pcm, hz));
  }
  assert.deepEqual(master, original);
});
test("Mosaic • every surviving pair of every codeword, in both repeats", () => {
  for (const s of [0, seed, 0xffffffff]) {
    const deck = deal(s);
    for (const id of ids) {
      const word = encode(deck.rounds, id),
        pcm = mosaicPCM(word, s);
      for (const mask of pairs) {
        const heard = hearMosaic(muteBeats(pcm, rate, mask), rate);
        assert.deepEqual(heard, { word: part(word, mask), seed: s });
        assert.deepEqual(narrow(heard.seed, heard.word), [id]);
      }
    }
  }
});
test("Mosaic • read a different pair after an actual lead substitution", () => {
  const altered = result.word.with(0, (result.word[0] + 1) % 3);
  const clip = muteBeats(mosaicPCM(altered, seed), rate, 10);
  const read = hearMosaic(clip, rate);
  assert.deepEqual(read, { word: part(altered, 10), seed });
  const ids = narrow(read.seed, read.word);
  assert.equal(ids.length, 1);
  assert.notEqual(ids[0], result.id);
  // A complete contradictory lead is audible and must not be 'fixed'.
  const clash = hearMosaic(mosaicPCM(altered, seed), rate);
  assert.deepEqual(narrow(clash.seed, clash.word), []);
});
test("Mosaic • independent edge offsets, gain, timing delay and sample rates", () => {
  const pcm = mosaicPCM(result.word, seed);
  const random = rng(2714);
  for (const mask of pairs) {
    for (const hz of [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000, 96000, 192000]) {
      const raw = pcm.slice();
      const offset = () => Math.round((random() - 0.5) * 0.064 * rate);
      for (let i = 0; i < 8; i++)
        if (mask & (1 << (i % 4))) raw.fill(0, at(i) + offset(), at(i + 1) + offset());
      const n = Math.round((raw.length * hz) / rate),
        delay = Math.floor(random() * 0.43 * hz);
      const copy = new Float32Array(n + delay);
      const volume = 0.07 + 0.92 * random();
      for (let i = 0; i < n; i++) copy[i + delay] = raw[Math.floor((i * rate) / hz)] * volume;
      assert.deepEqual(hearMosaic(copy, hz), { word: part(result.word, mask), seed });
    }
  }
});
test("Mosaic • reject legacy tracks, leftover material, cut phrases and conflicting notes", () => {
  const main = mosaicPCM(result.word, seed);
  const alt = mosaicPCM(result.word.with(0, (result.word[0] + 1) % 3), seed);
  const other = mosaicPCM(result.word, (seed ^ 59) >>> 0);
  const before = new Float32Array(main.length + rate),
    after = before.slice();
  before.set(main.slice(-rate));
  before.set(main, rate);
  after.set(main);
  after.set(main.slice(0, rate), main.length);
  const jagged = main.slice();
  jagged.set(alt.slice(at(0.5), at(1)), at(0.5));
  for (const clip of [
    before,
    after,
    main.slice(0, -rate / 8),
    main.slice().fill(0, 0, at(0)),
    main.slice().fill(0, at(8)),
    main.slice().fill(0, at(5), at(6)),
    main.slice().fill(0, at(1), at(1.25)),
    jagged,
    main.map((v, i) => (i < at(4) ? v : alt[i])),
    main.map((v, i) => (v + alt[i]) / 2),
    main.map((v, i) => (v + other[i]) / 2),
    main.with(3, Infinity),
    main.with(8, NaN),
    compose(result.word, seed),
    new Float32Array(main.length),
    ...[...low, ...high].map((mask) => cutPCM(part(result.word, mask), seed)),
  ])
    assert.throws(() => hearMosaic(clip, rate));
});
test("Mosaic • reject malformed arguments", () => {
  for (const w of [[], Array(4), [0, 0, 2, 3], [null, 0, 1, 0], [0, 0, false, 0], [1, 1, "1", 1]])
    assert.throws(() => mosaicPCM(w, seed));
  for (const x of [-1, 0x100000000, null, NaN, 1.1]) assert.throws(() => mosaicPCM(result.word, x));
  for (const a of [[], Array(32), new Array(32).fill(-1), new Array(32).fill(6)])
    assert.throws(() => fromMosaic(a));
  const pcm = mosaicPCM(result.word, seed);
  for (const m of [-1, 16, "2", 2.5, NaN]) assert.throws(() => muteBeats(pcm, rate, m));
  for (const hz of [7900, 1e6, NaN, rate + 0.2]) {
    assert.throws(() => muteBeats(pcm, hz, 3));
    assert.throws(() => hearMosaic(pcm, hz));
  }
  assert.throws(() => muteBeats(pcm.slice(1), rate, 3));
});

// For each surviving position, three different shuffles give disjoint
// triples. Check actual samples and exported bytes, not a short hash.
test("Mosaic • each one-beat remainder is identical for all nine possible answers", () => {
  const master = mosaicPCM(result.word, seed);
  for (let keep = 0; keep < 4; keep++) {
    const mask = 15 ^ (1 << keep);
    const heard = muteBeats(master, rate, mask);
    const files = twins(seed, result.word, keep);
    assert.equal(new Set(files.map((f) => f.word.join(""))).size, 9);
    assert.deepEqual(
      files.map((f) => f.id).sort((a, b) => a - b),
      ids,
    );
    for (const f of files) {
      assert.deepEqual(narrow(f.seed, f.word), [f.id]);
      const other = muteBeats(mosaicPCM(f.word, f.seed), rate, mask);
      assert.deepEqual(other, heard);
      assert.deepEqual(waveFile(other), waveFile(heard));
    }
    assert.throws(() => hearMosaic(heard, rate), /Too few/);
  }
  for (const k of [-1, 4, 0.5, null]) assert.throws(() => twins(seed, result.word, k));
});
