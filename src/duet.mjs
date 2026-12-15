// A transport-independent order. The positions of the rests plus the
// shuffle heard in the audio are sufficient to reproduce the A/B/C ballot.
import { rng, shuffled } from "./code.mjs";

export const bits = (word) => word.map((n, i) => (n === null ? i + 1 : "")).join("");
export function cutLineup(seed, word, candidates) {
  // Domain-separate the ballot shuffle from the nine-card deal. “DUET”
  // is constant across the browser, the still, the film and the CLI.
  const hash = word.reduce((v, n) => Math.imul(v ^ (n ?? 3), 16777619) >>> 0, seed ^ 0x44554554);
  return shuffled(
    [...candidates].sort((a, b) => a.id - b.id),
    rng(hash),
  );
}
// Shared geometry of the artwork and touch targets in the final frame.
// Units are pixels on the 1080 × 1350 score, including its letter badges.
export const trioSpots = [0, 1, 2].map((i) => ({ x: 207 + i * 333, y: 599, r: 146 }));

export function replayPhrases(full) {
  const [a, , b] = full;
  return [full.slice(), [a, null, b, null], [(a + 1) % 3, null, b, null], [null, null, b, null]];
}

export function addVoice(partial, candidate) {
  const next = partial.slice();
  // A relay hands the new voice to the next player. Rotate through all
  // four questions before returning to the original trio.
  const active = next.filter((v) => v !== null).length;
  if (active === 1) {
    const i = next.findIndex((v) => v !== null);
    const turn = [1, 3, 0, 2][i];
    next[turn] = candidate.word[turn];
    return next;
  }
  let needed = 2 - active;
  for (let i = 0; i < 4 && needed > 0; i++) {
    if (next[i] !== null) continue;
    next[i] = candidate.word[i];
    needed--;
  }
  return next;
}

// In the no-notes challenge both notes are the player's. Let them hear
// them separately and pass the *second* one on as a fresh one-note game.
export function handoff(base, joint) {
  const theirs = base.slice();
  const mine = joint.map((v, i) => (base[i] === null ? v : null));
  if (theirs.every((v) => v === null)) {
    const first = mine.findIndex((v) => v !== null);
    if (first < 0) throw Error("Missing voice");
    theirs[first] = mine[first];
    mine[first] = null;
  }
  if (
    theirs.filter((v) => v !== null).length !== 1 ||
    mine.filter((v) => v !== null).length !== 1 ||
    joint.some((v, i) => (theirs[i] ?? mine[i]) !== v)
  )
    throw Error("Expected two complementary voices");
  return [theirs, mine, joint.slice()];
}

// Two hexadecimal characters carry eight visible, editable drum taps.
// The invitation has no stored player name or vote.
export function beatSuffix(pattern) {
  if (pattern == null) return "";
  if (typeof pattern !== "string" || !/^[01]{8}$/.test(pattern)) throw Error("Expected eight taps");
  return "-b" + parseInt(pattern, 2).toString(16).padStart(2, "0");
}
export function readInvite(slug) {
  const match = /^cut-(1?2?3?4?)(?:-b([0-9a-f]{2}))?$/.exec(slug);
  if (!match?.[1]) return null;
  return { cuts: match[1], rhythm: match[2] ? parseInt(match[2], 16).toString(2).padStart(8, "0") : null };
}
