import { offerDownload } from "./portable.js";
import { videoCode } from "./video-code.js";
import { lab } from "./lab.js";
import { inputs } from "./inputs.js";
import { paintCrop } from "./lens.js";
import { labels } from "../src/code.mjs";
import { recover } from "../src/remix.mjs";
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
  const { tr, report, icon, btn, live, escape } = s;
  const { input, location, check, result, reading, evidence } = report;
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
      <li><b>${tr("Guarde o som", "Keep the sound")}</b><p>${tr("Salve o WAV e mude o nome, se quiser. Zere as teclas. Abra o arquivo em Abrir GIF, WAV… O jogo reconhece as notas pelo som após dois sinos. Você também pode arrastar um clipe sobre o disco.", "Save the WAV and rename it if you like. Reset the keys, then use Open GIF, WAV… or drop it on the record. The game hears the notes after two little bells. All processing stays here.")}</p></li>
      <li><b>${tr("Tente sem olhar", "Try it by ear")}</b><p>${tr("Gire o disco com o dedo ou use 1 a 4 para trocar notas. No Eco, repita as sequências com A, B e C. Você também pode seguir as luzes em silêncio.", "Scrub the record with your finger or press 1–4 to change notes. In Echo, repeat the pattern with A, B and C. You can follow the lights in silence, too.")}</p></li>
    </ol><div class="note">${tr("Até 20 MB e 60 segundos. WAV de 16 bits ou clipe com áudio compatível com seu navegador. Nada sai do aparelho.", "Up to 20 MB and 60 seconds. 16-bit WAV or a clip your browser can decode. No files leave your device.")} ${live ? tr("As notas originais vêm de uma única requisição salva do Jev. Os remixes são seus.", "The original notes come from one saved Jev request. The remixes are yours.") : ""}</div>
    <p>${tr("Na Faixa secreta, escolha Desafiar. O cartão em PNG ou GIF também é partitura. Quem abrir a imagem inteira no Remix poderá ouvir as nove faixas. Para testar em dois aparelhos, abra o leitor no segundo, escolha Ouvir outro aparelho e toque um disco no primeiro.", "In Hidden track, choose Share. Your GIF or PNG is a score. Open the full image in Remix to hear all nine tracks. For a two-device test, choose Listen to another device in the reader, then play a record here.")}</p>
    <div class="links">${btn("show", icon("vinyl") + tr("Show do Biti", "Biti Live"))}${btn("dig", icon("disc") + tr("Faixa secreta", "Hidden track"))}${!s.packet.archive ? link("example/Receiver.html?lang=" + tr("pt", "en"), tr("Leitor independente", "Blind receiver"), icon) : ""}${btn("proof", tr("Ver prova", "View proof") + icon("next"))}${btn("match", tr("Jogar com as imagens", "Play the visual rounds") + icon("next"))}</div>`;
    return;
  }
  if (type === "about") {
    root.innerHTML =
      opener(tr("Música a quatro mãos.", "Play a duet."), "Double Take / 5.0") +
      `
      <p>${tr("No desafio de Zach, o Jev procura o logo da TypeSafe. No Dueto, cada resposta vira uma nota. Apague duas e confira o recorte. Apague uma terceira e junte sua nota ao trio.", "Zach challenged us to find the TypeSafe logo with Jev. In Duet, each answer plays a note. Erase two and check the crop. Erase one more and add a note of your own.")}</p>
      <ol>
        <li><b>${tr("A busca", "The hunt")}</b><p>${tr("O código isola formas cor-de-rosa e compara cada silhueta com a mais parecida. As nove mais incomuns entram no jogo.", "The code isolates pink shapes and compares each silhouette to its nearest neighbor. The nine most unusual make the cut.")}</p></li>
        <li><b>${tr("O truque", "The trick")}</b><p>${tr("Em quatro arranjos, cada par de símbolos só divide a mesma linha uma vez. Então três respostas certas bastam para descobrir seu símbolo e localizar um erro. Com duas mentiras, essa garantia acaba.", "Across four layouts, any two symbols share a row exactly once. Three right answers are enough to identify the symbol and locate a mistake. Two lies break the guarantee.")}</p></li>
        <li><b>${tr("A segunda leitura", "The second look")}</b><p>${tr("Com o Jev, uma requisição reúne quatro escolhas de linha, uma caixa de localização e uma pergunta de presença. Para aceitar o resultado, o código também compara o recorte com a referência oficial.", "One Jev request combines four row choices, one bounding box and a presence check. Before accepting the result, the code also compares the crop against the official mark.")}</p></li>
      </ol>
      <div class="note">${live ? tr("Este arquivo reproduz uma resposta salva do Jev.", "This file replays a saved Jev response.") : tr("Este arquivo mostra uma execução local, sem chamadas ao Jev. O jogo também funciona sem internet.", "This file shows a local run with zero Jev calls. The game works offline too.")}</div>
      ${s.packet.cinema ? `<p>${tr("Em Filme, toque em Trocar solista. O jogo compara um quadro do vídeo com as doze tiras do Jev. Escolha um disco e ouça quais notas mudariam.", "In Film, choose Swap soloist. The game matches one movie frame to Jev’s twelve strips. Pick a disc and hear which notes would change.")}</p>` : ""}
      <p>${tr("Em Dueto, abra Regras para tocar as nove formas. Ao acertar, bata o ritmo com o Biti. Em Passar a vez, o GIF vira uma partitura que seu amigo pode ouvir no Remix.", "In Duet, tap Rules to play the nine shapes. After a correct pick, drum along with Biti. Pass the beat as a GIF a friend can hear in Remix.")}</p>
    <div class="links">${btn("show", icon("vinyl") + tr("Show do Biti", "Biti Live"))}${btn("echo", icon("game") + tr("Jogar Eco", "Play Echo"))}${btn("dig", icon("disc") + tr("Faixa secreta", "Hidden track"))}${btn("notes", icon("vinyl") + tr("Como ler o som", "How to read the song"))}${btn("proof", tr("Testar uma troca", "Try changing a row") + icon("next"))}${link(challenge, tr("Desafio no X", "Challenge on X"), icon)}
      ${!s.packet.archive ? '<a class="offline-get" href="example/Double-Take.html" download="Double-Take.html">' + icon("save") + tr("Baixar jogo leve · sem vídeo", "Download game · no video") + "</a>" : ""}
      ${s.packet.edition ? `<button type="button" class="portable-film">${icon("save")}${tr("Incluir os dois filmes", "Include both films")}</button>` : ""}</div>
      <div class="portable-label" role="status"></div>`;
    offerDownload(root, s);
    return;
  }
  const f = (x) => x.toFixed(3).replace(".", tr(",", "."));
  const saved = live ? "Jev" : "Local";
  const source = live
    ? tr("Jev · 1 requisição salva", "Jev · 1 saved request")
    : tr("Visão local · sem Jev", "Local vision · no Jev");
  const note = live
    ? tr(
        "O Jev escolheu quatro linhas e marcou o logo numa grade 3 × 3. O jogo localiza esse recorte na foto. Suas trocas ficam neste aparelho.",
        "Jev chose four rows and marked the logo in a 3 × 3 grid. The game maps that crop back to the photo. Your edits stay on this device.",
      )
    : tr(
        "A busca local escolheu as linhas pelas silhuetas e conferiu a posição pela semelhança dos pixels, sem chamar o Jev.",
        "Local vision picked the rows by shape and checked the position by pixel similarity, without calling Jev.",
      );
  const caption = (kind, label) => `<div class="pf-crop pf-${kind}">
    <canvas aria-hidden="true" width="1" height="1"></canvas>
    <span><b>${label}</b><span class="pf-coords"></span></span>
  </div>`;
  root.innerHTML =
    opener(tr("Engane o código.", "Fool the code."), source) +
    `
    <div class="pf-grid">
      <div class="pf-scene" aria-busy="true">
        <button type="button" class="pf-lens" disabled>
          <span class="pf-map" aria-hidden="true">
            <canvas class="pf-field" width="${input.width}" height="${input.height}"></canvas>
            <svg><line/></svg>
            <i class="pf-fixed"></i><i class="pf-point"></i>
          </span>
          <span class="pf-pair" hidden aria-hidden="true"><canvas width="1" height="1"></canvas><canvas width="1" height="1"></canvas></span>
          <span class="pf-caption" aria-live="polite"></span>
        </button>
        <div class="pf-strip">${caption("picked", tr("Código", "Code"))}${caption("saved", saved)}</div>
      </div>
      <div class="pf-controls">
        <h3>${recent?.track ? tr("Sua faixa ", "Your track ") + escape(recent.track) : recent?.simulation ? tr("Sua simulação de linhas", "Your row simulation") : recent ? tr("Seu remix", "Your remix") : tr("Uma troca passa. E duas?", "One change passes. Two?")}</h3>
        ${recent ? `<p class="session-word">${saved} · <b>${word(reading.rows, " ")}</b>　${tr("Inicial", "Start")} · <b>${word(recent.word, " ")}</b></p>` : ""}
        <div class="proof-tools">
          <div class="bits" role="group" aria-label="${tr("Trocar respostas", "Change answers")}">${reading.rows.map((_, k) => btn("change" + k, "", "")).join("")}</div>
          ${btn("reset-word", icon("redo"), "reset", tr("Restaurar respostas salvas", "Restore saved answers"))}
        </div>
        <div class="pf-trials" role="group" aria-label="${tr("Simular trocas no código do logo", "Simulate changes to the logo code")}">
          ${btn("trial1", tr("1 troca", "1 change"))}
          ${btn("trial2", tr("2 trocas", "2 changes"))}
        </div>
        <div class="verdict" role="status" aria-atomic="true"></div>
      </div>
    </div>
    ${s.album ? btn("album-back", icon("back") + tr("Voltar ao álbum", "Back to album"), "pf-return") : ""}
    <p class="pf-note">${note}</p>
    ${recent?.track ? `<p class="small">${tr("O baixo repete o alvo. A melodia toca sua faixa. Para testar outro baixo nessa mesma partida, abra o WAV do seu álbum no leitor.", "The bass repeats the target. The lead plays your track. To try a different bass on this same round, open your album’s WAV in the receiver.")}</p>` : ""}
    ${btn("inputs", icon("image") + tr("Ver as 14 imagens", "Inspect all 14 images") + icon("next"), "inspect")}
    <details><summary>${tr("Dados da execução", "Run details")}${icon("more")}</summary>
      <dl>
        ${live ? `<dt>${tr("Modelo", "Model")}</dt><dd>${escape(evidence.model)}</dd>` : ""}
        <dt>${tr("Imagem original", "Original image")}</dt><dd>${input.width} × ${input.height} px</dd>
        <dt>${tr("Recorte salvo", "Saved crop")}</dt><dd>${location.w} × ${location.h} px</dd>
        <dt>${tr("Respostas salvas", "Saved responses")}</dt><dd>${reading.rows.map((i) => labels[i]).join(" · ")}</dd>
        <dt>${tr("Código do símbolo", "Symbol code")}</dt><dd>${result.word.map((i) => labels[i]).join(" · ")}</dd>
        ${live ? `<dt>${tr("Confiança por fileira", "Row confidence")}</dt><dd>${reading.rows.map((_, i) => Math.round(evidence.answers["row" + (i + 1)].confidence * 100) + "%").join(" · ")}</dd>` : ""}
        <dt>${tr("Correlação do logo", "Logo correlation")}</dt><dd>${f(check.best)}</dd>
        <dt>${tr("Segunda maior", "Runner-up")}</dt><dd>${f(check.runnerUp)}</dd>
        <dt>${tr("Semente", "Seed")}</dt><dd>${report.seed}</dd>
        ${live ? `<dt>Noul</dt><dd>${f(evidence.answers.present.noul)}</dd><dt>Box</dt><dd>${evidence.answers.where.confidence == null ? "—" : f(evidence.answers.where.confidence)}</dd>` : ""}
      </dl>
      <p class="small">${tr("A correlação mede a semelhança dos pixels, de −1 a 1. As coordenadas marcam o canto superior esquerdo de cada recorte. O desvio mede a distância entre os centros. O replay foi desacelerado para visualização.", "Correlation measures pixel similarity from −1 to 1. Coordinates mark the top left of each crop. Distance is measured between their centers. The replay is slowed down for viewing.")}</p>
      <div class="checksum">SHA-256 · ${input.puzzle}</div>
    </details>
    <div class="links">${!s.packet.archive ? link("example/Receiver.html?lang=" + tr("pt", "en"), tr("Leitor · demo do disco original", "Receiver · original disc demo"), icon) : ""}${btn("hunt", icon("play") + tr("Rever busca", "Replay search"))}${btn("json", icon("save") + tr("Baixar JSON", "Save JSON"))}${btn("save-image", icon("image") + tr("Salvar resultado original", "Save original result"))}</div>`;
  compare(root, s, recent);
}

function word(values, separator = "") {
  return values.map((i) => labels[i]).join(separator);
}

// Trials start from the symbol’s code, even when the saved answer already
// needed correction. Preserve the player's first slip when there is one.
function trials(canonical, input) {
  const edits = canonical.map((v, i) => v !== input[i]);
  const oneSlip = edits.filter(Boolean).length === 1;
  const first = oneSlip ? edits.indexOf(true) : 2;
  const one = canonical.slice();
  one[first] = oneSlip ? input[first] : (canonical[first] + 1) % 3;
  const second = (first + 2) % 4;
  const two = one.slice();
  two[second] = (canonical[second] + 2) % 3;
  return [one, two];
}

function compare(root, s, recent) {
  const { report, tr, icon, download } = s;
  const { input, reading, candidates, result } = report;
  const saved = candidates[reading.spatial];
  const q = (sel) => root.querySelector(sel);
  const scene = q(".pf-scene"),
    lens = q(".pf-lens"),
    pair = q(".pf-pair"),
    caption = q(".pf-caption");
  const exportImage = q('[data-do="save-image"]'),
    buttons = [...root.querySelectorAll(".bits button")];
  const line = q(".pf-map line"),
    point = q(".pf-point"),
    verdict = q(".verdict");
  let previousId = null,
    values = (recent?.word ?? reading.rows).slice(),
    photo = null,
    enlarged = false;
  const examples = trials(result.word, values);
  const presets = [...root.querySelectorAll(".pf-trials button")];

  function mark(pin, box, edge) {
    const x = ((box.x + box.w / 2) / input.width) * 100 + "%";
    const y = ((box.y + box.h / 2) / input.height) * 100 + "%";
    pin.style.left = x;
    pin.style.top = y;
    line.setAttribute("x" + edge, x);
    line.setAttribute("y" + edge, y);
  }
  function crop(selector, zoom, box) {
    q(selector + " .pf-coords").textContent = `X ${box.x} · Y ${box.y}`;
    if (!photo) return;
    paintCrop(q(selector + " canvas"), photo, box);
    paintCrop(pair.children[zoom], photo, box);
  }
  function update() {
    buttons.forEach((b, k) => {
      const letter = labels[values[k]];
      b.textContent = letter;
      b.classList.toggle("edited", values[k] !== result.word[k]);
      b.title = tr("Trocar resposta ", "Change answer ") + (k + 1) + " · " + letter;
      b.setAttribute("aria-label", b.title);
    });
    const code = word(values);
    presets.forEach((b, i) => b.setAttribute("aria-pressed", String(code === word(examples[i]))));
    const pick = recover(report, values);
    // A rejection deliberately has no accepted location. Its candidate is
    // still real and belongs on the map, even for a perfect decoy code.
    const box = candidates[pick.id],
      at = pick.corrected;
    if (previousId !== pick.id) {
      if (previousId !== null && photo && !enlarged && !s.reduced) {
        point.animate([{ boxShadow: "0 0 0 2px white" }, { boxShadow: "0 0 0 12px transparent" }], {
          duration: 320,
          easing: "ease-out",
        });
      }
      previousId = pick.id;
      mark(point, box, 2);
      crop(".pf-picked", 0, box);
    }
    const distance = Math.round(
      Math.hypot(box.x + box.w / 2 - saved.x - saved.w / 2, box.y + box.h / 2 - saved.y - saved.h / 2),
    );
    const title = pick.accepted
      ? at === null
        ? tr("Logo confirmado", "Logo confirmed")
        : tr(`Letra ${at + 1} corrigida`, `Letter ${at + 1} fixed`)
      : tr("Recusado", "Rejected");
    const reason = pick.accepted
      ? tr("Posição e referência conferem.", "Location and reference match.")
      : pick.spatial
        ? tr("A referência não confere.", "The reference does not match.")
        : tr(`Outro símbolo, a ${distance} px do alvo.`, `Different symbol, ${distance} px off target.`);
    verdict.classList.toggle("failed", !pick.accepted);
    verdict.innerHTML = `${icon(pick.accepted ? "check" : "close")}
      <span><strong>${title}</strong><b>${code} → ${word(pick.word)}</b>${reason}
      <span class="pf-sr">${tr("Posição do código", "Code position")} X ${box.x}, Y ${box.y}. ${tr("Posição salva", "Saved position")} X ${saved.x}, Y ${saved.y}.</span></span>`;
  }
  buttons.forEach((button, k) => {
    button.onclick = () => {
      values[k] = (values[k] + 1) % 3;
      update();
    };
  });
  presets.forEach((button, i) => {
    button.onclick = () => {
      values = examples[i].slice();
      update();
    };
  });
  q('[data-do="reset-word"]').onclick = () => {
    values = reading.rows.slice();
    update();
  };
  exportImage.onclick = () => {
    if (!photo) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 1164;
    film({ ...s, photo })(canvas, duration);
    download("double-take.png", canvas);
  };

  function zoom(expanded) {
    enlarged = expanded;
    pair.hidden = !expanded;
    q(".pf-map").style.visibility = expanded ? "hidden" : "";
    caption.innerHTML = expanded
      ? icon("scan") + tr("Ver mapa", "Show map")
      : icon("expand") + tr("Ampliar", "Enlarge");
  }
  lens.onclick = () => {
    if (photo) return zoom(!enlarged);
    const replacement = new Image();
    replacement.src = s.packet.puzzle;
    load(replacement);
  };
  async function load(image) {
    scene.setAttribute("aria-busy", "true");
    lens.disabled = exportImage.disabled = true;
    caption.textContent = tr("Abrindo imagem…", "Loading image…");
    try {
      await image.decode();
      if (!root.isConnected) return;
      if (image.naturalWidth !== input.width || image.naturalHeight !== input.height)
        throw Error("Unexpected image dimensions");
      q(".pf-field").getContext("2d").drawImage(image, 0, 0);
      photo = image;
      previousId = null;
      crop(".pf-saved", 1, saved);
      update();
      zoom(false);
      exportImage.disabled = false;
    } catch {
      photo = null;
      caption.textContent = tr("Imagem indisponível · Tentar de novo", "Image unavailable · Retry");
    }
    scene.classList.toggle("pf-ready", !!photo);
    scene.setAttribute("aria-busy", "false");
    lens.disabled = false;
  }
  mark(q(".pf-fixed"), saved, 1);
  crop(".pf-saved", 1, saved);
  update();
  load(s.photo);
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
