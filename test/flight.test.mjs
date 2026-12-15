import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { judge, recap, chart, pass, unpass, windowSize } from "../src/stage.mjs";
import { hiddenAlbum, playlist } from "../src/records.mjs";
import { movement, size, mono, flight, albumPCM } from "../src/flight.mjs";
import { listen } from "../src/listen.mjs";
import { rate, loopSeconds } from "../src/music.mjs";
import { rng } from "../src/code.mjs";
const report = JSON.parse(await readFile("example/receipt.json"));
const album = hiddenAlbum(report, report.seed ^ 9),
  set = chart(report, album);
test("Voo Duplo · one and only one repair on each record, even when sent 9 correct answers", () => {
  const group = playlist(report, 42).map((p) => p.word);
  for (const words of [group, album, ...Array.from({ length: 1024 }, (_, i) => hiddenAlbum(report, i))]) {
    const tape = JSON.stringify(words);
    const cast = chart(report, words);
    assert.equal(JSON.stringify(words), tape);
    assert.equal(cast.filter((r) => r.accepted).length, 1);
    for (const row of cast) {
      assert.equal(row.raw.filter((n, i) => n !== row.word[i]).length, 1);
      assert.notEqual(row.raw[row.slip], row.word[row.slip]);
      assert.equal(row.added, words === group);
      assert.ok(row.cue > (row.i + 0.48) * loopSeconds && row.cue + windowSize < (row.i + 1) * loopSeconds);
    }
  }
});
test("Voo Duplo · clocks and combos", () => {
  assert.equal(judge(-0.78), null);
  assert.equal(judge(-0.228), 0);
  assert.equal(judge(0.228), 0);
  assert.equal(judge(0.131), 1);
  assert.equal(judge(-0.187), 1);
  assert.equal(judge(-0.04), 2);
  assert.equal(judge(0.05), 2);
  assert.throws(() => judge(Infinity));
  assert.throws(() => recap([-1, 2]));
  assert.deepEqual(recap([2, 0, 1, 2, 1, 1, 0, 2, 2]), {
    hits: 7,
    best: 4,
    streak: 2,
    points: 740,
    perfect: 4,
  });
});
test("Voo Duplo · all 19,683 rhythmic and 512 untimed guest passes, malformed data rejected", () => {
  assert.deepEqual(unpass(report, pass(album)), { album });
  for (const mode of ["play", "calm"]) {
    const base = mode === "play" ? 3 : 2;
    for (let i = 0; i < base ** 9; i++) {
      const grades = Array.from(i.toString(base).padStart(9, "0"), Number);
      const slug = pass(album, grades, mode);
      assert.deepEqual(unpass(report, slug), { album, ghost: grades, mode });
      assert.equal(unpass(report, slug.slice(0, -1) + (slug.endsWith("z") ? "y" : "z")), null);
    }
  }
  assert.throws(() => pass(album, [], "calm"));
  assert.throws(() => pass(album, [2, 2, 2, 2, 2, 2, 2, 2, 2], "calm"));
  assert.equal(unpass(report, "show-#fail"), null);
});
test("Voo Duplo · stereo, folded mono, each corrected version, and random shuffles", () => {
  const stereo = flight(album, report.seed, report.reading.rows);
  const monoMix = mono(stereo);
  assert.deepEqual(monoMix, albumPCM(album, report.seed, report.reading.rows));
  for (const pcm of [...stereo, monoMix]) {
    assert.equal(pcm.length, 9 * size);
    assert.ok(pcm.every((x) => Number.isFinite(x) && Math.abs(x) < 0.93));
    const notes = listen(pcm, rate, true);
    assert.deepEqual(
      notes.map((n) => n.word),
      album,
    );
    assert.ok(notes.every((n) => n.seed === report.seed));
    assert.deepEqual(notes[0].bass, report.reading.rows);
  }
  const random = rng(132205);
  for (let j = 0; j < 3; j++) {
    const seed = Math.floor(random() * 2 ** 32);
    const bass = Array.from({ length: 4 }, () => Math.floor(random() * 3));
    const words = hiddenAlbum(report, seed);
    const pcm = mono(flight(words, seed, bass));
    const decoded = listen(pcm, rate, true);
    assert.deepEqual(
      decoded.map((n) => n.word),
      words,
    );
    assert.deepEqual(decoded[0].bass, bass);
    assert.ok(decoded.every((n) => n.seed === seed));
  }
  const pcm = mono(
    flight(
      set.map((r) => r.word),
      report.seed,
      report.reading.rows,
    ),
  );
  assert.deepEqual(
    listen(pcm, rate, true).map((n) => n.word),
    set.map((r) => r.word),
  );
  assert.throws(() => movement([2, 3, 1, 0], 0, [0, 0, 0, 0], 9));
});
