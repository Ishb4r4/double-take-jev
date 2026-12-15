// Social-style encodes for local repeatability. These are stress cases,
// not measurements of a particular service's current transcoder.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
import { readMix } from "../studio/read-mix.mjs";
import { tracklist } from "../studio/setlist.mjs";
import { readScore } from "../src/print.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { loadSource, rect } from "../src/vision.mjs";
import { resolve } from "node:path";
const report = JSON.parse(await readFile("example/receipt.json"));
const {
  red,
  input: { width, height },
  ref,
} = await loadSource();
const path = process.argv[2];
if (!path) throw Error("Pass a full, portrait release film to this test.");
const ff = (args, input) =>
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe", ...args], {
    input,
    maxBuffer: 32 * 1024 * 1024,
  });
const expected = tracklist(report, "full");
for (const [w, fps, crf, hz, bits] of [
  [720, 30, 23, 48000, 128],
  [544, 24, 26, 44100, 96],
  [432, 24, 28, 44100, 64],
  [360, 24, 31, 32000, 48],
  [240, 15, 32, 24000, 32],
]) {
  const movie = ff([
    "-i",
    resolve(path),
    "-map_metadata",
    "-1",
    "-vf",
    "scale=" + w + ":" + (w * 5) / 4 + ",fps=" + fps + ",format=yuv420p",
    "-c:v",
    "libx264",
    "-threads",
    "3",
    "-preset",
    "veryfast",
    "-crf",
    String(crf),
    "-c:a",
    "aac",
    "-ar",
    String(hz),
    "-ac",
    "1",
    "-b:a",
    bits + "k",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  const raw = ff(["-i", "pipe:0", "-vn", "-ar", "24000", "-ac", "1", "-f", "f32le", "pipe:1"], movie);
  const recovered = readMix(
    new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4),
    24000,
    report,
    "full",
  );
  assert.equal(recovered.length, 9);
  const picture = ff(
    [
      "-i",
      "pipe:0",
      "-an",
      "-ss",
      "37.6",
      "-vf",
      "scale=540:675,fps=1",
      "-pix_fmt",
      "rgba",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    movie,
  );
  const notes = readScore(picture.subarray(0, 540 * 675 * 4), 540, 675);
  assert.deepEqual(
    notes.map((t) => t.word),
    expected,
  );
  assert.equal(notes[0].seed, report.seed);
  assert.deepEqual(notes[0].bass, report.reading.rows);
  const read = locate(red, width, height, notes);
  assert.deepEqual(rect(read.suggested), report.location);
  assert.equal(read.suggested.at, 6);
  assert.equal(checkPixels(red, width, ref, read), read.suggested);
  console.log(
    w + "×" + (w * 5) / 4,
    fps + " fps",
    "CRF " + crf,
    "AAC " + bits + "k at " + hz,
    "→ audio, bass, printed score and reference agree",
    movie.length,
    "bytes",
  );
}
