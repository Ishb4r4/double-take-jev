// Each colored game piece is a relief generated from an actual finalist.
// This display treatment does not feed back into either vision reader.
const tints = [
  [30, 190, 255],
  [255, 34, 130],
  [255, 100, 33],
  [149, 76, 255],
  [214, 254, 58],
  [0, 231, 159],
  [255, 184, 31],
  [230, 73, 255],
  [80, 118, 255],
];
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const cache = new WeakMap();

function blur(a, b, n, r) {
  // Horizontal rolling average, transposing the output for the next pass.
  for (let y = 0; y < n; y++) {
    let sum = 0;
    for (let x = -r; x < n; x++) {
      if (x + r < n) sum += a[y * n + x + r];
      if (x - r > 0) sum -= a[y * n + x - r - 1];
      if (x >= 0) b[x * n + y] = sum / (2 * r + 1);
    }
  }
}

export function glass(photo, candidates) {
  if (cache.has(photo)) return cache.get(photo);
  const pieces = candidates.map(({ x, y, w, h }, id) => {
    const n = 384,
      raw = document.createElement("canvas");
    raw.width = raw.height = n;
    const ctx = raw.getContext("2d", { willReadFrequently: true });
    const size = (n * 0.84) / Math.max(w, h),
      dx = (n - size * w) * 0.5,
      dy = (n - size * h) * 0.5;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo, x, y, w, h, dx, dy, w * size, h * size);
    const image = ctx.getImageData(0, 0, n, n),
      d = image.data;
    const field = new Float32Array(n * n),
      b = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) field[i] = (d[4 * i] / 255) * (d[4 * i + 3] / 255);
    for (const r of [3, 3]) {
      blur(field, b, n, r);
      blur(b, field, n, r);
    }
    for (let i = 0; i < n * n; i++) field[i] = smooth((field[i] - 0.324) * 7);
    for (const r of [6, 6, 5]) {
      blur(field, b, n, r);
      blur(b, field, n, r);
    }
    const col = tints[id];
    for (let i = 0; i < n * n; i++) {
      const z = field[i];
      if (z < 0.39) {
        d[4 * i + 3] = 0;
        continue;
      }
      const u = (i % n) / n,
        v = Math.floor(i / n) / n;
      const nx = field[i + 4] - field[i - 4],
        ny = field[i + n * 4] - field[i - n * 4];
      const edge = clamp(Math.hypot(nx, ny) * 2.6);
      const spec = clamp((nx + ny) * 3);
      const tint = clamp((ny - nx) * 2);
      const diag = 0.59 * u + v + 0.15 * nx - 0.7 * ny;
      const sheen = Math.pow(clamp(1 - Math.abs(diag - 0.58)), 11);
      const glow = Math.pow(clamp(1 - Math.abs(diag - 1.18)), 6);
      const shine =
        0.2 * clamp(1 - v) +
        0.63 * spec +
        0.46 * sheen +
        0.14 * glow +
        0.2 * tint +
        0.49 * clamp((0.58 - z) * 10);
      const body = 0.85 + 0.14 * Math.sin(diag * 11) - 0.52 * edge + 0.18 * spec + 0.12 * glow;
      for (let k = 0; k < 3; k++) {
        const base = col[k] * body;
        d[4 * i + k] = base + (255 - base) * clamp(shine);
      }
      d[4 * i + 3] = 255 * smooth((z - 0.39) * 9);
    }
    ctx.putImageData(image, 0, 0);
    return { url: raw.toDataURL("image/webp", 0.96), tone: col.join(" ") };
  });
  cache.set(photo, pieces);
  return pieces;
}
