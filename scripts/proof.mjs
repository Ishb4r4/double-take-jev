// Browser regression for the map, the two loupes and the code controls.
// All responses are served from disk. The archive and the photo stay intact.
import { chromium, firefox, webkit } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { loadSource } from "../src/vision.mjs";
import { localEvidence, receipt } from "../src/run.mjs";

const browserName = process.env.DT_BROWSER || "chromium";
assert.ok(
  ["chromium", "firefox", "webkit"].includes(browserName),
  "Expected DT_BROWSER=chromium, firefox or webkit",
);
const path =
  process.env[browserName.toUpperCase() + "_PATH"] ||
  (browserName === "chromium" && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [430, 932],
  [540, 720],
  [568, 320],
  [667, 375],
  [700, 950],
  [701, 640],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1280, 720],
  [1440, 900],
];
const source = await loadSource();
const local = receipt(source, 501, "local", localEvidence(source, 501), {});
// Substitute a second verified deal in memory. This fixture uses the same
// source image and dashboard, with no changes to the checked-in receipt.
const hosted = await readFile("index.html", "utf8");
const localHtml = hosted.replace(
  /(<script type="application\/json" id="packet">)([^<]+)(<\/script>)/,
  (_, start, text, end) =>
    start + JSON.stringify({ ...JSON.parse(text), report: local }).replaceAll("<", "\\u003c") + end,
);
assert.notEqual(localHtml, hosted);
const origin = "https://proof.test";
const files = new Map([
  ["/", "index.html"],
  ["/offline", "example/Double-Take.html"],
  ["/puzzle.jpg", "puzzle.jpg"],
  ["/assets/biti.webp", "assets/biti.webp"],
  ["/assets/biti.gif", "assets/biti.gif"],
  ["/assets/solid.webp", "assets/solid.webp"],
]);
const errors = [];
const browser = await { chromium, firefox, webkit }[browserName].launch({ executablePath: path });
try {
  const page = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/^https?:/, (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || !files.has(url.pathname)) {
      errors.push("Unexpected request " + url.pathname);
      return route.abort();
    }
    if (url.pathname === "/" && url.searchParams.get("local") === "1")
      return route.fulfill({ body: localHtml, contentType: "text/html" });
    return route.fulfill({
      path: files.get(url.pathname),
      ...(url.pathname === "/" || url.pathname === "/offline" ? { contentType: "text/html" } : {}),
    });
  });
  const at = (s) => page.locator(".proof " + s);
  const button = (id) => at(`[data-do="${id}"]`);
  const entry = async () => (await at(".bits button").allTextContents()).join("");
  const example = JSON.parse(await readFile("example/receipt.json", "utf8"));
  let words = 0,
    layouts = 0;
  for (const lang of ["pt", "en"]) {
    for (const run of ["hosted", "offline", "local"]) {
      const report = run === "local" ? local : example;
      const key = run === "offline" ? "/offline" : "/";
      await page.setViewportSize(lang === "pt" ? { width: 390, height: 844 } : { width: 1280, height: 720 });
      await page.goto(`${origin}${key}?lang=${lang}&local=${Number(run === "local")}#proof`);
      await at(".pf-ready").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const expected = report.result.word.map((i) => "ABC"[i]).join("");
      const changes = (code) => [...code].filter((v, i) => v !== expected[i]).length;
      assert.equal(await at(".pf-saved b").textContent(), report.mode === "jev" ? "Jev" : "Local");
      assert.equal(await button("trial2").textContent(), lang === "pt" ? "2 trocas" : "2 changes");
      assert.equal(await at('[href*="Receiver.html"]').count(), Number(run !== "offline"));
      await button("trial1").focus();
      await page.keyboard.press("Enter");
      assert.equal(changes(await entry()), 1);
      assert.equal(await at(".verdict.failed").count(), 0);
      await button("trial2").tap();
      assert.equal(changes(await entry()), 2);
      assert.equal(await at(".verdict.failed").count(), 1);
      if (report.seed === 2368404664 && expected === "AABA") {
        assert.equal(await entry(), "CACA");
        assert.equal(await at(".pf-picked .pf-coords").textContent(), "X 1403 · Y 620");
        assert.equal(await at(".pf-saved .pf-coords").textContent(), "X 1176 · Y 599");
        assert.match(await at(".verdict").textContent(), /233 px/);
      }
      if (run === "hosted") {
        const [file] = await Promise.all([page.waitForEvent("download"), button("json").click()]);
        assert.deepEqual(
          JSON.parse(await readFile(await file.path(), "utf8")),
          example,
          "A trial mutated the receipt",
        );
      }
      await at(".pf-lens").tap();
      assert.ok(await at(".pf-pair").isVisible());
      await at(".pf-lens").tap();
      await button("reset-word").click();
      assert.equal(await entry(), report.reading.rows.map((i) => "ABC"[i]).join(""));
      assert.equal(await at(".verdict.failed").count(), 0);
      const result = await page.evaluate(checkWords, report);
      assert.deepEqual(result, { accepted: 9, rejected: 72, seen: 9 });
      words += result.accepted + result.rejected;
      if (run !== "hosted") continue;
      await button("trial2").click();
      await at("summary").click();
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const problems = await page.evaluate(checkLayout);
        assert.deepEqual(problems, [], `${lang} ${width}x${height} · ${problems.join(", ")}`);
        layouts++;
      }
    }
  }
  // Simulate an interrupted decode only inside the proof panel, then
  // exercise the real retry, including the normal-motion code path.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!document.querySelector(".pf-scene") || !this.src.endsWith("/puzzle.jpg")) return decode.call(this);
      HTMLImageElement.prototype.decode = decode;
      return Promise.reject(new Error("Simulated image failure"));
    };
  });
  await page.goto(origin + "/?lang=en#proof");
  await at('.pf-scene[aria-busy="false"]').waitFor();
  assert.match(await at(".pf-lens").textContent(), /Retry/);
  assert.ok(await button("save-image").isDisabled());
  await button("trial2").click();
  assert.equal(await at(".verdict.failed").count(), 1);
  await at(".pf-lens").click();
  await at(".pf-ready").waitFor();
  assert.ok(await button("save-image").isEnabled());
  assert.equal(await at(".verdict.failed").count(), 1);
  await button("reset-word").click();
  assert.equal(await at(".verdict.failed").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    `Proof · ${browserName} · ${words} words, ${layouts} layouts, PT + EN, saved + local, hosted + portable, unchanged JSON, image retry`,
  );
} finally {
  await browser.close();
}

// Independent oracle: count row votes, sample the full decoded photo,
// and measure the rendered pin centers instead of importing the decoder.
async function checkWords(report) {
  const q = (s) => document.querySelector(".proof " + s);
  const buttons = [...document.querySelectorAll(".proof .bits button")];
  const { deck, candidates, input, reading } = report;
  const image = new Image();
  image.src = JSON.parse(document.getElementById("packet").textContent).puzzle;
  await image.decode();
  const full = document.createElement("canvas");
  full.width = input.width;
  full.height = input.height;
  const ctx = full.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const references = candidates.map(({ x, y, w, h }) => ctx.getImageData(x, y, w, h).data);
  const field = q(".pf-field").getBoundingClientRect();
  const seen = new Set();
  let accepted = 0;
  for (let n = 0; n < 81; n++) {
    const digits = [...n.toString(3).padStart(4, "0")].map(Number);
    const letters = digits.map((i) => "ABC"[i]).join("");
    const check = (condition, message) => {
      if (!condition) throw Error(letters + " · " + message);
    };
    const votes = Array(9).fill(0);
    digits.forEach((v, k) => {
      const button = buttons[k];
      for (let i = 0; i < 2 && button.textContent !== letters[k]; i++) button.click();
      check(button.textContent === letters[k], "button");
      for (const id of deck.rounds[k][v]) votes[id]++;
    });
    const id = votes.findIndex((v) => v >= 3);
    const spatial = reading.present && reading.spatial === id;
    const allowed = spatial && report.check.present && report.check.first === id;
    seen.add(id);
    if (allowed) accepted++;
    check(!!q(".verdict.failed") === !allowed, "admission");
    const symbol = deck.rounds.map((rows) => "ABC"[rows.findIndex((row) => row.includes(id))]).join("");
    check(q(".verdict b").textContent === letters + " → " + symbol, "symbol code");
    for (const [crop, marker, expected, side] of [
      [".pf-picked", ".pf-point", id, 0],
      [".pf-saved", ".pf-fixed", reading.spatial, 1],
    ]) {
      const { x, y, w, h } = candidates[expected];
      check(q(crop + " .pf-coords").textContent === `X ${x} · Y ${y}`, "coordinates");
      const pin = q(marker).getBoundingClientRect();
      check(
        Math.abs(pin.left + pin.width / 2 - field.left - (field.width * (x + w / 2)) / input.width) <= 1,
        "pin X",
      );
      check(
        Math.abs(pin.top + pin.height / 2 - field.top - (field.height * (y + h / 2)) / input.height) <= 1,
        "pin Y",
      );
      for (const canvas of [q(crop + " canvas"), q(".pf-pair").children[side]]) {
        check(canvas.width === w && canvas.height === h, "dimensions");
        const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
        check(
          pixels.every((v, i) => v === references[expected][i]),
          "crop pixels",
        );
      }
    }
  }
  return { accepted, rejected: 81 - accepted, seen: seen.size };
}

function checkLayout() {
  const root = document.querySelector(".dialog-content.proof");
  root.scrollTop = 0;
  const problems = [];
  if (root.scrollWidth > root.clientWidth + 1) problems.push("horizontal scroll");
  const controls = [...root.querySelectorAll("button, a, summary")];
  const box = (e) => e.getBoundingClientRect();
  for (const [i, e] of controls.entries()) {
    const a = box(e);
    if (!a.width) continue;
    if (a.left < -1 || a.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)
      problems.push(e.dataset.do || e.tagName);
    if (e.closest(".pf-controls") && (a.width < 43 || a.height < 43))
      problems.push("touch area " + e.dataset.do);
    for (const b of controls.slice(0, i).map(box)) {
      if (
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
      )
        problems.push("overlap");
    }
  }
  if (box(root.querySelector(".pf-trials")).bottom > box(root).bottom + 1) problems.push("trials below fold");
  return problems;
}
