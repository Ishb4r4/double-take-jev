// Play the four scenes in a fresh independent reader, then replay an
// unrelated sequence. Pass an MP4 as an optional argument to check the
// actual release movie as well as the generated PCM fixture.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, firefox, webkit } from "playwright-core";
import { labels } from "../src/code.mjs";
import { cutPCM, narrow } from "../src/cut.mjs";
import { cutLineup, replayPhrases, bits } from "../src/duet.mjs";
import { waveFile, loopSeconds, rate } from "../src/music.mjs";

const report = JSON.parse(await readFile("example/receipt.json"));
const words = replayPhrases(report.result.word);
const spell = (w) => w.map((v) => labels[v] ?? "–").join("");
const file = await readFile("example/Receiver.html", "utf8");
const unbundled = file.replaceAll(/;base64,[\w+/=]+/g, "");
for (const hint of [
  "1176",
  spell(report.result.word),
  String(report.seed),
  "receipt.json",
  "request.json",
  'id="packet"',
  "data:audio",
  "data:video",
])
  assert.ok(!unbundled.includes(hint), "unexpected game data in receiver: " + hint);
const lineup = cutLineup(
  report.seed,
  words[3],
  narrow(report.seed, words[3]).map((id) => ({ id, ...report.candidates[id] })),
);
const span = Math.round(loopSeconds * rate);
const wav = (phrases, seed) => {
  const raw = new Float32Array(span * 4 + rate * 0.15);
  for (const [i, w] of phrases.entries()) raw.set(cutPCM(w, seed), i * span + rate * 0.08);
  return waveFile(raw);
};
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
const tmp = await mkdtemp(join(tmpdir(), "dt-suite-"));
try {
  const signal = join(tmp, "movie.wav");
  await writeFile(signal, wav(words, report.seed));
  const files = process.argv[2] ? [signal, process.argv[2]] : [signal];
  function cli(path, ...args) {
    const run = spawnSync(process.execPath, ["scripts/listen.mjs", path, ...args], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const records = run.stdout
      .trim()
      .split(/Take [1-4] of 4/)
      .slice(1);
    assert.equal(records.length, 4);
    return records;
  }
  for (const path of files) {
    const plain = cli(path, "--bare").join("\n");
    assert.doesNotMatch(plain, /Vetoed|Reference agrees/);
    const [a, b, c, d] = cli(path, "--reference", "ref.png");
    for (const yes of [a, b]) assert.match(yes, /Reference agrees/);
    assert.match(c, /Vetoed/);
    assert.doesNotMatch(c, /1176/);
    assert.match(d, /Ambiguous/);
    for (const [i, v] of lineup.entries())
      assert.ok(d.includes(labels[i] + " · Symbol " + (v.id + 1) + " · top left " + v.x + " " + v.y));
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(9500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const root = "https://double-take.invalid/example/Receiver.html";
  await page.route(/^https?:/, (r) => {
    if (
      r
        .request()
        .url()
        .startsWith(root + "?")
    )
      return r.fulfill({ contentType: "text/html", body: file });
    errors.push(r.request().url());
    return r.abort();
  });
  await page.addInitScript(() => {
    window.checks = 0;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.src === document.querySelector("link[rel=icon]")?.href) window.checks++;
      return decode.call(this);
    };
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      if (blob.type === "audio/wav") window.songBytes = blob.size;
      return make(blob);
    };
  });
  const click = (id) => page.locator('[data-do="' + id + '"]').click();
  const count = (sel) => page.locator(sel).count();
  const wait = (sel) => page.locator(sel).first().waitFor({ state: "visible" });
  const text = (sel) => page.locator(sel).textContent();
  const checks = () => page.evaluate(() => window.checks);
  const upload = async (file) => {
    await page.locator("input").setInputFiles(file);
    await wait(".scene-list");
    assert.equal(await count(".scene-list button"), 4);
  };
  const capture = async (name) => {
    if (process.env.QA_SHOTS)
      await page.screenshot({ path: join(process.env.QA_SHOTS, name + ".png"), fullPage: true });
  };
  for (const lang of ["pt", "en"]) {
    for (const path of files) {
      await page.goto(root + "?lang=" + lang);
      await wait("h1");
      await upload(path);
      for (let i = 0; i < 4; i++) {
        if (i) await click("scene-next");
        assert.equal(await text(".scene-list [aria-pressed=true] span"), String(i + 1).padStart(2, "0"));
        assert.equal(await text(".readout b"), spell(words[i]));
        assert.equal(await checks(), i);
        assert.equal(await count(".locator.ok, .locator.bad"), 0);
        assert.equal(await page.evaluate(() => window.songBytes), 44 + span * 2);
        if (i === 0) {
          await click("play");
          await page.waitForFunction(() => /Stop|Parar/.test(document.querySelector(".play").textContent));
          await click("play");
        }
        if (i === 3) break;
        await click("verify");
        await wait(i === 2 ? ".locator.bad" : ".locator.ok");
        assert.equal(await checks(), i + 1);
        await capture("suite-" + lang + "-" + i);
      }
      assert.equal(await count(".crop"), 3);
      assert.equal(await count(".crop.active"), 0);
      assert.equal(await count('[data-do="verify"]'), 0);
      assert.equal(
        await page.locator(".rests-link").getAttribute("href"),
        "../?lang=" + lang + "#cut-" + bits(words[3]),
      );
      await capture("suite-" + lang + "-3");
      for (const [i, c] of lineup.entries()) {
        assert.equal(await text('[data-do="crop' + i + '"]'), labels[i]);
        await click("crop" + i);
        assert.ok((await text(".loc")).includes("X " + c.x + " · Y " + c.y));
        assert.equal(await count('[data-do="verify"]'), 0);
        assert.equal(await checks(), 3);
      }
      for (const width of [320, 390, 768, 900, 1280, 1440]) {
        await page.setViewportSize({ width, height: 768 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await capture("suite-desktop-" + lang);
      await page.setViewportSize({ width: 390, height: 844 });
      await click("scene2");
      await wait(".locator.bad");
      assert.doesNotMatch(await text(".loc"), /1176/);
      await click("scene0");
      await wait(".locator.ok");
      await click("scene3");
      assert.equal(await text(".crop.active"), "C");
      assert.equal(await count(".locator.ok, .locator.bad, .crop.good"), 0);
      assert.equal(await checks(), 3);
      await click("clear");
    }
  }
  const otherSeed = 0x88888888;
  const otherWords = [
    [null, null, null, null],
    [2, null, null, null],
    [null, 1, 1, null],
    [1, 0, 2, null],
  ];
  await upload({
    name: "arbitrary.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(wav(otherWords, otherSeed)),
  });
  for (const [i, word] of otherWords.entries()) {
    if (i) await click("scene" + i);
    assert.equal(await text(".readout b"), spell(word));
    assert.equal(await count(".crop"), narrow(otherSeed, word).length);
    assert.equal(await count(".scene-list .match, .scene-list .miss"), 0);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Four takes in both languages. Independent verdicts, false proposal veto, A/B/C order, replay, invitation, arbitrary masks, six widths and CLI passed.",
    files.length,
    "source(s).",
  );
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
