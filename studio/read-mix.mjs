// Verify the audible release against the saved set list, after transcoding.
import { loopSeconds } from "../src/music.mjs";
import { listen } from "../src/listen.mjs";
import { tracklist } from "./setlist.mjs";

export function readMix(pcm, frequency, report, mode) {
  const list = tracklist(report, mode),
    expected = mode === "pocket" ? [list[2]] : list;
  const messages = listen(pcm, frequency, true);
  if (
    messages.length !== expected.length ||
    messages.some(
      (m, i) =>
        m.seed !== report.seed ||
        Math.abs(m.start - (mode === "pocket" ? 2 : i) * loopSeconds) > 0.085 ||
        m.word.some((v, j) => v !== expected[i][j]),
    )
  )
    throw Error("changed");
  if (mode === "full" && !messages[0].bass?.every((v, i) => v === report.reading.rows[i]))
    throw Error("changed");
  return messages.map((m) => m.word.map((n) => "ABC"[n]).join(""));
}
