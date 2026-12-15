// Check both shipped movies, or make compact web copies from two
// full-size renders. Keep AAC bit-for-bit and validate the transferred
// pixels, the decoded music and independent erasures before installing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { hearSuite, suiteSeconds, suiteStart } from "../src/suite.mjs";
import { readCutScore } from "../src/print-cut.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { readWav } from "../src/listen.mjs";
import { narrow } from "../src/cut.mjs";
import { rate, loopSeconds, waveFile, beat, pickup } from "../src/music.mjs";
import { hearMosaic } from "../src/mosaic.mjs";
import { recordedFilm, filmMix } from "../src/film.mjs";
import { replayPhrases } from "../src/duet.mjs";
import { digest } from "../src/vision.mjs";
import sharp from "sharp";

const [action = "check", dir = "media"] = process.argv.slice(2);
assert.ok(["check", "web", "masters"].includes(action), "Use check, masters [directory] or web [directory]");
const report = JSON.parse(await readFile("example/receipt.json"));
assert.ok(recordedFilm(report));
const { result, seed } = report;
const takes = replayPhrases(result.word);
const span = Math.round(loopSeconds * rate);
const by = beat * rate,
  at = (i) => Math.round(rate * pickup + i * by);
const mux = (...args) =>
  execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", ...args], { maxBuffer: 12 * 1024 ** 2 });
const aac = (path) => digest(mux("-i", path, "-vn", "-c:a", "copy", "-f", "adts", "-"));
function audioCheck(pcm) {
  const heard = hearSuite(pcm, rate);
  assert.deepEqual(
    heard.map((t) => t.word),
    takes,
  );
  assert.deepEqual(
    heard.map((t) => Boolean(t.hard)),
    [true, true, true, false],
  );
  assert.ok(heard.every((v) => v.seed === seed));
  const first = suiteStart(pcm, rate);
  const master = pcm.slice(first, first + span);
  // Do not use the editor's muteBeats. Silence the windows directly
  // and quantize the file exactly as a downloaded PCM16 recording.
  let good = 0,
    refused = 0;
  for (let mask = 0; mask < 16; mask++) {
    const word = result.word.map((v, i) => (mask & (1 << i) ? null : v));
    const audio = master.slice();
    for (let i = 0; i < 8; i++) if (word[i % 4] === null) audio.fill(0, at(i), at(i + 1));
    const samples = readWav(waveFile(audio)).pcm;
    if (word.filter((v) => v !== null).length < 2) {
      assert.throws(() => hearMosaic(samples, rate), /Too few intact beats/);
      refused++;
    } else {
      const read = hearMosaic(samples, rate);
      assert.deepEqual(read, { word, seed });
      assert.deepEqual(narrow(seed, read.word), [result.id]);
      good++;
    }
  }
  assert.deepEqual([good, refused], [11, 5]);
}
function checkImage(rgba, width, height) {
  assert.deepEqual(readCutScore(rgba, width, height), { word: takes[3], seed });
  assert.equal(readBeat(rgba, width, height), null);
}
async function checkFile(path, width) {
  const { streams } = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-of", "json", "-show_streams", path]),
  );
  const v = streams.find((q) => q.codec_type === "video"),
    a = streams.find((q) => q.codec_type === "audio");
  assert.deepEqual(
    [v.codec_name, v.pix_fmt, v.width, v.height, v.avg_frame_rate, +v.nb_frames, +v.duration],
    ["h264", "yuv420p", width, width * 1.25, "25/1", 432, suiteSeconds],
  );
  assert.deepEqual([a.codec_name, +a.sample_rate, a.channels, +a.duration], ["aac", 48000, 1, suiteSeconds]);
  assert.ok((await stat(path)).size < 20 * 1024 ** 2);
  const raw = mux("-i", path, "-vn", "-ac", "1", "-ar", String(rate), "-f", "f32le", "-");
  audioCheck(new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4));
  for (const t of [13.04, 14.5, 16.38, 17.2]) {
    const frame = mux(
      "-ss",
      String(t),
      "-i",
      path,
      "-an",
      "-frames:v",
      "1",
      "-vf",
      "scale=540:675",
      "-pix_fmt",
      "rgba",
      "-f",
      "rawvideo",
      "-",
    );
    checkImage(frame, 540, 675);
  }
  console.log(
    path,
    "· 432 frames, four readings, 11 intact or recoverable masks, five refusals, four readable frames",
  );
  return aac(path);
}
async function checkMaster(name) {
  const pcm = new Float32Array(span * 4);
  filmMix(result.word, seed).forEach((v, i) => pcm.set(v, i * span));
  const wav = await readFile(name + ".wav");
  assert.ok(wav.equals(waveFile(pcm)), "WAV does not match the generated score");
  audioCheck(readWav(wav).pcm);
  const data = await sharp(name + ".png")
    .ensureAlpha()
    .raw()
    .toBuffer();
  checkImage(data, 1080, 1350);
  const captions = await readFile(name + ".srt", "utf8");
  const stamps = [...captions.matchAll(/00:00:(\d\d,\d\d\d)/g)].map((m) => Number(m[1].replace(",", ".")));
  assert.deepEqual(stamps, [0, 4.32, 4.32, 8.64, 8.64, 12.96, 12.96, 17.28]);
  return checkFile(name + ".mp4", 1080);
}
const creating = action === "web";
const temp = creating ? await mkdtemp("assets/.duet-") : null;
let shared;
try {
  for (const lang of ["en", "pt"]) {
    const name = join(dir, "Duet-" + lang.toUpperCase());
    const out = join(temp || "assets", "duet-" + lang + ".mp4");
    const source = action === "check" ? null : await checkMaster(name);
    if (creating)
      mux(
        "-i",
        name + ".mp4",
        "-threads",
        "2",
        "-vcodec",
        "libx264",
        "-preset",
        "slow",
        "-crf",
        "18",
        "-maxrate",
        "1800k",
        "-bufsize",
        "2900k",
        "-vf",
        "scale=720:900:flags=lanczos",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-c:a",
        "copy",
        out,
      );
    const digest = await checkFile(out, 720);
    if (source) assert.equal(digest, source, "AAC stream changed");
    shared ??= digest;
    assert.equal(digest, shared, "Language tracks disagree");
  }
  if (creating)
    for (const lang of ["en", "pt"]) {
      const path = "duet-" + lang + ".mp4";
      await rename(join(temp, path), join("assets", path));
    }
} finally {
  if (temp) await rm(temp, { recursive: true, force: true });
}
