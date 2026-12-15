import test from "node:test";
import assert from "node:assert/strict";
import { cutPCM } from "../src/cut.mjs";
import { compose, loopSeconds, rate, waveFile } from "../src/music.mjs";
import { readWav } from "../src/listen.mjs";
import { hearSuite, suiteSeconds, suiteStart } from "../src/suite.mjs";
import { deal, encode, rng, ids } from "../src/code.mjs";
import { replayPhrases } from "../src/duet.mjs";

const span = Math.round(loopSeconds * rate);
function render(words, seed, delay = 0, end = 0) {
  const pcm = new Float32Array(delay + span * words.length + end);
  words.forEach((word, i) => pcm.set(cutPCM(word, seed), delay + span * i));
  return pcm;
}

test("Four consecutive Cut Two takes survive padding and PCM16 with unrelated masks, shuffles and words", () => {
  const random = rng(412930);
  const alphabet = [0, 1, 2, null];
  assert.equal(suiteSeconds, 17.28);
  for (let i = 0; i < 64; i++) {
    // Partition all 256 partial ternary words into unrelated sets of four.
    const words = [0, 1, 2, 3].map((j) => [0, 2, 4, 6].map((k) => alphabet[(((4 * i + j) * 81) >> k) & 3]));
    const seed = i === 0 ? 0 : i === 63 ? 0xffffffff : Math.floor(random() * 2 ** 32);
    const delay = Math.floor(random() * rate * 0.17);
    const pad = Math.floor(random() * rate * 0.24);
    const raw = render(words, seed, delay, pad);
    const { pcm, hz } = readWav(waveFile(raw));
    const original = pcm.slice();
    const decoded = hearSuite(pcm, hz);
    assert.deepEqual(
      decoded,
      words.map((word) => ({ word, seed })),
    );
    assert.ok(Math.abs(suiteStart(pcm, hz) - delay) < hz * 0.005);
    assert.ok(Buffer.from(pcm.buffer).equals(Buffer.from(original.buffer)));
  }
});

test("Vary the real song, polarity, gain and take order without identifying the correct answer", () => {
  for (const id of ids) {
    const seed = 0x135711 + id;
    const words = replayPhrases(encode(deal(seed).rounds, id));
    if (id % 2) words.reverse();
    const raw = render(words, seed);
    for (let i = 0; i < raw.length; i++) raw[i] *= -0.04;
    assert.deepEqual(
      hearSuite(raw, rate),
      words.map((word) => ({ word, seed })),
    );
  }
  const rests = Array.from({ length: 4 }, () => Array(4).fill(null));
  const raw = render(rests, 99);
  const decoded = hearSuite(raw, rate);
  assert.deepEqual(
    decoded,
    rests.map((word) => ({ word, seed: 99 })),
  );
  decoded[0].word[0] = 2;
  assert.equal(decoded[1].word[0], null);
});

test("Four valid takes are mandatory. Reject broken clocks, mixed shuffles, legacy tracks and partial audio", () => {
  const seed = 2026;
  const words = replayPhrases([1, 2, 0, 1]);
  const full = render(words, seed);
  const gap = new Float32Array(full.length + rate * 0.036);
  gap.set(full.subarray(0, span * 2));
  gap.set(full.subarray(span * 2), span * 2 + rate * 0.036);
  const wrong = full.slice();
  wrong.set(cutPCM(words[2], seed + 1), 2 * span);
  const old = full.slice();
  old.set(compose([1, 2, 0, 1], seed), span);
  const hidden = render(words, seed, 0, rate * 0.19);
  hidden.set(full.subarray(0, rate * 0.18), full.length);
  for (const bad of [
    gap,
    wrong,
    old,
    hidden,
    render(words.slice(0, 3), seed),
    render([...words, words[2]], seed),
    full.slice(rate * 0.04),
    full.slice(0, -rate * 0.01),
    new Float32Array(full.length),
    full.with(-1, NaN),
    full.with(19, Infinity),
    full.slice().fill(0, span, 2 * span),
    full.slice().fill(0, 2 * span - rate * 0.1, 2 * span),
    full.slice().fill(0, 0, rate * 0.24),
    full.slice().fill(0, -rate * 0.14),
    full.slice().fill(0, span * 2 + rate, span * 2 + rate * 2),
    full.slice().fill(0, span * 3, span * 3 + rate * 0.18),
    new Uint8Array(full.buffer),
  ])
    assert.throws(() => hearSuite(bad, rate));
  for (const hz of [0, NaN, Infinity, rate + 0.1, 44100, 4000, 250000])
    assert.throws(() => hearSuite(full, hz));
});
