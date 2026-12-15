// End-to-end local fixture. Uses the same public UI with touch and keys,
// without contacting a service, sampling a microphone or enabling a camera.
import { strict as assert } from "node:assert";
import { chromium, firefox, webkit } from "playwright-core";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { labels } from "../src/code.mjs";
import { playlist, unpack, hiddenAlbum, pack } from "../src/records.mjs";
import { recover } from "../src/remix.mjs";
import { waveFile, rate, compose } from "../src/music.mjs";
import { listen, readWav } from "../src/listen.mjs";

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
const files = {
  "": "text/html",
  "puzzle.jpg": "image/jpeg",
  "assets/biti.webp": "image/webp",
  "assets/biti.gif": "image/gif",
  "assets/solid.webp": "image/webp",
  "assets/plates.bin": "application/octet-stream",
};
const server = createServer(async (req, res) => {
  const file = req.url.slice(1).split("?")[0];
  if (!Object.hasOwn(files, file)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": files[file] });
  res.end(await readFile(file || "index.html"));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port + "/";
const report = JSON.parse(await readFile("example/receipt.json"));
const errors = [];
const small = [390, 844],
  sizes = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [393, 852],
    [412, 732],
    [430, 932],
    [540, 720],
    [600, 800],
    [700, 950],
    [768, 1024],
    [820, 880],
    [870, 640],
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [568, 320],
    [667, 375],
    [844, 390],
    [932, 430],
    [960, 540],
  ];
const layoutErrors = [],
  long = [];
let checks = 0;
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/^https?:/, (r) => {
    if (r.request().url().startsWith(origin)) return r.continue();
    errors.push("Unexpected remote call");
    return r.abort();
  });
  const loc = (s) => p.locator(s).first(),
    button = (id) => loc('[data-do="' + id + '"]'),
    tap = (id) => button(id).tap(),
    key = (v) => p.keyboard.press(v);
  const see = (sel) => loc(sel).waitFor({ state: "visible" }),
    text = (sel) => loc(sel).textContent();
  const keys = async (w) => {
    for (const n of w) await key(labels[n].toLowerCase());
  };
  const goto = async (route, lang = "en") => {
    await p.goto(origin + "?lang=" + lang + "#" + route);
    await see("main section");
    await p.evaluate(() => document.fonts.ready);
  };
  const phase = (label) => see('[data-phase="' + label + '"]');
  const save = async (id) => {
    const [f] = await Promise.all([p.waitForEvent("download"), tap(id)]);
    return readFile(await f.path());
  };
  const upload = (buffer, type = "audio/wav", name = "renamed.wav") =>
    loc("input[type=file]").setInputFiles({ buffer, mimeType: type, name });
  const screen = ([width, height]) => p.setViewportSize({ width, height });
  const check = async (label) => {
    if (process.env.DT_FAST) return;
    for (const size of sizes) {
      await screen(size);
      const [issues, extra] = await p.evaluate(() => {
        const root = document.body,
          out = [];
        const buttons = [];
        if (root.scrollWidth > innerWidth) out.push("page width");
        for (const e of root.querySelectorAll(
          "button,main h1,main h2,.mx-verdict,.mx-caption,.mx-index,.ec-low,.mx-toast,.ec-shelf",
        )) {
          const r = e.getBoundingClientRect();
          if (!r.width || e.closest("dialog:not([open])")) continue;
          const name = e.dataset.do || e.className || e.tagName;
          if (r.left < -0.6 || r.right > innerWidth + 0.6 || e.scrollWidth > e.clientWidth + 4)
            out.push(name);
          if (e.tagName === "BUTTON") buttons.push([r, name]);
        }
        for (let i = 0; i < buttons.length; i++)
          for (let j = 0; j < i; j++) {
            const [a, m] = buttons[i],
              [b, n] = buttons[j];
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
            )
              out.push(m + "~" + n);
          }
        return [out, root.scrollHeight - innerHeight];
      });
      const prefix = label + "/" + size.join("x");
      if (issues.length) layoutErrors.push([prefix, ...issues]);
      if (extra > 3) long.push([prefix, extra]);
      checks++;
    }
    await screen(small);
  };
  const matrix = async () => {
    for (const lang of ["pt", "en"]) {
      await goto("mix", lang);
      await see(".mx-key");
      await check(lang + " mix");
      await tap("note2");
      await check(lang + " fixed");
      await tap("note1");
      await check(lang + " veto");
      await goto("dig", lang);
      await see(".dg-records");
      await check(lang + " dig");
      const records = hiddenAlbum(report, report.seed ^ 9);
      const idx = records.findIndex((w) => recover(report, w).accepted);
      await tap("disc" + ((idx + 2) % 9));
      await tap("dig-check");
      await check(lang + " wrong");
      await tap("disc" + idx);
      await tap("dig-check");
      await see(".dg-win");
      await check(lang + " solved");
      await goto("echo", lang);
      await phase("ready");
      await check(lang + " echo");
      await tap("ec-silent");
      await phase("answer");
      await check(lang + " answer");
      await keys([2, 2, 1, 0]);
      await phase("retry");
      await check(lang + " retry");
      await tap("ec-again");
      await phase("answer");
      await keys([0, 0, 1, 0]);
      await phase("success");
      await check(lang + " success");
      await p.evaluate(() => localStorage.clear());
    }
  };
  if (!process.env.DT_FAST) await matrix();
  if (!process.env.DT_LAYOUT) {
    await goto("mix");
    await tap("mx-play");
    await see(".mx-playing");
    await tap("sound");
    assert.equal(await p.locator(".mx-playing").count(), 0);
    await key("3");
    await see('[data-result="fixed"]');
    let data = await save("mx-save");
    const decoded = readWav(data);
    assert.deepEqual(listen(decoded.pcm, decoded.hz).word, [0, 0, 2, 0]);
    await tap("lang");
    await see('[data-result="fixed"]');
    await tap("note0");
    await see('[data-result="rejected"]');
    await tap("mx-reset");
    await see('[data-result="exact"]');
    await upload(data);
    await see('[data-result="fixed"]');
    assert.match(await text(".mx-toast"), /AACA/);
    await upload(Buffer.from(waveFile(new Float32Array(5 * rate))));
    await p.waitForFunction(() => document.querySelector(".mx-toast").textContent.includes("WAV"));
    assert.match(await text(".mx-verdict"), /AACA/);
    await tap("notes");
    await see("dialog[open]");
    await tap("close");
    await tap("echo");
    await phase("ready");
    await tap("ec-silent");
    await phase("watch");
    await tap("ec-pause");
    await phase("pause");
    await tap("ec-silent");
    await phase("answer");
    await key("b");
    await key("Backspace");
    await key("a");
    await tap("lang");
    await phase("answer");
    await tap("pad0");
    await tap("pad2");
    await tap("pad0");
    await phase("success");
    assert.match(await text(".ec-total"), /2 \/ 27/);
    const saved = () =>
      p.evaluate(() =>
        JSON.parse(
          localStorage.getItem(Object.keys(localStorage).find((k) => k.includes("double-take.echo"))),
        ),
      );
    const d = await saved(),
      expected = playlist(report, d.seed);
    await p.reload();
    await phase("ready");
    await tap("ec-start");
    for (let i = 1; i < 9; i++) {
      if (i > 1) await tap("ec-next");
      await phase("answer");
      if (i === 1) {
        await tap("ec-replay");
        await phase("answer");
        await keys(expected[i].word.map((n, j) => (j < 2 ? (n + 1) % 3 : n)));
        await phase("retry");
        await tap("ec-practice");
        await phase("answer");
      }
      await keys(expected[i].word);
      await phase("success");
      assert.equal((await saved()).tracks.length, i + 1);
    }
    await tap("ec-next");
    await phase("album");
    assert.equal(
      (await saved()).stars.reduce((a, b) => a + b),
      24,
    );
    await check("en album");
    await tap("lang");
    await check("pt album");
    const album = await save("ec-album");
    const { pcm, hz } = readWav(album);
    const sound = listen(pcm, hz, true).map((r) => r.word);
    assert.equal(sound.length, 9);
    await tap("mix");
    await upload(album);
    await see(".dg-records");
    assert.match(await text(".dg .eyebrow"), /9/);
    assert.deepEqual(unpack(report, new URL(p.url()).hash.slice(1)), sound);
    const idx = sound.findIndex((word) => recover(report, word).accepted);
    await tap("dig-ear");
    await tap("disc" + ((idx + 1) % 9));
    await tap("dig-check");
    await tap("lang");
    await key(String(idx + 1));
    await tap("dig-check");
    await see(".dg-win");
    await tap("dig-more");
    await see(".dg-records");
    const alt = unpack(report, new URL(p.url()).hash.slice(1));
    assert.ok(alt && pack(alt) === new URL(p.url()).hash.slice(1));
    await goto("dig-broken");
    await see("[role=alert]");
    await goto("echo");
    await phase("album");
    await tap("ec-ear");
    await phase("watch");
    await tap("sound");
    await phase("pause");
    await goto("lie-r53q9u-w1");
    await see(".dt-sealed");
    assert.doesNotMatch(await text(".dt-clue"), /Pass the phone/);
    await tap("unseal");
    await tap("pick1");
    await tap("bluff2");
    await tap("accuse");
    await see(".dt-win");
    console.log(
      "Audio, rejection, import, 9 records, album transfer, shared puzzle, old X invite and restart passed.",
    );
  }
  console.log(
    checks,
    "layouts",
    layoutErrors.length,
    "width/overlap problems",
    long.length,
    "vertical overflow",
  );
  if (layoutErrors.length) console.log("width", JSON.stringify(layoutErrors.slice(0, 60)));
  if (long.length) console.log("scroll", JSON.stringify(long.slice(0, 125)));
  assert.deepEqual(errors, []);
  assert.equal(layoutErrors.length, 0);
  assert.equal(long.length, 0);
} finally {
  server.close();
  await browser.close();
}
