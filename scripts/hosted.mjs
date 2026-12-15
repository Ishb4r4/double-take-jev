import { readFileSync } from "node:fs";
import { offlineSources } from "../src/portable.mjs";
import { recordedFilm } from "../src/film.mjs";
import { digest } from "../src/vision.mjs";
// Split one verified portable player into its hosted edition. This also
// handles runs other than example, so the two builds can never mix deals.
export function hostedFiles(full, report) {
  const pattern = /<script type="application\/json" id="packet">([^<]+)<\/script>/;
  const packet = JSON.parse(full.match(pattern)[1]);
  const bytes = Buffer.from(packet.archive, "base64");
  if (digest(bytes) !== packet.archiveHash || JSON.stringify(report) !== JSON.stringify(packet.report)) {
    throw Error("Build and run do not match");
  }
  delete packet.archive;
  packet.coach = "assets/biti.webp";
  packet.dance = "assets/biti.gif";
  packet.fallback = "assets/solid.webp";
  packet.puzzle = "puzzle.jpg";
  packet.cinema = recordedFilm(report);
  if (packet.cinema)
    packet.edition = offlineSources.map((path, i) => digest(i ? readFileSync(path) : Buffer.from(full)));
  const description =
    report.mode === "jev"
      ? "Jev picked four rows. I turned them into music. Silence two beats of the film or add your note to a friend's duet. Play with or without sound."
      : "Find a symbol, lie once and turn your game into a puzzle for a friend.";
  const art =
    report.mode === "jev" &&
    report.input.puzzle === "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b"
      ? `<meta property="og:type" content="website">
<meta property="og:title" content="Double Take · Can you hear the logo?">
<meta property="og:description" content="${description}">
<meta property="og:image" content="https://ishb4r4.github.io/double-take-jev/assets/cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Biti plays a record. One B note, eight drum dots and sixteen bars form a score you can open in Remix.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Double Take · Can you hear the logo?">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="https://ishb4r4.github.io/double-take-jev/assets/cover.jpg">
<meta name="twitter:image:alt" content="Biti, a yellow songbird in pink headphones, plays a record beside a score. Open the whole picture in Remix to hear it.">`
      : "";
  // Start the JPEG request before parsing the main bundle only on links
  // that need its pixels first. Other routes can paint without it.
  const index = full
    .replace(
      pattern,
      () =>
        '<script type="application/json" id="packet">' +
        JSON.stringify(packet).replaceAll("<", "\\u003c") +
        `</script>
<script>
if (location.protocol !== "file:" && /^#(cut-|game|match|mix|echo|duel|hunt)/.test(location.hash)) {
  document.head.append(Object.assign(document.createElement("link"), {rel:"preload", href:"puzzle.jpg", as:"image"}));
}
</script>`,
    )
    .replace(
      '<meta charset="utf-8">',
      `<meta charset="utf-8"><meta name="description" content="${description}">${art}
<script>if(location.protocol==="file:")location.replace("example/Double-Take.html"+location.search+location.hash)</script>`,
    );
  return { "index.html": Buffer.from(index), "assets/plates.bin": bytes };
}
