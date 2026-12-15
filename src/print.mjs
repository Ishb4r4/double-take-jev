// The artwork is a score. Color of the printed A/B/C letters = lead.
// Heights of the sixteen violet keys = the sixteen notes of the chimes.
// Nothing in the name, file headers, or pixels outside the visible score
// is used. The coordinates here refer to the layout of the printed card.
import { fromChimes } from "./chimes.mjs";
export const paperWidth = 1080,
  paperHeight = 1350;
export const spine = 1211;
export const xy = (i) => [540 + ((i % 3) - 1) * 319, 507 + Math.floor(i / 3) * 240];
export const bassXY = (i) => [198 + i * 59, 356];
export const pitchX = (i) => (i - 1.5) * 63,
  pitchY = 65;
export const chimeX = (i) => 540 + (i - 7.5) * 54;
export const barSize = (n) => 18 + n * 15;
export const ink = ["#ff58a1", "#62dfff", "#d5ff78"];

export function readScore(rgba, width, height) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 240 ||
    Math.abs(width / height - 0.8) > 0.009 ||
    rgba.length !== width * height * 4
  )
    throw Error("Expected a 4:5 card");
  const sx = width / paperWidth,
    sy = height / paperHeight;
  const sample = (x, y) => 4 * (Math.floor(x * sx) + Math.floor(y * sy) * width);
  const notes = Array.from({ length: 16 }, (_, i) => {
    const x = chimeX(i);
    let top = 0;
    for (let delta = 1; delta < 112; delta++) {
      let hits = 0;
      for (let j = -8; j < 10; j += 4) {
        const k = sample(x + j, spine - delta);
        if (rgba[k + 3] >= 128 && rgba[k + 2] > 120 && rgba[k + 2] - rgba[k + 1] > 17 && rgba[k] > 88) hits++;
      }
      if (hits > 2) top = delta;
    }
    const n = Math.round((top - barSize(0)) / 15);
    if (n < 0 || n > 5 || Math.abs(barSize(n) - top) > 6) throw Error("Unreadable chimes");
    return n;
  });
  const seed = fromChimes(notes);
  function pitch(x, y) {
    const weights = [0, 0, 0];
    for (let u = -21; u <= 21; u += 2)
      for (let v = -23; v <= 23; v += 2) {
        const k = sample(x + u, y + v);
        const r = rgba[k],
          g = rgba[k + 1],
          b = rgba[k + 2];
        if (rgba[k + 3] < 128 || Math.max(r, g, b) < 79) continue;
        const scores = [r - g, Math.min(b - r, g - r + 18), Math.min(g - b, r - b + 16)];
        for (let a = 0; a < 3; a++) weights[a] += Math.max(0, scores[a] - 12);
      }
    const [a, b] = [0, 1, 2].sort((l, r) => weights[r] - weights[l]);
    if (weights[a] < 875) return null;
    if (weights[a] < 3 * weights[b]) return NaN;
    return a;
  }
  // Only a wholly unprinted target can be a legacy card. An erased or
  // ambiguous letter on a modern card must not unlock a visual-only win.
  const target = Array.from({ length: 4 }, (_, i) => pitch(...bassXY(i)));
  const bass = target.every((v) => v === null) ? null : target;
  if (bass && !bass.every(Number.isInteger))
    throw Object.assign(Error("Conflicting or incomplete printed target"), { code: "CONFLICT" });
  return Array.from({ length: 9 }, (_, i) => {
    const [x, y] = xy(i);
    const word = Array.from({ length: 4 }, (_, j) => pitch(x + pitchX(j), y + pitchY));
    if (!word.every(Number.isInteger)) throw Error("Unclear letter");
    return { word, seed, bass, pitches: [...notes], start: 0 };
  });
}
