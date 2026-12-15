import { rate } from "./music.mjs";
// A 1024-sample AAC frame at either supported native video rate. The
// online player decodes the file at 24 kHz. Exact about the offset, but
// independent of overall level or an inverted speaker polarity.
export const videoShifts = [48000, 44100].map((hz) => Math.round((1024 * rate) / hz));
export function pickupLevel(pcm, reference, shift = 0) {
  let ab = 0,
    aa = 0,
    bb = 0,
    peak = 0;
  for (let i = Math.round(0.025 * rate); i < 0.18 * rate; i++) {
    const a = pcm[i],
      b = reference[i + shift];
    aa += a * a;
    bb += b * b;
    ab += a * b;
    peak = Math.max(peak, Math.abs(a));
  }
  return Math.abs(ab) > 0.97 * Math.sqrt(aa * bb) ? peak : 0;
}
