// A live bow in three movements. The first four beats solo the note that
// arrived. The next four isolate the new player's voice. Then the actual
// pair gets both passes. The receiver checks both solos against the pair.
import { rate, beat, pickup, loopSeconds } from "./music.mjs";
import { beatCut } from "./beat.mjs";
import { handoff } from "./duet.mjs";

export const responseAt = pickup + 4 * beat;
export function encore(base, pair, seed, pattern = null) {
  const parts = handoff(base, pair);
  const [a, b, joint] = parts.map((w) => beatCut(w, seed, pattern));
  const pcm = new Float32Array(a.length * 2);
  const split = Math.round(rate * responseAt);
  pcm.set(a.subarray(0, split));
  pcm.set(b.subarray(split), split);
  pcm.set(joint, a.length);
  return { pcm, parts };
}
export function phraseAt(t) {
  const part = t < responseAt ? 0 : t < loopSeconds ? 1 : 2;
  const q = (t - (part === 2 ? loopSeconds : 0) - pickup) / beat;
  const slot = q >= 0 && q < 8 ? Math.floor(q + 1e-7) % 4 : -1;
  return { part, slot, q };
}
