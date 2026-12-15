// Adjudicate an audio file without importing the answer, original
// request, packaged result, Jev SDK, or any credential.
import { readFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { readWav, listen } from "../src/listen.mjs";
import { scan, locateTracks, checkPixels } from "../src/blind.mjs";
import { hearPerformance, isEncore } from "../src/short.mjs";
import { hearSuite, suiteSeconds } from "../src/suite.mjs";
import { hearBeat } from "../src/beat.mjs";
import { cutLineup } from "../src/duet.mjs";
import { locateCut } from "../src/trace.mjs";
import { reference } from "../src/optics.mjs";
import { labels } from "../src/code.mjs";
const word = (ns) => ns.map((n) => (n === null ? "–" : labels[n])).join("");
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    image: { type: "string", default: "puzzle.jpg" },
    reference: { type: "string" },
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
    throw Error(
      "Usage: npm run listen -- clip.wav [--image board.jpg] [--baseline puzzle.jpg] [--bare | --reference ref.png]",
    );
  const { pcm, hz } = await samples(positionals[0]);
  let cut, tracks, suite;
  if (Math.abs(pcm.length / hz - suiteSeconds) < 0.51) {
    suite = hearSuite(pcm, hz);
  } else
    try {
      cut = hearPerformance(pcm, hz);
    } catch (e) {
      if (isEncore(pcm, hz) || e.message === "Too few intact beats") throw e;
      // The older one-note and album format has a distinct audible pickup.
      tracks = listen(pcm, hz, true);
    }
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
    baseline = scan(base.data, base.info.width, base.info.height).icons;
    console.log("Matching the nine original shapes against another board.");
  }
  const board = scan(data, info.width, info.height, baseline);
  // All four suggestions are independently derived before the first
  // optional image check. A veto must never supply another scene's answer.
  const scenes = suite ?? [cut];
  const readings = scenes.map((item) => (item ? locateCut(board, item) : locateTracks(board, tracks)));
  let mark;
  for (const [i, reading] of readings.entries()) {
    if (suite) console.log("\nTake", i + 1, "of", suite.length);
    await report(reading, scenes[i]);
  }
  async function report(found, cut) {
    const proposal = found.suggested ?? (found.candidates.length === 1 ? found.candidates[0] : null);
    const photoOnly = !cut && !proposal;
    const abstain = suite ? "No pixel check for this take." : "Reference not read.";
    if (found.alignment && proposal && !found.alignment[proposal.id]?.reliable) {
      if (suite) return console.log("Uncertain location. No decision.", abstain);
      throw Error("Could not match a unique source shape.");
    }
    console.log("Chimes → shuffle", found.seed, "·", found.count, "components → 9 finalists");
    if (cut?.hard)
      console.log(
        "Hard mute ·",
        cut.word.filter((x) => x !== null).length * 8,
        "of 32 chimes, including parity",
      );
    if (cut?.parts) {
      console.log(
        "Duet · solo 1",
        word(cut.parts[0]),
        "· solo 2",
        word(cut.parts[1]),
        "· combined",
        word(cut.word),
      );
      if (cut.rhythm) console.log("Drum pattern", cut.rhythm, "· verified in both halves");
    } else if (cut && !cut.hard && !suite) {
      const pattern = hearBeat(pcm, hz);
      if (pattern) console.log("Drum pattern", pattern, "· optional, ignored by the solver");
    }
    if (cut) console.log("Cut Two", word(cut.word), "· exact candidates", found.candidates.length);
    const ballot = cut && found.candidates.length === 3;
    const options = ballot ? cutLineup(found.seed, cut.word, found.candidates) : found.candidates;
    for (const [position, c] of options.entries()) {
      if (cut) {
        const label = ballot ? labels[position] + " · Symbol" : "Symbol";
        if (found.alignment && !found.alignment[c.id]?.reliable) {
          console.log(label, c.id + 1, "· location uncertain");
          continue;
        }
        console.log(label, c.id + 1, "· top left", c.x, c.y, "· size", c.w, c.h);
        continue;
      }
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
    if (cut && !found.candidates.length) {
      const message = "Contradiction. No symbol fits all the notes. " + abstain;
      if (suite) return console.log(message);
      throw Error(message);
    }
    if (cut && proposal) console.log("One proposal at", proposal.x, proposal.y, "before the reference check");
    if (photoOnly) console.log("No reliable bass line. No audio proposal. Any check uses the photo alone.");
    if (found.bass && found.suggested) {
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
    if (cut && !proposal) {
      console.log("Ambiguous. No decision.", abstain);
    } else if (cut && (values.bare || !values.reference)) {
      console.log("Unverified. Use --reference ref.png to check this one crop.");
    } else if (values.bare) {
      console.log(
        "Unverified. Every four-note word has a nearest symbol. At most one altered note is assumed.",
      );
    } else {
      if (!mark) {
        const ref = await sharp(values.reference ?? "ref.png", { limitInputPixels: 4_000_000 })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        mark = reference(ref.data, ref.info.width, ref.info.height);
      }
      const accepted = checkPixels(data, info.width, mark, found);
      if (!accepted) {
        const message = "Vetoed. The reference check does not confirm a unique match.";
        if (suite) return console.log(message);
        throw Error(message);
      }
      if (cut) console.log("Reference agrees with symbol", accepted.id + 1, "at", accepted.x, accepted.y);
      else if (photoOnly) console.log("Photo only. Reference found a match at", accepted.x, accepted.y);
      else console.log("Reference agrees with track", accepted.at + 1, "at", accepted.x, accepted.y);
    }
  }
} catch (e) {
  console.error(
    e.code === "ENOENT" && e.path === "ffmpeg" ? "Install FFmpeg or use 16-bit PCM WAV." : e.message,
  );
  process.exitCode = 2;
}
