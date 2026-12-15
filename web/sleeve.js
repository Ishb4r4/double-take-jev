import { albumPCM } from "../src/flight.mjs";
import { printCard, gifCard } from "./print.js";
import { pack } from "../src/records.mjs";
import { labels } from "../src/code.mjs";
import { waveFile } from "../src/music.mjs";
export function sleeve(root, s, tracks) {
  const { tr, btn, icon, canLink, report, download } = s;
  const pt = tr(true, false);
  const puzzle = { tracks, target: report.result.word, seed: report.seed, pt, live: s.live };
  const tag = pack(tracks),
    name = "double-take-" + tag.slice(-2);
  // A shared URL contains nine words in their original order, with no winner,
  // language, personal identifier, score or prior guesses.
  const link = canLink ? location.origin + location.pathname + "#" + tag : "";
  const spell = (w) => w.map((v) => labels[v]).join("");
  const words = tracks.map((w, i) => String(i + 1).padStart(2, "0") + " " + spell(w)).join(", ");
  const target = spell(puzzle.target);
  const alt =
    tr(
      "Nove faixas. Qual é " + target + " com no máximo uma nota errada? ",
      "Nine records. Which one is " + target + " with at most one wrong note? ",
    ) +
    words +
    ".";
  const copy =
    tr(
      "Escondi um logo em nove discos. Procure " +
        target +
        " com até uma nota trocada. Qual é a faixa? Responda de 01 a 09.",
      "I hid a logo in nine records. Look for " +
        target +
        " with at most one wrong note. Which track is it? Reply with 01–09.",
    ) + (link ? "\n\n" + link : "");
  const q = (sel) => root.querySelector(sel);
  root.innerHTML = `<div class="eyebrow"><i class="pulse"></i>Double Take　/　${tr("Compartilhar", "Share")}</div>
 <div class="sl-layout">
   <div class="sl-visual"><canvas width="1080" height="1350" role="img"></canvas><img hidden alt=""></div>
   <div class="sl-panel">
     <h2 id="dialog-title">${tr("Mande o <em>enigma.</em>", "Send a <em>puzzle.</em>")}</h2>
     <p>${tr("Quem recebe pode responder de 01 a 09 ou abrir a imagem no Remix para ouvir os nove discos. A resposta fica com você.", "Friends can reply with 01–09 or open the image in Remix to hear all nine tracks. The answer stays with you.")}</p>
     <div class="sl-buttons">
      ${btn("sl-gif", icon("play") + tr("Criar GIF", "Make GIF"), "primary")}
      <a class="primary" hidden download="${name}.gif">${icon("save") + tr("Baixar GIF", "Save GIF")}</a>
      ${btn("sl-png", icon("image") + "PNG", "outline")}
      ${btn("sl-wav", icon("note") + "WAV", "outline")}
     </div>
     <div class="links">${btn("sl-post", icon("share") + tr("Texto do post", "Post text"))}${btn("sl-alt", tr("Texto alternativo", "Alt text"))}
     ${canLink ? btn("sl-link", tr("Link", "Link") + icon("external")) : ""}</div>
     <textarea class="sl-fallback" readonly hidden aria-label="${tr("Texto para copiar", "Text to copy")}"></textarea>
     <div class="sl-status" role="status"></div>
   </div>
 </div>`;
  const card = q("canvas"),
    img = q("img"),
    msg = q(".sl-status"),
    make = q("[data-do=sl-gif]"),
    a = q("a[download]");
  card.setAttribute("aria-label", alt);
  img.alt = alt;
  const closed = () => !root.isConnected || !root.closest("dialog[open]");
  const parent = root.closest("dialog");
  let url;
  parent.addEventListener(
    "close",
    () => {
      if (url) URL.revokeObjectURL(url);
    },
    { once: true },
  );
  const draw = printCard(card, puzzle);
  draw();
  document.fonts.ready.then(() => {
    if (!closed()) draw();
  });
  async function write(value) {
    const fallback = q("textarea");
    fallback.hidden = true;
    try {
      await navigator.clipboard.writeText(value);
      msg.textContent = tr("Copiado!", "Copied!");
    } catch {
      fallback.hidden = false;
      fallback.value = value;
      fallback.select();
      msg.textContent = tr("Copie o texto selecionado.", "Copy the selected text.");
    }
  }
  make.onclick = async () => {
    make.disabled = true;
    try {
      const gif = await gifCard(
        puzzle,
        (p) => (msg.textContent = tr("Criando GIF", "Making GIF") + " · " + p + "%"),
        closed,
      );
      if (!gif || closed()) return;
      a.href = url = URL.createObjectURL(gif);
      a.hidden = false;
      make.hidden = true;
      if (!s.reduced) {
        card.hidden = true;
        img.hidden = false;
        img.src = url;
      }
      msg.textContent =
        tr("GIF pronto. Toque em Baixar GIF.", "Ready. Tap Save GIF.") +
        " · " +
        (gif.size / 1e6).toFixed(1) +
        " MB";
      if (!closed()) a.focus({ preventScroll: true });
    } catch {
      make.disabled = false;
      msg.textContent = tr("O GIF falhou. Salve a versão PNG.", "GIF failed. Save the PNG instead.");
    }
  };
  q("[data-do=sl-png]").onclick = () => download(name + ".png", card);
  const wave = q("[data-do=sl-wav]");
  if (s.recording?.tracks === tracks) {
    wave.disabled = true;
    s.recording.ready.then((bytes) => {
      if (closed() || !bytes) return;
      wave.disabled = false;
      wave.onclick = () => download(name + ".wav", new Blob([bytes], { type: "audio/wav" }));
    });
  } else {
    wave.onclick = () =>
      download(
        name + ".wav",
        new Blob([waveFile(albumPCM(tracks, report.seed, report.result.word))], { type: "audio/wav" }),
      );
  }
  q("[data-do=sl-post]").onclick = () => write(copy);
  q("[data-do=sl-alt]").onclick = () => write(alt);
  if (canLink) q("[data-do=sl-link]").onclick = () => write(link);
}
