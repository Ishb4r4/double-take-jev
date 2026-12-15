import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { offlineEdition, offlineSources } from "../src/portable.mjs";

const html = await readFile("index.html", "utf8");
const { edition } = JSON.parse(html.match(/id="packet">([^<]+)/)[1]);
if (!edition) throw Error("Run npm run build on the filmed release first");
const data = await offlineEdition(await Promise.all(offlineSources.map((p) => readFile(p))), edition);
const dir = process.argv[2] ?? "media";
await mkdir(dir, { recursive: true });
const path = join(dir, "Double-Take-5.html");
await writeFile(path, new Uint8Array(await data.arrayBuffer()));
console.log(path, data.size, "bytes. Two films, both languages, standalone.");
