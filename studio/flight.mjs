// Master the stereo score and optionally lay it over a pair of existing
// films without changing a single H.264 picture. All checks use the export.
import { soundtrack, inputRate, seconds, masterRate } from "./soundtrack.mjs";
import { readMix } from "./read-mix.mjs";
import { execFileSync } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";
const report = JSON.parse(await readFile("example/receipt.json", "utf8"));
const [folder = "media", source] = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const ff = (args, input) =>
  execFileSync("ffmpeg", ["-v", "error", "-n", "-protocol_whitelist", "file,pipe", ...args], {
    input,
    maxBuffer: 32 * 1024 ** 2,
  });
const score = soundtrack(report, "full"),
  tone = ["-f", "f32le", "-ar", String(inputRate("full")), "-ac", "2", "-i", "pipe:0"];
const read = (path) => {
  const data = ff(["-i", path, "-vn", "-ar", "24000", "-ac", "1", "-f", "f32le", "pipe:1"]);
  const words = readMix(
    new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4),
    24000,
    report,
    "full",
  );
  console.log(path, words.join(" "), "✓");
};
for (const ext of ["mp3", "wav"]) {
  const dest = resolve(folder, "Voo-Duplo." + ext);
  ff(
    [
      ...tone,
      "-ar",
      String(masterRate),
      "-map_metadata",
      "-1",
      ...(ext === "mp3"
        ? ["-c:a", "libmp3lame", "-b:a", "192k"]
        : ["-c:a", "pcm_s16le", "-fflags", "+bitexact"]),
      dest,
    ],
    score,
  );
  read(dest);
}
if (source) {
  const hash = (path) =>
    String(ff(["-i", path, "-map", "0:v:0", "-c:v", "copy", "-f", "hash", "pipe:1"])).trim();
  for (const lang of ["EN", "PT"]) {
    const name = "Double-Take-" + lang + ".mp4",
      old = resolve(source, name),
      dest = resolve(folder, name);
    ff(
      [
        "-i",
        old,
        ...tone,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
        "-ar",
        String(masterRate),
        "-c:a",
        "aac",
        "-b:a",
        "176k",
        "-map_metadata",
        "-1",
        "-t",
        String(seconds("full")),
        "-movflags",
        "+faststart",
        dest,
      ],
      score,
    );
    assert.equal(hash(old), hash(dest));
    read(dest);
  }
}
