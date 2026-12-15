// Local album, ordinary touch and key events, browser audio clock.
// DT_REAL=1 takes the full 39s to play the second half of every record.
// This fixture uses no microphone, external site, model or OS clipboard.
import { chromium, firefox, webkit } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { hiddenAlbum } from "../src/records.mjs";
import { pass, chart, unpass } from "../src/stage.mjs";
import { readGuest } from "../src/guest.mjs";
import { readScore } from "../src/print.mjs";
import { listen, readWav } from "../src/listen.mjs";
import sharp from "sharp";
const lang = process.env.DT_LANG === "en" ? "en" : "pt";
const name = process.env.DT_BROWSER || "chromium";
const real = !!process.env.DT_REAL,
  shots = process.env.QA_SHOTS;
const r = JSON.parse(await readFile("example/receipt.json"));
const album = hiddenAlbum(r, r.seed ^ 9),
  set = chart(r, album);
const checks = [],
  problems = [],
  errors = [];
const b = await { chromium, firefox, webkit }[name].launch({
  executablePath:
    name === "webkit"
      ? process.env.WEBKIT_PATH
      : name === "chromium"
        ? process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined)
        : undefined,
});
const origin = "https://ishb4r4.github.io/double-take-jev/";
const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [375, 667],
  [412, 732],
  [430, 932],
  [540, 720],
  [700, 950],
  [768, 1024],
  [820, 880],
  [870, 640],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [568, 320],
  [667, 375],
  [844, 390],
  [932, 430],
];
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: real ? "no-preference" : "reduce",
  });
  p.setDefaultTimeout(9700);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(String(e).slice(0, 140));
  });
  const files = {
    "": "text/html",
    "puzzle.jpg": "image/jpeg",
    "assets/biti.webp": "image/webp",
    "assets/biti.gif": "image/gif",
    "assets/solid.webp": "image/webp",
    "assets/plates.bin": "application/octet-stream",
  };
  await p.route(/^https?:/, (route) => {
    const url = route.request().url(),
      path = url.slice(origin.length).split(/[?#]/)[0];
    if (!url.startsWith(origin) || !Object.hasOwn(files, path)) {
      errors.push("unexpected request " + path.slice(0, 64));
      return route.abort();
    }
    return route.fulfill({ path: path || "index.html", contentType: files[path] });
  });
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (value) => (window.copied = value) },
    }),
  );
  const page = (key) =>
    p
      .locator('[data-show="' + key + '"]')
      .first()
      .waitFor({ state: "visible" });
  const button = (id) => p.locator('[data-do="' + id + '"]').first(),
    tap = (id) => button(id).tap();
  const see = (sel) => p.locator(sel).first().waitFor({ state: "visible" });
  const save = async (id) => {
    const [d] = await Promise.all([p.waitForEvent("download"), tap(id)]);
    return readFile(await d.path());
  };
  const upload = async (data, mimeType = "image/png") =>
    p.locator("input[type=file]").setInputFiles({ name: "copy", mimeType, buffer: data });
  const go = async (id = "show") => {
    await p.goto(origin + "?lang=" + lang + "#" + id);
    await see("main section");
    await p.evaluate(() => document.fonts.ready);
  };
  const pose = async (label) => {
    if (shots) {
      await p.evaluate(() =>
        Promise.all(Array.from(document.querySelectorAll("main img"), (m) => m.decode().catch(() => {}))),
      );
      await p.screenshot({
        path: resolve(shots, "show-" + name + "-" + lang + "-" + label + ".jpg"),
        fullPage: true,
        quality: 90,
      });
    }
    if (!process.env.DT_LAYOUT || label === "running-live") return;
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      const { overflow, scroll } = await p.evaluate(() => {
        const root = document.documentElement;
        const overflow = [];
        if (root.scrollWidth > innerWidth + 1) overflow.push("body");
        for (const el of document.querySelectorAll(
          "main button, main h2, .sh-stats, .sh-tag, .sh-aux, .sh-meta, .sh-actions, .sh-strip",
        )) {
          const rect = el.getBoundingClientRect();
          if (!rect.width) continue;
          if (rect.left < -0.6 || rect.right > innerWidth + 0.6 || el.scrollWidth > el.clientWidth + 3)
            overflow.push(el.dataset.do || el.className || el.nodeName);
        }
        return { overflow, scroll: root.scrollHeight - innerHeight };
      });
      checks.push([label, width, height, scroll]);
      if (overflow.length) problems.push([label, width, height, overflow]);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  const run = async () => {
    await go("show");
    await tap("sh-play");
    await page("concert");
    for (let i = 0; i < 9; i++) {
      await p.waitForFunction(
        (i) => document.querySelector('[data-beat="now"][data-record="' + (i + 1) + '"]'),
        i,
        { polling: "raf" },
      );
      await p.waitForTimeout(135);
      if (i % 3 === 1) await p.keyboard.press("Space");
      else if (i % 3 === 0) await tap("sh-tap");
      else await p.locator(".sh-track").tap();
      await see('[data-beat="win"][data-record="' + (i + 1) + '"]');
      console.log("live", i + 1, await p.locator(".sh-meta").textContent());
      if (i === 2) await pose("running-live");
    }
    await page("final");
    assert.equal(await p.locator(".sh-final h2").textContent(), "9/9");
    await pose("live-final");
    await tap("sh-challenge");
    await page("challenge");
    await pose("live-pass");
    const photo = await save("sh-card");
    await tap("sh-copy");
    const url = await p.evaluate(() => window.copied.split("\n").at(-1));
    const expected = unpass(r, new URL(url).hash.slice(1));
    assert.equal(expected.mode, "play");
    assert.ok(expected.ghost.every((x) => x > 0));
    await checkPNG(photo, expected);
    console.log("Live show scored", expected.ghost.join(""));
  };
  const checkPNG = async (photo, expected) => {
    if (shots)
      await writeFile(resolve(shots, "show-card-" + expected.mode + "-" + name + "-" + lang + ".png"), photo);
    for (const [w, q] of [
      [1080, 100],
      [790, 83],
      [540, 66],
      [360, 58],
      [280, 56],
      [240, 52],
    ]) {
      const data = w === 1080 ? photo : await sharp(photo).resize(w).jpeg({ quality: q }).toBuffer();
      const pixels = await sharp(data).resize(540, 675).ensureAlpha().raw().toBuffer();
      const tracks = readScore(pixels, 540, 675);
      assert.deepEqual(readGuest(r, { pixels, tracks, card: true }), expected, w + " px · Q " + q);
    }
    const small = await sharp(photo).resize(360).jpeg({ quality: 55 }).toBuffer();
    await go("mix");
    await upload(small, "image/jpeg");
    await page("ready");
    assert.deepEqual(unpass(r, new URL(p.url()).hash.slice(1)), expected);
    assert.ok(await p.locator(".sh-rival").isVisible());
    await pose("invite");
  };
  if (real) await run();
  else {
    await go();
    await page("ready");
    await pose("ready");
    await tap("sh-play");
    await page("concert");
    await pose("playing");
    await tap("sh-pause");
    await page("paused");
    await pose("paused");
    await tap("sh-resume");
    await page("concert");
    await tap("lang");
    await page("paused");
    await tap("lang");
    await page("paused");
    await tap("sh-back");
    await page("ready");
    await tap("sh-listen");
    await page("concert");
    // The PCM export and the audio device become ready independently.
    // Observe both before opening the download. A rejected audio startup
    // must fail explicitly instead of timing out on a detached button.
    await p.waitForFunction(() => {
      const stage = document.querySelector("[data-show]");
      return (
        stage &&
        (stage.dataset.show !== "concert" ||
          (stage.dataset.audio === "running" && stage.querySelector("[data-do=sh-save]:enabled")))
      );
    });
    assert.equal(
      await p.locator("[data-show]").getAttribute("data-audio"),
      "running",
      "Just listen requires a working Web Audio output. Check the browser's audio device.",
    );
    assert.equal(await button("sh-save").isEnabled(), true);
    await pose("listen");
    const { pcm, hz } = readWav(await save("sh-save"));
    const listened = listen(pcm, hz, true);
    assert.deepEqual(
      listened.map((t) => t.word),
      album,
    );
    assert.deepEqual(listened[0].bass, r.reading.rows);
    await tap("sound");
    await page("paused");
    await tap("sh-back");
    await tap("sh-calm");
    await page("calm");
    await pose("calm");
    const grades = [1, 0, 1, 1, 0, 1, 1, 1, 1];
    for (let i = 0; i < 9; i++) {
      const j = (set[i].slip + (grades[i] ? 0 : 1)) % 4;
      if (i % 2 === 0) await p.keyboard.press(String(j + 1));
      else await tap("sh-pick" + j);
      await see("[data-do=sh-next]");
      if (i === 0) await pose("calm-hit");
      if (i === 4) {
        await tap("lang");
        await tap("lang");
        await pose("calm-miss");
      }
      await tap("sh-next");
    }
    await page("final");
    assert.equal(await p.locator(".sh-final h2").textContent(), "7/9");
    await pose("final");
    await tap("proof");
    await see(".session-word");
    assert.match(await p.locator(".session-word").textContent(), /A A C A/);
    await tap("close");
    await tap("sh-challenge");
    await page("challenge");
    await pose("pass");
    const png = await save("sh-card");
    if (shots) await writeFile(resolve(shots, "show-card-calm-" + name + "-" + lang + ".png"), png);
    await tap("sh-copy");
    const slug = pass(album, grades, "calm");
    assert.ok((await p.evaluate(() => window.copied)).endsWith(origin + "#" + slug));
    await tap("sh-enter");
    await page("enter");
    await pose("enter");
    const input = p.locator(".sh-code");
    await input.fill(slug.slice(0, -1));
    await p.keyboard.press("Enter");
    assert.ok(await p.locator(".sh-tip").textContent());
    await input.fill("🎶 " + origin + "#" + slug);
    await tap("sh-submit");
    await page("ready");
    assert.match(await p.locator(".sh-rival").textContent(), /700/);
    await go("show");
    await tap("sh-enter");
    await upload(png);
    await p.waitForFunction(
      () =>
        document.querySelector(".sh-rival") ||
        document.querySelector(".sh-tip")?.innerText?.match(/whole|inteiro/),
    );
    if (!(await p.locator(".sh-rival").count()))
      console.log("Image import error", png.length, await p.locator(".sh-tip").innerText());
    await page("ready");
    assert.match(await p.locator(".sh-rival").textContent(), /700/);
    await checkPNG(png, { album, ghost: grades, mode: "calm" });
    await tap("sh-calm");
    await page("calm");
    for (let i = 0; i < 9; i++) {
      await p.keyboard.press(String(set[i].slip + 1));
      await tap("sh-next");
    }
    await page("final");
    assert.equal(await p.locator(".sh-final h2").textContent(), "9/9");
    await pose("rival");
    await tap("sh-again");
    await page("calm");
    await tap("sh-back");
    await tap("sh-dig");
    await see(".dg");
    await tap("disc6");
    await tap("dig-check");
    await tap("dig-stage");
    await page("ready");
    await go(slug.slice(0, -1));
    await see(".intro [role=alert]");
    console.log(
      name,
      lang,
      "stage, keyboard, touch, listen, pause, WAV, challenge card, URL and rematch passed",
    );
  }
  const scrolls = checks.filter((t) => t[3] > 3);
  console.log(
    checks.length,
    "layouts,",
    scrolls.length,
    "need vertical scroll.",
    problems.length,
    "horizontal issues",
  );
  if (scrolls.length) console.log("scrolls", JSON.stringify(scrolls));
  if (problems.length) console.log(JSON.stringify(problems));
  assert.deepEqual(problems, []);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
