// Build the show from the player's actual nine four-note words. Every
// record gets exactly one playable correction. Echo can send a perfect
// take; only in that case the show adds one slip before the performance.
import { recover } from "./remix.mjs";
import { isSet, pack, unpack } from "./records.mjs";
import { beat, pickup, loopSeconds } from "./music.mjs";

export const perfect = 0.086,
  windowSize = 0.215;
export function chart(report, words) {
  if (!isSet(report, words)) throw Error("Nine different records required");
  return words.map((raw, i) => {
    const { accepted, id, word, corrected } = recover(report, raw);
    const slip = corrected ?? (i + id + report.seed) % 4;
    const played = raw.slice();
    if (corrected === null) played[slip] = (played[slip] + 1 + (i % 2)) % 3;
    return {
      i,
      id,
      accepted,
      raw: played,
      word,
      slip,
      added: corrected === null,
      cue: i * loopSeconds + pickup + (4 + slip) * beat,
    };
  });
}
export function judge(delta) {
  if (!Number.isFinite(delta)) throw Error("No clock");
  if (delta < -0.51) return null;
  if (Math.abs(delta) <= perfect) return 2;
  return Math.abs(delta) <= windowSize ? 1 : 0;
}
export function recap(grades) {
  if (
    !Array.isArray(grades) ||
    grades.length > 9 ||
    !Array.from(grades).every((v) => v === 0 || v === 1 || v === 2)
  )
    throw Error("Bad score");
  let hits = 0,
    perfect = 0,
    streak = 0,
    best = 0;
  for (const k of grades) {
    if (k) {
      hits++;
      if (k === 2) perfect++;
      best = Math.max(best, ++streak);
    } else streak = 0;
  }
  return { hits, perfect, streak, best, points: hits * 100 + perfect * 10 };
}
// Share a ghost performance, never a username, date, local path or audio.
// The check digit catches typos. The score is on the honor system.
const check = (s) =>
  Array.from(s)
    .reduce((n, c) => (31 * n + c.charCodeAt(0)) % 1291, 7)
    .toString(36)
    .padStart(2, "0");
export function pass(words, grades, mode = "play") {
  const slug = "show-" + pack(words).slice(4);
  if (!grades) return slug;
  recap(grades);
  if (grades.length !== 9 || !["play", "calm"].includes(mode) || (mode === "calm" && grades.includes(2)))
    throw Error("Need a final score");
  const mark =
    slug + "-" + (mode === "play" ? "r" : "c") + parseInt(grades.join(""), 3).toString(36).padStart(3, "0");
  return mark + "-" + check(mark);
}
export function unpass(report, slug) {
  if (typeof slug !== "string" || ![26, 34].includes(slug.length)) return null;
  const match = /^show-([0-9a-z]{18}-[0-9a-z]{2})(?:-([rc])([0-9a-z]{3})-([0-9a-z]{2}))?$/.exec(slug);
  if (!match) return null;
  const album = unpack(report, "dig-" + match[1]);
  if (!album) return null;
  if (!match[2]) return { album };
  if (check(slug.slice(0, -3)) !== match[4]) return null;
  const ghost = Array.from(parseInt(match[3], 36).toString(3).padStart(9, "0"), Number);
  const mode = match[2] === "c" ? "calm" : "play";
  if (ghost.length !== 9 || (mode === "calm" && ghost.includes(2))) return null;
  return { album, ghost, mode };
}
