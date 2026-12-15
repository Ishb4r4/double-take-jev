// Local codec stress test. Only decoded float PCM reaches the listener.
// Every complete pair is tested at exact boundaries and with independently
// perturbed four-edge cuts, random start padding and a changing master level.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { deal, encode, ids, rng } from "../src/code.mjs";
import { beat, pickup, rate } from "../src/music.mjs";
import { mosaicPCM, muteBeats, hearMosaic } from "../src/mosaic.mjs";
import { cutPCM } from "../src/cut.mjs";

const random = rng(24567119);
const { seed: original, result } = JSON.parse(readFileSync("example/receipt.json"));
const pairs = [3, 5, 6, 9, 10, 12];
const expected = (word, seed, mask) => ({ word: word.map((v, i) => (mask & (1 << i) ? null : v)), seed });
const at = (i) => Math.round(rate * (pickup + beat * i));
const shift = () => Math.round((random() - 0.5) * 0.066 * rate);
const gain = () => 10 ** (-1.3 * random());
const clips = [];
for (const seed of [original, 0, 0xffffffff]) {
  for (const id of ids) {
    const word = encode(deal(seed).rounds, id);
    const pcm = mosaicPCM(word, seed);
    for (const mask of pairs) {
      const body = pcm.slice();
      for (let k = 0; k < 8; k++) {
        if (mask & (1 << (k % 4))) {
          const edge = () => (seed === original ? 0 : shift());
          body.fill(0, at(k) + edge(), at(k + 1) + edge());
        }
      }
      const scale = gain();
      for (let i = 0; i < body.length; i++) body[i] *= scale;
      clips.push({ pcm: body, expected: expected(word, seed, mask) });
    }
  }
}
const good = clips.length;
const a = mosaicPCM(result.word, original);
const b = mosaicPCM(result.word.with(0, (result.word[0] + 1) % 3), original);
const c = mosaicPCM(result.word, (original ^ 0x1320) >>> 0);
for (const mask of [7, 11, 13, 14, 15]) clips.push({ pcm: muteBeats(a, rate, mask) });
for (let k = 0; k < 8; k++) clips.push({ pcm: a.slice().fill(0, at(k), at(k + 1)) });
const altered = a.slice();
altered.set(b.subarray(at(4), at(5)), at(4));
clips.push(
  { pcm: altered },
  { pcm: cutPCM(result.word, original) },
  { pcm: a.map((v, i) => (v + b[i]) / 2) },
  { pcm: a.map((v, i) => (v + c[i]) / 2) },
  { pcm: a.slice().fill(0, at(7.5)) },
);
const ffmpeg = (input, before, after) =>
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-threads",
      "1",
      "-filter_threads",
      "1",
      ...before,
      "-i",
      "pipe:0",
      ...after,
      "-threads",
      "1",
      "pipe:1",
    ],
    { input, maxBuffer: 64 * 1024 * 1024 },
  );
const span = 4.75;
for (const [codec, container, hz, k] of [
  ["aac", "adts", 44100, 64],
  ["libmp3lame", "mp3", 44100, 96],
  ["libopus", "ogg", 48000, 32],
  ["aac", "adts", 32000, 32],
  ["libmp3lame", "mp3", 16000, 32],
]) {
  let listenMs = 0;
  for (let i = 0; i < clips.length; i += 24) {
    const batch = clips.slice(i, i + 24);
    const source = new Float32Array(batch.length * rate * span);
    batch.forEach(({ pcm }, j) => source.set(pcm, Math.floor((span * j + random() * 0.25) * rate)));
    const stream = ffmpeg(
      Buffer.from(source.buffer),
      ["-f", "f32le", "-ac", "1", "-ar", String(rate)],
      ["-ar", String(hz), "-c:a", codec, "-b:a", k + "k", "-f", container],
    );
    const bytes = ffmpeg(stream, [], ["-ar", String(hz), "-f", "f32le"]);
    const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    batch.forEach(({ expected }, j) => {
      const audio = data.subarray(span * j * hz, span * (j + 1) * hz);
      const start = performance.now();
      if (expected) assert.deepEqual(hearMosaic(audio, hz), expected);
      else assert.throws(() => hearMosaic(audio, hz), undefined, "Expected a rejection, clip " + (i + j));
      listenMs += performance.now() - start;
    });
  }
  console.log(
    codec,
    hz + " Hz",
    k + " kbps",
    good,
    "exact readings,",
    clips.length - good,
    "rejections,",
    (listenMs / clips.length).toFixed(2),
    "ms per reading",
  );
}
