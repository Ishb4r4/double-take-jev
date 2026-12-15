// Cut Two, printed in the open. Coordinates are on a 1080 × 1350 card.
// A key encodes its value twice, as a silhouette and as a colour. A rest
// has its own shape and colour. The rail carries only the shuffle and its
// existing CRC-8, in the same order and pitches as the sixteen chimes.
import { toChimes, fromChimes } from "./chimes.mjs";

export const cutInk = ["#ff529e", "#60e2ff", "#d4ff73", "#898898"];
export const keyX = (i) => 216 + i * 216;
export const barX = (i) => 135 + i * 54;
export const barHeight = (value) => 20 + 17 * value;
export const base = 1208;
const keyY = 910;
const bookends = [84, 996];
const dots = [1136, 1174];
const light = ["#ff93c4", "#b4f4ff", "#f0ffbd", "#adabba"];
const baseInk = ["#9e2359", "#227999", "#6c8e34", "#474655"];
const dark = ["#f73787", "#38c8f0", "#b7eb4d", "#757480"];

// Custom heavy lettering keeps the same optical shape even if no font
// loads. The paths have no dependency on the symbol or the answer.
export const glyphs = [
  "M-50 49 L-14 -49 H14 L50 49 H25 L19 29 H-19 L-25 49 Z M-13 9 H13 L0 -29 Z",
  "M-39 -49 H3 C25 -49 37 -40 37 -23 Q37 -8 23 -3 Q41 1 41 21 C41 39 28 49 5 49 H-39 Z " +
    "M-16 -30 V-10 H1 Q14 -10 14 -20 Q14 -30 1 -30 Z M-16 8 V30 H3 Q17 30 17 19 Q17 8 3 8 Z",
  "M46 -15 H22 C18 -26 12 -30 1 -30 C-15 -30 -23 -19 -23 0 C-23 19 -15 30 1 30 " +
    "C12 30 19 25 22 14 H46 C42 38 26 51 0 51 C-29 51 -47 31 -47 0 " +
    "C-47 -31 -29 -51 0 -51 C26 -51 42 -38 46 -15 Z",
  "M-33 -10 H33 Q39 -10 39 -4 V4 Q39 10 33 10 H-33 Q-39 10 -39 4 V-4 Q-39 -10 -33 -10 Z",
];

function validate(word) {
  if (
    !Array.isArray(word) ||
    word.length !== 4 ||
    !Array.from(word).every((n) => n === 0 || n === 1 || n === 2 || n === null)
  )
    throw Error("Expected four pitches or rests");
}

function rect(g, x, y, w, h, r, color) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = color;
  g.fill();
}
function dot(g, x, y, r, color) {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.fillStyle = color;
  g.fill();
}
function gradient(g, y, h, stops) {
  const fill = g.createLinearGradient(0, y, 0, y + h);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}
export function drawCutKeys(g, word) {
  validate(word);
  g.save();
  g.shadowColor = "transparent";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "500 20px Plex, monospace";
  for (const [i, note] of word.entries()) {
    const n = note ?? 3;
    g.save();
    g.translate(keyX(i), keyY);
    rect(g, -92, -80, 184, 165, 31, baseInk[n]);
    rect(g, -92, -85, 184, 160, 31, light[n]);
    rect(
      g,
      -91,
      -82,
      182,
      156,
      30,
      gradient(g, -82, 156, [
        [0, light[n]],
        [0.25, cutInk[n]],
        [0.7, cutInk[n]],
        [1, dark[n]],
      ]),
    );
    g.fillStyle = "#140c1b";
    g.fillText("0" + (i + 1), -63, -56);
    dot(g, 63, -56, 8, "#150b1e8a");
    dot(g, 63, -56, 5, n === 3 ? "#6a6779" : "#fffafa");
    g.fillStyle = "#130c1a";
    g.fill(new Path2D(glyphs[n]), "evenodd");
    g.restore();
  }
  g.restore();
}

export function drawBars(g, word, seed) {
  validate(word);
  const pitches = toChimes(seed);
  g.save();
  g.shadowColor = "transparent";
  for (const x of bookends) for (const y of dots) dot(g, x, y, 10, "#efdfff");
  for (const [i, value] of pitches.entries()) {
    const x = barX(i),
      h = barHeight(value),
      top = base - h;
    rect(g, x - 17, base - barHeight(5), 34, barHeight(5), 10, "#2e223c");
    for (let j = value + 1; j <= 5; j++) rect(g, x - 6, base - barHeight(j) + 7, 12, 3, 1.5, "#574265");
    rect(
      g,
      x - 17,
      top,
      34,
      h,
      10,
      gradient(g, top, h, [
        [0, "#e1c0ff"],
        [0.28, "#c69aff"],
        [1, "#af75fd"],
      ]),
    );
  }
  g.restore();
}

// Safe interior samples of each glyph and of the surrounding key. This
// checks the actual lettering separately from the coloured side margins.
const probes = [
  [
    [
      [0, -41],
      [-20, -12],
      [20, -12],
      [-34, 25],
      [34, 25],
      [0, 19],
      [-36, 40],
      [36, 40],
    ],
    [
      [0, -4],
      [0, 40],
      [-40, -31],
      [40, -31],
    ],
  ],
  [
    [
      [-28, -34],
      [-28, 0],
      [-28, 34],
      [0, -40],
      [0, -1],
      [0, 40],
      [26, -23],
      [29, 21],
    ],
    [
      [0, -20],
      [0, 19],
      [43, 0],
      [-50, 0],
    ],
  ],
  [
    [
      [-35, 0],
      [-24, -31],
      [-24, 31],
      [1, -40],
      [1, 40],
      [31, -23],
      [31, 23],
    ],
    [
      [0, 0],
      [20, 0],
      [41, 0],
      [-6, -17],
      [-6, 17],
    ],
  ],
  [
    [
      [-28, 0],
      [0, 0],
      [28, 0],
    ],
    [
      [-30, -30],
      [0, -30],
      [30, -30],
      [-30, 30],
      [0, 30],
      [30, 30],
    ],
  ],
];
// Three edges per glyph catch local blur even when the overall key
// colour is intact. Tuples are position and outward unit normal.
const edges = [
  [
    [0, -49, 0, -1],
    [0, 29, 0, 1],
    [-36, 49, 0, 1],
  ],
  [
    [-39, 0, -1, 0],
    [41, 20, 1, 0],
    [-14, -49, 0, -1],
  ],
  [
    [-47, 0, -1, 0],
    [0, -51, 0, -1],
    [0, 51, 0, 1],
  ],
  [
    [-17, -10, 0, -1],
    [17, 10, 0, 1],
    [39, 0, 1, 0],
  ],
];

const colours = cutInk.map((hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((byte) => parseInt(byte, 16)),
);
const distance = (a, b) => Math.max(...b.map((c, i) => Math.abs(c - a[i])));
const luma = ([r, g, b]) => (77 * r + 150 * g + 29 * b) / 256;
const conflict = (message) => {
  throw Object.assign(Error(message), { code: "CONFLICT" });
};

function readKey(patch, x) {
  const sides = [-68, 68].flatMap((dx) => [-33, 0, 33].map((dy) => patch(x + dx, keyY + dy, 7, 8)));
  const mean = [0, 1, 2].map((k) => sides.reduce((sum, s) => sum + s[k], 0) / sides.length);
  const n = colours.findIndex((rgb) => distance(mean, rgb) < 35);
  if (n < 0 || sides.some((s) => distance(s, colours[n]) > 50)) conflict("Unclear key colour");
  const [ink, holes] = probes[n];
  const surface = luma(mean);
  const level = ([dx, dy]) => luma(patch(x + dx, keyY + dy, 4)) / surface;
  if (!ink.every((p) => level(p) < 0.39) || !holes.every((p) => level(p) > 0.71))
    conflict("Printed letter disagrees with key colour");
  for (const [u, v, dx, dy] of edges[n]) {
    const edge = (offset) => luma(patch(x + u + dx * offset, keyY + v + dy * offset, dx ? 2 : 4, dy ? 2 : 4));
    if (edge(5) - edge(-5) < 0.54 * surface) conflict("Blurred key");
  }
  return n === 3 ? null : n;
}

function readBar(patch, x) {
  let value = -1;
  for (let j = 0; j < 6; j++) {
    const rgb = patch(x, base - barHeight(j) + 9, 7, 3);
    if (luma(rgb) < 82 && rgb[2] < 131) continue;
    if (value !== j - 1 || luma(rgb) < 111 || rgb[2] < 155 || rgb[2] - rgb[1] < 18)
      conflict("Unclear chime level");
    value = j;
  }
  if (value < 0) conflict("Missing chime");
  const top = base - barHeight(value);
  if (
    luma(patch(x, top + 5, 5, 2)) - luma(patch(x, top - 5, 5, 2)) < 88 ||
    luma(patch(x + 27, base - 11, 4)) > 78
  )
    conflict("Unclear chime boundary");
  return value;
}

export function readCutScore(rgba, width, height) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 240 ||
    Math.abs(width / height - 0.8) > 0.009 ||
    !ArrayBuffer.isView(rgba) ||
    rgba.BYTES_PER_ELEMENT !== 1 ||
    rgba.length !== 4 * width * height
  )
    throw Error("Expected a 4:5 card");
  const sx = width / 1080,
    sy = height / 1350;
  let marked = false;
  function patch(x, y, rx, ry = rx) {
    const l = Math.round((x - rx) * sx),
      t = Math.round((y - ry) * sy),
      r = Math.max(l + 1, Math.round((x + rx) * sx)),
      b = Math.max(t + 1, Math.round((y + ry) * sy));
    let red = 0,
      green = 0,
      blue = 0,
      alpha = 0;
    for (let j = t; j < b; j++)
      for (let i = l; i < r; i++) {
        const k = 4 * (j * width + i);
        red += rgba[k];
        green += rgba[k + 1];
        blue += rgba[k + 2];
        alpha += rgba[k + 3];
      }
    const size = (r - l) * (b - t);
    if (alpha < 225 * size) {
      if (marked) conflict("Incomplete score");
      throw Error("Transparent score");
    }
    return [red / size, green / size, blue / size];
  }
  // The two colons separate this strip from older nine-record cards.
  for (const x of bookends) {
    if (!dots.every((y) => luma(patch(x, y, 5)) >= 160) || luma(patch(x, 1155, 4)) > 90)
      throw Error("Missing Cut Two marks");
  }
  marked = true;
  const pitches = Array.from({ length: 16 }, (_, i) => readBar(patch, barX(i)));
  let seed;
  try {
    seed = fromChimes(pitches);
  } catch {
    conflict("Printed shuffle checksum failed");
  }
  const word = Array.from({ length: 4 }, (_, i) => readKey(patch, keyX(i)));
  return { word, seed };
}
