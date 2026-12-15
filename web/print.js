import { xy, ink, chimeX, pitchX, pitchY, spine, barSize } from "../src/print.mjs";
import { bassXY } from "../src/print.mjs";
import { labels } from "../src/code.mjs";
import { toChimes } from "../src/chimes.mjs";
import { GIFEncoder, quantize, applyPalette } from "gifenc";
const tau = Math.PI * 2;
const number = (i) => String(i + 1).padStart(2, "0");
const hues = [
  "#ff579c",
  "#ff9951",
  "#ffe468",
  "#caff74",
  "#54e9b6",
  "#59daff",
  "#809fff",
  "#c492ff",
  "#f077df",
];
const white = "#fffafc",
  bright = "#ff54a0",
  soft = "#d6cad9";
const shape = (g, x, y, w, h, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const ring = (g, x, y, r, c, width = 0) => {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  if (!width) {
    g.fillStyle = c;
    g.fill();
  } else {
    g.strokeStyle = c;
    g.lineWidth = width;
    g.stroke();
  }
};
function text(g, word, x, y, size, color, max = 990, mono = false, align = "center") {
  const font = (mono ? "500 " : "670 ") + size + "px " + (mono ? "Plex" : "Tight");
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.font = font;
  g.letterSpacing = (mono ? 0.8 : -0.042 * size) + "px";
  if (g.measureText(word).width > max)
    g.font =
      (mono ? "500 " : "670 ") +
      Math.floor((size * max) / g.measureText(word).width) +
      "px " +
      (mono ? "Plex" : "Tight");
  g.fillText(word, x, y, max);
}
function disc() {
  const c = document.createElement("canvas");
  c.width = c.height = 162;
  const g = c.getContext("2d");
  const foil = g.createConicGradient(0.3, 81, 81);
  const colors = [
    "#150e1a",
    "#150923",
    "#44265d",
    "#f4baff",
    "#6d5ea4",
    "#100d17",
    "#1e0c22",
    "#f898c8",
    "#712053",
    "#170c24",
    "#0a0b16",
    "#445384",
    "#b7d6ff",
    "#704f88",
    "#141024",
    "#130e19",
    "#150e1a",
  ];
  colors.forEach((c, i) => foil.addColorStop(i / (colors.length - 1), c));
  ring(g, 81, 81, 80, "#0e0813");
  ring(g, 81, 81, 78, foil);
  for (let i = 76; i > 37; i -= 2.6) ring(g, 81, 81, i, "#0e071ca4", 1.5);
  ring(g, 81, 81, 78, "#aa94b897", 1.3);
  return c;
}
// Paint at the destination scale. The card works as a single still,
// a looping GIF, a movie's final frame or a clue on a small screen.
export function printCard(surface, { tracks, seed, target, pt, live = true }) {
  const tr = (a, b) => (pt ? b : a);
  const g = surface.getContext("2d", { willReadFrequently: true, alpha: false });
  const base = document.createElement("canvas");
  base.width = surface.width;
  base.height = surface.height;
  const c = base.getContext("2d");
  c.scale(base.width / 1080, base.height / 1350);
  const glow = c.createRadialGradient(600, 527, 4, 540, 540, 790);
  glow.addColorStop(0, "#4a1432");
  glow.addColorStop(0.74, "#160b19");
  glow.addColorStop(1, "#09080f");
  c.fillStyle = glow;
  c.fillRect(0, 0, 1080, 1350);
  c.save();
  c.translate(62, 68);
  c.fillStyle = bright;
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(29, 21);
    c.lineTo(14, 21);
    c.lineTo(0, 0);
    c.lineTo(14, -21);
    c.lineTo(29, -21);
    c.lineTo(15, 0);
    c.fill();
    c.translate(25, 0);
  }
  text(c, "Double Take", 19, 0, 44, white, 338, false, "left");
  c.restore();
  text(
    c,
    live ? "JEV   /   TYPESAFE AI" : tr("AUDIO PUZZLE", "ENIGMA MUSICAL"),
    1014,
    68,
    26,
    soft,
    541,
    true,
    "right",
  );
  shape(c, 64, 114, 952, 2, 1, "#563044");
  text(c, tr("Which track", "Qual faixa"), 540, 183, 91, white);
  text(c, tr("hides the logo?", "esconde o logo?"), 540, 275, 91, bright);
  target.forEach((v, i) => text(c, labels[v], ...bassXY(i), 52, ink[v], 55));
  text(c, "·", 429, 356, 44, soft);
  text(c, tr("UP TO ONE WRONG NOTE", "ATÉ UMA NOTA ERRADA"), 468, 356, 36, white, 500, true, "left");
  const chimes = toChimes(seed);
  for (let j = 0; j < 16; j++) {
    const x = chimeX(j),
      h = barSize(chimes[j]);
    shape(c, x - 15, spine - h, 30, h, 7, "#c89bff");
  }
  text(c, tr("Reply with the track number.", "Responda com o número da faixa."), 540, 1280, 47, white, 960);
  const vinyl = disc();
  tracks.forEach((word, i) => {
    const [x, y] = xy(i);
    shape(c, x - 151, y - 112, 302, 224, 30, "#573548");
    shape(c, x - 149, y - 110, 298, 220, 28, "#19131f");
    const cast = c.createRadialGradient(x, y - 31, 10, x, y - 31, 106);
    cast.addColorStop(0, hues[i] + "46");
    cast.addColorStop(1, hues[i] + "00");
    c.fillStyle = cast;
    c.fillRect(x - 110, y - 109, 220, 162);
    word.forEach((v, k) => text(c, labels[v], x + pitchX(k), y + pitchY + 1, 54, ink[v], 58));
  });
  return (phase = 0, animated = false) => {
    g.drawImage(base, 0, 0);
    g.save();
    g.scale(surface.width / 1080, surface.height / 1350);
    const cursor = (phase * 8) % 4,
      lit = Math.floor(cursor);
    tracks.forEach((word, i) => {
      const [x, y] = xy(i);
      g.save();
      g.translate(x, y - 35);
      const pulse = animated ? Math.pow(1 - (cursor % 1), 3) : 0;
      g.save();
      g.rotate(phase * tau + 0.33 * i);
      const r = 69 + pulse * 4;
      g.drawImage(vinyl, -r, -r, r * 2, r * 2);
      g.restore();
      ring(g, 0, 0, 38, hues[i]);
      ring(g, 0, 0, 38, "#0a08163b", 3);
      text(g, number(i), 0, 1, 39, "#140e19", 74, true);
      g.restore();
      if (animated) {
        shape(g, x + pitchX(lit) - 19, y + 99, 38, 5, 2.5, ink[word[lit]]);
        g.beginPath();
        g.arc(x, y - 35, 74, phase * tau * 2 + i, phase * tau * 2 + i + 0.95);
        g.strokeStyle = ink[word[lit]];
        g.lineWidth = 3;
        g.stroke();
      }
    });
    if (animated) ring(g, chimeX(Math.floor(phase * 16)), spine + 14, 6, white);
    g.restore();
  };
}

export async function gifCard(card, onProgress = () => {}, cancel = () => false) {
  const surface = document.createElement("canvas");
  surface.width = 576;
  surface.height = 720;
  const ctx = surface.getContext("2d", { willReadFrequently: true, alpha: false });
  const draw = printCard(surface, card),
    stream = GIFEncoder(),
    frames = 48;
  let table = null;
  for (let f = 0; f < frames; f++) {
    if (cancel()) return null;
    draw(f / frames, true);
    const rgba = ctx.getImageData(0, 0, surface.width, surface.height).data;
    if (!table) table = quantize(rgba, 230);
    const indices = applyPalette(rgba, table);
    stream.writeFrame(indices, surface.width, surface.height, {
      palette: f ? null : table,
      delay: 80,
      repeat: 0,
    });
    if (f % 3 === 0) {
      onProgress(Math.round((100 * (f + 1)) / frames));
      await new Promise((r) => setTimeout(r, 1));
    }
  }
  stream.finish();
  onProgress(100);
  return new Blob([stream.bytesView()], { type: "image/gif" });
}
