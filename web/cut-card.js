// The exported ballot is also a visible, machine-readable score. The
// animation studio uses the same wheels, labels and score as the player.
import { drawBars, drawCutKeys, cutInk } from "../src/print-cut.mjs";
import { drawBeat } from "../src/beat-print.mjs";
import { cutLineup, trioSpots } from "../src/duet.mjs";
import { rng } from "../src/code.mjs";

const tau = Math.PI * 2;
export const hot = "#ff519d",
  cream = "#fff8f9",
  lime = "#d7ff7c",
  ice = "#6ce1ff";
export function print(
  g,
  t,
  x,
  y,
  size,
  color = cream,
  max = 1040,
  align = "center",
  weight = 680,
  mono = false,
) {
  g.save();
  g.font =
    (mono ? "500 " : weight + " ") + size + "px " + (mono ? "Plex,monospace" : "Tight,Arial,sans-serif");
  g.textBaseline = "middle";
  g.textAlign = align;
  if ("letterSpacing" in g) g.letterSpacing = (mono ? 0.025 : -0.034) * size + "px";
  g.fillStyle = color;
  g.fillText(t, x, y, max);
  g.restore();
}
export function rectangle(g, x, y, w, h, r, c) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = c;
  g.fill();
}
export function orb(g, x, y, r, c, line = 0) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  if (line) {
    g.strokeStyle = c;
    g.lineWidth = line;
    g.stroke();
  } else {
    g.fillStyle = c;
    g.fill();
  }
}
export function spark(g, x, y, r, tone) {
  g.save();
  g.translate(x, y);
  g.fillStyle = tone;
  g.beginPath();
  g.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    g.quadraticCurveTo(0, 0, r, 0);
    g.rotate(tau / 4);
  }
  g.fill();
  g.restore();
}
export function wash(g, x, y, r, tone) {
  const v = g.createRadialGradient(x, y, 0, x, y, r);
  v.addColorStop(0, tone);
  v.addColorStop(1, tone.slice(0, 7) + "00");
  orb(g, x, y, r, v);
}
export function paper(g, t = 0) {
  g.fillStyle = "#0b0710";
  g.fillRect(0, 0, 1080, 1350);
  wash(g, 809, 215, 655, "#ff276b37");
  wash(g, 170, 580, 530, "#7b4cff20");
  wash(g, 985, 700, 510, "#0080c324");
  g.save();
  for (let i = 0; i < 37; i++) {
    const y = 374 + i * 9;
    g.beginPath();
    g.moveTo(-20, y);
    g.bezierCurveTo(146, 720 + 70 * Math.sin(t * 0.63 + i * 0.11), 610, 262 + i * 8, 1130, 388 + i * 8);
    g.strokeStyle = "rgba(255,120,193," + (0.043 + 0.06 * Math.cos(i * 0.26 + t * 0.7) ** 2) + ")";
    g.lineWidth = 1.5;
    g.stroke();
  }
  const rnd = rng(250070);
  for (let i = 0; i < 100; i++) {
    const x = rnd() * 1090,
      y = rnd() * 737;
    g.globalAlpha = (0.35 + 0.5 * rnd()) * (0.78 + 0.22 * Math.sin(2 * t + i));
    orb(g, x, y, 1 + 2 * rnd(), i % 3 === 0 ? "#ff80c0" : "#c5b3ff");
  }
  g.restore();
}
export function brand(g, pt, label) {
  g.save();
  g.fillStyle = hot;
  g.translate(62, 39);
  const logo = new Path2D("M0 0h11L27 21 11 42H0l16-21Z M20 0h11l16 21-16 21H20l16-21Z");
  g.fill(logo);
  g.restore();
  print(g, "Double Take", 124, 62, 40, cream, 265, "left", 740);
  if (label) print(g, label, 1016, 62, 30, "#e2ccd9", 630, "right", 500, true);
}
export function medal(g, photo, spot, label, x, y, r, hue, spin = 0) {
  g.save();
  g.translate(x, y);
  g.shadowColor = hue + "55";
  g.shadowBlur = 33;
  orb(g, 0, 0, r, "#110b19");
  g.shadowBlur = 0;
  const gloss = g.createConicGradient(-0.2 + spin, 0, 0);
  for (let j = 0; j < 2; j++) {
    for (const [u, c] of [
      [0, "#0b0811"],
      [0.1, hue + "59"],
      [0.2, "#120718"],
      [0.27, hue + "9d"],
      [0.35, "#1e0e28"],
      [0.48, hue + "45"],
      [0.53, "#160b1b"],
      [0.7, "#120b1a"],
      [0.74, hue + "58"],
      [0.89, "#140d16"],
      [1, "#0b0811"],
    ])
      gloss.addColorStop((u + j) / 2, c);
  }
  orb(g, 0, 0, r - 2, gloss);
  for (let n = 0; n < 10; n++) orb(g, 0, 0, r * (0.72 + 0.026 * n), n % 2 ? "#0007" : "#ffffff13", 1.4);
  orb(g, 0, 0, r - 1, hue, 3.5);
  orb(g, 0, 0, r * 0.71, "#050407");
  orb(g, 0, 0, r * 0.73, hue + "8f", 2.2);
  const scale = (r * 1.01) / Math.max(spot.w, spot.h);
  g.save();
  g.globalCompositeOperation = "screen";
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(
    photo,
    spot.x,
    spot.y,
    spot.w,
    spot.h,
    (-spot.w * scale) / 2,
    (-spot.h * scale) / 2,
    spot.w * scale,
    spot.h * scale,
  );
  g.restore();
  if (label) {
    g.shadowColor = "#110512c0";
    g.shadowBlur = 12;
    orb(g, 0, r * 0.91, r * 0.32, hue);
    g.shadowBlur = 0;
    print(g, label, 0, r * 0.93, r * 0.42, "#10071a", r * 0.54, "center", 815);
  }
  g.restore();
}
export function score(g, word, seed) {
  drawCutKeys(g, word);
  drawBars(g, word, seed);
}
export function ballot(
  g,
  { word, seed, candidates, pt, photo, biti, live, film = false, rhythm = null },
  t = 0,
) {
  const options = cutLineup(seed, word, candidates);
  if (![3, 9].includes(options.length)) throw Error("Expected an open ballot");
  const trio = options.length === 3;
  const tr = (a, b) => (pt ? a : b);
  paper(g, t);
  if (trio) {
    // The story and all three candidates fit even in the square crop.
    g.save();
    g.beginPath();
    g.arc(854, 264, 178, 0, tau);
    g.clip();
    wash(g, 854, 264, 178, "#ff376654");
    g.drawImage(biti, 676, 86, 356, 356);
    g.restore();
    spark(g, 700, 141, 16 + 2 * Math.sin(3 * t), cream);
    spark(g, 981, 377, 23 + 3 * Math.sin(5 * t), hot);
    spark(g, 1026, 219, 12, ice);
    print(g, tr("Uma nota.", "One note."), 59, 176, 117, cream, 618, "left", 730);
    print(g, tr("Três opções.", "Three picks."), 59, 285, 116, hot, 627, "left", 735);
    print(
      g,
      film
        ? tr("Qual é o logo? Vote A, B ou C.", "Which logo? Reply A, B or C.")
        : tr("Qual é o logo da TypeSafe?", "Which is the TypeSafe logo?"),
      63,
      387,
      48,
      "#f2e2ed",
      653,
      "left",
      535,
    );
    trioSpots.forEach(({ x, y, r }, i) =>
      medal(g, photo, options[i], "ABC"[i], x, y, r, cutInk[i], t * (i % 2 ? -0.32 : 0.32) + i * 2),
    );
  } else {
    print(g, tr("Qual é o logo?", "Which is the logo?"), 540, 163, 96, cream, 920);
    for (let i = 0; i < 9; i++)
      medal(
        g,
        photo,
        options[i],
        "ABCDEFGHI"[i],
        278 + 262 * (i % 3),
        321 + 185 * Math.floor(i / 3),
        79,
        cutInk[i % 3],
        t * 0.4 + i * 0.3,
      );
  }
  brand(g, pt, live ? "JEV × TYPESAFE" : tr("BUSCA LOCAL", "LOCAL SEARCH"));
  print(
    g,
    film
      ? tr("Jogue no link do post", "Finish the duet at the link")
      : tr("Ouça em Double Take → Remix", "Hear it in Double Take → Remix"),
    540,
    1278,
    48,
    cream,
    951,
    "center",
    560,
  );
  score(g, word, seed);
  drawBeat(g, rhythm);
  return options;
}
