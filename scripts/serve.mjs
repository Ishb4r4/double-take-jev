// Serve only the self-contained public artifact, never the project directory.
import { createServer } from "node:http";
import { readFile, access } from "node:fs/promises";
import { join } from "node:path";

const file = join(process.argv[2] ?? "example", "Double-Take.html");
await access(file);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
createServer(async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method) || req.url.split("?")[0] !== "/") {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const html = await readFile(file);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": html.length,
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : html);
  } catch {
    res.writeHead(503);
    res.end();
  }
}).listen(port, host, () => console.log(`Serving ${file} on ${host}:${port}`));
