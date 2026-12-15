// From the original run to a four-take musical challenge. Every filmed
// decision has to agree with a separate read of the actual sound first.
// Only the last, unresolved take is also printed as a playable card.
import { strict as assert } from "node:assert";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir, stat, rename } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { loadSource, targetPNG } from "../src/vision.mjs";
import { receiver } from "../src/trace.mjs";
import { filmMix } from "../src/film.mjs";
import { loopSeconds, rate, waveFile } from "../src/music.mjs";
import { replayPhrases } from "../src/duet.mjs";
import { hearSuite, suiteSeconds } from "../src/suite.mjs";
import { readCutScore } from "../src/print-cut.mjs";

const [lang = "en", action = "sample", out = "media"] = process.argv.slice(2);
assert.ok(
  ["en", "pt"].includes(lang) && ["sample", "render", "poster"].includes(action),
  "Choose [en|pt] [sample|render|poster] [output directory]",
);
const html = await readFile("example/Double-Take.html", "utf8");
const { report, puzzle, coach } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
const source = await loadSource();
const { data: rgba, info } = await sharp("ref.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = source.input;
assert.deepEqual(source.input, report.input);
assert.equal(report.mode, "jev");
assert.deepEqual(report.result.word, report.reading.rows);
assert.equal(report.result.corrected, null);
assert.equal(report.count, source.icons.length);
const words = replayPhrases(report.reading.rows);
const shots = filmMix(report.reading.rows, report.seed);
const master = new Float32Array(Math.round(suiteSeconds * rate));
const read = receiver();
assert.equal(read({ image: { red: source.red, width, height } }), report.count);
const views = shots.map((shot, i) => {
  master.set(shot, Math.round(i * loopSeconds * rate));
  const result = read({ wav: waveFile(shot) });
  assert.deepEqual(result.word, words[i]);
  assert.equal(result.seed, report.seed);
  const pass = result.suggested ? read({ mark: { rgba, width: info.width, height: info.height } }) : null;
  return { ...result, pass };
});
assert.deepEqual(
  views.map((v) => v.pass),
  [true, true, false, null],
);
assert.equal(views[0].suggested.id, report.result.id);
assert.equal(views[1].suggested.id, report.result.id);
assert.equal(views[3].candidates.length, 3);

// Captions describe audible rather than just visual changes.
const pt = lang === "pt";
const text = pt
  ? [
      "[Sinos e quatro escolhas do Jev]\nA, A, B, A.",
      "[Corto até a bateria nos tempos 2 e 4]\nA, pausa, B, pausa.",
      "[Troco a primeira nota]\nB, pausa, B, pausa.",
      "[A banda volta com só uma nota guia]\nQual é o logo? A, B ou C?",
    ]
  : [
      "[Chimes and four notes from Jev’s picks]\nA, A, B, A.",
      "[Beats two and four go silent]\nA, rest, B, rest.",
      "[I change the first note]\nB, rest, B, rest.",
      "[The band returns with one lead note]\nWhich is the logo? A, B or C?",
    ];
const stamp = (i) => "00:00:" + (i * loopSeconds).toFixed(3).replace(".", ",").padStart(6, "0");
const srt = text.map((s, i) => `${i + 1}\n${stamp(i)} --> ${stamp(i + 1)}\n${s}\n`).join("\n");

const name = join(out, "Duet-" + lang.toUpperCase());
const fps = 25,
  steps = Math.round(fps * suiteSeconds);
assert.equal(steps, 432);
await mkdir(out, { recursive: true });
const code = (
  await build({
    entryPoints: ["studio/duet-film.js"],
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
  })
).outputFiles[0].text;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--force-color-profile=srgb"],
});

function checkScore(bitmap, w, h) {
  const { word, seed } = readCutScore(bitmap, w, h);
  assert.equal(seed, report.seed);
  assert.deepEqual(word, words[3]);
}
function decode(...args) {
  return execFileSync("ffmpeg", ["-v", "error", ...args, "-"], { maxBuffer: 12 * 1024 ** 2 });
}
async function encode(frame) {
  const file = name + ".mp4",
    temp = name + ".partial.mp4";
  const child = spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-vcodec",
      "mjpeg",
      "-i",
      "pipe:0",
      "-i",
      name + ".wav",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-preset",
      "medium",
      "-crf",
      "17",
      "-vf",
      "scale=out_color_matrix=bt709:in_range=full:out_range=limited,format=yuv420p",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-maxrate",
      "4000k",
      "-bufsize",
      "6300k",
      "-g",
      "54",
      "-keyint_min",
      "27",
      "-sc_threshold",
      "0",
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "-t",
      String(suiteSeconds),
      temp,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  let problem;
  child.stdin.on("error", (e) => {
    problem = e;
  });
  const closing = once(child, "close");
  try {
    for (let i = 0; i < steps; i++) {
      if (problem) throw problem;
      const bytes = await frame(i / fps);
      if (!child.stdin.write(bytes)) await once(child.stdin, "drain");
      if (i % 108 === 0) console.log("Filming take", 1 + i / 108);
    }
    child.stdin.end();
    assert.equal((await closing)[0], 0);
  } finally {
    if (child.exitCode === null) child.kill();
  }
  const raw = decode("-i", temp, "-vn", "-ac", "1", "-ar", String(rate), "-f", "f32le");
  const result = hearSuite(new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), rate);
  assert.deepEqual(
    result.map((v) => v.word),
    words,
  );
  assert.ok(result.every((v) => v.seed === report.seed));
  for (const t of [13, 15, 16.38, 17.2]) {
    const pixels = decode(
      "-ss",
      String(t),
      "-i",
      temp,
      "-an",
      "-frames:v",
      "1",
      "-vf",
      "scale=540:675",
      "-pix_fmt",
      "rgba",
      "-f",
      "rawvideo",
    );
    checkScore(pixels, 540, 675);
  }
  assert.ok((await stat(temp)).size < 20 * 1024 ** 2, "Must fit the receiver");
  await rename(temp, file);
  console.log(file, steps, "frames. All four takes and the printed finale decoded.");
}

try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.route(/^https?:/, (r) => r.abort());
  await page.setContent(html.split("</head>")[0] + "</head><body></body></html>");
  await page.addScriptTag({ content: code });
  const intro = "data:image/png;base64," + (await targetPNG(source.ref, 380)).toString("base64");
  await page.evaluate((data) => window.duetSetup(data), {
    pt,
    views,
    coach,
    puzzle,
    intro,
    count: source.icons.length,
    shortlist: source.icons.slice(0, 9),
  });
  const frame = async (t, poster = false) =>
    Buffer.from(await page.evaluate(([t, p]) => window.duetFrame(t, p), [t, poster]), "base64");
  const png = await frame(3 * loopSeconds, true);
  checkScore(await sharp(png).ensureAlpha().raw().toBuffer(), 1080, 1350);
  await writeFile(name + ".png", png);
  await writeFile(name + ".wav", waveFile(master));
  await writeFile(name + ".srt", srt);
  if (action === "sample") {
    for (const t of [0, 1.38, 3.6, 4.58, 5.3, 7.9, 8.85, 10.2, 12.45, 13.22, 16.6]) {
      await writeFile(name + "-" + Math.round(100 * t) + ".jpg", await frame(t));
    }
    console.log("Sampled", name);
  }
  if (action === "render") await encode(frame);
} finally {
  await browser.close();
}
