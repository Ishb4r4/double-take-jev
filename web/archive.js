// Each edition has the same ZIP. The hosted edition fetches it only when needed.
import { unzipSync } from "fflate";
let loading;
export function archiveFor(packet) {
  if (!loading)
    loading = load(packet).catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}
async function load(packet) {
  let archive;
  if (packet.archive) {
    archive = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(packet.archive)
      : Uint8Array.from(atob(packet.archive), (x) => x.charCodeAt(0));
  } else {
    const ctrl = new AbortController(),
      id = setTimeout(() => ctrl.abort(), 12000);
    try {
      const response = await fetch("assets/plates.bin?v=" + packet.archiveHash, { signal: ctrl.signal });
      if (!response.ok) throw Error("Missing archive");
      archive = new Uint8Array(await response.arrayBuffer());
    } finally {
      clearTimeout(id);
    }
  }
  const files = unzipSync(archive),
    items = Object.entries(packet.report.assets);
  const verified = !!globalThis.crypto?.subtle;
  if (items.length !== 14 || Object.keys(files).length !== 17) throw Error("Incomplete evidence");
  const json = (key) => JSON.parse(new TextDecoder().decode(files[key + ".json"]));
  if (JSON.stringify(json("receipt")) !== JSON.stringify(packet.report)) throw Error("Receipt mismatch");
  if (verified) {
    const check = async (bytes, expected) => {
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (Array.from(new Uint8Array(digest), (c) => c.toString(16).padStart(2, "0")).join("") !== expected)
        throw Error("Evidence mismatch");
    };
    if (packet.archiveHash) await check(archive, packet.archiveHash);
    await Promise.all(items.map(([k, d]) => check(files["plates/" + k + ".png"], d)));
  }
  const urls = new Map();
  const url = (path) => {
    if (!urls.has(path)) {
      const arr = files[path];
      let str = "";
      for (let i = 0; i < arr.length; i += 16384) str += String.fromCharCode(...arr.subarray(i, i + 16384));
      urls.set(path, "data:image/png;base64," + btoa(str));
    }
    return urls.get(path);
  };
  return { url, archive, plan: json("request").plan, verified };
}
export function loadError(root, s, retry) {
  const { tr, btn } = s;
  root.innerHTML =
    '<div role="alert"><h2 id="dialog-title">' +
    tr("Não deu para conferir as imagens.", "Couldn’t verify the images.") +
    "</h2><p>" +
    tr("Tente de novo ou jogue sem o arquivo de prova.", "Try again or play without the evidence pack.") +
    '</p><div class="actions">' +
    btn("retry-files", tr("Tentar de novo", "Retry"), "primary") +
    btn("game", tr("Jogar", "Play"), "outline") +
    "</div></div>";
  root.querySelector("[data-do=retry-files]").onclick = retry;
}
