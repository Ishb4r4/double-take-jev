import { build as bundle, transform } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { model } from "./mesh.mjs";
import { rect, digest } from "../src/vision.mjs";
import { zipSync } from "fflate";
import sharp from "sharp";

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
  const styles = (
    await Promise.all(
      ["style", "classic", "duel", "match", "video"].map((n) => readFile("web/" + n + ".css", "utf8")),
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
    fallback: await dataURL("assets/solid.webp", "image/webp"),
    puzzle: "data:image/" + format + ";base64," + source.puzzle.toString("base64"),
  };
  packet.archiveHash = digest(Buffer.from(packet.archive, "base64"));
  const icon = await dataURL("ref.png", "image/png");
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#09080c"><title>Double Take · One Lie Allowed</title>
<link rel="icon" href="${icon}"><style>${head}${css}</style></head>
<body><div id="app"></div><noscript>Double Take precisa de JavaScript. Please enable JavaScript to play.</noscript>
<script type="application/json" id="packet">${safe(packet)}</script><script>${js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
<!-- Embedded fonts and code — licenses
${licenses.replaceAll("--", "—")}
--></body></html>`;
  const file = join(dir, "Double-Take.html");
  await writeFile(file, html);
  console.log("Standalone replay + game:", file);
}
