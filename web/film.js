// An inspectable timeline, derived from the saved run. A playback clock
// deliberately stretches the short computation for human viewing.
const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, x) => a + (b - a) * x;
const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const PI = Math.PI;
const pink = "#ff478e",
  lime = "#e0ff85";
const W = 1200,
  H = 776,
  edge = 192;
const boardY = (H - edge * 3) / 2;
export const stops = [0, 4, 7, 13.6, 16.8];
export const duration = stops.at(-1);
export const phase = (t) => (t < 4 ? 0 : t < 7 ? 1 : t < 13.6 ? 2 : 3);
export const roundAt = (t) => Math.min(3, Math.max(0, Math.floor((t - 7) / 1.65)));
export const answered = (t) =>
  t < 7 ? 0 : t >= 13.6 ? 4 : roundAt(t) + (t - (7 + roundAt(t) * 1.65) >= 0.65 ? 1 : 0);

function bracket(c, x, y, w, h, color = lime, r = 10, weight = 2) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = weight;
  for (let j = 0; j < 4; j++) {
    const sign = j % 2 ? -1 : 1,
      t = j < 2 ? -1 : 1;
    c.beginPath();
    c.moveTo(sign * (w / 2 - r), (t * h) / 2);
    c.lineTo((sign * w) / 2, (t * h) / 2);
    c.lineTo((sign * w) / 2, t * (h / 2 - r));
    c.stroke();
  }
  c.restore();
}

function card(c, x, y, w, h, r, fill, edge) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = 1.4;
    c.stroke();
  }
}
function label(c, x, y, txt, color = "#c1bbcc", size = 20, align = "center") {
  c.fillStyle = color;
  c.font = `500 ${size}px Plex,monospace`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(txt, x, y);
}

export function film({ packet, photo, report, tr }) {
  const { deck, input, location, result, reading } = report;
  const { width, height } = input;
  const scale = Math.min((W - 48) / width, (H - 48) / height);
  const w = width * scale,
    h = height * scale,
    l = (W - w) / 2,
    top = (H - h) / 2;
  const pos = ({ x, y, w, h }) => ({ x: l + (x + w * 0.5) * scale, y: top + (y + h * 0.5) * scale });
  const target = pos(location);
  function project(id, order) {
    const k = order.indexOf(id);
    return { x: W / 2 + ((k % 3) - 1) * edge, y: boardY + edge * (0.5 + Math.floor(k / 3)) };
  }
  // Precompute sprites and the full photograph. No invented candidate icons.
  const sizes = report.candidates.map(({ w, h }) => Math.max(w, h));
  const sources = report.candidates.map(pos);
  const sprites = report.candidates.map(({ x, y, w, h }) => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 224;
    const ctx = tile.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    const f = 224 / Math.max(w, h);
    ctx.drawImage(photo, x, y, w, h, 112 - (w * f) / 2, 112 - (h * f) / 2, w * f, h * f);
    return tile;
  });
  const original = document.createElement("canvas");
  original.width = W;
  original.height = H;
  const bg = original.getContext("2d");
  bg.imageSmoothingQuality = "high";
  bg.drawImage(photo, l, top, w, h);

  function mosaic(c, alpha = 1) {
    c.save();
    c.globalAlpha *= clamp(alpha);
    c.drawImage(original, 0, 0);
    bracket(c, W / 2, H / 2, w + 14, h + 14, "#ff87b991", 22, 2);
    c.restore();
  }
  function guide(c) {
    c.save();
    const bg = c.createRadialGradient(600, 395, 0, 600, 395, 540);
    bg.addColorStop(0, "#321125");
    bg.addColorStop(1, "#0a080e");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#ffffff17";
    for (let i = 0; i < 39; i++) for (let j = 0; j < 25; j++) c.fillRect(i * 32 + 8, j * 32 + 4, 1.5, 1.5);
    c.restore();
  }
  function scan(c, t) {
    mosaic(c);
    const frac = clamp((t - 0.34) / 3.2),
      a = frac * w,
      X = l + a;
    c.save();
    c.beginPath();
    c.rect(l, top, a, h);
    c.clip();
    c.fillStyle = "#0a0811e6";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#fe42947a";
    for (let i = 9; i < packet.areas.length; i++) {
      const [x, y, iw, ih] = packet.areas[i];
      if (x * scale < a)
        c.fillRect(l + (x + iw * 0.5) * scale - 1.4, top + (y + ih * 0.5) * scale - 1.4, 2.8, 2.8);
    }
    if (frac > 0 && frac < 1) {
      const light = c.createLinearGradient(X - 142, 0, X, 0);
      light.addColorStop(0, "#fc288600");
      light.addColorStop(1, "#ff66a761");
      c.fillStyle = light;
      c.fillRect(X - 142, top, 142, h);
      c.fillStyle = "#ff99c3";
      c.fillRect(X - 3, top, 3, h);
      c.shadowColor = pink;
      c.shadowBlur = 12;
      c.fillStyle = "white";
      c.fillRect(X - 2, top, 2, h);
    }
    c.restore();
    for (let id = 0; id < 9; id++) {
      const { x, y } = sources[id];
      if (X < x) continue;
      const size = sizes[id] * scale;
      const pop = ease((X - x) / 90);
      c.drawImage(sprites[id], x - size / 2, y - size / 2, size, size);
      bracket(c, x, y, size + 9 + 26 * (1 - pop), size + 9 + 26 * (1 - pop), lime, 8, 2.5);
    }
    if (frac > 0 && frac < 1) {
      const xx = Math.max(84, Math.min(X, W - 84));
      card(c, xx - 55, H - 46, 110, 37, 9, pink);
      label(c, xx, H - 26, Math.round(100 * frac) + "%", "#170715", 23);
    }
  }
  function lineup(c, t) {
    const moving = t < 5.5;
    const j = roundAt(t),
      start = 7 + j * 1.65;
    const pass = t >= 7,
      t0 = pass ? t - start : t - 4;
    const from = j > 0 ? deck.rounds[j - 1].flat() : deck.atlas;
    const to = pass ? deck.rounds[j].flat() : deck.atlas;
    const selected = reading.rows[j];
    if (moving) mosaic(c, (1 - ease((t - 4) / 0.9)) * 0.14);
    if (pass) {
      for (let i = 0; i < 3; i++) {
        const y = boardY + (i + 0.5) * edge;
        const active = i === selected && t0 >= 0.65;
        const a = active ? ease((t0 - 0.65) / 0.18) : 0;
        c.save();
        c.globalAlpha *= ease(t0 / 0.3);
        if (active) {
          c.globalAlpha *= a;
          card(
            c,
            W / 2 - edge * 1.5 - 20,
            y - edge * 0.49,
            edge * 3 + 40,
            edge * 0.98,
            22,
            "#e2ff8619",
            lime,
          );
          label(c, W / 2 + edge * 1.5 + 90, y, "✓", lime, 35);
        }
        card(c, 150, y - 34, 68, 68, 17, active ? lime : "#1d1722", "#ffffff21");
        label(c, 184, y + 1, "ABC"[i], active ? "#100e13" : "#998796", 31);
        c.restore();
      }
    }
    for (let id = 0; id < 9; id++) {
      const src = pass ? project(id, from) : sources[id],
        dst = project(id, to);
      const p = ease((t0 - (id % 3) * 0.05) / (pass ? 0.48 : 1.18));
      const bend = Math.sin(p * PI) * (id % 2 ? 1 : -1);
      const x = mix(src.x, dst.x, p) + bend * (pass ? 55 : 92);
      const y = mix(src.y, dst.y, p) + bend * (pass ? 16 : 42);
      const size = pass ? 143 - 30 * Math.sin(p * PI) : mix(sizes[id] * scale, 143, p);
      if (!pass && p > 0 && p < 1) {
        c.strokeStyle = "#ff528e63";
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(src.x, src.y);
        c.quadraticCurveTo(x, src.y, x, y);
        c.stroke();
      }
      const side = size * 1.21;
      if (pass || p > 0.07)
        card(
          c,
          x - side / 2,
          y - side / 2,
          side,
          side,
          side * 0.105,
          "#0b080e",
          pass ? "#ffffff13" : "#ff5a9a39",
        );
      if (!pass && p < 0.65) bracket(c, x, y, side + 6, side + 6, lime, 8, 2.5);
      c.drawImage(sprites[id], x - size / 2, y - size / 2, size, size);
    }
    if (!pass && t > 5.2) {
      c.save();
      c.globalAlpha *= ease((t - 5.2) / 0.6);
      bracket(c, 600, 388, 606, 606, "#ff5896", 24, 3);
      c.restore();
    }
    if (pass) {
      label(c, 600, 45, tr("PERGUNTA ", "QUESTION ") + (j + 1) + " / 4", "#e9dce6", 22);
      const f = clamp(t0 / 1.65);
      card(c, 370, 718, 460, 5, 2, "#ffffff12");
      card(c, 370, 718, 460 * f, 5, 2, pink);
    }
  }
  function lock(c, t) {
    const { id } = result;
    const end = project(id, deck.rounds[3].flat());
    const p = ease((t - 13.6) / 1.56),
      pop = ease((t - 15) / 1.1);
    c.save();
    c.globalAlpha = 1 - ease((t - 13.6) / 0.48);
    lineup(c, 13.59);
    c.restore();
    mosaic(c, 0.78 * ease((t - 13.86) / 1.05));
    const x = mix(end.x, target.x, p),
      y = mix(end.y, target.y, p);
    const size = mix(143, sizes[id] * scale, p) + Math.sin(p * PI) * 136;
    c.save();
    c.globalAlpha = 1 - ease((p - 0.91) / 0.09);
    c.fillStyle = "#08070b";
    c.fillRect(x - size / 2, y - size / 2, size, size);
    c.drawImage(sprites[id], x - size / 2, y - size / 2, size, size);
    c.restore();
    bracket(c, x, y, size + 27, size + 27, lime, 14, 3.6);
    if (t > 15) {
      const rightSide = target.x < W * 0.5;
      const mx = rightSide ? W * 0.74 : W * 0.26,
        my = H * 0.475;
      const rad = 175 * pop;
      c.save();
      c.globalAlpha = pop;
      c.lineWidth = 3.2;
      c.strokeStyle = lime;
      c.beginPath();
      c.moveTo(target.x + (rightSide ? 26 : -26), target.y);
      c.lineTo(mix(mx, target.x, 0.28), target.y);
      c.lineTo(mx, my);
      c.stroke();
      c.beginPath();
      c.arc(mx, my, rad + 9, 0, 2 * PI);
      c.fillStyle = "#09090d";
      c.fill();
      c.stroke();
      c.save();
      c.clip();
      c.imageSmoothingEnabled = false;
      const dim = 46;
      const { x, y, w, h } = location;
      c.drawImage(
        photo,
        x + w * 0.5 - dim * 0.5,
        y + h * 0.5 - dim * 0.5,
        dim,
        dim,
        mx - rad,
        my - rad,
        rad * 2,
        rad * 2,
      );
      c.restore();
      card(c, mx - 119, my + rad - 5, 238, 57, 28, lime);
      label(c, mx, my + rad + 24, `${location.w} × ${location.h} PX`, "#0b0b10", 24);
      c.restore();
    }
  }
  return (canvas, t) => {
    const c = canvas.getContext("2d");
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    guide(c);
    if (t < 4) scan(c, t);
    else if (t < 13.6) lineup(c, t);
    else lock(c, t);
  };
}
