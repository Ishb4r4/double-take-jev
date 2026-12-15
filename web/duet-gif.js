// The entire game is visible in the picture. The GIF carries no recording,
// answer key, linked resources or custom data. The moving lights perform
// the same two bars as the WAV without changing any of the printed marks.
import { GIFEncoder, quantize } from "gifenc";
import { beatCut, drumEvents } from "../src/beat.mjs";
import { beat, loopSeconds, pickup } from "../src/music.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { keyX, cutInk, barX, readCutScore } from "../src/print-cut.mjs";
import { ballot, spark, orb, cream, ice, lime, hot, rectangle } from "./cut-card.js";

const width = 576,
  height = 720,
  scale = width / 1080;
const delay = 60,
  length = Math.round((loopSeconds * 1000) / delay);
const intro = Math.round((pickup * 1000) / delay),
  ticks = Math.round((beat * 500) / delay);
const tau = 2 * Math.PI;
const clamp = (x) => Math.max(0, Math.min(1, x));
const arc = (g, x, y, r, start, span, line, ink) => {
  g.strokeStyle = ink;
  g.lineWidth = line;
  g.beginPath();
  g.arc(x, y, r, start, start + span);
  g.stroke();
};

function surface() {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d", { alpha: false, willReadFrequently: true });
  g.scale(scale, scale);
  return g;
}

// Each glint runs along the real record's grooves. Every option is lit
// together, with identical intensity and no privileged candidate.
function decks(g, trio, phase, hit) {
  const r = trio ? 146 : 79;
  for (let i = 0; i < (trio ? 3 : 9); i++) {
    const x = trio ? 207 + 333 * i : 278 + 262 * (i % 3);
    const y = trio ? 599 : 321 + 185 * Math.floor(i / 3);
    const tone = cutInk[i % 3];
    const angle = phase * tau * (i % 2 ? -1 : 1) + i * 2;
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(-r - 18, -r - 17, 2 * r + 36, 1.62 * r);
    g.clip();
    g.lineCap = "round";
    for (let j = 0; j < 2; j++) {
      const a = angle + j * Math.PI;
      arc(g, 0, 0, r * 0.855, a - 1.1, 0.98, 0.205 * r, tone + "44");
      arc(g, 0, 0, r * 0.82, a - 0.98, 0.87, 0.032 * r, tone);
      arc(g, 0, 0, r * 0.89, a - 0.58, 0.49, 0.037 * r, cream);
      arc(g, 0, 0, r * 0.96, a - 0.72, 0.76, 0.023 * r, tone);
      spark(g, Math.cos(a) * r * 0.91, Math.sin(a) * r * 0.91, r * (0.067 + hit * 0.054), cream);
    }
    const n = trio ? 31 : 17;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI + 0.068 + (k * (Math.PI - 0.136)) / (n - 1);
      const h = hit * (4 + 5 * Math.pow(Math.cos(6 * a + angle), 2));
      if (h < 0.8) continue;
      const dx = Math.cos(a),
        dy = Math.sin(a);
      g.strokeStyle = tone;
      g.lineWidth = trio ? 4.2 : 2.8;
      g.beginPath();
      g.moveTo(dx * (r + 5), dy * (r + 5));
      g.lineTo(dx * (r + 5 + h), dy * (r + 5 + h));
      g.stroke();
    }
    g.restore();
  }
}

// Notes take off from either side of the turntable. The original portrait
// stays still, unobscured and in the same aspect ratio as the PNG.
function booth(g, phase, level) {
  g.save();
  g.lineCap = "round";
  // A stylus glint follows the little record on Biti’s turntable.
  const a = phase * tau * 3;
  spark(g, 851 + 67 * Math.cos(a), 347 + 20 * Math.sin(a), 7 + 5 * level, cream);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -0.77;
    const color = i ? ice : hot;
    for (let n = 0; n < 2; n++) {
      const u = (phase * 2 + n * 0.5 + i * 0.33) % 1;
      const a = 1.75 * u - 0.78;
      const x = 854 + side * (178 * Math.cos(a) + 9 * Math.sin(11 * u));
      const y = 262 - 161 * Math.sin(a);
      g.save();
      g.translate(x, y);
      g.globalAlpha = clamp(Math.sin(Math.PI * u) * 1.4);
      g.rotate(0.12 + Math.sin(u * tau) * 0.26);
      if (n) spark(g, 0, 0, 13 + 7 * level, color);
      else {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(-7, 9, 11, 8, -0.3, 0, tau);
        g.fill();
        g.strokeStyle = color;
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(1, 7);
        g.lineTo(1, -21);
        g.lineTo(13, -16);
        g.stroke();
      }
      g.restore();
    }
  }
  g.restore();
}

// The top meter rolls past the current attack. On drummer-free cards the
// lower strip shows the entire mix with a cursor on the same time axis.
function meters(g, values, f, rhythm) {
  for (let i = 0; i < 19; i++) {
    const level = values[(f * 4 + i - 9 + values.length) % values.length];
    const r = 3 + 21 * level;
    rectangle(g, 403 + i * 12, 61 - r, 7, 2 * r, 3.5, hot);
  }
  if (rhythm !== null) return;
  for (let i = 0; i < length; i++) {
    const j = 4 * i;
    const r = 3 + 5 * (values[j] + values[j + 1] + values[j + 2] + values[j + 3]);
    const x = 131 + (818 * i) / (length - 1);
    rectangle(g, x - 3.5, 1049 - r, 7, 2 * r, 3.5, i < f ? "#cfacff" : "#735b91");
    if (i === f) rectangle(g, x - 3.5, 1019, 7, 60, 3.5, cream);
  }
}

function playhead(g, f, word, drums) {
  const cursor = (f - intro) / ticks;
  if (cursor < 0 || cursor >= 16) return;
  const step = Math.floor(cursor);
  const i = Math.floor(step / 2) % 4;
  const note = word[i];
  const light = note === null ? "#cec6d9" : cutInk[note];
  const n = 1 - (cursor - step);
  g.save();
  g.strokeStyle = light;
  g.lineWidth = note === null ? 4 : 8;
  g.beginPath();
  g.roundRect(keyX(i) - 100, 816, 200, 188, 38);
  g.stroke();
  if (note !== null) {
    const x = keyX(i);
    spark(g, x, 804, 12 + 7 * n, cream);
    for (let d of [-1, 1]) rectangle(g, x + d * 57 - 23, 801, 46, 6, 3, light);
  }
  if (drums) {
    const x = 162 + (step % 8) * 108;
    const event = drums.find((e) => e.step === step);
    const ink = event ? (event.open ? lime : ice) : "#8b7e97";
    const r = event ? 42 + n * 3 : 43;
    // readBeat inspects a clear border ending at radius 36.
    if (event) orb(g, x, 1049, r, ink, 5);
    for (const side of [-1, 1]) spark(g, x + side * 46, 1049, event ? 7 : 4, cream);
  }
  const x = barX(step);
  rectangle(g, x - 17, 1219, 34, 7, 3.5, "#d1a1ff");
  orb(g, x, 1222, 5 + n * 3, cream);
  g.restore();
}

function animator(g, base, options) {
  const lineup = ballot(base, options);
  const { word, seed, rhythm = null } = options;
  const pcm = beatCut(word, seed, rhythm);
  const drums = rhythm === null ? null : drumEvents(rhythm);
  const levels = new Float32Array(length * 4);
  for (let i = 0; i < levels.length; i++) {
    const a = Math.round((i * pcm.length) / levels.length),
      b = Math.round(((i + 1) * pcm.length) / levels.length);
    let v = 0;
    for (let j = a; j < b; j++) v += pcm[j] * pcm[j];
    levels[i] = clamp(Math.sqrt(v / (b - a)) * 4.5);
  }
  return (f) => {
    g.drawImage(base.canvas, 0, 0, 1080, 1350);
    const phase = f / length,
      level = levels[f * 4 + 1];
    decks(g, lineup.length === 3, phase, level);
    if (lineup.length === 3) booth(g, phase, level);
    meters(g, levels, f, rhythm);
    playhead(g, f, word, drums);
  };
}

// Quantize once. Cache a nearest palette entry for each encountered RGB565
// colour and use GIF's keep/dispose=1 for unchanged pixels. Only the current
// and previous screens live in memory, regardless of the number of frames.
function indexFrames(pixels) {
  const palette = quantize(pixels, 240);
  for (const hex of [...cutInk, hot, ice, lime, cream, "#191122", "#efdfff", "#bb89ff", "#ffcee5"])
    palette.push(
      hex
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16)),
    );
  const clear = palette.length;
  const table = [...palette, [0, 0, 0]];
  const map = new Uint8Array(65536).fill(255);
  const previous = new Uint8Array(width * height).fill(255);
  const output = new Uint8Array(width * height);
  function frame(rgba, first) {
    for (let i = 0, k = 0; i < output.length; i++, k += 4) {
      const r = rgba[k],
        g = rgba[k + 1],
        b = rgba[k + 2];
      const code = ((r & 248) << 8) | ((g & 252) << 3) | (b >> 3);
      let index = map[code];
      if (index === 255) {
        let best = Infinity;
        for (let j = 0; j < palette.length; j++) {
          const p = palette[j];
          const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
          if (d < best) {
            best = d;
            index = j;
          }
        }
        map[code] = index;
      }
      output[i] = previous[i] === index ? clear : index;
      previous[i] = index;
      if (first) {
        const p = palette[index];
        rgba[k] = p[0];
        rgba[k + 1] = p[1];
        rgba[k + 2] = p[2];
      }
    }
    return output;
  }
  return { table, clear, frame };
}

const pause = () => globalThis.scheduler?.yield?.() ?? new Promise((r) => setTimeout(r, 0));
export async function duetGIF(options, progress = () => {}, cancelled = () => false) {
  if (cancelled()) return null;
  const snapshot = { ...options, word: options.word.slice(), rhythm: options.rhythm ?? null };
  progress(0);
  await pause();
  if (cancelled()) return null;
  const g = surface(),
    base = surface();
  try {
    const render = animator(g, base, snapshot);
    const gif = GIFEncoder({ initialCapacity: 256 * 1024 });
    let index;
    for (let f = 0; f < length; f++) {
      if (cancelled()) return null;
      render(f);
      const pixels = g.getImageData(0, 0, width, height).data;
      index ??= indexFrames(pixels);
      const encoded = index.frame(pixels, f === 0);
      if (!f) {
        const score = readCutScore(pixels, width, height);
        if (
          score.seed !== snapshot.seed ||
          score.word.some((v, i) => v !== snapshot.word[i]) ||
          readBeat(pixels, width, height) !== snapshot.rhythm
        )
          throw Error("GIF score mismatch");
      }
      gif.writeFrame(encoded, width, height, {
        palette: f === 0 ? index.table : null,
        transparent: f > 0,
        transparentIndex: index.clear,
        dispose: 1,
        delay,
        repeat: 0,
      });
      progress(Math.floor(((f + 1) * 100) / length));
      if (f % 2 === 0) await pause();
    }
    if (cancelled()) return null;
    gif.finish();
    return new Blob([gif.bytesView()], { type: "image/gif" });
  } finally {
    // Avoid accumulating backing stores when changing taps and exporting
    // several invitations in succession on memory-limited devices.
    g.canvas.width = base.canvas.width = 0;
  }
}
