import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { albumPCM, movement } from "../src/flight.mjs";
import { waveFile } from "../src/music.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { chart } from "../src/stage.mjs";
import { renderRecords, prepareShow } from "../web/show-render.js";

const report = JSON.parse(await readFile("example/receipt.json"));
const program = chart(report, hiddenAlbum(report, report.seed ^ 9));
const seed = report.seed,
  bass = report.result.word;
const job = { program, seed, bass, from: 6 };

test("Biti Live · resumed stereo pairs keep original timing, sound and whole-album WAV", () => {
  const expected = waveFile(
    albumPCM(
      program.map((r) => r.raw),
      seed,
      bass,
    ),
  );
  for (const mode of ["play", "listen", "export"]) {
    const sequence = [];
    let finished = false;
    for (const frame of renderRecords({ ...job, mode })) {
      assert.equal(finished, false);
      if (frame.wav) {
        assert.deepEqual(frame.wav, expected);
        finished = true;
        continue;
      }
      const { index, parts } = frame;
      sequence.push(index);
      assert.equal(parts.length, mode === "play" ? 2 : mode === "listen" ? 1 : 0);
      // The resampler uses this value as the boundary of the preceding take.
      for (const channel of parts.flat()) assert.equal(Math.abs(channel[0]), 0);
      if (parts.length) assert.deepEqual(parts[0], movement(program[index].raw, seed, bass, index));
      if (parts.length === 2) assert.deepEqual(parts[1], movement(program[index].word, seed, bass, index));
    }
    assert.equal(finished, true);
    assert.deepEqual(sequence, [6, 7, 8, 0, 1, 2, 3, 4, 5]);
  }
});

test("Biti Live · fallback cancellation prevents callbacks on a discarded screen", async () => {
  const seen = [];
  const cancel = prepareShow({ ...job, mode: "play" }, () => seen.push("late"), assert.fail);
  cancel();
  cancel();
  await delay(10);
  assert.deepEqual(seen, []);
  await new Promise((resolve, reject) => {
    const stop = prepareShow(
      { ...job, mode: "export" },
      ({ index }) => {
        seen.push(index);
        stop();
        resolve();
      },
      reject,
    );
  });
  await delay(10);
  assert.deepEqual(seen, [6]);
});
