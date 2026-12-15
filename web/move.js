// Demonstration only. A translated and re-encoded copy in memory.
// Keep *all* finalists clear of the wrap boundary, not just one.
// Nothing about the offsets is passed to the receiver.
export async function movePhoto(photo, icons) {
  const w = photo.naturalWidth,
    h = photo.naturalHeight;
  function step(n, axis, span) {
    const choices = [];
    for (let d = Math.floor(0.1 * n); d < 0.9 * n; d++) {
      if (
        icons.slice(0, 9).every((item) => {
          const value = (item[axis] + d) % n;
          return value > 6 && value + item[span] < n - 6;
        })
      )
        choices.push(d);
    }
    if (!choices.length) throw Error("No safe move");
    return choices[crypto.getRandomValues(new Uint32Array(1))[0] % choices.length];
  }
  const dx = step(w, "x", "w"),
    dy = step(h, "y", "h");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  for (const x of [dx, dx - w]) for (const y of [dy, dy - h]) g.drawImage(photo, x, y);
  const image = new Image();
  image.src = canvas.toDataURL("image/jpeg", 0.8);
  await image.decode();
  g.drawImage(image, 0, 0);
  const rgba = g.getImageData(0, 0, w, h).data,
    red = new Uint8Array(w * h);
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4];
  return { red, width: w, height: h, image };
}
