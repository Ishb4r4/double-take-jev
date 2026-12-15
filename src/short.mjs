// Two arrangements use different pickups. Both readers verify the whole
// performance. Never infer a missing shuffle from a known puzzle.
import { hearEncore } from "./hear-encore.mjs";
import { loopSeconds } from "./music.mjs";
import { hearCut } from "./cut.mjs";
import { hearMosaic } from "./mosaic.mjs";

export function hearShort(pcm, hz) {
  try {
    return hearCut(pcm, hz);
  } catch (err) {
    try {
      return { ...hearMosaic(pcm, hz), hard: true };
    } catch (e) {
      if (e.message === "Too few intact beats") throw e;
      throw err;
    }
  }
}

// Two solos followed by their duet have a distinct, fixed clock. Do not
// let a failed encore be reinterpreted as some other kind of recording.
export function isEncore(pcm, hz) {
  return Math.abs(pcm.length / hz - 2 * loopSeconds) < 0.02;
}
export function hearPerformance(pcm, hz) {
  return isEncore(pcm, hz) ? hearEncore(pcm, hz) : hearShort(pcm, hz);
}
