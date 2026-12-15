// Two synthetic alternatives to the recorded deal per surviving beat.
// Found by holding A[i], P[i] fixed, trying all 6^8 combinations of
// A[i+1], A[i+3] and solving for A[i+2]. Keep only shuffles passing CRC.
// These are examples for the player, never inputs to the audio receiver.
import { deal, encode } from "./code.mjs";
import { narrow } from "./cut.mjs";

const examples = [
  [2401577026, 2436041895],
  [1756873904, 835103337],
  [3295218085, 2819052437],
  [1524244060, 2371710881],
];

export function twins(seed, word, keep) {
  if (!Number.isInteger(keep) || keep < 0 || keep > 3) throw Error("Choose one beat");
  const clue = word.map((v, i) => (i === keep ? v : null));
  const voices = [seed, ...examples[keep]].flatMap((shuffle, group) => {
    const { rounds } = deal(shuffle);
    return narrow(shuffle, clue).map((id) => ({ group, id, seed: shuffle, word: encode(rounds, id) }));
  });
  if (
    voices.length !== 9 ||
    new Set(voices.map((v) => v.id)).size !== 9 ||
    new Set(voices.map((v) => v.word.join(""))).size !== 9
  )
    throw Error("Expected nine distinct voices");
  return voices;
}
