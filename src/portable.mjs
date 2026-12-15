// Build the same single, fully offline movie edition on Node and in a
// browser. The caller supplies only release artifacts whose hashes match
// this build. Never serialize the page, its storage, URL or player state.
export const offlineSources = ["example/Double-Take.html", "assets/duet-en.mp4", "assets/duet-pt.mp4"];
const marker = '<script type="application/json" id="packet">';
const block = (lang) => 'type="application/octet-stream" id="dt-film-' + lang + '"';
function encode(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let result = "";
  // Chunk size is divisible by three, to avoid padding between chunks.
  for (let i = 0; i < bytes.length; i += 12288)
    result += btoa(String.fromCharCode(...bytes.subarray(i, i + 12288)));
  return result;
}
export async function offlineEdition(files, hashes) {
  if (files.length !== 3 || hashes.length !== 3) throw Error("Missing media");
  await Promise.all(
    files.map(async (bytes, i) => {
      const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
      if (Array.from(new Uint8Array(digest), (c) => c.toString(16).padStart(2, "0")).join("") !== hashes[i])
        throw Error("Release changed");
    }),
  );
  const text = new TextDecoder().decode(files[0]);
  const at = text.indexOf(marker);
  if (at < 0) throw Error("Not a standalone game");
  const movies = ["en", "pt"]
    .map((lang, i) => "<script " + block(lang) + ">" + encode(files[i + 1]) + "</script>")
    .join("");
  return new Blob([text.slice(0, at), movies, text.slice(at)], { type: "text/html;charset=utf-8" });
}
