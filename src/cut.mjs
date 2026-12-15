// Cut Two. Each surviving answer gets one beat in each of two phrases.
// A rest contains only the backing and the public shuffle. No echo or
// gain envelope extends across the boundary of a lead note.
import { deal, ids } from "./code.mjs";
import { bells, fromChimes, toChimes } from "./chimes.mjs";
import { backing, beat, loopSeconds, notes, pickup, pling, put, rate, voice } from "./music.mjs";
import { windowMeter } from "./listen.mjs";

function validate(word) {
  if (
    !Array.isArray(word) ||
    word.length !== 4 ||
    !Array.from(word).every((v) => v === null || v === 0 || v === 1 || v === 2)
  )
    throw Error("Expected four notes or rests");
}

// Exact intersection, even if it is empty. Do not correct a contradiction.
export function narrow(seed, word) {
  validate(word);
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) throw Error("Invalid shuffle");
  const { rounds } = deal(seed);
  return ids.filter((id) => word.every((v, i) => v === null || rounds[i][v].includes(id)));
}

// A5–D6, C6–F6. These rising fourths identify the format by ear and
// establish the clock. Neither the shuffle nor the word changes them.
const fourths = [880, 1174.66, 1046.5, 1396.91];
// A pair of low toms in the last half-beat cues the loop. Their fixed
// rhythm also distinguishes a finished take from a silence-padded cut.
const toms = [146.83, 110];
function band() {
  const track = backing(false);
  for (let i = 0; i < 2; i++) {
    const x = fourths[2 * i],
      y = fourths[2 * i + 1];
    for (let j = 0; j < rate * 0.134; j++) {
      const t = j / rate,
        a = t * 2 * Math.PI;
      const g = Math.min(1, t / 0.004, (0.134 - t) / 0.034) * Math.exp(-t / 0.088);
      track[(i * rate) / 10 + j] +=
        g * (0.176 * Math.sin(x * a) + 0.152 * Math.sin(y * a) + 0.024 * Math.sin(2.003 * x * a));
    }
    const base = Math.round((loopSeconds - pickup + (i * beat) / 4) * rate);
    for (let j = 0; j < (rate * beat) / 4; j++) {
      const t = j / rate;
      const g = Math.min(1, t / 0.003, (beat / 4 - t) / 0.025) * Math.exp(-t / 0.067);
      const phase = toms[i] * t + 0.19 * (1 - Math.exp(-132 * t));
      track[base + j] += 0.117 * g * Math.sin(2 * Math.PI * phase);
    }
  }
  return track;
}

let bed;
const chime = [],
  lead = [],
  echo = [];
export function cutPCM(word, seed) {
  validate(word);
  const shuffle = toChimes(seed);
  const track = (bed ??= band()).slice();
  shuffle.forEach((v, i) => put(track, pickup + (i * beat) / 2 + 0.033, (chime[v] ??= pling(v)), 1.24));
  for (let i = 0; i < 8; i++) {
    const note = word[i % 4];
    if (note === null) continue;
    const at = pickup + i * beat;
    put(track, at, (lead[note] ??= voice(note, 0.44)), i < 4 ? 1 : 0.92);
    // A quiet syncopated double on the second pass, over before the next beat.
    if (i >= 4) put(track, at + beat * 0.52, (echo[note] ??= voice(note, 0.19)), 0.34);
  }
  for (let i = 0; i < track.length; i++) {
    const v = track[i] * 1.27;
    track[i] = v / Math.sqrt(1 + v * v);
  }
  return track;
}

// Allow encoder padding on either side of a single performance. Require
// both complete fourths and use the middle of their shared timing window.
function findCue(pcm, hz) {
  const meter = windowMeter(pcm, hz, 0.067, fourths);
  const hits = [];
  for (let k = 0; k / 200 <= pcm.length / hz - (loopSeconds - 0.08); k++) {
    const t = k / 200;
    const a = meter(t);
    if (!a || a[0] < 0.25 || a[1] < 0.25 || a[0] + a[1] < 0.83) continue;
    const b = meter(t + 0.1);
    if (b && b[2] > 0.25 && b[3] > 0.25 && b[2] + b[3] > 0.83) hits.push(t);
  }
  if (hits.length < 5 || hits.at(-1) - hits[0] > 0.1) throw Error("Expected a single Cut Two pickup");
  const cue = (hits[0] + hits.at(-1)) / 2 - 0.018;
  if (pcm.length / hz - cue < loopSeconds - 0.018) throw Error("Incomplete track");
  const end = windowMeter(pcm, hz, 0.067, toms);
  for (let i = 0; i < 2; i++) {
    const p = end(cue + loopSeconds - pickup + (i * beat) / 4 + 0.034);
    if (!p || p[i] < 0.56) throw Error("Missing final drum fill");
  }
  return cue;
}

function peak(p, min, contrast, rest = 0) {
  if (!p) throw Error("Missing audio");
  const i = p.indexOf(Math.max(...p));
  if (p[i] < rest) return null;
  if (!(p[i] > min) || p.some((v, j) => i !== j && p[i] <= contrast * v)) throw Error("Unclear note");
  return i;
}

// A file can have codec delay, a little ringing or quiet room tone on either
// side. A valid pickup and fill alone cannot exclude a second, partial take.
export function checkMargins(pcm, hz, cue) {
  // The sharp pickup can cause pre-echo in low-rate MP3. The closing
  // drum fades out and needs only a short clock tolerance.
  const left = Math.floor((cue - 0.016) * hz);
  const right = Math.ceil((cue + loopSeconds + 0.004) * hz);
  if (left <= 0 && right >= pcm.length) return;
  // Calibrate against the fixed first bell, never against the margins being
  // tested. Fourth differences suppress the smooth tone and estimate hiss.
  // The squared weights of [1, -4, 6, -4, 1] sum to 70 for white noise.
  const start = Math.round((cue + 0.01) * hz);
  const n = Math.round(0.052 * hz);
  let power = 0,
    hiss = 0;
  for (let i = start; i < start + n; i++) {
    power += pcm[i] ** 2;
    hiss += (pcm[i] - 4 * pcm[i - 1] + 6 * pcm[i - 2] - 4 * pcm[i - 3] + pcm[i - 4]) ** 2;
  }
  power /= n;
  const window = Math.round(0.008 * hz);
  const limit = window * Math.min(0.09 ** 2 * power, Math.max(0.03 ** 2 * power, (2 * hiss) / (70 * n)));
  for (const [a, b] of [
    [0, left],
    [right, pcm.length],
  ]) {
    let sum = 0;
    for (let i = a; i < b; i++) {
      if (i - a >= window) sum -= pcm[i - window] ** 2;
      sum += pcm[i] ** 2;
      if (sum > limit || pcm[i] ** 2 > 0.2 ** 2 * power) throw Error("Unexpected audio outside the take");
    }
  }
}

export function hearCut(pcm, hz) {
  if (
    !(pcm instanceof Float32Array) ||
    !Number.isInteger(hz) ||
    hz < 8000 ||
    hz > 192000 ||
    pcm.length / hz < loopSeconds - 0.01 ||
    pcm.length / hz > loopSeconds + 1.5
  )
    throw Error("Expected a complete Cut Two clip");
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) throw Error("Invalid samples");
  const cue = findCue(pcm, hz);
  checkMargins(pcm, hz, cue);
  return decodeCutBody(pcm, hz, cue);
}

// The file and acoustic receivers establish timing independently. Once
// framed they require the same sixteen bells and two identical phrases.
export function decodeCutBody(pcm, hz, cue) {
  const start = cue + pickup;
  const meter = windowMeter(pcm, hz, 0.121, bells);
  const pitches = Array.from({ length: 16 }, (_, i) => peak(meter(start + (i * beat) / 2 + 0.066), 0.012, 3));
  const seed = fromChimes(pitches);
  const tone = windowMeter(pcm, hz, 0.22, notes);
  const tail = windowMeter(pcm, hz, 0.125, notes);
  const word = [];
  for (let i = 0; i < 8; i++) {
    // Both halves of a beat must agree. Leave a rejection band between
    // the quiet backing harmonics and a clear lead, even on its decay.
    const at = start + i * beat;
    const value = peak(tone(at + 0.035), 0.16, 6, 0.016);
    if (peak(tail(at + 0.288), 0.055, 6, 0.016) !== value) throw Error("Partial note");
    if (i < 4) word.push(value);
    else if (value !== word[i - 4]) throw Error("Two phrases disagree");
  }
  return { word, seed };
}
