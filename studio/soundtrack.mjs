// Original instrumental for the two X films. The playable signal is kept
// in the centre. No side channel, hidden tags, external samples or speech.
import { flight, mono as downmix } from "../src/flight.mjs";
import { rng } from "../src/code.mjs";
import { beat, pickup, compose, loopSeconds, rate } from "../src/music.mjs";
import { listen } from "../src/listen.mjs";
import { seconds, masterRate, tracklist } from "./setlist.mjs";
export { seconds, masterRate, tracklist };
import { strict as assert } from "node:assert";

export const inputRate = (mode) => (mode === "full" ? rate : masterRate);
const tau = 2 * Math.PI;
const sin = (t) => Math.sin(tau * t);
const key = (n) => 440 * 2 ** ((n - 69) / 12);
export function soundtrack(report, mode) {
  const tiny = mode === "pocket",
    words = tracklist(report, mode);
  if (!tiny) {
    const stereo = flight(words, report.seed, report.reading.rows);
    const read = listen(downmix(stereo), rate, true);
    assert.deepEqual(
      read.map((m) => m.word),
      words,
    );
    assert.ok(read.every((m) => m.seed === report.seed));
    assert.deepEqual(read[0].bass, report.reading.rows);
    const pair = new Float32Array(stereo[0].length * 2);
    for (let i = 0; i < stereo[0].length; i++) {
      pair[i * 2] = stereo[0][i];
      pair[i * 2 + 1] = stereo[1][i];
    }
    return Buffer.from(pair.buffer);
  }
  const dur = seconds(mode),
    count = Math.round(dur * masterRate);
  const left = new Float32Array(count),
    right = new Float32Array(count);
  const random = rng(0x719fdc);
  const noise = () => 2 * random() - 1;
  const add = (start, len, pan, gain, make) => {
    const a = Math.max(0, Math.round(start * masterRate)),
      n = Math.min(count - a, Math.round(len * masterRate));
    const lg = gain * Math.sqrt(1 - pan),
      rg = gain * Math.sqrt(1 + pan);
    for (let i = 0; i < n; i++) {
      const y = make(i / masterRate) * Math.min(1, (n - i) / 340);
      left[i + a] += y * lg;
      right[i + a] += y * rg;
    }
  };
  const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-t / d);
  const kick = (t, vol) =>
    add(
      t,
      0.33,
      0,
      vol,
      (x) =>
        env(x, 0.0018, 0.094) *
        (sin(50 * x + 2.18 * (1 - Math.exp(-48 * x))) + 0.12 * noise() * Math.exp(-230 * x)),
    );
  const bass = (t, n, d, gain) => {
    const f = key(n);
    add(
      t,
      d * 0.47,
      0,
      gain,
      (x) =>
        env(x, 0.024, 0.52) *
        Math.min(1, (d * 0.47 - x) / 0.056) *
        (sin(f * x) + 0.37 * sin(f * 2 * x) + 0.16 * sin(f * 3 * x)),
    );
  };
  function keys(t, notes, len, level) {
    notes.forEach((note, i) => {
      const f = key(note),
        shade = i % 2 ? -0.46 : 0.46;
      add(t + i * 0.018, len, shade, level, (x) => {
        const p = x * f;
        return (
          env(x, 0.032, 0.6 * len) *
          Math.min(1, (len - x) / 0.14) *
          (0.9 * sin(p) + 0.32 * sin(p * 1.003) + 0.19 * sin(p * 1.996)) *
          (0.82 - 0.16 * sin(x / beat))
        );
      });
    });
  }
  function clap(t, amp) {
    for (let j = 0; j < 3; j++) {
      let low = 0;
      add(
        t + j * 0.012,
        j === 2 ? 0.19 : 0.036,
        j === 2 ? 0.24 : -0.28,
        amp * (j === 2 ? 0.88 : 0.68),
        (x) => {
          const z = noise();
          low = 0.68 * low + 0.32 * z;
          return env(x, 0.0016, j === 2 ? 0.059 : 0.018) * (z - low + 0.16 * sin(207 * x));
        },
      );
    }
  }
  function hat(t, pan, gain, duration) {
    let low = 0;
    add(t, duration * 3, pan, gain, (x) => {
      const z = noise(),
        v = z - low;
      low = z;
      return env(x, 0.001, duration) * v;
    });
  }
  function sweep(t, secs, gain, up) {
    let last = 0;
    add(t, secs, 0.17, gain, (x) => {
      const v = noise();
      last = last * 0.8 + 0.2 * v;
      return last * (up ? x / secs : 1 - x / secs) ** 1.8 * Math.min(1, x * 50);
    });
  }
  const chords = [
    [41, [53, 57, 60, 64]],
    [43, [50, 55, 59, 64]],
    [45, [52, 55, 59, 60]],
    [40, [52, 55, 59, 62]],
    [38, [53, 57, 60, 64]],
    [36, [52, 55, 59, 64]],
  ];
  const phrases = [
    [0, 1, 2, 2],
    [0, 0, 1, 1],
    [2, 2, 1, 3],
    [0, 1, 2, 2],
    [4, 0, 2, 1],
    [0, 0, 5, 1],
    [2, 1, 0, 0],
    [4, 0, 1, 1],
    [0, 1, 2, 2],
  ];
  const energy = [0.52, 0.84, 1, 0.87, 0.42, 0.88, 1, 0.88, 0.67];
  for (let j = 0; j < words.length; j++) {
    const scene = tiny ? [0, 2, 6, 8][j] : j;
    const start = j * loopSeconds;
    const signal = compose(words[j], report.seed, "signal", tiny ? null : report.reading.rows);
    const carries = !tiny || j === 2;
    // One genuine audible message in the short. Other chapters feature
    // only the melody as an illustration, without any sync bells.
    const sound = carries ? signal : compose(words[j], report.seed, "lead");
    add(start, loopSeconds, 0, carries ? 0.93 : 0.74, (x) => {
      if (!carries && x < pickup) return 0;
      const a = x * rate,
        k = Math.floor(a),
        m = a - k;
      return sound[k] * (1 - m) + (sound[k + 1] || 0) * m;
    });
    const e = energy[scene],
      down = start + pickup;
    if (j > 0) sweep(start - 0.74, 0.74, 0.068 * e, true);
    sweep(start, 0.61, 0.042 * e, false);
    const chord = phrases[scene];
    for (let k = 0; k < 4; k++) {
      const [root, notes] = chords[chord[k]],
        t = down + 2 * k * beat;
      keys(t, notes, 1.065, 0.024);
      const last = j === words.length - 1;
      bass(t, root - 12, last && k === 3 ? 1.9 : 1.11, 0.153 * e + 0.044);
      if (e > 0.6 && (!last || k < 3)) bass(t + beat * 1.54, root - (k % 2 === 0 ? 12 : 0), 0.39, 0.092 * e);
      if (scene === 4 || scene === 7 || k % 2 === 1)
        keys(t + 0.53 * beat, [notes[3] + 3, notes[0] + 7], 0.29, 0.014);
    }
    for (let b = 0; b < 8; b++) {
      const at = down + b * beat,
        end = j === words.length - 1 && b >= 6;
      if (!end && (b % 2 === 0 || e > 0.69)) kick(at, 0.25 * e + 0.037);
      if (b % 2 === 1 && !end && scene !== 4) clap(at + 0.006, 0.138 * e);
      if (!end) {
        hat(at, 0.26, 0.019 * e, 0.02);
        hat(at + 0.518 * beat, -0.16, 0.053 * e, 0.044);
        if (e > 0.65 && b % 2 === 1) hat(at + 0.765 * beat, 0.34, 0.025 * e, 0.021);
        if (scene === 2 || scene === 6) hat(at + 0.26 * beat, -0.5, 0.024, 0.019);
      }
    }
    if (j < words.length - 1 && e > 0.65) {
      for (const step of [7.53, 7.77, 8]) {
        const x = down + step * beat;
        add(x, 0.102, 0.14, 0.072, (t) => env(t, 0.001, 0.045) * (noise() + sin(151 * t)));
      }
    }
  }
  // Single-tap wide return. Quiet enough to leave the chimes separated.
  const mono = new Float32Array(count),
    stereo = new Float32Array(count * 2);
  const delay = Math.round(masterRate * beat * 0.751);
  for (let i = 0; i < count; i++) {
    const gain = Math.min(1, (count - i) / (0.28 * masterRate));
    const l = left[i] + (i >= delay ? right[i - delay] * 0.076 : 0);
    const r = right[i] + (i >= delay + 630 ? left[i - delay - 630] * 0.079 : 0);
    const factor = (1.23 * gain) / Math.sqrt(1 + 1.9 * Math.max(l * l, r * r));
    stereo[2 * i] = l * factor;
    stereo[2 * i + 1] = r * factor;
    mono[i] = (stereo[2 * i] + stereo[2 * i + 1]) / 2;
  }
  const read = listen(mono, masterRate, true);
  assert.deepEqual(
    read.map((r) => r.word),
    tiny ? [words[2]] : words,
  );
  assert.ok(read.every((r) => r.seed === report.seed));
  if (!tiny) assert.deepEqual(read[0].bass, report.reading.rows);
  return Buffer.from(stereo.buffer);
}
