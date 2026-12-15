// Every lens draws the original pixels at the bounds returned by the
// independent reader. No candidate index or saved crop is supplied.
export function paintCrop(canvas, photo, spot, pad = 0) {
  const { x, y, w, h } = spot;
  canvas.width = w + 2 * pad;
  canvas.height = h + 2 * pad;
  const c = canvas.getContext("2d");
  c.imageSmoothingEnabled = false;
  c.drawImage(photo, x - pad, y - pad, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  canvas.dataset.x = x;
  canvas.dataset.y = y;
}

export function coordinates(c) {
  return "(" + c.x + ", " + c.y + ")";
}

// Draw the entire board, never an illustration of it. A leader line joins
// the candidate's exact bounding box to a magnifier on the less busy side.
export function mapPhoto(container, photo, point, tr) {
  container.innerHTML =
    '<canvas class="sg-photo" aria-hidden="true"></canvas>' +
    '<div class="sg-lens"><canvas class="sg-patch"></canvas></div>';
  const field = container.querySelector(".sg-photo"),
    lens = container.querySelector(".sg-lens");
  const w = (field.width = photo.naturalWidth),
    h = (field.height = photo.naturalHeight);
  const c = field.getContext("2d");
  c.drawImage(photo, 0, 0);
  c.fillStyle = "#080714a8";
  c.fillRect(0, 0, w, h);
  const { x, y, w: cw, h: ch } = point;
  const mx = x + cw / 2,
    my = y + ch / 2,
    side = mx > w * 0.5 ? 0.24 : 0.76;
  const tx = Math.round(w * side),
    ty = Math.round(h * 0.5);
  c.strokeStyle = "#f6ffdb";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(tx, ty);
  c.lineTo(mx + (tx > mx ? 1 : -1) * 68, my);
  c.stroke();
  c.strokeStyle = "#daff81";
  c.lineWidth = 7;
  c.beginPath();
  c.arc(mx, my, 68, 0, Math.PI * 2);
  c.stroke();
  c.drawImage(photo, x, y, cw, ch, x, y, cw, ch);
  c.strokeStyle = "#fff";
  c.lineWidth = 3;
  c.strokeRect(x - 4, y - 4, cw + 8, ch + 8);
  lens.style.left = side * 100 + "%";
  lens.style.top = "50%";
  paintCrop(container.querySelector(".sg-patch"), photo, point);
  container.setAttribute("role", "img");
  container.setAttribute(
    "aria-label",
    tr("Recorte da foto em ", "Original crop at ") + coordinates(point) + ", " + cw + " × " + ch + " px",
  );
}
