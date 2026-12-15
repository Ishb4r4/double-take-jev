import { decode } from "./code.mjs";

// A word, by itself, always points at *something*. Ask the archived
// location and the local reference check before accepting an answer.
// Deliberately never consult report.result or report.reading.rows.
export function recover({ deck, reading, check, candidates }, word) {
  const decoded = decode(deck.rounds, word);
  const location = candidates[decoded.id];
  const spatial = reading.present && reading.spatial === decoded.id;
  const reference = check.present && check.first === decoded.id;
  const accepted = Boolean(spatial && reference && location);
  return { ...decoded, spatial, reference, accepted, location: accepted ? location : null };
}
