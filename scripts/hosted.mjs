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
  const description =
    report.mode === "jev"
      ? "Jev picked four rows. They became four notes. Can you find the track that hides the TypeSafe logo? Play with or without sound."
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
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Double Take · Can you hear the logo?">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="https://ishb4r4.github.io/double-take-jev/assets/cover.jpg">
<meta name="twitter:image:alt" content="Biti, a yellow songbird in pink headphones, plays a vinyl record beside four letters.">`
      : "";
  const index = full
    .replace(
      pattern,
      () =>
        '<script type="application/json" id="packet">' +
        JSON.stringify(packet).replaceAll("<", "\\u003c") +
        "</script>",
    )
    .replace(
      '<meta charset="utf-8">',
      `<meta charset="utf-8"><meta name="description" content="${description}">${art}
<script>if(location.protocol==="file:")location.replace("example/Double-Take.html"+location.search+location.hash)</script>
<link rel="preload" href="puzzle.jpg" as="image">`,
    );
  return { "index.html": Buffer.from(index), "assets/plates.bin": bytes };
}
