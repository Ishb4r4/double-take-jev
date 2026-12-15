import { albumPCM } from "../src/flight.mjs";
import { build as bundle, transform } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { model } from "./mesh.mjs";
import { rect, digest } from "../src/vision.mjs";
import { zipSync } from "fflate";
import sharp from "sharp";
import { compose, waveFile } from "../src/music.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { listen } from "../src/listen.mjs";

const fonts = [
  ["Tight", "@fontsource-variable/inter-tight", "inter-tight-latin-wght-normal", "100 900"],
  ["Plex", "@fontsource/ibm-plex-mono", "ibm-plex-mono-latin-500-normal", "500"],
];
async function dataURL(path, type) {
  return "data:" + type + ";base64," + (await readFile(path)).toString("base64");
}
const safe = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
// Keep the actual PNGs together, including each strip's individual palette.
// The standalone player inspects and exports the same files.
export function evidenceArchive(report, assets, request) {
  const json = (obj) => Buffer.from(JSON.stringify(obj, null, 2) + "\n");
  const files = {
    "request.json": json(request),
    "receipt.json": json(report),
    "evidence.json": json(report.evidence),
  };
  for (const [name, hash] of Object.entries(report.assets)) {
    if (digest(assets[name]) !== hash) throw Error("Mismatched image " + name);
    files["plates/" + name + ".png"] = assets[name];
  }
  return Buffer.from(zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) }));
}
export async function build(source, report, dir, assets, request) {
  let head = "",
    licenses = "";
  for (const [family, folder, name, weight] of fonts) {
    const url = await dataURL("node_modules/" + folder + "/files/" + name + ".woff2", "font/woff2");
    head += `@font-face{font-family:${family};src:url(${url}) format('woff2');font-weight:${weight};font-display:swap}`;
    licenses += (await readFile("node_modules/" + folder + "/LICENSE", "utf8")) + "\n";
  }
  licenses += "\nfflate\n" + (await readFile("node_modules/fflate/LICENSE", "utf8"));
  licenses += "\ngifenc\n" + (await readFile("node_modules/gifenc/LICENSE.md", "utf8"));
  const styles = (
    await Promise.all(
      ["style", "classic", "duel", "match", "video", "music", "show"].map((n) =>
        readFile("web/" + n + ".css", "utf8"),
      ),
    )
  ).join("\n");
  const css = (await transform(styles, { loader: "css", minify: true, target: "es2022" })).code;
  const js = await bundle({
    entryPoints: ["web/main.js"],
    bundle: true,
    write: false,
    target: "es2022",
    minify: true,
    format: "iife",
  });
  const format = (await sharp(source.puzzle).metadata()).format;
  const packet = {
    report,
    archive: evidenceArchive(report, assets, request).toString("base64"),
    areas: source.icons.map((icon) => Object.values(rect(icon))),
    model: model(),
    coach: await dataURL("assets/biti.webp", "image/webp"),
    dance: await dataURL("assets/biti.gif", "image/gif"),
    fallback: await dataURL("assets/solid.webp", "image/webp"),
    puzzle: "data:image/" + format + ";base64," + source.puzzle.toString("base64"),
  };
  packet.archiveHash = digest(Buffer.from(packet.archive, "base64"));
  const icon = await dataURL("ref.png", "image/png");
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#09080c"><title>Double Take · One Wrong Note</title>
<link rel="icon" href="${icon}"><style>${head}${css}</style></head>
<body><div id="app"></div><noscript>Double Take precisa de JavaScript. Please enable JavaScript to play.</noscript>
<script type="application/json" id="packet">${safe(packet)}</script><script>${js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
<!-- Embedded fonts and code — licenses
${licenses.replaceAll("--", "—")}
--></body></html>`;
  const file = join(dir, "Double-Take.html");
  await writeFile(file, html);
  // The independent receiver gets two images. It does not get the game
  // packet, recorded choices, deck, seed, archive, solution or demo sound.
  const receiver = await bundle({
    entryPoints: ["web/receiver.js"],
    bundle: true,
    write: false,
    target: "es2022",
    format: "iife",
    minify: true,
  });
  const style = (await transform(await readFile("web/receiver.css", "utf8"), { loader: "css", minify: true }))
    .code;
  const proof = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Double Take · Blind receiver</title>
  <link rel="icon" href="${icon}"><style>${head}${style}</style></head>
  <body><div id="app"></div><img id="board" alt="" hidden src="${packet.puzzle}">
  <script>${receiver.outputFiles[0].text}</script><!--${licenses.replaceAll("--", "—")}--></body></html>`;
  await writeFile(join(dir, "Receiver.html"), proof);
  const edit = report.result.word.slice();
  edit[2] = (edit[2] + 1) % 3;
  const tune = compose(edit, report.seed);
  const playlist = hiddenAlbum(report, report.seed ^ 9);
  const set = albumPCM(playlist, report.seed, report.reading.rows);
  for (const [sound, expected] of [
    [tune, 1],
    [set, 9],
  ]) {
    const decoded = listen(sound, 24000, true);
    if (decoded.length !== expected || decoded.some((r) => r.seed !== report.seed))
      throw Error("Audio calibration failed");
    const expectedWords = expected === 9 ? playlist : [edit];
    if (decoded.some((r, i) => r.word.join("") !== expectedWords[i].join(""))) throw Error("Wrong melody");
    if (expected === 9 && decoded[0].bass?.join("") !== report.reading.rows.join(""))
      throw Error("Bass calibration failed");
  }
  await writeFile(join(dir, "One-Wrong-Note.wav"), waveFile(tune));
  await writeFile(join(dir, "Hidden-Tracks.wav"), waveFile(set));
  console.log("Standalone replay + game:", file);
}
