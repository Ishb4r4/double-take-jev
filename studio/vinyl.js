// The video and the browser game share the same pixels, shuffled groups,
// pitches and shader. All layouts below render at 1080 × 1350.
import { printCard } from "../web/print.js";
import { gem } from "../web/gem.js";
import { glass } from "../web/glass.js";
import { labels, decode, rng } from "../src/code.mjs";
import { compose, beat, pickup, loopSeconds, rate } from "../src/music.mjs";
import { toChimes } from "../src/chimes.mjs";

const W = 1080,
  H = 1350,
  tau = 2 * Math.PI;
const ink = "#fffafd",
  muted = "#d3c8d8",
  pink = "#ff54a0",
  lime = "#dbff7e",
  blue = "#69e2ff",
  violet = "#bd99ff",
  paper = "#0a080e";
const pitch = [pink, blue, lime];
const num = (i) => String(i + 1).padStart(2, "0");
const canvas = (w, h) => {
  const v = document.createElement("canvas");
  v.width = w;
  v.height = h;
  return v;
};
const image = async (src) => {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
};
const limit = (t) => Math.max(0, Math.min(1, t)),
  ease = (t) => limit(t) ** 2 * (3 - 2 * limit(t)),
  rise = (t) => 1 - (1 - limit(t)) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;
const seq = (w) => w.map((i) => labels[i]).join("");
const surface = canvas(W, H),
  ctx = surface.getContext("2d", { alpha: false });
const pin = canvas(560, 560);
let card, read, photo, lang, album, art, logo, mode, raw, foil, backdrop, pieces;
const tr = (en, pt) => (lang === "pt" ? pt : en);
const random = rng(24601);
const points = Array.from({ length: 165 }, () => [random() * W, random() * H, random(), random()]);
function txt(
  s,
  x,
  y,
  size,
  color = ink,
  weight = 650,
  align = "center",
  max = 960,
  mono = false,
  spacing = mono ? 0.75 : -0.043 * size,
  c = ctx,
) {
  c.font = weight + " " + size + "px " + (mono ? "Plex" : "Tight");
  c.textAlign = align;
  c.textBaseline = "middle";
  c.letterSpacing = spacing + "px";
  c.fillStyle = color;
  const w = c.measureText(s).width;
  if (w > max) c.font = weight + " " + ((size * max) / w).toFixed(1) + "px " + (mono ? "Plex" : "Tight");
  c.fillText(s, x, y, max);
}
const mono = (s, x, y, size = 24, color = muted, align = "center", max = 955) =>
  txt(s, x, y, size, color, 500, align, max, true);
const line = (x, y, x2, y2, col, w = 1.5, c = ctx) => {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
};
function box(x, y, w, h, r, fill, edge, size = 1.5, c = ctx) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = size;
    c.stroke();
  }
}
function ring(x, y, r, fill, edge, w = 2, c = ctx) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = w;
    c.stroke();
  }
}
function glow(x, y, r, col, c = ctx) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function fade(v, draw) {
  if (v <= 0) return;
  ctx.save();
  ctx.globalAlpha *= limit(v);
  draw();
  ctx.restore();
}
function brand() {
  ctx.save();
  ctx.translate(58, 77);
  ctx.fillStyle = pink;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(27, 19);
    ctx.lineTo(14, 19);
    ctx.lineTo(0, 0);
    ctx.lineTo(14, -19);
    ctx.lineTo(27, -19);
    ctx.lineTo(13, 0);
    ctx.fill();
    ctx.translate(24, 0);
  }
  txt("Double Take", 16, 1, 40, ink, 735, "left", 300);
  ctx.restore();
}
function shell() {
  const out = canvas(824, 824),
    c = out.getContext("2d");
  c.translate(412, 412);
  const chroma = c.createConicGradient(0.31, 0, 0);
  for (const [v, col] of [
    [0, "#261c38"],
    [0.12, "#0b0911"],
    [0.185, "#603688"],
    [0.21, "#d397fc"],
    [0.226, "#426a86"],
    [0.264, "#220c27"],
    [0.39, "#0c0914"],
    [0.444, "#ec9bc9"],
    [0.472, "#481732"],
    [0.51, "#1b1422"],
    [0.56, "#090810"],
    [0.676, "#51365f"],
    [0.691, "#afc9ec"],
    [0.704, "#6d5172"],
    [0.736, "#362b4e"],
    [0.83, "#0c0c15"],
    [0.916, "#250f22"],
    [0.938, "#be506a"],
    [0.96, "#ffcbc4"],
    [1, "#261c38"],
  ])
    chroma.addColorStop(v, col);
  ring(0, 0, 406, "#07070d", "#ac7f96", 2, c);
  ring(0, 0, 402, chroma, "#000", 3, c);
  const rnd = rng(906);
  for (let r = 395; r > 177; r -= 2.18) {
    ring(0, 0, r, null, "rgba(9,6,17," + (0.32 + 0.36 * rnd()) + ")", 1.57, c);
    if (Math.abs(r % 52) < 2.3) {
      ring(0, 0, r, null, "#0c0614af", 7, c);
      ring(0, 0, r + 2.5, null, "#ffffff59", 1, c);
    }
  }
  ring(0, 0, 203, "#0d0812", "#f7bce65f", 2.4, c);
  ring(0, 0, 195, "#301023", "#020206", 6, c);
  ring(0, 0, 194, null, "#ff3991", 2, c);
  glow(50, 110, 198, "#fe006a77", c);
  return out;
}
function circleLetters(t, x, y, r, size, part, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + part * Math.PI - (t.length * 0.5 * size) / r);
  for (const letter of t) {
    ctx.rotate(size / r);
    mono(letter, 0, -r, size, "#ffe6f4");
  }
  ctx.restore();
}
function physical(x, y, diam, t, word, hero = true, id = 1) {
  const scale = diam / 818;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  glow(0, 0, 577, "#ff197343");
  ctx.save();
  ctx.rotate(0.14 * Math.sin(t * 1.32) + 0.06 * t);
  ctx.drawImage(foil, -412, -412);
  ctx.restore();
  if (hero) {
    circleLetters("D O U B L E   T A K E", 0, 0, 173, 17, 0, t * 0.28);
    circleLetters("O N E   W R O N G   N O T E", 0, 0, 173, 17, 1, t * 0.28);
  }
  for (let j = 0; j < 4; j++) {
    const track = raw[seq(word)];
    const active = Math.floor((t - pickup) / beat) % 4 === j;
    ctx.save();
    ctx.rotate((j * Math.PI) / 2);
    for (let i = 0; i < 55; i++) {
      const a = (((i + 0.96) / 56.9) * Math.PI) / 2;
      const k = Math.floor(rate * (pickup + beat * (j + i / 55)));
      let power = 0;
      for (let b = 0; b < 200; b++) power += track[k + b] ** 2;
      const dist = 431 + Math.min(39, Math.sqrt(power / 200) * 100) * (active ? 1.25 : 1);
      line(
        425 * Math.sin(a),
        -425 * Math.cos(a),
        dist * Math.sin(a),
        -dist * Math.cos(a),
        pitch[word[j]] + (active ? "ff" : "c8"),
        4,
      );
    }
    ctx.restore();
  }
  if (hero) {
    if (logo)
      logo(
        t,
        0.2 + 0.12 * Math.sin(t * 1.8),
        -0.35 + 0.42 * Math.sin(t * 1.47) + tau * ease((t - 2.75) / 1.5),
        -0.08 + 0.055 * Math.sin(t),
      );
    const h = 334 + 5 * Math.cos((t * 2 * Math.PI) / beat);
    ctx.drawImage(logo ? pin : art, -h / 2, -h / 2, h, h);
  } else ctx.drawImage(pieces[id], -151, -151, 302, 302);
  ctx.restore();
}
function environment(t, k, total) {
  ctx.drawImage(backdrop, 0, 0);
  for (const [x, y, r, s] of points) {
    const a = (0.35 + 0.16 * Math.cos(1.7 * t + s * 20)) * (0.11 + 0.89 * r);
    ctx.globalAlpha = a;
    const v = 0.8 + 2 * r;
    ctx.fillStyle = s < 0.62 ? "#ff9abb" : ink;
    ctx.fillRect(x + 8 * Math.sin(r * 4 + t * 0.52), (H + y - t * (1 + 4 * r)) % H, v, v);
  }
  ctx.globalAlpha = 1;
  brand();
  mono(
    mode === "poster"
      ? "JEV   /   TYPESAFE AI"
      : mode === "pocket"
        ? "JEV    •    TYPESAFE AI"
        : tr("THE HIDDEN TRACK", "FAIXA SECRETA"),
    1018,
    76,
    23,
    muted,
    "right",
    612,
  );
  const gap = 8,
    width = (962 - (total - 1) * gap) / total;
  for (let i = 0; i < total; i++) {
    const x = 59 + (gap + width) * i;
    const p = limit(t / loopSeconds - i);
    box(x, 130, width, 4, 2, "#ffffff2d");
    if (p > 0) box(x, 130, width * p, 4, 2, i < k ? "#bd4277" : pink);
  }
}
function headline(a, b, t, size = 100) {
  const pop = rise((t + 0.11) / 0.43);
  ctx.save();
  ctx.translate(0, (1 - pop) * 30);
  txt(a, 540, 217, size, ink, 670, "center", 973);
  txt(b, 540, 318, size, pink, 670, "center", 970);
  ctx.restore();
}
function sub(text, y = 1053, size = 38, color = muted) {
  txt(text, 540, y, size, color, 480, "center", 952, false, -0.015 * size);
}
function notesAt(w, x, y, d, g, at = -1, note = -1) {
  w.forEach((v, i) => {
    let X = x + (i - 1.5) * (d + g),
      active = i === at,
      bad = note === i,
      col = bad ? "#ff9c6a" : pitch[v];
    if (active) glow(X, y, d, col + "69");
    box(
      X - d / 2,
      y - d / 2 + (active ? 3 : 0),
      d,
      d,
      0.185 * d,
      active ? col : "#1c1421",
      col + (active ? "ff" : "83"),
      2.4,
    );
    txt(labels[v], X, y + 0.035 * d, 0.58 * d, active ? "#170510" : col, 675);
  });
}
function footer(word, t, index) {
  const step = (t - pickup) / beat;
  const which = step < 0 || step >= 8 || step % 1 > 0.9 ? -1 : Math.floor(step) % 4;
  box(58, 1125, 964, 155, 34, "#19141eef", "#fff2", 1.7);
  const label = tr("NOW PLAYING", "TOCANDO"),
    short = mode === "pocket";
  if (!short) {
    mono(label, 104, 1170, 22, muted, "left");
    txt(num(index), 101, 1233, 61, ink, 650, "left", 104);
    mono("/ 09", 208, 1244, 25, muted, "left");
  } else {
    mono(index === 2 ? tr("MY EDIT", "EDIÇÃO") : tr("JEV PICK", "ORIGINAL"), 105, 1171, 22, muted, "left");
    txt(seq(word), 102, 1232, 59, ink, 690, "left", 196);
  }
  line(318, 1155, 318, 1250, "#fff2", 2);
  for (let j = 0; j < 16; j++) {
    const h =
      10 + Math.abs(Math.sin(5.77 * j + 1.7 * Math.sin(6 * t)) * 45) * (step >= 0 && step < 8 ? 1 : 0.3);
    box(350 + 6.9 * j, 1203 - h / 2, 3.7, h, 1.85, j <= Math.floor(step * 2) ? pink : "#b89fcb");
  }
  notesAt(word, 743, 1200, 103, 21, which);
}
function photoRect(x, y, w, h, r = 24) {
  ctx.save();
  box(x, y, w, h, r, "#030207");
  ctx.clip();
  ctx.drawImage(photo, x, y, w, h);
  ctx.restore();
  box(x, y, w, h, r, null, "#ffffff38");
}
function candidates(t) {
  const y = 428,
    w = 930,
    h = (w * photo.height) / photo.width,
    left = (W - w) / 2;
  photoRect(left, y, w, h);
  const p = ease((t - 0.72) / 0.8);
  ctx.save();
  box(left, y, w, h, 25);
  ctx.clip();
  ctx.fillStyle = "rgba(6,3,14," + 0.78 * p + ")";
  ctx.fillRect(left, y, w, h);
  const X = left + w * ease(t / 1.28);
  line(X, y, X, y + h, "#f88abb99", 4);
  ctx.restore();
  read.candidates.forEach((b, i) => {
    const actualX = left + ((b.x + b.w / 2) / photo.width) * w,
      actualY = y + ((b.y + b.h / 2) / photo.height) * h;
    const r = rise((t - 0.6 - i * 0.062) / 1.22);
    if (t < 0.6 + i * 0.062) return;
    const x = lerp(actualX, 540 + ((i % 3) - 1) * 236, r),
      v = lerp(actualY, y + h / 2 + (Math.floor(i / 3) - 1) * 165, r);
    const side = lerp(32, 147, r),
      highlight = i === 0 && t > 2.8;
    box(
      x - side * 0.7,
      v - side / 2,
      side * 1.4,
      side,
      side * 0.18,
      "#100b15",
      highlight ? "#ff9276" : "#ffffff35",
      2,
    );
    ctx.drawImage(pieces[i], x - side * 0.39, v - side * 0.39, side * 0.78, side * 0.78);
    if (r > 0.85) mono(num(i), x - side * 0.54, v - side * 0.32, 19, highlight ? "#ff9375" : muted);
    if (highlight) {
      const k = rise((t - 2.8) / 0.26);
      line(x + 42, v - 37, x + 42 + k * 30, v - 37 + k * 30, "#ff9375", 5);
      line(x + 72, v - 37, x + 72 - k * 30, v - 37 + k * 30, "#ff9375", 5);
    }
  });
}
function clueCard(round, u, cx, cy, tilt) {
  const deck = read.deck.rounds;
  const answer = read.reading.rows[round];
  const live = u >= round;
  const reveal = rise((u - round) * 3.7);
  ctx.save();
  ctx.translate(cx, cy + 11 * (1 - reveal));
  ctx.rotate(tilt);
  ctx.scale(0.97 + 0.03 * reveal, 0.97 + 0.03 * reveal);
  box(-208, -142, 416, 285, 25, "#17111ded", live ? "#ff68aa9e" : "#fff2", 2);
  mono(num(round), -171, -99, 24, muted, "left");
  for (let j = 0; j < 3; j++) {
    const y = -82 + j * 84,
      chosen = live && j === answer;
    if (chosen) box(-130, y - 39, 312, 78, 13, "#df2e782f", pink, 2.5);
    mono(labels[j], -102, y, 25, chosen ? ink : "#b2a6b4");
    for (let m = 0; m < 3; m++) {
      const id = deck[round][j][m],
        x = -34 + m * 82;
      const glowOn = chosen && id === read.result.id;
      if (glowOn) glow(x, y, 48, "#ff1c80a5");
      const d = glowOn ? 68 : 59;
      const prior = ctx.globalAlpha;
      ctx.globalAlpha *= live && !chosen ? 0.42 : 1;
      ctx.drawImage(pieces[id], x - d / 2, y - d / 2, d, d);
      ctx.globalAlpha = prior;
    }
  }
  ctx.restore();
}
function questions(t) {
  const u = (t - 0.18) / 0.84;
  for (let i = 0; i < 4; i++)
    clueCard(i, u, i % 2 ? 764 : 316, 536 + 306 * Math.floor(i / 2), 0.014 * Math.sin(i * 2 + t));
}
function altered(t, w) {
  const match = decode(read.deck.rounds, w);
  const { id, word, corrected } = match;
  const key = corrected ?? 2;
  const p = ease((t - 1.35) / 0.4),
    show = ease((t - 1.98) / 0.4);
  const changed = t > 1.59;
  const chosen = changed ? w : word;
  for (let i = 0; i < 4; i++) {
    const x = 540 + (i - 1.5) * 224,
      active = changed && i === key,
      letter = chosen[i];
    const y = 684 + (active ? 10 * Math.sin(p * Math.PI) : 0);
    box(x - 102, y - 235, 204, 475, 30, "#150f1c", active ? "#ff936f" : "#ffffff26", 2);
    mono(num(i), x, y - 193, 22, muted);
    const dist = active ? 1 - Math.sin(p * Math.PI) * 0.36 : 1;
    txt(labels[letter], x, y - 108, 97 * dist, pitch[letter], 700);
    line(x - 73, y - 45, x + 73, y - 45, "#ffffff30", 2);
    const row = read.deck.rounds[i][letter];
    row.forEach((candidate, j) => {
      const v = y + 8 + j * 88;
      const correct = candidate === id;
      if (correct)
        fade(show, () => {
          box(x - 76, v - 40, 152, 80, 16, "#dcff8117", lime, 2.6);
        });
      fade(correct ? 1 : 1 - 0.54 * show, () => ctx.drawImage(pieces[candidate], x - 36, v - 36, 72, 72));
    });
    if (active) {
      box(x - 65, y + 215, 130, 58, 29, "#ffac7f");
      mono(labels[word[i]] + " → " + labels[letter], x, y + 245, 26, paper);
    }
  }
}

function shuffle(t) {
  const chimes = toChimes(read.seed),
    p = ((t - pickup) / beat) * 2;

  box(76, 462, 928, 467, 44, "#191320", "#735780", 2);
  mono(tr("THE SHUFFLE", "EMBARALHAMENTO"), 540, 532, 25, violet);
  const value = parseInt(chimes.slice(0, Math.max(1, Math.ceil(p))).join(""), 6);
  const n = p >= 15.4 ? read.seed : Math.floor(value / 256);
  txt(String(n).padStart(10, "0"), 540, 608, 68, ink, 500, "center", 854, true, 6);
  line(142, 690, 938, 690, "#ffffff21");
  for (let i = 0; i < 16; i++) {
    const x = 164 + i * 50,
      h = 36 + chimes[i] * 22,
      y = 866 - h;
    const f = rise((p - i) * 2);
    const active = Math.floor(p) === i;
    if (active) glow(x, y + 30, 101, "#b26bff9b");
    box(x - 15, y, 30, h, 15, "#322439", violet + "77", 1);
    if (f > 0) box(x - 15, 866 - h * f, 30, h * f, 15, active ? ink : violet);
    ring(x, 888, 3.4, active ? ink : "#e8c4ff55");
  }
}
function receiver(t, w, short = false) {
  const height = 335,
    width = 827,
    x = (W - width) / 2;
  const y = 411;
  const p = ease((t - 0.2) / 1.5);

  const boundaries = raw[seq(w)];
  box(x, y, width, height, 38, "#140e1a", "#ffd8ff33", 2);
  mono(tr("AUDIO IN", "ENTRADA DE ÁUDIO"), 540, y + 54, 24, muted);
  for (let j = 0; j < 158; j++) {
    const X = 159 + j * 4.86;
    const at = Math.max(0, Math.floor((j / 158) * boundaries.length));
    let sum = 0;
    for (let k = 0; k < 113; k++) sum += boundaries[at + k] * boundaries[at + k];
    const d = Math.min(70, 6 + Math.sqrt(sum / 113) * 228);
    const v = 3 * Math.sin(t * 2.6 + j * 0.32);
    const a = j / 158 < p;
    box(X, y + 175 - d - v, 3, 2 * (d + v), 1.5, a ? pitch[w[Math.floor(j / 39.5)]] : "#7b6688");
  }
  if (short) mono("PCM   /   WAV   +   JPG", 540, y + 278, 25, ink);
  else {
    for (const [axis, name, part] of [
      [0, tr("BASS", "BAIXO"), read.reading.rows],
      [1, tr("LEAD", "MELODIA"), w],
    ]) {
      const x = 358 + axis * 356;
      mono(name, x - 92, y + 278, 23, muted);
      for (let n = 0; n < 4; n++) {
        const a = part[n],
          X = x + 12 + n * 38;
        mono(labels[a], X, y + 277, 38, t > 0.56 + n * 0.31 ? pitch[a] : muted);
        if (t > 2.15 && a !== read.reading.rows[n]) line(X - 14, y + 302, X + 14, y + 302, lime, 3);
      }
    }
  }
  line(540, y + height, 540, 788, "#c784be6b", 3);
  fade(0.33 + 0.67 * p, () => {
    const items = short ? 4 : 9;
    for (let k = 0; k < items; k++) {
      const X = 540 + (k - (items - 1) / 2) * (short ? 132 : 93);
      const q = rise((t - 0.58 - 0.075 * k) / 0.64);
      const d = short ? 112 : 82;
      const Y = 875 + (1 - q) * 31;
      if (short) {
        const j = t < 2.86 ? w[k] : read.result.word[k];
        const tilt = 1 - (k === 2 ? 0.28 * Math.sin(Math.PI * ease((t - 2.61) / 0.5)) : 0);
        box(X - d / 2, Y - d / 2, d, d, 20, "#25182b", k === 2 && t > 2.86 ? lime : pitch[j], 3);
        txt(labels[j], X, Y + 2, 74 * tilt, pitch[j]);
      } else {
        const focus = t > 2.35 && k === decode(read.deck.rounds, w).id;
        if (focus) glow(X, Y, 99, "#d6ff8959");
        box(X - d / 2, Y - d / 2, d, d, 17, "#1d1622", focus ? lime : "#fff2", focus ? 3 : 1);
        fade(q, () => ctx.drawImage(pieces[k], X - 33, Y - 33, 66, 66));
      }
    }
  });
  if (short && t > 2.9)
    fade(rise((t - 2.9) / 0.3), () => mono(tr("BEAT 3 REPAIRED", "NOTA 3 CORRIGIDA"), 540, 981, 25, lime));
}
function miss(t) {
  const u = read.result.word.slice();
  const first = u.slice();
  first[2] = (first[2] + 1) % 3;
  const next = first.slice();
  next[0] = (next[0] + 2) % 3;
  const word = t < 1.09 ? first : next;
  const candidate = decode(read.deck.rounds, word).id;
  const bad = seq(word) === seq(next);
  const edge = bad ? "#ffa57d" : lime;
  const k = bad ? rise((t - 1.09) / 0.4) : 1;
  const size = 268 * (0.55 + 0.45 * k);
  const id = bad ? candidate : read.result.id;
  glow(540, 598, 253, bad ? "#ec551a5c" : "#ff145682");
  ctx.drawImage(pieces[id], 540 - size / 2, 580 - size / 2, size, size);
  notesAt(word, 540, 823, 108, 22, -1, bad ? 0 : 2);
  mono(
    bad
      ? tr("REJECTED • WRONG POSITION", "RECUSADO • OUTRA POSIÇÃO")
      : tr("ONE CHANGE • SAME SYMBOL", "UMA TROCA • MESMO SÍMBOLO"),
    540,
    963,
    29,
    edge,
  );
}
function zoom(t) {
  const a = read.location;
  const left = 64,
    top = 430,
    w = 952,
    h = (w * photo.height) / photo.width,
    x = left + ((a.x + a.w / 2) * w) / photo.width,
    y = top + ((a.y + a.h / 2) * h) / photo.height;
  photoRect(left, top, w, h);
  const p = ease(t / 0.75);
  box(left, top, w, h, 24, "rgba(7,4,15," + 0.28 * p + ")");
  ctx.save();
  box(left, top, w, h, 24);
  ctx.clip();
  const x0 = lerp(250, x, p),
    y0 = lerp(630, y, p);
  line(left, y0, left + w, y0, "#dfff7e8c", 2);
  line(x0, top, x0, top + h, "#dfff7e8c", 2);
  const r = lerp(161, 40, p);
  ring(x0, y0, r, null, "#0b090b", 9);
  ring(x0, y0, r, null, lime, 4.5);
  ctx.restore();
  const q = rise((t - 0.56) / 0.65);
  fade(q, () => {
    const X = 334,
      Y = 687,
      radius = 209 * (0.8 + 0.2 * q);
    line(X, Y, x - 39, y, lime, 3);
    ring(X, Y, radius, "#030306", "#090411", 15);
    ctx.save();
    ctx.clip();
    const size = 163 + 25 * ease((t - 0.69) / 2.42);
    ctx.drawImage(
      photo,
      a.x + a.w / 2 - 16,
      a.y + a.h / 2 - 16,
      32,
      32,
      X - size,
      Y - size,
      size * 2,
      size * 2,
    );
    ctx.restore();
    ring(X, Y, radius, null, lime, 4);
    box(204, 864, 260, 59, 29, lime);
    mono("(" + a.x + ", " + a.y + ")", 334, 894, 28, "#120b16");
  });
}
function story(k, t, w) {
  const tiny = mode === "pocket";
  switch (k) {
    case 0: {
      headline(
        tr(tiny ? "Jev’s answer" : "I hid a logo", tiny ? "A resposta do Jev" : "Escondi um logo"),
        tr(tiny ? "became a song." : "in this song.", tiny ? "virou música." : "nesta música."),
        t,
        101,
      );
      physical(540, 685, 536 + 13 * Math.sin(t * 1.6), t, w);
      sub(
        tiny
          ? tr("1,430 shapes. One TypeSafe logo.", "1.430 formas. Um logo da TypeSafe.")
          : tr(
              "One of nine tracks hides the TypeSafe logo.",
              "Uma das nove faixas esconde o logo da TypeSafe.",
            ),
        1050,
        42,
      );
      break;
    }
    case 1: {
      headline(tr("1,430 shapes.", "1.430 formas."), tr("Nine finalists.", "Nove finalistas."), t);
      candidates(t);
      sub(
        t < 2.65
          ? tr("My code kept the rarest silhouettes.", "O código separou as formas mais raras.")
          : tr("The rarest one was a decoy.", "A mais rara era uma pista falsa."),
        1050,
        40,
      );
      break;
    }
    case 2: {
      headline(tr("One Jev request.", "Uma chamada ao Jev."), tr("Four choices.", "Quatro escolhas."), t, 94);
      questions(t);
      sub(
        tiny
          ? tr("Jev chose A A B A. All four correct.", "O Jev escolheu A A B A. Acertou as quatro.")
          : tr("I put Jev’s A A B A on bass.", "O baixo toca o A A B A do Jev."),
        1055,
        43,
        lime,
      );
      break;
    }
    case 3: {
      headline(tr("I changed a note", "Troquei uma nota"), tr("on each track.", "em cada faixa."), t, 92);
      altered(t, w);
      sub(
        tr("The lead can miss one note and still match.", "A melodia pode errar uma nota e ainda bater."),
        1055,
        40,
      );
      break;
    }
    case 4: {
      headline(tr("16 high notes.", "16 notas agudas."), tr("One shuffle.", "Uma sequência."), t, 96);
      shuffle(t);
      sub(tr("The bells rebuild the shuffled rows.", "Os sinos refazem as fileiras do jogo."), 1053, 41);
      break;
    }
    case 5: {
      headline(tr("Change two?", "Trocar duas?"), tr("Wrong symbol.", "Outro símbolo."), t, 100);
      miss(t);
      sub(tr("Jev’s saved box catches the swap.", "A posição salva pelo Jev revela a troca."), 1053, 40);
      break;
    }
    case 6: {
      headline(tr("Two voices.", "Duas vozes."), tr("One location.", "Um lugar."), t, 96);
      receiver(t, w);
      sub(
        tr("Bass and melody point to the same crop.", "Baixo e melodia apontam o mesmo recorte."),
        1050,
        39,
      );
      break;
    }
    case 7: {
      headline(tr("Found in", "Encontrado em"), tr("21 × 30 pixels.", "21 × 30 pixels."), t, 100);
      zoom(t);
      sub(tr("Jev’s box and the pixels agree.", "A posição do Jev e os pixels conferem."), 1051, 39);
      break;
    }
    case 10: {
      headline(tr("I changed", "Eu troquei"), tr("the third note.", "a terceira nota."), t, 100);
      receiver(t, w, true);
      sub(tr("Three rows still share the logo.", "Três fileiras ainda têm o logo."), 1051, 39);
      break;
    }
  }
}
window.vinylSetup = async (data) => {
  read = data.report;
  mode = data.mode;
  album = data.words;
  lang = data.lang;
  await Promise.all([document.fonts.load("650 92px Tight"), document.fonts.load("500 27px Plex")]);
  if (mode === "full")
    card = printCard(surface, {
      tracks: album,
      seed: read.seed,
      target: read.reading.rows,
      pt: lang === "pt",
    });
  photo = await image(data.puzzle);
  art = await image(data.fallback);
  const icons = glass(photo, read.candidates);
  pieces = await Promise.all(icons.map((p) => image(p.url)));
  logo = gem(pin, data.model, true);
  foil = shell();
  backdrop = canvas(W, H);
  const c = backdrop.getContext("2d");
  c.fillStyle = paper;
  c.fillRect(0, 0, W, H);
  glow(582, 733, 705, "#610f406a", c);
  glow(965, 777, 625, "#36195336", c);
  raw = Object.fromEntries(
    album.map((w) => [seq(w), compose(w, read.seed, "full", mode === "full" ? read.reading.rows : null)]),
  );
  return Boolean(logo);
};
window.vinylFrame = (time, poster = false) => {
  const total = album.length,
    k = Math.min(total - 1, Math.floor(time / loopSeconds));
  const t = time - k * loopSeconds;
  ctx.save();
  if (poster || (mode === "full" && k === 8)) {
    card(Math.max(0, Math.min(0.9999, (t - pickup) / (8 * beat))), !poster);
  } else {
    environment(time, k, total);
    const scene = mode === "pocket" ? [0, 2, 10, 7][k] : k;
    const leave = k === total - 1 ? 0 : ease((t - 4.06) / 0.26);
    const enter = k === 0 ? 1 : rise((t + 0.022) / 0.26);
    ctx.save();
    ctx.translate(0, 24 * (1 - enter) - 28 * leave);
    ctx.globalAlpha = enter * (1 - leave * 0.95);
    story(scene, t, album[k]);
    ctx.restore();
    if (scene !== 8) footer(album[k], t, k);
  }
  ctx.restore();
  return surface.toDataURL(poster ? "image/png" : "image/jpeg", 0.97).split(",")[1];
};
