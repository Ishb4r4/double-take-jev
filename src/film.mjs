// The opening take is the master. In take two every sample of the
// second and fourth beats in both repeats is replaced by literal zero.
// No samples between the erased regions are edited. For the last ballot
// only the lead is cut. The accompaniment returns with a different cue.
import { replayPhrases } from "./duet.mjs";
import { mosaicPCM, muteBeats } from "./mosaic.mjs";
import { cutPCM } from "./cut.mjs";
import { rate } from "./music.mjs";
// The shipped film and its alternative deals belong to one recorded run.
// Demos and other verified runs can edit their own locally synthesized take.
const sameRows = (rows) =>
  Array.isArray(rows) && rows.length === 4 && [0, 0, 1, 0].every((v, i) => rows[i] === v);
export function recordedFilm(report) {
  return (
    report?.mode === "jev" &&
    report.input?.puzzle === "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b" &&
    report.input.reference === "fcb8f554778c45ff62b97ca05df643588b39c8c66913736b7fe3485cedd96180" &&
    report.seed === 2368404664 &&
    report.result?.id === 1 &&
    report.result.corrected === null &&
    sameRows(report.result.word) &&
    sameRows(report.reading?.rows)
  );
}
export function filmMix(full, seed) {
  const parts = replayPhrases(full),
    first = mosaicPCM(full, seed);
  const swap = full.slice();
  swap[0] = parts[2][0];
  return [
    first,
    muteBeats(first, rate, 10),
    muteBeats(mosaicPCM(swap, seed), rate, 10),
    cutPCM(parts[3], seed),
  ];
}
