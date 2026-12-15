// Release acceptance suite. HTTP requests are served by an in-process
// fixture, using the local hosted edition. No calls to the live site.
import { chromium, firefox, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { strict as assert } from "node:assert";
import sharp from "sharp";
import { ticket, parseTicket } from "../web/invite.js";
import { deal, decode, encode } from "../src/code.mjs";
import { duelCase } from "../web/duel.js";
const executablePath =
  process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({ executablePath, args: ["--enable-unsafe-swiftshader"] });
import { createServer } from "node:http";
const offline = pathToFileURL(resolve("example/Double-Take.html")).href;
const files = {
  "": "text/html",
  "assets/plates.bin": "application/octet-stream",
  "assets/biti.webp": "image/webp",
  "assets/biti.gif": "image/gif",
  "assets/solid.webp": "image/webp",
  "puzzle.jpg": "image/jpeg",
  "example/Double-Take.html": "text/html",
};
const errors = [],
  hits = [];
let corrupt = false;
const server = createServer(async (req, res) => {
  const name = req.url.slice(1).split("?")[0];
  if (!Object.hasOwn(files, name)) {
    res.writeHead(404);
    res.end();
    return;
  }
  hits.push(name);
  const body = await readFile(name || "index.html");
  if (corrupt && name === "assets/plates.bin") body[3000] ^= 1;
  res.writeHead(200, { "Content-Type": files[name], "Cache-Control": "no-store" });
  res.end(body);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port + "/";
async function fixture(lang) {
  const p = await browser.newPage({
    locale: lang,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(5500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    if (r.request().url().startsWith(origin)) return r.continue();
    errors.push(r.request().url());
    return r.abort();
  });
  return p;
}
try {
  const p = await fixture("pt-BR");
  const el = (name) => p.locator('[data-do="' + name + '"]').first(),
    press = (name) => el(name).click(),
    key = (k) => p.keyboard.press(k);
  const visible = (s) => p.locator(s).first().waitFor({ state: "visible" });
  const text = (s) => p.locator(s).first().textContent();
  const noOverflow = async () => {
    assert.equal(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll("main button,main h2")).every(
            (b) =>
              b.getBoundingClientRect().left >= -0.5 && b.getBoundingClientRect().right <= innerWidth + 0.5,
          ),
      ),
      true,
      p.url(),
    );
  };
  const demo = async (id) => {
    if (process.env.QA_SHOTS)
      await p.screenshot({ path: resolve(process.env.QA_SHOTS, id + ".png"), fullPage: true });
  };
  await p.goto(origin);
  await visible("h1");
  assert.equal(await p.locator("html").getAttribute("lang"), "pt-BR");
  assert.ok(!hits.includes("assets/plates.bin"));
  await press("about");
  const [download] = await Promise.all([p.waitForEvent("download"), p.locator(".offline-get").click()]);
  assert.deepEqual(await readFile(await download.path()), await readFile("example/Double-Take.html"));
  await press("close");
  corrupt = true;
  await press("match");
  await visible("[data-do=retry-files]");
  corrupt = false;
  await press("retry-files");
  await visible(".vs-row");
  const play = async (seq) => {
    for (const k of seq) await key(k);
    await visible(".vs-end");
  };
  await key("a");
  await press("lang");
  await key("b");
  await press("vs-undo");
  await play("aba8");
  assert.match(await text(".vs-line"), /5\/5/);
  await demo("correct");
  await press("bit0");
  assert.match(await text(".vs-feedback"), /Repaired/);
  await press("bit1");
  assert.match(await text(".vs-feedback"), /Vetoed/);
  await press("vs-reset");
  assert.match(await text(".vs-feedback"), /Confirmed/);
  await press("vs-again");
  await play("caba8");
  assert.match(await text("h2"), /fixed/);
  await press("vs-song");
  await visible(".mx-key");
  assert.equal((await p.locator(".mx-key strong").allTextContents()).join(""), "CABA");
  assert.match(await text(".mx-verdict"), /CABA.*AABA/);
  await press("mx-reset");
  assert.equal((await p.locator(".mx-key strong").allTextContents()).join(""), "AABA");
  await press("home");
  await press("match");
  await visible(".vs-row");
  await play("ccba8");
  assert.match(await text("h2"), /vetoed/);
  await press("vs-again");
  await play("aaba1");
  assert.match(await text("h2"), /vetoed/);
  await press("home");
  await press("match");
  await visible(".vs-row");
  assert.equal(hits.filter((k) => k === "assets/plates.bin").length, 2);
  console.log(
    "Hosted fixture: lazy download, corrupt file veto + retry, cache, language, undo, fast keys, position veto, simulator, offline download passed.",
  );
  await press("home");
  await press("game");
  await press("ready");
  const choose = async (id, lie) => {
    const idx = await p
      .locator('.rows [data-piece="' + id + '"]')
      .evaluate((e) => +e.closest("button").dataset.do.slice(-1));
    await key("abc"[(idx + Number(lie)) % 3]);
  };
  await choose(3, false);
  await choose(3, true);
  await p.reload();
  await visible(".rows");
  assert.match(await text("#classic-step"), /3/);
  await choose(3, false);
  await choose(3, false);
  await visible(".classic-invite");
  await demo("classic");
  await press("undo");
  await choose(3, false);
  await press("invite");
  await visible(".dt-sealed");
  await demo("sealed");
  const ticketURL = p.url();
  const invite = parseTicket(new URL(ticketURL).hash.slice(1));
  assert.deepEqual(decode(deal(invite.seed).rounds, invite.answers).id, 3);
  await press("lang");
  assert.ok(await el("unseal").isVisible());
  const [card] = await Promise.all([p.waitForEvent("download"), press("friend-card")]);
  const img = sharp(await card.path());
  const meta = await img.metadata();
  assert.equal(meta.width, 1080);
  assert.equal(meta.height, 1350);
  if (process.env.QA_SHOTS) await img.resize(480).png().toFile(resolve(process.env.QA_SHOTS, "puzzle.png"));
  assert.equal(await el("friend-link").count(), 0);
  await press("unseal");
  await visible(".dt-board");
  await press("lang");
  const clues = await p
    .locator(".dt-row")
    .evaluateAll((all) =>
      all.map((r) => Array.from(r.querySelectorAll(".dt-gem"), (g) => +g.dataset.do.slice(4))),
    );
  assert.deepEqual(
    clues,
    deal(invite.seed).rounds.map((rows, i) => rows[invite.answers[i]]),
  );
  await press("pick3");
  await press("bluff1");
  await press("accuse");
  await visible(".dt-win");
  await demo("win");
  assert.equal(await p.evaluate(() => localStorage.getItem("double-take.duel.v1")), null);
  await press("memory");
  await press("flip0");
  assert.equal(await p.locator(".dt-gem").count(), 3);
  await press("flip1");
  assert.equal(await p.locator(".dt-gem").count(), 3);
  await press("daily");
  await visible(".dt-board");
  await press("clue");
  await press("clue");
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem("double-take.duel.v1")));
  const puzzle = duelCase(d.seed);
  await press("bluff" + puzzle.lie);
  await press("accuse");
  await visible(".dt-win");
  await p.reload();
  await visible(".dt-win");
  await press("rematch");
  await visible(".dt-board");
  await p.goto(origin + "#lie-abcdef-aa");
  await visible("[role=alert]");
  await p.goto(ticketURL);
  await visible(".dt-sealed");
  await noOverflow();
  console.log(
    "Friend challenge: resume, replay, preserved clues, anonymous PNG, invalid invitation, memory, hints, saved daily and rematch passed.",
  );
  await p.goto(offline + "?lang=pt#game");
  await press("ready");
  for (let i = 0; i < 4; i++) await choose(5, i < 2);
  await press("check-pick");
  await press("actual5");
  assert.equal(await p.locator(".result-code .changed").count(), 2);
  await press("retry");
  await visible(".grid-pick");
  await press("video");
  const field = p.locator("input#word");
  for (const v of ["cabca", "cabx", "(CABC)", "Olá, CABC"]) {
    await field.fill(v);
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    assert.equal(await p.locator(".reply").count(), 0);
  }
  await field.fill("c-a b,c");
  assert.match(await text(".reply h3"), /02/);
  await press("erase");
  assert.equal(await field.inputValue(), "CAB");
  await press("close");
  await p.goto(offline + "?lang=en#match");
  await visible(".vs-row");
  await play("aaba8");
  await p.goto(pathToFileURL(resolve("index.html")).href + "?lang=pt#duel");
  await visible(".dt-board");
  assert.ok(p.url().includes("Double-Take.html"));
  console.log(
    "Offline: two-error diagnosis, same-board repeat, typo handling, match and file redirect passed.",
  );
  const sizes = [
    [320, 568],
    [360, 740],
    [375, 667],
    [390, 844],
    [428, 926],
    [540, 720],
    [768, 1024],
    [820, 880],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [568, 320],
    [844, 390],
  ];
  let checks = 0;
  const layouts = async (label) => {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      try {
        await noOverflow();
      } catch (e) {
        console.error(label, width, height);
        throw e;
      }
      checks++;
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  for (const lang of ["en", "pt"]) {
    await p.goto(offline + "?lang=" + lang + "#match");
    await visible(".vs-row");
    await layouts("strips");
    for (const k of "aaba") await key(k);
    await visible(".vs-atlas");
    await layouts("atlas");
    await key("8");
    await visible(".vs-end");
    await layouts("result");
    await press("duel");
    await visible(".dt-board");
    await layouts("duel");
    await p.goto(offline + "?lang=" + lang + "#" + ticket(invite));
    await visible(".dt-sealed");
    await layouts("invite");
  }
  console.log(checks, "new viewport / language combinations passed.");
  assert.deepEqual(errors, []);
} finally {
  server.close();
  await browser.close();
}
