// The optional drum part occupies one visible line between the four keys
// and the sixteen bells. Two eighths share a key. Blank paper means that
// nobody added a rhythm. Eight hollow rings are Biti's eight replies.
const centre = (i) => 162 + 108 * i;
const y = 1049;

export function drawBeat(g, pattern = null) {
  if (pattern === null) return;
  if (typeof pattern !== "string" || !/^[01]{8}$/.test(pattern)) throw Error("Expected eight binary taps");
  g.save();
  g.shadowColor = "transparent";
  g.fillStyle = "#453751";
  g.fillRect(centre(0), y - 2, centre(7) - centre(0), 4);
  function circle(x, cy, r, colour) {
    g.beginPath();
    g.arc(x, cy, r, 0, 2 * Math.PI);
    g.fillStyle = colour;
    g.fill();
  }
  for (let i = 0; i < 8; i++) {
    const x = centre(i);
    if (pattern[i] === "1") {
      circle(x, y, 24, "#d7ff7c");
      circle(x - 8, y - 9, 5, "#f5ffda");
    } else {
      circle(x, y, 24, "#6ce1ff");
      circle(x, y, 12, "#191122");
    }
  }
  g.restore();
}

// This reader never changes or completes a musical decision. Disagreement
// between colour and visible fill, a missing outline or a damaged dot
// discards only the optional rhythm, including after JPEG downsampling.
export function readBeat(rgba, width, height) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 240 ||
    Math.abs(width / height - 0.8) > 0.009 ||
    !ArrayBuffer.isView(rgba) ||
    rgba.BYTES_PER_ELEMENT !== 1 ||
    rgba.length !== width * height * 4
  )
    return null;
  const sx = width / 1080,
    sy = height / 1350;
  function sample(x, cy, rx, ry = rx) {
    const left = Math.round((x - rx) * sx),
      top = Math.round((cy - ry) * sy),
      right = Math.max(left + 1, Math.round((x + rx) * sx)),
      bottom = Math.max(top + 1, Math.round((cy + ry) * sy));
    let red = 0,
      green = 0,
      blue = 0,
      alpha = 0;
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const k = (j * width + i) * 4;
        red += rgba[k];
        green += rgba[k + 1];
        blue += rgba[k + 2];
        alpha += rgba[k + 3];
      }
    const n = (right - left) * (bottom - top);
    if (alpha < 220 * n) return null;
    return { light: (red + 2 * green + blue) / (4 * n), tint: (red - blue) / n, green: green / n };
  }
  let pattern = "";
  for (let i = 0; i < 8; i++) {
    const x = centre(i);
    const middle = sample(x, y, 6);
    if (!middle) return null;
    const hit = middle.light > 162 && middle.green > 180 && middle.tint > 21;
    if (!hit && middle.light > 78) return null;
    let tint = 0;
    for (const [u, v] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const edge = sample(x + 18 * u, y + 18 * v, u ? 3 : 5, v ? 3 : 5);
      const outside = sample(x + 32 * u, y + 32 * v, 4);
      if (!edge || !outside || edge.light < 135 || edge.green < 147 || outside.light > 88) return null;
      tint += edge.tint;
    }
    // In 4:2:0 an edge shares chroma with the dark paper. A filled
    // centre already confirmed lime, a hollow one needs a blue rim.
    if (hit ? tint < 20 : tint > -70) return null;
    pattern += hit ? "1" : "0";
  }
  return pattern;
}
