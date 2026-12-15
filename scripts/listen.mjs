// Adjudicate an audio file without importing the answer, original
// request, packaged result, Jev SDK, or any credential.
import { readFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { readWav, listen } from "../src/listen.mjs";
import { locate, checkPixels } from "../src/blind.mjs";
import { components, rank } from "../src/optics.mjs";
import { reference } from "../src/optics.mjs";
import { labels } from "../src/code.mjs";
const word = (ns) => ns.map((n) => labels[n]).join("");
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    image: { type: "string", default: "puzzle.jpg" },
    reference: { type: "string", default: "ref.png" },
    baseline: { type: "string" },
    bare: { type: "boolean", default: false },
  },
});

async function samples(path) {
  const file = await stat(path);
  if (!file.isFile() || file.size > 48 * 1024 * 1024) throw Error("Use a local file under 48 MiB.");
  const bytes = await readFile(path);
  try {
    return readWav(bytes);
  } catch {
    // Optional decoder for video/audio containers. Decode audio only.
    const hz = 24000;
    const data = execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-nostdin",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
        resolve(path),
        "-vn",
        "-t",
        "60.01",
        "-ac",
        "1",
        "-ar",
        String(hz),
        "-f",
        "f32le",
        "pipe:1",
      ],
      { maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
    return {
      hz,
      pcm: new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)),
    };
  }
}
try {
  if (positionals.length !== 1)
    throw Error("Usage: npm run listen -- clip.wav [--image board.jpg] [--baseline puzzle.jpg] [--bare]");
  const { pcm, hz } = await samples(positionals[0]);
  const tracks = listen(pcm, hz, true);
  const { data, info } = await sharp(values.image, { limitInputPixels: 4_000_000 })
    .removeAlpha()
    .toColourspace("srgb")
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  let baseline = null;
  if (values.baseline) {
    const base = await sharp(values.baseline, { limitInputPixels: 4_000_000 })
      .removeAlpha()
      .toColourspace("srgb")
      .extractChannel(0)
      .raw()
      .toBuffer({ resolveWithObject: true });
    baseline = rank(components(base.data, base.info.width, base.info.height));
    console.log("Matching the nine original shapes against another board.");
  }
  const found = locate(data, info.width, info.height, tracks, baseline);
  if (found.alignment) {
    const proposal = found.suggested || found.candidates[0];
    if (!found.alignment[proposal.id]?.reliable) throw Error("Could not match a unique source shape.");
  }
  console.log("Chimes → shuffle", found.seed, "·", found.count, "components → 9 finalists");
  for (const c of found.candidates) {
    console.log(
      "Track",
      c.at + 1,
      word(c.heard),
      "→",
      word(c.word),
      "· symbol",
      c.id + 1,
      "·",
      c.corrected === null ? "exact" : "repaired beat " + (c.corrected + 1),
      "· top left",
      c.x,
      c.y,
      "· size",
      c.w,
      c.h,
    );
  }
  if (found.suggested) {
    const c = found.suggested;
    console.log(
      "Low line",
      word(found.bass),
      "→ track",
      c.at + 1,
      "at",
      c.x,
      c.y,
      "before a reference is read",
    );
  }
  if (values.bare) {
    console.log(
      "Unverified. Every four-note word has a nearest symbol. At most one altered note is assumed.",
    );
  } else {
    const ref = await sharp(values.reference, { limitInputPixels: 4_000_000 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const accepted = checkPixels(
      data,
      info.width,
      reference(ref.data, ref.info.width, ref.info.height),
      found,
    );
    if (!accepted) throw Error("Vetoed. The reference check does not confirm a unique match.");
    console.log("Reference agrees with track", accepted.at + 1, "at", accepted.x, accepted.y);
  }
} catch (e) {
  console.error(
    e.code === "ENOENT" && e.path === "ffmpeg" ? "Install FFmpeg or use 16-bit PCM WAV." : e.message,
  );
  process.exitCode = 2;
}
