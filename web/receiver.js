import { albumPCM } from "../src/flight.mjs";
// Standalone optical + audio experiment. Intentionally no game state.
import { movePhoto } from "./move.js";
import { receive, formats } from "./receive.js";
import { locate, checkPixels } from "../src/blind.mjs";
import { reference } from "../src/optics.mjs";
import { labels, encode, deal, ids } from "../src/code.mjs";
import { listen as listenPCM, readWav } from "../src/listen.mjs";
import { waveFile, beat, pickup, compose, rate } from "../src/music.mjs";
import { canHear, hearOne, airLimit } from "./air.js";
import { icon, btn } from "./ui.js";

const q = (sel) => document.querySelector(sel);
const app = q("#app"),
  photo = q("#board");
const site = /^https?:$/.test(location.protocol);
const explicit = new URL(location.href).searchParams.get("lang");
let pt = explicit ? explicit === "pt" : /^pt/i.test(navigator.language);
const tr = (br, en) => (pt ? br : en);
const markImage = new Image();
markImage.src = q("link[rel=icon]").href;
const spell = (w) => w.map((i) => labels[i]).join("");
const fmt = (n) => String(n + 1).padStart(2, "0");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let data = null,
  found = null,
  checked = false,
  result = null,
  selected = 0,
  working = false,
  error = false,
  job = 0;
const audio = new Audio();
let mediaURL = "",
  frame,
  lab = null,
  moved = null;
const number = (n) => n.toLocaleString(pt ? "pt-BR" : "en-US");

async function pixels(img) {
  await img.decode();
  const canvas = document.createElement("canvas");
  const width = (canvas.width = img.naturalWidth),
    height = (canvas.height = img.naturalHeight);
  const c = canvas.getContext("2d", { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  return { width, height, rgba: c.getImageData(0, 0, width, height).data };
}
let original;
async function source() {
  if (original) return original;
  const { width, height, rgba } = await pixels(photo);
  const red = new Uint8Array(width * height);
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4];
  original = { red, width, height };
  return original;
}
function dropAudio() {
  cancelAnimationFrame(frame);
  audio.pause();
  if (mediaURL) {
    audio.removeAttribute("src");
    URL.revokeObjectURL(mediaURL);
    mediaURL = "";
  }
}
function setMessage(m) {
  q(".message").textContent = m;
}
let airJob;
const hearLine = () =>
  btn("air", icon("mic") + tr("Ouvir outro aparelho", "Listen to another device"), "air-launch");
function showAir() {
  if (airJob || working) return;
  pause();
  const dialog = document.createElement("dialog");
  const controller = new AbortController();
  airJob = controller;
  const heading = tr("Pelo <em>ar.</em>", "Over the <em>air.</em>");
  const intro = tr(
    "No outro aparelho, abra o Remix e mude uma nota. Ative o microfone aqui e toque o disco lá desde o início. Este leitor tenta reconhecer a primeira faixa inteira.",
    "Open Remix on a second device and change one note. Start the mic here, then play the record there from the start. The reader looks for the first complete track.",
  );
  const allow = canHear();
  const limit = tr(
    "O microfone fica ativo por até 15 s. A análise ocorre aqui. O leitor descarta o áudio e guarda só as notas na tela.",
    "The mic listens for up to 15 s. Audio is processed here and discarded. Only the notes stay on screen.",
  );
  const unavailable = tr(
    "Este navegador não oferece microfone aqui. Tente em HTTPS ou use Abrir clipe para escolher o WAV.",
    "No microphone access here. Try a secure HTTPS tab or open the WAV instead.",
  );
  const privacy = allow ? limit : unavailable;
  dialog.setAttribute("aria-labelledby", "mic-title");
  dialog.className = "air";
  dialog.innerHTML = `<div class="tag"><i></i>${tr("Experimental · uma faixa", "Experimental · one track")}</div>
     <h2 id="mic-title">${heading}</h2>
     <p class="air-text" role="status">${intro}</p>
     <div class="air-meter" aria-hidden="true">${Array.from({ length: 42 }, () => "<i></i>").join("")}</div>
     <div class="air-time"><span>${tr("Entrada local", "Local input")}</span><code>15 s</code></div>
     <p class="air-privacy">${privacy}</p>
     <div class="actions">${allow ? btn("air-start", icon("mic") + tr("Ativar microfone", "Start mic"), "hot") : ""}${btn("air-end", tr("Fechar", "Close"), "end")}</div>`;
  document.body.append(dialog);
  const el = (s) => dialog.querySelector(s);
  const text = (s) => (el(".air-text").textContent = s);
  const stop = () => {
    controller.abort();
    airJob = null;
    dialog.remove();
    q(".air-launch")?.focus({ preventScroll: true });
  };
  dialog.addEventListener("cancel", () => controller.abort());
  dialog.onclose = stop;
  const bars = [...dialog.querySelectorAll(".air-meter i")],
    levels = bars.map(() => 0);
  let started = false;
  const meter = (time, level) => {
    if (!dialog.open) return;
    if (!started) {
      started = true;
      text(
        tr(
          "Agora dê play no outro aparelho. Deixe a música terminar perto do microfone.",
          "Now press play on the second device. Keep it near the mic until the record ends.",
        ),
      );
      dialog.classList.add("listening");
    }
    levels.push(Math.min(1, Math.max(0, (Math.log10(level + 1e-6) + 4) * 0.34)));
    levels.shift();
    if (!motion.matches) bars.forEach((e, i) => (e.style.height = 4 + levels[i] * 93 + "%"));
    el(".air-time code").textContent = Math.ceil(airLimit - time) + " s";
  };
  function failure(e) {
    const blocked =
      ["NotAllowedError", "SecurityError", "NotFoundError"].includes(e.name) || e.message === "permission";
    text(
      blocked
        ? tr(
            "Sem acesso ao microfone. Você pode abrir o arquivo WAV sem dar permissão.",
            "The mic is unavailable. You can open a WAV without granting permission.",
          )
        : tr(
            "Não ouvi uma faixa completa. Aproxime os aparelhos ou use o arquivo WAV.",
            "No complete track heard. Move the devices closer or open a WAV.",
          ),
    );
    el(".air-time code").textContent = tr("Parado", "Stopped");
    el(".end").textContent = tr("Fechar", "Close");
    el(".hot").textContent = tr("Tentar de novo", "Try again");
    el(".hot").disabled = false;
    dialog.classList.remove("listening");
    started = false;
  }
  dialog.onclick = async (e) => {
    const b = e.target.closest("button");
    if (
      e.target === dialog &&
      !(
        e.clientX >= dialog.getBoundingClientRect().left &&
        e.clientX <= dialog.getBoundingClientRect().right &&
        e.clientY >= dialog.getBoundingClientRect().top &&
        e.clientY <= dialog.getBoundingClientRect().bottom
      )
    )
      return dialog.close();
    if (!b || b.disabled) return;
    if (b.dataset.do === "air-end") {
      controller.abort();
      dialog.close();
      return;
    }
    if (b.dataset.do !== "air-start") return;
    b.disabled = true;
    el(".end").textContent = tr("Parar", "Stop");
    el(".end").focus();
    text(tr("Aguardando permissão do navegador.", "Waiting for permission from the browser."));
    try {
      const track = await hearOne({ signal: controller.signal, onMeter: meter });
      if (controller.signal.aborted || !dialog.open) return;
      const samples = { tracks: [track], pcm: compose(track.word, track.seed), hz: rate, air: true };
      dialog.close();
      await open(null, samples);
    } catch (e) {
      if (dialog.open) {
        if (controller.signal.aborted || e.message === "cancel") dialog.close();
        else failure(e);
      }
    }
  };
  dialog.showModal();
  el(".end").focus();
}

// A delayed mix must not let an earlier reading look like a new verdict.
// Only unlock the controls we locked. A verified photo can already have
// eight deliberately disabled crops.
function busy(on) {
  app.setAttribute("aria-busy", String(on));
  if (on) {
    app
      .querySelectorAll(
        '.bass-lab button, .crop, [data-do="swap-bass"], [data-do="play"], [data-do="move-photo"]',
      )
      .forEach((b) => {
        if (b.disabled) return;
        b.disabled = true;
        b.dataset.mixing = "";
      });
  } else {
    app.querySelectorAll("[data-mixing]").forEach((b) => {
      b.disabled = false;
      delete b.dataset.mixing;
    });
  }
}
function render() {
  document.documentElement.lang = tr("pt-BR", "en");
  const top = site ? "../" : "Double-Take.html";
  const back = top + "?lang=" + tr("pt", "en") + "#mix";
  const act = tr("Abrir clipe", "Open clip");
  const demo = tr("Uma faixa", "One track");
  const listen = data?.air || data?.card ? tr("Recriar som", "Play notes") : tr("Ouvir", "Listen");
  const c = found?.candidates[selected],
    current = data?.tracks[selected];
  const accepted = checked && result !== null;
  const album = data?.tracks.length === 9;
  const title = moved
    ? accepted
      ? tr("Mesmo <em>som.</em>", "Same <em>sound.</em>")
      : tr("Sem <em>confirmação.</em>", "No <em>match.</em>")
    : lab
      ? accepted
        ? tr("O baixo <em>bateu.</em>", "Bass <em>matches.</em>")
        : tr("Outro <em>recorte.</em>", "Different <em>crop.</em>")
      : !found
        ? tr("Onde o logo <em>toca?</em>", "Can you <em>hear</em> the logo?")
        : checked
          ? accepted
            ? tr("Logo <em>confirmado.</em>", "Logo <em>confirmed.</em>")
            : tr("Não <em>confere.</em>", "No <em>match.</em>")
          : album
            ? tr("Nove <em>faixas.</em>", "Nine <em>tracks.</em>")
            : tr("Sinal <em>lido.</em>", "Signal <em>read.</em>");
  const summary = moved
    ? tr(
        "Foto deslocada e salva de novo em JPEG. O leitor compara as nove formas com a foto original. " +
          (accepted
            ? "A música agora indica (" + result.x + ", " + result.y + ")."
            : "O recorte ficou ambíguo."),
        "We moved and re-encoded the photo. The reader matches all nine shapes to the source photo. " +
          (accepted
            ? "The same song now points to (" + result.x + ", " + result.y + ")."
            : "The crop was ambiguous."),
      )
    : lab
      ? tr(
          "Mudou só o baixo. O leitor indicou a faixa " +
            fmt(found.suggested.at) +
            " e a referência " +
            (accepted ? "confirmou o logo." : "rejeitou o recorte."),
          "Only the bass changed. The reader chose track " +
            fmt(found.suggested.at) +
            ". The reference " +
            (accepted ? "confirmed the logo." : "rejected this crop."),
        )
      : !found
        ? tr(
            "Abra uma música, um vídeo ou um cartão do Double Take. O leitor já tem a imagem original. Você traz as notas.",
            "Open a Double Take track, video or puzzle card. The reader starts with the original image. You bring the notes.",
          )
        : checked
          ? accepted
            ? !album
              ? tr(
                  "A referência confirmou o logo no recorte indicado pelas quatro notas.",
                  "The reference confirmed the logo in the crop selected by the four notes.",
                )
              : tr(
                  "A comparação com a referência confirmou o recorte da faixa " + fmt(result.at) + ".",
                  "A separate reference check confirmed the crop from track " + fmt(result.at) + ".",
                )
            : tr(
                "A referência rejeitou essa leitura. Dois erros podem apontar para outro símbolo.",
                "The reference rejected this reading. Two errors can point to a different symbol.",
              )
          : found.suggested
            ? tr(
                (data?.card ? "O alvo impresso " : "A voz grave ") +
                  spell(found.bass) +
                  " indica a faixa " +
                  fmt(found.suggested.at) +
                  " antes da verificação dos pixels. Confira o recorte.",
                (data?.card ? "The printed target " : "The low line ") +
                  spell(found.bass) +
                  " points to track " +
                  fmt(found.suggested.at) +
                  " before the pixel check. See if the crop matches.",
              )
            : data?.card
              ? tr(
                  "As cores das letras e a altura das barras viraram nove faixas. Ouça uma delas e confira os recortes.",
                  "The letter colors and bar heights just became nine tracks. Play one back and check the crops.",
                )
              : data?.air
                ? tr(
                    "Recebi quatro notas e 16 sinos pelo ar. O microfone está desligado. Você pode ouvir uma recriação das notas.",
                    "Four notes and 16 chimes came through. The mic is off. You can play a reconstruction of the notes.",
                  )
                : album
                  ? tr(
                      "O som revelou nove posições possíveis. Compare os recortes com a referência para encontrar o logo.",
                      "Audio revealed nine possible locations. Compare the crops against the reference to find the logo.",
                    )
                  : tr(
                      "O som indicou este recorte antes de consultarmos a referência. Confira se ele é o logo.",
                      "The sound picked this crop before we looked at the reference. Check if it’s the logo.",
                    );
  const low = found?.bass
    ? `<div class="line"><span>${tr("Baixo", "Bass")}</span><b aria-label="${spell(found.bass)}">${found.bass.map((v) => `<i class="n${v}">${labels[v]}</i>`).join("")}</b></div>`
    : "";
  const wave = current
    ? `${low}<div class="line"><span>${tr("Melodia", "Melody")}</span><b aria-label="${spell(c.heard)}">${c.heard.map((v, i) => `<i class="n${v}">${labels[v]}</i>`).join("")}</b></div>
       <div class="line"><span>${tr("16 sinos", "16 chimes")}</span><div class="chimes" aria-label="16">${current.pitches.map((v) => `<i style="height:${23 + v * 14}%"></i>`).join("")}</div></div>
       <div class="line"><span>${tr("Embaralhamento", "Shuffle seed")}</span><code>${found.seed}</code></div>
       <div class="line"><span>${c.corrected === null ? tr("Leitura exata", "Exact match") : tr("Correção na nota ", "Fixed beat ") + (c.corrected + 1)}</span><code>${spell(c.heard)} → ${spell(c.word)}</code></div>`
    : "";
  const verify = tr("Conferir pixels", "Check pixels");
  const controls = found
    ? btn("play", icon("play") + listen, "play") +
      (moved
        ? btn("restore-photo", icon("redo") + tr("Foto original", "Original photo"), "hot")
        : lab
          ? btn("restore-bass", icon("redo") + tr("Som original", "Original sound"), "hot")
          : checked
            ? btn("clear", icon("redo") + tr("Recomeçar", "Start over"), "hot")
            : btn("verify", icon("scan") + verify, "hot"))
    : btn("load", icon("upload") + act, "hot") + (site ? btn("demo", icon("vinyl") + demo, "demo") : "");
  const experiment =
    album && checked && !moved
      ? lab
        ? `<div class="bass-lab">
    <p>${tr("Escolha outro baixo para testar as mesmas nove melodias.", "Choose another bass line to test the same nine melodies.")}</p>
    <div>${lab.options.map((w, i) => `<button data-do="low${i}" aria-pressed="${spell(w) === spell(found.bass)}">${spell(w)}</button>`).join("")}</div></div>`
        : btn("swap-bass", icon("vinyl") + tr("Trocar só o baixo", "Swap only the bass"), "air-launch")
      : "";
  const moveControl =
    checked && !lab && (result || moved)
      ? btn(
          "move-photo",
          icon("image") + (moved ? tr("Mover de novo", "Move again") : tr("Mover a foto", "Move photo")),
          "air-launch",
        )
      : "";
  const albumBtn =
    site && !found && !working
      ? btn("listen-album", icon("disc") + tr("Ler álbum de teste", "Try nine tracks"), "air-launch")
      : "";
  app.innerHTML = `<header><a href="${back}" class="brand">${icon("logo")} Double Take</a><div>${btn("lang", icon("globe") + tr("PT", "EN"), "lang", tr("Switch to English", "Mudar para português"))}<a href="${back}" class="back">${tr("Abrir jogo", "Play game")}${icon("external")}</a></div></header>
    <main>
    <section class="board">
      <div class="caption"><span>${moved ? tr("JPEG deslocado", "Shifted JPEG") : tr("Imagem do desafio", "Challenge image")}</span><span>${photo.naturalWidth} × ${photo.naturalHeight}</span></div>
      <div class="art"><img alt="${tr("Painel de símbolos rosa do desafio", "The original field of pink symbols")}" src="${moved?.image.src ?? photo.src}">
      ${found ? `<div class="locator ${checked && !accepted ? "bad" : accepted && result.at === selected ? "ok" : ""}" style="left:${((c.x + c.w / 2) * 100) / photo.naturalWidth}%;top:${((c.y + c.h / 2) * 100) / photo.naturalHeight}%"></div>` : '<div class="scan"></div>'}
      </div>
      <div class="caption">
        <span>${found ? number(found.count) + " → 9" : tr("Aguardando áudio", "Waiting for sound")}</span>
        <span class="loc">${found ? "X " + c.x + " · Y " + c.y + " / " + c.w + " × " + c.h : tr("Processamento local", "On device")}</span>
      </div>
      ${found ? `<div class="crops">${found.candidates.map((v, i) => `<button class="crop ${i === selected ? "active" : ""} ${accepted && result.at === i ? "good" : ""}" data-do="crop${i}" title="${tr("Faixa ", "Track ") + fmt(i)}" ${checked && accepted && i !== result.at ? "disabled" : ""}><canvas width="120" height="120" aria-hidden="true"></canvas><span>${fmt(i)}</span></button>`).join("")}</div>` : ""}
    </section>
    <section class="content">
       <div class="tag"><i></i>${lab ? tr("Contraprova local", "Local control") : tr("Leitor independente", "Blind receiver")}</div>
       <h1>${title}</h1>
       <p>${summary}</p>
       ${found ? `<div class="readout">${wave}</div>` : ""}
       <div class="actions">${controls}</div>
       ${!found && !working ? `<div class="reader-extra">${albumBtn}${hearLine()}</div>` : lab ? experiment : `<div class="reader-extra">${experiment}${moveControl}</div>`}
       <input type="file" hidden accept="${formats}">
       <p class="message" role="status">${working ? tr("Lendo as notas…", "Reading notes…") : error ? tr("Não foi possível ler o clipe. Use o WAV inteiro do jogo.", "Couldn’t read this clip. Try the full WAV from the game.") : !found ? tr("WAV, MP4, GIF ou PNG do jogo · Até 20 MB / 60 s", "Game WAV, MP4, GIF or PNG · Up to 20 MB / 60 s") : ""}</p>
    </section></main>
    <footer><details><summary>${tr("Como verificar sem o recibo do Jev", "How to check without the Jev receipt")}</summary>
      <p>${tr("O leitor não carrega respostas do jogo. Dois sinos marcam o começo. Ele mede as frequências de quatro notas, repetidas duas vezes, e de outros 16 sinos que identificam o embaralhamento. Com a imagem original ele recalcula as nove formas mais incomuns. As notas escolhem uma fileira em cada um dos quatro arranjos. Com até uma nota trocada, só uma forma coincide em pelo menos três fileiras.", "The receiver loads no saved answers. Two bells mark the start. It measures four pitches twice and 16 higher chimes that identify the shuffle. From the original pixels it rebuilds the nine most unusual shapes. The four notes each select a row in a different layout. With at most one changed note, only one shape matches at least three rows.")}</p>
      <p>${tr("No álbum, o baixo repete quatro notas de referência em cada disco. O cartão tem as mesmas quatro letras coloridas no alto. O leitor compara as duas vozes e sugere uma faixa antes de ver a referência visual. Ao trocar o baixo, uma nova síntese passa pelo leitor do início ao fim.", "The low line repeats four target notes on every record. The printed card uses the four colors at the top. The reader compares the two voices and proposes a track before checking the reference. Swapping the bass resynthesizes the full album and runs the receiver again.")}</p>
      <p>${tr("Com dois erros pode surgir um resultado falso. Só ao pedir a comparação o leitor consulta a referência. Isso testa o código e não autentica uma execução no servidor. Os remixes foram construídos localmente.", "Two wrong notes can produce a false match. The reader only uses the separate reference when you ask for a check. This tests the code, not the authenticity of a server run. Remixes are local.")}</p>
      <p>${tr("Um cartão do jogo também é uma partitura. As cores das 36 letras representam nove melodias. A altura das 16 barras roxas representa o embaralhamento. Abra o GIF ou o PNG inteiro e ouça o que está escrito.", "A puzzle card doubles as a musical score. The colors of the 36 printed letters carry the nine melodies. The 16 violet bar heights carry the shuffle. Open the complete GIF or PNG to hear the notes.")}</p>
      <p>${tr("Para testar, salve o WAV do Remix. Troque outra nota, salve de novo e compare os dois arquivos. A leitura de vídeos depende dos formatos do navegador.", "Save a WAV in Remix, change another note and save again. Compare the two files here. Video support depends on browser codecs.")}</p>
    </details><span>${tr("Seu arquivo fica no aparelho", "Your file stays on this device")}</span></footer>`;
  if (found) {
    const crops = app.querySelectorAll(".crop canvas");
    found.candidates.forEach(({ x, y, w, h }, i) => {
      const pen = crops[i].getContext("2d"),
        scale = 101 / Math.max(w, h);
      pen.drawImage(
        moved?.image ?? photo,
        x,
        y,
        w,
        h,
        (120 - scale * w) / 2,
        (120 - scale * h) / 2,
        w * scale,
        h * scale,
      );
    });
  }
  busy(working);
  q("input").onchange = (e) => {
    if (e.target.files.length) open(e.target.files[0]);
  };
}
async function open(file, captured) {
  const id = ++job;
  dropAudio();
  lab = null;
  moved = null;
  data = null;
  found = null;
  error = false;
  working = true;
  result = null;
  checked = false;
  selected = 0;
  render();
  try {
    const blob = await file;
    const [{ red, width, height }, samples] = await Promise.all([source(), captured ?? receive(blob)]);
    if (id !== job) return;
    const reading = locate(red, width, height, samples.tracks);
    if (samples.card)
      samples.pcm = albumPCM(
        samples.tracks.map((x) => x.word),
        reading.seed,
        reading.bass,
      );
    data = samples;
    found = reading;
    selected = reading.suggested?.at ?? 0;
    setTrack();
  } catch {
    if (id === job) {
      error = true;
      data = null;
      found = null;
    }
  }
  if (id === job) {
    working = false;
    render();
  }
}
function pause() {
  cancelAnimationFrame(frame);
  audio.pause();
  const b = q(".play");
  if (b)
    b.innerHTML =
      icon("play") + (data?.air || data?.card ? tr("Recriar som", "Play notes") : tr("Ouvir", "Listen"));
  app.querySelectorAll(".line .on").forEach((el) => el.classList.remove("on"));
}
function play() {
  if (!audio.paused) return pause();
  const start = data.tracks[selected].start;
  const b = q(".play");
  audio.currentTime = start;
  b.innerHTML = icon("pause") + tr("Parar", "Stop");
  audio.play().catch(() => {
    pause();
    setMessage(tr("Áudio indisponível.", "Audio unavailable."));
  });
  const step = () => {
    const t = audio.currentTime - start;
    if (t >= 8.9 * beat || audio.paused) return pause();
    const phase = (t - pickup) / beat;
    if (!motion.matches) {
      app
        .querySelectorAll(".line b i")
        .forEach((e, i) => e.classList.toggle("on", i % 4 === Math.floor(phase) % 4));
      app
        .querySelectorAll(".chimes i")
        .forEach((e, i) => e.classList.toggle("on", i === Math.floor(phase * 2)));
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
function setTrack() {
  dropAudio();
  mediaURL = URL.createObjectURL(new Blob([waveFile(data.pcm, data.hz)], { type: "audio/wav" }));
  audio.src = mediaURL;
}
async function swapBass(index) {
  if (!found || found.candidates.length !== 9 || working) return;
  const action = ++job;
  working = true;
  busy(true);
  pause();
  setMessage(tr("Mixando e lendo o áudio…", "Mixing and reading audio…"));
  await new Promise((resolve) => setTimeout(resolve, 28));
  if (action !== job) return;
  try {
    const originalSet = lab ?? {
      data,
      found,
      selected,
      result,
      options: ids.map((i) => encode(deal(found.seed).rounds, i)),
    };
    const pick = index ?? ((found.suggested?.id ?? selected) + 1) % 9;
    const r = originalSet.found;
    const words = r.candidates.map((t) => t.heard);
    const raw = albumPCM(words, r.seed, originalSet.options[pick]);
    // A real round trip through PCM16, not a lookup on a button index.
    const { pcm, hz } = readWav(waveFile(raw)),
      tracks = listenPCM(pcm, hz, true);
    const next = locate(original.red, original.width, original.height, tracks);
    if (!next.suggested || next.candidates.some((c, i) => spell(c.heard) !== spell(words[i]))) throw Error();
    const ref = await pixels(markImage);
    if (action !== job) return;
    result = checkPixels(original.red, original.width, reference(ref.rgba, ref.width, ref.height), next);
    data = { tracks, pcm, hz };
    found = next;
    lab = originalSet;
    selected = next.suggested.at;
    checked = true;
    working = false;
    setTrack();
    render();
    q('[data-do="low' + pick + '"]')?.focus({ preventScroll: true });
    setMessage(tr("Teste local com nove melodias inalteradas.", "Local test with all nine leads unchanged."));
    play();
  } catch {
    if (action === job) setMessage(tr("Não consegui concluir o teste.", "Could not finish the test."));
  } finally {
    if (action === job) {
      working = false;
      busy(false);
    }
  }
}
async function shiftImage() {
  if (working || lab || !data || !found || !checked) return;
  pause();
  working = true;
  busy(true);
  const id = ++job;
  const base = moved?.base ?? { found, result, selected };
  setMessage(tr("Comparando as nove formas…", "Comparing nine shapes…"));
  try {
    const image = await movePhoto(photo, base.found.icons);
    const ref = await pixels(markImage);
    if (job !== id) return;
    const view = locate(image.red, image.width, image.height, data.tracks, base.found.icons);
    const confirmed = checkPixels(image.red, image.width, reference(ref.rgba, ref.width, ref.height), view);
    moved = { image: image.image, base };
    found = view;
    result = confirmed;
    selected = confirmed?.at ?? view.suggested?.at ?? 0;
    working = false;
    render();
    q('[data-do="move-photo"]')?.focus({ preventScroll: true });
    setMessage(tr("Locais referentes à cópia de teste.", "Coordinates refer to the test copy."));
  } catch {
    if (job === id) setMessage(tr("Não consegui ler a cópia.", "Could not read this copy."));
  } finally {
    if (id === job) {
      working = false;
      busy(false);
    }
  }
}
app.onclick = async (e) => {
  const id = e.target.closest("button")?.dataset.do;
  if (!id) return;
  if (id === "load") q("input").click();
  if (id === "air") showAir();
  if (id === "move-photo") return shiftImage();
  if (id === "restore-photo" && moved) {
    ++job;
    working = false;
    pause();
    ({ found, result, selected } = moved.base);
    moved = null;
    render();
    q('[data-do="move-photo"]')?.focus({ preventScroll: true });
    return;
  }
  if (id === "swap-bass" && checked && !lab && !moved) return swapBass();
  if (/^low[0-8]$/.test(id) && lab) return swapBass(Number(id.at(-1)));
  if (id === "restore-bass" && lab) {
    ++job;
    working = false;
    pause();
    ({ data, found, selected, result } = lab);
    lab = null;
    setTrack();
    render();
    q('[data-do="swap-bass"]')?.focus({ preventScroll: true });
    return;
  }
  if (id === "listen-album" && !working)
    open(
      fetch("./Hidden-Tracks.wav").then((r) => {
        if (r.ok) return r.blob();
        throw Error();
      }),
    );
  if (id === "demo" && !working)
    open(
      fetch("./One-Wrong-Note.wav").then((r) => {
        if (r.ok) return r.blob();
        throw Error();
      }),
    );
  if (id === "lang") {
    pause();
    pt = !pt;
    render();
  }
  if (id === "clear") {
    ++job;
    working = false;
    lab = null;
    moved = null;
    error = false;
    checked = false;
    result = null;
    dropAudio();
    found = null;
    data = null;
    render();
  }
  if (id === "play" && found) play();
  if (id.startsWith("crop") && found) {
    pause();
    const index = Number(id.at(-1));
    if (lab) return swapBass(found.candidates[index].id);
    selected = index;
    render();
  }
  if (id === "verify" && found) {
    const idBefore = job;
    pause();
    try {
      const ref = await pixels(markImage);
      if (idBefore !== job) return;
      result = checkPixels(original.red, original.width, reference(ref.rgba, ref.width, ref.height), found);
      checked = true;
      if (result) selected = result.at;
      render();
    } catch {
      setMessage(tr("Erro ao comparar.", "Could not check the reference."));
    }
  }
};
document.ondragover = (e) => {
  e.preventDefault();
  document.body.classList.add("drag");
};
document.ondragleave = (e) => {
  if (!e.relatedTarget) document.body.classList.remove("drag");
};
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  if (!airJob && e.dataTransfer.files?.length) open(e.dataTransfer.files[0]);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
photo
  .decode()
  .then(render)
  .catch(() => (app.textContent = tr("Imagem ilegível", "Unreadable image")));
