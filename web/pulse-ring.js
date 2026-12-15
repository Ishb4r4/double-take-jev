import { rate, pickup, beat } from "../src/music.mjs";
import { colors } from "./record.js";

// Four sections of one recorded bar. Each light is the RMS of a real
// time window, in reading order from the top. An erased note still has
// a rhythm track: draw it as a dimmer, shorter line.
const TAU = Math.PI * 2;
export function ring(canvas, pcm, word) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const size = (canvas.width = canvas.height = 1000);
  c.translate(size / 2, size / 2);
  c.lineCap = "round";
  const dot = (radius, angle) => [Math.sin(angle) * radius, -Math.cos(angle) * radius];
  for (let k = 0; k < 4; k++) {
    const active = word[k] !== null,
      color = active ? colors[word[k]] : "#897d95";
    const start = (k * TAU) / 4;
    c.strokeStyle = color;
    c.globalAlpha = active ? 0.95 : 0.37;
    c.lineWidth = active ? 6 : 3;
    c.beginPath();
    c.arc(0, 0, 386, start + 0.028 - Math.PI / 2, start + TAU / 4 - 0.028 - Math.PI / 2);
    c.stroke();
    for (let i = 0; i < 68; i++) {
      const theta = start + (((i + 1) / 69) * TAU) / 4;
      const base = Math.round(rate * (pickup + beat * (k + i / 68)));
      const n = Math.floor((rate * beat) / 68);
      let e = 0;
      for (let j = 0; j < n; j++) e += pcm[base + j] ** 2;
      const amplitude = Math.sqrt(e / n);
      c.lineWidth = 5.25;
      c.globalAlpha = active ? 0.53 + Math.min(0.47, 2 * amplitude) : 0.28;
      c.beginPath();
      c.moveTo(...dot(400, theta));
      c.lineTo(...dot(Math.min(485, 407 + amplitude * (active ? 235 : 87)), theta));
      c.stroke();
    }
  }
  c.globalAlpha = 0.44;
  c.strokeStyle = "#fbe6fc";
  c.lineWidth = 1.25;
  for (let n = 0; n < 144; n++) {
    const angle = (n / 144) * TAU;
    c.beginPath();
    c.moveTo(...dot(495, angle));
    c.lineTo(...dot(n % 9 === 0 ? 482 : 490, angle));
    c.stroke();
  }
}
