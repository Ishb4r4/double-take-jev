// Cyclic parity for four columns of 4 base-six digits. In every half
// beat play a data bell and the sum of its next two neighbours modulo 6.
// Any surviving pair covers one edge or one diagonal of the cycle.
// The peeling decoder resolves both missing columns without guessing.
import { bells, fromChimes, toChimes } from "./chimes.mjs";
import { backing, beat, loopSeconds, notes, pickup, put, rate, voice } from "./music.mjs";
import { windowMeter } from "./listen.mjs";
import { checkMargins } from "./cut.mjs";
import { pickupLevel, videoShifts } from "./pickup.mjs";

const step = beat / 4;
// The 16 original bells occupy two bars of eight eighth notes each.
// Shift by whole beats inside a bar, keeping the same subdivision.
const plus = (i, n = 1) => Math.floor(i / 8) * 8 + ((i + 2 * n) % 8);
export function toMosaic(seed) {
  const a = toChimes(seed);
  return a.flatMap((x, i) => [x, (a[plus(i)] + a[plus(i, 2)]) % 6]);
}
// A surviving beat i carries its own column A[i] and the parity column
// P[i] = A[i+1] + A[i+2] modulo six, with indices wrapping at four.
// With i and i+1, recover A[i+2] from P[i], then A[i+3] from P[i+1].
// With i and i+2, each parity gives one missing column immediately.
// One surviving beat is insufficient. The CRC detects many bad reads,
// but does not authenticate a recording or guarantee correct lead notes.
export function fromMosaic(pitches) {
  if (
    !Array.isArray(pitches) ||
    pitches.length !== 32 ||
    !Array.from(pitches).every((v) => v === null || (Number.isInteger(v) && v >= 0 && v < 6))
  )
    throw Error("Invalid bells");
  const data = pitches.filter((_, i) => !(i & 1));
  let surviving = 0;
  for (let i = 0; i < 4; i++) {
    const keep = pitches[4 * i] !== null;
    for (let j = 0; j < 8; j++) {
      const k = (j < 4 ? 0 : 16) + 4 * i + (j % 4);
      if ((pitches[k] !== null) !== keep) throw Error("Incomplete column");
    }
    if (keep) surviving++;
  }
  if (surviving < 2) throw Error("Too few intact beats");
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < 16; i++) {
      const parity = pitches[i * 2 + 1];
      if (parity === null) continue;
      const j = plus(i),
        k = plus(i, 2);
      if (data[j] === null && data[k] !== null) data[j] = (parity + 6 - data[k]) % 6;
      if (data[k] === null && data[j] !== null) data[k] = (parity + 6 - data[j]) % 6;
      if (data[k] !== null && data[j] !== null && (data[j] + data[k]) % 6 !== parity)
        throw Error("Contradictory bells");
    }
  return fromChimes(data);
}
// Open fifths A5–E6 and C6–G6 distinguish this format from the two
// fourths in Cut Two. The pickup and closing toms
// establish the 125 bpm clock and are outside the eight erasable windows.
const fifths = [880, 1318.51, 1046.5, 1567.98],
  toms = [146.83, 110];
function prepare() {
  const track = backing(false);
  for (let j = 0; j < 2; j++) {
    const x = fifths[2 * j],
      y = fifths[2 * j + 1];
    for (let k = 0; k < rate * 0.134; k++) {
      const t = k / rate,
        a = t * Math.PI * 2;
      const g = Math.min(1, t / 0.004, (0.134 - t) / 0.034) * Math.exp(-t / 0.088);
      track[(j * rate) / 10 + k] +=
        g * (0.176 * Math.sin(x * a) + 0.152 * Math.sin(y * a) + 0.024 * Math.sin(2.003 * x * a));
    }
    const base = Math.round((loopSeconds - pickup + j * step) * rate);
    for (let k = 0; k < rate * step; k++) {
      const t = k / rate;
      const g = Math.min(1, t / 0.003, (step - t) / 0.025) * Math.exp(-t / 0.067);
      const phase = toms[j] * t + 0.19 * (1 - Math.exp(-132 * t));
      track[base + k] += 0.117 * g * Math.sin(2 * Math.PI * phase);
    }
  }
  return track;
}
// Short mallets fit between sixteenth notes. The offbeat parity
// mallets are a little softer, with exactly the same six pitches.
function bell(n) {
  const len = 0.106,
    wave = new Float32Array(len * rate);
  for (let j = 0; j < wave.length; j++) {
    const t = j / rate,
      phase = bells[n] * t * Math.PI * 2;
    const a = Math.min(1, t / 0.006, (len - t) / 0.013) * Math.exp(-t / 0.089);
    wave[j] = (0.118 * Math.sin(phase) + 0.008 * Math.sin(2.006 * phase)) * a;
  }
  return wave;
}
let bed;
const chime = [],
  lead = [],
  echo = [];
export function mosaicPCM(word, seed) {
  if (
    !Array.isArray(word) ||
    word.length !== 4 ||
    !Array.from(word).every((v) => Number.isInteger(v) && v >= 0 && v < 3)
  )
    throw Error("Expected four lead notes");
  const pitches = toMosaic(seed),
    track = (bed ??= prepare()).slice();
  pitches.forEach((v, i) => put(track, pickup + i * step + 0.007, (chime[v] ??= bell(v)), i % 2 ? 0.93 : 1));
  for (let i = 0; i < 8; i++) {
    const n = word[i % 4],
      at = pickup + i * beat;
    put(track, at, (lead[n] ??= voice(n, 0.44)), i < 4 ? 1 : 0.92);
    if (i >= 4) put(track, at + beat * 0.52, (echo[n] ??= voice(n, 0.19)), 0.34);
  }
  for (let i = 0; i < track.length; i++) {
    const v = track[i] * 1.27;
    track[i] = v / Math.sqrt(1 + v * v);
  }
  // Rest all instruments at the same zero crossing. Removing a whole
  // window then creates no click and changes no surviving sample.
  const gate = Math.round(0.003 * rate);
  for (let i = 0; i <= 8; i++) {
    const t = Math.round((pickup + beat * i) * rate);
    for (let j = 0; j < gate; j++) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * j) / gate);
      track[t + j] *= w;
      track[t - 1 - j] *= w;
    }
  }
  return track;
}
// Operate on the original mix itself. The complete windows, including
// lead, tails, bells, backing and drums, are zeroed in both repeats.
// Bit 0 = first beat, bit 3 = fourth. Mask 0b1010 mutes beats 2 and 4.
// Pass one complete, unpadded master. Time never shifts and the master
// stays untouched. Masks erasing three or four beats can be rendered,
// but there are not enough bells for an independent reading.
export function muteBeats(pcm, hz, mask) {
  if (!Number.isInteger(mask) || mask < 0 || mask > 15) throw Error("Bad mask");
  if (
    !(pcm instanceof Float32Array) ||
    !Number.isInteger(hz) ||
    hz < 8000 ||
    hz > 192000 ||
    pcm.length !== Math.round(hz * loopSeconds)
  )
    throw Error("Expected one unpadded Mosaic master");
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw Error("Invalid sample");
  const copy = pcm.slice();
  for (let i = 0; i < 8; i++)
    if (mask & (1 << (i % 4)))
      copy.fill(0, Math.round((pickup + i * beat) * hz), Math.round((pickup + (i + 1) * beat) * hz));
  return copy;
}
function power(pcm, hz, t, d) {
  const start = Math.round(t * hz),
    end = Math.round((t + d) * hz);
  let x = 0;
  for (let i = Math.max(0, start); i < Math.min(end, pcm.length); i++) x += pcm[i] * pcm[i];
  return x / (end - start);
}
function anchor(pcm, hz) {
  const meter = windowMeter(pcm, hz, 0.067, fifths);
  const hits = [];
  for (let k = 0; k / 200 <= pcm.length / hz - (loopSeconds - 0.08); k++) {
    const t = k / 200;
    const a = meter(t);
    if (!a || a[0] < 0.25 || a[1] < 0.25 || a[0] + a[1] < 0.83) continue;
    const b = meter(t + 0.1);
    if (!b || b[2] < 0.25 || b[3] < 0.25 || b[2] + b[3] < 0.83) continue;
    hits.push(t);
  }
  if (hits.length < 5 || hits.at(-1) - hits[0] > 0.1) throw Error("Expected two fifths");
  // A pair of sustained fifths narrows the search to one attack.
  // Refine to a millisecond using the rise into the first chord.
  const rough = (hits[0] + hits.at(-1)) / 2 - 0.018;
  const level = power(pcm, hz, rough + 0.004, 0.07);
  let cue = rough;
  for (let i = -21; i <= 21; i++) {
    const t = rough + i * 0.001;
    if (power(pcm, hz, t, 0.005) > 0.35 * level) {
      cue = t + 0.001;
      break;
    }
  }
  // Some native MP4 decoders trim one extra AAC frame. The demuxer
  // restores its duration with silence. Use the remaining two chords
  // to establish zero, only for this exact delay and a full-length take.
  if (
    hz === rate &&
    pcm.length === Math.round(rate * loopSeconds) &&
    cue > 0.014 &&
    videoShifts.includes(pcm.findIndex((v) => v !== 0)) &&
    pickupLevel(pcm, (bed ??= prepare()))
  )
    cue = 0;
  if (pcm.length / hz - cue < loopSeconds - 0.018) throw Error("Clipped tail");
  const end = windowMeter(pcm, hz, 0.067, toms);
  for (let i = 0; i < 2; i++) {
    const p = end(cue + loopSeconds - pickup + i * step + 0.034);
    if (!p || p[i] < 0.56) throw Error("Missing closing drum");
  }
  checkMargins(pcm, hz, cue);
  return { cue, level };
}
function peak(p, min, ratio, kind) {
  if (!p) throw Error("Missing " + kind);
  const i = p.indexOf(Math.max(...p));
  if (p[i] <= min || p.some((v, k) => k !== i && p[i] <= ratio * v)) throw Error("Unclear " + kind);
  return i;
}
// File reader, independent of the filename, deck, mask and answer key.
// Every surviving lead must agree at its attack and its decay and in
// the second bar. Alignment tolerates codec padding, not missing time.
export function hearMosaic(pcm, hz) {
  if (
    !(pcm instanceof Float32Array) ||
    !Number.isInteger(hz) ||
    hz < 8000 ||
    hz > 192000 ||
    pcm.length / hz < loopSeconds - 0.01 ||
    pcm.length / hz > loopSeconds + 1.5
  )
    throw Error("Expected a complete clip");
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw Error("Invalid sample");
  const { cue, level } = anchor(pcm, hz);
  const tone = windowMeter(pcm, hz, 0.198, notes),
    tail = windowMeter(pcm, hz, 0.108, notes);
  const meter = windowMeter(pcm, hz, 0.067, bells);
  const word = [],
    pitches = [];
  for (let i = 0; i < 8; i++) {
    const t = cue + pickup + beat * i;
    // Compare the interior of each window against the pickup. Ignore
    // small edge offsets and codec ringing, never an intact backing.
    const quiet = power(pcm, hz, t + 0.053, 0.374) < level * 0.002;
    const note = quiet ? null : peak(tone(t + 0.057), 0.135, 16, "note");
    if (!quiet && peak(tail(t + 0.292), 0.042, 12, "tail") !== note) throw Error("Contradictory tail");
    if (i < 4) word.push(note);
    else if (word[i - 4] !== note) throw Error("Phrase mismatch");
    for (let j = 0; j < 4; j++)
      pitches.push(quiet ? null : peak(meter(t + j * step + 0.027), 0.008, 3, "bell"));
  }
  return { word, seed: fromMosaic(pitches) };
}
