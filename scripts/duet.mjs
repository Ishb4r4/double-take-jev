// Run after npm run build. All requests are fulfilled from local files.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";
import { hearCut } from "../src/cut.mjs";
import { cutLineup } from "../src/duet.mjs";
import { readWav } from "../src/listen.mjs";

const { deck, candidates, result, seed } = JSON.parse(await readFile("example/receipt.json"));
const mask = (cuts) => result.word.map((n, i) => (cuts.includes(i + 1) ? null : n));
// Test oracle. Intersect rows directly; do not ask the in-game receiver.
const ids = (word) =>
  candidates.flatMap((_, id) =>
    word.every((n, i) => n === null || deck.rounds[i][n].includes(id)) ? [id] : [],
  );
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
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: browser.browserType().name() !== "firefox",
    reducedMotion: "reduce",
  });
  const errors = [],
    origin = "https://double-take.test/";
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => errors.push(e.message));
  let failure = false,
    hold;
  await page.route(/^https?:/, async (route) => {
    const url = route.request().url().split("?")[0],
      path = url.slice(origin.length).replace(/^(?:retry|slow)\//, "") || "index.html";
    if (
      !url.startsWith(origin) ||
      !["index.html", "puzzle.jpg", "assets/biti.webp", "assets/solid.webp"].includes(path)
    ) {
      errors.push(url);
      return route.abort();
    }
    if (path === "puzzle.jpg") {
      if (failure)
        return route.fulfill({
          status: 503,
          headers: { "cache-control": "no-store" },
          body: "Image unavailable",
        });
      if (hold) await hold;
    }
    return route.fulfill({ path });
  });
  const q = (s) => page.locator(s),
    b = (id) => q(`[data-do="${id}"]`).first();
  const go = (lang, route = "cut") =>
    page.goto(origin + "?lang=" + lang + "#" + route, { waitUntil: "domcontentloaded" });
  const phase = (name) => q(`.ct[data-phase="${name}"]`).waitFor();
  const key = (name) => page.keyboard.press(name),
    press = (id) => b(id).press("Enter");
  const pads = () =>
    q(".ct-pad").evaluateAll((list) =>
      list.map((el) => {
        const n = "ABC".indexOf(el.querySelector("strong").textContent);
        if (el.getAttribute("aria-pressed") !== String(n < 0)) throw Error("Pad and rest disagree");
        return n < 0 ? null : n;
      }),
    );
  function coords(c) {
    const x = Number(c.dataset.x),
      y = Number(c.dataset.y),
      w = c.width,
      h = c.height;
    const full = document.querySelector(".sg-photo").getContext("2d").getImageData(x, y, w, h).data;
    const patch = c.getContext("2d").getImageData(0, 0, w, h).data;
    if (!patch.every((v, i) => v === full[i]) || !patch.some((v, i) => i % 4 === 0 && v > 100))
      throw Error("Wrong crop");
    return { x, y, w, h };
  }
  const mark = async (name, word, check = "") => {
    await phase(name);
    assert.deepEqual(await pads(), word);
    const possible = ids(word);
    assert.equal(possible.length, 1);
    assert.deepEqual(await q(".sg-patch").evaluate(coords), candidates[possible[0]]);
    assert.equal(await q(".ct-stage").getAttribute("data-check"), check);
  };
  const save = async (word) => {
    const [download] = await Promise.all([page.waitForEvent("download"), press("ct-save")]);
    const { pcm, hz } = readWav(await readFile(await download.path()));
    assert.deepEqual(hearCut(pcm, hz), { word, seed });
    await download.delete();
  };
  async function ballot(cuts) {
    const word = mask(cuts),
      options = q(".ct-options button");
    await phase(cuts.length === 3 ? "trio" : "nine");
    assert.deepEqual(await pads(), word);
    assert.equal(await q(".sg-map,[data-do=ct-test]").count(), 0);
    const available = ids(word);
    assert.equal(await options.count(), available.length);
    const names = await options.evaluateAll((list) => list.map((el) => el.getAttribute("aria-label")));
    assert.equal(new Set(names).size, available.length);
    await q(".ct-options canvas[data-x]").first().waitFor();
    const actual = await q(".ct-options canvas").evaluateAll((list) =>
      list.map((c) => Number(c.dataset.x) + "," + c.dataset.y),
    );
    const ballotOrder = cutLineup(
      seed,
      word,
      available.map((id) => ({ id, ...candidates[id] })),
    );
    assert.deepEqual(
      actual,
      ballotOrder.map((c) => c.x + "," + c.y),
    );
    // The answer key for the human half comes from the spoken descriptions.
    const linked = page.getByRole("button", { name: /elos verticais.*cubo|upright links.*cube/ });
    assert.equal(await linked.count(), 1);
    const right = names.indexOf(await linked.getAttribute("aria-label"));
    assert.equal(ballotOrder[right].id, result.id);
    return { right, options, names, ballotOrder };
  }
  for (const lang of ["pt", "en"]) {
    await go(lang);
    await phase("ready");
    assert.equal(await page.getByRole("button", { name: /^(Nota|Note) [1-4],/ }).count(), 4);
    for (const pair of ["12", "13", "14", "23", "24", "34"]) {
      const word = mask(pair);
      for (const digit of pair) await key(digit);
      await mark("proposed", word);
      await save(word);
      await press("ct-test");
      await mark("confirmed", word, "pass");
      const changed = word.slice(),
        j = word.findIndex((n) => n !== null);
      changed[j] = (changed[j] + 1) % 3;
      assert.notDeepEqual(ids(changed), ids(word));
      await press("ct-trade");
      await mark("altered", changed);
      await press("ct-test");
      await mark("rejected", changed, "veto");
      await key("Enter");
      await mark("confirmed", word, "pass");
      await press("ct-reset");
      await phase("ready");
    }
    // Keep each individual note in turn. Three shapes remain until
    // the player supplies a second note by choosing its silhouette.
    for (const cuts of ["123", "134", "234"]) {
      await go(lang, "cut-" + cuts);
      const { right } = await ballot(cuts);
      await key(String.fromCharCode(97 + right));
      await mark("duet", mask({ 123: "12", 134: "13", 234: "34" }[cuts]), "pass");
    }
    await go(lang, "cut-124");
    const { right, names, ballotOrder } = await ballot("124");
    const wrong = (right + 1) % 3;
    const letter = (i) => String.fromCharCode(97 + i);
    await b("ct-tip").tap();
    await q(".ct-ref").waitFor();
    await key(letter(wrong));
    const replacement = deck.rounds[0].findIndex((row) => row.includes(ballotOrder[wrong].id));
    await mark("miss", mask("24").with(0, replacement), "veto");
    await press("ct-retry");
    await ballot("124");
    await b("lang").tap();
    const swap = await ballot("124");
    assert.equal(swap.right, right);
    assert.notDeepEqual(swap.names, names);
    assert.ok(await swap.options.nth(wrong).isDisabled());
    await key(letter(right));
    await mark("duet", mask("24"), "pass");
    assert.equal(await q(".ct-custom").count(), 1);
    await press("lang");
    await mark("duet", mask("24"), "pass");
    await go(lang, "cut-1234");
    const all = await ballot("1234");
    await save(mask("1234"));
    await all.options.nth(all.right).tap();
    await mark("duet", mask("34"), "pass");
    assert.equal(await q(".ct-custom").count(), 2);
    await press("ct-reset");
    await phase("ready");
    assert.equal(new URL(page.url()).hash, "#cut");
    await page.reload({ waitUntil: "domcontentloaded" });
    await phase("ready");
    assert.deepEqual(await pads(), result.word);
    console.log(
      lang,
      "· six WAV pairs, six swaps vetoed and undone, four trios, retry, locale and nine-way choice.",
    );
  }

  // Fast, distinct pad taps must survive an earlier read still in flight.
  await go("pt");
  await phase("ready");
  await page.evaluate(() => document.fonts.ready);
  const center = async (el) => {
    const r = await el.boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const taps = await Promise.all([0, 1, 3].map((i) => center(b("ct-pad" + i))));
  for (const point of taps) await page.touchscreen.tap(...point);
  await ballot("124");
  await press("ct-reset");
  const demo = await center(b("ct-demo"));
  await page.touchscreen.tap(...demo);
  await page.waitForTimeout(65);
  await page.touchscreen.tap(...demo);
  await phase("proposed");
  assert.equal((await pads()).filter((n) => n === null).length, 2);
  await b("ct-info").tap();
  await q("dialog[open] .ct-overlap").waitFor();
  const previous = await pads();
  const playBoard = q(".is-demo");
  const matches = () =>
    playBoard.locator(".is-point.is-match").evaluateAll((t) => t.map((x) => Number(x.dataset.id)).sort());
  assert.deepEqual(await matches(), ids(previous));
  await playBoard.locator(".is-clear").tap();
  assert.equal((await matches()).length, 9);
  // Operate the actual letter switches, including contradictory triples.
  const tune = async (r, n) =>
    playBoard
      .locator(".is-keys button")
      .nth(3 * r + n)
      .tap();
  await tune(0, 0);
  assert.deepEqual(await matches(), ids([0, null, null, null]));
  await tune(2, 1);
  assert.deepEqual(await matches(), ids([0, null, 1, null]));
  await tune(3, 1);
  assert.equal((await matches()).length, 0);
  const points = playBoard.locator(".is-point");
  for (let i = 0; i < 9; i++) {
    const dot = points.nth(i);
    await dot.tap();
    const id = Number(await dot.getAttribute("data-id"));
    assert.deepEqual(await matches(), [id]);
    assert.deepEqual(
      await playBoard.locator('.is-keys button[aria-pressed="true"]').allTextContents(),
      deck.rounds.map((rows) => "ABC"[rows.findIndex((ids) => ids.includes(id))]),
    );
  }
  await points.first().press("ArrowLeft");
  assert.ok(await points.nth(2).evaluate((node) => node === document.activeElement));
  await playBoard.locator(".is-undo").tap();
  assert.deepEqual(await matches(), ids(previous));
  console.log(
    "Four lines · independent note switches, nine playable crops, exact intersections and conflicts.",
  );
  await key("3");
  await key("Escape");
  assert.deepEqual(await pads(), previous);
  console.log("Touch · fast cuts, double tap without skipping the proposal, no edits through the dialog.");

  // Give the failed JPEG a fresh URL even when WebKit retains the
  // decoded image across two consecutive plays of the hosted edition.
  failure = true;
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/retry/puzzle.jpg") && r.status() === 503),
    page.goto(origin + "retry/?lang=en#cut-24", { waitUntil: "domcontentloaded" }),
  ]);
  await phase("error");
  assert.deepEqual(await pads(), mask("24"));
  failure = false;
  let release;
  hold = new Promise((done) => (release = done));
  await press("ct-reload");
  await key("1");
  release();
  await ballot("124");
  await key("1");
  await mark("proposed", mask("24"));
  await press("ct-test");
  await mark("confirmed", mask("24"), "pass");
  console.log("Network · image failure, retry while editing, latest notes verified.");

  // Withhold the large JPEG on a cold invitation. A person can play
  // early, but no position or verdict is possible until it arrives.
  hold = new Promise((done) => (release = done));
  try {
    await page.goto(origin + "slow/?lang=en#cut-124", { waitUntil: "domcontentloaded" });
    await phase("trio");
    const faceIds = await q(".ct-options canvas").evaluateAll((list) =>
      list.map((c) => {
        if (
          c.dataset.x ||
          !c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height)
            .data.some((v, i) => i % 4 === 0 && v > 130)
        )
          throw Error("Invalid early face");
        return Number(c.dataset.face);
      }),
    );
    assert.deepEqual(
      faceIds,
      cutLineup(
        seed,
        mask("124"),
        ids(mask("124")).map((id) => ({ id })),
      ).map((c) => c.id),
    );
    await press("ct-info");
    await q(".is-clear").waitFor();
    await key("Escape");
    await press("ct-tip");
    await q(".ct-options button").nth(faceIds.indexOf(result.id)).tap();
    await phase("reading");
    assert.equal(await q(".ct-chosen").count(), 1);
    assert.equal(await q(".sg-patch, [data-check=pass], [data-do=ct-test]").count(), 0);
  } finally {
    release();
    hold = null;
  }
  await mark("duet", mask("24"), "pass");
  console.log("Early vote · all three previews, rules and tip before the JPEG, proposal only afterwards.");

  // A blocked worker and missing sound output must not exclude the player.
  await page.addInitScript(() => {
    for (const api of ["Worker", "AudioContext"]) Object.defineProperty(window, api, { value: undefined });
  });
  await go("pt", "cut-124");
  const trio = await ballot("124");
  await key("Space");
  assert.match(await q(".ct-live").innerText(), /Sem som/);
  assert.ok(await q(".ct-hand").isHidden());
  await key("Space");
  await key(String.fromCharCode(97 + trio.right));
  await mark("duet", mask("24"), "pass");
  assert.deepEqual(errors, []);
  console.log("Fallback · keyboard duet with reduced motion, no worker and no Web Audio.");
} finally {
  await browser.close();
}
