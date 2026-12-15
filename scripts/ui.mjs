// Scripted UX smoke test. No remote network, API key or Jev call needed.
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { decode, labels } from "../src/code.mjs";
import { audience } from "../web/video-code.js";
import sharp from "sharp";
import { unzipSync } from "fflate";

const dir = process.argv[2] ?? "example";
const app = await readFile(join(dir, "Double-Take.html"));
const serve = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(app);
});
serve.listen(0, "127.0.0.1");
await once(serve, "listening");
const url = "http://127.0.0.1:" + serve.address().port + "/";
const errors = [];
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    if (!req.url().startsWith(url) && !req.url().startsWith("data:") && !req.url().startsWith("blob:"))
      errors.push("Unexpected network request");
  });
  const button = (name) => page.locator('[data-do="' + name + '"]').first();
  const click = async (name) => button(name).click();
  const read = async (selector) => page.locator(selector).textContent();
  const sizes = [
    [320, 568],
    [360, 780],
    [375, 667],
    [390, 844],
    [430, 932],
    [610, 920],
    [768, 1024],
    [820, 880],
    [870, 640],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [844, 390],
  ];
  for (const lang of ["pt", "en"]) {
    await page.goto(url + "?lang=" + lang);
    await page.waitForSelector("h1");
    await page.evaluate(() => document.fonts.ready);
    for (const section of ["home", "game", "ready", "hunt", "video", "lab", "proof", "inputs"]) {
      if (section === "inputs") await click("proof");
      if (section !== "home") await click(section);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const issues = await page.evaluate(() => {
          const root = document.querySelector("dialog[open]") || document.body,
            out = [];
          if (
            root === document.body &&
            (root.scrollHeight > innerHeight + 15 || root.scrollWidth > innerWidth)
          )
            out.push("scroll");
          for (const e of root.querySelectorAll(
            "button,h1,h2,.piece,.intro p,canvas,.coords,.player,.copy .description",
          )) {
            const rect = e.getBoundingClientRect();
            if (!rect.width || e.matches(".particles")) continue;
            if (
              rect.left < -0.5 ||
              rect.right > innerWidth + 0.5 ||
              (e.scrollWidth > e.clientWidth + 3 && !e.matches("canvas,.piece,.intro p,.description"))
            )
              out.push(e.className || e.tagName);
          }
          const buttons = [...root.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
          for (let i = 0; i < buttons.length; i++)
            for (let j = 0; j < i; j++) {
              const a = buttons[i],
                b = buttons[j];
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3
              )
                out.push("overlapping buttons");
            }
          return out;
        });
        assert.deepEqual(
          issues,
          [],
          lang + " " + section + " " + width + "x" + height + " " + issues.join(","),
        );
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      if (section === "ready") await click("home");
      if (["video", "lab", "proof", "inputs"].includes(section)) await click("close");
    }
  }
  console.log("Layout passed · 16 viewports × 8 screens × 2 languages");
  await click("home");
  await click("game");
  await click("ready");
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(135);
    const correct = await page
      .locator('[data-piece="3"]')
      .evaluate((e) => Number(e.closest("button").dataset.do.at(-1)));
    await page.keyboard.press(labels[(correct + (i === 1 ? 1 : 0)) % 3]);
  }
  assert.match(await read(".description"), /round 2/);
  assert.equal(await page.locator(".prize .piece").getAttribute("data-piece"), "3");
  await click("lang");
  assert.match(await read(".description"), /2ª/);
  await click("again");
  await click("ready");
  await click("undo");
  await page.waitForSelector(".grid-pick");
  await click("video");
  const input = page.locator("input#word");
  for (let n = 0; n < 81; n++) {
    const seq = n.toString(3).padStart(4, "0").split("").map(Number);
    const expected = decode(audience.rounds, seq);
    await input.fill(seq.map((v) => labels[v]).join(""));
    assert.equal(await page.locator(".reply img").getAttribute("alt"), "0" + (expected.id + 1));
    if (expected.corrected !== null)
      assert.ok((await read(".reply p")).includes(expected.corrected + 1 + "ª"));
  }
  await input.fill("cabc");
  await page.locator(".reply img").evaluate((e) => e.decode());
  async function download(name) {
    const [item] = await Promise.all([page.waitForEvent("download"), click(name)]);
    assert.equal(await item.failure(), null);
    return readFile(await item.path());
  }
  const card = await sharp(await download("card")).metadata();
  assert.deepEqual([card.width, card.height], [1200, 675]);
  const challenge = await sharp(await download("challenge")).metadata();
  assert.deepEqual([challenge.width, challenge.height], [1600, 2000]);
  await click("close");
  await click("home");
  await click("hunt");
  await page.locator(".track input").evaluate((e) => {
    e.value = 8;
    e.dispatchEvent(new Event("input"));
  });
  assert.ok((await read("h2")).includes("Quatro"));
  await click("finish");
  await click("proof");
  const original = JSON.parse(await download("json"));
  assert.deepEqual(original.location, { x: 1176, y: 599, w: 21, h: 30 });
  const snap = await sharp(await download("save-image")).metadata();
  assert.equal(snap.width, 1800);
  if (original.result.corrected === null) {
    await click("change0");
    assert.equal(await page.locator(".verdict.failed").count(), 0);
    await click("change1");
    assert.equal(await page.locator(".verdict.failed").count(), 1);
    await click("reset-word");
    assert.equal(await page.locator(".verdict.failed").count(), 0);
  }
  await click("inputs");
  await page.waitForSelector(".file-match.good");
  for (let i = 0; i < 4; i++) {
    await click("sheet" + i);
    assert.equal(await read(".strip.right b"), labels[original.result.word[i]]);
    assert.equal(await page.locator(".strip.off").count(), Number(original.result.corrected === i));
    assert.equal(await page.locator(".strip img").count(), 3);
  }
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator(".atlas-sheet i").count(), 1);
  await click("mask");
  assert.equal(await page.locator(".atlas-sheet i").count(), 0);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator(".strip.right").count(), 0);
  await click("mask");
  assert.equal(await page.locator(".strip.right").count(), 1);
  const zip = unzipSync(await download("archive"));
  assert.equal(Object.keys(zip).length, 17);
  for (const [path, bytes] of Object.entries(zip))
    assert.deepEqual(Buffer.from(bytes), await readFile(join(dir, path)), "Different evidence file " + path);
  await page.locator(".actual summary").click();
  assert.ok((await read(".actual div")).includes("Which of the three strips"));
  await page.locator('dialog [data-do="proof"]').click();
  await click("close");
  await click("original");
  const field = page.locator("dialog canvas");
  const bounds = await field.boundingBox();
  await field.click({ position: { x: (1186 / 1671) * bounds.width, y: (614 / 941) * bounds.height } });
  assert.match(await read(".feedback"), /Acertou/);
  await click("close");
  await click("lab");
  for (const [i, expected] of ["Logo encontrado", "Sem correspondência", "Mais de uma opção"].entries()) {
    await click("case" + i);
    await page.waitForSelector(".answer strong");
    assert.equal(await read(".answer strong"), expected);
  }
  await click("close");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url + "?lang=en");
  await page.waitForSelector("h1");
  await click("sound");
  await click("hunt");
  await page.waitForTimeout(650);
  const pos = () => page.locator("input[type=range]").evaluate((e) => Number(e.value));
  assert.ok((await pos()) > 0);
  await click("about");
  const paused = await pos();
  await page.waitForTimeout(140);
  assert.equal(await pos(), paused);
  await click("close");
  await page.waitForTimeout(350);
  assert.ok((await pos()) > paused);
  await click("finish");
  await click("home");
  await page.goto(url + "?lang=en#inputs");
  await page.waitForSelector(".file-match.good");
  await page.goto(url + "?lang=en#game");
  await page.waitForSelector(".grid-pick");
  assert.deepEqual(errors, []);
  console.log(
    "Interactions passed · 81 film words, keyboard lie, locale, undo, five downloads, 17 evidence files, scrubbing, manual lens, all blind tests, motion, pause and direct links",
  );
} finally {
  await browser?.close();
  serve.close();
}
