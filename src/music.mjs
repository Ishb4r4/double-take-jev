// One Wrong Note. A tiny synthesizer, no samples or browser APIs.
// Lead (A4, B4, C5) = four row choices. Chimes = public seed. Two high
// bells are the same pickup for every phrase. They give us a downbeat
// even after trimming, resampling, or putting the track inside a film.
import { bells, toChimes } from "./chimes.mjs";
import { rng } from "./code.mjs";

export const notes = [440, 440 * 2 ** (2 / 12), 440 * 2 ** (3 / 12)];
export const beat = 0.48;
export const pickup = beat / 2;
export const loopSeconds = beat * 9;
export const rate = 24000;
export const chimes = [
  [1318.51, 1760],
  [1567.98, 2093],
];
const table = Float32Array.from({ length: 16384 }, (_, i) => Math.sin((2 * Math.PI * i) / 16384));
const wave = (phase) => table[(phase * 16384) & 16383];
const midi = (key) => 440 * 2 ** ((key - 69) / 12);
const env = (t, attack, decay) => Math.min(1, t / attack) * Math.exp(-t / decay);
const valid = (v) => Number.isInteger(v) && v >= 0 && v <= 2;

export function voice(note, duration = 0.64, hz = rate) {
  if (!valid(note)) throw Error("Unknown pitch");
  const f = notes[note],
    track = new Float32Array(Math.ceil(duration * hz));
  for (let i = 0; i < track.length; i++) {
    const t = i / hz,
      p = f * t;
    // A glassy mallet, disappearing into the sustained fundamental.
    track[i] =
      (0.32 * env(t, 0.008, 0.285) * (wave(p) + 0.17 * wave(p * 2.002)) +
        0.06 * env(t, 0.0025, 0.042) * (wave(p * 3.001) + 0.38 * wave(p * 5.024))) *
      Math.min(1, (duration - t) * 21);
  }
  return track;
}

let accompaniment;
const leadCache = [];
export function put(signal, start, sound, gain = 1) {
  const base = Math.round(start * rate);
  for (let i = 0, n = Math.min(sound.length, signal.length - base); i < n; i++)
    signal[base + i] += sound[i] * gain;
}

// Bed is generated once and is identical for all 81 possible messages.
// Fmaj9 → G6 → Am9. A little swing on the off beats.
export function backing(includePickup = true) {
  const n = Math.round(loopSeconds * rate),
    track = new Float32Array(n),
    random = rng(234567);
  function synth(start, duration, sample) {
    const offset = Math.round(start * rate);
    for (let i = 0, N = Math.min(n - offset, Math.round(duration * rate)); i < N; i++) {
      track[i + offset] += sample(i / rate) * Math.min(1, (N - i) / 330);
    }
  }
  if (includePickup)
    for (let j = 0; j < 2; j++) {
      const [x, y] = chimes[j];
      synth(
        j * 0.1,
        0.195,
        (t) => env(t, 0.004, 0.07) * (0.151 * wave(x * t) + 0.128 * wave(y * t) + 0.032 * wave(2 * x * t)),
      );
    }
  for (const [index, root, chord] of [
    [0, 41, [53, 57, 60, 64, 67]],
    [2, 43, [55, 59, 62, 64, 67]],
    [4, 45, [52, 55, 59, 60, 64]],
  ]) {
    const start = pickup + index * beat,
      steps = index === 4 ? 4 : 2;
    for (let i = 0; i < chord.length; i++) {
      const f = midi(chord[i]);
      synth(start + i * 0.014, steps * beat + 0.12, (t) => {
        const p = f * t;
        return (
          (0.016 * wave(p * 1.001) + 0.021 * wave(p * 0.999) + 0.008 * wave(p * 2.005)) *
          env(t, 0.04, 1.38) *
          (0.78 - 0.18 * wave(t / beat + 0.16)) *
          Math.min(1, Math.max(0, steps * beat + 0.12 - t) * 5)
        );
      });
    }
    for (const [b, len, g] of [
      [0, 0.96, 1],
      [1.52, 0.35, 0.64],
      [2.03, 0.95, 0.86],
      [3.25, 0.72, 0.65],
    ]) {
      if (b >= steps) continue;
      synth(start + b * beat, len * beat, (t) => {
        const p = midi(root - 12) * t;
        return env(t, 0.016, 0.46) * (0.186 * wave(p) + 0.091 * wave(2 * p) + 0.032 * wave(3 * p)) * g;
      });
    }
  }
  const noise = () => 2 * random() - 1;
  for (let j = 0; j < 8; j++) {
    const at = pickup + j * beat;
    if (j !== 7)
      synth(
        at,
        0.28,
        (t) =>
          (0.24 * wave(52 * t + 2 * (1 - Math.exp(-38 * t))) + 0.025 * noise() * Math.exp(-260 * t)) *
          env(t, 0.002, 0.088),
      );
    if (j % 2) {
      let last = 0;
      synth(at + 0.007, 0.19, (t) => {
        let r = noise(),
          low = (last = 0.68 * last + 0.32 * r);
        return (
          env(t, 0.003, 0.05) * (0.193 * (r - low) + 0.068 * wave(200 * t)) * (0.72 + 0.28 * wave(75 * t))
        );
      });
    }
    for (const [pos, g] of [
      [0, 0.018],
      [0.516, 0.049],
      [0.78, j % 2 ? 0.023 : 0.008],
    ]) {
      let last = 0;
      synth(at + beat * pos, 0.09, (t) => {
        const v = noise(),
          d = v - last;
        last = v;
        return g * d * env(t, 0.0009, 0.024);
      });
    }
  }
  // Last half-beat rings out. No clicks at the loop boundary.
  for (let i = 0; i < n; i++) track[i] *= Math.min(1, (n - i) / (0.132 * rate));
  return track;
}

const bellCache = [];
export function pling(n) {
  const snd = new Float32Array(Math.round(0.208 * rate));
  for (let i = 0; i < snd.length; i++) {
    const t = i / rate,
      p = bells[n] * t;
    snd[i] =
      (0.083 * wave(p) + 0.009 * wave(2.003 * p)) * env(t, 0.008, 0.139) * Math.min(1, (0.208 - t) / 0.04);
  }
  return snd;
}
// A second player. The public target sounds one octave below the melody.
// The same four bass notes are under every record. They never specify a
// record number or a pixel. A single exported Remix has no target line.
export const bassNotes = notes.map((f) => f / 2);
export function pluck(n) {
  if (!valid(n)) throw Error("Unknown bass note");
  const out = new Float32Array(Math.round(0.398 * rate)),
    f = bassNotes[n];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      p = f * t;
    out[i] =
      0.178 *
      env(t, 0.009, 0.224) *
      (wave(p) + 0.093 * wave(p * 3.001) * Math.exp(-t * 13) + 0.042 * wave(p * 5.003)) *
      Math.min(1, (out.length - i) / (0.079 * rate));
  }
  return out;
}
const lowCache = [];
export function compose(word, seed, layer = "full", bass) {
  if (!Array.isArray(word) || word.length !== 4 || !Array.from(word).every(valid))
    throw Error("Four pitches required");
  const track = (accompaniment ??= backing()).slice();
  if (layer !== "full") track.fill(0, Math.floor(pickup * rate));
  if (seed !== undefined && layer !== "lead") {
    toChimes(seed).forEach((v, i) =>
      put(track, pickup + (i * beat) / 2 + 0.033, (bellCache[v] ??= pling(v)), layer === "chimes" ? 3 : 1),
    );
  }
  if (layer !== "chimes")
    for (let j = 0; j < 8; j++) {
      const note = word[j % 4],
        v = (leadCache[note] ??= voice(note));
      const at = pickup + j * beat;
      put(track, at, v, j < 4 ? 1 : 0.9);
      put(track, at + beat * 0.75, v, 0.088);
      if (j > 3) put(track, at + beat * 0.517, v, 0.17);
    }
  if (bass) {
    if (!Array.isArray(bass) || bass.length !== 4 || !Array.from(bass).every(valid))
      throw Error("Four bass notes required");
    for (let i = 0; i < 8; i++) {
      const n = bass[i % 4];
      put(track, pickup + i * beat + 0.065, (lowCache[n] ??= pluck(n)), i % 2 ? 0.89 : 1);
    }
  }
  // Soft limiter and a short, silent tail.
  for (let i = 0; i < track.length; i++) {
    const v = track[i] * 1.27;
    track[i] = (v / Math.sqrt(1 + v * v)) * Math.min(1, (track.length - i) / (0.1 * rate));
  }
  return track;
}

// A standard mono 16-bit WAV. No tag, title, custom chunk, or steganography.
export function waveFile(track, hz = rate) {
  if (!Number.isInteger(hz) || hz < 8000 || hz > 192000 || track.length > hz * 120)
    throw Error("Invalid track");
  const bytes = new Uint8Array(44 + track.length * 2),
    view = new DataView(bytes.buffer);
  function tag(i, s) {
    for (const c of s) bytes[i++] = c.charCodeAt(0);
  }
  const short = (i, v) => view.setInt16(i, v, true),
    uint = (i, v) => view.setUint32(i, v, true);
  tag(0, "RIFF");
  uint(4, bytes.length - 8);
  tag(8, "WAVEfmt ");
  uint(16, 16);
  short(20, 1);
  short(22, 1);
  uint(24, hz);
  uint(28, 2 * hz);
  short(32, 2);
  short(34, 16);
  tag(36, "data");
  uint(40, track.length * 2);
  for (let i = 0; i < track.length; i++)
    short(44 + i * 2, Math.round(Math.max(-1, Math.min(1, track[i])) * 32767));
  return bytes;
}

// Assemble nine individual performances. No track list or cue sheet
// travels with the audio. A receiver has to find each pickup again.
export function pressAlbum(words, seed, bass) {
  if (!Array.isArray(words) || words.length !== 9) throw Error("Expected nine tracks");
  const n = Math.round(loopSeconds * rate),
    out = new Float32Array(n * 9);
  words.forEach((w, i) => out.set(compose(w, seed, "full", bass), i * n));
  return out;
}
