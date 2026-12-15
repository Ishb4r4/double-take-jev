// Synthetic PCM only. No media devices, permissions, network, files or model calls.
import test from "node:test";
import assert from "node:assert/strict";
import { antenna } from "../src/air.mjs";
import { cutPCM, narrow } from "../src/cut.mjs";
import { deal, encode, rng } from "../src/code.mjs";
import { replayPhrases } from "../src/duet.mjs";
import { compose, rate } from "../src/music.mjs";

const seed = 2037;
const words = replayPhrases(encode(deal(seed).rounds, 3));
const suite = words.map((w) => cutPCM(w, seed));
const size = suite[0].length;

function read(pcm, hz = rate, chunk = 2048) {
  const listener = antenna(hz);
  for (let i = 0; i < pcm.length; i += chunk) {
    const answer = listener.feed(pcm.subarray(i, i + chunk));
    if (!answer) continue;
    // A completed session never reports another track.
    assert.equal(listener.feed(new Float32Array(chunk)), null);
    return answer;
  }
  listener.clear();
  return null;
}

test("Cut Two over air · complete, two notes, substituted vote and unresolved single note", () => {
  for (const [i, word] of words.entries()) {
    for (const hz of [8000, 16000, 24000, 44100, 48000]) {
      const resampled = Float32Array.from(
        { length: Math.round((hz * size) / rate) },
        (_, j) => suite[i][Math.floor((j * rate) / hz)],
      );
      assert.deepEqual(read(resampled, hz), { cut: { word, seed } });
    }
  }
  const choices = words.map((w) => narrow(seed, w));
  assert.deepEqual(choices[0], [3]);
  assert.deepEqual(choices[1], [3]);
  assert.equal(choices[2].length, 1);
  assert.notEqual(choices[2][0], 3);
  assert.equal(choices[3].length, 3);
  assert.ok(choices[3].includes(3));
});

test("Cut Two over air · rolling windows preserve the first complete phrase with neighbors and echoes", () => {
  const song = new Float32Array(size * 4);
  suite.forEach((take, i) => song.set(take, i * size));
  const random = rng(2093131);
  for (let i = 1; i < 4; i++) {
    const prefix = Math.round(1.8 * rate);
    const room = new Float32Array(prefix + size + Math.round(0.58 * rate));
    for (let j = 0; j < room.length; j++) {
      const k = i * size - prefix + j;
      room[j] =
        0.37 * (song[k] || 0) +
        0.043 * (song[k - 174] || 0) -
        0.022 * (song[k - 739] || 0) +
        0.001 * (random() - 0.5);
    }
    assert.deepEqual(read(room), { cut: { word: words[i], seed } });
  }
});

test("Cut Two over air · reject damaged or mixed performances, keep ordinary Remix separate", () => {
  const a = suite[1],
    b = suite[2],
    other = cutPCM(words[1], seed + 1);
  for (const damaged of [
    new Float32Array(size),
    a.slice().fill(0, 0, 0.24 * rate),
    a.slice(0, -0.05 * rate),
    a.slice(0, -0.24 * rate),
    a.map((v, i) => (i < size / 2 ? v : b[i])),
    a.map((v, i) => (v + b[i]) * 0.5),
    a.map((v, i) => (v + other[i]) * 0.5),
  ]) {
    const padded = new Float32Array(size + rate * 0.68);
    padded.set(damaged, Math.round(0.1 * rate));
    assert.equal(read(padded), null);
  }
  const track = read(compose(words[0], seed));
  assert.equal(track.cut, undefined);
  assert.deepEqual(track.word, words[0]);
  assert.equal(track.seed, seed);
  const stopped = antenna(rate);
  stopped.clear();
  assert.equal(stopped.feed(new Float32Array(2048)), null);
});

test("Cut Two over air · reject a second sustained pitch or a take mixed with its rest", () => {
  const mix = (first, second, level) =>
    Float32Array.from(first, (sample, i) => sample * level + second[i] * (1 - level));
  const one = cutPCM([0, 1, 2, null], seed);
  const other = cutPCM([0, 2, 2, null], seed);
  const masked = cutPCM([0, 0, 2, null], seed);
  const rest = cutPCM([0, null, 2, null], seed);
  for (const original of [one, other, masked, rest]) assert.equal(read(original).cut.seed, seed);
  assert.equal(read(mix(one, other, 0.8)), null);
  assert.equal(read(mix(masked, rest, 0.29)), null);
});
