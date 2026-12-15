// Cut Two heard through a loudspeaker. An acoustic path can suppress one
// of the two pitches of a pickup or a drum. Check their order, contrast
// and decay here. The notes, rests, repetitions and CRC use exactly the
// same tests as the file reader, with no access to a board or an answer.
import { decodeCutBody } from "./cut.mjs";
import { windowMeter } from "./listen.mjs";
import { beat, loopSeconds, pickup, notes } from "./music.mjs";

const fourths = [880, 1174.66, 1046.5, 1396.91];
const toms = [146.83, 110];

// A clipped attack alone can have a clear spectral peak. Verify that the
// second tom still rings in phase 58 ms later. Its 67 ms decay predicts
// an amplitude ratio near 0.42. Leave room for reflections at both ends.
function ringsOut(pcm, hz, at) {
  const length = Math.round(0.036 * hz);
  function envelope(offset) {
    const start = Math.round((at + offset) * hz);
    if (start < 0 || start + length > pcm.length) return [0, 0];
    let real = 0,
      imaginary = 0;
    for (let j = 0; j < length; j++) {
      const phase = (2 * Math.PI * toms[1] * (start + j)) / hz;
      const sample = pcm[start + j] * (1 - Math.cos((2 * Math.PI * j) / length));
      real += sample * Math.cos(phase);
      imaginary += sample * Math.sin(phase);
    }
    return [real, imaginary];
  }
  const [a, b] = envelope(0.015),
    [c, d] = envelope(0.073);
  const early = Math.hypot(a, b),
    late = Math.hypot(c, d);
  return late > early * 0.18 && late < early * 0.88 && a * c + b * d > 0.68 * early * late;
}

function chord(p, i, j) {
  return (
    p &&
    p[i] >= 0.07 &&
    p[i + 1] >= 0.07 &&
    p[i] + p[i + 1] >= 0.45 &&
    p[i] + p[i + 1] > 4 * (p[j] + p[j + 1])
  );
}

// Speaker coloration can make a weak masked note appear dominant after
// per-frame normalization. Compare absolute amplitudes, too. Require a
// lead on both passes and veto a second sustained pitch above −20 dB.
// This check can only discard a transcription, never change it.
function verifyLevels(pcm, hz, cue, word) {
  function magnitude(offset, length, frequency) {
    const start = Math.round((cue + offset) * hz);
    const n = Math.round(length * hz);
    const c = 2 * Math.cos((2 * Math.PI * frequency) / hz);
    let a = 0,
      b = 0;
    for (let i = 0; i < n; i++) {
      const sample = pcm[start + i] * (1 - Math.cos((2 * Math.PI * i) / n));
      const next = sample + c * a - b;
      b = a;
      a = next;
    }
    return Math.sqrt(a * a + b * b - c * a * b) / n;
  }

  const levels = [];
  for (const [i, note] of word.entries()) {
    if (note === null) continue;
    const t = pickup + i * beat + 0.035;
    // The second performance is synthesized at 92% of the first.
    const level = (f) => Math.sqrt(magnitude(t, 0.22, f) * (magnitude(t + 4 * beat, 0.22, f) / 0.92));
    const lead = level(notes[note]);
    if (notes.some((f) => f !== notes[note] && level(f) > 0.1 * lead)) throw Error("Concurrent pitches");
    levels.push(lead);
  }
  if (!levels.length) return;
  const reference = Math.sqrt(
    fourths.reduce((sum, f, i) => sum + magnitude(0.01 + 0.1 * (i >> 1), 0.058, f) ** 2, 0) / 4,
  );
  const quietest = Math.min(...levels);
  if (quietest < 0.5 * reference || quietest < 0.3 * Math.max(...levels)) throw Error("Conflicting dynamics");
}

function read(pcm, hz) {
  const meter = windowMeter(pcm, hz, 0.067, fourths);
  let first,
    last,
    hits = 0;
  for (let k = 0; k / 200 <= pcm.length / hz - (loopSeconds - 0.08); k++) {
    const t = k / 200;
    if (!chord(meter(t), 0, 2) || !chord(meter(t + 0.1), 2, 0)) continue;
    first ??= t;
    last = t;
    hits++;
  }
  // No matching pickup leaves the legacy Remix reader free to try.
  // Once the pickup is recognized, a contradiction vetoes this window.
  if (hits < 5) return null;
  if (last - first > 0.1) throw Error("Ambiguous Cut Two pickup");
  const cue = (first + last) / 2 - 0.018;
  if (pcm.length / hz - cue < loopSeconds - 0.018) throw Error("Incomplete Cut Two track");
  const end = windowMeter(pcm, hz, 0.067, toms);
  const firstDrum = cue + loopSeconds - pickup;
  for (let i = 0; i < 2; i++) {
    const p = end(firstDrum + (i * beat) / 4 + 0.034);
    if (!p || p[i] < 0.045 || p[i] < 4 * p[1 - i]) throw Error("Missing final drum fill");
  }
  if (!ringsOut(pcm, hz, firstDrum + beat / 4)) throw Error("Short final drum");
  const result = decodeCutBody(pcm, hz, cue);
  verifyLevels(pcm, hz, cue, result.word);
  return result;
}

// This entry point receives only the five-second circular window. A
// moving average before decimation reduces broadband noise and scan time.
// Discard the temporary samples even when the reader vetoes the clip.
export function hearAirCut(pcm, hz) {
  if (
    !(pcm instanceof Float32Array) ||
    !Number.isInteger(hz) ||
    hz < 8000 ||
    hz > 192000 ||
    pcm.length > 5 * hz
  )
    throw Error("Invalid acoustic window");
  if (pcm.length < Math.round(loopSeconds * hz)) return null;
  let step = Math.max(1, Math.floor(hz / 9600));
  while (hz % step) step--;
  const low = new Float32Array(Math.floor(pcm.length / step));
  try {
    for (let i = 0, k = 0; i < low.length; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) sum += pcm[k++];
      if (!Number.isFinite(sum)) throw Error("Invalid samples");
      low[i] = sum / step;
    }
    return read(low, hz / step);
  } finally {
    low.fill(0);
  }
}
