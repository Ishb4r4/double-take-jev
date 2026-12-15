// No coordinates, answer, ranking or reference pixels are supplied to registration.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadSource, rect } from "../src/vision.mjs";
import { locate, scan, locateTracks, checkPixels } from "../src/blind.mjs";
import { listen, readWav } from "../src/listen.mjs";
import { deal, encode } from "../src/code.mjs";
const {
  red,
  ref,
  input: { width, height },
  icons,
} = await loadSource();
const baseline = icons.slice(0, 9).map(({ w, h, mask, area }) => ({ w, h, mask, area }));
const { pcm, hz } = readWav(await readFile("example/Hidden-Tracks.wav"));
const tracks = listen(pcm, hz, true);
const id = locate(red, width, height, tracks).suggested.id;
const target = icons[id];
function clear(board, { x, y, w, h }) {
  for (let j = y; j < y + h; j++) board.fill(0, j * width + x, j * width + x + w);
}
function paste(board, x, y) {
  for (let j = 0; j < target.h; j++) {
    const start = (target.y + j) * width + target.x;
    red.copy(board, (y + j) * width + x, start, start + target.w);
  }
}
function plant(x, y) {
  const board = Buffer.from(red);
  clear(board, target);
  paste(board, x, y);
  return board;
}
test("Registration • exact crop survives touching neighbours and edge placements", () => {
  for (const [x, y] of [
    [632, 25],
    [727, 848],
    [0, 0],
    [width - target.w, height - target.h],
    [width - target.w, 0],
    [0, height - target.h],
  ]) {
    const board = plant(x, y);
    const found = locate(board, width, height, tracks, baseline);
    const expected = { x, y, w: target.w, h: target.h };
    assert.equal(found.alignment[id].reliable, true);
    assert.deepEqual(rect(found.suggested), expected);
    const accepted = checkPixels(board, width, ref, found);
    assert.ok(accepted);
    assert.deepEqual(rect(accepted), expected);
  }
});
test("Registration • all nine masks in contact, then nine synthetic votes", () => {
  const board = Buffer.from(red);
  for (const icon of icons.slice(0, 9)) clear(board, icon);
  const positions = baseline.map(({ w, h, mask }, i) => {
    const x = 70 + i * 170,
      y = 412;
    // A forced bright frame joins every shape to a block over 32 pixels.
    for (let j = y - 5; j < y + h + 5; j++) board.fill(248, j * width + x - 10, j * width + x + w + 10);
    for (let j = 0; j < h; j++)
      for (let k = 0; k < w; k++) {
        const on = (mask[j + ((32 - h) >> 1)] >>> (k + ((32 - w) >> 1))) & 1;
        board[(y + j) * width + x + k] = on ? 246 : 0;
      }
    if (i === id) paste(board, x, y);
    return { x, y, w, h };
  });
  const result = scan(board, width, height, baseline);
  assert.deepEqual(result.icons.slice(0, 9).map(rect), positions);
  assert.ok(result.alignment.every((a) => a.reliable && a.score === 1));
  const { rounds } = deal(tracks[0].seed);
  for (let vote = 0; vote < 9; vote++) {
    const bass = encode(rounds, vote);
    const found = locateTracks(
      result,
      tracks.map((track) => ({ ...track, bass })),
    );
    assert.equal(found.suggested.id, vote);
    assert.deepEqual(rect(found.suggested), positions[vote]);
    const accepted = checkPixels(board, width, ref, found);
    if (vote === id) assert.deepEqual(rect(accepted), positions[vote]);
    else assert.equal(accepted, null);
  }
});
test("Registration • no automatic answer from an absent or repeated crop", () => {
  const board = Buffer.from(red);
  clear(board, target);
  for (const copies of [0, 2]) {
    if (copies) {
      paste(board, 727, 848);
      paste(board, 243, 327);
    }
    const found = locate(board, width, height, tracks, baseline);
    assert.equal(checkPixels(board, width, ref, found), null);
  }
});
test("Registration • two buried exact copies veto a tempting larger component", () => {
  const board = plant(666, 462);
  paste(board, 811, 651);
  const found = locate(board, width, height, tracks, baseline);
  assert.equal(found.alignment[id].reliable, false);
  assert.equal(checkPixels(board, width, ref, found), null);
});
