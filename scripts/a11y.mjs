// Keyboard and accessible-name regressions. The match player below can
// only see the accessibility tree. It gets no receipt, row key or pixels.
// This is automated coverage, not an evaluation with a screen reader user.
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium, firefox, webkit } from "playwright-core";

const path = process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch()
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({ executablePath: path });
try {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = "https://double-take.test/";
  await page.route(/^https?:/, (r) => {
    const url = r.request().url();
    if (url.startsWith(origin + "?lang="))
      return r.fulfill({ path: process.argv[2] ?? "example/Double-Take.html", contentType: "text/html" });
    errors.push(url);
    return r.abort();
  });
  const go = async (path, lang = "en") => {
    await page.goto(origin + "?lang=" + lang + "#" + path);
    await page.locator(`#app[data-page="${path}"] main h2`).first().waitFor();
  };
  const main = page.getByRole("main");
  const key = (name) => page.keyboard.press(name);
  const button = (name) => page.getByRole("button", { name });
  const click = (id) => page.locator(`[data-do="${id}"]`).first().click();
  async function visible(el) {
    await el.first().waitFor({ state: "visible" });
    assert.equal(await el.count(), 1);
  }
  // Both "cube" and "links" have distractors. Combine two shape features.
  for (const lang of ["pt", "en"]) {
    const pt = lang === "pt";
    const clue = pt ? /(?=[^,]*\belos\b)[^,]*\bcubo\b/ : /(?=[^,]*\blinks\b)[^,]*\bcube\b/;
    const target = pt ? /TypeSafe.*cubo.*elos/ : /TypeSafe.*cube.*links/;
    await go("match", lang);
    const answers = [];
    for (let i = 0; i < 5; i++) {
      await visible(page.getByRole("img", { name: target }));
      const choices = button(i === 4 ? /^(Posição|Position) \d, / : /^(Linha|Row) [ABC], /);
      assert.equal(await choices.count(), i === 4 ? 9 : 3);
      // A complete deck must be recoverable in order on every page.
      const fields = (
        await Promise.all(
          (await choices.all()).map(async (b) => {
            const label = (await b.ariaSnapshot()).match(/^- button "([^"]+)"/m)?.[1];
            assert.ok(label);
            return label.split(", ").slice(1);
          }),
        )
      ).flat();
      assert.equal(new Set(fields).size, 9);
      const selected = button(clue);
      await visible(selected);
      const selection = (await selected.ariaSnapshot()).match(/(?:Linha|Row|Posição|Position) ([ABC1-9]),/);
      assert.ok(selection);
      answers.push(selection[1]);
      await key(selection[1].toLowerCase());
    }
    await visible(page.getByRole("img", { name: /^(Você|You), .*5\/5$/ }));
    await visible(page.getByRole("img", { name: /^(Jev|Leitor|Reader), .*5\/5$/ }));
    const status = main.getByRole("status");
    assert.match(await status.ariaSnapshot(), clue);
    await click("bit0");
    assert.match(await status.ariaSnapshot(), /Corrigido|Repaired/);
    await click("bit1");
    assert.match(await status.ariaSnapshot(), /Vetado|Vetoed/);
    assert.doesNotMatch(await status.ariaSnapshot(), clue);
    const altered = answers.map((value, index) => (index < 2 ? "BCA"["ABC".indexOf(value)] : value));
    const trial = altered.slice(0, 4).join("");
    async function compareProof() {
      await main.locator("[data-do=proof]").click();
      assert.match(await page.locator(".pf-controls h3").innerText(), /simulação de linhas|row simulation/);
      assert.equal((await page.locator(".proof-tools .bits button").allInnerTexts()).join(""), trial);
      assert.match(await page.locator(".pf-controls .verdict").innerText(), /Recusado|Rejected/);
      await key("Escape");
    }
    await compareProof();
    // Two real input errors must produce the same result as editing two
    // letters in the simulator. Editing a copy never rewrites the score.
    await click("vs-again");
    for (const k of altered) await key(k.toLowerCase());
    await visible(page.getByRole("img", { name: /^(Você|You), .*3\/5$/ }));
    assert.match(await status.ariaSnapshot(), /Vetado|Vetoed/);
    await compareProof();
    await click("vs-reset");
    assert.match(await status.ariaSnapshot(), /Confirmado|Confirmed/);
    await visible(page.getByRole("img", { name: /^(Você|You), .*3\/5$/ }));
  }
  console.log(
    "Match · 5/5 from accessible descriptions in Portuguese and English, repair, veto, same trial in proof.",
  );

  await go("mix");
  const word = async () => (await main.locator(".mx-key strong").allTextContents()).join("");
  const original = await word();
  assert.equal(original.length, 4);
  for (let i = 0; i < 4; i++) {
    const before = "ABC"[("ABC".indexOf(original[i]) + 2) % 3];
    const expected = original.slice(0, i) + before + original.slice(i + 1);
    await key("Shift+Digit" + (i + 1));
    assert.equal(await word(), expected);
    await key("Digit" + (i + 1));
    assert.equal(await word(), original);
    await main.locator(".mx-key").nth(i).focus();
    await key("ArrowDown");
    assert.equal(await word(), expected);
    await key("ArrowUp");
    assert.equal(await word(), original);
  }
  await main.locator(".mx-turn").focus();
  await key("ArrowLeft");
  assert.match(await main.locator(".mx-toast").innerText(), new RegExp("Note 4.*" + original[3]));
  await key("ArrowRight");
  assert.match(await main.locator(".mx-toast").innerText(), new RegExp("Note 1.*" + original[0]));
  console.log("Remix · four shifted shortcuts, reverse and forward keys, spoken scrub feedback.");

  const stored = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("double-take:classic:1")));
  async function answer(lie) {
    const row = button(/^Row [ABC], .*?\b1\b/);
    await visible(row);
    const answer = (await row.ariaSnapshot()).match(/Row ([ABC]),/)[1];
    await key("abc"[("ABC".indexOf(answer) + Number(lie)) % 3]);
  }
  for (const submit of ["Enter", "Space"]) {
    await go("game");
    await key(submit);
    assert.equal(await stored(), null);
    for (let i = 0; i < 4; i++) {
      await answer(i === 1);
      if (i === 3) break;
      const step = await stored();
      assert.equal(step.answers.length, i + 1);
      if (i === 1) await page.reload();
      else {
        if (i === 0) await click("home");
        else await key("Escape");
        await click("game");
      }
      await visible(button(/^Row A,/));
      assert.deepEqual(await stored(), step);
    }
    await visible(button(/^Challenge a friend$/));
    assert.equal(await stored(), null);
    await key(submit);
    await page.waitForURL(/#lie-/);
  }
  await go("game");
  await key("Enter");
  for (let i = 0; i < 4; i++) await answer(false);
  await visible(button(/^Play again$/));
  await key("Space");
  await visible(button(/^Got it$/));
  const before = await main.locator(".grid-pick").ariaSnapshot();
  await key("Enter");
  for (let i = 0; i < 4; i++) await answer(i < 2);
  await click("check-pick");
  await key("1");
  await visible(button(/^Retry the same deal$/));
  await key("Enter");
  assert.equal(await main.locator(".grid-pick").ariaSnapshot(), before);
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw Error("Storage unavailable");
      },
    });
  });
  await page.reload();
  await visible(button(/^Got it$/));
  await key("Enter");
  await answer(false);
  await key("Escape");
  await click("game");
  await visible(button(/^Row A,/));
  assert.match(await main.ariaSnapshot(), /Round 2/);
  assert.deepEqual(errors, []);
  console.log(
    "Classic · Home, reload, Escape, storage disabled, Enter and Space match the visible invite, retry and replay actions.",
  );
  await page.close();
  if (!process.argv[2]) await slowBoard(browser);
} finally {
  await browser.close();
}

// A progressive JPEG can report its dimensions before it has pixels.
// Tap Classic while only the header and first scan of the photo are in
// flight. All nine symbols must eventually be painted, not placeholders.
async function slowBoard(browser) {
  const photo = await readFile("puzzle.jpg");
  const files = {
    "/": ["text/html", await readFile("index.html")],
    "/assets/biti.webp": ["image/webp", await readFile("assets/biti.webp")],
    "/assets/solid.webp": ["image/webp", await readFile("assets/solid.webp")],
  };
  const waiting = [];
  let held = true;
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    if (path === "/puzzle.jpg") {
      res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": photo.length });
      if (!held) return res.end(photo);
      res.write(photo.subarray(0, 8192));
      waiting.push(res);
      return;
    }
    if (!Object.hasOwn(files, path)) return res.writeHead(404).end();
    const [type, bytes] = files[path];
    res.writeHead(200, { "Content-Type": type }).end(bytes);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = "http://127.0.0.1:" + server.address().port + "/";
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  try {
    page.setDefaultTimeout(7500);
    await page.route(/^https?:/, (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const game = page.locator("main [data-do=game]").first();
    await game.waitFor();
    // WebKit may wait for the final scan to report the dimensions.
    const probe = await page.evaluateHandle(() => Object.assign(new Image(), { src: "puzzle.jpg" }));
    if (browser.browserType().name() !== "webkit")
      await page.waitForFunction((img) => img.naturalWidth > 0, probe);
    await game.click();
    assert.ok(waiting.length > 0);
    assert.equal(await probe.evaluate((img) => img.complete), false);
    held = false;
    for (const response of waiting) response.end(photo.subarray(8192));
    const pieces = page.locator(".grid-pick .piece img");
    await pieces.first().waitFor();
    const painted = await pieces.evaluateAll((images) =>
      Promise.all(
        images.map(async (img) => {
          await img.decode();
          const ctx = document.createElement("canvas").getContext("2d");
          ctx.drawImage(img, 0, 0, 32, 32);
          return (
            !img.src.startsWith("data:image/svg") &&
            ctx.getImageData(0, 0, 32, 32).data.some((v, i) => i % 4 !== 3 && v > 64)
          );
        }),
      ),
    );
    assert.deepEqual(painted, Array(9).fill(true));
    console.log("Hosted · all 9 symbols rendered after opening Classic on a partial JPEG.");
  } finally {
    await page.close();
    server.close();
    server.closeAllConnections();
  }
}
