// Voo Duplo. Original 9 x (4 + 4 + 1) groove, 125 bpm.
// The odd last beat of each phrase is a percussion fill / anacrusis.
// No samples, network or recorded answers in this orchestra.
import { rng } from "./code.mjs";
import { rate, beat, pickup, compose, loopSeconds, chimes, bassNotes, notes } from "./music.mjs";
import { bells } from "./chimes.mjs";
const pi = Math.PI,
  tau = 2 * pi;
const sine = Float32Array.from({ length: 16384 }, (_, i) => Math.sin((tau * i) / 16384));
const sin = (t) => sine[(t * 16384) & 16383];
const hz = (k) => 440 * 2 ** ((k - 69) / 12);
const clip = (t) => Math.min(1, Math.max(0, t));
const sets = [
  // bass, Rhodes / cavaquinho voicing
  [41, [57, 60, 64, 67]], // Fmaj9
  [43, [55, 59, 64, 69]], // G6/9
  [45, [55, 60, 64, 71]], // Am9
  [47, [57, 59, 62, 67]], // G/B
  [38, [53, 60, 64, 69]], // Dm9
  [40, [55, 59, 62, 66]], // Em9
  [36, [55, 59, 62, 64]], // Cmaj9
  [46, [56, 60, 62, 67]], // Bb13
  [40, [57, 59, 62, 65]], // E7sus b9
  [45, [57, 60, 64, 67]], // Am7
];
const harmony = [
  [0, 1, 2, 2],
  [4, 5, 0, 1],
  [2, 3, 6, 7],
  [0, 5, 4, 1],
  [9, 5, 0, 8],
  [4, 0, 5, 1],
  [0, 1, 2, 6],
  [4, 5, 0, 1],
  [0, 1, 2, 9],
];
const energy = [0.74, 0.84, 1, 0.89, 0.39, 0.85, 1, 1, 0.87];
const swing = [0, 0.268, 0.504, 0.777];
const alternating = [0.72, 0.38, 1, 0.47];
export const size = Math.round(rate * loopSeconds);

function carve(data, f, q) {
  // Leave the short analytical windows around all possible cues clear
  // equally. The arrangement has no knowledge of the puzzle answer.
  const w = (tau * f) / rate,
    a = Math.sin(w) / (2 * q),
    b = 1 / (1 + a),
    c = -2 * Math.cos(w) * b,
    d = (1 - a) * b;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i],
      y = b * (x + x2) + c * (x1 - y1) - d * y2;
    data[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
}
const cache = [];
export function orchestra(scene) {
  if (!Number.isInteger(scene) || scene < 0 || scene > 8) throw Error("Unknown movement");
  if (cache[scene]) return cache[scene];
  const e = energy[scene],
    L = new Float32Array(size),
    R = new Float32Array(size),
    rand = rng(0xd153a75 + scene);
  const noise = () => rand() * 2 - 1;
  const secs = (b) => pickup + beat * b;
  function add(at, span, gain, pan, gen, release = 0.016) {
    const offset = Math.round(at * rate),
      n = Math.min(size - offset, Math.round(rate * span));
    const l = gain * Math.sqrt(1 - pan),
      r = gain * Math.sqrt(1 + pan);
    for (let j = Math.max(0, -offset); j < n; j++) {
      const v = gen(j / rate, j) * Math.min(1, (n - j) / (release * rate), j / 13);
      L[j + offset] += l * v;
      R[j + offset] += r * v;
    }
  }
  function drums(b, hit, k, position = 0.1) {
    if (hit === 0) {
      // Kick and soft, pitched surdo.
      add(
        secs(b),
        0.42,
        k,
        0,
        (t) =>
          Math.exp(-t * 10.3) *
            (sin(52 * t + 1.85 * (1 - Math.exp(-55 * t))) + 0.076 * noise() * Math.exp(-175 * t)) +
          0.13 * sin(104 * t) * Math.exp(-17 * t),
      );
      add(
        secs(b),
        0.13,
        k * 0.62,
        0,
        (t) =>
          (sin(t * 109 + 0.27 * (1 - Math.exp(-185 * t))) + 0.6 * noise() * Math.exp(-t * 96)) *
          Math.exp(-t * 36),
      );
    } else if (hit === 1) {
      add(
        secs(b),
        0.176,
        k * 1.14,
        -0.07,
        (t) => Math.exp(-t * 17) * (sin(182 * t + 0.49 * (1 - Math.exp(-64 * t))) + 0.42 * sin(361 * t)),
      );
      let slow = 0;
      add(secs(b) + 0.008, 0.19, k * 1.37, 0.13, (t) => {
        const p = noise();
        slow += 0.48 * (p - slow);
        return (p - slow) * Math.exp(-t * 15) * (0.69 + 0.33 * sin(t * 48));
      });
      // Three individual palms into a short room.
      for (let i = 0; i < 3; i++) {
        let lo = 0,
          hi = 0;
        add(
          secs(b) + i * 0.011,
          i === 2 ? 0.172 : 0.039,
          k * (i === 2 ? 0.96 : 0.72),
          [-0.24, 0.26, 0.075][i],
          (t) => {
            const v = noise();
            lo += 0.14 * (v - lo);
            hi += 0.69 * (v - hi);
            return (
              (hi - lo + 0.18 * sin(204 * t + 0.23 * (1 - Math.exp(-66 * t)))) *
              Math.exp(-(i === 2 ? 21 : 41) * t)
            );
          },
        );
      }
    } else if (hit === 2) {
      let low = 0,
        top = 0;
      const metal = rand();
      add(secs(b), position > 0.4 ? 0.15 : 0.09, k, position, (t) => {
        const v = noise();
        low = 0.4 * low + 0.6 * v;
        const z = v - low;
        const d = z - top;
        top = z;
        return (
          (d + 0.081 * sin(6800 * t + metal + 0.62 * sin(876 * t))) *
          Math.exp(-t * (position > 0.4 ? 27 : 55))
        );
      });
    } else if (hit === 3) {
      const f = position < 0 ? 318 : 184,
        pan = position;
      add(secs(b), 0.196, k, pan, (t) => {
        const p = f * t + 0.29 * (1 - Math.exp(-57 * t));
        return (
          (sin(p) + 0.48 * sin(p * 1.58) + 0.32 * sin(p * 2.36) + 0.27 * noise() * Math.exp(-t * 141)) *
          Math.exp(-t * 19)
        );
      });
    } else if (hit === 4) {
      // Caxixi, a back-and-forth stroke.
      let prev = 0;
      add(secs(b), 0.13, k, position, (t) => {
        const w = noise(),
          d = w - prev;
        prev = w;
        return d * clip(t / 0.027) * Math.exp(-t * 30);
      });
    } else {
      const f = 781 + rand() * 16;
      add(
        secs(b),
        0.105,
        k,
        position,
        (t) =>
          (sin(f * t) + 0.59 * sin(f * 1.56 * t) + 0.64 * sin(f * 2.33 * t) + noise() * 0.22) *
          Math.exp(-t * 43),
      );
    }
  }
  // A little simulated picked bass. Transient string, then fundamental.
  function bass(b, n, d, k, slide = 0) {
    const f = hz(n);
    add(
      secs(b),
      d * beat,
      k,
      0,
      (t) => {
        const p = t * f + 0.097 * (1 - Math.exp(-28 * t)) + slide * (1 - Math.exp(-13 * t));
        return (
          clip(t / 0.009) *
          Math.exp(-2.6 * t) *
          (sin(p) +
            0.35 * sin(2 * p + 0.015) +
            0.17 * sin(3 * p + 0.029) +
            (0.12 * sin(4 * p) + 0.1 * sin(5 * p) + 0.04 * sin(7 * p) + 0.018 * noise()) * Math.exp(-t * 17))
        );
      },
      0.042,
    );
  }
  function keys(b, chord, d, k) {
    chord.forEach((note, i) => {
      const f = hz(note),
        at = secs(b) + 0.011 * i;
      add(
        at,
        d * beat,
        k,
        [0.47, -0.55, 0.24, -0.28][i],
        (t) => {
          const p = f * t,
            env = Math.exp(-t * 1.83);
          const mod = 0.16 * Math.exp(-t * 10) * sin(2 * p + 0.01);
          return (
            clip(t / 0.018) *
            env *
            (sin(p + mod) + 0.48 * sin(p * 0.998 + mod) + 0.16 * sin(p * 3.008) * env) *
            (0.78 + 0.22 * sin(3.1 * t + 0.6))
          );
        },
        0.16,
      );
    });
  }
  // Four independently excited strings with a short filtered delay loop.
  // Lerp at the fractional period and account for the damping filter.
  function strum(b, notes, k, up, muted = false) {
    const pan = up ? -0.575 : 0.46;
    const t = secs(b);
    for (let i = 0; i < 4; i++) {
      const note = notes[up ? 3 - i : i] + (i % 2 ? 0 : 12);
      const f = hz(note) * (1 + 0.0017 * noise()),
        period = rate / f - (muted ? 0.42 : 0.285);
      const n = Math.floor(period),
        frac = period - n,
        ring = Float32Array.from({ length: n + 2 }, noise);
      const mean = ring.reduce((a, b) => a + b, 0) / ring.length;
      for (let j = 0; j < ring.length; j++) ring[j] -= mean;
      let old = 0;
      add(
        t + i * 0.0063,
        muted ? 0.075 : 0.248,
        k * (i === 3 ? 0.77 : 1),
        pan,
        (t) => {
          const z = Math.floor(t * rate + 0.5),
            j = z % ring.length;
          const a = ring[(j + 2) % ring.length],
            b = ring[(j + 1) % ring.length];
          const v = a + frac * (b - a),
            y = muted ? 0.58 * v + 0.42 * old : 0.715 * v + 0.285 * old;
          old = v;
          ring[j] = y * (muted ? 0.941 : 0.985);
          return y * Math.exp(-t * (muted ? 25 : 7));
        },
        0.038,
      );
    }
  }
  function brass(b, list, d, v) {
    list.forEach((n, i) => {
      const f = hz(n) * (1 + 0.002 * noise());
      add(
        secs(b) + i * 0.008,
        d,
        v,
        [-0.46, 0.47, 0.18][i],
        (t) => {
          const p = f * t - 0.57 * (1 - Math.exp(-t * 43)) + 0.042 * clip(t * 7) * sin(t * 5.3);
          const env = clip(t / 0.028) * Math.exp(-t * 4);
          return (
            env *
            (sin(p) +
              0.48 * sin(2 * p) +
              0.32 * sin(3 * p) +
              0.16 * sin(4 * p) +
              0.135 * sin(5 * p) +
              0.066 * sin(6 * p))
          );
        },
        0.056,
      );
    });
  }
  function bird(b, f, rise, k, pan) {
    add(secs(b), 0.126, k, pan, (t) => {
      const p = t * f + rise * t * t * 2.4 + 0.057 * sin(t * 19);
      return Math.max(0, sin(t * 3.96)) ** 1.6 * (sin(p) + 0.116 * sin(2.02 * p));
    });
  }
  const fill = scene === 2 || scene === 6 || scene === 7,
    window = scene === 4;
  for (let i = 0; i < 4; i++) {
    const [root, voicing] = sets[harmony[scene][i]],
      b = 2 * i;
    const last = scene === 8 && i === 3;
    const deep = root > 42 ? root - 12 : root;
    // F2, G2 and a low A sit under the narrower line of low choices.
    keys(b, voicing, last ? 2.31 : 2.15, 0.031 + (1 - e) * 0.03);
    bass(b, deep, last ? 1.96 : 1.14, 0.231 * e + 0.054);
    if (last) continue;
    if (!window) {
      bass(b + (i % 2 ? 1.274 : 1.53), deep + (i % 2 ? 7 : 12), i % 2 ? 0.378 : 0.345, 0.148 * e);
      if (i % 2 === 1 || fill) bass(b + 1.79, deep + 12, 0.169, 0.123 * e, -0.31);
    }
    strum(b + 0.5, voicing, 0.162 * e, i % 2 === 0);
    if (!window) {
      strum(b + 0.792, voicing, 0.075 * e, true, true);
      strum(b + 1.265, voicing, 0.145 * e, false);
      if (fill || i % 2 === 1) strum(b + 1.77, voicing, 0.084 * e, true, i % 2 === 1);
    }
  }
  for (let k = 0; k < 8; k++) {
    const last = scene === 8 && k >= 6;
    if (!last || k === 6) {
      if ((k % 2 === 0 || !window) && !(scene === 5 && k < 2) && !(scene === 3 && k === 7))
        drums(k, 0, (k % 2 ? 0.396 : 0.455) * e);
      if (k % 2 && !window && !(scene === 5 && k < 2)) drums(k + 0.012, 1, 0.22 * e);
    }
    if (last) continue;
    for (let j = 0; j < 4; j++) {
      drums(k + swing[j] + noise() * 0.006, 2, 0.089 * e * alternating[j], j === 2 ? 0.46 : -0.29);
      if (!window) drums(k + swing[j] + 0.013, 4, 0.054 * e * (j % 2 ? 0.81 : 1), j % 2 ? -0.64 : 0.67);
    }
    if (k % 2 === 0 || fill) drums(k + 0.765, 3, 0.09 * e, -0.37);
    if (k % 2 === 1 || window) drums(k + 0.505, 3, 0.116 * e, 0.33);
    if (k === 1 || k === 4 || k === 6) drums(k + 0.265, 5, 0.112 * e, -0.36);
  }
  if (scene === 1 || scene === 3 || scene === 5) {
    for (const [b, n, d] of scene === 3
      ? [
          [0.531, 72, 0.23],
          [0.76, 76, 0.15],
          [1.52, 74, 0.21],
          [2.8, 69, 0.285],
          [4.53, 67, 0.28],
          [5.26, 69, 0.24],
          [7.53, 71, 0.274],
        ]
      : [
          [2.78, 71, 0.19],
          [3.28, 74, 0.102],
          [3.564, 76, 0.27],
          [6.54, 72, 0.198],
          [7.32, 71, 0.23],
        ]) {
      brass(b, [n - 12, n - 12, n], d, 0.067 * e);
    }
  }
  if (fill || scene === 0 || scene === 8) {
    for (const [b, n, d, gain] of [
      [0.763, [64, 67, 72], 0.173, 0.037],
      [1.51, [62, 67, 71], 0.18, 0.04],
      [3.263, [59, 64, 69], 0.21, 0.038],
      [4.78, [60, 64, 69], 0.165, 0.039],
      [5.52, [59, 62, 67], 0.147, 0.036],
    ]) {
      brass(b, n, d, gain * e * 2.48);
    }
  }
  if (scene === 0 || window || scene === 8) {
    const start = window ? 1.47 : 5.74;
    bird(start, 2140, -1090, 0.04, -0.46);
    bird(start + 0.29, 1550, 1120, 0.047, 0.16);
    bird(start + 0.53, 1980, 800, 0.036, 0.52);
  }
  // Signature answer for Biti. The bright octave only comes back
  // over the final cadence. Keep the space after record 4.
  if (scene === 0 || scene === 6 || scene === 8) {
    for (const [k, n] of [
      [0, 81],
      [1, 81],
      [2, 83],
      [3, 81],
    ]) {
      const p = (scene === 8 ? 6.02 : scene === 6 ? 1 : 3.48) + [0, 0.28, 0.54, 0.99][k];
      const f = hz(n),
        d = k === 3 ? 0.42 : 0.21;
      add(
        secs(p),
        d,
        0.036 + e * 0.015,
        [-0.44, -0.22, 0.22, 0.44][k],
        (t) => {
          const phase = t * f + 0.03 * sin(6.7 * t);
          return (
            clip(t / 0.005) *
            Math.exp(-8 * t) *
            (sin(phase + 0.16 * Math.exp(-7 * t) * sin(phase * 3.02)) + 0.31 * sin(phase * 2.004))
          );
        },
        0.035,
      );
    }
  }
  if (scene === 7)
    for (let k = 0; k < 8; k++) {
      drums(6 + k * 0.25, 3, 0.048 + k * 0.012, k % 2 ? 0.4 : -0.39);
    }
  if (scene === 8) {
    [69, 72, 76, 79, 83, 84, 88, 93].forEach((n, i) => {
      const f = hz(n);
      add(
        secs(7.382 + 0.083 * i),
        0.57,
        0.046,
        (i - 3.5) * 0.21,
        (t) =>
          clip(t / 0.004) *
          Math.exp(-6 * t) *
          (sin(f * t) + 0.13 * sin(2.006 * f * t) + 0.11 * sin(3.01 * f * t)),
        0.093,
      );
    });
  }
  if (scene !== 8) {
    if (!window) {
      drums(7.52, 3, 0.114, 0.24);
      drums(7.765, 3, 0.117, -0.48);
      drums(8, 0, 0.22);
      if (fill) drums(8.26, 3, 0.115, 0.41);
    } else {
      drums(7.785, 5, 0.123, 0.46);
      drums(8, 5, 0.113, -0.46);
    }
    let top = 0;
    add(
      secs(6.9),
      0.685,
      0.063 * e,
      0.22,
      (t) => {
        const v = noise();
        top += 0.33 * (v - top);
        return top * (t / 0.685) ** 1.84;
      },
      0.033,
    );
  } else {
    brass(6, [57, 64, 72], 0.83, 0.056);
    drums(6, 3, 0.173, 0.16);
  }
  // A short stereo room. Keep transients on the beat and leave room
  // for the pickup in the following movement.
  const mid = new Float32Array(size),
    side = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const l = L[i] + 0.17 * (R[i - 1003] || 0) + 0.097 * (L[i - 2681] || 0) + 0.082 * (R[i - 4485] || 0);
    const r = R[i] + 0.15 * (L[i - 1367] || 0) + 0.099 * (R[i - 2365] || 0) + 0.079 * (L[i - 5115] || 0);
    const g = clip((size - i) / (rate * (scene === 8 ? 0.62 : 0.122)));
    mid[i] = g * (l + r) * 0.5;
    side[i] = g * (l - r) * 0.5;
  }
  for (const f of new Set([...bassNotes, ...notes, ...bells, ...chimes.flat()]))
    carve(mid, f, f < 570 ? 19 : 24);
  for (let i = 0; i < size; i++) {
    L[i] = mid[i] + side[i];
    R[i] = mid[i] - side[i];
  }
  return (cache[scene] = [L, R]);
}

// The dry voices are the exact same PCM messages as the offline press.
// We print a performance and a corrected alternate take for live switches.
export function movement(word, seed, bass, scene) {
  const [a, b] = orchestra(scene),
    normal = compose(word, seed, "signal", bass);
  const l = new Float32Array(size),
    r = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const v = normal[i] * (i < pickup * rate ? 0.682 : 0.84);
    const x = a[i] * 1.17 + v,
      y = b[i] * 1.17 + v;
    const peak = Math.max(Math.abs(x), Math.abs(y));
    const level = 1.005 / Math.sqrt(1 + 1.39 * peak * peak);
    l[i] = level * x;
    r[i] = level * y;
  }
  return [l, r];
}
export function flight(album, seed, bass) {
  if (!Array.isArray(album) || album.length !== 9) throw Error("Need nine records");
  const l = new Float32Array(size * 9),
    r = new Float32Array(size * 9);
  for (let i = 0; i < 9; i++) {
    const [a, b] = movement(album[i], seed, bass, i);
    l.set(a, i * size);
    r.set(b, i * size);
  }
  return [l, r];
}
export function mono([l, r]) {
  return Float32Array.from(l, (v, i) => (v + r[i]) * 0.5);
}

// One compact mono export for the independent reader and social sharing.
// Render one record at a time to avoid keeping two full stereo copies.
export function albumPCM(words, seed, bass) {
  if (!Array.isArray(words) || words.length !== 9) throw Error("Expected nine tracks");
  const out = new Float32Array(9 * size);
  for (let i = 0; i < 9; i++) {
    const [l, r] = movement(words[i], seed, bass, i);
    for (let j = 0; j < size; j++) out[i * size + j] = (l[j] + r[j]) * 0.5;
  }
  return out;
}
