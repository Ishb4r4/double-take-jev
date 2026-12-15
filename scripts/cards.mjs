// The actual game must read back the paper score it just exported, even
// after resizing, transcoding to JPEG, or losing every filename and tag.
import { chromium, firefox, webkit } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { hiddenAlbum, unpack } from "../src/records.mjs";
import { readScore } from "../src/print.mjs";
import { listen, readWav } from "../src/listen.mjs";
import sharp from "sharp";
const rep = JSON.parse(await readFile("example/receipt.json"));
const album = hiddenAlbum(rep, rep.seed ^ 9);
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const pages = { "/": "example/Double-Take.html", "/listen": "example/Receiver.html" };
const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  if (!Object.hasOwn(pages, path)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(await readFile(pages[path]));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port;
const photos = [],
  errors = [];
let tested = 0;
try {
  const p = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(11500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    if (
      r
        .request()
        .url()
        .startsWith(root + "/")
    )
      return r.continue();
    errors.push("external request");
    return r.abort();
  });
  const sel = (s) => p.locator(s).first(),
    see = (s) => sel(s).waitFor({ state: "visible" });
  const tap = (id) => sel('[data-do="' + id + '"]').tap();
  const save = async (fn) => {
    const [handle] = await Promise.all([p.waitForEvent("download"), fn()]);
    return readFile(await handle.path());
  };
  const upload = (buffer, mimeType = "image/png", name = "test.png") =>
    sel("input[type=file]").setInputFiles({ buffer, name, mimeType });
  const route = () => unpack(rep, new URL(p.url()).hash.slice(1));
  const check = async (source, expected) => {
    const { data, info } = await source
      .resize(540, 675, { fit: "fill" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const decoded = readScore(data, info.width, info.height);
    assert.equal(decoded[0].seed, rep.seed);
    assert.deepEqual(decoded[0].bass, rep.reading.rows);
    assert.deepEqual(
      decoded.map((v) => v.word),
      expected,
    );
    tested++;
  };
  const validate = async (bytes, expected, first) => {
    await check(sharp(bytes), expected);
    const { width, height, pages } = await sharp(bytes, { animated: true }).metadata();
    assert.equal(width, pages ? 576 : 1080);
    assert.equal(height, pages ? 720 * 48 : 1350);
    if (pages) {
      assert.equal(pages, 48);
      for (let i = 1; i < pages; i += first ? 1 : 9) await check(sharp(bytes, { page: i }), expected);
    }
    for (const w of first ? [1080, 720, 576, 432, 360, 288, 240] : [480, 320])
      for (const quality of first ? [98, 80, 55] : [81]) {
        const reduced = await sharp(bytes).resize(w).jpeg({ quality }).toBuffer();
        await check(sharp(reduced), expected);
      }
  };
  const checkLayout = async () => {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [760, 981],
      [1024, 768],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height });
      assert.deepEqual(
        await p.evaluate(() =>
          [...document.querySelectorAll("dialog .sl-panel, dialog button,dialog a,dialog article")]
            .filter(
              (e) =>
                e.clientWidth > 0 &&
                (e.scrollWidth > e.clientWidth + 2 ||
                  e.getBoundingClientRect().x < -0.4 ||
                  e.getBoundingClientRect().right > innerWidth + 0.4),
            )
            .map((e) => e.className),
        ),
        [],
        "width " + width,
      );
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  for (const lang of ["en", "pt"]) {
    await p.goto(root + "/?lang=" + lang + "#dig");
    await see(".dg-disc");
    await p.evaluate(() => document.fonts.ready);
    await tap("dig-link");
    await see("dialog[open]");
    await checkLayout();
    const card = await save(() => tap("sl-png"));
    const wave = await save(() => tap("sl-wav"));
    const { pcm, hz } = readWav(wave);
    assert.deepEqual(
      listen(pcm, hz, true).map((x) => x.word),
      album,
    );
    await tap("sl-gif");
    await see("a[download]");
    await checkLayout();
    const moving = await save(() => sel("a[download]").tap());
    assert.ok(moving.length < 5 * 1024 * 1024);
    if (process.env.DT_CARD_OUT) {
      await writeFile(
        resolve(process.env.DT_CARD_OUT, lang === "en" ? "Hidden-Track.png" : "Faixa-Secreta.png"),
        card,
      );
      await writeFile(
        resolve(process.env.DT_CARD_OUT, lang === "en" ? "Hidden-Track.gif" : "Faixa-Secreta.gif"),
        moving,
      );
    }
    await tap("close");
    await validate(card, album, true);
    await validate(moving, album, true);
    console.log(lang, "PNG and 48 GIF frames. Bytes", card.length, moving.length);
    photos.push([card, "image/png", "another.png"], [moving, "image/gif", "album.gif"]);
    await p.goto(root + "/?lang=" + lang + "#mix");
    await see(".mx-key");
    for (const args of [
      [card, "image/png", "image.png"],
      [moving, "image/gif", "image.gif"],
    ]) {
      await upload(...args);
      await see(".dg-disc");
      assert.deepEqual(route(), album);
      assert.match(await sel(".dg-copy").textContent(), /9/);
      await tap("disc6");
      await tap("dig-check");
      await see(".dg-win");
      await tap("dig-more");
      await see(".dg-disc");
      const other = route();
      await tap("dig-link");
      const extra = await save(() => tap("sl-png"));
      await validate(extra, other, false);
      await tap("close");
      await p.goto(root + "/?lang=" + lang + "#mix");
      await see(".mx-key");
      await upload(extra);
      await see(".dg-disc");
      assert.deepEqual(route(), other);
      await p.goto(root + "/?lang=" + lang + "#mix");
      await see(".mx-key");
    }
  }
  if (process.env.DT_VIDEO_CARD) {
    const moved = execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "gif",
        "-i",
        "pipe:0",
        "-an",
        "-vf",
        "scale=432:540,format=yuv420p",
        "-c:v",
        "libx264",
        "-crf",
        "26",
        "-f",
        "mp4",
        "-movflags",
        "frag_keyframe+empty_moov",
        "pipe:1",
      ],
      { input: photos[1][0], maxBuffer: 6 * 1024 ** 2 },
    );
    if (process.env.QA_SHOTS) await writeFile(resolve(process.env.QA_SHOTS, "score-silent.mp4"), moved);
    photos.push([moved, "video/mp4", "silent.mp4"]);
  }
  await p.goto(root + "/listen?lang=en");
  await see("h1");
  for (const file of photos) {
    console.log("Reading", file[2]);
    await upload(...file);
    await see(".crop");
    assert.equal(await p.locator(".crop").count(), 9);
    assert.equal(await sel(".crop.active").textContent(), "07");
    await tap("crop6");
    await tap("play");
    await tap("verify");
    await see(".locator.ok");
    assert.equal(await sel(".crop.good").textContent(), "07");
    await tap("clear");
  }
  await upload(
    await sharp({ create: { width: 540, height: 675, channels: 3, background: "#101010" } })
      .png()
      .toBuffer(),
  );
  await p.waitForFunction(() => document.querySelector(".message").textContent.includes("Couldn"));
  assert.equal(await p.locator(".crop").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    tested,
    "picture tests passed. 2 languages, 6 sizes, new hands, game and standalone reader, invalid input" +
      (process.env.DT_VIDEO_CARD ? ", mute MP4." : "."),
  );
} finally {
  server.close();
  await browser.close();
}
