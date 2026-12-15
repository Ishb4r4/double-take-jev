// A suite is one continuous recording. Codec priming and tail padding
// can move the entire performance, never the four takes independently.
import { hearShort } from "./short.mjs";
import { loopSeconds, pickup } from "./music.mjs";

const takes = 4;
export const suiteSeconds = takes * loopSeconds;

// The independent player uses the same sample index to replay each take.
export function suiteStart(pcm, hz) {
  if (!(pcm instanceof Float32Array) || !Number.isInteger(hz) || hz < 8000 || hz > 192000)
    throw Error("Invalid samples");
  const padding = pcm.length - Math.round(suiteSeconds * hz);
  if (padding < -1 || padding > 0.5 * hz) throw Error("Expected four complete takes");
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw Error("Invalid samples");
  // Locate the attack of the first pickup, independently of playback level.
  // The exact marker, two copies of each beat, shuffle CRC and closing
  // drum fill must still pass hearShort on every individual take.
  let peak = 0;
  for (let i = 0; i < padding + pickup * hz; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  if (peak === 0) throw Error("Missing opening bells");
  let onset = 0;
  while (Math.abs(pcm[onset]) < 0.1 * peak) onset++;
  const start = Math.max(0, Math.min(padding, onset - Math.round(0.001 * hz)));
  // A small guard allows ringing from a lossy encoder at the very end.
  for (let i = start + Math.round((suiteSeconds + 0.008) * hz); i < pcm.length; i++)
    if (Math.abs(pcm[i]) > 0.1 * peak) throw Error("Unexpected audio after last take");
  return start;
}

function sameClock(first, next, hz) {
  // Every pickup is the same audible flourish. Correlate only its first
  // 180 ms. Independent alignment of four overlapping windows would also
  // accept unrelated edits with gaps or a clipped transition.
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < 0.18 * hz; i++) {
    const a = first[i],
      b = next[i];
    aa += a * a;
    bb += b * b;
    ab += a * b;
  }
  return ab > 0.72 * Math.sqrt(aa * bb);
}

// In the hard-mute film the last chapter returns to the lead-only mix.
// Both pickups have the same two root tones. Compare their phase at the
// original sample positions even when the upper harmony has changed.
function sameRoots(first, next, hz) {
  for (const [start, frequency] of [
    [0.012, 880],
    [0.112, 1046.5],
  ]) {
    let ax = 0,
      ay = 0,
      bx = 0,
      by = 0;
    for (let i = Math.round(start * hz); i < (start + 0.068) * hz; i++) {
      const angle = (2 * Math.PI * i * frequency) / hz,
        x = Math.cos(angle),
        y = Math.sin(angle);
      ax += first[i] * x;
      ay += first[i] * y;
      bx += next[i] * x;
      by += next[i] * y;
    }
    if (!(ax * bx + ay * by > 0.95 * Math.hypot(ax, ay) * Math.hypot(bx, by))) return false;
  }
  return true;
}

export function hearSuite(pcm, hz) {
  const start = suiteStart(pcm, hz);
  const at = (i) => start + Math.round(i * loopSeconds * hz);
  const first = pcm.subarray(start, at(1));
  const suite = [];
  for (let i = 0; i < takes; i++) {
    const part = pcm.subarray(at(i), at(i + 1));
    const read = hearShort(part, hz);
    if (i) {
      const finale = i === takes - 1 && suite[0].hard && !read.hard;
      if (
        finale ? !sameRoots(first, part, hz) : !!suite[0].hard !== !!read.hard || !sameClock(first, part, hz)
      )
        throw Error("Takes are not contiguous");
    }
    if (i && read.seed !== suite[0].seed) throw Error("Inconsistent shuffle");
    suite.push(read);
  }
  return suite;
}
