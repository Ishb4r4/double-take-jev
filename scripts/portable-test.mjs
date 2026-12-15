// Verify the click path against the offline builder and test the generated
// HTML in a fresh context with every non-local network request blocked.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { chromium, firefox, webkit } from "playwright-core";
import { offlineEdition, offlineSources } from "../src/portable.mjs";
const engine = process.env.DT_BROWSER || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath:
    process.env[engine.toUpperCase() + "_PATH"] ||
    (engine === "chromium" && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
const origin = "https://portable.test/";
const dir = await mkdtemp(join(tmpdir(), "game-offline-"));
try {
  const html = await readFile("index.html", "utf8");
  const { edition } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
  const files = await Promise.all(offlineSources.map((p) => readFile(p)));
  const expected = Buffer.from(await (await offlineEdition(files, edition)).arrayBuffer());
  await assert.rejects(offlineEdition([files[0], files[2], files[1]], edition));
  const errors = [],
    fetched = [];
  const options = {
    viewport: { width: 375, height: 720 },
    hasTouch: true,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  };
  const page = await browser.newPage(options);
  page.setDefaultTimeout(11500);
  page.on("pageerror", (e) => errors.push(e.message));
  let invalid = true;
  await page.route(/^https?:/, (r) => {
    const url = r.request().url(),
      path = url.slice(origin.length).split(/[?#]/)[0] || "index.html";
    if (
      !url.startsWith(origin) ||
      !["index.html", "puzzle.jpg", "assets/biti.webp", "assets/solid.webp", ...offlineSources].includes(path)
    ) {
      errors.push(url);
      return r.abort();
    }
    if (offlineSources.includes(path)) fetched.push(path);
    if (invalid && path.endsWith("pt.mp4")) return r.fulfill({ body: files[1], contentType: "video/mp4" });
    return r.fulfill({ path });
  });
  await page.goto(origin + "?lang=pt#about");
  const build = page.locator(".portable-film");
  await build.waitFor();
  assert.equal(fetched.length, 0);
  await build.tap();
  await page.waitForFunction(() => document.querySelector(".portable-film").textContent.includes("novo"));
  invalid = false;
  await build.tap();
  await page.waitForFunction(() => document.querySelector(".portable-film").textContent.includes("MB"));
  const [item] = await Promise.all([page.waitForEvent("download"), build.tap()]);
  const bytes = await readFile(await item.path());
  assert.equal(item.suggestedFilename(), "Double-Take-5.html");
  assert.ok(bytes.equals(expected), "Browser and CLI movie editions differ");
  assert.equal(fetched.length, 6);
  await page.close();
  const file = join(dir, "moved.html");
  await writeFile(file, bytes);
  const device = await browser.newPage({ ...options, offline: true });
  device.setDefaultTimeout(12500);
  device.on("pageerror", (e) => errors.push(e.message));
  const actualFile = process.env.DT_FILE === "1" || engine === "firefox";
  await device.route(/^https?:/, (r) => {
    if (!actualFile && r.request().isNavigationRequest() && r.request().url().startsWith(origin))
      return r.fulfill({ path: file });
    errors.push("offline request " + r.request().url());
    return r.abort();
  });
  for (const lang of ["pt", "en"]) {
    await device.goto((actualFile ? pathToFileURL(file).href : origin) + "?lang=" + lang + "#film");
    const act = async (id) =>
      device
        .locator('[data-do="' + id + '"]')
        .first()
        .tap();
    await device.locator("[data-do=film-solo]:visible").waitFor();
    assert.match(await device.locator(".fm-source").innerText(), /film/i);
    await act("film-solo");
    await device.locator(".so-grid button").first().waitFor();
    assert.equal(await device.locator(".so-grid button").count(), 9);
    await act("close");
    await act("film-pad1");
    await act("film-pad3");
    await act("film-verify");
    await device.locator("[data-do=film-third]").waitFor();
    await act("film-vote");
    await device.locator(".ct[data-phase=trio]").waitFor();
  }
  assert.deepEqual(errors, []);
  console.log(
    engine,
    actualFile ? "file" : "isolated HTML",
    "· wrong film refused, retry, verified download, offline EN + PT film, 36 tiles, cuts and vote.",
  );
} finally {
  await browser.close();
  await rm(dir, { force: true, recursive: true });
}
