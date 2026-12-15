// Broadcast sleeves have the same four keys, eight drum dots and sixteen
// chimes as a portrait invitation. They print only the score area over
// the left of a 1200 × 630 poster. No content or answer is encoded here.
export const sleeve = { w: 1200, h: 630, left: 7, top: -128, scale: 0.55 };
export function broadcastSize(w, h) {
  return (
    (w >= 540 && Math.abs(w / h - sleeve.w / sleeve.h) < 0.012) || (w >= 540 && Math.abs(w / h - 2) < 0.012)
  );
}
export function readSleeve(ctx, media, width, height) {
  const { w, h, left, top, scale } = sleeve;
  const crop = (h - (height * w) / width) / 2;
  // Some link cards centre-crop 15px above and below. The entire
  // printed score survives that operation. Ignore any decorative art.
  const factor = ctx.canvas.width / (1080 * scale);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(
    media,
    0,
    0,
    width,
    height,
    -left * factor,
    (crop - top) * factor,
    w * factor,
    (h - 2 * crop) * factor,
  );
}
