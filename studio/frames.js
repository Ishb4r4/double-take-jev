import { translate } from "./pt.js";
let portuguese = false;
// Vertical, sound-off-friendly cuts for the challenge and the audience game.
// Shares the actual renderer, alphabet, reader trace and game pieces with the app.
import { film } from "../web/film.js";
import { gem } from "../web/gem.js";
import { glass } from "../web/glass.js";
import { audience } from "../web/video-code.js";
import { labels, decode, ids, encode, rng } from "../src/code.mjs";

const W = 1080,
  H = 1350,
  TAU = Math.PI * 2;
const P = "#ff4c9a",
  L = "#deff85",
  M = "#c3b7c7",
  INK = "#fcfaff";
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const out = (x) => 1 - Math.pow(1 - clamp(x), 4);
const mix = (a, b, t) => a + (b - a) * t;
function canvas(w, h) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}
async function image(src) {
  const el = new Image();
  el.src = src;
  await el.decode();
  return el;
}
const cn = canvas(W, H),
  c = cn.getContext("2d", { alpha: false });
const field = canvas(1200, 776),
  solid = canvas(880, 880);
const random = rng(42);
const dust = Array.from({ length: 320 }, () => [random() * W, random() * (H + 50), random() ** 3, random()]);
let report, photo, packet, paint, renderGem, fallback, symbols, colors;
function label(
  text,
  x,
  y,
  size,
  fill = INK,
  align = "center",
  weight = 600,
  mono = false,
  spacing = mono ? 1.5 : -0.045 * size,
) {
  c.font = weight + " " + size + "px " + (mono ? "Plex" : "Tight");
  c.letterSpacing = spacing + "px";
  c.fillStyle = fill;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(portuguese ? translate(text) : text, x, y, 960);
}
const mono = (s, x, y, size = 26, color = M, align = "center") =>
  label(s, x, y, size, color, align, 500, true);
function card(x, y, w, h, r, bg, border, stroke = 1.6) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (bg) {
    c.fillStyle = bg;
    c.fill();
  }
  if (border) {
    c.lineWidth = stroke;
    c.strokeStyle = border;
    c.stroke();
  }
}
function line(x, y, X, Y, col, w = 2) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.lineWidth = w;
  c.strokeStyle = col;
  c.stroke();
}
function glow(x, y, d, col) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, d);
  gradient.addColorStop(0, col);
  gradient.addColorStop(1, "transparent");
  c.fillStyle = gradient;
  c.fillRect(x - d, y - d, 2 * d, 2 * d);
}
function bg(t) {
  c.fillStyle = "#09080c";
  c.fillRect(0, 0, W, H);
  glow(530 + 100 * Math.sin(t * 0.4), 740, 820, "#5b073b65");
  for (const [u, v, a, b] of dust) {
    c.fillStyle = b > 0.75 ? "#ff90cd" : "#fff4fd";
    c.globalAlpha = (0.1 + 0.43 * a) * (0.63 + 0.37 * Math.cos(a * 15 + 2 * t));
    const px = 1 + 3 * a;
    c.fillRect(u + Math.cos(t * 0.1 + b * 10) * 14, ((H + 50 + v - t * (a * 7 + 2)) % (H + 50)) - 25, px, px);
  }
  c.globalAlpha = 1;
}
function logo(x, y, size = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = P;
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(i * 24, -19);
    c.lineTo(i * 24 + 13, -19);
    c.lineTo(i * 24 + 27, 0);
    c.lineTo(i * 24 + 13, 19);
    c.lineTo(i * 24, 19);
    c.lineTo(i * 24 + 14, 0);
    c.fill();
  }
  label("Double Take", 66, 2, 40, INK, "left", 710);
  c.restore();
}
function header(tag, t, end, mode) {
  logo(60, 80);
  mono(tag, 1018, 80, 23, M, "right");
  line(60, 136, 1020, 136, "#ffffff22", 1);
  card(60, 1266, 960, 5, 3, "#ffffff20");
  card(60, 1266, Math.max(4, (960 * t) / end), 5, 3, P);
  if (mode) mono(mode, 540, 1214, 21, "#b9a9bc");
}
function title(a, b, t) {
  const p = out(t / 0.42);
  c.save();
  c.translate(0, 23 * (1 - p));
  c.globalAlpha = 0.1 + 0.9 * p;
  label(a, 540, 251, Math.min(111, 1910 / (a.length + 0.4)), INK, "center", 650);
  label(b, 540, 362, 43, M, "center", 460, false, -0.77);
  c.restore();
}
function orbits(t, x, y) {
  c.save();
  c.translate(x, y);
  glow(0, 0, 550, "#ff187a49");
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate(-0.47 + i * 0.36 + 0.04 * Math.sin(t * 0.69));
    c.beginPath();
    c.ellipse(0, 0, 504 - 20 * i, 144 + 57 * i, 0, 0, TAU);
    c.strokeStyle = "#fa509953";
    c.lineWidth = 1.3;
    c.stroke();
    c.restore();
  }
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 340; i++) {
    const [u, v, a, b] = dust[i % dust.length];
    const theta = (u * TAU) / W + t * 0.1 * (i % 2 === 0 ? 1 : -1);
    const rad = v / 1400;
    const x = Math.cos(theta) * (382 + rad * 263);
    const y = Math.sin(theta) * (129 + rad * 198) - 0.27 * x;
    const size = 4 + a * 28;
    const [sx, sy, sw, sh] = packet.areas[(i * 17) % packet.areas.length];
    c.globalAlpha = (0.26 + 0.46 * b) * clamp((Math.hypot(x, y) - 200) / 181);
    c.drawImage(photo, sx, sy, sw, sh, x, y, size, (size * sh) / sw);
  }
  c.restore();
}
function hero(t, x, y, height, spin) {
  orbits(t, x, y);
  if (renderGem)
    renderGem(
      t,
      0.21 + 0.06 * Math.sin(t * 2.2),
      -0.37 + 0.21 * Math.sin(t * 1.5) + spin,
      -0.11 + 0.058 * Math.sin(t),
    );
  c.drawImage(renderGem ? solid : fallback, x - height / 2, y - height / 2, height, height);
}
function board(t, size = 1, y = 750) {
  paint(field, t);
  c.save();
  c.translate(540, y);
  c.scale(size, size);
  card(-515, -333, 1030, 666, 34, null, "#fff3", 2);
  c.clip();
  c.drawImage(field, -515, -333, 1030, 666);
  c.restore();
}
function codeCells(t, values, y = 1110, h = 106, active = -1, col = P) {
  for (let i = 0; i < 4; i++) {
    const x = 540 + (i - 1.5) * (h + 16),
      a = i === active;
    card(x - h * 0.5, y - h * 0.5, h, h, 23, a ? col : "#1f1721", a ? col : "#ffffff32", 2);
    const val = values[i];
    label(
      val ?? "·",
      x,
      y + 2,
      val ? h * 0.59 : h * 0.46,
      a ? "#120913" : val ? INK : "#867589",
      "center",
      590,
      true,
    );
  }
}
function intro(t) {
  const p = out(t / 0.52);
  const scale = 1 + 0.03 * Math.cos(t * 2);
  const spin = 0.98 * (1 - out(t / 0.73));
  hero(t, 540, 813, 758 * scale, spin);
  c.save();
  c.translate(0, (1 - p) * 24);
  label("One logo.", 540, 253, 127, INK, "center", 665);
  label(
    report.count.toLocaleString(portuguese ? "pt-BR" : "en-US") + (portuguese ? " pistas." : " clues."),
    540,
    381,
    126,
    P,
    "center",
    665,
  );
  c.restore();
}
function letters(word) {
  return word.map((n) => labels[n]);
}
function fault(t) {
  const { deck, result } = report;
  const correct = result.word;
  const bad = correct.with(2, (correct[2] + 1) % 3);
  const repair = decode(deck.rounds, bad);
  const changed = t >= 0.46,
    healed = t >= 2.61;
  const pulse = Math.exp(-Math.abs(t - 0.46) * 5);
  if (changed) glow(600, 590, 530 * clamp(pulse * 2), "#ff205957");
  title(
    healed ? "One error fixed." : "Flip one answer.",
    healed ? "Three rows still point to one symbol." : "Change the third letter on purpose.",
    t,
  );
  const values = healed ? repair.word : changed ? bad : correct;
  codeCells(t, letters(values), 504, 125, changed ? 2 : -1, healed ? L : P);
  for (const id of ids) {
    const order = deck.atlas.indexOf(id);
    const x = 540 + ((order % 3) - 1) * 297,
      y = 725 + (Math.floor(order / 3) - 0.5) * 156;
    const word = encode(deck.rounds, id),
      matches = word.filter((v, k) => v === bad[k]).length;
    const hit = id === repair.id && t > 1.64;
    c.save();
    c.globalAlpha = ease((t - 0.38 - order * 0.035) / 0.4) * (hit ? 1 : t > 1.64 ? 0.43 : 1);
    card(x - 139, y - 65, 278, 130, 25, hit ? "#263323" : "#1a151d", hit ? L : "#ffffff24", hit ? 3 : 2);
    c.drawImage(symbols[id], x - 125, y - 46, 92, 92);
    mono(letters(word).join(""), x + 43, y + 2, hit ? 40 : 36, hit ? L : INK);
    if (hit && matches === 3) line(x + 43, y + 33, x + 67, y + 33, P, 4);
    c.restore();
  }
  if (t > 1.65)
    mono(
      healed ? "CORRECTED   /   " + labels[bad[2]] + " → " + labels[correct[2]] : "3 OF 4 MATCH",
      540,
      1120,
      30,
      L,
    );
}
function hunt(t) {
  const { reading, mode, location, result, count } = report;
  const info =
    mode === "jev" ? "JEV REPLAY     /     1 REQUEST · 6 QUESTIONS" : "LOCAL VISION     /     0 API CALLS";
  if (t < 3) {
    intro(t);
  } else if (t < 7) {
    title("Find TypeSafe.", "Compare each shape to its closest twin.", t - 3);
    board(t - 3, 0.96 + 0.04 * out((t - 3) / 0.45), 782);
  } else if (t < 10) {
    title("Nine finalists.", "Keep the shapes with the fewest lookalikes.", t - 7);
    board(t - 3, 1, 780);
  } else if (t < 16.6) {
    const tt = t - 10,
      k = Math.floor(tt / 1.65),
      a = tt - k * 1.65;
    title("Which row?", "Four layouts. One code per symbol.", tt);
    board(t - 3, 0.88, 731);
    codeCells(t, letters(reading.rows.slice(0, k + (a > 0.65 ? 1 : 0))), 1117, 102, a > 0.65 ? k : -1, L);
  } else if (t < 20.5) {
    fault(t - 16.6);
  } else if (t < 24.5) {
    title("Found it.", "The original pixels confirm the match.", t - 20.5);
    board(Math.min(16.8, t - 20.5 + 13.6), 1, 756);
    mono(
      "X " +
        location.x +
        "     /     Y " +
        location.y +
        "     /     " +
        location.w +
        " × " +
        location.h +
        " PX",
      540,
      1143,
      29,
      L,
    );
  } else {
    const dt = t - 24.5;
    hero(dt, 540, 710, 600, (1 - out(dt / 0.69)) * 2.56);
    label(
      mode === "jev" ? "Jev edition." : "Jev design.",
      540,
      264,
      portuguese ? 105 : 119,
      INK,
      "center",
      659,
    );
    label("One request.", 540, 386, 112, P, "center", 659);
    mono("4 CHOICE   /   1 BOX   /   1 NOUL", 540, 1106, 32, INK);
  }
  header(
    "TYPESAFE CHALLENGE",
    t,
    27.5,
    t >= 24.5
      ? mode === "jev"
        ? "VERIFIED AGAINST THE ORIGINAL"
        : "DEMO RAN LOCALLY   /   0 API CALLS"
      : info,
  );
}

function playBoard(t, index) {
  const at = index < 0 ? t : t - (9 + 4 * index);
  const prev = index <= 0 ? audience.atlas : audience.rounds[index - 1].flat();
  const next = index < 0 ? audience.atlas : audience.rounds[index].flat();
  const p = index < 0 ? 1 : out(at / 0.52);
  const y0 = 790;
  if (index >= 0) {
    for (let k = 0; k < 3; k++) {
      const y = y0 + (k - 1) * 229;
      card(112, y - 102, 856, 204, 39, "#221823", "#ffffff25");
      card(153, y - 43, 86, 86, 24, "#ffffff12", "#ffffff28");
      mono(labels[k], 196, y + 2, 46, INK);
    }
  }
  for (const id of ids) {
    const a = prev.indexOf(id),
      b = next.indexOf(id);
    const center = (ix) => [((ix % 3) - 1) * 228, (Math.floor(ix / 3) - 1) * 229];
    const [u, v] = center(a),
      [x, y] = center(b);
    const tc = out((t + 0.49 - b * 0.026) / 0.72);
    const size = (index < 0 ? 153 : 149) * (1 - Math.sin(p * Math.PI) * 0.18);
    const X = mix(u + (index < 1 ? 540 : 605), x + (index < 0 ? 540 : 605), p);
    const Y = y0 + mix(v, y, p) + 29 * (1 - tc);
    c.save();
    c.translate(X, Y);
    c.scale(tc, tc);
    c.globalAlpha = 0.24 + 0.76 * tc;
    if (index < 0) card(-106, -106, 212, 212, 37, `rgb(${colors[id]} / .07)`, `rgb(${colors[id]} / .32)`, 2);
    glow(0, 0, 112, `rgb(${colors[id]} / .22)`);
    c.drawImage(symbols[id], -size / 2, -size / 2 - 11, size, size);
    mono("0" + (id + 1), 0, 77, 25, `rgb(${colors[id]})`);
    c.restore();
  }
}
function play(t) {
  if (t < 5) {
    title("Pick a symbol.", "Keep it secret. Remember its shape.", t + 0.6);
    playBoard(t, -1);
  } else if (t < 9) {
    title("Four rounds.", "Write down its row each time.", t - 5);
    for (let k = 0; k < 3; k++) {
      const p = out((t - 5 - k * 0.14) / 0.56);
      const x = 540 + (k - 1) * 234,
        y = 600 + (1 - p) * 80;
      c.save();
      c.globalAlpha = 0.1 + 0.9 * p;
      card(x - 102, y - 104, 204, 208, 39, "#ffffff0c", "#ffffff2b");
      mono(labels[k], x, y + 4, 100, INK);
      c.restore();
    }
    c.save();
    c.globalAlpha = out((t - 5.55) / 0.48);
    label("Lie once.", 540, 888, portuguese ? 124 : 141, P, "center", 655);
    label("Choose a wrong row in one round.", 540, 1010, 47, M, "center", 460, false, -0.9);
    c.restore();
  } else if (t < 25) {
    const i = Math.floor((t - 9) / 4),
      u = t - 9 - i * 4;
    title("Which row?", "Remember to lie exactly once.", u + 0.5);
    playBoard(t, i);
    const x = 926,
      y = 255;
    c.strokeStyle = "#ffffff25";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(x, y, 39, 0, TAU);
    c.stroke();
    c.strokeStyle = P;
    c.beginPath();
    c.arc(x, y, 39, -TAU * 0.25, TAU * (0.75 - u / 4));
    c.stroke();
    mono(i + 1 + "/4", x, y, 26, INK);
  } else {
    const p = out((t - 25) / 0.54);
    c.save();
    c.translate(0, (1 - p) * 32);
    label("Reply with your", 540, 270, 105, INK, "center", 660);
    label("four letters.", 540, 392, 124, P, "center", 670);
    c.restore();
    for (let i = 0; i < 4; i++) {
      const x = 540 + (i - 1.5) * 197;
      card(x - 88, 569, 176, 201, 31, "#ffffff08", "#ffffff34");
      c.globalAlpha = 0.6 + 0.4 * Math.sin(4 * t - i * 0.9);
      mono("?", x, 676, 81, P);
      c.globalAlpha = 1;
    }
    label("They reveal your symbol", 540, 926, 63, INK, "center", 590);
    label("and the round you lied.", 540, 1004, 63, INK, "center", 590);
  }
  header(
    "PLAY ALONG",
    t,
    30,
    t < 5
      ? "ONE LIE ALLOWED"
      : t < 9
        ? "READY?"
        : t < 25
          ? "ROUND 0" + (1 + Math.floor((t - 9) / 4)) + "   /   04"
          : "DOUBLE TAKE    /    VIDEO CODE",
  );
}
window.initStudio = async (raw) => {
  packet = raw;
  portuguese = raw.lang === "pt";
  report = raw.report;
  await Promise.all([document.fonts.load("600 64px Tight"), document.fonts.load("500 26px Plex")]);
  photo = await image(packet.puzzle);
  fallback = await image(packet.fallback);
  const pieces = glass(photo, report.candidates);
  symbols = await Promise.all(pieces.map((p) => image(p.url)));
  colors = pieces.map((p) => p.tone);
  paint = film({ packet, photo, report, tr: (pt, en) => (portuguese ? pt : en) });
  renderGem = gem(solid, packet.model, true);
};
window.frameAt = (mode, t) => {
  c.save();
  bg(t);
  if (mode === "hunt") hunt(t);
  else play(t);
  c.restore();
  return cn.toDataURL("image/jpeg", 0.965).split(",")[1];
};
