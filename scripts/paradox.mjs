// Run after npm run build. No remote requests or tokens. The test
// re-cuts the downloaded PCM16 bytes without calling muteBeats or twins.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";
import { unzipSync } from "fflate";
import { hearMosaic } from "../src/mosaic.mjs";
import { narrow } from "../src/cut.mjs";
import { readWav } from "../src/listen.mjs";

const { candidates, result, seed } = JSON.parse(await readFile("example/receipt.json"));
const size = 207404;
const spell = (word) => word.map((v) => "ABC"[v]).join("");
const fullName = (id, code) => "double-take-" + String(id + 1).padStart(2, "0") + "-" + code + "-full.wav";
const cutName = (name, k) => name.replace("full.wav", "beat-" + (k + 1) + ".wav");
function compare(take, after, id, keep) {
  const bytes = Buffer.from(take);
  const { pcm, hz } = readWav(bytes);
  assert.equal(hz, 24000);
  assert.equal(bytes.length, size);
  const heard = hearMosaic(pcm, hz);
  assert.deepEqual(narrow(heard.seed, heard.word), [id]);
  assert.equal(heard.word[keep], result.word[keep]);
  if (id === result.id) assert.deepEqual(heard, { seed, word: result.word });
  // A 240 ms pickup, eight 480 ms beats and a final 240 ms.
  const at = (i) => 44 + 2 * (5760 + 11520 * i);
  for (let i = 0; i < 8; i++) if (i % 4 !== keep) bytes.fill(0, at(i), at(i + 1));
  assert(bytes.equals(after), "The downloaded cut differs from a direct PCM16 mute");
  return heard;
}

const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
try {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: browser.browserType().name() !== "firefox",
  });
  const origin = "https://double-take.test/",
    errors = [];
  page.setDefaultTimeout(8500);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:/, (route) => {
    const url = route.request().url().split("?")[0];
    const path = url.slice(origin.length) || "index.html";
    if (
      !url.startsWith(origin) ||
      ![
        "index.html",
        "puzzle.jpg",
        "assets/biti.webp",
        "assets/solid.webp",
        "assets/duet-pt.mp4",
        "assets/duet-en.mp4",
      ].includes(path)
    ) {
      errors.push(url);
      return route.abort();
    }
    return route.fulfill({ path });
  });
  const q = (selector) => page.locator(selector);
  const act = (id) =>
    q('[data-do="' + id + '"]')
      .first()
      .press("Enter");
  const track = (id) => q('[data-px-track="' + id + '"]');
  const play = (i) => q('[data-px-play="' + i + '"]');
  async function open(lang, keep) {
    await page.goto(origin + "?lang=" + lang + "&keep=" + keep + "#film", { waitUntil: "domcontentloaded" });
    await q('[data-do="film-pad0"]:enabled').waitFor({ timeout: 25000 });
    for (let k = 0; k < 4; k++) if (k !== keep) await act("film-pad" + k);
    await act("film-twins");
    await q(".px-check").waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.equal(await track(result.id).getAttribute("aria-pressed"), "true");
    assert.equal(await q(".px-grid [role=group]").count(), 3);
    assert.equal(await q(".px-tile").count(), 9);
    assert.equal(
      await q(".px-check strong").textContent(),
      lang === "pt" ? "9 WAVs idênticos" : "9 identical WAVs",
    );
    assert.equal((await q(".px-check span").textContent()).replace(/\D/g, ""), String(size));
    assert.match(await q(".px-source").textContent(), /AABA.*Jev/);
    assert.equal(await q("[data-px-play][aria-pressed=true]").count(), 0);
  }
  const save = async (selector, name) => {
    const [download] = await Promise.all([page.waitForEvent("download"), q(selector).press("Enter")]);
    try {
      assert.equal(download.suggestedFilename(), name);
      return await readFile(await download.path());
    } finally {
      await download.delete();
    }
  };
  const views = [
    [320, 568],
    [568, 320],
    [390, 844],
    [1366, 768],
    [360, 640],
    [667, 375],
    [820, 1180],
    [1440, 900],
  ];
  for (const [i, [width, height]] of views.entries()) {
    const keep = i % 4,
      lang = i < 4 ? "pt" : "en";
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: lang === "pt" ? "reduce" : "no-preference" });
    await open(lang, keep);
    const tiles = await q(".px-tile").evaluateAll(async (list) => {
      const ref = new Image();
      ref.src = JSON.parse(document.getElementById("packet").textContent).puzzle;
      await ref.decode();
      const root = document.querySelector("dialog .paradox");
      if (root.scrollWidth > root.clientWidth + 1) throw Error("Horizontal overflow");
      const photo = document.createElement("canvas");
      photo.width = ref.naturalWidth;
      photo.height = ref.naturalHeight;
      const ctx = photo.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(ref, 0, 0);
      return list.map((el) => {
        const canvas = el.querySelector("canvas");
        const x = +canvas.dataset.x,
          y = +canvas.dataset.y,
          w = canvas.width,
          h = canvas.height;
        const cut = canvas.getContext("2d").getImageData(0, 0, w, h).data;
        const original = ctx.getImageData(x, y, w, h).data;
        if (!cut.every((v, j) => v === original[j])) throw Error("Wrong crop");
        if (el.clientWidth < 44 || el.clientHeight < 44) throw Error("Small control");
        return {
          id: +el.dataset.pxTrack,
          code: el.querySelector("span").textContent,
          label: el.getAttribute("aria-label"),
          crop: { x, y, w, h },
        };
      });
    });
    assert.equal(new Set(tiles.map((t) => t.code)).size, 9);
    assert.equal(tiles.filter((t) => t.label.includes("Jev")).length, 1);
    const wave = () => q(".px-wave canvas").evaluateAll((nodes) => nodes.map((c) => c.toDataURL()));
    const [before, after] = await wave();
    for (const item of tiles) {
      assert.deepEqual(item.crop, candidates[item.id]);
      if (lang === "pt") await page.keyboard.press(String(item.id + 1));
      else await track(item.id).tap();
      assert.equal(await track(item.id).getAttribute("aria-pressed"), "true");
      assert((await q(".px-choice").textContent()).includes(item.code));
      assert.equal((await wave())[1], after);
    }
    await track(result.id).press("Enter");
    assert.equal((await wave())[0], before);
    const chosen = tiles.at(-1);
    await track(chosen.id).press("Enter");
    const name = fullName(chosen.id, chosen.code);
    const full = await save("[data-px-save='0']", name);
    const muted = await save("[data-px-save='1']", cutName(name, keep));
    assert.equal(spell(compare(full, muted, chosen.id, keep).word), chosen.code);
    const { pcm, hz } = readWav(muted);
    assert.throws(() => hearMosaic(pcm, hz), /Too few/);
    await q(".paradox summary").press("Enter");
    assert.match(await q(".px-source").textContent(), /AAC/);
    const entries = unzipSync(await save(".px-pack", "double-take-9-to-1-" + (keep + 1) + ".zip"));
    assert.equal(Object.keys(entries).length, 18);
    const decks = [];
    for (const { id, code } of tiles) {
      const path = fullName(id, code);
      const cut = entries["after/" + cutName(path, keep)];
      assert(muted.equals(cut), "All nine WAVs must be byte-identical");
      const heard = compare(entries["before/" + path], cut, id, keep);
      assert.equal(spell(heard.word), code);
      decks.push(heard.seed);
    }
    assert.equal(new Set(decks).size, 3);
    for (let k = 0; k < 9; k++) assert.equal(decks[k], decks[k - (k % 3)]);
    if (await play(0).isEnabled()) {
      await play(0).press("Enter");
      await q(".px-playing").waitFor();
      await track(result.id).press("Enter");
      assert.equal(await play(0).getAttribute("aria-pressed"), "true");
      await play(1).press("Enter");
      assert.equal(await play(0).getAttribute("aria-pressed"), "false");
      assert.equal(await play(1).getAttribute("aria-pressed"), "true");
    }
    await page.keyboard.press("Escape");
    await q("dialog[open]").waitFor({ state: "hidden" });
    await q(".px-playing").waitFor({ state: "hidden" });
  }
  // Listening is optional. Exact comparisons and downloads must still work.
  await page.addInitScript(() => {
    window.AudioContext = undefined;
  });
  await open("en", 2);
  assert(await play(0).isDisabled());
  await save("[data-px-save='1']", cutName(fullName(result.id, spell(result.word)), 2));
  assert.deepEqual(errors, []);
  console.log(
    browser.browserType().name() +
      ": 8 PT/EN layouts, 72 crops, 72 full takes, 72 exact cuts, on-demand playback, no-audio fallback",
  );
} finally {
  await browser.close();
}
