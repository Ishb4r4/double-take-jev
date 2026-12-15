import { printCard } from "./print.js";
import { bassXY, xy, ink } from "../src/print.mjs";
import { notches, bandX, bandY } from "../src/guest.mjs";
import { recap } from "../src/stage.mjs";
import { labels } from "../src/code.mjs";
import { two } from "./record.js";

export function passCard(s, words, grades, mode, slug, title, perfect) {
  const { report, tr } = s;
  const { points, hits } = recap(grades);
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1350;
  const draw = printCard(c, {
    tracks: words,
    seed: report.seed,
    target: report.result.word,
    pt: tr(true, false),
    live: s.live,
  });
  const g = c.getContext("2d");
  const paint = (t, x, y, px, color, max, mono = false, align = "left") => {
    g.font = (mono ? "500 " : "715 ") + px + "px " + (mono ? "Plex" : "Tight");
    g.letterSpacing = (mono ? 0.25 : -px * 0.045) + "px";
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = "middle";
    g.fillText(t, x, y, max);
  };
  const box = (x, y, w, h, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  const white = "#fff8fe",
    pink = ink[0],
    bright = ink[2];
  const b = new Image();
  const alt =
    title +
    " " +
    tr("Ordem dos discos e notas", "Track order and notes") +
    " · " +
    words
      .map(
        (w, i) =>
          two(i) +
          " " +
          w.map((n) => labels[n]).join("") +
          " " +
          (grades[i]
            ? grades[i] === 2
              ? tr("perfeito", "perfect")
              : tr("acerto", "good")
            : tr("erro", "miss")),
      )
      .join(", ") +
    ".";
  c.setAttribute("aria-label", alt);
  c.setAttribute("role", "img");
  function stamp() {
    draw();
    const tint = g.createLinearGradient(0, 230, 960, 0);
    tint.addColorStop(0, "#130b19");
    tint.addColorStop(0.8, "#410b2c");
    tint.addColorStop(1, "#240e2b");
    g.fillStyle = tint;
    g.fillRect(0, 0, 1080, 389);
    g.save();
    g.translate(66, 63);
    g.fillStyle = pink;
    for (let j = 0; j < 2; j++) {
      g.beginPath();
      g.moveTo(29, 21);
      g.lineTo(14, 21);
      g.lineTo(0, 0);
      g.lineTo(14, -21);
      g.lineTo(29, -21);
      g.lineTo(15, 0);
      g.fill();
      g.translate(25, 0);
    }
    g.restore();
    paint("Double Take", 138, 63, 44, white, 287);
    paint(tr("PASSE", "PASS"), 448, 63, 28, pink, 124, true);
    paint(hits + "/9", 57, 181, 164, white, 305);
    paint(points + " pts", 388, 175, 85, bright, 334);
    paint(
      mode === "calm" ? tr("SEM PRESSA", "UNTIMED") : tr("AO VIVO", "LIVE"),
      395,
      240,
      28,
      white,
      325,
      true,
    );
    paint(
      perfect
        ? tr("Você consegue empatar?", "Can you match my score?")
        : tr("Você consegue me superar?", "Can you beat my score?"),
      65,
      288,
      46,
      pink,
      625,
    );
    if (b.naturalWidth) {
      const holder = document.createElement("canvas");
      holder.width = holder.height = 416;
      const art = holder.getContext("2d");
      art.drawImage(b, 0, 0, 416, 416);
      const gradient = art.createRadialGradient(208, 208, 156, 208, 208, 209);
      gradient.addColorStop(0, "black");
      gradient.addColorStop(1, "#0000");
      art.fillStyle = gradient;
      art.globalCompositeOperation = "destination-in";
      art.fillRect(0, 0, 416, 416);
      g.drawImage(holder, 684, -12, 404, 404);
    }
    paint(tr("BASE", "BASS"), 68, bandY, 23, "#dfd6e8", 91, true);
    report.result.word.forEach((n, i) => paint(labels[n], ...bassXY(i), 51, ink[n], 55, false, "center"));
    notches(slug, mode).forEach((v, i) => box(bandX(i) - 15, bandY - 21, 30, 42, 7, ink[v]));
    grades.forEach((grade, i) => {
      const [x, Y] = xy(i),
        y = Y - 35;
      paint(two(i), x - 127, y - 40, 30, white, 51, true);
      g.beginPath();
      g.arc(x, y, 38, 0, Math.PI * 2);
      g.fillStyle = ink[grade];
      g.fill();
      g.save();
      g.translate(x, y);
      g.strokeStyle = "#130d1d";
      g.lineWidth = 7;
      g.lineJoin = "round";
      g.lineCap = "round";
      g.beginPath();
      if (grade === 2) {
        for (let j = 0; j < 10; j++) {
          const r = j % 2 ? 11 : 24,
            a = (j * Math.PI) / 5;
          g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
        }
        g.closePath();
        g.fillStyle = g.strokeStyle;
        g.fill();
      } else if (grade === 1) {
        g.moveTo(-18, 0);
        g.lineTo(-5, 13);
        g.lineTo(18, -13);
        g.stroke();
      } else {
        g.moveTo(-13, -13);
        g.lineTo(13, 13);
        g.moveTo(-13, 13);
        g.lineTo(13, -13);
        g.stroke();
      }
      g.restore();
    });
    g.fillStyle = "#0b0810";
    g.fillRect(0, 1234, 1080, 116);
    paint(
      tr("Abra esta imagem no Remix para jogar.", "Open this image in Remix to play."),
      540,
      1283,
      48,
      white,
      954,
      false,
      "center",
    );
  }
  b.onload = () => {
    if (c.isConnected) stamp();
  };
  b.src = s.packet.coach;
  stamp();
  document.fonts.ready.then(() => {
    if (c.isConnected) stamp();
  });
  return c;
}
