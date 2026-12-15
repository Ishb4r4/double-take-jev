// Stress the signal after lossy audio compression. No inputs or outputs
// besides the bundled example and transient pipes to a local FFmpeg.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { compose, rate } from "../src/music.mjs";
import { listen } from "../src/listen.mjs";
import { strict as assert } from "node:assert";
const samples = Array.from({ length: 81 }, (_, i) => [27, 9, 3, 1].map((div) => Math.floor(i / div) % 3));
const { seed } = JSON.parse(await readFile("example/receipt.json"));
const encode = (before, args, container, input) =>
  execFileSync("ffmpeg", ["-v", "error", ...before, "-i", "pipe:0", ...args, "-f", container, "pipe:1"], {
    input,
    maxBuffer: 128 * 1024 * 1024,
  });
const src = new Float32Array(samples.length * 5 * rate);
for (let i = 0; i < samples.length; i++) src.set(compose(samples[i], seed), rate * (5 * i + 0.25));
for (const [codec, container, hz, k] of [
  ["aac", "adts", 44100, 64],
  ["aac", "adts", 48000, 96],
  ["libmp3lame", "mp3", 44100, 96],
  ["libopus", "ogg", 48000, 48],
  ["aac", "adts", 32000, 32],
  ["libmp3lame", "mp3", 16000, 32],
]) {
  const file = encode(
    ["-f", "f32le", "-ac", "1", "-ar", String(rate)],
    ["-ar", String(hz), "-c:a", codec, "-b:a", k + "k"],
    container,
    Buffer.from(src.buffer),
  );
  const data = encode([], ["-ar", String(hz)], "f32le", file);
  const pcm = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
  for (const [i, word] of samples.entries()) {
    const tone = listen(pcm.subarray(5 * i * hz, 5 * (i + 1) * hz), hz);
    assert.deepEqual(tone.word, word);
    assert.equal(tone.seed, seed);
  }
  console.log(codec, hz + " Hz", k + " kbps", samples.length, "of", samples.length, "recovered");
}
