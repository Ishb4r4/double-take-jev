import { zipSync } from "fflate";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { digest } from "../src/vision.mjs";
import { hostedFiles } from "./hosted.mjs";
import { labels } from "../src/code.mjs";

export function draft(report) {
  const { mode, location, reading, result, count } = report;
  const { x, y, w, h } = location;
  const live = mode === "jev";
  const word = reading.rows.map((r) => labels[r]).join("");
  const decoded = result.word.map((r) => labels[r]).join("");
  if (!live) return "Local run only. Use npm start for the Jev challenge. No Jev call was made.";
  if (word === decoded) {
    return [
      "Can you hear the @typesafeai logo?",
      `One Jev request. I put its four choices (${word}) on bass. Nine melodies play over it. Which one is a single note off? Pause on the last frame and reply 01–09.`,
      "Play [GAME LINK]\nCode [SOURCE LINK]",
    ].join("\n\n");
  }
  return [
    `I made Jev play a game where one wrong answer is allowed.`,
    `${count.toLocaleString("en-US")} shapes → 9 finalists. One request. 4 Choices form an error-correcting code. A Box and a Noul check it.`,
    `${word}${word !== decoded ? " → " + decoded : ""} found the ${w}×${h} @typesafeai logo at (${x}, ${y}).`,
    "Play + code ↓",
  ].join("\n\n");
}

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
  ]) {
    files["example/" + name] = await readFile(join(dir, name));
  }
  Object.assign(files, hostedFiles(files["example/Double-Take.html"].toString(), report));
  for (const [id, hash] of Object.entries(report.assets)) {
    const plate = await readFile(join(dir, "plates", id + ".png"));
    if (digest(plate) !== hash) throw Error("Cannot package mismatched plate " + id);
    files["example/plates/" + id + ".png"] = plate;
  }
  if (report.mode === "jev") {
    const body = draft(report);
    await writeFile(join(dir, "reply.txt"), body + "\n");
    console.log("Draft for X saved in reply.txt");
  }
  const path = join(dir, report.mode === "jev" ? "Double-Take-Jev.zip" : "Double-Take.zip");
  await writeFile(path, zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) }));
  console.log("Shareable source and evidence:", path);
}
