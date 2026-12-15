// Rebuild the two players only after checking the recorded run locally.
// Never submits the questions, replaces the receipt or touches a key.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { hostedFiles } from "./hosted.mjs";
import { build } from "./build.mjs";
import { loadSource } from "../src/vision.mjs";
import { bundleEntry } from "./package.mjs";
execFileSync(process.execPath, ["hunt.mjs", "--verify", "example"], { stdio: "inherit" });
const source = await loadSource(),
  dir = "example";
const read = (name) => readFile(dir + "/" + name);
const report = JSON.parse(await read("receipt.json")),
  request = JSON.parse(await read("request.json"));
const assets = {};
for (const name of Object.keys(report.assets)) assets[name] = await read("plates/" + name + ".png");
await build(source, report, dir, assets, request);
const full = String(await read("Double-Take.html"));
const files = hostedFiles(full, report);
for (const [name, bytes] of Object.entries(files)) await writeFile(name, bytes);
console.log("Home, excluding photo:", files["index.html"].length, "bytes");
await bundleEntry(dir, report, source);
