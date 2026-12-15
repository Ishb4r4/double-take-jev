// Synchronously paint frames for an original, decodable film. No network,
// Jev connection, microphone, stock video or external audio is used.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { readFile, writeFile, mkdir, rename, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { strict as assert } from "node:assert";
import { seconds, masterRate, inputRate, tracklist, soundtrack } from "./soundtrack.mjs";
import { loopSeconds } from "../src/music.mjs";
import { readScore } from "../src/print.mjs";
import { listen } from "../src/listen.mjs";
const [mode = "full", lang = "en", action = "sample", out = "media"] = process.argv.slice(2);
assert.ok(
  ["full", "pocket"].includes(mode) &&
    ["en", "pt"].includes(lang) &&
    ["sample", "render", "poster"].includes(action),
  "Choose [full|pocket] [en|pt] [sample|poster|render] [output directory]",
);
const html = await readFile("example/Double-Take.html", "utf8");
const { report, model, puzzle, fallback } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
assert.equal(report.input.puzzle, "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b");
assert.equal(report.mode, "jev");
const words = tracklist(report, mode);
const code = (
  await build({
    entryPoints: ["studio/vinyl.js"],
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
  })
).outputFiles[0].text;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader", "--force-color-profile=srgb"],
});
const title = (mode === "full" ? "Double-Take" : "Pocket") + "-" + lang.toUpperCase();
const fps = 30;
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  page.on("pageerror", (e) => console.error(e.message));
  await page.setContent(html.split("</head>")[0] + "</head><body></body></html>");
  await page.addScriptTag({ content: code });
  const gpu = await page.evaluate((data) => window.vinylSetup(data), {
    report,
    words,
    lang,
    mode,
    puzzle,
    fallback,
    model,
  });
  console.log(title, gpu ? "webgl" : "still fallback", words.length, "chapters");
  const frame = async (t, poster = false) =>
    Buffer.from(await page.evaluate(([t, p]) => window.vinylFrame(t, p), [t, poster]), "base64");
  if (mode === "full")
    await writeFile(
      join(out, lang === "en" ? "Hidden-Track.png" : "Faixa-Secreta.png"),
      await frame(0, true),
    );
  if (action === "sample") {
    for (let k = 0; k < words.length; k++) {
      const time = loopSeconds * k + (k === 0 ? 0.56 : k === 1 ? 3.43 : 3.42);
      await writeFile(join(out, mode + "-" + lang + "-" + k + ".jpg"), await frame(time));
    }
  }
  if (action === "render") {
    assert.ok(gpu, "Enable WebGL for the film");
    const destination = join(out, title + ".mp4"),
      temp = join(out, "." + title + ".partial.mp4");
    const movie = seconds(mode),
      steps = Math.ceil(movie * fps);
    const score = soundtrack(report, mode);
    const proc = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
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
        "-f",
        "f32le",
        "-ar",
        String(inputRate(mode)),
        "-ac",
        "2",
        "-i",
        "pipe:3",
        "-vf",
        "scale=out_color_matrix=bt709:in_range=full:out_range=limited,format=yuv420p",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:v",
        "libx264",
        "-threads",
        "3",
        "-crf",
        "16",
        "-maxrate",
        "3400k",
        "-bufsize",
        "5400k",
        "-preset",
        "fast",
        "-c:a",
        "aac",
        "-ar",
        String(masterRate),
        "-b:a",
        "176k",
        "-movflags",
        "+faststart",
        "-t",
        String(movie),
        temp,
      ],
      { stdio: ["pipe", "inherit", "inherit", "pipe"] },
    );
    const exited = once(proc, "close");
    let fail;
    for (const stream of [proc.stdin, proc.stdio[3]])
      stream.on("error", (e) => {
        fail = e;
      });
    try {
      proc.stdio[3].end(score);
      for (let i = 0; i < steps; i++) {
        if (fail) throw fail;
        const bytes = await frame(i / fps);
        if (!proc.stdin.write(bytes)) await once(proc.stdin, "drain");
        if (i % 150 === 0) console.log(title, i, "/", steps);
      }
      proc.stdin.end();
      assert.equal((await exited)[0], 0);
    } finally {
      if (proc.exitCode === null) proc.kill();
    }
    const pcm = execFileSync(
      "ffmpeg",
      ["-v", "error", "-i", temp, "-vn", "-ac", "1", "-ar", "24000", "-f", "f32le", "-"],
      { maxBuffer: 12 * 1024 ** 2 },
    );
    const reads = listen(new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4), 24000, true);
    assert.deepEqual(
      reads.map((r) => r.word),
      mode === "pocket" ? [words[2]] : words,
    );
    assert.ok(reads.every((r) => r.seed === report.seed));
    if (mode === "full") {
      const last = execFileSync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-ss",
          "37",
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
          "-",
        ],
        { maxBuffer: 4 * 1024 ** 2 },
      );
      const viaFrame = readScore(last, 540, 675);
      assert.deepEqual(
        viaFrame.map((v) => v.word),
        words,
      );
      assert.deepEqual(viaFrame[0].bass, report.reading.rows);
      assert.deepEqual(reads[0].bass, report.reading.rows);
      assert.ok(viaFrame.every((v) => v.seed === report.seed));
      console.log("The printed score in the last chapter matches the sound.");
    }
    const size = (await stat(temp)).size;
    assert.ok(size < 20 * 1024 ** 2, "Clip exceeds reader's file limit");
    await rename(temp, destination);
    console.log(destination, size, "bytes. Decoded", reads.length, "phrases from AAC.");
  }
} finally {
  await browser.close();
}
