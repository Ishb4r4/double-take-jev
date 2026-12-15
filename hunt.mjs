import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
import { join, resolve } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { loadSource, plates, pinpoint, digest } from "./src/vision.mjs";
import { askJev, describe } from "./src/jev.mjs";
import { receipt, localEvidence } from "./src/run.mjs";

const json = (v) => JSON.stringify(v, null, 2) + "\n";
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const original = "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b";

async function run() {
  const { values: args } = parseArgs({
    options: {
      local: { type: "boolean" },
      demo: { type: "boolean" },
      verify: { type: "string" },
      rebuild: { type: "boolean" },
      seed: { type: "string" },
      input: { type: "string" },
      out: { type: "string" },
      headless: { type: "boolean" },
    },
  });
  if (args.rebuild && !args.verify) throw Error("Use --rebuild with --verify <directory>");
  const existing = args.verify ? await readJson(join(args.verify, "receipt.json")) : null;
  const mode = existing?.mode ?? (args.local || args.demo ? "local" : "jev");
  if (!existing && mode === "jev" && !process.env.TYPESAFE_API_KEY?.trim())
    throw Error(
      "Live mode requires TYPESAFE_API_KEY. Set it in your environment or .env. For local vision only, run npm run demo.",
    );
  const seed = existing?.seed ?? (args.seed !== undefined ? Number(args.seed) : randomInt(2 ** 32));
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32)
    throw Error("Seed must be an integer from 0 to 4294967295");
  const source = await loadSource(args.input ?? process.env.PUZZLE);
  const assets = await plates(source, seed);
  const request = { mode, seed, input: source.input, usesJev: mode === "jev", plan: describe(assets) };
  console.log(
    `Double Take   /   ${mode}   /   ${source.icons.length} components → 9 clues   /   seed ${seed}`,
  );
  const dir = resolve(args.verify ?? args.out ?? "run-" + mode + "-" + Date.now() + "-" + seed);
  const save = (name, data) => writeFile(join(dir, name), data);
  let result;
  if (existing) {
    result = receipt(source, seed, mode, existing.evidence, assets);
    if (!isDeepStrictEqual(existing, result))
      throw Error("Receipt does not match this input, build or answer");
    for (const [name, hash] of Object.entries(result.assets)) {
      if (digest(await readFile(join(dir, "plates", name + ".png"))) !== hash)
        throw Error("Plate differs: " + name);
    }
    if (!isDeepStrictEqual(await readJson(join(dir, "evidence.json")), existing.evidence))
      throw Error("Evidence differs from receipt");
    if (!isDeepStrictEqual(await readJson(join(dir, "request.json")), request))
      throw Error("Request differs from receipt");
    console.log(
      "Verified input, plates, questions and decoding. This checks consistency, not server authentication.",
      result.location,
    );
    if (!args.rebuild) return;
  } else {
    // Never overwrite a previous result with an incomplete live attempt.
    const example = dir === resolve("example") && mode === "local" && source.input.puzzle === original;
    if (example) {
      const old = await readJson(join(dir, "receipt.json")).catch((err) => {
        if (err.code !== "ENOENT") throw err;
      });
      if (old?.mode === "jev")
        throw Error("Preserving the saved Jev example. Run npm run demo to create a separate local run.");
    }
    await mkdir(dir, { recursive: example });
    await mkdir(join(dir, "plates"), { recursive: true });
    console.log("Output:", dir);
    await Promise.all(Object.entries(assets).map(([name, bytes]) => save("plates/" + name + ".png", bytes)));
    await save("request.json", json(request));
    if (mode === "jev")
      console.log("Sending 4 Choices, 1 Box and 1 Noul to Jev in one request. Retries off.");
    const evidence = mode === "jev" ? await askJev(assets) : localEvidence(source, seed);
    await save("evidence.json", json(evidence));
    result = receipt(source, seed, mode, evidence, assets);
    await save("receipt.json", json(result));
    console.log(mode === "jev" ? evidence.model : "Local optics · zero API calls", result.location);
  }
  await save("found.png", await pinpoint(source, result.result.id));
  if (args.headless) return;
  const [{ build }, { poster }, { bundleEntry }] = await Promise.all([
    import("./scripts/build.mjs"),
    import("./scripts/poster.mjs"),
    import("./scripts/package.mjs"),
  ]);
  await Promise.all([
    build(source, result, dir, assets, request),
    poster(source, result).then((bytes) => save("entry.png", bytes)),
  ]);
  if (source.input.puzzle === original) await bundleEntry(dir, result, source);
}
run().catch((error) => {
  if (error.name?.endsWith("Error") && ("status" in error || "requestId" in error)) {
    console.error("TypeSafe request failed:", error.status ?? error.name, error.requestId ?? "");
  } else console.error(error.message);
  process.exitCode = 1;
});
