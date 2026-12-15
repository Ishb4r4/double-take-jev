// Original procedural score, 120 BPM. All instruments are oscillators
// and seeded noise, mixed to an interleaved stereo float stream.
import { rng } from "../src/code.mjs";
const rate = 48000,
  tau = 2 * Math.PI;
const sin = (x) => Math.sin(tau * x);
const pitch = (n) => 440 * 2 ** ((n - 69) / 12);
const ramp = (x) => Math.max(0, Math.min(1, x));
const env = (t, d, a, r) => ramp(t / a) * ramp((d - t) / r);
export function score(seconds, mode) {
  const track = new Float32Array(rate * seconds * 2),
    random = rng(26591);
  const noise = () => 2 * random() - 1;
  function insert(at, duration, gain, pan, voice) {
    const start = Math.round(rate * at) * 2,
      end = Math.min(track.length, start + 2 * Math.floor(duration * rate));
    const l = gain * Math.sqrt(1 - pan),
      r = gain * Math.sqrt(1 + pan);
    for (let i = Math.max(0, start); i < end; i += 2) {
      const t = ((i - start) / rate) * 0.5;
      const v = voice(t, duration);
      track[i] += v * l;
      track[i + 1] += v * r;
    }
  }
  function key(at, n, amp, pan, tail = 0.74, delay = true) {
    const f = pitch(n);
    const fn = (t, d) =>
      env(t, d, 0.002, 0.07) *
      Math.exp((-t * 4.8) / tail) *
      (sin(t * f + 0.16 * Math.exp(-13 * t) * sin(t * f * 2.007)) +
        0.35 * sin(t * f * 2.005) * Math.exp(-4 * t) +
        0.19 * sin(t * f * 3.997) * Math.exp(-18 * t));
    insert(at, tail, amp, pan, fn);
    if (delay) {
      insert(at + 0.375, tail, amp * 0.32, -pan * 0.6, fn);
      insert(at + 0.75, tail, amp * 0.13, pan * 0.35, fn);
    }
  }
  function kick(at, amp) {
    insert(
      at,
      0.4,
      amp,
      0,
      (t, d) =>
        env(t, d, 0.0007, 0.08) *
        Math.exp(-10 * t) *
        (Math.tanh(1.42 * sin(48 * t + 1.5 * (1 - Math.exp(-64 * t)) + 0.5 * (1 - Math.exp(-190 * t)))) +
          0.115 * noise() * Math.exp(-190 * t)),
    );
  }
  function hat(at, amp, len = 0.058, pan = 0) {
    let prev = 0;
    insert(at, len, amp, pan, (t, d) => {
      const a = noise(),
        x = a - prev;
      prev = a;
      return x * 0.6 * Math.exp((-6 * t) / d) * env(t, d, 0.001, 0.005);
    });
  }
  function clap(at, amp) {
    let prev = 0;
    insert(at, 0.25, amp, 0, (t, d) => {
      const n = noise(),
        x = 0.8 * n - 0.5 * prev;
      prev = n;
      const burst = t < 0.022 ? Math.exp(-340 * (t % 0.009)) : Math.exp(-26 * (t - 0.022));
      return (
        (x * burst + 0.34 * sin(181 * t + 0.3 * (1 - Math.exp(-100 * t))) * Math.exp(-26 * t)) *
        env(t, d, 0.0006, 0.017)
      );
    });
  }
  function swish(at, duration = 0.38, up = true) {
    let a = 0,
      b = 0;
    insert(at, duration, 0.17, 0.1, (t, d) => {
      const p = up ? t / d : 1 - t / d;
      a += (noise() - a) * (0.012 + 0.39 * p * p);
      b += (a - b) * (0.008 + 0.15 * p * p);
      return (a - b) * p * env(t, d, 0.02, 0.029);
    });
  }
  const game = mode === "play";
  const progression = game
    ? [
        [38, 57, 61, 64, 66],
        [45, 56, 59, 61, 64],
        [40, 56, 59, 62, 66],
        [42, 57, 61, 64, 68],
      ]
    : [
        [42, 57, 61, 64, 68],
        [38, 57, 61, 64, 66],
        [45, 56, 59, 61, 64],
        [40, 56, 59, 62, 66],
      ];
  const offset = game ? 1 : 0;
  for (let bar = -1; bar * 2 + offset < seconds; bar++) {
    const at = bar * 2 + offset;
    const [root, ...chord] = progression[(bar + 4) % 4];
    const active = at >= 2 && at < seconds - 3;
    const hush = (t) => !game && t >= 16.5 && t < 19.15;
    for (const [j, n] of chord.entries()) {
      const f = pitch(n);
      for (const sign of [-1, 1]) {
        insert(at, 2.63, 0.021, sign * 0.61, (t, d) => {
          const duck = 0.32 + 0.68 * ramp((t % 0.5) * 6);
          return (
            (sin(f * t * (1 + 0.002 * sign) + 0.21 * sin(0.3 * t)) + 0.19 * sin(f * t * 2)) *
            env(t, d, 0.24, 0.73) *
            duck
          );
        });
      }
    }
    for (const beat of [0, 0.5, 1, 1.5]) {
      const t = at + beat;
      if (!hush(t) && t < seconds - 1.4) {
        if (active || beat === 0) kick(t, 0.5);
        if (active && (beat === 0.5 || beat === 1.5)) clap(t, 0.2);
        if (active) {
          hat(t + 0.25, 0.103, 0.13, 0.31);
          hat(t + 0.125, 0.043, 0.045, -0.35);
          if (beat > 1) hat(t + 0.375, 0.053, 0.06, -0.43);
        }
      }
      const f = pitch(root - (root > 43 ? 12 : 0));
      if (!hush(t))
        insert(
          t + 0.07,
          0.42,
          0.16,
          0,
          (x, d) =>
            Math.tanh(1.44 * sin(f * x) + 0.28 * sin(2 * f * x) + 0.17 * sin(3 * f * x)) *
            env(x, d, 0.096, 0.11),
        );
    }
    for (let j = 0; j < 8; j++) {
      const t = at + j * 0.25;
      if (hush(t) || t > seconds - 0.94) continue;
      if (!active && j % 2) continue;
      const idx = (game ? [2, 3, 1, 0, 3, 1, 0, 2] : [1, 2, 3, 0, 1, 3, 1, 0])[j];
      key(t, chord[idx] + (j === 4 ? 12 : 0), j % 2 ? 0.033 : 0.072, Math.sin(j * 1.35) * 0.47, 0.96);
    }
  }
  if (game) {
    for (const t of [0, 5, 9, 13, 17, 21, 25]) {
      swish(t - 0.34);
      kick(t, 0.18);
      key(t, 76, 0.136, 0.18, 1.2);
      key(t + 0.094, 81, 0.081, -0.16, 1);
      if (t >= 9 && t < 25) {
        for (let i = 1; i <= 3; i++) {
          key(t + i, 88, 0.054, 0, 0.21, false);
          hat(t + i, 0.072, 0.03);
        }
      }
    }
    for (let j = 0; j < 4; j++) key(26 + 0.28 * j, [69, 73, 76, 81][j], 0.146, 0.04, 1.22);
    key(28.94, 81, 0.108, 0.03, 1.55);
  } else {
    for (const t of [0, 3, 7, 10, 16.6, 19.21, 20.5, 22.1, 24.5]) {
      swish(t - 0.38);
      kick(t, 0.23);
    }
    swish(3.32, 3.2, true);
    for (let j = 0; j < 4; j++) {
      swish(10 + j * 1.65, 0.41, false);
      key(10.65 + j * 1.65, [69, 73, 76, 81][j], 0.16, 0, 1.05);
    }
    for (let i = 0; i < 4; i++) {
      insert(
        17.06 + 0.063 * i,
        0.05,
        0.165,
        0,
        (t, d) => env(t, d, 0.001, 0.007) * (0.31 * noise() + Math.tanh(2 * sin((196 - i * 26) * t))),
      );
    }
    key(18.23, 73, 0.113, 0.06, 0.65);
    for (const at of [19.21, 22.06]) {
      [61, 69, 73, 76, 81, 88].forEach((n, i) => key(at + i * 0.061, n, 0.137, i / 8 - 0.38, 1.78));
    }
    key(26.5, 81, 0.12, -0.17, 1.4);
  }
  // Light stereo cross delay. Smoothly limit the mix and fade the tail.
  for (let i = 0; i < track.length; i += 2) {
    if (i > 12960) {
      track[i] += 0.095 * track[i - 12960 + 1];
      track[i + 1] += 0.109 * track[i - 11904];
    }
    const a = 0.89 * env(i / rate / 2, seconds, 0.004, 0.53);
    track[i] = a * Math.tanh(track[i] * 1.34);
    track[i + 1] = a * Math.tanh(track[i + 1] * 1.34);
  }
  return Buffer.from(track.buffer);
}
