// Eight taps, then a reply. The player strikes the conga twice in the
// same positions. On the second pass, Biti answers each rest on the rim.
// Even an all-rest invitation is distinct from the standard arrangement.
import { rng } from "./code.mjs";
import { cutPCM } from "./cut.mjs";
import { windowMeter } from "./listen.mjs";
import { rate, beat, pickup, loopSeconds } from "./music.mjs";

const step = beat / 2;
const swing = (i) => (i % 2 ? 0.007 : 0.002);
const when = (i) => pickup + i * step + swing(i);
const velocities = [1, 0.78, 0.93, 0.83, 0.96, 0.86, 0.9, 0.82];
const tau = 2 * Math.PI;
// C7, A6. The harder blow excites a lower head and deeper shell.
const shell = [2093.0, 1760.0];
const partial = [3296.3, 2793.8];

function makeHit(open) {
  const count = Math.round(0.054 * rate);
  const hit = new Float32Array(count);
  const random = rng(1249 + open);
  let last = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const ring = (frequency, decay, shift = 0) =>
      Math.sin(tau * (t * frequency + shift * (1 - Math.exp(-t * 152)))) * Math.exp(-t / decay);
    const raw = random() - 0.5;
    const touch = (raw - last) * 0.075 * Math.exp(-t / 0.005);
    last = raw;
    const note = open
      ? 0.123 * ring(220, 0.036, 0.22) + 0.03 * ring(851, 0.019, 0.058)
      : 0.058 * ring(349.23, 0.02, 0.085) + 0.023 * ring(1110, 0.008);
    const wood =
      (open ? 0.094 : 0.076) * ring(shell[open], 0.029) + (open ? 0.052 : 0.043) * ring(partial[open], 0.022);
    const env = Math.min(1, t / 0.0015, (count - i) / (0.012 * rate));
    hit[i] = env * (note + wood + touch);
  }
  return hit;
}

const sounds = [];
const sample = (type) => (sounds[type] ??= makeHit(type));

// The click audition is a private copy of the 54 ms instrument at 24 kHz.
export function beatHit(type = 1) {
  if (type !== 0 && type !== 1) throw Error("Expected a rim (0) or conga (1)");
  return sample(type).slice();
}

// One score drives the live player and both exported WAVs. Positions
// are in whole source samples, including the little bit of swing.
export function drumEvents(pattern) {
  if (typeof pattern !== "string" || !/^[01]{8}$/.test(pattern)) throw Error("Expected eight binary taps");
  const events = [];
  for (let step = 0; step < 16; step++) {
    const open = Number(pattern[step % 8]);
    if (step < 8 && !open) continue;
    events.push({
      step,
      open,
      at: Math.round(rate * when(step)),
      gain: velocities[step % 8] * (step >= 8 ? 0.975 : 1),
    });
  }
  return events;
}
function addBeat(track, pattern) {
  // The latest hit is over by 61 ms. The bell reading starts at 66 ms.
  for (const { at, gain, open } of drumEvents(pattern)) {
    const sound = sample(open);
    for (let j = 0; j < sound.length; j++) track[at + j] += gain * sound[j];
  }
  return track;
}

export function beatStem(pattern) {
  return addBeat(new Float32Array(Math.round(rate * loopSeconds)), pattern);
}

export function beatCut(word, seed, pattern = null) {
  const pcm = cutPCM(word, seed);
  return pattern === null ? pcm : addBeat(pcm, pattern);
}

// Optional, after the ordinary receiver has made its decision.
// The first audible attack establishes timing through codec padding.
export function hearBeat(pcm, hz) {
  if (
    !(pcm instanceof Float32Array) ||
    !Number.isInteger(hz) ||
    hz < 8000 ||
    hz > 192000 ||
    pcm.length / hz < loopSeconds - 0.01 ||
    pcm.length / hz > loopSeconds + 1.5
  )
    return null;
  const pad = Math.max(0, pcm.length - Math.round(loopSeconds * hz));
  let peak = 0;
  for (let i = 0; i < pad + pickup * hz; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  if (!(peak > 0 && Number.isFinite(peak))) return null;
  let onset = 0;
  while (onset < pad && Math.abs(pcm[onset]) < 0.12 * peak) onset++;
  const cue = Math.max(0, onset / hz - 0.001);
  const read = windowMeter(pcm, hz, 0.043, [...shell, ...partial]);
  let pattern = "";
  for (let i = 0; i < 16; i++) {
    const row = read(cue + when(i) - 0.004);
    if (!row) return null;
    const n = row[0] > row[1] ? 0 : 1;
    const [tone, other, mode, alternate] = [row[n], row[1 - n], row[n + 2], row[3 - n]];
    if (i < 8 && tone < 0.0023) {
      pattern += "0";
      continue;
    }
    // A distinct resonance and its second mode must be audible.
    if (!(
      tone > 0.0023 &&
      tone > 6 * other &&
      tone + mode > 4 * (other + alternate) &&
      mode > 0.028 * tone &&
      mode < 1.5 * tone
    ))
      return null;
    if (i < 8) {
      if (n !== 1) return null;
      pattern += "1";
    } else if (Number(pattern[i - 8]) !== n) return null;
  }
  return pattern;
}
