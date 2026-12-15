// Render an original Biti publicity poster + social preview using the
// locally bundled character, the scanned glyphs and the actual Jev rows.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
const dest = process.argv[2] || "media";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
});
const html = await readFile("example/Double-Take.html", "utf8");
const { report, coach, puzzle } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
await mkdir(dest, { recursive: true });
const bundle = await build({
  stdin: {
    contents: `export {drawCutKeys,drawBars} from "./src/print-cut.mjs";
export {drawBeat} from "./src/beat-print.mjs";export {sleeve} from "./src/banner.mjs";
export {receive} from "./web/receive.js";`,
    resolveDir: process.cwd(),
  },
  format: "iife",
  globalName: "Score",
  target: "es2022",
  bundle: true,
  write: false,
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html.split("</head>")[0] + "</head><body><canvas/></body>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const [wide, lang, file] of [
    [true, "en", "cover.jpg"],
    [true, "pt", "Capa-PT.jpg"],
    [false, "en", "Capa-EN.png"],
    [false, "pt", "Capa-PT.png"],
  ]) {
    const bytes = await page.evaluate(
      async ({ wide, lang, report, coach, puzzle }) => {
        const W = wide ? 1200 : 1080,
          H = wide ? 630 : 1350;
        const canvas = document.querySelector("canvas");
        canvas.width = W;
        canvas.height = H;
        const g = canvas.getContext("2d", { alpha: false });
        const tx = (e, b) => (lang === "pt" ? b : e);
        const mask = new Image(),
          board = new Image();
        mask.src = coach;
        board.src = puzzle;
        await Promise.all([
          document.fonts.load("700 90px Tight"),
          document.fonts.load("500 32px Plex"),
          mask.decode(),
          board.decode(),
        ]);
        const pink = "#ff5d9f",
          white = "#fff7f8",
          lime = "#d9ff7b",
          cyan = "#60dfff",
          tints = [pink, cyan, lime];
        const black = "#0a070d",
          tau = 2 * Math.PI;
        g.fillStyle = black;
        g.fillRect(0, 0, W, H);
        const light = (x, y, r, c) => {
          const halo = g.createRadialGradient(x, y, 0, x, y, r);
          halo.addColorStop(0, c);
          halo.addColorStop(1, "transparent");
          g.fillStyle = halo;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        };
        const a = wide ? 880 : 540,
          b = wide ? 315 : 732,
          rad = wide ? 274 : 317;
        light(a, b, rad * 1.94, "#9b185168");
        light(0, H, 0.59 * H, "#411e6349");
        g.save();
        g.globalAlpha = 0.12;
        for (let i = 0; i < 26; i++) {
          g.beginPath();
          g.arc(a, b, rad * (0.87 + i * 0.043), 0, tau);
          g.strokeStyle = i % 4 ? "#996384" : "#ff99c0";
          g.lineWidth = i % 3 ? 1 : 1.4;
          g.stroke();
        }
        g.restore();
        const name = (s, x, y, h, max, col = white, align = "left", mono = false) => {
          g.font = (mono ? "500 " : "705 ") + h + "px " + (mono ? "Plex" : "Tight");
          g.letterSpacing = (mono ? 1.5 : -h * 0.058) + "px";
          if (g.measureText(s).width > max) {
            const size = (h * max) / g.measureText(s).width;
            g.font = (mono ? "500 " : "705 ") + size + "px " + (mono ? "Plex" : "Tight");
          }
          g.fillStyle = col;
          g.textAlign = align;
          g.textBaseline = "middle";
          g.fillText(s, x, y, max);
        };
        const logo = (x, y, scale) => {
          g.save();
          g.translate(x, y);
          g.scale(scale, scale);
          g.fillStyle = pink;
          for (let i = 0; i < 2; i++) {
            g.beginPath();
            g.moveTo(27, 0);
            g.lineTo(12, -19);
            g.lineTo(0, -19);
            g.lineTo(13, 0);
            g.lineTo(0, 19);
            g.lineTo(12, 19);
            g.fill();
            g.translate(24, 0);
          }
          name("Double Take", 14, -1, 42, 295);
          g.restore();
        };
        const notes = (x, y, step) => {
          report.reading.rows.forEach((v, i) => {
            const X = x + step * i,
              h = 0.85 * step;
            g.beginPath();
            g.roundRect(X, y - h / 2, h, h, h * 0.21);
            g.strokeStyle = tints[v] + "a8";
            g.fillStyle = tints[v] + "19";
            g.lineWidth = 2;
            g.fill();
            g.stroke();
            name("ABC"[v], X + h * 0.5, y + 0.028 * h, h * 0.67, h * 0.64, tints[v], "center", true);
          });
        };
        const n = 216;
        for (let i = 0; i < n; i++) {
          const q = (i / n) * tau,
            th = i % 8 ? 2 : 4;
          const len =
            5 +
            Math.abs(Math.sin(q * 9) * 13 + Math.sin(q * 4) * 16 + Math.cos(q * 25) * 8) +
            Math.cos(q * 64) * 4;
          g.save();
          g.translate(a, b);
          g.rotate(q);
          g.fillStyle = i % 16 === 0 ? lime : i % 24 === 0 ? cyan : i % 3 ? "#f878b486" : "#ff5899cc";
          g.beginPath();
          g.roundRect(-th / 2, rad * 0.99, th, len, 1);
          g.fill();
          g.restore();
        }
        g.save();
        g.beginPath();
        g.arc(a, b, rad * 0.957, 0, tau);
        g.clip();
        const size = 2.045 * rad;
        g.drawImage(mask, a - size / 2, b - size * 0.483, size, size);
        g.restore();
        g.beginPath();
        g.arc(a, b, rad * 0.96, 0, tau);
        g.strokeStyle = "#f7509935";
        g.lineWidth = 2;
        g.stroke();
        if (wide) {
          logo(66, 65, 1);
          name("JEV × TYPESAFE", 539, 68, 18, 205, lime, "right", true);
          name(tx("Can you hear", "Dá pra ouvir"), 60, 161, 99, 494);
          name(tx("the logo?", "o logo?"), 60, 248, 106, 484, pink);
          const { left, top, scale } = Score.sleeve;
          const word = report.reading.rows.map((n, i) => (i === 2 ? n : null));
          g.save();
          g.translate(left, top);
          g.scale(scale, scale);
          Score.drawCutKeys(g, word);
          Score.drawBeat(g, "10110010");
          Score.drawBars(g, word, report.seed);
          g.restore();
          name(
            tx("HEAR THIS IMAGE   /   OPEN IN REMIX", "OUÇA ESTA IMAGEM   /   ABRA NO REMIX"),
            305,
            580,
            21,
            500,
            "#eedbec",
            "center",
            true,
          );
        } else {
          logo(64, 77, 1.1);
          name("JEV  /  TYPESAFE AI", 1010, 76, 26, 435, lime, "right", true);
          name(tx("Can you hear", "Você consegue"), 540, 191, 108, 914, white, "center");
          name(tx("the logo?", "ouvir o logo?"), 540, 311, 130, 950, pink, "center");
          notes(540 - ((4 - 0.15) * 104) / 2, 1169, 104);
          name(
            tx("9 RECORDS   /   ONE WRONG NOTE", "9 DISCOS   /   UMA NOTA ERRADA"),
            540,
            1284,
            32,
            965,
            white,
            "center",
            true,
          );
        }
        return canvas.toDataURL(wide ? "image/jpeg" : "image/png", 0.86).split(",")[1];
      },
      { wide, lang, report, coach, puzzle },
    );
    const buffer = Buffer.from(bytes, "base64");
    if (wide) {
      const got = await page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const result = await Score.receive(new Blob([data], { type: "image/jpeg" }), { cuts: true });
        return [result.cut.word, result.cut.seed, result.rhythm];
      }, bytes);
      if (
        JSON.stringify(got) !==
        JSON.stringify([report.reading.rows.map((n, i) => (i === 2 ? n : null)), report.seed, "10110010"])
      )
        throw Error("Cover could not be played");
    }
    await writeFile(join(dest, file), buffer);
    console.log(file, buffer.length);
  }
} finally {
  await browser.close();
}
