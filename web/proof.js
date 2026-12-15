import { videoCode } from "./video-code.js";
import { lab } from "./lab.js";
import { inputs } from "./inputs.js";
import { decode, labels } from "../src/code.mjs";
import { film, duration } from "./film.js";

function opener(title, tag) {
  return `<div class="eyebrow"><i class="pulse"></i>${tag}</div><h2 id="dialog-title">${title}</h2>`;
}
function link(url, label, icon) {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}${icon("external")}</a>`;
}
const challenge = "https://x.com/prodnotgod/status/2132626327610278035";
const imageURL = "https://pbs.twimg.com/media/HZicDELakAAsa1W.jpg?name=orig";

export function modalBody(root, type, s, recent) {
  const { tr, report, icon, btn, live, escape, download } = s;
  const { input, location, check, result, reading, deck, evidence } = report;
  if (type === "inputs") return inputs(root, s);
  if (type === "video") {
    videoCode(root, s);
    return;
  }
  if (type === "lab") {
    lab(root, s);
    return;
  }
  if (type === "original") {
    manual(root, s);
    return;
  }
  if (type === "notes") {
    const word = reading.rows.map((i) => labels[i]).join(" · ");
    root.innerHTML =
      opener(tr("A música guarda o logo.", "The song holds a logo."), live ? "Jev · " + word : word) +
      `
    <p>${tr("Cada nota escolhe uma fileira. Ao fundo, 16 sinos guardam o embaralhamento. O leitor independente reconstrói tudo a partir do áudio e da imagem.", "Each note picks a row. Behind it, 16 chimes carry the shuffle. The blind receiver rebuilds the board from sound and pixels.")}</p>
    <ol>
      <li><b>${tr("Mude uma nota", "Change one note")}</b><p>${tr("Cada par de símbolos aparece junto só uma vez. Três respostas certas bastam. Com dois erros, outro símbolo vence e a posição salva denuncia a troca.", "Two symbols share a row only once. Three correct picks are enough. With two errors a different symbol wins, but the saved location catches it.")}</p></li>
      <li><b>${tr("Guarde o som", "Keep the sound")}</b><p>${tr("Salve o WAV e mude o nome, se quiser. Zere as teclas. Em Ler clipe, escolha esse arquivo. O jogo reconhece as notas pelo som após dois sinos. Você também pode arrastar um clipe sobre o disco.", "Save the WAV and rename it if you like. Reset the keys, then use Open clip or drop it on the record. The game hears the notes after two little bells. All processing stays here.")}</p></li>
      <li><b>${tr("Tente sem olhar", "Try it by ear")}</b><p>${tr("Gire o disco com o dedo ou use 1 a 4 para trocar notas. No Eco, repita as sequências com A, B e C. Você também pode seguir as luzes em silêncio.", "Scrub the record with your finger or press 1–4 to change notes. In Echo, repeat the pattern with A, B and C. You can follow the lights in silence, too.")}</p></li>
    </ol><div class="note">${tr("Até 20 MB e 60 segundos. WAV de 16 bits ou clipe com áudio compatível com seu navegador. Nada sai do aparelho.", "Up to 20 MB and 60 seconds. 16-bit WAV or a clip your browser can decode. No files leave your device.")} ${live ? tr("As notas originais vêm de uma única requisição salva do Jev. Os remixes são seus.", "The original notes come from one saved Jev request. The remixes are yours.") : ""}</div>
    <p>${tr("Na Faixa secreta, escolha Desafiar. O cartão em PNG ou GIF também é partitura. Quem abrir a imagem inteira no Remix poderá ouvir as nove faixas. Para testar em dois aparelhos, abra o leitor no segundo, escolha Ouvir outro aparelho e toque um disco no primeiro.", "In Hidden track, choose Share. Your GIF or PNG is a score. Open the full image in Remix to hear all nine tracks. For a two-device test, choose Listen to another device in the reader, then play a record here.")}</p>
    <div class="links">${btn("show", icon("vinyl") + tr("Show do Biti", "Biti Live"))}${btn("dig", icon("disc") + tr("Faixa secreta", "Hidden track"))}${!s.packet.archive ? link("example/Receiver.html?lang=" + tr("pt", "en"), tr("Leitor independente", "Blind receiver"), icon) : ""}${btn("proof", tr("Ver prova", "View proof") + icon("next"))}${btn("match", tr("Jogar com as imagens", "Play the visual rounds") + icon("next"))}</div>`;
    return;
  }
  if (type === "about") {
    root.innerHTML =
      opener(tr("Um erro de folga.", "One mistake to spare."), "Double Take") +
      `
      <p>${tr("O desafio de Zach é encontrar o logo da TypeSafe com o Jev. Aqui, você também pode fazer o papel do modelo.", "Zach’s challenge is to find the TypeSafe logo with Jev. Here you can also take the model’s seat.")}</p>
      <ol>
        <li><b>${tr("A busca", "The hunt")}</b><p>${tr("O código isola formas cor-de-rosa e compara cada silhueta com a mais parecida. As nove mais incomuns entram no jogo.", "The code isolates pink shapes and compares each silhouette to its nearest neighbor. The nine most unusual make the cut.")}</p></li>
        <li><b>${tr("O truque", "The trick")}</b><p>${tr("Em quatro arranjos, cada par de símbolos só divide a mesma linha uma vez. Então três respostas certas bastam para descobrir seu símbolo e localizar um erro. Com duas mentiras, essa garantia acaba.", "Across four layouts, any two symbols share a row exactly once. Three right answers are enough to identify the symbol and locate a mistake. Two lies break the guarantee.")}</p></li>
        <li><b>${tr("A segunda leitura", "The second look")}</b><p>${tr("Com o Jev, uma requisição reúne quatro escolhas de linha, uma caixa de localização e uma pergunta de presença. Para aceitar o resultado, o código também compara o recorte com a referência oficial.", "One Jev request combines four row choices, one bounding box and a presence check. Before accepting the result, the code also compares the crop against the official mark.")}</p></li>
      </ol>
      <div class="note">${live ? tr("Este arquivo reproduz uma resposta salva do Jev.", "This file replays a saved Jev response.") : tr("Este arquivo mostra uma execução local, sem chamadas ao Jev. O jogo também funciona sem internet.", "This file shows a local run with zero Jev calls. The game works offline too.")}</div>
      <p>${tr("No Eco, você ganha três estrelas por acertar sem repetir, duas se repetir a sequência ou errar uma nota e uma se precisar de outra tentativa. As nove faixas formam seu álbum.", "In Echo, earn three stars for a clean first try, two for a replay or a single slip, one after a retry. Nine tracks make your album.")}</p>
    <div class="links">${btn("show", icon("vinyl") + tr("Show do Biti", "Biti Live"))}${btn("echo", icon("game") + tr("Jogar Eco", "Play Echo"))}${btn("dig", icon("disc") + tr("Faixa secreta", "Hidden track"))}${btn("notes", icon("vinyl") + tr("Como ler o som", "How to read the song"))}${btn("proof", tr("Testar uma troca", "Try changing a row") + icon("next"))}${link(challenge, tr("Desafio no X", "Challenge on X"), icon)}
      ${!s.packet.archive ? '<a class="offline-get" href="example/Double-Take.html" download="Double-Take.html">' + icon("save") + tr("Baixar jogo offline", "Download offline game") + "</a>" : ""}</div>`;
    return;
  }
  const f = (x) => x.toFixed(3).replace(".", tr(",", "."));
  const source = live ? escape(evidence.model) : tr("Visão local", "Local vision");
  const note = live
    ? tr(
        "Replay de uma resposta salva do Jev. As quatro escolhas, a localização e a presença vieram de uma única requisição.",
        "Replay of a saved Jev response. Four choices, a box and a presence check came from one request.",
      )
    : tr(
        "Sem chamadas ao Jev. Esta busca local usou silhuetas para escolher as linhas e correlação de pixels para conferir o resultado.",
        "Zero Jev calls. This local run used silhouettes to pick the rows and pixel correlation to verify the result.",
      );
  root.innerHTML =
    opener(tr("Prova da busca", "Search evidence"), source) +
    `
    <p>${note}</p>
    <div class="finding"><canvas width="156" height="156" aria-hidden="true"></canvas>
      <div><strong>X ${location.x} · Y ${location.y}</strong><span>${location.w} × ${location.h} px &nbsp; / &nbsp; ${input.width} × ${input.height} px</span></div></div>
    <h3>${recent?.track ? tr("Sua faixa ", "Your track ") + recent.track : recent ? tr("Seu remix", "Your remix") : tr("Mude uma resposta.", "Change one answer.")}</h3>
    ${recent ? `<p class="session-word">${live ? "Jev" : tr("Original", "Original")} · <b>${reading.rows.map((i) => labels[i]).join(" ")}</b>　${tr("Você", "You")} · <b>${recent.word.map((i) => labels[i]).join(" ")}</b></p>` : ""}
    <p>${tr("Toque nas letras para trocar uma linha. Depois, tente mudar duas. A posição na imagem decide se o resultado passa.", "Tap a letter to change one row. Then try changing two. The spot in the image decides whether the result passes.")}</p>
    <div class="proof-tools"><div class="bits"></div>${btn("reset-word", icon("redo"), "reset", tr("Restaurar", "Restore"))}</div>
    <div class="verdict" aria-live="polite"></div>
    ${recent?.track ? `<p class="small">${tr("O baixo repete o alvo. A melodia toca sua faixa. No leitor, confira o álbum e troque só o baixo para fazer a seleção mudar de lugar.", "The bass repeats the target. The lead plays your track. Check the album in the receiver and swap just the bass to move the selection.")}</p>` : ""}
    ${btn("inputs", icon("image") + tr("Ver as 14 imagens", "Inspect all 14 images") + icon("next"), "inspect")}
    <details><summary>${tr("Dados da execução", "Run details")}${icon("more")}</summary>
      <dl>
        <dt>${tr("Respostas salvas", "Saved responses")}</dt><dd>${reading.rows.map((i) => labels[i]).join(" · ")}</dd>
        <dt>${tr("Código do símbolo", "Symbol code")}</dt><dd>${result.word.map((i) => labels[i]).join(" · ")}</dd>
        ${live ? `<dt>${tr("Confiança por fileira", "Row confidence")}</dt><dd>${reading.rows.map((_, i) => Math.round(evidence.answers["row" + (i + 1)].confidence * 100) + "%").join(" · ")}</dd>` : ""}
        <dt>${tr("Correlação do logo", "Logo correlation")}</dt><dd>${f(check.best)}</dd>
        <dt>${tr("Segunda maior", "Runner-up")}</dt><dd>${f(check.runnerUp)}</dd>
        <dt>${tr("Semente", "Seed")}</dt><dd>${report.seed}</dd>
        ${live ? `<dt>Noul</dt><dd>${f(evidence.answers.present.noul)}</dd><dt>Box</dt><dd>${evidence.answers.where.confidence == null ? "—" : f(evidence.answers.where.confidence)}</dd>` : ""}
      </dl>
      <p class="small">${tr("A correlação mede a semelhança dos pixels, de −1 a 1. As coordenadas partem do canto superior esquerdo. O replay foi desacelerado para visualização.", "Correlation measures pixel similarity from −1 to 1. Coordinates start at the top left. The replay is slowed down for viewing.")}</p>
      <div class="checksum">SHA-256 · ${input.puzzle}</div>
    </details>
    <div class="links">${!s.packet.archive ? link("example/Receiver.html?lang=" + tr("pt", "en"), tr("Leitor independente", "Blind receiver"), icon) : ""}${btn("hunt", icon("play") + tr("Rever busca", "Replay search"))}${btn("json", icon("save") + tr("Baixar JSON", "Save JSON"))}${btn("save-image", icon("image") + tr("Salvar imagem", "Save image"))}</div>`;
  const c = root.querySelector("canvas").getContext("2d");
  const { x, y, w, h } = location;
  c.imageSmoothingEnabled = false;
  c.fillStyle = "black";
  c.fillRect(0, 0, 156, 156);
  const r = 125 / Math.max(w, h);
  c.drawImage(s.photo, x, y, w, h, (156 - w * r) / 2, (156 - h * r) / 2, w * r, h * r);
  const buttons = root.querySelector(".bits"),
    verdict = root.querySelector(".verdict");
  let values = recent?.word?.slice() ?? reading.rows.slice();
  function update() {
    buttons.innerHTML = values
      .map((v, k) =>
        btn(
          "change" + k,
          labels[v],
          v !== reading.rows[k] ? "edited" : "",
          tr("Trocar resposta ", "Change answer ") + (k + 1) + " · " + labels[v],
        ),
      )
      .join("");
    const pick = decode(deck.rounds, values);
    const okay = pick.id === reading.spatial,
      at = pick.corrected;
    verdict.classList.toggle("failed", !okay);
    verdict.innerHTML =
      icon(okay ? "check" : "close") +
      "<span>" +
      (!okay
        ? tr(
            "Recusado. O código aponta para outro símbolo.",
            "Rejected. The decoded symbol is in a different location.",
          )
        : at === null
          ? tr("Tudo confere. As quatro linhas estão certas.", "All four rows agree with the image.")
          : tr(
              `O mesmo logo. Corrigimos a ${at + 1}ª resposta de ${labels[values[at]]} para ${labels[pick.word[at]]}.`,
              `Same logo. Answer ${at + 1} corrected from ${labels[values[at]]} to ${labels[pick.word[at]]}.`,
            )) +
      "</span>";
  }
  buttons.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const k = Number(b.dataset.do.at(-1));
    values[k] = (values[k] + 1) % 3;
    update();
    buttons.children[k].focus({ preventScroll: true });
  };
  root.querySelector('[data-do="reset-word"]').onclick = () => {
    values = reading.rows.slice();
    update();
  };
  root.querySelector('[data-do="save-image"]').onclick = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 1164;
    film(s)(canvas, duration);
    download("double-take.png", canvas);
  };
  update();
}

function manual(root, s) {
  const { tr, report, photo, btn, icon, audio } = s;
  const { input, location } = report;
  const { width, height } = input;
  const { x, y, w, h } = location;
  root.innerHTML =
    opener(tr("Consegue achar?", "Can you spot it?"), width + " × " + height + " PX") +
    `
    <p>${tr("Mova a lupa e toque no logo da TypeSafe. No teclado, use as setas e Enter.", "Move the lens and tap the TypeSafe logo. You can also use the arrow keys and Enter.")}</p>
    <canvas tabindex="0" width="${width}" height="${height}" role="application" aria-label="${tr("Procure o símbolo na imagem", "Find the symbol in the image")}"></canvas>
    <div class="feedback" aria-live="polite"></div>
    <div class="links">${btn("locate", icon("scan") + tr("Mostrar logo", "Show logo"))}${link(imageURL, tr("JPEG original", "Original JPEG"), icon)}</div>`;
  const canvas = root.querySelector("canvas"),
    c = canvas.getContext("2d");
  let u = width / 2,
    v = height / 2,
    done = false,
    attempts = 0,
    down = null;
  const feed = root.querySelector(".feedback"),
    show = root.querySelector('[data-do="locate"]');
  function draw(lens = true) {
    c.drawImage(photo, 0, 0);
    if (!lens) return;
    const r = Math.min(176, width * 0.17, height * 0.25),
      color = done ? "#ddff84" : "#fff";
    const mx = u < width / 2 ? Math.max(u + r * 1.6, r + 10) : Math.min(u - r * 1.6, width - r - 10);
    const my = Math.min(height - r - 10, Math.max(r + 10, v));
    c.strokeStyle = color;
    c.lineWidth = 5;
    c.beginPath();
    c.arc(u, v, 25, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(u + (mx > u ? 25 : -25), v);
    c.lineTo(mx, my);
    c.stroke();
    c.beginPath();
    c.arc(mx, my, r, 0, Math.PI * 2);
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle = "#09080c";
    c.fillRect(mx - r, my - r, 2 * r, 2 * r);
    c.imageSmoothingEnabled = false;
    c.drawImage(photo, u - 43, v - 43, 86, 86, mx - r, my - r, 2 * r, 2 * r);
    c.lineWidth = 3;
    c.strokeRect(mx - r * 0.34, my - r * 0.4, r * 0.68, r * 0.8);
    c.restore();
  }
  function finish(manual) {
    done = true;
    u = x + w / 2;
    v = y + h / 2;
    feed.textContent =
      (manual ? tr("Acertou!", "You found it!") : tr("Aqui está.", "Here it is.")) + `  X ${x}  ·  Y ${y}`;
    if (manual) audio.play("hit");
    draw();
    show.innerHTML = icon("redo") + tr("Tentar de novo", "Try again");
  }
  function test() {
    attempts++;
    if (u >= x - 4 && u <= x + w + 4 && v >= y - 4 && v <= y + h + 4) finish(true);
    else {
      audio.play("click");
      feed.textContent = tr("Continue procurando. Tentativas", "Keep looking. Attempts") + " · " + attempts;
      draw();
    }
  }
  function point(e) {
    const box = canvas.getBoundingClientRect();
    u = Math.max(0, Math.min(width, ((e.clientX - box.left) * width) / box.width));
    v = Math.max(0, Math.min(height, ((e.clientY - box.top) * height) / box.height));
    draw();
  }
  canvas.onpointerdown = (e) => {
    if (done) return;
    canvas.setPointerCapture(e.pointerId);
    down = { x: e.clientX, y: e.clientY };
    point(e);
  };
  canvas.onpointermove = (e) => {
    if (!done) point(e);
  };
  canvas.onpointercancel = () => (down = null);
  canvas.onpointerup = (e) => {
    if (!down || done) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) {
      point(e);
      test();
    }
    down = null;
  };
  canvas.onkeydown = (e) => {
    if (done) return;
    const d = e.shiftKey ? 28 : 5;
    if (e.key === "Enter") {
      test();
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    u = Math.max(0, Math.min(width, u + (e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0)));
    v = Math.max(0, Math.min(height, v + (e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0)));
    draw();
  };
  show.onclick = () => {
    if (!done) {
      finish(false);
      return;
    }
    done = false;
    attempts = 0;
    u = width / 2;
    v = height / 2;
    feed.textContent = "";
    show.innerHTML = icon("scan") + tr("Mostrar logo", "Show logo");
    draw(false);
  };
  draw(false);
}
