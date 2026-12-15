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
  packet.fallback = "assets/solid.webp";
  packet.puzzle = "puzzle.jpg";
  const description =
    report.mode === "jev"
      ? "Try the four visual choices Jev saw. Lie once, then turn your game into a puzzle for a friend."
      : "Find a symbol, lie once and turn your game into a puzzle for a friend.";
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
      `<meta charset="utf-8"><meta name="description" content="${description}">
<script>if(location.protocol==="file:")location.replace("example/Double-Take.html"+location.search+location.hash)</script>
<link rel="preload" href="puzzle.jpg" as="image">`,
    );
  return { "index.html": Buffer.from(index), "assets/plates.bin": bytes };
}
