import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compose, backing, beat, pickup, rate, waveFile, voice } from "../src/music.mjs";
import { readWav, listen } from "../src/listen.mjs";
import { recover } from "../src/remix.mjs";
import { rng, encode, ids } from "../src/code.mjs";
const report = JSON.parse(await readFile("example/receipt.json"));
const fixture = {
  deck: report.deck,
  reading: { spatial: report.reading.spatial, present: report.reading.present },
  check: report.check,
  candidates: report.candidates,
};
const phrase = (i) => [27, 9, 3, 1].map((div) => Math.floor(i / div) % 3);
test("Blind PCM roundtrip. All 81 tracks, eight one-note repairs, all other 72 messages vetoed", () => {
  const tally = [0, 0, 0, 0, 0],
    random = rng(9012);
  for (let i = 0; i < 81; i++) {
    const input = phrase(i),
      track = compose(input, report.seed);
    const file = waveFile(track);
    assert.equal(file.length, 44 + track.length * 2);
    assert.equal(String.fromCharCode(...file.slice(36, 40)), "data");
    const { pcm, hz } = readWav(file);
    const { word, seed } = listen(pcm, hz);
    assert.equal(seed, report.seed);
    assert.deepEqual(word, input);
    // Unrelated lead-in, lower gain, additive noise.
    const offset = Math.round(random() * hz);
    const copy = Float32Array.from(
      { length: pcm.length + offset },
      (_, k) => 0.22 * (pcm[k - offset] ?? 0) + 0.006 * (random() - 0.5),
    );
    const noisy = listen(copy, hz);
    assert.deepEqual(noisy.word, input);
    assert.equal(noisy.seed, report.seed);
    const distance = word.filter((note, index) => note !== report.result.word[index]).length;
    const recovered = recover(fixture, word);
    tally[distance]++;
    assert.equal(recovered.accepted, distance <= 1);
    if (recovered.accepted) {
      assert.deepEqual(recovered.location, report.location);
      assert.equal(recovered.id, report.result.id);
      assert.equal(
        recovered.corrected,
        word.findIndex((n, j) => n !== report.result.word[j]) < 0
          ? null
          : word.findIndex((n, j) => n !== report.result.word[j]),
      );
    } else assert.equal(recovered.location, null);
  }
  assert.deepEqual(tally, [1, 8, 24, 32, 16]);
});
test("Board check actually follows each possible spatial reading, not a hard-coded word or ID", () => {
  for (const id of ids) {
    const alt = { ...fixture, reading: { spatial: id, present: true }, check: { first: id, present: true } };
    const expected = encode(alt.deck.rounds, id);
    for (let i = 0; i < 81; i++) {
      const p = phrase(i);
      assert.equal(recover(alt, p).accepted, p.filter((v, k) => v !== expected[k]).length <= 1);
    }
  }
  for (const k of ["reading", "check"])
    assert.equal(
      recover({ ...fixture, [k]: { ...fixture[k], present: false } }, report.result.word).accepted,
      false,
    );
});
test("The signal is in the melody. No word in the accompaniment, silence, a partial, or a conflicting track", () => {
  const r = rng(42),
    a = compose([0, 0, 0, 0]),
    b = compose([0, 1, 0, 0]);
  const bad = a.slice();
  bad.set(b.subarray(Math.round((pickup + 4 * beat) * rate)), Math.round((pickup + 4 * beat) * rate));
  const missing = a.slice();
  missing.fill(0, Math.round(rate * pickup), Math.round(rate * (pickup + beat)));
  for (const track of [
    new Float32Array(rate * 5),
    Float32Array.from(a, () => r() - 0.5),
    backing(),
    a.slice(rate),
    missing,
    bad,
  ])
    assert.throws(() => listen(track, rate));
  assert.throws(() => voice(8));
  for (const word of [[0, 1], [], [1, 2, null, 0], Array(4), [3, 0, 0, 0]])
    assert.throws(() => compose(word));
});
test("Malformed and truncated clips do not decode", () => {
  const a = waveFile(compose([0, 0, 0, 0]));
  for (const x of [a.slice(0, 43), a.slice(0, -100), a.slice(2), new Uint8Array(300)])
    assert.throws(() => readWav(x));
  for (const k of [0, 8, 12, 20, 22, 32, 34, 36, 40]) {
    const v = a.slice();
    v[k] = 255;
    assert.throws(() => readWav(v));
  }
});
