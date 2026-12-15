// Exercise the actual codec bitstreams, including their encoder delay.
// All audio travels through local FFmpeg pipes. No fixtures or metadata.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { deal, encode, ids, rng } from "../src/code.mjs";
import { cutPCM, hearCut } from "../src/cut.mjs";
import { compose, rate } from "../src/music.mjs";

const random = rng(71023);
const clips = [];
for (let mask = 0; mask < 16; mask++) {
  const seed = mask === 0 ? 0 : mask === 15 ? 0xffffffff : Math.floor(random() * 2 ** 32);
  for (const id of ids) {
    const word = encode(deal(seed).rounds, id).map((n, i) => (mask & (1 << i) ? null : n));
    clips.push({ pcm: cutPCM(word, seed), expected: { word, seed } });
  }
}
const count = clips.length;
const a = cutPCM([0, 1, null, 0], 4321);
const b = cutPCM([0, 2, null, 0], 4321);
const edge = Math.round(rate * 0.08);
const extraBefore = new Float32Array(a.length + edge);
const extraAfter = new Float32Array(a.length + edge);
extraBefore.set(b.subarray(-edge));
extraBefore.set(a, edge);
extraAfter.set(a);
extraAfter.set(b.subarray(0, edge), a.length);
clips.push(
  { pcm: compose([0, 1, 0, 2], 4321) },
  { pcm: compose([0, 1, 0, 2], 4321, "chimes") },
  { pcm: a.map((v, i) => 0.5 * (v + b[i])) },
  { pcm: a.map((v, i) => (i < a.length / 2 ? v : b[i])) },
  { pcm: a.map((v, i) => (i < a.length / 2 ? v : 0)) },
  { pcm: new Float32Array(a.length) },
  { pcm: extraBefore },
  { pcm: extraAfter },
);
const ffmpeg = (input, before, after) =>
  execFileSync("ffmpeg", ["-v", "error", ...before, "-i", "pipe:0", ...after, "-threads", "1", "pipe:1"], {
    input,
    maxBuffer: 64 * 1024 * 1024,
  });

const span = 4.75;
for (const [codec, container, hz, k] of [
  ["aac", "adts", 44100, 64],
  ["aac", "adts", 32000, 32],
  ["libmp3lame", "mp3", 44100, 96],
  ["libmp3lame", "mp3", 16000, 32],
  ["libopus", "ogg", 48000, 32],
]) {
  let listenMs = 0;
  for (let i = 0; i < clips.length; i += 30) {
    const batch = clips.slice(i, i + 30);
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
      const track = data.subarray(span * j * hz, span * (j + 1) * hz);
      const before = performance.now();
      if (expected) assert.deepEqual(hearCut(track, hz), expected);
      else assert.throws(() => hearCut(track, hz));
      listenMs += performance.now() - before;
    });
  }
  console.log(
    codec,
    hz + " Hz",
    k + " kbps",
    count,
    "recovered,",
    clips.length - count,
    "invalid clips rejected,",
    (listenMs / clips.length).toFixed(2),
    "ms mean decode",
  );
}
