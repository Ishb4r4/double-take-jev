// Exercise the shipped MP4s without calling any external service. Verify
// each saved scene against the actual browser-decoded PCM, with the
// independent WAV decoder as a second reader.
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { readWav } from "../src/listen.mjs";
import { hearMosaic } from "../src/mosaic.mjs";
import { narrow } from "../src/cut.mjs";
import { loopSeconds, rate } from "../src/music.mjs";
import { replayPhrases } from "../src/duet.mjs";

const engine = process.env.DT_BROWSER ?? "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    engine === "chromium"
      ? process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined)
      : engine === "webkit"
        ? process.env.WEBKIT_PATH
        : undefined,
});
const { result, seed, candidates } = JSON.parse(await readFile("example/receipt.json"));
const words = replayPhrases(result.word);
const base = "https://screen.test/";
const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [430, 932],
  [568, 320],
  [667, 375],
  [768, 1024],
  [900, 720],
  [1410, 870],
];
const calls = [],
  issues = [];
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: engine !== "firefox",
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => issues.push(e.message));
  await page.route(/^https?:/, (r) => {
    const url = r.request().url().split(/[?#]/)[0],
      f = url.slice(base.length) || "index.html";
    if (
      !url.startsWith(base) ||
      ![
        "index.html",
        "puzzle.jpg",
        "assets/biti.webp",
        "assets/biti.gif",
        "assets/solid.webp",
        "assets/duet-pt.mp4",
        "assets/duet-en.mp4",
      ].includes(f)
    ) {
      issues.push(url);
      return r.abort();
    }
    if (f.endsWith(".mp4")) calls.push(f);
    return r.fulfill({ path: f });
  });
  const q = (sel) => page.locator(sel);
  const btn = (id) => q('[data-do="' + id + '"]');
  const act = (id) => btn(id).press("Enter");
  const tap = (id) => btn(id).tap();
  const ready = async () => {
    await q(".fm-key:enabled").first().waitFor();
    await q('[data-do="film-save"]:enabled').waitFor();
  };
  const step = async (i) => {
    await act("film-see" + i);
    await page.waitForFunction((i) => {
      const v = document.querySelector("video");
      return !v.seeking && !v.paused && v.currentTime > i * 4.32 + 0.09 && v.currentTime < i * 4.32 + 2.5;
    }, i);
    await act("th-toggle");
    await page.waitForFunction(() => document.querySelector("video").paused);
  };
  const save = async (id) => {
    const [file] = await Promise.all([page.waitForEvent("download"), act(id)]);
    const bytes = await readFile(await file.path());
    await file.delete();
    return readWav(bytes);
  };
  async function layout(lang, stage) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const report = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const sel = (s) => document.querySelector(s);
        const room = sel(".fm-wide"),
          old = ["header", "footer"].map((s) => sel("#app > " + s));
        const controls = [...room.querySelectorAll("button,input")].filter(
          (b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden",
        );
        const blocks = controls.filter((el) => {
          const r = el.getBoundingClientRect(),
            hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return (
            r.left < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.top < -0.5 ||
            r.bottom > innerHeight + 0.5 ||
            !el.contains(hit) ||
            el.scrollWidth > el.clientWidth + 2
          );
        });
        return {
          old: old.filter((el) => !el.inert || getComputedStyle(el).visibility !== "hidden").length,
          bad: blocks.map((b) => b.dataset.do || b.outerHTML.slice(0, 20)),
          x: room.scrollWidth - room.clientWidth,
          y: room.scrollHeight - room.clientHeight,
        };
      });
      assert.ok(
        !report.old && report.x <= 1 && report.y <= 1 && !report.bad.length,
        JSON.stringify({ width, height, lang, stage, ...report }),
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
  for (const lang of ["pt", "en"]) {
    await page.goto(base + "?lang=" + lang + "#film");
    await ready();
    await btn("film-expand").waitFor();
    assert.equal(await q(".th-primary:visible").count(), 0);
    const origin = await save("film-save");
    await tap("film-pad1");
    await q(".fm-edit").waitFor();
    await tap("film-expand");
    await q(".fm-wide").waitFor();
    assert.equal(await q("video").evaluate((v) => v.controls), false);
    await layout(lang, "film");
    await act("th-audio");
    assert.equal(await q("video").evaluate((v) => v.muted), false);
    for (const i of [0, 1, 2]) {
      await step(i);
      await act("th-pull");
      await q(".th-result .sg-map").waitFor();
      const { pcm, hz } = await save("th-wav");
      assert.equal(hz, rate);
      assert.equal(pcm.length, Math.round(loopSeconds * hz));
      // WAV 1 must be identical to the editor master, which cinema.mjs
      // independently shows differs from the synthesized performance.
      if (i === 0) assert.deepEqual(pcm, origin.pcm);
      const heard = hearMosaic(pcm, hz);
      assert.deepEqual(heard, { word: words[i], seed });
      const [id] = narrow(seed, heard.word);
      const actual = await q(".th-result .sg-patch").evaluate((el) => [+el.dataset.x, +el.dataset.y]);
      assert.deepEqual(actual, [candidates[id].x, candidates[id].y]);
      assert.equal(await q(".th-result").getAttribute("data-verdict"), "");
      await act("th-toggle");
      assert.equal(await btn("th-toggle").getAttribute("aria-pressed"), "true");
      await act("th-toggle");
      await act("th-pull");
      await q('.th-result[data-verdict="' + (i === 2 ? "no" : "yes") + '"]').waitFor();
      if (i === 2) await layout(lang, "veto");
      await act("th-pull");
      assert.ok(await q(".th-result").isHidden());
    }
    await page.keyboard.press("Escape");
    await q(".fm-wide").waitFor({ state: "detached" });
    assert.equal(await q("video").evaluate((v) => v.controls), true);
    assert.ok(await q(".fm-edit").isVisible());
    assert.equal(await btn("film-pad1").getAttribute("aria-pressed"), "true");
    await tap("film-expand");
    await step(3);
    await tap("th-pull");
    await q(".ct-options").waitFor();
    assert.ok(page.url().endsWith("#cut-124"));
    assert.equal(await q("[inert]").count(), 0);
    assert.equal(await q("body").evaluate((b) => b.style.overflow), "");
    console.log(
      lang,
      "· 3 chapter WAVs, 2 matches, 1 veto, 9 viewports, return to edits and one-note handoff passed",
    );
  }
  assert.deepEqual(calls, ["assets/duet-pt.mp4", "assets/duet-en.mp4"]);
  // Both the record itself and the letter underneath are live. Confirm
  // choices from the printed positions, not from the buttons' labels.
  for (const [lang, wide, i] of [
    ["pt", false, 0],
    ["en", true, 1],
    ["pt", true, 2],
    ["en", false, 2],
  ]) {
    await page.goto(base + "?lang=" + lang + "#film");
    await ready();
    await btn("film-see3").waitFor();
    assert.equal(await q(".fm-pick:visible").count(), 0);
    if (wide) await tap("film-expand");
    await tap("film-see3");
    await q(".fm-pick:visible").first().waitFor();
    assert.equal(await q(".fm-pick:visible").count(), 3);
    if (lang === "en" && !wide) await page.keyboard.press("c");
    else {
      const bounds = await q("video").boundingBox();
      await page.touchscreen.tap(
        bounds.x + (bounds.width * (207 + i * 333)) / 1080,
        bounds.y + (bounds.height * (wide ? 732 : 599)) / 1350,
      );
    }
    await q('.ct[data-phase="' + (i === 2 ? "duet" : "miss") + '"]').waitFor();
    assert.ok(page.url().endsWith("#cut-124"));
    assert.equal(await q("[inert]").count(), 0);
    assert.equal(await q("body").evaluate((b) => b.style.overflow), "");
    const text = await q(".ct-sub").textContent();
    assert.ok(text.includes("ABC"[i]));
    if (i === 2) assert.match(text, /(nota|note) A/);
    else {
      await tap("ct-retry");
      await q(".ct-options button").first().waitFor();
      assert.equal(await q(".ct-options button").nth(i).isDisabled(), true);
    }
  }
  console.log("In-film votes · touch on disc and letter, keyboard, two retries, both languages.");
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
