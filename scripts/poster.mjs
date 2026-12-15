import sharp from "sharp";
import { openSync } from "fontkit";
import { labels } from "../src/code.mjs";

// Emit glyph paths, keeping the same lettering on a machine without system fonts.
export async function poster(source, report) {
  const regular = openSync(
    "node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2",
  );
  const mono = openSync("node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff");
  const fonts = new Map();
  function text(txt, x, y, size, color = "#faf8fc", weight = 0, space = 0, align = "start") {
    if (!fonts.has(weight)) fonts.set(weight, weight ? regular.getVariation({ wght: weight }) : mono);
    const font = fonts.get(weight),
      scale = size / font.unitsPerEm;
    const run = font.layout(txt),
      width = run.advanceWidth * scale + (run.glyphs.length - 1) * space;
    let pen = x - (align === "center" ? width / 2 : align === "end" ? width : 0);
    const svg = run.glyphs.map((g, i) => {
      const pos = run.positions[i];
      const command = `<path transform="translate(${(pen + scale * pos.xOffset).toFixed(2)} ${y - scale * pos.yOffset}) scale(${scale} ${-scale})" d="${g.path.toSVG()}"/>`;
      pen += pos.xAdvance * scale + space;
      return command;
    });
    return '<g fill="' + color + '">' + svg.join("") + "</g>";
  }
  const W = 1600,
    H = 1000,
    { input, location, mode } = report;
  const live = mode === "jev",
    pink = "#ff4c9a",
    lime = "#deff85",
    pale = "#cfc7d5";
  const { x, y, w, h } = location;
  const cx = 1194,
    cy = 479,
    side = 43;
  const fit = Math.max(H / input.height, W / input.width);
  const left = Math.round(cx - (x + w / 2) * fit),
    top = Math.round(cy - (y + h / 2) * fit);
  const shot = await sharp(source.puzzle)
    .resize(Math.ceil(input.width * fit), Math.ceil(input.height * fit), { fit: "fill" })
    .jpeg({ quality: 97 })
    .toBuffer();
  const zoom = await sharp(source.puzzle)
    .extract({
      left: Math.min(input.width - side, Math.max(0, Math.round(x + w / 2 - side / 2))),
      top: Math.min(input.height - side, Math.max(0, Math.round(y + h / 2 - side / 2))),
      width: side,
      height: side,
    })
    .resize(460, 460, { kernel: "nearest" })
    .png()
    .toBuffer();
  const brand =
    `<path fill="${pink}" transform="translate(78 64)" d="M0 0h12l14 19-14 19H0l14-19Zm24 0h12l14 19-14 19H24l14-19Z"/>` +
    text("Double Take", 141, 98, 42, "#fff", 720, -1.55);
  const answer = report.reading.rows
    .map((v, i) => {
      const x = 81 + 104 * i,
        corrected = report.result.corrected === i;
      return (
        `<rect x="${x}" y="641" width="88" height="90" rx="21" stroke="${corrected ? pink : "#ffffff"}" stroke-opacity=".24" stroke-width="2" fill="${corrected ? "#421128" : "#1c1821"}"/>` +
        text(labels[v], x + 44, 704, 48, corrected ? pink : "#fcf9ff", 0, 0, "center")
      );
    })
    .join("");
  const ticks = Array.from(
    { length: 120 },
    (_, i) =>
      `<path transform="rotate(${i * 3} ${cx} ${cy})" d="M${cx} ${cy - 251}v-${i % 5 ? 5 : 15}" stroke="${i % 5 ? "#ffffff99" : lime}" stroke-width="${i % 5 ? 1.4 : 3}"/>`,
  ).join("");
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs>
    <linearGradient id="fade"><stop offset="0" stop-color="#0a080d"/><stop offset=".36" stop-color="#0a080d" stop-opacity=".98"/><stop offset=".64" stop-color="#0a080d" stop-opacity=".15"/><stop offset="1" stop-color="#0a080d" stop-opacity=".42"/></linearGradient>
    <linearGradient id="edge" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#09080c"/><stop offset=".28" stop-color="#09080c" stop-opacity=".18"/><stop offset=".58" stop-color="#09080c" stop-opacity=".06"/><stop offset="1" stop-color="#09080c"/></linearGradient>
    <clipPath id="lens"><circle cx="${cx}" cy="${cy}" r="229"/></clipPath>
    <radialGradient id="ambient"><stop stop-color="#49102e" stop-opacity=".48"/><stop offset="1" stop-color="#110911" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="1000" fill="#09080c"/>
  <image xlink:href="data:image/jpeg;base64,${shot.toString("base64")}" x="${left}" y="${top}" width="${Math.ceil(input.width * fit)}" height="${Math.ceil(input.height * fit)}"/>
  <rect width="1600" height="1000" fill="url(#fade)"/><rect width="1600" height="1000" fill="url(#edge)"/>
  <circle cx="320" cy="445" r="650" fill="url(#ambient)"/>
  ${brand}
  ${text(live ? "JEV  /  1 REQUEST" : "LOCAL VISION  /  0 API CALLS", 1520, 95, 23, pale, 0, 1.8, "end")}
  ${text("One lie", 74, 342, 152, "#faf9fd", 645, -7)}
  ${text("allowed.", 74, 491, 152, pink, 645, -7)}
  ${text(report.count.toLocaleString("en-US") + " clues. Nine finalists. Four choices.", 82, 576, 39, pale, 490, -0.6)}
  ${answer}
  ${text(report.result.corrected === null ? "4 / 4 MATCH" : "1 CORRECTION", 513, 696, 24, lime, 0, 1)}
  <circle cx="${cx}" cy="${cy}" r="278" fill="#08070be8"/>
  <circle cx="${cx}" cy="${cy}" r="233" fill="black" stroke="${lime}" stroke-width="5"/>
  ${ticks}
  <image xlink:href="data:image/png;base64,${zoom.toString("base64")}" x="${cx - 230}" y="${cy - 230}" width="460" height="460" clip-path="url(#lens)"/>
  <rect x="${cx - 144}" y="${cy + 207}" width="288" height="64" fill="${lime}" rx="32"/>
  ${text(w + " × " + h + " PX", cx, cy + 249, 29, "#0a080e", 0, 1, "center")}
  <path d="M81 852H1519" stroke="#ffffff3a" stroke-width="2"/>
  ${text("TYPESAFE AI     /     JEV CHALLENGE", 81, 924, 23, pale, 0, 1.3)}
  ${text("X " + x + "   Y " + y + "   /   " + input.width + " × " + input.height, 1519, 924, 24, lime, 0, 1, "end")}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
