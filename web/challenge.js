// A single 4:5 picture that is playable in a feed. Render directly from the
// fixed video layout, so the film, image and decoder always agree.
import { labels } from "../src/code.mjs";

export function challengePoster(images, rounds, tr) {
  const poster = document.createElement("canvas");
  poster.width = 1600;
  poster.height = 2000;
  const c = poster.getContext("2d", { alpha: false });
  const pink = "#ff4c9a",
    ink = "#fcf9ff",
    soft = "#c9c1cf",
    lime = "#ddff86";
  const label = (text, x, y, size, fill = ink, weight = 600, align = "left", max = 1450, mono = false) => {
    c.font = weight + " " + size + "px " + (mono ? "Plex" : "Tight");
    c.letterSpacing = (mono ? size * 0.045 : -size * 0.038) + "px";
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = fill;
    c.fillText(text, x, y, max);
  };
  const mono = (text, x, y, size, color, align = "left") =>
    label(text, x, y, size, color, 500, align, 1450, true);
  function box(x, y, w, h, r, fill, stroke) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.lineWidth = 2;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  function aura(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "#14091800");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.fillStyle = "#0b090e";
  c.fillRect(0, 0, 1600, 2000);
  aura(1350, 152, 857, "#6b0d42a1");
  aura(0, 1810, 720, "#480d3f92");
  c.save();
  c.translate(74, 59);
  c.fillStyle = pink;
  c.fill(new Path2D("M0 0h15l18 23-18 23H0l18-23ZM29 0h15l18 23-18 23H29l18-23Z"));
  c.restore();
  label("Double Take", 152, 83, 54, ink, 720);
  mono(tr("DESAFIO JEV   /   TYPESAFE AI", "JEV CHALLENGE   /   TYPESAFE AI"), 1528, 84, 28, soft, "right");
  const title = tr("Minta uma vez.", "Lie to me. Once.");
  label(title, 65, 219, 144, pink, 690, "left", 1410);
  label(
    tr(
      "Escolha um símbolo. Em cada rodada, anote a letra da linha dele.",
      "Pick one symbol. Write down its row letter in each round.",
    ),
    74,
    335,
    53,
    ink,
    530,
  );
  label(
    tr(
      "Em uma das quatro rodadas, escolha uma linha errada.",
      "In exactly one round, give the wrong letter on purpose.",
    ),
    74,
    398,
    50,
    soft,
    490,
  );
  const w = 710,
    h = 620;
  rounds.forEach((rows, k) => {
    const x = 72 + 746 * (k % 2),
      y = 479 + 654 * Math.floor(k / 2);
    box(x, y, w, h, 42, "#17131d", "#ffffff28");
    mono(tr("RODADA 0", "ROUND 0") + (k + 1), x + 36, y + 56, 36, ink);
    for (let j = 0; j < 4; j++) box(x + 508 + 44 * j, y + 51, 34, 9, 4, j === k ? pink : "#493b4c");
    rows.forEach((ids, r) => {
      const cy = y + 188 + 166 * r;
      box(x + 16, cy - 79, w - 32, 159, 27, "#0d0b11");
      mono(labels[r], x + 73, cy + 1, 54, ink, "center");
      box(x + 122, cy - 35, 2, 70, 1, "#ffffff23");
      ids.forEach((id, j) => {
        const u = x + 222 + j * 182;
        aura(u, cy, 86, "rgb(" + images[id].tone + " / .14)");
        c.drawImage(images[id].img, u - 65, cy - 73, 130, 130);
        mono("0" + (id + 1), u, cy + 57, 22, "rgb(" + images[id].tone + ")", "center");
      });
    });
  });
  label(tr("Responda com quatro letras.", "Reply with four letters."), 71, 1843, 69, ink, 660, "left", 1030);
  label(
    tr("Vou revelar o símbolo e a rodada da mentira.", "I’ll tell you your symbol and when you lied."),
    73,
    1920,
    47,
    soft,
    500,
    "left",
    1040,
  );
  for (let k = 0; k < 4; k++) {
    const x = 1135 + k * 102;
    box(x, 1810, 85, 112, 21, "#dcff8108", "#dcff8150");
    mono("?", x + 43, 1867, 56, lime, "center");
  }
  return poster;
}
