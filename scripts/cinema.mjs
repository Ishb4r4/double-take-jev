// Play the actual shipped files, edit the first take in the UI, download
// the WAV and verify all samples and proposals outside of the browser.
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { readWav } from "../src/listen.mjs";
import { hearMosaic, mosaicPCM } from "../src/mosaic.mjs";
import { loopSeconds, pickup, beat, rate, waveFile } from "../src/music.mjs";
import { narrow } from "../src/cut.mjs";
const { seed, result, location } = JSON.parse(await readFile("example/receipt.json"));
const local = readWav(waveFile(mosaicPCM(result.word, seed))).pcm;
const engine = process.env.DT_BROWSER ?? "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    engine === "chromium"
      ? process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined)
      : engine === "webkit"
        ? process.env.WEBKIT_PATH
        : undefined,
});
const base = "https://cinema.test/";
const issues = [],
  movies = [];
const advance = (i) => Math.round((pickup + beat * i) * rate);
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: process.env.AUTO ? "no-preference" : "reduce",
  });
  page.setDefaultTimeout(11000);
  page.on("pageerror", (e) => issues.push(e.message));
  let fail = false,
    delayed;
  await page.route(/^https?:/, async (r) => {
    const url = r.request().url().split(/[?#]/)[0],
      f = url.slice(base.length) || "index.html";
    if (
      !url.startsWith(base) ||
      ![
        "index.html",
        "assets/biti.webp",
        "assets/biti.gif",
        "assets/solid.webp",
        "puzzle.jpg",
        "assets/duet-en.mp4",
        "assets/duet-pt.mp4",
        "example/Double-Take.html",
      ].includes(f)
    ) {
      issues.push(url);
      return r.abort();
    }
    if (f.endsWith(".mp4")) {
      movies.push(f);
      if (delayed) await delayed;
      if (fail) return r.fulfill({ status: 503, body: "" });
    }
    return r.fulfill({ path: f });
  });
  const btn = (id) => page.locator('[data-do="film-' + id + '"]');
  const click = (id) => btn(id).press("Enter");
  const wait = (id) => btn(id).waitFor();
  const ready = async () => {
    await page.locator(".fm-key:enabled").first().waitFor();
    await page.locator('[data-do="film-save"]:enabled').waitFor();
  };
  const save = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), click("save")]);
    const { pcm, hz } = readWav(await readFile(await file.path()));
    await file.delete();
    assert.equal(hz, rate);
    assert.equal(pcm.length, Math.round(loopSeconds * rate));
    return pcm;
  };
  const source = () => page.locator(".fm-source").innerText();
  for (const lang of ["en", "pt"]) {
    const short = lang === "en";
    await page.goto(base + "?lang=" + lang + "#cut-124");
    await page.locator(".ct-options").waitFor();
    assert.equal(movies.length, short ? 0 : 1, "The editor must be opt-in");
    await page.locator('[data-do="film"]').tap();
    await ready();
    assert.match(await source(), /film/i);
    assert.equal(movies.at(-1), "assets/duet-" + lang + ".mp4");
    await page.locator(".fm-timeline:visible").waitFor();
    await page.locator(".fm-screen video:visible").waitFor();
    if (process.env.AUTO) {
      await page.waitForFunction(() => {
        const v = document.querySelector("video");
        return !v.paused && v.currentTime > 0.12;
      });
    } else assert.equal(await page.locator("video").evaluate((v) => v.paused), true);
    for (let i = 0; i < 4; i++) {
      await click("see" + i);
      await page.waitForFunction(
        (i) => {
          const v = document.querySelector("video"),
            elapsed = v.currentTime - i * 4.32;
          return v.readyState >= 2 && !v.seeking && !v.paused && elapsed > 0.1 && elapsed < 2.5;
        },
        i,
        { timeout: 4500, polling: 33 },
      );
    }
    const original = await save();
    assert.deepEqual(hearMosaic(original, rate), { word: result.word, seed });
    assert.ok(
      original.some((v, i) => v !== local[i]),
      "Expected actual AAC, not synthesis",
    );
    for (const pair of [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ]) {
      for (const k of pair) await page.keyboard.press(String(k + 1));
      await wait("verify");
      const pcm = await save();
      // Independently silence those exact windows in a copy of the master.
      const expected = original.slice();
      for (const i of pair) for (const r of [0, 4]) expected.fill(0, advance(i + r), advance(i + r + 1));
      assert.ok(
        pcm.every((v, i) => v === expected[i]),
        "Any surviving sample must be unchanged",
      );
      const heard = hearMosaic(pcm, rate);
      assert.equal(heard.seed, seed);
      assert.deepEqual(
        heard.word,
        result.word.map((n, i) => (pair.includes(i) ? null : n)),
      );
      assert.deepEqual(narrow(heard.seed, heard.word), [result.id]);
      const pos = await page.locator(".fm .sg-patch").evaluate((el) => [+el.dataset.x, +el.dataset.y]);
      assert.deepEqual(pos, [location.x, location.y]);
      await click("verify");
      await page.locator('.fm-still[data-check="yes"]').waitFor();
      await click("third");
      await wait("twins");
      assert.equal(await page.locator(".fm-still .sg-patch").count(), 0);
      assert.equal(await page.locator(".fm-still:visible .fm-nine canvas").count(), 9);
      assert.equal(
        await page
          .locator(".fm-edit-notes i")
          .evaluateAll((els) => els.filter((v) => v.textContent !== "–").length),
        1,
      );
      await click("reset");
    }
    await click("vote");
    await page.locator(".ct-options").waitFor();
    assert.equal(await page.locator(".ct-options button").count(), 3);
    assert.ok(page.url().endsWith("#cut-124"));
    await page.locator('[data-do="ct-choose' + result.id + '"]').tap();
    await page.locator('.ct[data-phase="duet"]').waitFor();
    await page.locator('[data-do="mix"]').tap();
    await page.waitForURL(/#mix$/);
    await page.goBack();
    await page.locator('.ct[data-phase="duet"]').waitFor();
    console.log(
      lang,
      "· movie decoded, 6 sample-exact pairs confirmed, the third mute stopped the reader, handoff and Back passed.",
    );
  }
  // Block the network deterministically. Queue edits with touch and keyboard,
  // then prove that the latest mask was applied to the actual shipped AAC.
  for (const missing of [false, true]) {
    fail = missing;
    let release;
    delayed = new Promise((r) => (release = r));
    try {
      await page.goto(base + "?lang=en&delay=" + Number(missing) + "#film", {
        waitUntil: "domcontentloaded",
      });
      await page.locator(".fm-key:enabled").first().waitFor();
      await btn("pad0").tap();
      assert.equal(await btn("pad0").getAttribute("aria-pressed"), "true");
      await click("reset");
      assert.equal(await btn("pad0").getAttribute("aria-pressed"), "false");
      await page.keyboard.press("2");
      await btn("pad3").tap();
      assert.equal(await page.locator('.fm-key[aria-pressed="true"]').count(), 2);
      assert.equal(await btn("play").isDisabled(), true);
      assert.equal(await btn("save").isDisabled(), true);
      assert.equal(await btn("verify").count(), 0);
      assert.equal(await page.locator(".fm .sg-patch").count(), 0);
      assert.match(await source(), /reading mp4/i);
    } finally {
      release();
      delayed = null;
    }
    await ready();
    await wait("verify");
    assert.match(await source(), missing ? /local/i : /film/i);
    assert.equal(await page.locator("video").evaluate((v) => v.paused), true);
    const edited = await save();
    await click("reset");
    const expected = await save();
    assert.equal(
      expected.some((v, i) => v !== local[i]),
      !missing,
    );
    for (const i of [1, 3]) for (const r of [0, 4]) expected.fill(0, advance(i + r), advance(i + r + 1));
    assert.ok(
      edited.every((v, i) => v === expected[i]),
      "Queued cuts must respect every retained sample",
    );
    assert.deepEqual(hearMosaic(edited, rate), { word: [result.word[0], null, result.word[2], null], seed });
    console.log(
      missing ? "Delayed 503" : "Delayed film",
      "· editing before audio, gated export, exact samples.",
    );
  }
  for (const [path, missing] of [
    ["example/Double-Take.html", false],
    ["", true],
  ]) {
    fail = missing;
    const seen = movies.length;
    await page.goto(base + path + "?lang=en#film");
    await ready();
    assert.equal(movies.length, seen + Number(missing));
    assert.match(await source(), /local/i);
    const pcm = await save();
    assert.ok(pcm.every((v, i) => v === local[i]));
    await click("pad0");
    await click("pad3");
    await wait("verify");
    await click("verify");
    await page.locator('.fm-still[data-check="yes"]').waitFor();
    console.log(missing ? "Unavailable MP4" : "Portable HTML", "· labelled local source, same verified cut.");
  }
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
