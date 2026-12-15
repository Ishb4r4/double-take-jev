// Read the audible card shuffle and four answers, then build the original
// candidate list from scratch. No answer sheet, coordinates or prior ID.
// A second pass with a separate reference can veto a wrong candidate.
import { registerIcons } from "./align.mjs";
import { components, rank, opticalRead } from "./optics.mjs";
import { deal, decode } from "./code.mjs";

export function scan(red, width, height, baseline = null) {
  const raw = components(red, width, height);
  if (raw.length < 9 || raw.length > 3500) throw Error("Unexpected board");
  const sorted = rank(raw);
  return baseline ? registerIcons(baseline, sorted, red, width, height) : { icons: sorted, alignment: null };
}

export function locate(red, width, height, tracks, baseline = null) {
  return locateTracks(scan(red, width, height, baseline), tracks);
}

export function locateTracks({ icons, alignment }, tracks) {
  if (![1, 9].includes(tracks.length)) throw Error("Use a single or one complete album");
  const seed = tracks[0].seed;
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32 || tracks.some((track) => track.seed !== seed))
    throw Error("Missing or inconsistent shuffle");
  const { rounds } = deal(seed);
  const proposals = tracks.map(({ word }) => decode(rounds, word));
  if (new Set(proposals.map((r) => r.id)).size !== tracks.length) throw Error("Repeated records");
  const candidates = proposals.map((p, i) => {
    const { x, y, w, h } = icons[p.id];
    return { ...p, heard: tracks[i].word, at: i, x, y, w, h };
  });
  const bass = tracks.length === 9 ? tracks[0].bass : null;
  if (tracks.length === 9 && tracks.some((item) => (item.bass?.join("") ?? "") !== (bass?.join("") ?? "")))
    throw Error("Target disagreement");
  // Decode the two voices independently. A vote for a different symbol
  // should move the needle, even when the reference later vetoes it.
  const suggested = bass ? candidates.find((item) => item.id === decode(rounds, bass).id) : null;
  return { seed, icons, count: icons.length, candidates, bass, suggested, alignment };
}

export function checkPixels(red, width, mark, found) {
  const check = opticalRead(red, width, mark, found.icons);
  if (found.alignment && !found.alignment[check.first]?.reliable) return null;
  if (found.suggested && found.suggested.id !== check.first) return null;
  return check.present ? (found.candidates.find((candidate) => candidate.id === check.first) ?? null) : null;
}
