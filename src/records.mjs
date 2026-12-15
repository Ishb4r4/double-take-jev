import { ids, decode, encode, shuffled, rng } from "./code.mjs";
import { recover } from "./remix.mjs";

// One saved lead, eight new four-note exercises constructed from the
// *same* row layout. Only the first melody is a recording of Jev's choices.
export function playlist(report, seed) {
  const first = decode(report.deck.rounds, report.reading.rows).id;
  return [
    first,
    ...shuffled(
      ids.filter((id) => id !== first),
      rng(seed),
    ),
  ].map((id, i) => ({
    id,
    word: i === 0 ? report.reading.rows.slice() : encode(report.deck.rounds, id),
  }));
}
export function grade(rounds, target, played) {
  const heard = decode(rounds, played);
  const changed = played.flatMap((v, i) => (v !== target.word[i] ? [i] : []));
  // A target from a new run can itself contain one corrected answer.
  const passed = changed.length <= 1 && heard.id === target.id;
  return { changed, passed, id: heard.id };
}
export function isSet(report, tracks) {
  if (!Array.isArray(tracks) || tracks.length !== 9) return false;
  try {
    const results = Array.from(tracks, (word) => recover(report, word));
    return new Set(results.map((v) => v.id)).size === 9 && results.filter((v) => v.accepted).length === 1;
  } catch {
    return false;
  }
}

// A compact share token, not an authentication mechanism. Includes the
// player's nine performances, never the answer index or any personal data.
const check = (code) =>
  Array.from(code)
    .reduce((x, c) => (x * 37 + c.charCodeAt(0)) % 1291, 17)
    .toString(36)
    .padStart(2, "0");
export function pack(tracks) {
  const message = tracks.map((w) => parseInt(w.join(""), 3).toString(36).padStart(2, "0")).join("");
  return "dig-" + message + "-" + check(message);
}
export function unpack(report, slug) {
  if (typeof slug !== "string" || slug.length !== 25) return null;
  const m = /^dig-([0-9a-z]{18})-([0-9a-z]{2})$/.exec(slug);
  if (!m || m[2] !== check(m[1])) return null;
  const words = m[1]
    .match(/../g)
    .map((pair) => Array.from(parseInt(pair, 36).toString(3).padStart(4, "0"), Number));
  return isSet(report, words) ? words : null;
}
export function hiddenAlbum(report, seed) {
  // A fresh one-note mutation on every disc. Equal footing for all nine.
  const rnd = rng(seed);
  return shuffled(ids, rnd).map((id) => {
    const w = encode(report.deck.rounds, id),
      j = Math.floor(rnd() * 4);
    w[j] = (w[j] + 1 + Math.floor(rnd() * 2)) % 3;
    return w;
  });
}
export function performance(report, seed, played) {
  const tracks = shuffled(played, rng(seed ^ 0xf81e19a2));
  if (!isSet(report, tracks)) throw Error("Incomplete set");
  return tracks;
}
