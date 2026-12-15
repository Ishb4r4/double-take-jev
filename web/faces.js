// This small contact sheet only paints human-facing controls. A proposed
// location always comes from the reader processing the complete JPEG.
import { paintCrop } from "./lens.js";
let loading;
export function faces(s) {
  if (!loading) {
    const image = new Image();
    image.src = s.packet.faces;
    loading = image.decode().then(() => image);
  }
  return loading;
}
export function paintFace(canvas, s, id, source) {
  const crop = s.report.candidates[id];
  if (s.photo.complete && s.photo.naturalWidth) {
    paintCrop(canvas, s.photo, crop);
    return;
  }
  function paint(image) {
    const { w, h } = crop;
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(image, (id % 3) * 32, Math.floor(id / 3) * 32, w, h, 0, 0, w, h);
    canvas.dataset.face = id;
  }
  if (source) paint(source);
  else
    faces(s)
      .then(paint)
      .catch(() => {
        s.ensurePhoto().then((ok) => {
          if (ok && canvas.isConnected) paintCrop(canvas, s.photo, crop);
        });
      });
}
