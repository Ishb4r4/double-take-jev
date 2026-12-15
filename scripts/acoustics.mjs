// Reproducible *simulations*, not measurements taken in a real room.
// A crude speaker roll-off, three reflections, low-frequency hum, peak
// compression, clock drift, and a variable amount of independent noise.
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { rng } from "../src/code.mjs";
import { compose, rate, loopSeconds } from "../src/music.mjs";
import { listen } from "../src/listen.mjs";
function room(input, hz, random, db, decay, drift) {
  const before = random() * 0.42,
    scale = (rate / hz) * (1 + drift * (random() * 2 - 1));
  const length = Math.ceil(hz * (input.length / rate + before + 0.08));
  const delay = Math.round(hz * before);
  const base = new Float32Array(length),
    output = new Float32Array(length);
  const bass = Math.exp((-(145 + random() * 165) * Math.PI * 2) / hz),
    top = Math.exp((-(2400 + random() * 2000) * 2 * Math.PI) / hz);
  let low = 0,
    hi = 0,
    energy = 0;
  const path = [0.004 + random() * 0.014, 0.024 + random() * 0.033, 0.072 + random() * 0.037].map((n) =>
    Math.round(n * hz),
  );
  for (let i = 0; i < length; i++) {
    const p = (i - delay) * scale,
      a = Math.floor(p),
      k = p - a;
    const x = (input[a] || 0) * (1 - k) + (input[a + 1] || 0) * k;
    low = low * bass + (1 - bass) * x;
    hi = hi * top + (1 - top) * (x - low);
    base[i] = hi;
    const y =
      hi +
      decay *
        ((base[i - path[0]] || 0) * 0.73 - (base[i - path[1]] || 0) * 0.48 + (base[i - path[2]] || 0) * 0.29);
    output[i] = y;
    energy += y * y;
  }
  const level = 0.08 + random() * 0.61,
    noise = Math.sqrt(energy / length) / 10 ** (db / 20),
    hum = random() * 0.72;
  for (let i = 0; i < length; i++) {
    const x = output[i] + noise * ((random() - 0.5) * 3.464 + hum * Math.sin((2 * Math.PI * 60 * i) / hz));
    output[i] = (level * x) / Math.sqrt(1 + 1.7 * x * x);
  }
  return output;
}
const rep = JSON.parse(await readFile("example/receipt.json", "utf8"));
const random = rng(67592172),
  inputs = [];
for (let n = 0; n < 81; n++) {
  const seed = n % 2 === 0 ? rep.seed : Math.floor(random() * 0x100000000);
  const word = [27, 9, 3, 1].map((j) => Math.floor(n / j) % 3);
  inputs.push({ pcm: compose(word, seed), word, seed });
}
if (process.argv[2]) {
  const len = Math.round(rate * loopSeconds);
  const raw = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", process.argv[2], "-vn", "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"],
    { maxBuffer: 12 * 1024 ** 2 },
  );
  const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const tracks = listen(data, rate, true);
  assert.equal(tracks.length, 9);
  tracks.forEach(({ word, seed }, i) => inputs.push({ pcm: data.slice(len * i, len * (i + 1)), word, seed }));
}
for (const [db, ref, drift] of [
  [30, 0.18, 0.0001],
  [18, 0.35, 0.0003],
  [10, 0.55, 0.0006],
  [4, 0.73, 0.0015],
]) {
  let ok = 0,
    wrong = 0;
  const failures = {};
  for (const [i, s] of inputs.entries()) {
    const hz = [24000, 44100, 48000, 16000][i % 4];
    const audio = room(s.pcm, hz, random, db, ref, drift);
    try {
      const r = listen(audio, hz);
      if (r.seed === null) throw Error("unreadable chimes");
      if (r.seed !== s.seed || r.word.join("") !== s.word.join("")) wrong++;
      else ok++;
    } catch (e) {
      failures[e.message] = (failures[e.message] ?? 0) + 1;
    }
  }
  console.log(
    db,
    "dB input noise test:",
    ok,
    "of",
    inputs.length,
    "recovered;",
    wrong,
    "incorrect;",
    failures,
  );
  assert.equal(wrong, 0);
  if (db === 30 && ok !== inputs.length) process.exitCode = 1;
}
