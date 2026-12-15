import test from "node:test";
import assert from "node:assert/strict";
import { cutPCM, hearCut, narrow } from "../src/cut.mjs";
import { ids, deal, encode, rng } from "../src/code.mjs";
import { compose, pressAlbum, beat, pickup, rate, waveFile } from "../src/music.mjs";
import { listen, readWav } from "../src/listen.mjs";

const rest = [null, null, null, null];
const at = (i) => Math.round(rate * (pickup + beat * i));
const cut = (word, mask) => word.map((v, i) => (mask & (1 << i) ? null : v));

test("Cut Two • all 9 symbols × 16 masks survive a bare PCM16 WAV, including no voice", () => {
  const seed = 0x8e0b5fef;
  const { rounds } = deal(seed);
  for (const id of ids) {
    const full = encode(rounds, id);
    for (let mask = 0; mask < 16; mask++) {
      const word = cut(full, mask);
      const samples = cutPCM(word, seed);
      assert.equal(samples.length, 103680);
      let peak = 0;
      for (let k = 0; k < samples.length; k++) peak = Math.max(peak, Math.abs(samples[k]));
      assert.ok(peak > 0.1 && peak < 0.8, "leave headroom for codec peaks");
      assert.ok(Math.abs(samples[0] - samples.at(-1)) < 1e-4, "quiet loop seam");
      const file = waveFile(samples);
      assert.equal(file.byteLength, 44 + 2 * samples.length);
      const { pcm, hz } = readWav(file);
      assert.equal(hz, 24000);
      const read = hearCut(pcm, hz);
      assert.deepEqual(read, { word, seed });
      const kept = word.filter((v) => v !== null).length;
      const found = narrow(read.seed, read.word);
      assert.equal(found.length, [9, 3, 1, 1, 1][kept]);
      assert.ok(found.includes(id));
    }
  }
});

test("Cut Two • every one of 256 words travels as played, including all 144 contradictions", () => {
  // Count the four possible sizes of the intersection on a fixed board.
  const seed = 501;
  const bins = {};
  for (let x = 0; x < 256; x++) {
    const word = [0, 2, 4, 6].map((shift) => [0, 1, 2, null][(x >> shift) & 3]);
    const samples = cutPCM(Object.freeze(word), seed);
    const read = hearCut(samples, rate);
    assert.deepEqual(read, { word, seed });
    const candidates = narrow(seed, word);
    const { rounds } = deal(seed);
    const exact = ids.filter((id) => encode(rounds, id).every((v, i) => word[i] === null || word[i] === v));
    assert.deepEqual(candidates, exact);
    bins[candidates.length] = (bins[candidates.length] ?? 0) + 1;
  }
  assert.deepEqual(bins, { 0: 144, 1: 99, 3: 12, 9: 1 });
});

test("Cut Two • muting a note replaces both beats, sample for sample, by the wordless backing", () => {
  const seed = 1931;
  const silent = cutPCM(rest, seed);
  for (const id of ids) {
    const word = encode(deal(seed).rounds, id);
    const full = cutPCM(word, seed);
    for (let mask = 0; mask < 16; mask++) {
      const expected = full.slice();
      for (let i = 0; i < 8; i++)
        if (mask & (1 << (i % 4))) expected.set(silent.subarray(at(i), at(i + 1)), at(i));
      const actual = cutPCM(cut(word, mask), seed);
      assert.ok(Buffer.from(actual.buffer).equals(Buffer.from(expected.buffer)));
    }
  }
  const other = cutPCM([0, 1, 2, 0], 0xffffffff);
  assert.deepEqual(other.subarray(0, at(0)), silent.subarray(0, at(0)));
  // Rendering or editing a different take must never affect a later rest.
  other.fill(1);
  assert.deepEqual(cutPCM(rest, seed), silent);
});

test("Cut Two • distinct from old records in both directions, even without erasures", () => {
  const seed = 73;
  const deck = ids.map((id) => encode(deal(seed).rounds, id));
  assert.throws(() => hearCut(pressAlbum(deck, seed, deck[0]), rate));
  for (const word of deck) {
    for (const type of ["full", "lead", "chimes"])
      assert.throws(() => hearCut(compose(word, seed, type), rate));
    assert.throws(() => hearCut(compose(word, seed, "full", deck[0]), rate));
    assert.throws(() => listen(cutPCM(word, seed), rate));
  }
});

test("Cut Two • delayed, resampled, attenuated and noisy clips retain their rests", () => {
  const random = rng(711);
  for (const seed of [0, 452323, 0x80000000, 0xffffffff]) {
    const word = [1, null, 0, null];
    const pcm = cutPCM(word, seed);
    const delay = Math.floor(random() * rate);
    const noisy = new Float32Array(delay + pcm.length);
    for (let i = 0; i < noisy.length; i++) noisy[i] = 0.2 * (pcm[i - delay] ?? 0) + 0.006 * (random() - 0.5);
    assert.deepEqual(hearCut(noisy, rate), { word, seed });
  }
  const word = [0, null, 1, 2];
  const samples = cutPCM(word, 58911);
  for (const hz of [8000, 11025, 16000, 22050, 32000, 44100, 48000, 96000, 192000]) {
    const copy = new Float32Array(Math.round((samples.length * hz) / rate));
    for (let i = 0; i < copy.length; i++) copy[i] = samples[Math.floor((i * rate) / hz)];
    assert.deepEqual(hearCut(copy, hz), { word, seed: 58911 });
  }
});

test("Cut Two • only quiet padding can surround a single take", () => {
  const seed = 7980201;
  const word = [2, null, 0, null];
  const body = cutPCM(word, seed),
    other = cutPCM([1, 0, 0, 2], seed + 1);
  const length = Math.round(1.3 * rate);
  const pad = new Float32Array(length);
  const join = (a, b, c) => {
    const out = new Float32Array(a.length + b.length + c.length);
    out.set(a);
    out.set(b, a.length);
    out.set(c, a.length + b.length);
    return out;
  };
  const empty = pad.subarray(0, 0);
  const prefix = other.subarray(0, length);
  const suffix = other.subarray(-length);
  const pip = new Float32Array(Math.round(rate * 0.021)).map(
    (_, i) => 0.035 * Math.sin((2 * Math.PI * i * 698) / rate),
  );
  const breakIn = pad.slice();
  breakIn.set(pip, Math.round(rate * 0.7));
  for (const gain of [1, 0.05]) {
    for (const first of [0, 0.5, 1]) {
      const edge = Math.round(length * first);
      const clean = join(pad.subarray(0, edge), body, pad.subarray(edge)).map((v) => v * gain);
      assert.deepEqual(hearCut(clean, rate), { word, seed });
    }
    for (const bad of [
      join(empty, body, prefix),
      join(suffix, body, empty),
      join(
        empty,
        body,
        prefix.map((v) => v * 0.02),
      ),
      join(
        suffix.map((v) => v * 0.02),
        body,
        empty,
      ),
      join(breakIn, body, empty),
      join(empty, body, breakIn),
      join(pip, body, empty),
      join(empty, body, pip),
    ])
      assert.throws(() =>
        hearCut(
          bad.map((v) => v * gain),
          rate,
        ),
      );
  }
});

test("Cut Two • reject damaged cues, missing chimes, conflicting notes or rests, mixed and partial phrases", () => {
  const seed = 2037;
  const a = cutPCM([0, 1, 2, null], seed);
  const b = cutPCM([1, 1, 2, null], seed);
  const c = cutPCM([null, 1, 2, null], seed);
  const otherBoard = cutPCM([0, 1, 2, null], seed + 1);
  const random = rng(742);
  const padded = new Float32Array(a.length + rate * 0.2);
  padded.set(a.subarray(0, a.length - rate * 0.1), rate * 0.2);
  const doubled = new Float32Array(a.length + at(0));
  doubled.set(a.subarray(0, at(0)));
  doubled.set(a, at(0));
  for (const bad of [
    new Float32Array(a.length),
    a.map(() => random() - 0.5),
    a.slice(1 * rate),
    a.slice(0, -rate * 0.05),
    padded,
    padded.slice(0, -rate * 0.1),
    doubled,
    a.slice().fill(0, 0, at(0)),
    a.slice().fill(0, at(3), at(3.5)),
    a.slice().fill(0, at(2.5), at(3)),
    a.slice().fill(0, at(7), at(8)),
    a.map((v, i) => (i < at(4) ? v : b[i])),
    a.map((v, i) => (i < at(4) ? v : c[i])),
    a.map((v, i) => (v + b[i]) / 2),
    a.map((v, i) => (v + otherBoard[i]) / 2),
    a.map((v, i) => (i < at(0.5) ? v : c[i])),
    a.map((v, i) => (i < at(0.5) ? b[i] : v)),
    a.map((v, i) => 0.19 * v + 0.81 * c[i]),
    a.with(-1, NaN),
    a.with(100, Infinity),
  ])
    assert.throws(() => hearCut(bad, rate));
  // A perfectly audible substituted bell still fails the shuffle CRC.
  const board0 = cutPCM(rest, 0),
    board1 = cutPCM(rest, 1);
  for (let i = 12; i < 16; i++) {
    const altered = board0.slice();
    altered.set(board1.subarray(at(i / 2), at((i + 1) / 2)), at(i / 2));
    assert.throws(() => hearCut(altered, rate), /Shuffle check failed/);
  }
});

test("Cut Two • reject malformed inputs", () => {
  for (const word of [
    [0, , 2, 0],
    [],
    Array(4),
    [1, 2, 3, null],
    [0, 1],
    [false, 1, 2, null],
    [0, 1, 2, undefined],
    [0, 1, 2, null, null],
    ["0", 1, 2, null],
    [1, 0, NaN, null],
    "AB__",
  ]) {
    assert.throws(() => cutPCM(word, 0));
    assert.throws(() => narrow(0, word));
  }
  for (const seed of [null, undefined, NaN, -1, 0.25, 2 ** 32, "7"]) {
    assert.throws(() => cutPCM(rest, seed));
    assert.throws(() => narrow(seed, rest));
  }
  const pcm = cutPCM(rest, 0);
  for (const hz of [null, undefined, NaN, -1, 4000, 320000, rate + 0.5])
    assert.throws(() => hearCut(pcm, hz));
  assert.throws(() => hearCut(new Uint8Array(pcm.buffer), rate));
});
