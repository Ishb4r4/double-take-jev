// The score of a guest performance is printed in plain sight. Each
// record centre is pink (miss), blue (good), or lime (perfect). The
// eight coloured notches on the wristband indicate mode and checksum.
// No data from a file name, EXIF, QR code or remote service.
import { xy } from "./print.mjs";
import { pass, unpass } from "./stage.mjs";
export const bandX = (i) => 457 + i * 39;
export const bandY = 355;
export function notches(slug, mode) {
  return [
    mode === "calm" ? 1 : 0,
    ...Array.from(parseInt(slug.slice(-2), 36).toString(3).padStart(7, "0"), Number),
  ];
}
export function readGuest(report, { pixels, tracks, card }) {
  if (!card || !pixels || pixels.length !== 540 * 675 * 4 || tracks.length !== 9) return null;
  if (
    tracks.some(
      (t) => t.seed !== report.seed || !t.bass || t.bass.some((v, j) => v !== report.reading.rows[j]),
    )
  )
    return null;
  function color(x, y, wide = false) {
    const weights = [0, 0, 0];
    for (let u = -11; u <= 11; u++)
      for (let v = -10; v <= 10; v++) {
        const a = x + u * (wide ? 2.58 : 1),
          b = y + v * (wide ? 2.45 : 1);
        if (wide && Math.hypot(a - x, b - y) > 30) continue;
        const j = 4 * (Math.floor(a / 2) + Math.floor(b / 2) * 540);
        const r = pixels[j],
          g = pixels[j + 1],
          blue = pixels[j + 2];
        if (Math.max(r, g, blue) < 108) continue;
        const s = [r - g, Math.min(blue - r, g - r + 18), Math.min(g - blue, r - blue + 16)];
        for (let k = 0; k < 3; k++) weights[k] += Math.max(0, s[k] - 20);
      }
    const [m, n] = [0, 1, 2].sort((a, b) => weights[b] - weights[a]);
    return weights[m] > 4700 && weights[m] > weights[n] * 4 ? m : -1;
  }
  const band = Array.from({ length: 8 }, (_, i) => color(bandX(i), bandY));
  if (band[0] === 2 || band.includes(-1)) return null;
  const grades = tracks.map((_, i) => {
    const [x, y] = xy(i);
    return color(x, y - 35, true);
  });
  if (grades.includes(-1) || (band[0] === 1 && grades.includes(2))) return null;
  const mode = band[0] === 1 ? "calm" : "play",
    words = tracks.map((t) => t.word);
  const slug = pass(words, grades, mode);
  if (!notches(slug, mode).every((n, i) => n === band[i])) return null;
  return unpass(report, slug);
}
