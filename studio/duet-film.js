import {
  brand,
  print,
  rectangle,
  spark,
  orb,
  medal,
  paper,
  ballot,
  wash,
  hot,
  ice,
  cream,
  lime,
} from "../web/cut-card.js";
import { drawCutKeys, cutInk, keyX } from "../src/print-cut.mjs";
import { filmMix } from "../src/film.mjs";
import { beat, pickup, loopSeconds, rate } from "../src/music.mjs";
import { deal, rng } from "../src/code.mjs";

const tau = Math.PI * 2,
  C = 540,
  Y = 526;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const approach = (x, s = 1) => 1 - Math.exp(-7 * clamp(x)) * Math.cos(8 * s * clamp(x));
const lerp = (a, b, t) => a + (b - a) * t;
const c = document.createElement("canvas");
c.width = 1080;
c.height = 1350;
const g = c.getContext("2d", { alpha: false });
let pt, biti, photo, target, views, count, shortlist, waves, still;
const tr = (a, b) => (pt ? a : b);
const picture = async (src) => {
  const m = new Image();
  m.src = src;
  await m.decode();
  return m;
};
// Key lights follow sample-accurate beat boundaries on the 25 fps clock.
const countBeats = (t) => (Math.round(t * 25) - Math.round(pickup * 25)) / Math.round(beat * 25);
const pulse = (t) => Math.pow(1 - ((countBeats(t) + 8) % 1), 4);
const alpha = (v, fn) => {
  g.save();
  g.globalAlpha *= clamp(v);
  if (g.globalAlpha > 0) fn();
  g.restore();
};
window.duetSetup = async (o) => {
  ({ pt, views, count, shortlist } = o);
  [biti, photo, target] = await Promise.all([o.coach, o.puzzle, o.intro].map(picture));
  for (const name of ["730 100px Tight", "500 48px Plex"])
    if (!(await document.fonts.load(name)).length) throw Error("Film needs its embedded type");
  waves = filmMix(views[0].word, views[0].seed).map((pcm) => {
    const n = 100;
    return Array.from({ length: n }, (_, i) => {
      const x = pcm.subarray(Math.floor((i * pcm.length) / n), Math.floor(((i + 1) * pcm.length) / n));
      return Math.sqrt(x.reduce((n, p) => n + p * p, 0) / x.length);
    });
  });
  still = document.createElement("canvas");
  still.width = 1080;
  still.height = 1350;
  ballot(still.getContext("2d"), { ...views[3], photo, biti, pt, live: true });
};

function rule(x1, y1, x2, y2, color, width = 3) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function progress(t) {
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 243,
      y = 13;
    rectangle(g, x, y, 231, 5, 3, "#fff1");
    const f = clamp((t - i * loopSeconds) / loopSeconds);
    if (f) rectangle(g, x, y, 231 * f, 5, 3, [hot, lime, "#ffc178", ice][i]);
  }
}
function keys(t, view, finale) {
  if (!finale) drawCutKeys(g, view.word);
  const q = countBeats(t);
  if (q < 0 || q >= 8) return;
  const i = Math.floor(q) % 4,
    x = keyX(i),
    y = 910;
  const note = view.word[i],
    color = note === null ? "#d5cfdf" : cutInk[note];
  const p = q % 1;
  g.save();
  g.globalAlpha = 1 - ease((p - 0.58) / 0.42);
  g.shadowColor = color;
  g.shadowBlur = 12;
  g.beginPath();
  g.roundRect(x - 99, y - 92, 198, 184, 36);
  g.lineWidth = 5;
  g.strokeStyle = color;
  g.stroke();
  g.shadowBlur = 0;
  const z = 16 * pulse(t);
  if (!finale || note !== null) {
    const size = 7 + z * 0.2;
    orb(g, x, 1014 + z * 0.14, size, color);
    if (note !== null) for (let k = -1; k <= 1; k += 2) spark(g, x + k * (22 + z), 1014, 5 + z * 0.26, color);
  }
  g.restore();
}
function wave(t, idx, hue) {
  const bars = waves[idx],
    phase = t / loopSeconds;
  for (const [i, rms] of bars.entries()) {
    const u = (i + 0.5) / bars.length;
    const step = clamp((phase - u) * 125 + 1);
    const height =
      Math.min(45, (rms < 0.00001 ? 1.1 : 5) + 155 * rms) * (1 + 0.23 * Math.exp(-Math.abs(phase - u) * 70));
    const x = 69 + 942 * u;
    rectangle(g, x - 3.4, 1159 - height, 6.8, 2 * height, 4, "#4d405b");
    if (step) alpha(step, () => rectangle(g, x - 3.4, 1159 - height, 6.8, 2 * height, 4, hue));
  }
  const x = 69 + 942 * phase;
  rule(x, 1102, x, 1217, cream, 3);
  orb(g, x, 1101, 7, cream);
}
function backdrop(t, idx) {
  paper(g, t);
  brand(g, pt, "JEV × TYPESAFE   /   0" + (idx + 1));
}
const crop = (x, y, w, h, fn) => {
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 46);
  g.clip();
  fn();
  g.restore();
};
const frame = { x: 70, y: 260, w: 940, h: 530 };
function board(t, dimmer) {
  const { x, y, w, h } = frame;
  g.shadowBlur = 30;
  g.shadowColor = "#7f064554";
  rectangle(g, x - 3, y - 3, w + 6, h + 6, 48, "#9e486e88");
  g.shadowBlur = 0;
  crop(x, y, w, h, () => {
    g.drawImage(photo, x, y, w, h);
    g.fillStyle = "rgba(6,3,22," + dimmer + ")";
    g.fillRect(x, y, w, h);
    const spot = x + w * clamp(t / 1.32);
    if (t > 0 && t < 1.32) {
      const glow = g.createLinearGradient(spot - 99, 0, spot, 0);
      glow.addColorStop(0, "#ff99cd00");
      glow.addColorStop(1, "#ff80ba63");
      g.fillStyle = glow;
      g.fillRect(spot - 99, y, 99, h);
      rule(spot, y, spot, y + h, cream, 3);
    }
  });
}
function label(t, idx, a, b, color) {
  print(g, a, 540, 1064, 54, cream, 956, "center", 640);
  wave(t, idx, color);
  print(g, b, 540, 1264, 53, color, 950, "center", 720);
}
function opening(t) {
  const u = ease((t - 1.47) / 0.74),
    k = pulse(t);
  backdrop(t, 0);
  print(
    g,
    t < 1.68 ? tr("Guarde este logo.", "Remember this logo.") : tr("Consegue ouvi-lo?", "Can you hear it?"),
    C,
    170,
    101,
    cream,
    950,
    "center",
    735,
  );
  board(t, 0.36 + u * 0.32);
  const n = ease((t - 1.42) / 0.8);
  alpha(1 - n, () => {
    const r = 185 + 7 * k;
    wash(g, C, Y, 318, "#ff409ecd");
    orb(g, C, Y, r + 12, "#1e092a");
    orb(g, C, Y, r + 18, hot, 5);
    orb(g, C, Y, r + 5, "#ffb7e1", 2);
    g.save();
    g.beginPath();
    g.arc(C, Y, r, 0, tau);
    g.clip();
    g.drawImage(target, C - r, Y - r, r * 2, r * 2);
    g.restore();
    for (let i = 0; i < 7; i++) {
      const z = t * 0.43 + (i * tau) / 7;
      spark(
        g,
        C + Math.sin(z) * 230,
        Y + Math.cos(z) * 218,
        10 + 9 * Math.cos(z + t) ** 2,
        i % 2 ? cream : ice,
      );
    }
  });
  const { x, y, w, h } = frame;
  for (let i = 0; i < 9; i++) {
    const spot = shortlist[i],
      out = ease((t - 1.42 - i * 0.035) / 0.54);
    if (out === 0) continue;
    const vx = x + (w * (spot.x + spot.w / 2)) / photo.naturalWidth,
      vy = y + (h * (spot.y + spot.h / 2)) / photo.naturalHeight;
    const destX = C + 258 * ((i % 3) - 1),
      destY = Y + 165 * (Math.floor(i / 3) - 1);
    const mx = lerp(vx, destX, out),
      my = lerp(vy, destY, out);
    const r = lerp(13, 76, out) + 2 * k;
    alpha(out, () => medal(g, photo, spot, null, mx, my, r, [hot, ice, lime][i % 3], t + i));
  }
  keys(t, views[0]);
  label(
    t,
    0,
    tr("1 chamada ao Jev · 4 escolhas", "1 Jev call · 4 row picks"),
    tr("1.430 símbolos → 9 finalistas", "1,430 shapes → 9 finalists").replace(
      /1[,.]430/,
      count.toLocaleString(pt ? "pt-BR" : "en-US"),
    ),
    hot,
  );
}

function box(v) {
  return {
    x: frame.x + (frame.w * (v.x + v.w / 2)) / photo.naturalWidth,
    y: frame.y + (frame.h * (v.y + v.h / 2)) / photo.naturalHeight,
  };
}
function link(x, y, z, tone, depth) {
  const r = 14 + depth * 16;
  const dx = z.x - x,
    dy = z.y - y,
    l = Math.hypot(dx, dy);
  const nx = dx / l,
    ny = dy / l;
  g.save();
  rule(x + r * nx, y + r * ny, z.x, z.y, "#16091f", 10);
  rule(x + r * nx, y + r * ny, z.x, z.y, tone, 5);
  g.shadowColor = tone;
  g.shadowBlur = 17;
  orb(g, x, y, r, "#09051d", 9);
  orb(g, x, y, r, tone, 5);
  g.restore();
}
function particles(t, x, y, hue) {
  const random = rng(824);
  for (let i = 0; i < 46; i++) {
    const a = random() * tau,
      f = random() * 1.6 + 1,
      d = t * 210 * f;
    const xo = x + Math.sin(a) * d,
      yo = y + Math.cos(a) * d + 85 * t * t;
    const color = [cream, hue, ice, lime][i % 4],
      v = clamp(1.22 - t * 0.92);
    if (d < 40) continue;
    alpha(v, () => {
      g.translate(xo, yo);
      g.rotate(a + t * f * 1.9);
      if (i % 3 === 0) spark(g, 0, 0, 13, color);
      else rectangle(g, -4, -10, 8, 20, 4, color);
    });
  }
}
function decision(t, idx) {
  const scene = views[idx],
    ok = scene.pass,
    spot = scene.suggested;
  const tone = ok ? lime : "#ffb36c",
    v = ease((t - 0.25) / 1.0);
  const end = ease((t - 1.77) / 0.26);
  const x = spot.x > photo.naturalWidth / 2 ? 323 : 757;
  const goal = box(spot),
    start = box(views[idx - 1].suggested);
  const cut1 = scene.word.findIndex((n) => n !== null),
    cut2 = scene.word.findLastIndex((n) => n !== null);
  const rounds = deal(scene.seed).rounds;
  const opts = rounds[cut1][scene.word[cut1]];
  const rem = rounds[cut2][scene.word[cut2]];
  const hit = opts.filter((id) => rem.includes(id));
  if (hit.length !== 1 || hit[0] !== spot.id) throw Error("Inconsistent read");
  backdrop(loopSeconds * idx + t, idx);
  print(
    g,
    ok ? tr("Corte dois tempos.", "Mute any two beats.") : tr("Troquei uma nota.", "I swapped one note."),
    C,
    170,
    105,
    cream,
    945,
    "center",
    725,
  );
  board(t, 0.57);
  const ix = lerp(start.x, goal.x, v),
    iy = lerp(start.y, goal.y, v);
  for (const [i, group] of [opts, rem].entries()) {
    const progress = 1 - ease((t - 1.35) / 0.5);
    const ink = [ice, hot][i];
    if (progress)
      for (const id of group) {
        const p = box(shortlist[id]);
        const amount = ease((t - i * 0.46) / 0.27);
        alpha(amount * progress, () => orb(g, p.x, p.y, 19 + 10 * i, ink, 5));
      }
  }
  alpha(ease((t - 0.71) / 0.52), () => {
    const view = { x, y: Y };
    link(ix, iy, view, tone, end);
    const r = 182 * approach((t - 0.71) / 1.35);
    if (r > 10) {
      wash(g, x, Y, r + 81, tone + "ad");
      medal(g, photo, spot, null, x, Y, r, tone, -t);
    }
  });
  if (end) {
    const s = ok ? tr("CONFIRMADO", "MATCH") : tr("RECUSADO", "VETOED");
    const h = Y + 139;
    alpha(end, () => {
      if (ok) particles(t - 1.77, x, Y, tone);
      g.translate(x, h);
      g.rotate((ok ? -0.05 : 0.08) * approach(t - 1.77));
      const a = approach((t - 1.77) * 1.86);
      g.scale(a, a);
      rectangle(g, -173, -40, 346, 80, 40, "#10071aff");
      rectangle(g, -168, -35, 336, 70, 36, tone);
      print(g, s, 0, 3, 43, "#0d0718", 289, "center", 800);
    });
  }
  keys(t, scene);
  label(
    t,
    idx,
    ok
      ? tr("Primeiro, só o WAV e a foto.", "First, just the WAV and photo.")
      : tr("Mesma foto. Outra posição.", "Same photo. New position."),
    end
      ? (ok
          ? tr("Referência confirma ", "Reference confirms ")
          : tr("Referência rejeita ", "Reference rejects ")) +
          "(" +
          spot.x +
          ", " +
          spot.y +
          ")"
      : ok
        ? tr("Sobra só um recorte.", "One crop left.")
        : tr("A primeira nota mudou.", "The first note changed."),
    tone,
  );
}
window.duetFrame = (seconds, poster) => {
  const n = Math.min(3, Math.floor((seconds + 1e-7) / loopSeconds)),
    t = seconds - n * loopSeconds;
  g.save();
  if (poster) g.drawImage(still, 0, 0);
  else {
    if (n === 0) opening(t);
    else if (n === 3) {
      ballot(g, { ...views[n], photo, biti, pt, live: true, film: true }, t);
      keys(t, views[n], true);
    } else decision(t, n);
    progress(seconds);
  }
  g.restore();
  return c.toDataURL(poster ? "image/png" : "image/jpeg", 0.98).split(",")[1];
};
