// Blind receiver regression. Save ordinary WAVs with uninformative names.
// The only hosted request after navigation is the explicitly requested demo.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright-core";
import { deal, encode, ids, labels } from "../src/code.mjs";
import { cutPCM, narrow, hearCut } from "../src/cut.mjs";
import { readWav } from "../src/listen.mjs";
import { waveFile, pressAlbum } from "../src/music.mjs";

const html = await readFile("example/Receiver.html", "utf8");
const publicCode = html.replaceAll(/;base64,[\w+/=]+/g, "");
for (const hint of [
  "1176",
  "AABA",
  "2368404664",
  "receipt.json",
  "request.json",
  "evidence.json",
  "api.typesafe.ai",
  "data:audio",
  'id="packet"',
])
  assert.ok(!publicCode.includes(hint), "Unexpected hint in independent receiver: " + hint);

const report = JSON.parse(await readFile("example/receipt.json"));
const { seed, result } = report;
const { rounds } = deal(seed);
const mask = (word, n) => word.map((note, i) => (n & (1 << i) ? null : note));
const falseWord = mask(encode(rounds, (result.id + 1) % 9), 5);
const conflict = result.word.with(3, (result.word[3] + 1) % 3);
const print = (word) => word.map((n) => labels[n] ?? "–").join("");
assert.deepEqual(narrow(seed, conflict), []);
const client = process.env.DT_BROWSER;
const browser =
  client === "firefox"
    ? await firefox.launch()
    : client === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const tmp = await mkdtemp(join(tmpdir(), "dt-cuts-"));
const errors = [],
  hits = [];
try {
  const words = Array.from({ length: 16 }, (_, i) => mask(result.word, i));
  const clips = await Promise.all(
    [...words, falseWord, conflict].map(async (word, i) => {
      const path = join(tmp, "sample-" + i + ".wav");
      await writeFile(path, waveFile(cutPCM(word, seed)));
      return path;
    }),
  );
  const tester = (i, ...args) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ["scripts/listen.mjs", clips[i], ...args],
      { encoding: "utf8" },
    );
    assert.equal(status, i === 17 || (i === 16 && args.includes("--reference")) ? 2 : 0, stdout + stderr);
    return stdout + stderr;
  };
  assert.match(tester(5, "--bare"), /Unverified/);
  assert.match(tester(5), /Unverified/);
  assert.match(tester(5, "--reference", "ref.png"), /Reference agrees with symbol/);
  assert.match(tester(16, "--reference", "ref.png"), /Vetoed/);
  for (const i of [7, 15, 17]) {
    const read = tester(i, "--reference", join(tmp, "not-present.png"));
    assert.match(read, i === 17 ? /Contradiction/ : /Ambiguous/);
    assert.match(read, /Reference not read/);
  }

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  const base = "https://double-take.invalid/example/";
  await page.route(/^https?:/, (route) => {
    const path = route.request().url().split("?")[0];
    hits.push(path);
    if (path === base + "Receiver.html") return route.fulfill({ contentType: "text/html", body: html });
    if (path === base + "Cut-Two.wav")
      return route.fulfill({ contentType: "audio/wav", path: "example/Cut-Two.wav" });
    errors.push("Unexpected request " + path);
    return route.abort();
  });
  await page.addInitScript(() => {
    window.markReads = 0;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.src === document.querySelector("link[rel=icon]")?.href) window.markReads++;
      return decode.call(this);
    };
  });
  const wait = (sel) => page.locator(sel).first().waitFor({ state: "visible" });
  const tap = (id) => page.locator('[data-do="' + id + '"]').click();
  const count = (sel) => page.locator(sel).count();
  const txt = (sel) => page.locator(sel).textContent();
  const reads = () => page.evaluate(() => window.markReads);
  const upload = async (path) => {
    await page.locator("input[type=file]").setInputFiles(path);
    await wait('#app[aria-busy="false"] .readout');
  };
  const shot = async (name) => {
    if (process.env.QA_SHOTS)
      await page.screenshot({ path: join(process.env.QA_SHOTS, name + ".png"), fullPage: true });
  };
  // The game and receiver have separate contexts. Only the downloaded
  // WAV files cross from one to the other. Gray-code order changes one
  // pad at a time while visiting every subset of the four beats.
  async function* exportGame(lang) {
    const game = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    game.setDefaultTimeout(10000);
    game.on("pageerror", (e) => errors.push(e.message));
    await game.route(/^https?:/, (route) =>
      route
        .request()
        .url()
        .startsWith(base + "Double-Take.html?")
        ? route.fulfill({ contentType: "text/html", path: "example/Double-Take.html" })
        : route.abort(),
    );
    await game.goto(base + "Double-Take.html?lang=" + lang + "#cut");
    const press = (id) => game.locator('[data-do="' + id + '"]').click();
    let previous = 0;
    for (let i = 0; i < 16; i++) {
      const next = i ^ (i >> 1);
      if (i) await press("ct-pad" + Math.log2(previous ^ next));
      // The reading stage is asynchronous and can move the controls.
      await game.locator('.ct:not([data-phase="reading"])').waitFor({ state: "visible" });
      assert.deepEqual(
        await game
          .locator(".ct-pad")
          .evaluateAll((pads) => pads.map((el) => el.getAttribute("aria-pressed") === "true")),
        words[next].map((note) => note === null),
      );
      const [download] = await Promise.all([game.waitForEvent("download"), press("ct-save")]);
      const path = join(tmp, lang + "-" + next + ".wav");
      await download.saveAs(path);
      const { pcm, hz } = readWav(await readFile(path));
      assert.deepEqual(hearCut(pcm, hz), { word: words[next], seed });
      clips[next] = path;
      previous = next;
      // Inspect the file immediately in the other browser context. Do
      // not fire a burst of sixteen downloads at the browser.
      yield next;
    }
    await game.close();
  }
  for (const lang of ["en", "pt"]) {
    await page.goto(base + "Receiver.html?lang=" + lang);
    await wait("h1");
    assert.equal(await reads(), 0);
    assert.equal(hits.filter((h) => h.endsWith(".wav")).length, lang === "pt" ? 1 : 0);
    await tap("listen-cut");
    await wait(".choices");
    assert.equal(await count(".crop"), 1);
    assert.equal(await reads(), 0);
    if (lang === "pt") await page.emulateMedia({ reducedMotion: "no-preference" });
    await tap("play");
    await page.waitForFunction(() => /Stop|Parar/.test(document.querySelector(".play").textContent));
    if (lang === "pt") {
      await page.waitForFunction(() => document.querySelectorAll(".live-steps .option").length === 1);
      assert.equal(await reads(), 0);
    } else assert.equal(await count(".live-steps"), 0);
    await tap("play");
    assert.equal(await count(".live-steps"), 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tap("clear");
    for await (const i of exportGame(lang)) {
      const word = words[i];
      const before = await reads();
      await upload(clips[i]);
      const possible = narrow(seed, word);
      assert.equal(await count(".crop"), possible.length);
      assert.equal(await txt(".readout b"), print(word));
      assert.equal(await count(".readout .rest"), word.filter((v) => v === null).length);
      assert.match(await txt(".readout"), new RegExp(String(seed)));
      assert.equal(await count(".locator.ok, .locator.bad"), 0);
      assert.equal(await reads(), before);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if ([0, 5, 7, 15].includes(i)) await shot(lang + "-" + i);
      if (possible.length === 1) {
        assert.equal(await txt(".crop.active"), String(result.id + 1).padStart(2, "0"));
        assert.match(await txt(".loc"), /1176.*599/);
        await tap("verify");
        await wait(".locator.ok");
        assert.equal(await reads(), before + 1);
        assert.match(await txt("h1"), lang === "pt" ? /confirmado/ : /confirmed/);
      } else {
        assert.equal(await count(".crop.active"), 0);
        assert.equal(await count(".locator.option"), possible.length);
        await tap("crop1");
        assert.match(await txt(".loc"), /X \d+ · Y \d+/);
        assert.equal(await count('[data-do="verify"]'), 0);
        assert.equal(await reads(), before);
      }
      await tap("clear");
    }
    await upload(clips[16]);
    const falseLocation = await txt(".loc");
    assert.doesNotMatch(falseLocation, /1176/);
    await tap("verify");
    await wait(".locator.bad");
    assert.equal(await txt(".loc"), falseLocation);
    assert.equal(await count(".locator.ok"), 0);
    await tap("clear");
    const before = await reads();
    await upload(clips[17]);
    assert.equal(await count('.crop, .locator, [data-do="verify"]'), 0);
    assert.match(await txt("h1"), /conflict|conflito/i);
    assert.equal(await reads(), before);
    await shot(lang + "-conflict");
    await tap("clear");
    await upload({
      name: "nine.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from(
        waveFile(
          pressAlbum(
            ids.map((id) => encode(rounds, id)),
            seed,
          ),
        ),
      ),
    });
    assert.match(await txt(".content p[role=status]:not(.message)"), /apenas a foto|photo alone/);
    await tap("verify");
    await wait(".locator.ok");
    assert.match(await txt("h1"), /foto|Photo/);
  }
  await page.context().setOffline(true);
  if (client === "firefox" || client === "webkit")
    await page.goto(pathToFileURL(resolve("example/Receiver.html")).href + "?lang=pt");
  else {
    // Managed Chromium may disable file: navigation. Exercise the same
    // self-contained HTML without an HTTP origin and with networking off.
    await page.goto("about:blank");
    await page.setContent(html);
  }
  await wait("h1");
  assert.equal(await count(".cut-demo"), 0);
  await upload(clips[3]);
  await tap("verify");
  await wait(".locator.ok");
  assert.equal(hits.filter((h) => h.endsWith(".wav")).length, 2);
  assert.deepEqual(errors, []);
  console.log(
    "Cut Two · 16 saved WAV masks × 2 languages, wrong crop, conflict, no bass, CLI, hosted demo and offline checks passed.",
  );
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
