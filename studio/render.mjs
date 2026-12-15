import { chromium } from "playwright-core";
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { score } from "./score.mjs";

const [mode = "hunt", base = "example", out = "media", action = "sample", lang = "en"] =
  process.argv.slice(2);
const fps = 30,
  length = mode === "hunt" ? 27.5 : 30;
if (!["play", "hunt"].includes(mode)) throw Error("Choose play or hunt");
const html = await readFile(join(base, "Double-Take.html"), "utf8");
const data = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
data.lang = lang;
if (
  mode === "play" &&
  data.report.input.puzzle !== "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b"
)
  throw Error("Use the original JPEG for the audience game");
await mkdir(out, { recursive: true });
const code = (
  await build({
    entryPoints: ["studio/frames.js"],
    write: false,
    bundle: true,
    format: "iife",
    target: "es2022",
  })
).outputFiles[0].text;
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--enable-unsafe-swiftshader", "--force-color-profile=srgb"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (err) => console.error(err.message));
  await page.setContent(html.split("</head>")[0] + "</head><body></body></html>");
  await page.addScriptTag({ content: code });
  await page.evaluate((data) => window.initStudio(data), data);
  const frame = async (time) =>
    Buffer.from(await page.evaluate(([mode, t]) => window.frameAt(mode, t), [mode, time]), "base64");
  if (action === "sample") {
    const list =
      mode === "hunt" ? [1.5, 5.4, 9, 12.8, 18.68, 19.8, 23.69, 26.4] : [2, 7, 11, 15, 19, 23, 27.6];
    for (const [k, t] of list.entries()) await writeFile(join(out, mode + "-" + k + ".jpg"), await frame(t));
  } else {
    const name = join(out, mode === "hunt" ? "Double-Take-" + data.report.mode : "One-Lie-Allowed");
    const track = score(length, mode);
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
        "48000",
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
        "-preset",
        "fast",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        name + (lang === "pt" ? "-PT" : "") + ".mp4",
      ],
      { stdio: ["pipe", "inherit", "inherit", "pipe"] },
    );
    proc.stdio[3].end(track);
    const close = once(proc, "close");
    for (let i = 0; i < length * fps; i++) {
      const bytes = await frame(i / fps);
      if (!proc.stdin.write(bytes)) await once(proc.stdin, "drain");
      if (i % 150 === 0) console.log(mode, i / fps, "seconds rendered");
    }
    proc.stdin.end();
    if ((await close)[0]) throw Error("FFmpeg failed");
    console.log(name + (lang === "pt" ? "-PT" : "") + ".mp4");
  }
} finally {
  await browser.close();
}
