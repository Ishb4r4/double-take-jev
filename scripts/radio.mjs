// Test Web Audio with a virtual instrument. This fixture entirely replaces
// getUserMedia before the page loads. It never accesses a physical device.
import { chromium, firefox, webkit } from "playwright-core";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolve } from "node:path";

const html = await readFile("example/Receiver.html");
const sample = await readFile("example/One-Wrong-Note.wav");
const server = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
const browser =
  process.env.DT_BROWSER === "firefox"
    ? await firefox.launch({
        firefoxUserPrefs: { "media.cubeb.force_mock_context": true, "media.autoplay.default": 0 },
      })
    : process.env.DT_BROWSER === "webkit"
      ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
      : await chromium.launch({
          executablePath:
            process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port + "/";
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [],
    requests = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    requests.push(r.request().url());
    if (r.request().url().startsWith(origin)) return r.continue();
    return r.abort();
  });
  await p.addInitScript((base) => {
    window.sim = { count: 0, kind: "deny", tracks: [] };
    const sim = window.sim;
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        async getUserMedia(args) {
          sim.count++;
          sim.settings = args;
          if (sim.kind === "deny") throw new DOMException("No", "NotAllowedError");
          const ac = (sim.audio ??= new AudioContext());
          await ac.resume();
          const virtual = ac.createMediaStreamDestination();
          const stream = virtual.stream;
          sim.tracks.push(stream.getTracks()[0]);
          if (sim.kind === "delay") await new Promise((resolve) => (sim.give = resolve));
          if (sim.kind === "sample") {
            const src = ac.createBufferSource();
            src.buffer = await ac.decodeAudioData(Uint8Array.from(atob(base), (c) => c.charCodeAt(0)).buffer);
            src.connect(virtual);
            src.start(ac.currentTime + 0.78);
          }
          return stream;
        },
      },
    });
  }, sample.toString("base64"));
  const tap = (name) => p.locator('[data-do="' + name + '"]').tap();
  const see = (sel) => p.locator(sel).first().waitFor({ state: "visible", timeout: 9200 });
  const count = () => p.evaluate(() => window.sim.count);
  const kind = (k) => p.evaluate((k) => (window.sim.kind = k), k);
  const trace = async (name) => {
    if (process.env.QA_SHOTS)
      await p.screenshot({ path: resolve(process.env.QA_SHOTS, name + ".png"), fullPage: true });
  };
  const gone = () =>
    p.waitForFunction(
      () => !document.querySelector("dialog") && window.sim.tracks.every((t) => t.readyState === "ended"),
      null,
      { timeout: 3600 },
    );
  await p.goto(origin + "?lang=pt");
  await see("h1");
  assert.equal(await count(), 0);
  await tap("air");
  await see("dialog[open]");
  assert.equal(await count(), 0);
  await trace("air");
  await tap("air-start");
  await p.waitForFunction(() => document.querySelector(".air-text").textContent.includes("Sem acesso"));
  assert.equal(await count(), 1);
  await tap("air-end");
  await gone();
  await kind("delay");
  await tap("air");
  await tap("air-start");
  await p
    .waitForFunction(() => Boolean(window.sim.give), null, { timeout: 3800 })
    .catch(async (e) => {
      console.log(
        await p.evaluate(() => [
          window.sim.audio?.state,
          document.querySelector(".air-text")?.textContent,
          window.sim.count,
        ]),
      );
      throw e;
    });
  await tap("air-end");
  await p.evaluate(() => window.sim.give());
  await gone();
  await kind("silence");
  await tap("air");
  await tap("air-start");
  await see(".listening");
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await gone();
  assert.equal(await p.locator(".crop").count(), 0);
  await kind("sample");
  await tap("air");
  await tap("air-start");
  await see(".listening");
  await trace("air-on");
  await see(".crop");
  await gone();
  await trace("air-heard");
  assert.match(await p.locator(".readout").textContent(), /AACA → AABA/);
  assert.match(await p.locator(".loc").textContent(), /1176.*599/);
  assert.equal(await p.evaluate(() => window.sim.settings.video), false);
  await tap("verify");
  await see(".locator.ok");
  await tap("clear");
  if (!process.env.DT_FAST) {
    await kind("silence");
    await tap("air");
    await tap("air-start");
    await see(".listening");
    await p.waitForFunction(() => !document.querySelector(".listening"), null, { timeout: 17800 });
    assert.equal(await p.evaluate(() => window.sim.tracks.at(-1).readyState), "ended");
    await tap("air-end");
    await gone();
  }
  assert.deepEqual(errors, []);
  assert.ok(requests.every((x) => x === origin + "?lang=pt" || x === origin + "favicon.ico"));
  console.log(
    "Virtual audio input. Idle, denied, late grant, page hide, live stream, pixel check, cleanup" +
      (process.env.DT_FAST ? "" : ", 15s timeout") +
      " passed.",
  );
} finally {
  server.close();
  await browser.close();
}
