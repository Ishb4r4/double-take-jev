import { zipSync } from "fflate";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { digest } from "../src/vision.mjs";
import { hostedFiles } from "./hosted.mjs";

// A positive allow-list prevents .env, node_modules, other runs, logs and
// arbitrary working files from ending up in a shareable repository.
export async function bundleEntry(dir, report, source) {
  const files = {};
  for (const path of [
    "README.md",
    "LEIA-ME.md",
    "package.json",
    "package-lock.json",
    "hunt.mjs",
    ".gitignore",
    "assets/solid.webp",
    "assets/biti.webp",
    "assets/biti.gif",
    "assets/cover.jpg",
    "assets/duet-pt.mp4",
    "assets/duet-en.mp4",
    "ref.png",
  ]) {
    files[path] = await readFile(path);
  }
  for (const folder of ["src", "web", "studio", "scripts", "test"]) {
    for (const name of await readdir(folder)) {
      if (!/^[a-z0-9.-]+\.(?:m?js|css)$/i.test(name)) continue;
      const path = folder + "/" + name;
      files[path] = await readFile(path);
    }
  }
  files["puzzle.jpg"] = source.puzzle;
  for (const name of [
    "receipt.json",
    "evidence.json",
    "request.json",
    "entry.png",
    "Double-Take.html",
    "Receiver.html",
    "One-Wrong-Note.wav",
    "Hidden-Tracks.wav",
    "Cut-Two.wav",
  ]) {
    files["example/" + name] = await readFile(join(dir, name));
  }
  Object.assign(files, hostedFiles(files["example/Double-Take.html"].toString(), report));
  for (const [id, hash] of Object.entries(report.assets)) {
    const plate = await readFile(join(dir, "plates", id + ".png"));
    if (digest(plate) !== hash) throw Error("Cannot package mismatched plate " + id);
    files["example/plates/" + id + ".png"] = plate;
  }
  const path = join(dir, report.mode === "jev" ? "Double-Take-Jev.zip" : "Double-Take.zip");
  await writeFile(path, zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) }));
  console.log("Shareable source and evidence:", path);
}
