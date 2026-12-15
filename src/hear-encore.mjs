// Read the solos without knowing the duet. A quiet backing is allowed on
// a rest. Reject the gap between a rest and a distinct lead, never fill it.
import { hearBeat } from "./beat.mjs";
import { hearCut } from "./cut.mjs";
import { encore } from "./encore.mjs";
import { windowMeter } from "./listen.mjs";
import { beat, loopSeconds, notes, pickup, rate } from "./music.mjs";

function solo(meter, start) {
  const part = [];
  for (let i = 0; i < 4; i++) {
    const levels = meter(pickup + (start + i) * beat + 0.035);
    if (!levels) throw Error("Missing solo");
    const peak = Math.max(...levels);
    const n = levels.indexOf(peak);
    if (peak < 0.016) part.push(null);
    else if (peak > 0.16 && levels.every((x, j) => j === n || peak > 6 * x)) part.push(n);
    else throw Error("Unclear solo");
  }
  if (part.filter(Number.isInteger).length !== 1) throw Error("Expected one note per solo");
  return part;
}

function cubic(x, t) {
  const i = Math.floor(t),
    f = t - i;
  const a = x[i - 1] ?? 0,
    b = x[i] ?? 0,
    c = x[i + 1] ?? 0,
    d = x[i + 2] ?? 0;
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

// Browser resamplers may shift the waveform by a fraction of a sample.
// Fit one constant offset using only the fixed opening bells. No local
// shifts, gain fitting or timing correction are allowed inside the song.
function phase(pcm, hz, ref) {
  let xy = 0,
    xx = 0;
  for (let i = 5; i < hz * 0.18; i++) {
    const t = (i * rate) / hz;
    const slope = 2 * (cubic(ref, t + 0.25) - cubic(ref, t - 0.25));
    xy += slope * (pcm[i] - cubic(ref, t));
    xx += slope * slope;
  }
  const offset = xy / xx;
  if (!(Math.abs(offset) < 0.16)) throw Error("Unexpected encore timing");
  return offset;
}

// Check the entire recording, not just the windows used to identify notes.
// Native exports use a tight PCM16 tolerance. Browser rate conversion can
// filter the noisy attacks. Bound the raw error locally by the reference's
// high-frequency energy and also check the smoothed error sample by sample.
function checkAudio(pcm, hz, ref) {
  if (hz === rate) {
    for (let i = 0; i < pcm.length; i++)
      if (Math.abs(pcm[i] - ref[i]) > 2 / 32768) throw Error("Altered encore");
    return;
  }
  const offset = phase(pcm, hz, ref);
  const block = Math.round(0.006 * hz),
    width = Math.round(0.00022 * hz);
  const errors = new Float64Array(width),
    sums = new Float64Array(width);
  let sum = 0,
    smooth = 0,
    energy = 0,
    rough = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = (i * rate) / hz + offset,
      j = Math.round(t);
    const error = pcm[i] - cubic(ref, t);
    const slot = i % width;
    sum += error - errors[slot];
    errors[slot] = error;
    smooth += sum - sums[slot];
    sums[slot] = sum;
    if (Math.abs(smooth) > 0.004 * width * width) throw Error("Unexpected encore audio");
    energy += error * error;
    rough += ((ref[j - 1] ?? 0) - 2 * (ref[j] ?? 0) + (ref[j + 1] ?? 0)) ** 2;
    if ((i + 1) % block === 0 || i === pcm.length - 1) {
      if (energy > 0.32 ** 2 * rough + 0.002 ** 2 * block) throw Error("Altered encore");
      energy = rough = 0;
    }
  }
}

export function hearEncore(pcm, hz) {
  if (!(pcm instanceof Float32Array) || !Number.isInteger(hz) || hz < 22050 || hz > 192000)
    throw Error("Expected PCM samples at 22.05–192 kHz");
  const span = Math.round(loopSeconds * hz);
  // Some native browser decoders round the output down by up to one
  // source sample. The game's original 24 kHz file must be exact.
  const missing = Math.round(2 * loopSeconds * hz) - pcm.length;
  if (missing < 0 || missing > (hz === rate ? 0 : Math.max(1, Math.ceil(hz / rate) - 1)))
    throw Error("Expected the complete 8.64 second encore");
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw Error("Invalid samples");
  const first = pcm.subarray(0, span),
    joint = pcm.subarray(span);
  const meter = windowMeter(first, hz, 0.22, notes);
  const a = solo(meter, 0),
    b = solo(meter, 4);
  const { word, seed } = hearCut(joint, hz);
  if (word.some((n, i) => (a[i] !== null && b[i] !== null) || (a[i] ?? b[i]) !== n))
    throw Error("The two solos disagree with the duet");
  const rhythm = hearBeat(first, hz);
  if (hearBeat(joint, hz) !== rhythm) throw Error("Conflicting drum parts");
  // Also rejects a broken rhythm read as null on both passes, mixed
  // shuffles, missing fills and foreign sounds between the meter windows.
  checkAudio(pcm, hz, encore(a, word, seed, rhythm).pcm);
  return { word, seed, parts: [a, b, word], rhythm };
}
