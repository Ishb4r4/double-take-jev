import { receive } from "./receive.js";
import { projectGIF } from "./gif-listen.js";
import { duetGIF } from "./duet-gif.js";

// Rendering takes longer than the download gesture on some phones. A second
// tap saves the finished bytes synchronously. Never give a previous rhythm to
// a later invitation or keep a running animation behind a closed dialog.
export function gifShare(s, button, canvas, message, snapshot, active, stop) {
  const { tr, icon } = s;
  let version = 0,
    blob = null,
    preview = null,
    timer = 0,
    closePlayer = null;
  const hear = document.createElement("button");
  hear.className = "gf-listen";
  hear.type = "button";
  hear.hidden = true;
  hear.innerHTML = `<span>${icon("play")}${tr("Ouvir GIF", "Hear GIF")}</span>`;
  canvas.parentElement.append(hear);
  function save() {
    if (blob) s.download("duet.gif", blob);
  }
  function stopPreview() {
    if (!preview) return;
    clearTimeout(timer);
    URL.revokeObjectURL(preview.src);
    preview.remove();
    preview = null;
    canvas.style.visibility = "";
  }
  function state(ready) {
    button.innerHTML = ready ? icon("save") + tr("Baixar", "Save") : icon("play") + "GIF";
    button.setAttribute(
      "aria-label",
      ready ? tr("Baixar GIF", "Download GIF") : tr("Criar GIF", "Create GIF"),
    );
    button.setAttribute("aria-busy", "false");
    button.classList.toggle("ct-ready", ready);
  }
  function reset() {
    version++;
    closePlayer?.();
    closePlayer = null;
    hear.hidden = true;
    hear.onclick = null;
    blob = null;
    stopPreview();
    state(false);
    button.disabled = true;
  }
  function show(data) {
    if (s.reduced || document.hidden) return;
    const img = new Image();
    img.alt = canvas.getAttribute("aria-label");
    img.onload = () => {
      if (img !== preview) return;
      canvas.style.visibility = "hidden";
      // The exported file loops. Its preview only plays one bar.
      timer = setTimeout(stopPreview, 4320);
    };
    img.onerror = () => {
      if (preview === img) stopPreview();
    };
    preview = img;
    img.src = URL.createObjectURL(data);
    canvas.parentElement.append(img);
  }
  button.onclick = async () => {
    if (blob) {
      save();
      button.innerHTML = icon("redo") + tr("Baixar", "Save");
      button.setAttribute("aria-label", tr("Baixar GIF de novo", "Save GIF again"));
      message.textContent = tr(
        "Envie o GIF. Abra no Remix para ouvir.",
        "Send the GIF. Open in Remix to hear it.",
      );
      return;
    }
    const ticket = ++version;
    const cancelled = () => version !== ticket || !active();
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    message.textContent = tr("Criando GIF…", "Creating GIF…");
    try {
      const expected = snapshot();
      const data = await duetGIF(
        expected,
        (n) => {
          if (!cancelled()) button.textContent = n + "%";
        },
        cancelled,
      );
      if (cancelled() || !data) return;
      const read = await receive(data, { cuts: true });
      if (cancelled()) return;
      if (
        !read.printed ||
        !read.cut ||
        read.cut.seed !== expected.seed ||
        read.rhythm !== (expected.rhythm ?? null) ||
        expected.word.some((v, i) => v !== read.cut.word[i])
      )
        throw Error("Unplayable GIF");
      blob = data;
      hear.hidden = false;
      hear.onclick = () => {
        if (cancelled()) return;
        stopPreview();
        stop();
        closePlayer?.();
        closePlayer = projectGIF(s, hear, data, read, canvas.getAttribute("aria-label"), save);
      };
      state(true);
      show(data);
      message.textContent = tr(
        "GIF pronto. Toque na imagem para ouvir.",
        "GIF ready. Tap the picture to listen.",
      );
    } catch {
      if (cancelled()) return;
      reset();
      button.disabled = false;
      message.textContent = tr("Tente o GIF outra vez ou salve o PNG.", "Retry the GIF or save the PNG.");
    } finally {
      if (!cancelled()) button.disabled = false;
    }
  };
  reset();
  return { reset, stopPreview };
}
