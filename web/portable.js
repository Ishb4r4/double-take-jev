import { offlineEdition, offlineSources } from "../src/portable.mjs";

// base64 stays in inert script blocks. Only the requested language is
// decoded and only after entering the film editor.
export function includedMovie(lang) {
  const tag = document.getElementById("dt-film-" + lang);
  if (!tag) return null;
  const str = tag.textContent;
  if (Uint8Array.fromBase64) return new Blob([Uint8Array.fromBase64(str)], { type: "video/mp4" });
  const chunks = [];
  for (let i = 0; i < str.length; i += 65536) {
    const part = atob(str.slice(i, i + 65536)),
      bytes = new Uint8Array(part.length);
    for (let j = 0; j < bytes.length; j++) bytes[j] = part.charCodeAt(j);
    chunks.push(bytes);
  }
  return new Blob(chunks, { type: "video/mp4" });
}
export function offerDownload(root, s) {
  const button = root.querySelector(".portable-film");
  if (!button) return;
  if (!s.packet.edition || !globalThis.crypto?.subtle) {
    button.hidden = true;
    return;
  }
  const { tr, icon } = s;
  const dialog = root.closest("dialog");
  const label = root.querySelector(".portable-label");
  let data;
  button.onclick = async () => {
    if (data) {
      s.download("Double-Take-5.html", data);
      return;
    }
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    const timer = setTimeout(abort, 60000);
    const current = () => root.isConnected && dialog.open;
    dialog.addEventListener("close", abort, { once: true });
    let count = 0;
    button.disabled = true;
    try {
      label.textContent = tr("Preparando o jogo com os dois filmes…", "Preparing the game with both films…");
      const files = await Promise.all(
        offlineSources.map(async (path) => {
          const res = await fetch(path, { signal: ctrl.signal, cache: "no-cache" });
          if (!res.ok) throw Error("Unavailable");
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (current()) button.textContent = tr("Preparando ", "Preparing ") + ++count + "/3";
          return bytes;
        }),
      );
      if (!current()) return;
      data = await offlineEdition(files, s.packet.edition);
      if (!current()) return;
      const size = new Intl.NumberFormat(tr("pt-BR", "en"), { maximumFractionDigits: 1 }).format(
        data.size / 1e6,
      );
      button.innerHTML =
        icon("save") + tr("Baixar jogo + filmes", "Save game + films") + " · " + size + " MB";
      label.textContent = tr(
        "Toque para salvar o arquivo HTML. Abra no navegador.",
        "Tap to save the HTML file. Open it in a browser.",
      );
      button.focus({ preventScroll: true });
    } catch {
      abort();
      if (!current()) return;
      button.innerHTML = icon("redo") + tr("Preparar de novo", "Try again");
      label.textContent = tr(
        "O conjunto não pôde ser conferido. Tente de novo ou baixe o jogo leve.",
        "Couldn’t verify every file. Retry or download the smaller game.",
      );
    } finally {
      clearTimeout(timer);
      dialog.removeEventListener("close", abort);
      if (current()) button.disabled = false;
    }
  };
  dialog.addEventListener(
    "close",
    () => {
      data = null;
    },
    { once: true },
  );
}
