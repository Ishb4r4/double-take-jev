// Start with the shipped movie. The test oracle may read the saved deck.
// The modal only sees a decoded frame, PCM and the 12 archived strips.
// A control swaps two records at the frame capture boundary. The selected
// record must follow the pixels. Removing the pixels must stop the proof.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { chromium, firefox, webkit } from "playwright-core";

const report = JSON.parse(await readFile("example/receipt.json"));
const keys = report.deck.rounds.map((rows) =>
  rows.flatMap((row, line) => row.map((id, col) => ({ id, col, label: "ABC"[line] }))),
);
const engine = process.env.DT_BROWSER || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    process.env[engine.toUpperCase() + "_PATH"] ||
    (engine === "chromium" && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
const site = "https://solo.test/";
const permitted = new Set([
  "index.html",
  "assets/duet-en.mp4",
  "assets/duet-pt.mp4",
  "assets/plates.bin",
  "puzzle.jpg",
  "assets/biti.webp",
  "assets/biti.gif",
  "assets/solid.webp",
]);
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  let unavailable = false;
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:/, (route) => {
    const url = route.request().url().split(/[?#]/)[0],
      path = url.slice(site.length) || "index.html";
    if (!url.startsWith(site) || !permitted.has(path)) {
      errors.push(url);
      return route.abort();
    }
    if (path === "assets/plates.bin" && unavailable) return route.fulfill({ status: 503, body: "" });
    return route.fulfill({ path });
  });
  const open = () => page.locator('[data-do="film-solo"]').tap();
  const close = async () => {
    await page.locator("dialog[open] .solo .close").tap();
    await page.locator("dialog[open] .solo").waitFor({ state: "detached" });
  };
  const grid = page.locator(".so-grid button");
  const selected = () =>
    grid.evaluateAll((items) => items.findIndex((b) => b.getAttribute("aria-pressed") === "true"));
  const expected = report.result.id;
  const word = report.reading.rows.map((n) => "ABC"[n]).join("");
  for (const lang of ["en", "pt"]) {
    unavailable = lang === "pt";
    await page.goto(site + "?lang=" + lang + "#film");
    await open();
    if (unavailable) {
      await page.locator(".so-retry").waitFor();
      assert.equal(await grid.count(), 0);
      unavailable = false;
      await page.locator(".so-retry").tap();
    }
    await grid.first().waitFor();
    assert.equal(await grid.count(), 9);
    assert.equal(await selected(), expected);
    const used = new Set();
    for (let i = 0; i < 9; i++) {
      await grid.nth(i).tap();
      assert.equal(await selected(), i);
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll(".so-lines img")).every(
          (img) => img.complete && img.naturalWidth === 840,
        ),
      );
      const actual = await page.evaluate(() => ({
        rows: [...document.querySelectorAll(".so-lines>div")].map((row) => ({
          label: row.firstElementChild.textContent,
          col: Number(row.lastElementChild.style.getPropertyValue("--c")),
          png: row.querySelector("img").src.split(",")[1],
        })),
        tracks: [...document.querySelectorAll(".so-tracks button>span")].map((el) => el.textContent),
        same: document.querySelectorAll(".so-lines .so-same").length,
      }));
      assert.equal(actual.rows.length, 4);
      const expectedWord = keys.map((round) => round.find((v) => v.id === i).label).join("");
      assert.deepEqual(actual.tracks, [word, expectedWord]);
      assert.equal(actual.same, i === expected ? 4 : 1);
      actual.rows.forEach(({ label, col, png }, j) => {
        const name = "r" + (j + 1) + label;
        assert.deepEqual(
          keys[j].find((v) => v.id === i),
          { id: i, col, label },
        );
        assert.equal(
          createHash("sha256").update(Buffer.from(png, "base64")).digest("hex"),
          report.assets[name],
        );
        used.add(name + ":" + col);
      });
    }
    assert.equal(used.size, 36);
    for (const [width, height] of [
      [320, 568],
      [360, 720],
      [390, 844],
      [430, 932],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      const layout = await page
        .locator(".dialog-content.solo")
        .evaluate((el) => [
          el.scrollWidth <= el.clientWidth + 1,
          [...el.querySelectorAll(".so-grid button")].every(
            (b) => b.getBoundingClientRect().width >= 44 && b.getBoundingClientRect().height >= 44,
          ),
        ]);
      assert.deepEqual(layout, [true, true], lang + " " + width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await grid.nth((expected + 1) % 9).tap();
    await page.locator(".so-tracks button").last().tap();
    await page.locator(".so-tracks i.so-live").first().waitFor();
    await close();
    console.log(lang, "· 9 records, 36 PNG tile checks, five widths, playback lights, close");
  }
  // Controlled change to the captured frame, not the receipt, soundtrack
  // or data from the game. No external fixtures or extra media downloads.
  const other = (expected + 1) % 9;
  await page.evaluate(
    ([left, right]) => {
      window.capture = "swap";
      const p = CanvasRenderingContext2D.prototype;
      const draw = p.drawImage;
      p.drawImage = function (image, ...args) {
        const result = draw.call(this, image, ...args);
        if (image instanceof HTMLVideoElement && this.canvas.width === 1080 && this.canvas.height === 1350) {
          if (window.capture === "blank") this.fillRect(0, 0, 1080, 1350);
          else if (window.capture === "swap") {
            const position = (i) => [200 + 258 * (i % 3), 279 + 165 * Math.floor(i / 3)];
            const a = this.getImageData(...position(left), 164, 164);
            const b = this.getImageData(...position(right), 164, 164);
            this.putImageData(a, ...position(right));
            this.putImageData(b, ...position(left));
          }
        }
        return result;
      };
    },
    [expected, other],
  );
  await open();
  await grid.first().waitFor();
  assert.equal(await selected(), other);
  await close();
  await page.evaluate(() => (window.capture = "blank"));
  await open();
  await page.locator(".so-retry").waitFor();
  assert.equal(await grid.count(), 0);
  await close();
  // Keep the original frame and editor master. Play back the decoded
  // audio in reverse at the point of a second, independent read.
  await page.evaluate(() => {
    window.capture = null;
    const p = (window.OfflineAudioContext || window.webkitOfflineAudioContext).prototype;
    const decode = p.decodeAudioData;
    p.decodeAudioData = async function (...args) {
      const audio = await decode.call(this, ...args);
      for (let i = 0; i < audio.numberOfChannels; i++) audio.getChannelData(i).reverse();
      window.reversed = true;
      return audio;
    };
  });
  await open();
  await page.locator(".so-retry").waitFor();
  assert.equal(await page.evaluate(() => window.reversed), true);
  assert.equal(await grid.count(), 0);
  await close();
  assert.deepEqual(errors, []);
  console.log(engine, "· archive retry, swapped pixels tracked, blank frame and reversed audio refused");
} finally {
  await browser.close();
}
