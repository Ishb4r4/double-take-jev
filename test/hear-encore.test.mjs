import test from "node:test";
import assert from "node:assert/strict";
import { beatCut, hearBeat } from "../src/beat.mjs";
import { encore, responseAt } from "../src/encore.mjs";
import { hearEncore } from "../src/hear-encore.mjs";
import { readWav } from "../src/listen.mjs";
import { beat, loopSeconds, pickup, rate, waveFile } from "../src/music.mjs";

const blank = [null, null, null, null];
const at = (t) => Math.round(t * rate);
const half = at(loopSeconds);
const seed = 0x84628625;
const rhythm = "10110001";
const a = blank.with(3, 1),
  b = blank.with(0, 0),
  word = a.with(0, 0);
const play = (base = a, duet = word, s = seed, pattern = rhythm) => encore(base, duet, s, pattern).pcm;

test("Encore • all 108 ordered solos and all 256 rhythms plus the original arrangement survive PCM16", () => {
  for (let k = 0; k <= 256; k++) {
    const i = k % 4;
    let j = Math.floor(k / 4) % 3;
    if (j >= i) j++;
    const first = blank.with(i, Math.floor(k / 12) % 3);
    const second = blank.with(j, Math.floor(k / 36) % 3);
    const duet = first.with(j, second[j]);
    const s = k === 256 ? 0xffffffff : Math.imul(k, 0x9e3779b1) >>> 0;
    const taps = k === 256 ? null : k.toString(2).padStart(8, "0");
    const { pcm, hz } = readWav(waveFile(play(first, duet, s, taps)));
    assert.deepEqual(hearEncore(pcm, hz), {
      word: duet,
      seed: s,
      parts: [first, second, duet],
      rhythm: taps,
    });
  }
});

test("Encore • the same final duet can arrive in either order, even from an empty invitation", () => {
  const x = play(),
    y = play(b);
  assert.deepEqual(x.subarray(half), y.subarray(half));
  assert.notDeepEqual(x.subarray(0, half), y.subarray(0, half));
  assert.deepEqual(hearEncore(x, rate), { word, seed, parts: [a, b, word], rhythm });
  assert.deepEqual(hearEncore(y, rate), { word, seed, parts: [b, a, word], rhythm });
  assert.deepEqual(hearEncore(play(blank), rate), { word, seed, parts: [b, a, word], rhythm });
});

test("Encore • refuse conflicting solos, repeated notes, ambiguous mixes and unrelated endings", () => {
  const x = play(),
    y = play(b);
  const wrong = play(a, word.with(0, 1));
  const splice = (first, second, index) => {
    const z = first.slice();
    z.set(second.subarray(index), index);
    return z;
  };
  for (const changed of [
    splice(x, y, at(responseAt)), // same solo twice
    splice(y, x, at(responseAt)),
    splice(x, wrong, half),
    splice(wrong, x, half),
    splice(play(a, word, seed + 5), x, half),
    splice(x, play(a, word, seed + 5), half),
    splice(x, play(a, word, seed, null), half),
    splice(x, play(a, word, seed, "10110000"), half),
    x.slice().fill(0, half),
    y.map((v, i) => (v + x[i]) / 2),
    x.map((v, i) => (v + wrong[i]) / 2),
    x.map((v, i) => x[i % half]),
    x.map((v, i) => x[half + (i % half)]),
  ])
    assert.throws(() => hearEncore(changed, rate));
});

test("Encore • check the rests, fills, skipped meter gaps and both copies of an uncertain rhythm", () => {
  const x = play();
  const plain = play(a, word, seed, null);
  // Remove one conga attack in BOTH halves. A pair of null beat readings
  // cannot by itself distinguish this damage from the original arrangement.
  const broken = x.slice();
  for (const start of [0, half]) {
    const atHit = start + at(pickup);
    broken.set(plain.subarray(atHit, atHit + at(0.06)), atHit);
    assert.equal(hearBeat(broken.subarray(start, start + half), rate), null);
  }
  assert.throws(() => hearEncore(broken, rate));
  for (const t of [0.011, pickup + beat * 0.9, responseAt + 0.392, 4.25, 4.341, 5.82, 8.619]) {
    const gap = x.slice().fill(0, at(t), at(t + 0.009));
    assert.throws(() => hearEncore(gap, rate));
    const spike = x.slice();
    spike[at(t)] += 0.01;
    assert.throws(() => hearEncore(spike, rate));
  }
});

test("Encore • converted sample rates, fractional resampler delay and output rounding", () => {
  const original = readWav(waveFile(play())).pcm;
  for (const [hz, shift, drop] of [
    [44100, 0, 1],
    [48000, -0.125, 1],
    [96000, -0.125, 3],
  ]) {
    const length = Math.round(hz * loopSeconds * 2) - drop;
    const out = new Float32Array(length);
    for (let j = 0; j < length; j++) {
      const t = (j * rate) / hz + shift,
        i = Math.floor(t),
        f = t - i;
      out[j] = (original[i] ?? 0) * (1 - f) + (original[i + 1] ?? 0) * f;
    }
    const { pcm } = readWav(waveFile(out, hz));
    assert.deepEqual(hearEncore(pcm, hz), { word, seed, parts: [a, b, word], rhythm });
    assert.throws(() => hearEncore(pcm.subarray(1), hz));
    const broken = pcm.slice();
    broken.fill(0, Math.round(4.15 * hz), Math.round(4.17 * hz));
    assert.throws(() => hearEncore(broken, hz));
  }
});

test("Encore • reject missing and extra samples, non-finite data, silence and single takes", () => {
  const x = play();
  const longer = new Float32Array(x.length + 1);
  longer.set(x);
  for (const input of [
    x.subarray(1),
    x.subarray(0, -1),
    longer,
    x.with(0, NaN),
    x.with(-1, Infinity),
    new Float32Array(x.length),
    beatCut(word, seed, rhythm),
    new Uint8Array(x.length),
    null,
  ])
    assert.throws(() => hearEncore(input, rate));
  for (const hz of [0, NaN, 24000.5, null, 8000, 384000]) assert.throws(() => hearEncore(x, hz));
});
