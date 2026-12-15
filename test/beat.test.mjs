import test from "node:test";
import assert from "node:assert/strict";
import { beatCut, beatHit, beatStem, hearBeat } from "../src/beat.mjs";
import { rng } from "../src/code.mjs";
import { cutPCM, hearCut, narrow } from "../src/cut.mjs";
import { readWav } from "../src/listen.mjs";
import { mosaicPCM, muteBeats, hearMosaic } from "../src/mosaic.mjs";
import { beat, compose, pickup, rate, waveFile } from "../src/music.mjs";
import { hearShort } from "../src/short.mjs";

const at = (t) => Math.round(t * rate);
const time = (i) => at(pickup + i * beat);
const rest = [null, null, null, null];
const bits = (n) => n.toString(2).padStart(8, "0");

test("Drums • all 256 grooves survive PCM16 without deciding the invitation", () => {
  for (let n = 0; n < 256; n++) {
    const pattern = bits(n);
    const seed = Math.imul(n, 0x9e3779b1) >>> 0;
    const word = rest.with(n % 4, Math.floor(n / 4) % 3);
    const original = cutPCM(word, seed),
      custom = beatCut(word, seed, pattern);
    const file = waveFile(custom);
    assert.equal(file.length, 44 + 2 * custom.length);
    const { pcm, hz } = readWav(file);
    assert.deepEqual(hearShort(pcm, hz), { word, seed });
    assert.equal(hearBeat(pcm, hz), pattern);
    assert.equal(narrow(seed, word).length, 3);
    assert.equal(hearBeat(original, rate), null);
    assert.deepEqual(custom.subarray(0, time(0)), original.subarray(0, time(0)));
    assert.deepEqual(custom.subarray(time(8)), original.subarray(time(8)));
    for (let i = 0; i < 16; i++) {
      // All nominal 121 ms bell windows are sample-for-sample identical.
      const t = pickup + (i * beat) / 2 + 0.066;
      assert.deepEqual(custom.subarray(at(t), at(t + 0.121)), original.subarray(at(t), at(t + 0.121)));
    }
  }
});

test("Drums • all four-note masks preserve rests and the two arrangements stay distinct", () => {
  const full = [0, 1, 2, 0],
    seed = 0x8241061a,
    hard = mosaicPCM(full, seed);
  for (let mask = 0; mask < 16; mask++) {
    const word = full.map((v, i) => (mask & (1 << i) ? null : v));
    const pattern = bits(17 * mask);
    const original = cutPCM(word, seed);
    assert.deepEqual(waveFile(beatCut(word, seed)), waveFile(original));
    const blank = beatCut(rest, seed, pattern),
      expected = beatCut(full, seed, pattern);
    for (let i = 0; i < 8; i++)
      if (word[i % 4] === null) expected.set(blank.subarray(time(i), time(i + 1)), time(i));
    const custom = beatCut(word, seed, pattern);
    assert.deepEqual(custom, expected);
    assert.deepEqual(hearCut(custom, rate), { word, seed });
    assert.throws(() => hearMosaic(custom, rate));
    const muted = muteBeats(hard, rate, mask);
    assert.equal(hearBeat(muted, rate), null);
    if (word.filter(Number.isInteger).length >= 2)
      assert.deepEqual(hearShort(muted, rate), { word, seed, hard: true });
    else assert.throws(() => hearShort(muted, rate));
  }
  assert.equal(hearBeat(compose(full, seed), rate), null);
});

test("Drums • an uncertain beat drops the bonus, not the core decision", () => {
  const word = rest.with(2, 1),
    seed = 0xffffffff;
  const a = beatCut(word, seed, "10010010"),
    b = beatCut(word, seed, "01101101");
  const plain = cutPCM(word, seed);
  const switched = a.slice();
  switched.set(b.subarray(time(4)), time(4));
  const missing = a.slice();
  missing.set(plain.subarray(time(4), time(4.5)), time(4));
  for (const mixed of [switched, missing, a.map((v, i) => (v + b[i]) / 2)]) {
    assert.deepEqual(hearShort(mixed, rate), { word, seed });
    assert.equal(hearBeat(mixed, rate), null);
  }
  const changed = beatCut(word.with(2, 2), seed, "10010010");
  const spliced = a.slice();
  spliced.set(changed.subarray(time(4)), time(4));
  // A still-recognisable drum part cannot certify a broken lead.
  assert.equal(hearBeat(spliced, rate), "10010010");
  for (const damage of [spliced, a.slice().fill(0, time(0), time(0.5)), a.slice().fill(0, 0, time(0))])
    assert.throws(() => hearShort(damage, rate));
});

test("Drums • independent gain, delay, noise, sample rate, genuine rim-only reply", () => {
  const random = rng(42181);
  for (const [i, hz] of [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000, 96000].entries()) {
    const word = rest.with(i % 4, i % 3),
      seed = i * 17481;
    const pattern = [
      null,
      "00000000",
      "11111111",
      "10101010",
      "00000001",
      "01011100",
      "10001001",
      null,
      "10010010",
    ][i];
    const original = beatCut(word, seed, pattern);
    const delay = Math.round(hz * random() * 0.5);
    const noisy = new Float32Array(delay + Math.round((hz * original.length) / rate));
    for (let j = 0; j < noisy.length; j++)
      noisy[j] = 0.2 * (original[Math.floor(((j - delay) * rate) / hz)] ?? 0) + 0.006 * (random() - 0.5);
    assert.deepEqual(hearShort(noisy, hz), { word, seed });
    assert.equal(hearBeat(noisy, hz), pattern);
  }
  const zero = beatStem("00000000");
  assert.equal(
    zero.subarray(0, time(4)).some((v) => v !== 0),
    false,
  );
  assert.ok(zero.subarray(time(4)).some((v) => Math.abs(v) > 0.05));
});

test("Drums • audition copies are isolated and invalid data cannot create taps", () => {
  const before = beatStem("10101010");
  for (const type of [0, 1]) {
    const note = beatHit(type);
    assert.equal(note.length, at(0.054));
    note.fill(0);
    assert.ok(beatHit(type).some((v) => Math.abs(v) > 0.05));
  }
  assert.deepEqual(beatStem("10101010"), before);
  for (const bad of ["", "011", "1001001x", "000000000", false, Array(8), 10010010]) {
    assert.throws(() => beatCut(rest, 0, bad));
    assert.throws(() => beatStem(bad));
  }
  assert.throws(() => beatHit(2));
  assert.equal(hearBeat(before, 0), null);
  assert.equal(hearBeat(null, rate), null);
  assert.equal(hearBeat(new Float32Array(before.length), rate), null);
});
