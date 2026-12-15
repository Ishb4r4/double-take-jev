import { loopSeconds } from "../src/music.mjs";
import { hiddenAlbum } from "../src/records.mjs";
export const masterRate = 48000;
export const seconds = (mode) => (mode === "pocket" ? 4 : 9) * loopSeconds;
export function tracklist(report, mode) {
  if (mode !== "pocket") return hiddenAlbum(report, report.seed ^ 9);
  const original = report.reading.rows;
  const change = report.result.word.slice();
  change[2] = (change[2] + 1) % 3;
  return [original, original, change, report.result.word];
}
