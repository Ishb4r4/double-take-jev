// Hosted-domain fixture. Intercept *every* request locally. Test the
// actual share URL logic without contacting production, X or a model.
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright-core";
import { hiddenAlbum, pack } from "../src/records.mjs";
import { pressAlbum, waveFile } from "../src/music.mjs";
import { encode } from "../src/code.mjs";
import { resolve } from "node:path";

const report = JSON.parse(await readFile("example/receipt.json"));
const album = hiddenAlbum(report, report.seed ^ 9);
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
          args: ["--enable-unsafe-swiftshader"],
        });
const root = "https://ishb4r4.github.io/double-take-jev/";
const files = {
  "": "text/html",
  "puzzle.jpg": "image/jpeg",
  "assets/plates.bin": "application/octet-stream",
  "assets/solid.webp": "image/webp",
  "assets/biti.webp": "image/webp",
  "assets/biti.gif": "image/gif",
  "example/Receiver.html": "text/html",
};
const inbox = [],
  errors = [];
try {
  const p = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: "no-preference",
  });
  p.setDefaultTimeout(9000);
  await p.route("**/*", async (r) => {
    const u = r.request().url(),
      f = u.slice(root.length).split(/[?#]/)[0];
    if (!u.startsWith(root) || !Object.hasOwn(files, f)) {
      errors.push("Unexpected request: " + u.slice(0, 85));
      return r.abort();
    }
    inbox.push(f);
    return r.fulfill({ body: await readFile(f || "index.html"), contentType: files[f] });
  });
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    // Private test clipboard. Never reads or writes the OS clipboard.
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (s) => {
          window.transfer = s;
        },
      },
    });
  });
  const see = (s) => p.locator(s).first().waitFor({ state: "visible" }),
    btn = (id) => p.locator('[data-do="' + id + '"]').first(),
    tap = (id) => btn(id).tap();
  const txt = (s) => p.locator(s).first().textContent();
  const go = async (route) => {
    await p.goto(root + "?lang=en#" + route);
    await see("main section");
    await p.evaluate(() => document.fonts.ready);
  };
  const expectGif = async (ext) =>
    p.waitForFunction(
      (x) =>
        document.querySelector(".dg-biti")?.src.endsWith(x) &&
        document.querySelector(".dg-biti")?.naturalWidth > 0,
      ext,
    );
  const shot = async (id) => {
    if (process.env.QA_SHOTS)
      await p.screenshot({ path: resolve(process.env.QA_SHOTS, id + ".png"), fullPage: true });
  };
  await go("dig");
  await see(".dg-coach img");
  assert.equal(await btn("dig-check").isDisabled(), true);
  assert.ok(!inbox.includes("assets/biti.gif"));
  await tap("dig-hint");
  assert.equal(await p.locator(".dg-disc:not(.dg-out)").count(), 3);
  await tap("lang");
  await tap("dig-hint");
  assert.equal(await p.locator(".dg-target .dg-lit").count(), 2);
  assert.equal(await btn("dig-hint").isDisabled(), true);
  await p.keyboard.press("7");
  await see(".dg-audible");
  await tap("dig-check");
  await see(".dg-win");
  await expectGif(".gif");
  await shot("biti-groove");
  assert.equal(await btn("dig-duet").getAttribute("aria-pressed"), "true");
  await p.waitForFunction(() => document.querySelector(".dg-hint").textContent.includes("Depois"));
  await expectGif(".webp");
  await p.waitForFunction(() => document.querySelector(".dg-hint").textContent.includes("★★★"));
  assert.match(await txt(".dg-hint"), /AACA.*AABA/);
  await tap("dig-duet");
  await tap("sound");
  assert.equal(await btn("dig-duet").getAttribute("aria-pressed"), "false");
  await tap("proof");
  await see(".session-word");
  assert.match(await txt(".session-word"), /A A B A.*A A C A/);
  assert.equal(await p.locator('dialog a[href*="Receiver.html"]').count(), 1);
  await tap("close");
  await tap("dig-reveal");
  await see(".dg-disc");
  assert.equal(await p.locator(".dg-disc img").count(), 9);
  await tap("disc3");
  assert.equal(await p.locator(".dg-audible").count(), 0);
  await tap("dig-link");
  await tap("sl-link");
  const url = await p.evaluate(() => window.transfer);
  assert.equal(url, root + "#" + pack(album));
  await tap("sl-alt");
  const alt = await p.evaluate(() => window.transfer);
  assert.match(alt, /07 AACA/);
  assert.ok(!alt.includes("1176"));
  await tap("sl-post");
  assert.ok((await p.evaluate(() => window.transfer)).endsWith(url));
  await tap("close");
  await tap("dig-more");
  await see(".dg-disc");
  await p.goto(url);
  await see(".dg-disc");
  assert.equal((await p.locator(".dg-word").allTextContents())[6], "AACA");
  await tap("disc6");
  await tap("dig-check");
  await see(".dg-win");
  await p.emulateMedia({ reducedMotion: "reduce" });
  const gifs = inbox.filter((k) => k.endsWith(".gif")).length;
  await go("dig");
  await tap("disc6");
  await tap("dig-check");
  await see(".dg-win");
  await expectGif(".webp");
  assert.equal(inbox.filter((k) => k.endsWith(".gif")).length, gifs);
  await go("mix");
  const wrong = encode(report.deck.rounds, (report.result.id + 1) % 9);
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "album.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from(waveFile(pressAlbum(album, report.seed, wrong))),
    });
  await p.waitForFunction(() => document.querySelector(".mx-toast")?.textContent.includes("bass"));
  assert.equal(await p.locator(".dg-disc").count(), 0);
  await p.locator("input[type=file]").setInputFiles("example/Hidden-Tracks.wav");
  await see(".dg-disc");
  assert.equal(await p.locator(".dg-disc").count(), 9);
  await p.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { configurable: true, value: undefined });
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw Error("storage unavailable");
      },
    });
  });
  await p.goto(root + "?lang=en&quiet=1#dig");
  await see(".dg-disc");
  assert.ok(await btn("dig-ear").isDisabled());
  await tap("disc6");
  await tap("dig-check");
  await see(".dg-win");
  assert.ok(!(await btn("dig-duet").count()));
  await tap("echo");
  await tap("ec-silent");
  await see('[data-phase="answer"]');
  for (const key of "aaba") await p.keyboard.press(key);
  await see('[data-phase="success"]');
  assert.deepEqual(errors, []);
  assert.ok(!inbox.includes("assets/plates.bin"));
  console.log(
    "Biti, two hints, game keys, before/after duet, mute, three stars, proof, album link, alternate bass rejection, no-motion, no storage and sound-free play passed.",
  );
} finally {
  await browser.close();
}
