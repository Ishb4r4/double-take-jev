// Signal-only receiver. This module has no access to a filename, to the
// answer sheet, or to a Jev result. Locate the pickup, then measure each
// lead note twice. A weak or contradictory signal is not a valid word.
import { bells, fromChimes } from "./chimes.mjs";
import { notes, chimes, beat, pickup, bassNotes } from "./music.mjs";

export function readWav(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) throw Error("Bad audio");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (i) => v.getUint32(i, true),
    u16 = (i) => v.getUint16(i, true);
  const is = (i, s) => [...s].every((c, j) => bytes[i + j] === c.charCodeAt(0));
  if (!is(0, "RIFF") || !is(8, "WAVE") || u32(4) + 8 > bytes.length) throw Error("Expected a WAV file");
  let hz = 0,
    stride = 0,
    channels = 0;
  const end = u32(4) + 8;
  for (let i = 12; i + 8 <= end;) {
    const length = u32(i + 4),
      pos = i + 8;
    if (length > end - pos) throw Error("Truncated chunk");
    if (is(i, "fmt ")) {
      if (length < 16 || u16(pos) !== 1 || u16(pos + 14) !== 16) throw Error("Expected PCM16");
      channels = u16(pos + 2);
      hz = u32(pos + 4);
      stride = u16(pos + 12);
      if (![1, 2].includes(channels) || stride !== 2 * channels || hz < 8000 || hz > 192000)
        throw Error("Unsupported format");
    }
    if (is(i, "data")) {
      if (!stride || !length || length % stride || length / stride > hz * 60) throw Error("Bad length");
      const pcm = new Float32Array(length / stride);
      for (let k = 0; k < pcm.length; k++) {
        let a = v.getInt16(pos + stride * k, true);
        if (channels === 2) a = (a + v.getInt16(pos + stride * k + 2, true)) / 2;
        pcm[k] = a / 32768;
      }
      return { pcm, hz };
    }
    i = pos + length + (length % 2);
  }
  throw Error("No audio");
}

export function windowMeter(pcm, hz, seconds, freq) {
  // Goertzel on a Hann window. The ratio is independent of overall gain.
  const n = Math.round(seconds * hz);
  const hann = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  const factors = freq.map((f) => 2 * Math.cos((2 * Math.PI * f) / hz)),
    frame = new Float32Array(n);
  return (time) => {
    const start = Math.round(time * hz);
    if (start < 0 || start + n > pcm.length) return null;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const x = pcm[start + i] * hann[i];
      frame[i] = x;
      energy += x * x;
    }
    if (!(energy > n * 1e-11)) return null;
    return factors.map((c) => {
      let a = 0,
        b = 0;
      for (let i = 0; i < n; i++) {
        const v = frame[i] + c * a - b;
        b = a;
        a = v;
      }
      return (3 * (a * a + b * b - c * a * b)) / (n * energy);
    });
  };
}

export function listen(pcm, hz, all = false) {
  if (!(pcm instanceof Float32Array) || !Number.isFinite(hz) || hz < 8000 || hz > 192000)
    throw Error("Invalid samples");
  const seconds = pcm.length / hz;
  if (seconds < 4.06 || seconds > 60) throw Error("Expected a complete short clip");
  // Only the audible pickup provides alignment. No reliance on frame
  // zero or the trailing length. Run the timing search at a lower rate.
  const step = Math.max(1, Math.floor(hz / 9000));
  const low = new Float32Array(Math.floor(pcm.length / step));
  for (let i = 0, k = 0; i < low.length; i++) {
    let v = 0;
    for (let j = 0; j < step; j++) v += pcm[k++];
    low[i] = v / step;
  }
  const intro = windowMeter(low, hz / step, 0.065, chimes.flat()),
    tone = windowMeter(pcm, hz, 0.23, notes);
  const bell = windowMeter(pcm, hz, 0.121, bells);
  const candidates = [];
  for (let k = 0; k / 100 <= seconds - 3.9; k++) {
    const time = k / 100;
    const a = intro(time);
    if (!a || a[0] < 0.025 || a[1] < 0.025) continue;
    const b = intro(time + 0.1);
    if (!b || b[2] < 0.025 || b[3] < 0.025) continue;
    const score = a[0] + a[1] + b[2] + b[3] - a[2] - a[3] - b[0] - b[1];
    if (score > 0.47 && a[0] + a[1] > 2 * (a[2] + a[3]) && b[2] + b[3] > 2 * (b[0] + b[1]))
      candidates.push({ score, start: time - 0.015 });
  }
  candidates.sort((a, b) => b.score - a.score);
  // Resolve the earliest distinct pickup first, taking the strongest
  // local alignment of that pickup. Don't fish for a word the board likes.
  const distinct = [];
  for (const c of candidates) if (!distinct.some((v) => Math.abs(c.start - v.start) < 0.14)) distinct.push(c);
  distinct.sort((a, b) => a.start - b.start);
  if (!distinct.length) throw Error("Missing two-bell pickup");
  function decodeCue(cue) {
    const word = [],
      strength = [];
    for (let j = 0; j < 8; j++) {
      const p = tone(cue.start + pickup + j * beat + 0.036);
      if (!p) throw Error("Missing lead");
      const [first, second] = [0, 1, 2].sort((a, b) => p[b] - p[a]);
      if (!(p[first] > 0.034 && p[first] > 4 * p[second])) throw Error("Unclear pitch");
      if (j < 4) {
        word.push(first);
        strength.push(p[first]);
      } else {
        if (word[j - 4] !== first) throw Error("Two phrases disagree");
        strength[j - 4] = Math.min(strength[j - 4], p[first]);
      }
    }
    // The higher line is the same for every note change on this board.
    const pitches = [],
      quality = [];
    for (let i = 0; i < 16; i++) {
      const p = bell(cue.start + pickup + (i * beat) / 2 + 0.066);
      if (!p) break;
      const [a, b] = [0, 1, 2, 3, 4, 5].sort((x, y) => p[y] - p[x]);
      quality.push([p[a], p[a] / p[b]]);
      pitches.push(a);
    }
    let seed = null;
    if (
      quality.length === 16 &&
      quality.every(([peak, ratio]) => peak > 0.00125 && ratio > 1.02) &&
      quality.filter(([peak, ratio]) => peak > 0.003 && ratio > 1.95).length >= 12
    ) {
      try {
        seed = fromChimes(pitches);
      } catch {
        /* The lead may still be audible alone. */
      }
    }
    return { word, seed, start: Math.max(0, cue.start), strength, pitches, quality };
  }
  if (all) {
    const tracks = distinct.map(decodeCue);
    if (tracks.length === 9) {
      const pattern = recoverBass(pcm, hz, tracks);
      if (pattern) for (const item of tracks) item.bass = pattern;
    }
    return tracks;
  }
  return decodeCue(distinct[0]);
}

// Each of the four low notes plays twice on each of nine records. A
// supermajority is required for every note. Old accompaniment can leak
// faint energy into these bins, even with no recorded bass. Distinguish
// that case from a partial target, two simultaneous notes or a splice.
function recoverBass(pcm, hz, tracks) {
  const power = windowMeter(pcm, hz, 0.223, bassNotes);
  const target = [];
  let audible = false;
  for (let beatIndex = 0; beatIndex < 4; beatIndex++) {
    const votes = [0, 0, 0],
      clear = [false, false, false];
    for (const track of tracks)
      for (const offset of [0, 4]) {
        const a = power(track.start + pickup + (beatIndex + offset) * beat + 0.087);
        if (!a) continue;
        const [best, next] = [0, 1, 2].sort((i, j) => a[j] - a[i]);
        const strong = a[best] > 0.035;
        if (strong) audible = true;
        if (a[best] > 0.012 && a[best] > a[next] * 3.75) {
          votes[best]++;
          if (strong) clear[best] = true;
        }
      }
    const n = votes.indexOf(Math.max(...votes));
    if (votes[n] >= 13 && votes.every((v, i) => i === n || (v <= 2 && !clear[i]))) target.push(n);
  }
  if (!audible && !target.length) return null;
  if (target.length !== 4)
    throw Object.assign(Error("Conflicting or incomplete bass line"), { code: "CONFLICT" });
  return target;
}
