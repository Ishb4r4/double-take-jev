// Local round trips through real lossy streams. A blank moving picture
// tests MP4 demuxing without giving the audio reader any visual hints.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { cutPCM } from "../src/cut.mjs";
import { hearSuite, suiteSeconds } from "../src/suite.mjs";
import { rate, loopSeconds, waveFile } from "../src/music.mjs";
import { deal, encode } from "../src/code.mjs";
import { replayPhrases } from "../src/duet.mjs";
const cases = [];
const span = Math.round(loopSeconds * rate);
function sample(words, seed, damage = "") {
  const pcm = new Float32Array(span * 4);
  words.forEach((word, i) =>
    pcm.set(cutPCM(word, damage === "wrong board" && i === 1 ? seed ^ 9 : seed), i * span),
  );
  if (damage === "silence") pcm.fill(0, span * 2, span * 3);
  cases.push({ wav: waveFile(pcm), expected: damage ? null : words.map((word) => ({ word, seed })) });
}
for (let i = 0; i < 4; i++) {
  const seed = [0, 0xeca70411, 0x0830bb91, 0xffffffff][i];
  const words = [0, 1, 2, 3].map((j) => {
    const mask = i * 4 + j;
    return encode(deal(seed).rounds, (mask * 4) % 9).map((v, k) => (mask & (1 << k) ? null : v));
  });
  sample(words, seed);
}
for (const damage of ["", "wrong board", "silence"]) sample(replayPhrases([2, 1, 0, 2]), 67224, damage);
const ff = (input, args) =>
  execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", ...args, "-threads", "1", "pipe:1"], {
    input,
    maxBuffer: 16 * 1024 * 1024,
  });
for (const [codec, container, hz, kbps] of [
  ["aac", "mp4", 48000, 96],
  ["aac", "mp4", 48000, 128],
  ["aac", "adts", 44100, 64],
  ["libmp3lame", "mp3", 44100, 96],
  ["libopus", "ogg", 48000, 48],
]) {
  const extra =
    container === "mp4"
      ? [
          "-f",
          "lavfi",
          "-i",
          "color=size=64x80:rate=25:duration=" + suiteSeconds,
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "frag_keyframe+empty_moov",
          "-profile:a",
          "aac_low",
        ]
      : [];
  let good = 0,
    bad = 0;
  for (const { wav, expected } of cases) {
    const media = ff(wav, [...extra, "-c:a", codec, "-ar", String(hz), "-b:a", kbps + "k", "-f", container]);
    for (const outHz of [hz, rate]) {
      const bytes = ff(media, ["-vn", "-ar", String(outHz), "-f", "f32le"]);
      const pcm = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
      if (expected) {
        assert.deepEqual(hearSuite(pcm, outHz), expected);
        good++;
      } else {
        assert.throws(() => hearSuite(pcm, outHz));
        bad++;
      }
    }
  }
  console.log(
    container,
    codec,
    hz + " Hz",
    kbps + " kbps",
    good,
    "suites recovered,",
    bad,
    "invalid recordings rejected",
  );
}
