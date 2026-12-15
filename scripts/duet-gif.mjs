// node scripts/duet-gif.mjs [output-directory]
// Test the actual browser renderer offline. Optional output writes the
// English and Portuguese trio as an invitation, with and without drums.
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium, firefox, webkit } from "playwright-core";
import sharp from "sharp";
import { narrow } from "../src/cut.mjs";
import { readCutScore } from "../src/print-cut.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { bits, cutLineup, beatSuffix } from "../src/duet.mjs";
import { loopSeconds } from "../src/music.mjs";

const out = process.argv[2];
if (out) await mkdir(out, { recursive: true });
const html = await readFile("example/Double-Take.html", "utf8");
const { report, puzzle, coach } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
const bundle = (
  await build({
    stdin: {
      contents: 'export {duetGIF} from "./web/duet-gif.js";export {receive} from "./web/receive.js";',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "Card",
    target: "es2022",
  })
).outputFiles[0].text;
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const name = browser.browserType().name();
let frames = 0;
async function check(bytes, expected) {
  const metadata = await sharp(bytes, { animated: true }).metadata();
  const { width, pageHeight: height, pages, delay, loop } = metadata;
  assert.equal(metadata.format, "gif");
  assert.deepEqual([width, height, pages], [576, 720, 72]);
  assert.equal(loop, 0);
  assert.ok(bytes.length <= 5_000_000 && pages > 1);
  assert.equal(delay.length, pages);
  assert.ok(delay.every((t) => t === 60));
  assert.equal(
    delay.reduce((a, b) => a + b),
    1000 * loopSeconds,
  );
  for (let page = 0; page < pages; page += 12) {
    const count = Math.min(12, pages - page);
    const pixels = await sharp(bytes, { page, pages: count }).ensureAlpha().raw().toBuffer();
    const stride = width * height * 4;
    assert.equal(pixels.length, stride * count);
    for (let i = 0; i < count; i++) {
      const data = pixels.subarray(stride * i, stride * (i + 1));
      const { seed, word } = readCutScore(data, width, height);
      assert.deepEqual(
        { seed, word, rhythm: readBeat(data, width, height) },
        expected,
        "frame " + (page + i),
      );
      frames++;
    }
  }
  return { width, height, pages };
}

try {
  const page = await browser.newPage();
  await page.route(/^https?:/, (r) => r.abort());
  await page.setContent(html.split("</head>")[0] + "</head><body></body></html>");
  await page.addScriptTag({ content: bundle });
  await page.evaluate(
    async ({ puzzle, coach }) => {
      const image = async (src) => {
        const i = new Image();
        i.src = src;
        await i.decode();
        return i;
      };
      const [photo, biti] = await Promise.all([image(puzzle), image(coach)]);
      await Promise.all(["730 100px Tight", "500 48px Plex"].map((f) => document.fonts.load(f)));
      window.make = async (data, cancel = false) => {
        const events = [],
          start = performance.now();
        const gif = await Card.duetGIF(
          { ...data, photo, biti },
          (n) => events.push(n),
          () => cancel && events.at(-1) >= 10,
        );
        if (cancel) return gif === null && events.at(-1) < 100;
        const elapsed = Math.round(performance.now() - start);
        if (gif.type !== "image/gif") throw Error("Not GIF");
        const { cut, printed, rhythm } = await Card.receive(gif, { cuts: true });
        if (!printed) throw Error("Real Remix reader did not recognize GIF");
        const file = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result.split(",")[1]);
          r.onerror = () => reject(r.error);
          r.readAsDataURL(gif);
        });
        return { events, elapsed, file, score: { seed: cut.seed, word: cut.word, rhythm } };
      };
    },
    { puzzle, coach },
  );
  const cases = [
    ["en", 2, null, "Duet-EN"],
    ["pt", 2, null, "Duet-PT"],
    ["en", 2, "10110010", "Duet-EN-beat"],
    ["pt", 2, "10110010", "Duet-PT-beat"],
    ["en", 0, "00000000"],
    ["pt", 1, "11111111"],
    ["en", 3, "01010101"],
    ["pt", -1, null],
  ];
  for (const [language, keep, rhythm, title] of cases) {
    const word = report.result.word.map((n, i) => (i === keep ? n : null));
    const { seed } = report;
    const candidates = narrow(seed, word).map((id) => ({ id, ...report.candidates[id] }));
    const data = { seed, word, rhythm, live: report.mode === "jev", pt: language === "pt", candidates };
    if (frames === 0) assert.equal(await page.evaluate((d) => window.make(d, true), data), true);
    const { events, elapsed, file, score } = await page.evaluate((d) => window.make(d), data);
    assert.deepEqual(score, { seed, word, rhythm });
    assert.equal(events[0], 0);
    assert.equal(events.at(-1), 100);
    assert.ok(events.every((v, i) => !i || v > events[i - 1]));
    const bytes = Buffer.from(file, "base64");
    const size = await check(bytes, score);
    if (title && out) await writeFile(join(out, title + ".gif"), bytes);
    console.log(
      JSON.stringify({
        name,
        language,
        route: "#cut-" + bits(word) + beatSuffix(rhythm),
        rhythm,
        order: cutLineup(seed, word, candidates).map((v) => v.id),
        ...size,
        bytes: bytes.length,
        ms: elapsed,
      }),
    );
  }
  console.log(name, frames, "GIF frames read, invitations reopened in Remix, cancellation passed.");
} finally {
  await browser.close();
}
