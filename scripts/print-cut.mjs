// node scripts/print-cut.mjs • offline Canvas → JPEG/H.264 → bare RGBA.
// Exercise the real painter without a receipt, account, microphone or network.
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium, firefox, webkit } from "playwright-core";
import { build } from "esbuild";
import sharp from "sharp";
import { readCutScore } from "../src/print-cut.mjs";

const bundle = (
  await build({
    entryPoints: ["src/print-cut.mjs"],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "CutScore",
    target: "es2022",
  })
).outputFiles[0].text;
const ff = (args, input) =>
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-nostdin", "-threads", "1", "-protocol_whitelist", "pipe", ...args, "pipe:1"],
    { input, maxBuffer: 64 * 1024 ** 2 },
  );
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const stats = { canvas: 0, jpeg: 0, resized: 0, h264: 0 };
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => r.abort());
  await page.addScriptTag({ content: bundle });
  const sizes = [320, 480, 540, 720];
  const seeds = [0, 1, 0x80000000, 0xffffffff, 0x8d2afef1];
  for (const [i, seed] of seeds.entries()) {
    const group = [];
    let rail;
    for (let mask = 0; mask < 16; mask++) {
      const word = Array.from({ length: 4 }, (_, k) => (mask & (1 << k) ? null : (i + k) % 3));
      const sample = { word, seed };
      const result = await page.evaluate(({ word, seed }) => {
        const c = document.createElement("canvas");
        c.width = 1080;
        c.height = 1350;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.fillStyle = "#09080c";
        g.fillRect(0, 0, c.width, c.height);
        CutScore.drawCutKeys(g, word);
        CutScore.drawBars(g, word, seed);
        const pixels = g.getImageData(0, 0, c.width, c.height);
        return {
          read: CutScore.readCutScore(pixels.data, pixels.width, pixels.height),
          png: c.toDataURL().split(",")[1],
        };
      }, sample);
      assert.deepEqual(result.read, sample);
      stats.canvas++;
      const png = Buffer.from(result.png, "base64");
      group.push({ sample, png });
      const base = sharp(png);
      const strip = await base
        .clone()
        .extract({ left: 64, top: 1090, width: 952, height: 130 })
        .raw()
        .toBuffer();
      if (!rail) rail = strip;
      else assert.ok(rail.equals(strip), "Changing notes must never change the shuffle strip");
      for (const width of sizes) {
        const reduced = await base.clone().resize(width).png().toBuffer();
        for (const quality of [40, 55, 75, 95]) {
          const jpeg = await sharp(reduced).jpeg({ quality, chromaSubsampling: "4:2:0" }).toBuffer();
          const { data, info } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          assert.deepEqual(readCutScore(data, info.width, info.height), sample);
          stats.jpeg++;
          if (width !== 540 && quality === 40) {
            const normal = await sharp(jpeg).resize(540, 675).ensureAlpha().raw().toBuffer();
            assert.deepEqual(readCutScore(normal, 540, 675), sample);
            stats.resized++;
          }
        }
      }
    }
    // Every mask is a separate frame. H.264 4:2:0 requires even height
    // (676 at 540 wide). The browser reader normalizes each frame to 675.
    for (const [width, height, crf] of [
      [320, 400, 32],
      [480, 600, 30],
      [540, 676, 28],
      [720, 900, 26],
    ]) {
      const video = ff(
        [
          "-f",
          "image2pipe",
          "-r",
          "15",
          "-vcodec",
          "png",
          "-i",
          "pipe:0",
          "-vf",
          "scale=" + width + ":" + height + ",format=yuv420p",
          "-c:v",
          "libx264",
          "-threads",
          "2",
          "-preset",
          "veryfast",
          "-crf",
          String(crf),
          "-f",
          "h264",
        ],
        Buffer.concat(group.map((v) => v.png)),
      );
      const raw = ff(
        ["-f", "h264", "-i", "pipe:0", "-vf", "scale=540:675,format=rgba", "-f", "rawvideo"],
        video,
      );
      const size = 540 * 675 * 4;
      assert.equal(raw.length, group.length * size);
      group.forEach(({ sample }, j) => {
        assert.deepEqual(readCutScore(raw.subarray(j * size, (j + 1) * size), 540, 675), sample);
        stats.h264++;
      });
    }
    console.log("Seed", seed, "· 16 masks · identical rails · JPEG 40–95 and H.264 4:2:0 passed");
  }
  console.log("Cut score round trips", stats);
} finally {
  await browser.close();
}
