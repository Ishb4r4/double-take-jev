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

// If pixel readback is unavailable, keep the game playable by number.
function numberPiece(id) {
  const tone = tints[id].join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="76" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="72" fill="rgb(${tone})">${id + 1}</text></svg>`;
  return { tone, url: "data:image/svg+xml," + encodeURIComponent(svg) };
}
export function numberPieces(candidates) {
  return candidates.map((_, id) => numberPiece(id));
}

export function glass(photo, candidates) {
  // A progressive JPEG can report dimensions before its pixels are ready.
  // Never cache the placeholder or a transparent intermediate crop.
  if (!photo?.complete || !photo.naturalWidth) return numberPieces(candidates);
  if (cache.has(photo)) return cache.get(photo);
  // Reading a tint is free. Generate just the symbols that are actually
  // visible, sharing the canvas for synchronous batches, e.g. a full grid.
  let draw;
  const pieces = candidates.map((box, id) => {
    let url;
    return {
      tone: tints[id].join(" "),
      get url() {
        if (url) return url;
        try {
          if (!draw) {
            draw = renderer(photo);
            queueMicrotask(() => {
              draw = null;
            });
          }
          url = draw(box, id);
        } catch {
          url = numberPiece(id).url;
        }
        return url;
      },
    };
  });
  cache.set(photo, pieces);
  return pieces;
}

function renderer(photo) {
  // Render above the grid resolution. The reveal can scale these 15–32 px source crops.
  // Keep the original optical proportions at each resolution.
  const large = Math.min(innerWidth, innerHeight) * Math.min(devicePixelRatio, 1.5) >= 720;
  const n = large ? 192 : 144;
  const fine = large ? [1, 2] : [1, 1];
  const coarse = large ? [3, 3, 2] : [2, 2, 2];
  const gradient = n / 192;
  const edgeWidth = 0.22 / gradient;
  const cutoff = 0.445 - edgeWidth / 2;
  const raw = document.createElement("canvas");
  raw.width = raw.height = n;
  const ctx = raw.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Canvas unavailable");
  ctx.imageSmoothingQuality = "high";
  // Reuse the same buffers for all nine pieces; an encoded image owns its pixels.
  const field = new Float32Array(n * n),
    b = new Float32Array(n * n);
  return ({ x, y, w, h }, id) => {
    ctx.clearRect(0, 0, n, n);
    const size = (n * 0.84) / Math.max(w, h),
      dx = (n - size * w) * 0.5,
      dy = (n - size * h) * 0.5;
    ctx.drawImage(photo, x, y, w, h, dx, dy, w * size, h * size);
    const image = ctx.getImageData(0, 0, n, n),
      d = image.data;
    for (let i = 0; i < n * n; i++) field[i] = (d[4 * i] / 255) * (d[4 * i + 3] / 255);
    for (const r of fine) {
      blur(field, b, n, r);
      blur(b, field, n, r);
    }
    for (let i = 0; i < n * n; i++) field[i] = smooth((field[i] - 0.324) * 7);
    for (const r of coarse) {
      blur(field, b, n, r);
      blur(b, field, n, r);
    }
    const col = tints[id];
    for (let i = 0; i < n * n; i++) {
      const z = field[i];
      if (z < cutoff) {
        d[4 * i + 3] = 0;
        continue;
      }
      const u = (i % n) / n,
        v = Math.floor(i / n) / n;
      const nx = (field[i + 2] - field[i - 2]) * gradient,
        ny = (field[i + n * 2] - field[i - n * 2]) * gradient;
      const edge = clamp(Math.sqrt(nx * nx + ny * ny) * 2.6);
      const spec = clamp((nx + ny) * 3);
      const tint = clamp((ny - nx) * 2);
      const diag = 0.59 * u + v + 0.15 * nx - 0.7 * ny;
      const sheen = clamp(1 - Math.abs(diag - 0.58)) ** 11;
      const glow = clamp(1 - Math.abs(diag - 1.18)) ** 6;
      const shine =
        0.2 * clamp(1 - v) +
        0.63 * spec +
        0.46 * sheen +
        0.14 * glow +
        0.2 * tint +
        0.49 * clamp((0.58 - z) * 10);
      const body = 0.85 + 0.14 * Math.sin(diag * 11) - 0.52 * edge + 0.18 * spec + 0.12 * glow;
      const mix = clamp(shine);
      for (let k = 0; k < 3; k++) {
        const base = col[k] * body;
        d[4 * i + k] = base + (255 - base) * mix;
      }
      d[4 * i + 3] = 255 * smooth((z - cutoff) / edgeWidth);
    }
    ctx.putImageData(image, 0, 0);
    // Local PNG avoids the slow synchronous WebP encoder on the input path.
    const url = raw.toDataURL("image/png");
    if (url === "data:,") throw Error("Canvas unavailable");
    return url;
  };
}
