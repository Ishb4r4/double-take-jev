// Check the user's complete route, including the actual browser WAV
// download and two fresh receivers. No shared page state or account.
import { chromium, firefox, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { hearEncore } from "../src/hear-encore.mjs";
import { drumEvents, hearBeat } from "../src/beat.mjs";
import { readWav } from "../src/listen.mjs";
import { hearCut } from "../src/cut.mjs";
import { rate, loopSeconds } from "../src/music.mjs";

const root = "https://recital.test/";
const engine = process.env.DT_BROWSER || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    engine === "webkit"
      ? process.env.WEBKIT_PATH
      : engine === "chromium"
        ? process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined)
        : undefined,
});
const scope = await mkdtemp(join(tmpdir(), "dt-duet-"));
const report = JSON.parse(await readFile("example/receipt.json"));
const { result, seed } = report;
const [a, , b] = result.word,
  base = [null, null, b, null],
  other = [a, null, null, null],
  combined = [a, null, b, null];
const errors = [];
const bttn = (page, id) => page.locator('[data-do="' + id + '"]');
const act = (page, id) => bttn(page, id).tap();
const key = (page, id) => bttn(page, id).press("Enter");
const phase = (page, id) => page.locator('.ct[data-phase="' + id + '"]').waitFor();
const fresh = async (path, lang, reduce) => {
  const p = await browser.newPage({
    viewport: { width: 360, height: 680 },
    reducedMotion: reduce ? "reduce" : "no-preference",
    hasTouch: true,
    isMobile: engine !== "firefox",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(11000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    const url = r.request().url(),
      f = url.slice(root.length).split(/[?#]/)[0] || "index.html";
    if (
      !url.startsWith(root) ||
      ![
        "puzzle.jpg",
        "index.html",
        "example/Receiver.html",
        "assets/biti.webp",
        "assets/biti.gif",
        "assets/solid.webp",
      ].includes(f)
    ) {
      errors.push(url);
      return r.abort();
    }
    return r.fulfill({ path: f });
  });
  await p.addInitScript(() => {
    // Record starts and cancellations of real Web Audio sources. Check
    // positions against the drum score, independently of visual feedback.
    window.notes = [];
    const proto = AudioBufferSourceNode.prototype,
      start = proto.start,
      stop = proto.stop;
    const records = new WeakMap();
    proto.start = function (at, ...rest) {
      const row = { at, length: this.buffer?.length };
      window.notes.push(row);
      records.set(this, row);
      return start.call(this, at, ...rest);
    };
    proto.stop = function (when) {
      const item = records.get(this);
      if (item) item.stop = when ?? this.context.currentTime;
      return stop.call(this, when);
    };
  });
  const receiver = path === "reader";
  await p.goto(
    root + (receiver ? "example/Receiver.html" : "") + "?lang=" + lang + (receiver ? "" : "#" + path),
  );
  return p;
};
const save = async (p, id) => {
  const [file] = await Promise.all([p.waitForEvent("download"), act(p, id)]);
  try {
    return await readFile(await file.path());
  } finally {
    await file.delete();
  }
};
const input = (p, buffer) =>
  p
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: "untitled.wav", mimeType: "audio/wav", buffer });
const read = (bytes) => {
  const { pcm, hz } = readWav(bytes);
  return hearEncore(pcm, hz);
};
const grid = (p) =>
  p.locator(".ct-drumdots i").evaluateAll((list) => list.map((el) => +el.classList.contains("hit")).join(""));
const summary = (rhythm) => ({ word: combined, parts: [base, other, combined], seed, rhythm });
try {
  for (const lang of ["pt", "en"]) {
    const reduce = lang === "en";
    const game = await fresh(reduce ? "cut-124-b00" : "cut-124", lang, reduce);
    await phase(game, "trio");
    await act(game, "ct-play"); // Activates sound on a user gesture.
    await act(game, "ct-choose" + result.id);
    await phase(game, "duet");
    if (reduce) await key(game, "ct-play");
    await game.locator(".ct-drum").waitFor();
    if (lang === "pt") {
      // The bird is always dancing. Touch the centre of its stationary
      // turntable, just as a player would on a moving frame.
      const box = await game.locator(".ct-bow").boundingBox();
      await game.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else await game.locator(".ct-drum").tap();
    const rhythm = await grid(game);
    assert.equal(rhythm.replaceAll("0", ""), "1");
    const recent = await game.evaluate(() => window.notes);
    const origin = recent.findLast((n) => n.length === 207360)?.at;
    assert.ok(Number.isFinite(origin));
    for (const hit of drumEvents(rhythm)) {
      // Every hit of the future joint phrase is scheduled against the
      // same origin. A gesture can replace a previously scheduled rest.
      const at = origin + loopSeconds + hit.at / rate;
      const voice = recent.filter(
        (n) =>
          n.length === Math.round(0.054 * rate) &&
          Math.abs(at - n.at) < 1 / rate &&
          (n.stop === undefined || n.stop > at),
      );
      assert.equal(voice.length, 1, "missing or doubled future percussion at " + at);
    }
    await act(game, "ct-play");
    const latest = await save(game, "ct-save");
    assert.equal(latest.length, 44 + 2 * 2 * loopSeconds * rate);
    assert.deepEqual(read(latest), summary(rhythm));
    await act(game, "ct-pass");
    await act(game, "clip-remove");
    for (const i of [1, 3, 5]) await act(game, "clip-tap" + i);
    const invite = readWav(await save(game, "clip-wav"));
    assert.equal(hearBeat(invite.pcm, invite.hz), "01010100");
    assert.deepEqual(hearCut(invite.pcm, invite.hz), { word: other, seed });
    await act(game, "close");
    const duet = await save(game, "ct-save");
    assert.deepEqual(read(duet), summary("01010100"));
    assert.ok(!duet.equals(latest), "Grid changes must reach the arrangement");
    await game.close();

    const rec = await fresh("reader", lang, true);
    await input(rec, duet);
    await rec.locator(".readout").waitFor();
    assert.equal(await rec.locator(".readout .line b").count(), 3);
    assert.equal(await rec.locator(".drum-taps .tap-1").count(), 3);
    assert.equal(await rec.locator(".rests-link").count(), 0);
    await act(rec, "play");
    await rec.waitForFunction(() => /Stop|Parar/.test(document.querySelector(".play").textContent));
    await act(rec, "verify");
    await rec.locator(".locator.ok").waitFor();
    assert.match(await rec.locator(".rests-link").getAttribute("href"), /#cut-234-b54$/);
    await rec.close();
    const one = await fresh("mix", lang, true);
    await input(one, duet);
    await phase(one, "proposed");
    assert.equal(await one.locator(".ct-pad:disabled").count(), 4);
    await act(one, "ct-play");
    await one.locator(".ct-drum").waitFor();
    await act(one, "ct-test");
    await phase(one, "duet");
    await act(one, "ct-play");
    assert.match(await one.locator(".ct-tag").textContent(), /Confirm(ad[oa]|ed)/);
    assert.equal(await one.locator(".ct-stage").getAttribute("data-check"), "pass");
    const again = await save(one, "ct-save");
    assert.ok(duet.equals(again), "Changing device changed the WAV");
    await act(one, "ct-play");
    await one.locator(".ct-drum").waitFor();
    assert.equal(await grid(one), "01010100");
    await act(one, "ct-pass");
    await one.waitForFunction(() => document.querySelector("textarea").value.includes("#cut-234-b54"));
    await one.close();
    const path = join(scope, lang + ".wav");
    await writeFile(path, duet);
    function cli() {
      return spawnSync(process.execPath, ["scripts/listen.mjs", path], { encoding: "utf8" });
    }
    const run = cli();
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /01010100/);
    assert.match(run.stdout, /1176 599/);
    const tampered = Buffer.from(duet);
    tampered.fill(0, 44 + 2 * rate * 0.3, 44 + 2 * rate * 0.5);
    await writeFile(path, tampered);
    assert.notEqual(cli().status, 0);
    const altered = await fresh("reader", lang, true);
    await input(altered, tampered);
    await altered.waitForFunction(() => /8[.,]64/.test(document.querySelector(".message").textContent));
    assert.equal(await altered.locator(".crop").count(), 0);
    await altered.close();
    console.log(
      lang,
      "· complete 8.64 s WAV includes the latest live tap and edited grid, reproduces in Remix, CLI and the separate receiver. Truncated solos refused.",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await rm(scope, { recursive: true, force: true });
}
