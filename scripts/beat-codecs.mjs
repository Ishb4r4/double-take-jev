// Optional extended exercise of the ordinary file receiver and the
// independent percussion reader. No build, API or intermediate file.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { beatCut, hearBeat } from "../src/beat.mjs";
import { rng } from "../src/code.mjs";
import { mosaicPCM, muteBeats } from "../src/mosaic.mjs";
import { rate } from "../src/music.mjs";
import { hearShort } from "../src/short.mjs";

const ff = (input, before, after) =>
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-threads",
      "1",
      "-filter_threads",
      "1",
      "-protocol_whitelist",
      "pipe",
      ...before,
      "-i",
      "pipe:0",
      ...after,
      "-threads",
      "1",
      "pipe:1",
    ],
    { input, maxBuffer: 32 * 1024 ** 2 },
  );

function roundTrip(signal, codec, format, hz, kbps) {
  const bytes = ff(
    Buffer.from(signal.buffer, signal.byteOffset, signal.byteLength),
    ["-f", "f32le", "-ar", String(rate), "-ac", "1"],
    ["-ar", String(hz), "-c:a", codec, "-b:a", kbps + "k", "-f", format],
  );
  const raw = ff(bytes, [], ["-ar", String(hz), "-ac", "1", "-f", "f32le"]);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

const random = rng(94863);
const rest = [null, null, null, null],
  full = [0, 0, 1, 0];
const bits = (i) => i.toString(2).padStart(8, "0");
const subset = [0, 255, 1, 127, 128, 170, 85, 63, 16, 12, 7, 32, 64, 132, 201, 252];
const span = 4.75;
for (const [codec, format, hz, kbps, wide] of [
  ["aac", "adts", 48000, 96, true],
  ["aac", "adts", 44100, 64],
  ["aac", "adts", 24000, 64],
  ["libmp3lame", "mp3", 44100, 96],
  ["libopus", "ogg", 48000, 40],
]) {
  const cases = [];
  const patterns = wide ? Array.from({ length: 256 }, (_, i) => i) : subset;
  for (const n of patterns) {
    const word = rest.with(n % 4, Math.floor(n / 4) % 3),
      seed = Math.imul(n, 0x9e3779b1) >>> 0,
      pattern = bits(n);
    cases.push({ signal: beatCut(word, seed, pattern), expected: { word, seed }, pattern });
  }
  for (const seed of [0, 0xffffffff]) {
    for (const word of [rest, full, rest.with(2, 1)]) {
      cases.push({ signal: beatCut(word, seed), expected: { word, seed }, pattern: null });
    }
    const hard = mosaicPCM(full, seed);
    for (const mask of [0, 3, 5, 6, 9, 10, 12]) {
      const word = full.map((v, i) => (mask & (1 << i) ? null : v));
      cases.push({
        signal: muteBeats(hard, rate, mask),
        expected: { word, seed, hard: true },
        pattern: null,
      });
    }
  }
  for (let i = 0; i < cases.length; i += 24) {
    const batch = cases.slice(i, i + 24);
    const source = new Float32Array(rate * span * batch.length);
    batch.forEach(({ signal }, j) => {
      const start = Math.round((j * span + 0.25 * random()) * rate),
        gain = 0.2 + 0.7 * random();
      for (let k = 0; k < signal.length; k++) source[start + k] = gain * signal[k];
    });
    const result = roundTrip(source, codec, format, hz, kbps);
    batch.forEach(({ pattern, expected }, j) => {
      const pcm = result.subarray(j * span * hz, (j + 1) * span * hz);
      const label = codec + " " + hz + " Hz, " + kbps + " kbps, case " + (i + j);
      assert.deepEqual(hearShort(pcm, hz), expected, label);
      assert.equal(hearBeat(pcm, hz), pattern, label);
    });
  }
  console.log(
    codec,
    hz + " Hz",
    kbps + " kbps",
    patterns.length,
    "patterns,",
    cases.length - patterns.length,
    "plain and Mosaic controls",
  );
}
