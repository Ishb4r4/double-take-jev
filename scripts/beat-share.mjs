// Run after npm run build. Serve the canonical invitation address entirely
// from local files. Fresh browser contexts prevent a sender's state from
// helping the importer.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";
import sharp from "sharp";
import { beatCut, beatHit, hearBeat } from "../src/beat.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { hearCut } from "../src/cut.mjs";
import { cutLineup } from "../src/duet.mjs";
import { readWav } from "../src/listen.mjs";
import { rate, waveFile } from "../src/music.mjs";
import { readCutScore } from "../src/print-cut.mjs";

const { deck, candidates, result, seed } = JSON.parse(await readFile("example/receipt.json"));
const order = ["124", "234", "134", "123", "124"];
const one = (cuts) => result.word.map((v, i) => (cuts.includes(i + 1) ? null : v));
const origin = "https://ishb4r4.github.io/double-take-jev/";
const link = (lang, cuts, beat) =>
  origin +
  "?lang=" +
  lang +
  "#cut-" +
  cuts +
  (beat === null ? "" : "-b" + Number.parseInt(beat, 2).toString(16).padStart(2, "0"));
const allowed = new Set([
  "index.html",
  "puzzle.jpg",
  "assets/biti.webp",
  "assets/biti.gif",
  "assets/solid.webp",
]);
const errors = [];
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });

async function open(url) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: browser.browserType().name() !== "firefox",
    reducedMotion: "reduce",
    // Gecko checks its offline flag before routing the main document.
    // Every HTTP(S) request in every engine is fulfilled locally or aborted.
    offline: browser.browserType().name() === "chromium",
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(8500);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route(/^https?:/, (r) => {
    const url = r.request().url().split("?")[0],
      path = url.slice(origin.length) || "index.html";
    if (!url.startsWith(origin) || !allowed.has(path)) {
      errors.push(url);
      return r.abort();
    }
    return r.fulfill({ path });
  });
  await page.addInitScript(() => {
    // Keep copied text inside the fixture. Observe native Web Audio
    // starts without replacing the engine, its clock, or its playback.
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(value) {
          window.copied = value;
        },
      },
    });
    window.sounds = [];
    const proto = AudioBufferSourceNode.prototype,
      start = proto.start;
    proto.start = function (...args) {
      const buffer = this.buffer;
      if (buffer?.numberOfChannels === 1) {
        let digest = 2166136261;
        for (const v of buffer.getChannelData(0))
          digest = Math.imul(digest ^ Math.round(v * 32767), 16777619);
        window.sounds.push([buffer.sampleRate, buffer.length, digest]);
      }
      return start.apply(this, args);
    };
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  return page;
}

const button = (p, id) => p.locator('[data-do="' + id + '"]').first();
const phase = (p, name) => p.locator('.ct[data-phase="' + name + '"]').waitFor();
const taps = (p) =>
  p
    .locator(".ct-pattern .ct-beat")
    .evaluateAll((list) => list.map((b) => (b.getAttribute("aria-pressed") === "true" ? "1" : "0")).join(""));
const chord = (p) =>
  p
    .locator(".ct-pad strong")
    .evaluateAll((list) =>
      list.map((el) => ("ABC".includes(el.textContent) ? "ABC".indexOf(el.textContent) : null)),
    );
async function sound(p, pcm) {
  let digest = 2166136261;
  for (const v of pcm) digest = Math.imul(digest ^ Math.round(v * 32767), 16777619);
  const played = await p.evaluate(() => window.sounds.at(-1));
  assert.deepEqual(played, [rate, pcm.length, digest], "Scheduled sound differs from expected samples");
}
async function download(p, id) {
  const [file] = await Promise.all([p.waitForEvent("download"), button(p, id).tap()]);
  try {
    return await readFile(await file.path());
  } finally {
    await file.delete();
  }
}
async function trio(p, lang, cuts, pattern) {
  await phase(p, "trio");
  const word = one(cuts);
  assert.deepEqual(await chord(p), word);
  assert.equal(p.url(), link(lang, cuts, pattern));
  const list = p.locator(".ct-options button");
  assert.equal(await list.count(), 3);
  const ids = candidates.flatMap((_, id) =>
    word.every((v, i) => v === null || deck.rounds[i][v].includes(id)) ? [id] : [],
  );
  assert.equal(ids.length, 3);
  const actual = await list.evaluateAll((nodes) =>
    nodes.map((n) => {
      const c = n.querySelector("canvas");
      return [Number(c.dataset.x), Number(c.dataset.y), c.width, c.height];
    }),
  );
  const wanted = cutLineup(
    seed,
    word,
    ids.map((id) => ({ id, ...candidates[id] })),
  );
  assert.deepEqual(
    actual,
    wanted.map(({ x, y, w, h }) => [x, y, w, h]),
  );
  assert.equal(
    await list.nth(wanted.findIndex((c) => c.id === result.id)).getAttribute("data-do"),
    "ct-choose" + result.id,
  );
  return actual;
}
async function win(p, index) {
  await button(p, "ct-choose" + result.id).tap();
  await phase(p, "duet");
  const next = one(order[index + 1]);
  assert.deepEqual(
    await chord(p),
    one(order[index]).map((n, i) => n ?? next[i]),
  );
  assert.equal(await p.locator(".ct-stage").getAttribute("data-check"), "pass");
}
async function pass(p) {
  await button(p, "ct-pass").tap();
  await p.locator("dialog[open] [data-do=clip-png]:enabled").waitFor();
  assert.equal(await p.locator(".ct-pattern .ct-beat").count(), 8);
}
async function invitation(p, lang, cuts, pattern) {
  const word = one(cuts),
    url = link(lang, cuts, pattern);
  assert.equal(await taps(p), pattern ?? "00000000");
  assert.equal(await button(p, "clip-remove").isDisabled(), pattern === null);
  await button(p, "clip-url").tap();
  const actual = await p.locator(".ct-text").inputValue();
  assert.equal(actual, url);
  assert.equal(await p.evaluate(() => window.copied), actual);
  await button(p, "clip-alt").tap();
  const alt = await p.locator(".ct-text").inputValue();
  assert.equal(alt, await p.locator(".ct-bill canvas").getAttribute("aria-label"));
  const label = lang === "pt" ? " Batida. " : " Drums. ";
  if (pattern === null) assert.ok(!alt.includes(label));
  else {
    const sounds = lang === "pt" ? ["pausa", "toque"] : ["rest", "tap"];
    assert.ok(alt.endsWith(label + Array.from(pattern, (x) => sounds[+x]).join(", ") + "."));
  }
  await button(p, "clip-all").tap();
  assert.ok((await p.locator(".ct-text").inputValue()).endsWith("\n" + actual));
  const wav = await download(p, "clip-wav");
  const { pcm, hz } = readWav(wav);
  assert.deepEqual(hearCut(pcm, hz), { word, seed });
  assert.equal(hearBeat(pcm, hz), pattern);
  assert.ok(wav.equals(Buffer.from(waveFile(beatCut(word, seed, pattern)))));
  const png = await download(p, "clip-png");
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1080, 1350]);
  assert.deepEqual(readCutScore(data, info.width, info.height), { word, seed });
  assert.equal(readBeat(data, info.width, info.height), pattern);
  return { url: actual, wav, png };
}

const accent = "10100100";
// The centre must not slide away from a finger as :active scales the button.
async function hit(p) {
  const drum = p.locator(".ct-drum");
  await drum.evaluate((el) => {
    const before = el.getBoundingClientRect();
    window.beatOffsets = [];
    const measure = () => {
      const now = el.getBoundingClientRect();
      const dx = now.left - before.left + (now.width - before.width) / 2;
      const dy = now.top - before.top + (now.height - before.height) / 2;
      window.beatOffsets.push({ distance: Math.hypot(dx, dy), active: el.matches(":active") });
    };
    for (const type of ["pointerdown", "touchstart", "mousedown"])
      el.addEventListener(type, measure, { once: true });
  });
  await drum.tap();
  const offsets = await p.evaluate(() => window.beatOffsets);
  assert.ok(offsets.length && offsets.every((v) => v.distance < 1), "Drum moved while pressed");
  if (browser.browserType().name() === "webkit") assert.ok(offsets.some((v) => v.active));
  return p
    .locator(".ct-drumdots i")
    .evaluateAll((list) => list.map((el) => (el.classList.contains("hit") ? "1" : "0")).join(""));
}
async function create(lang) {
  const p = await open(link(lang, order[0], null));
  const first = await trio(p, lang, order[0], null);
  await win(p, 0);
  await pass(p);
  const original = await invitation(p, lang, order[1], null);
  // Cancel during a render and again after success. Capture the blob
  // through a real click so the second download gesture is covered.
  const gif = button(p, "clip-gif");
  await gif.tap();
  await button(p, "clip-tap2").tap();
  await button(p, "clip-remove").tap();
  assert.equal(await gif.getAttribute("aria-busy"), "false");
  await gif.tap();
  await p.locator(".ct-ready").waitFor();
  original.gif = await download(p, "clip-gif");
  await button(p, "clip-tap3").tap();
  assert.equal(await p.locator(".ct-ready").count(), 0);
  await button(p, "clip-remove").tap();
  await gif.tap();
  await button(p, "close").tap();
  await button(p, "ct-play").tap();
  const live = await hit(p);
  assert.equal(live.length, 8);
  assert.equal(live.split("1").length - 1, 1);
  await pass(p);
  assert.equal(await taps(p), live);
  await button(p, "clip-play").tap();
  assert.equal(await button(p, "clip-play").getAttribute("aria-pressed"), "true");
  await sound(p, beatCut(one(order[1]), seed, live));
  await button(p, "clip-play").tap();
  assert.equal(await button(p, "clip-play").getAttribute("aria-pressed"), "false");
  const steps = live.split("");
  for (let i = 0; i < 8; i++) {
    await button(p, "clip-tap" + i).tap();
    steps[i] = steps[i] === "1" ? "0" : "1";
    assert.equal(await taps(p), steps.join(""));
    await sound(p, beatHit(+steps[i]));
  }
  await button(p, "clip-remove").tap();
  const cleared = await invitation(p, lang, order[1], null);
  assert.ok(cleared.wav.equals(original.wav));
  assert.equal(cleared.url, original.url);
  // All rests are a real drum invitation, distinct from removing the drums.
  await button(p, "clip-tap0").tap();
  await button(p, "clip-tap0").tap();
  const zero = await invitation(p, lang, order[1], "00000000");
  assert.ok(!zero.wav.equals(original.wav));
  for (const i of [0, 2, 5]) await button(p, "clip-tap" + i).tap();
  const custom = await invitation(p, lang, order[1], accent);
  await gif.tap();
  await p.locator(".ct-ready").waitFor();
  custom.gif = await download(p, "clip-gif");
  assert.equal(await p.locator(".ct-bill img").count(), 0, "autoplay preview with reduced motion");
  assert.ok(!custom.gif.equals(original.gif));
  await p.locator(".gf-listen").tap();
  await p.locator(".gf-screen").waitFor();
  await sound(p, beatCut(one(order[1]), seed, accent));
  assert.deepEqual(
    await p.locator(".gf-meter b").allTextContents(),
    one(order[1]).map((n) => "ABC"[n] ?? "–"),
  );
  assert.equal(
    await p
      .locator(".gf-meter i")
      .evaluateAll((dots) => dots.map((i) => Number(i.classList.contains("gf-hit"))).join("")),
    accent,
  );
  assert.equal(await p.locator(".gf-image img").count(), 0, "motion preference ignored in player");
  await p.locator(".gf-play").tap();
  await p.locator(".gf-play").tap();
  await sound(p, beatCut(one(order[1]), seed, accent));
  if (lang === "en") await p.keyboard.press("Escape");
  else await p.locator(".gf-exit").tap();
  await p.locator("dialog[open] .gf-listen").waitFor();
  assert.equal(await taps(p), accent);
  assert.equal(await p.locator(".gf-screen").count(), 0);
  const meta = await sharp(custom.gif, { animated: true }).metadata();
  assert.deepEqual([meta.width, meta.pageHeight, meta.pages], [576, 720, 72]);
  assert.ok(custom.url.endsWith("#cut-234-ba4"));
  await p.close();
  return { first, custom, original, zero };
}
async function replay(lang, files, pattern, kind) {
  const p = await open(origin + "?lang=" + lang + "#mix");
  const input = p.locator('input[type="file"]');
  await input.waitFor({ state: "attached" });
  if (kind === "url") {
    await p.goto(files.url, { waitUntil: "domcontentloaded" });
  } else {
    // Only the contents cross contexts, including for the old invitation.
    await input.setInputFiles({
      name: "untitled." + kind,
      mimeType: kind === "wav" ? "audio/wav" : "image/" + kind,
      buffer: files[kind],
    });
  }
  const actual = await trio(p, lang, order[1], pattern);
  await button(p, "ct-play").tap();
  await sound(p, beatCut(one(order[1]), seed, pattern));
  await button(p, "ct-play").tap();
  const again = await download(p, "ct-save");
  assert.ok(again.equals(files.wav), kind + " changed the regenerated WAV");
  return { p, actual };
}
try {
  for (const lang of ["pt", "en"]) {
    const { first, custom, original, zero } = await create(lang);
    // Each transport starts in a fresh context. A file arrives through
    // Remix, a link through normal navigation. No shared local storage.
    const signs = [first];
    for (const [files, pattern] of [
      [custom, accent],
      [original, null],
      [zero, "00000000"],
    ]) {
      for (const kind of files.gif ? ["png", "gif", "wav"] : ["png", "wav"]) {
        const { p, actual } = await replay(lang, files, pattern, kind);
        if (signs.length === 1) signs.push(actual);
        else assert.deepEqual(actual, signs[1]);
        await p.close();
      }
    }
    const received = await replay(lang, custom, accent, "url");
    assert.deepEqual(received.actual, signs[1]);
    let p = received.p;
    for (let index = 1; index < 4; index++) {
      await win(p, index);
      await pass(p);
      const hand = await invitation(p, lang, order[index + 1], accent);
      if (index === 1) {
        // A deliberate removal of an inherited pattern must survive a
        // locale change. Its null value cannot mean "inherit again".
        await button(p, "clip-remove").tap();
        await button(p, "close").tap();
        await button(p, "lang").tap();
        await phase(p, "duet");
        await pass(p);
        assert.equal(await button(p, "clip-remove").isDisabled(), true);
        assert.equal(await taps(p), "00000000");
        await button(p, "clip-url").tap();
        assert.equal(
          await p.locator(".ct-text").inputValue(),
          link(lang === "pt" ? "en" : "pt", order[2], null),
        );
      }
      await p.close();
      p = await open(hand.url);
      signs.push(await trio(p, lang, order[index + 1], accent));
    }
    await p.close();
    const groups = signs.slice(0, 4).map((list) =>
      list
        .map((c) => c.join(","))
        .sort()
        .join(";"),
    );
    assert.equal(new Set(groups).size, 4);
    assert.deepEqual(signs[4], first);
    assert.deepEqual(errors, []);
    console.log(
      lang,
      "· live tap, eight edits, clear and all rests, PNG, GIF, WAV and link, four distinct trios and back.",
    );
  }
} finally {
  await browser.close();
}
