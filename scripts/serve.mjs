// Keep the preview limited to public game files. Paths are literal and
// never joined to untrusted URL input. A given run uses its own reader.
import { createServer } from "node:http";
import { readFile, access } from "node:fs/promises";
import { join } from "node:path";

const run = process.argv[2];
const pages = run
  ? {
      "/": join(run, "Double-Take.html"),
      "/Double-Take.html": join(run, "Double-Take.html"),
      "/Receiver.html": join(run, "Receiver.html"),
      "/Cut-Two.wav": join(run, "Cut-Two.wav"),
      "/One-Wrong-Note.wav": join(run, "One-Wrong-Note.wav"),
      "/Hidden-Tracks.wav": join(run, "Hidden-Tracks.wav"),
    }
  : Object.fromEntries([
      ["/", "index.html"],
      ...[
        "index.html",
        "puzzle.jpg",
        "ref.png",
        "assets/duet-pt.mp4",
        "assets/duet-en.mp4",
        "assets/solid.webp",
        "assets/plates.bin",
        "assets/biti.webp",
        "assets/biti.gif",
        "assets/cover.jpg",
        "example/Double-Take.html",
        "example/Receiver.html",
        "example/One-Wrong-Note.wav",
        "example/Cut-Two.wav",
        "example/Hidden-Tracks.wav",
      ].map((f) => ["/" + f, f]),
    ]);
const types = {
  html: "text/html; charset=utf-8",
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bin: "application/octet-stream",
  wav: "audio/wav",
  mp4: "video/mp4",
};
await access(pages["/"]);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
createServer(async (req, res) => {
  const url = req.url.split("?")[0];
  if (!["GET", "HEAD"].includes(req.method) || !Object.hasOwn(pages, url)) {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const file = pages[url],
      data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[file.split(".").at(-1)],
      "Content-Length": data.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(503);
    res.end();
  }
}).listen(port, host, () => console.log(`Double Take on http://${host}:${port}/`));
