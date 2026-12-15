// This test uses the same visible marks a player downloads from the
// project. There is no ballot answer in the fixture, URL or filename.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright-core";
import sharp from "sharp";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { hearCut } from "../src/cut.mjs";
import { hearBeat } from "../src/beat.mjs";
import { readWav } from "../src/listen.mjs";
const original = await readFile("assets/cover.jpg");
const { seed, result } = JSON.parse(await readFile("example/receipt.json"));
const expected = result.word.map((v, i) => (i === 2 ? v : null));
const engine = process.env.DT_BROWSER || "chromium";
const module = (
  await build({
    entryPoints: ["web/receive.js"],
    format: "iife",
    globalName: "Reader",
    target: "es2022",
    bundle: true,
    write: false,
  })
).outputFiles[0].text;
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    process.env[engine.toUpperCase() + "_PATH"] ||
    (engine === "chromium" && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
const origin = "https://sleeve.test/";
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(/^https?:/, (r) => {
    const url = r.request().url(),
      path = url.slice(origin.length).split(/[?#]/)[0] || "index.html";
    if (
      !url.startsWith(origin) ||
      !["index.html", "puzzle.jpg", "assets/biti.webp", "assets/solid.webp"].includes(path)
    ) {
      errors.push(url);
      return r.abort();
    }
    return r.fulfill({ path });
  });
  await page.goto(origin + "?lang=en#mix");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "t.jpg", mimeType: "image/jpeg", buffer: original });
  await page.locator(".ct[data-phase=trio]").waitFor();
  const [out] = await Promise.all([page.waitForEvent("download"), page.locator("[data-do=ct-save]").tap()]);
  const { pcm, hz } = readWav(await readFile(await out.path()));
  await out.delete();
  assert.deepEqual(hearCut(pcm, hz), { word: expected, seed });
  assert.equal(hearBeat(pcm, hz), "10110010");
  await page.goto("about:blank");
  await page.addScriptTag({ content: module });
  const receive = async (bytes) =>
    page.evaluate(async (base) => {
      const file = new Blob([Uint8Array.from(atob(base), (x) => x.charCodeAt(0))]);
      try {
        const { printed, cut, rhythm } = await Reader.receive(file, { cuts: true });
        return { printed, cut, rhythm };
      } catch (e) {
        return { refused: e.message };
      }
    }, bytes.toString("base64"));
  let passed = 0,
    failures = [];
  for (let crop of [false, true]) {
    for (let width of [1200, 900, 750, 640, 600, 540]) {
      for (let q of [88, 69, 47]) {
        const prep = sharp(original);
        if (crop) prep.extract({ left: 0, top: 15, width: 1200, height: 600 });
        const raw = await prep.resize(width).jpeg({ quality: q }).toBuffer();
        const out = await receive(raw);
        if (out.refused || !out.printed || !out.cut || out.rhythm !== "10110010") {
          failures.push([crop, width, q, out.refused || "missing rhythm"]);
        } else {
          assert.deepEqual(out.cut, { seed, word: expected });
          passed++;
        }
      }
    }
  }
  const damaged = await sharp(original)
    .composite([
      {
        input: { create: { width: 290, height: 235, channels: 3, background: "#0c0c15" } },
        left: 110,
        top: 313,
      },
    ])
    .jpeg()
    .toBuffer();
  assert.ok((await receive(damaged)).refused);
  assert.ok((await receive(await readFile("puzzle.jpg"))).refused);
  assert.deepEqual(errors, []);
  console.log(
    engine,
    "· cover through Remix to WAV, blocked bad covers, JPEG transformations",
    passed,
    "of",
    passed + failures.length,
  );
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
