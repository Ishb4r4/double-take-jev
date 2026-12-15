// Run from the project root with node scripts/sound-proof.mjs after a build.
// Generate the nine invitations from the deal. Only the test oracle sees
// the saved answer. The receiver gets three messages: photo, WAV, reference.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";
import sharp from "sharp";
import { rng, shuffled } from "../src/code.mjs";
import { hiddenAlbum, pack } from "../src/records.mjs";
import { albumPCM } from "../src/flight.mjs";
import { waveFile } from "../src/music.mjs";
import { receiver } from "../src/trace.mjs";

const report = JSON.parse(await readFile("example/receipt.json", "utf8"));
const slots = Array.from({ length: 9 }, (_, k) => k);
const spell = (word) => word.map((x) => "ABC"[x]).join("");
const number = (index) => String(index + 1).padStart(2, "0");
// Read the row positions directly, without calling the game's decoder.
const ideals = slots.map((id) => report.deck.rounds.map((rows) => rows.findIndex((row) => row.includes(id))));
const distance = (a, b) => a.filter((x, i) => x !== b[i]).length;
function symbol(word) {
  const matches = slots.filter((id) => distance(word, ideals[id]) === 1);
  assert.equal(matches.length, 1, "Each melody must be exactly one note off");
  return matches[0];
}
const target = ideals[report.result.id];
assert.deepEqual(target, report.result.word);
assert.deepEqual(report.candidates[report.result.id], report.location);

function invitations() {
  const random = rng(report.seed ^ 0x62697469);
  const base = hiddenAlbum(report, report.seed ^ 9);
  // The first eight permutations use every possible single substitution.
  // A ninth ordering completes the rotation through all nine track positions.
  const variants = base.map((word, index) => {
    const exact = ideals[symbol(word)];
    const changes = exact.flatMap((_, pos) =>
      [1, 2].map((step) => exact.map((v, j) => (j === pos ? (v + step) % 3 : v))),
    );
    const remaining = shuffled(
      changes.filter((v) => spell(v) !== spell(word)),
      random,
    );
    assert.equal(remaining.length, 7);
    return [word, ...remaining, remaining[index % 6]];
  });
  const shifts = [0, ...shuffled(slots.slice(1), random)];
  const columns = shuffled(slots, random);
  const sets = shifts.map((offset, i) => {
    const tracks = slots.map((j) => variants[columns[(columns.indexOf(j) + offset) % 9]][i]);
    const order = tracks.map(symbol);
    assert.equal(new Set(order).size, 9);
    const win = order.indexOf(report.result.id);
    assert.equal(distance(tracks[win], target), 1);
    return { tracks, order, win, slug: pack(tracks) };
  });
  assert.deepEqual(sets[0].tracks, base);
  assert.equal(new Set(sets.slice(0, 8).flatMap((s) => s.tracks.map(spell))).size, 72);
  for (const i of slots) assert.equal(new Set(sets.map((s) => s.order[i])).size, 9);
  assert.equal(new Set(sets.map((s) => s.win)).size, 9);
  return sets;
}

async function verifyAudio(sets) {
  const {
    data: red,
    info: { width, height },
  } = await sharp("puzzle.jpg").extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const { data: rgba, info } = await sharp("ref.png")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mark = { rgba, width: info.width, height: info.height };
  for (const { tracks, order, win, slug } of sets) {
    const selected = new Set(),
      confirmed = [];
    const read = receiver();
    assert.equal(read({ image: { red, width, height } }), report.count);
    for (const [id, bass] of ideals.entries()) {
      const wav = waveFile(albumPCM(tracks, report.seed, bass));
      const view = read({ wav });
      const expected = order.indexOf(id);
      assert.equal(view.kind, "album");
      assert.equal(view.seed, report.seed);
      assert.deepEqual(view.bass, bass);
      assert.deepEqual(
        view.candidates.map((c) => c.heard),
        tracks,
        "A change to the bass altered a lead",
      );
      assert.deepEqual(
        view.candidates.map((c) => c.id),
        order,
      );
      assert.deepEqual(
        view.candidates.map(({ x, y, w, h }) => ({ x, y, w, h })),
        order.map((i) => report.candidates[i]),
      );
      assert.equal(view.suggested?.at, expected, slug + " · " + spell(bass));
      assert.equal(view.suggested.id, id);
      selected.add(view.suggested.at);
      const accepted = read({ mark });
      assert.equal(accepted, expected === win, slug + " · unexpected reference verdict");
      if (accepted) confirmed.push(expected);
    }
    assert.equal(selected.size, 9);
    assert.deepEqual(confirmed, [win]);
  }
  console.log("81 PCM16 albums · nine proposals per set · 9 confirmations and 72 vetoes");
}

// Check actual RGBA samples in the map and magnifier against an independent
// decode of the original photograph, in the very same browser and color space.
async function comparePixels({ x, y, w, h }) {
  const original = new Image();
  original.src = "/puzzle.jpg";
  await original.decode();
  const map = document.querySelector(".sg-map .sg-photo");
  const patch = document.querySelector(".sg-map .sg-patch");
  const sample = (canvas, a, b) => canvas.getContext("2d").getImageData(a, b, w, h).data;
  const source = document.createElement("canvas");
  source.width = original.naturalWidth;
  source.height = original.naturalHeight;
  source.getContext("2d").drawImage(original, 0, 0);
  const truth = sample(source, x, y),
    field = sample(map, x, y),
    crop = sample(patch, 0, 0);
  return {
    board: map.width === source.width && map.height === source.height,
    bounds: { x: Number(patch.dataset.x), y: Number(patch.dataset.y), w: patch.width, h: patch.height },
    exact: truth.every((v, i) => field[i] === v && crop[i] === v),
  };
}

async function play(sets) {
  const engine = process.env.DT_BROWSER || "chromium";
  const executablePath =
    process.env[engine.toUpperCase() + "_PATH"] ||
    (engine === "chromium" && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await { chromium, firefox, webkit }[engine].launch({ executablePath });
  const origin = "https://sound-proof.test";
  const files = new Set(["puzzle.jpg", "assets/biti.webp", "assets/biti.gif", "assets/solid.webp"]);
  const errors = [];
  try {
    const page = await browser.newPage({ hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (err) => errors.push(err.message));
    // No prerecorded WAV, archive, API or production server is available.
    await page.route(/^https?:/, (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.slice(1);
      if (url.origin !== origin || (path && !files.has(path))) {
        errors.push("Unexpected request " + path);
        return route.abort();
      }
      return route.fulfill({ path: path || "index.html" });
    });
    const tap = (name) => page.locator('[data-do="' + name + '"]').tap();
    const texts = (selector) => page.locator(selector).allTextContents();
    for (const lang of ["pt", "en"]) {
      await page.setViewportSize(lang === "pt" ? { width: 390, height: 844 } : { width: 1280, height: 720 });
      for (const [i, { tracks, win, slug }] of sets.entries()) {
        // Vary the query to load each shared URL as a fresh page.
        await page.goto(origin + "/?lang=" + lang + "&round=" + i + "#" + slug);
        await page.locator(".dg-records").waitFor();
        const words = tracks.map(spell);
        assert.deepEqual(await texts(".dg-word"), words, slug);
        await tap("disc" + win);
        await tap("dig-check");
        await page.locator(".dg-win").waitFor();
        // Exactly two post-win actions. Inspect the proposal before the second.
        await tap("dig-inspect");
        await page.locator(".sg-map .sg-patch").waitFor();
        assert.equal(await page.locator(".signal [data-verdict]").count(), 0);
        const label = (lang === "pt" ? "Faixa " : "Track ") + number(win);
        const { x, y } = report.location;
        assert.equal(await page.locator(".signal h2").textContent(), label + " (" + x + ", " + y + ")");
        assert.deepEqual(await texts(".sg-ribbon > div > i"), slots.map(number));
        assert.deepEqual(await texts(".sg-ribbon > div > div"), words, slug);
        assert.deepEqual(await texts(".sg-ribbon .sg-chosen > i"), [number(win)]);
        assert.deepEqual(await texts(".sg-split strong"), [
          spell(target),
          words[win] + " → " + spell(target),
        ]);
        assert.deepEqual(await page.evaluate(comparePixels, report.location), {
          board: true,
          bounds: report.location,
          exact: true,
        });
        await tap("sg-confirm");
        await page.locator('.signal [data-verdict="confirmed"] .sg-check').waitFor();
        assert.deepEqual(errors, []);
      }
    }
    console.log(
      engine +
        " · 18 shared games in Portuguese and English · album order, actual crop pixels and two-tap verification passed",
    );
  } finally {
    await browser.close();
  }
}

const sets = invitations();
await play(sets);
await verifyAudio(sets);
