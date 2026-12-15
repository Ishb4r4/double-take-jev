// Automated lab for the standalone receiver. Optional CLI argument is the
// path of the final video to audition using the browser's native demuxer.
import { chromium, firefox, webkit } from "playwright-core";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { strict as assert } from "node:assert";
import { compose, waveFile } from "../src/music.mjs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const report = JSON.parse(await readFile("example/receipt.json"));
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const html = await readFile("example/Receiver.html");
const script = html.toString().match(/<script>([\s\S]*?)<\/script>/)[1];
for (const hint of [
  "receipt.json",
  "1176",
  "AABA",
  "2368404664",
  "evidence.json",
  "request.json",
  "api.typesafe.ai",
])
  assert.ok(!script.includes(hint), "Unexpected answer in code: " + hint);
const hits = [],
  errors = [];
const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  hits.push(path);
  if (path === "/") return res.writeHead(200, { "Content-Type": "text/html" }).end(html);
  if (path === "/Hidden-Tracks.wav")
    return res
      .writeHead(200, { "Content-Type": "audio/wav" })
      .end(await readFile("example/Hidden-Tracks.wav"));
  if (path === "/One-Wrong-Note.wav")
    return res
      .writeHead(200, { "Content-Type": "audio/wav" })
      .end(await readFile("example/One-Wrong-Note.wav"));
  res.writeHead(404).end();
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port + "/";
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(5500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    if (r.request().url().startsWith(root)) return r.continue();
    errors.push("remote");
    return r.abort();
  });
  const see = (sel) => p.locator(sel).first().waitFor({ state: "visible" });
  const tap = (id) => p.locator('[data-do="' + id + '"]').tap();
  const text = (sel) => p.locator(sel).first().textContent();
  const upload = (file) => p.locator("input[type=file]").setInputFiles(file);
  const shot = async (name) => {
    if (process.env.QA_SHOTS)
      await p.screenshot({ path: resolve(process.env.QA_SHOTS, name + ".png"), fullPage: true });
  };
  await p.goto(root + "?lang=en");
  await see("h1");
  await p.evaluate(() => document.fonts.ready);
  await shot("cold");
  await tap("demo");
  await see(".crop");
  assert.equal(await p.locator(".crop").count(), 1);
  assert.match(await text(".readout"), /AACA → AABA/);
  assert.match(await text(".loc"), /1176.*599.*21.*30/);
  assert.equal(await p.locator(".locator.ok").count(), 0);
  await tap("play");
  await tap("verify");
  await see(".locator.ok");
  await shot("exact");
  await tap("lang");
  assert.match(await text("h1"), /confirmado/);
  await tap("clear");
  await upload({
    name: "different.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(waveFile(compose([1, 1, 1, 1], report.seed))),
  });
  await see(".crop");
  assert.doesNotMatch(await text(".loc"), /1176/);
  await tap("verify");
  await see(".locator.bad");
  await tap("clear");
  await upload("example/Hidden-Tracks.wav");
  await see(".crop");
  await shot("album");
  assert.equal(await p.locator(".crop").count(), 9);
  assert.equal(await text(".crop.active"), "07");
  assert.match(await text(".loc"), /1176.*599/);
  assert.equal(await p.locator(".locator.ok").count(), 0);
  await tap("crop5");
  await tap("verify");
  await see(".locator.ok");
  assert.match(await text(".loc"), /1176.*599/);
  assert.equal(await text(".crop.good"), "07");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [900, 600],
    [1024, 768],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    assert.equal(await p.evaluate(() => document.body.scrollWidth - innerWidth), 0, width + " width");
  }
  await shot("desktop");
  for (let shift = 0; shift < 4; shift++) {
    const position = await text(".loc");
    await tap("move-photo");
    await p.waitForFunction((old) => document.querySelector(".loc").textContent !== old, position);
    await see(".locator.ok");
    assert.equal(await text(".crop.good"), "07");
  }
  await shot("moved");
  await tap("restore-photo");
  assert.match(await text(".loc"), /1176.*599/);
  await tap("swap-bass");
  await see(".locator.bad");
  await shot("counter");
  const selected = new Set();
  for (let i = 0; i < 9; i++) {
    await tap("low" + i);
    await see(`#app[aria-busy="false"] [data-do="low${i}"][aria-pressed="true"]:enabled`);
    await see(i === report.result.id ? ".locator.ok" : ".locator.bad");
    selected.add(await text(".crop.active"));
  }
  assert.equal(selected.size, 9);
  await tap("restore-bass");
  await see(".locator.ok");
  assert.equal(await text(".crop.good"), "07");
  await tap("clear");
  await tap("listen-album");
  await see(".crop");
  assert.equal(await text(".crop.active"), "07");
  await tap("verify");
  await tap("clear");
  await upload({
    name: "blank.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(waveFile(new Float32Array(120000))),
  });
  await p.waitForFunction(() => document.querySelector(".message").textContent.includes("WAV inteiro"));
  assert.equal(await p.locator(".crop").count(), 0);
  if (process.argv[2]) {
    await upload(process.argv[2]);
    await see(".crop");
    if ((await p.locator(".crop").count()) === 9) assert.equal(await text(".crop.active"), "07");
    await tap("verify");
    await see(".locator.ok");
    assert.match(await text(".loc"), /1176.*599/);
    console.log("Validated movie soundtrack");
  }
  assert.ok(
    hits.every((x) => ["/", "/One-Wrong-Note.wav", "/Hidden-Tracks.wav", "/favicon.ico"].includes(x)),
  );
  if (["webkit", "firefox"].includes(process.env.DT_BROWSER)) {
    await p.context().setOffline(true);
    await p.goto(pathToFileURL(resolve("example/Receiver.html")).href + "?lang=en");
    await see("h1");
    assert.equal(await p.locator(".demo").count(), 0);
    await upload("example/One-Wrong-Note.wav");
    await see(".crop");
    await tap("verify");
    await see(".locator.ok");
    assert.match(await text(".loc"), /1176.*599/);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Independent receiver checked. No answer, packet, or hidden request. Demo, alternate candidate, nine tracks, bad audio and 7 sizes passed.",
  );
} finally {
  server.close();
  await browser.close();
}
