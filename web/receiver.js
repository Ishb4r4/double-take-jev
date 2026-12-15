import { albumPCM } from "../src/flight.mjs";
// Standalone optical + audio experiment. Intentionally no game state.
import { movePhoto } from "./move.js";
import { receive, formats } from "./receive.js";
import { scan, locateTracks, checkPixels } from "../src/blind.mjs";
import { locateCut } from "../src/trace.mjs";
import { cutPCM, narrow } from "../src/cut.mjs";
import { toMosaic } from "../src/mosaic.mjs";
import { bits, cutLineup, beatSuffix } from "../src/duet.mjs";
import { suiteStart } from "../src/suite.mjs";
import { toChimes } from "../src/chimes.mjs";
import { reference } from "../src/optics.mjs";
import { labels, encode, deal, ids } from "../src/code.mjs";
import { listen as listenPCM, readWav } from "../src/listen.mjs";
import { waveFile, beat, pickup, loopSeconds, compose, rate } from "../src/music.mjs";
import { canHear, hearOne, airLimit } from "./air.js";
import { icon, btn } from "./ui.js";

const q = (sel) => document.querySelector(sel);
const app = q("#app"),
  photo = q("#board");
const site = /^https?:$/.test(location.protocol);
const explicit = new URL(location.href).searchParams.get("lang");
let pt = explicit ? explicit === "pt" : /^pt/i.test(navigator.language);
const tr = (br, en) => (pt ? br : en);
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
// The separate reference is decoded only in response to a check. A
// user inspecting an ambiguous crop cannot silently turn it into a vote.
async function checkMark(red, width, reading) {
  const mark = new Image();
  mark.src = q("link[rel=icon]").href;
  const ref = await pixels(mark);
  return checkPixels(red, width, reference(ref.rgba, ref.width, ref.height), reading);
}
function readCut(board, cut) {
  const view = locateCut(board, cut);
  if (view.candidates.length === 3) view.candidates = cutLineup(cut.seed, cut.word, view.candidates);
  return view;
}
function locateSignal({ red, width, height }, samples, baseline) {
  const board = scan(red, width, height, baseline);
  return samples.cut ? readCut(board, samples.cut) : locateTracks(board, samples.tracks);
}
function canVerify() {
  return found && (!data.cut || found.candidates.length === 1);
}
function playerLabel() {
  return data?.air || data?.card || data?.printed ? tr("Recriar som", "Play notes") : tr("Ouvir", "Listen");
}

// Each proposal and each optional verdict belongs to exactly one take.
// Switching takes neither checks a proposal nor carries over a previous vote.
function useScene(i) {
  data.scene = i;
  data.cut = data.suite[i];
  ({ found, result, checked, selected } = data.scenes[i]);
  setTrack();
}
function sceneList() {
  const title = tr("Cenas do clipe", "Clip scenes");
  return `<div class="scene-list" role="group" aria-label="${title}">${data.scenes
    .map((scene, i) => {
      const { word } = data.suite[i];
      const state = scene.checked ? (scene.result ? "match" : "miss") : "";
      const verdict =
        state === "match"
          ? tr("Confirmado", "Confirmed")
          : state === "miss"
            ? tr("Rejeitado", "Rejected")
            : "";
      const n = word.filter((v) => v !== null).length;
      const label =
        tr("Cena ", "Scene ") +
        (i + 1) +
        " · " +
        n +
        (n === 1 ? tr(" nota", " note") : tr(" notas", " notes")) +
        (verdict ? " · " + verdict : "");
      return `<button data-do="scene${i}" aria-pressed="${data.scene === i}" aria-label="${label}" class="${state}">
      <span>${fmt(i)}</span><b aria-hidden="true">${word.map((v) => `<i class="${v === null ? "gap" : "hit"}"></i>`).join("")}</b>
      ${state ? `<small>${state === "match" ? "✓" : "×"}</small>` : ""}
    </button>`;
    })
    .join("")}</div>`;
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
    "Abra Dueto ou Remix no outro aparelho. Ative o microfone aqui e toque lá desde o início. O leitor procura uma única faixa de 4,32 s.",
    "Open Duet or Remix on another device. Start the mic here and play the music there from the beginning. The reader listens for one 4.32-second take.",
  );
  const allow = canHear();
  const limit = tr(
    "Até 15 s de escuta local. O áudio é descartado sem ser salvo ou enviado. Ao tocar de novo, você ouve as notas recriadas.",
    "Up to 15 seconds of local listening. Mic audio is discarded without being saved or sent. Replay uses synthesized notes.",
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
    q('[data-do="air"]')?.focus({ preventScroll: true });
  };
  dialog.addEventListener("cancel", () => controller.abort());
  dialog.onclose = stop;
  const bars = [...dialog.querySelectorAll(".air-meter i")];
  let started = false;
  const meter = (time) => {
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
    // The display is a clock, never a trace of the microphone signal.
    if (!motion.matches)
      bars.forEach((e, i) => (e.style.height = i < (time / airLimit) * bars.length ? "74%" : "8%"));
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
      const samples = track.cut
        ? { cut: track.cut, pcm: cutPCM(track.cut.word, track.cut.seed), hz: rate, air: true }
        : { tracks: [{ ...track, start: 0 }], pcm: compose(track.word, track.seed), hz: rate, air: true };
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
function prefixMatches({ word, seed }, beats) {
  return narrow(
    seed,
    word.map((v, i) => (i < beats ? v : null)),
  );
}
function readout(c, current) {
  const { cut } = data;
  const { bass, seed } = found;
  const melody = cut?.word ?? c.heard;
  const pitches = cut?.hard
    ? toMosaic(seed).map((n, i) => (melody[(i >> 2) % 4] === null ? null : n))
    : cut
      ? toChimes(seed)
      : current.pitches;
  const total = pitches.filter((n) => n !== null).length;
  const count = cut?.hard ? total + "/32" : String(total);
  const tones = count + tr(" sinos", " chimes");
  const drums = data.rhythm
    ? `<div class="line"><span>${tr("Batuque", "Drum taps")}</span><div class="drum-taps" role="img" aria-label="${data.rhythm
        .split("")
        .map((n) => (n === "1" ? tr("batida", "hit") : tr("pausa", "rest")))
        .join(", ")}">${[...data.rhythm].map((n) => `<i class="tap-${n}"></i>`).join("")}</div></div>`
    : "";
  const notes = (title, values) => {
    const desc = values.map((v) => labels[v] ?? tr("pausa", "rest")).join(" · ");
    return `<div class="line"><span>${title}</span><b role="img" aria-label="${desc}">${values.map((v) => `<i class="${v === null ? "rest" : "n" + v}">${labels[v] ?? "–"}</i>`).join("")}</b></div>`;
  };
  let detail;
  if (cut) {
    // Reveal the exact intersection size after each heard note. Never
    // display a removed pitch, even when only one candidate remains.
    const remaining = [ids.length];
    melody.forEach((v, i) => {
      if (v !== null) remaining.push(prefixMatches(cut, i + 1).length);
    });
    detail = `<div class="line choices"><span>${tr("Possibilidades", "Possibilities")}</span><code>${remaining.join(" → ")}</code></div>`;
  } else {
    detail = `<div class="line"><span>${c.corrected === null ? tr("Leitura exata", "Exact match") : tr("Correção na nota ", "Fixed beat ") + (c.corrected + 1)}</span><code>${spell(c.heard)} → ${spell(c.word)}</code></div>`;
  }
  const target = data.card ? tr("Alvo impresso", "Printed target") : tr("Baixo", "Bass");
  return `<div class="readout">${bass ? notes(target, bass) : ""}${data.parts ? notes(tr("Voz 1", "Solo 1"), data.parts[0]) + notes(tr("Voz 2", "Solo 2"), data.parts[1]) : ""}${notes(data.parts ? tr("Juntas", "Together") : tr("Melodia", "Melody"), melody)}
       <div class="line"><span>${tones}</span><div class="chimes ${cut?.hard ? "parity" : ""}" role="img" aria-label="${tones}">${pitches.map((v) => (v === null ? '<i class="gap"></i>' : `<i style="height:${23 + v * 14}%"></i>`)).join("")}</div></div>
       ${drums}
       <div class="line"><span>${tr("Embaralhamento", "Shuffle seed")}</span><code>${seed}</code></div>
       ${detail}</div>`;
}
function pin(c, state) {
  return `<div class="locator ${state}" style="left:${((c.x + c.w / 2) * 100) / photo.naturalWidth}%;top:${((c.y + c.h / 2) * 100) / photo.naturalHeight}%"></div>`;
}
function crops(matched) {
  if (!found?.candidates.length) return "";
  return `<div class="crops">${found.candidates
    .map((v, i) => {
      const label = data.cut ? (found.candidates.length === 3 ? labels[i] : fmt(v.id)) : fmt(i);
      const kind = data.cut ? tr("Símbolo ", "Symbol ") : tr("Faixa ", "Track ");
      const desc = kind + label + " · X " + v.x + ", Y " + v.y;
      return `<button class="crop ${i === selected ? "active" : ""} ${matched === i ? "good" : ""}" data-do="crop${i}" title="${desc}" aria-label="${desc}" aria-pressed="${i === selected}" ${matched >= 0 && i !== matched ? "disabled" : ""}><canvas width="120" height="120" aria-hidden="true"></canvas><span>${label}</span></button>`;
    })
    .join("")}</div>`;
}
function cutText(n, accepted) {
  if (checked)
    return accepted
      ? [
          tr("Logo <em>confirmado.</em>", "Logo <em>confirmed.</em>"),
          tr(
            "O som indicou uma única forma. A referência confirmou o mesmo recorte.",
            "The music narrowed it to one shape. The reference confirmed that crop.",
          ),
        ]
      : [
          tr("Recorte <em>rejeitado.</em>", "Crop <em>rejected.</em>"),
          tr(
            "As notas apontaram para outra forma. A referência vetou o recorte. Nenhum outro foi escolhido.",
            "The notes pointed to a different shape. The reference vetoed the crop. No substitute was chosen.",
          ),
        ];
  if (n === 0)
    return [
      tr("Notas em <em>conflito.</em>", "Conflicting <em>notes.</em>"),
      tr(
        "Nenhuma forma cabe em todas as fileiras ouvidas. O leitor manteve as notas e rejeitou a proposta.",
        "No shape fits every row we heard. The reader kept the notes and rejected the proposal.",
      ),
    ];
  if (n === 1)
    return [
      tr("Uma <em>possibilidade.</em>", "One <em>possibility.</em>"),
      tr(
        "Só um símbolo aparece em todas as fileiras ouvidas. Confira se ele é o logo.",
        "Only one symbol belongs to every row we heard. Check whether it’s the logo.",
      ),
    ];
  if (n === 3)
    return [
      tr("Restaram <em>três.</em>", "Three <em>remain.</em>"),
      tr(
        "Uma nota escolhe uma fileira. Toque nos recortes para comparar. Falta outra nota para decidir.",
        "One note picks a row. Tap the crops to compare them. It takes another note to decide.",
      ),
    ];
  return [
    tr("Nove <em>possíveis.</em>", "Nine <em>possibilities.</em>"),
    tr(
      "Ouvi os 16 sinos e quatro pausas. Todos os símbolos continuam possíveis. Toque nos recortes para explorar.",
      "I heard 16 chimes and four rests. Every symbol is still possible. Tap a crop to explore.",
    ),
  ];
}

function render() {
  document.documentElement.lang = tr("pt-BR", "en");
  const top = site ? "../" : "Double-Take.html";
  const back = top + "?lang=" + tr("pt", "en") + (data?.cut ? "#cut" : "#mix");
  const act = tr("Abrir clipe", "Open clip");
  const demo = tr("Uma faixa", "One track");
  const listen = playerLabel();
  const inFilm = Boolean(data?.suite);
  const next = inFilm && data.scene < data.suite.length - 1;
  const ticket = data?.parts ? checked && result && bits(data.parts[1]) : data?.cut && bits(data.cut.word);
  const finishInGame = ticket && !next && found.candidates.length > 1;
  const invite =
    ticket && found.candidates.length
      ? `<a class="rests-link ${finishInGame ? "hot" : ""}" href="${back}-${ticket}${beatSuffix(data.rhythm)}" title="${tr("Use as pausas e o batuque na melodia do jogo.", "Apply the rests and any drum taps to the game’s melody.")}">${icon("game")}${data.parts ? tr("Jogar com a segunda nota", "Play the second note") : tr("Jogar com estas pausas", "Play these rests")}</a>`
      : "";
  const cut = data?.cut;
  const c = found?.candidates[selected],
    current = data?.tracks?.[selected];
  const accepted = checked && result !== null;
  const matched = accepted ? (result.at ?? 0) : -1;
  const album = data?.tracks?.length === 9;
  const photoOnly = album && !found.bass;
  const count = found?.candidates.length;
  const cutCopy = cut && cutText(count, accepted);
  const title = moved
    ? accepted
      ? tr("Mesmo <em>som.</em>", "Same <em>sound.</em>")
      : tr("Sem <em>confirmação.</em>", "No <em>match.</em>")
    : lab
      ? accepted
        ? tr("O baixo <em>bateu.</em>", "Bass <em>matches.</em>")
        : tr("Outro <em>recorte.</em>", "Different <em>crop.</em>")
      : cut
        ? cutCopy[0]
        : photoOnly && checked
          ? accepted
            ? tr("Pela <em>foto.</em>", "Photo <em>only.</em>")
            : tr("Sem <em>confirmação.</em>", "No <em>match.</em>")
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
      : cut
        ? data?.parts && !checked
          ? tr(
              "As duas vozes do arquivo formam o par que toca no final. Os pixels vão confirmar o recorte?",
              "Both solos in the file match the pair at the end. Will the pixels confirm that crop?",
            )
          : cutCopy[1]
        : photoOnly
          ? checked
            ? accepted
              ? tr(
                  "A referência localizou o logo apenas pela foto. Nenhuma faixa foi indicada pelo som.",
                  "The reference located the logo from the photo alone. The audio selected no track.",
                )
              : tr("A conferência da foto foi inconclusiva.", "The photo check was inconclusive.")
            : data.card
              ? tr(
                  "O cartão contém nove melodias sem alvo impresso. A conferência usará apenas a foto.",
                  "This card has nine melodies and no printed target. A check will use the photo alone.",
                )
              : tr(
                  "Ouvi nove melodias sem um baixo identificável. A conferência usará apenas a foto.",
                  "I heard nine melodies without a clear bass line. A check will use the photo alone.",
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
  const verify = photoOnly ? tr("Só pela foto", "Check photo only") : tr("Conferir pixels", "Check pixels");
  const clear = (style) => btn("clear", icon("redo") + tr("Recomeçar", "Start over"), style);
  const turnPage = next
    ? btn("scene-next", icon("next") + tr("Próxima cena", "Next scene"), "hot scene-next")
    : "";
  const controls = found
    ? btn("play", icon("play") + listen, "play") +
      (moved
        ? btn("restore-photo", icon("redo") + tr("Foto original", "Original photo"), "hot")
        : lab
          ? btn("restore-bass", icon("redo") + tr("Som original", "Original sound"), "hot")
          : checked || !canVerify()
            ? turnPage || (finishInGame ? invite : clear("hot"))
            : btn("verify", icon("scan") + verify, "hot"))
    : btn("load", icon("upload") + act, "hot") + (site ? btn("demo", icon("vinyl") + demo, "demo") : "");
  const experiment =
    album && !photoOnly && checked && !moved
      ? lab
        ? `<div class="bass-lab">
    <p>${tr("Escolha outro baixo para testar as mesmas nove melodias.", "Choose another bass line to test the same nine melodies.")}</p>
    <div>${lab.options.map((w, i) => `<button data-do="low${i}" aria-pressed="${spell(w) === spell(found.bass)}">${spell(w)}</button>`).join("")}</div></div>`
        : btn("swap-bass", icon("vinyl") + tr("Trocar só o baixo", "Swap only the bass"), "air-launch")
      : "";
  const moveControl =
    checked && !lab && !photoOnly && !inFilm && (result || moved)
      ? btn(
          "move-photo",
          icon("image") + (moved ? tr("Mover de novo", "Move again") : tr("Mover a foto", "Move photo")),
          "air-launch",
        )
      : "";
  const cutBtn = site
    ? btn("listen-cut", icon("note") + tr("Testar duas notas", "Try two notes"), "air-launch cut-demo")
    : "";
  const reset = finishInGame || next || (canVerify() && !checked) ? clear("air-launch") : "";
  const albumBtn =
    site && !found && !working
      ? btn("listen-album", icon("disc") + tr("Ler álbum de teste", "Try nine tracks"), "air-launch")
      : "";
  app.innerHTML = `<header><a href="${back}" class="brand">${icon("logo")} Double Take</a><div>${btn("lang", icon("globe") + tr("PT", "EN"), "lang", tr("Switch to English", "Mudar para português"))}<a href="${back}" class="back">${tr("Abrir jogo", "Play game")}${icon("external")}</a></div></header>
    <main>
    <section class="board">
      <div class="caption"><span>${moved ? tr("JPEG deslocado", "Shifted JPEG") : tr("Imagem do desafio", "Challenge image")}</span><span>${photo.naturalWidth} × ${photo.naturalHeight}</span></div>
      <div class="art"><img alt="${tr("Painel de símbolos rosa do desafio", "The original field of pink symbols")}" src="${moved?.image.src ?? photo.src}">
      ${!found ? '<div class="scan"></div>' : c ? pin(c, checked && !accepted ? "bad" : accepted && matched === selected ? "ok" : "") : found.candidates.map((v) => pin(v, "option")).join("")}
      </div>
      <div class="caption">
        <span>${found ? number(found.count) + " → 9" + (cut ? " → " + count : "") : tr("Aguardando áudio", "Waiting for sound")}</span>
        <span class="loc">${c ? "X " + c.x + " · Y " + c.y + " / " + c.w + " × " + c.h : cut ? (count ? tr("Explore os recortes", "Explore the crops") : tr("Sem proposta", "No proposal")) : tr("Processamento local", "On device")}</span>
      </div>
      ${crops(matched)}
    </section>
    <section class="content ${inFilm ? "film-mode" : ""}">
       <div class="tag"><i></i>${inFilm ? tr("Cena ", "Scene ") + (data.scene + 1) + "/" + data.suite.length + " · " : data?.parts ? tr("Dueto · ", "Duet · ") : cut?.hard ? tr("Corte total · ", "Hard mute · ") : cut ? "Cut Two · " : ""}${lab ? tr("Contraprova local", "Local control") : tr("Leitor independente", "Blind receiver")}</div>
       ${inFilm ? sceneList() : ""}
       ${data?.printed ? `<p class="printed-source">${tr("Partitura · som recriado", "Printed score · audio recreated")}</p>` : ""}
       ${data?.air ? `<p class="air-source printed-source">${tr("Microfone desligado · som recriado", "Mic off · audio recreated")}</p>` : ""}
       <h1>${title}</h1>
       <p role="status">${summary}</p>
       ${data?.pictureOnly ? `<p class="picture-only">${tr("Somente imagem. Não foi possível conferir o áudio do vídeo. A reprodução recria as notas impressas.", "Picture only. The video audio could not be checked. Playback recreates the printed notes.")}</p>` : ""}
       ${found ? readout(c, current) : ""}
       <div class="actions">${controls}</div>
       ${!found && !working ? `<div class="reader-extra">${cutBtn}${albumBtn}${hearLine()}</div>` : lab ? experiment : `<div class="reader-extra">${experiment}${moveControl}${finishInGame ? "" : invite}${reset}</div>`}
       <input type="file" hidden accept="${formats}">
       <p class="message" role="status">${working ? tr("Lendo as notas…", "Reading notes…") : error === "duet" ? tr("Não consegui verificar as duas vozes. Use o WAV inteiro do dueto de 8,64 s.", "Couldn’t verify the two solos. Use the whole 8.64 s duet WAV.") : error === "beats" ? tr("Faltam sinos para recuperar o baralho. Deixe dois tempos inteiros.", "Too few chimes to recover the shuffle. Leave two beats intact.") : error ? tr("Não foi possível ler o clipe. Use o WAV inteiro do jogo.", "Couldn’t read this clip. Try the full WAV from the game.") : !found ? tr("WAV, MP4, GIF ou PNG do jogo · Até 20 MB / 60 s", "Game WAV, MP4, GIF or PNG · Up to 20 MB / 60 s") : ""}</p>
    </section></main>
    <footer><details><summary>${tr("Como verificar sem o recibo do Jev", "How to check without the Jev receipt")}</summary>
      <p>${tr("O leitor não carrega respostas do jogo. Dois sinos marcam o começo. Ele mede as frequências de quatro notas, repetidas duas vezes, e de outros 16 sinos que identificam o embaralhamento. Com a imagem original ele recalcula as nove formas mais incomuns. As notas escolhem uma fileira em cada um dos quatro arranjos. Com até uma nota trocada, só uma forma coincide em pelo menos três fileiras.", "The receiver loads no saved answers. Two bells mark the start. It measures four pitches twice and 16 higher chimes that identify the shuffle. From the original pixels it rebuilds the nine most unusual shapes. The four notes each select a row in a different layout. With at most one changed note, only one shape matches at least three rows.")}</p>
      <p>${tr("Em Cut Two, os dois acordes iniciais mudam. Cada pausa deixa a busca como estava. Uma nota reduz a lista a três símbolos. Duas notas bastam para propor um recorte. Se alguma nota contradizer as outras, a lista fica vazia e o leitor para.", "Cut Two opens with two different chords. A rest leaves the search unchanged. One note narrows the field to three symbols. Two notes give one crop to check. Conflicting notes leave no candidates and the reader stops.")}</p>
      <p>${tr("Num clipe de quatro cenas, cada cena tem sua própria leitura. As barras acesas indicam onde há notas. A, B e C identificam opções para explorar. O convite leva as pausas e o batuque, se houver, para a melodia do jogo.", "Each scene in a four-part clip gets its own reading. Lit bars mark the notes. A, B and C are choices to explore. Invitations carry the rests and any drum taps to the game’s melody.")}</p>
      <p>${tr("Nas três primeiras cenas do filme, 16 sinos extras permitem reconstruir o baralho mesmo quando dois tempos somem por inteiro. As lacunas no gráfico mostram onde houve silêncio. No final a banda volta. Só uma nota da melodia toca, então a decisão é sua. O batuque dos jogadores viaja separado e não participa da busca.", "The first three scenes use 16 extra chimes to recover the shuffle after two whole beats go silent. Gaps in the graph are silent. In the finale the band returns. One lead note plays, so you get to choose. Players’ drum patterns have no effect on the search.")}</p>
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
    const [image, samples] = await Promise.all([source(), captured ?? receive(blob, { cuts: true })]);
    if (id !== job) return;
    if (samples.suite) {
      const board = scan(image.red, image.width, image.height);
      const scenes = samples.suite.map((cut) => {
        const proposal = readCut(board, cut);
        return { found: proposal, selected: proposal.suggested ? 0 : -1, checked: false, result: null };
      });
      data = { ...samples, scenes, offset: suiteStart(samples.pcm, samples.hz) };
      useScene(0);
    } else {
      const reading = locateSignal(image, samples);
      if (samples.card)
        samples.pcm = albumPCM(
          samples.tracks.map((x) => x.word),
          reading.seed,
          reading.bass,
        );
      data = samples;
      found = reading;
      selected = samples.cut && !reading.suggested ? -1 : (reading.suggested?.at ?? 0);
      setTrack();
    }
  } catch (e) {
    if (id === job) {
      error = e.message === "Too few intact beats" ? "beats" : e.message === "encore" ? "duet" : true;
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
  q(".live-steps")?.remove();
  cancelAnimationFrame(frame);
  audio.pause();
  const b = q(".play");
  if (b) b.innerHTML = icon("play") + playerLabel();
  app.querySelectorAll(".line .on").forEach((el) => el.classList.remove("on"));
}
function play() {
  if (!audio.paused) return pause();
  const start = data.cut ? 0 : data.tracks[selected].start;
  const duration = data.suite ? loopSeconds : data.cut ? data.pcm.length / data.hz : 8.9 * beat;
  const playback = mediaURL;
  // A visual replay of the first phrase. Count only the rows heard so
  // far. This overlay has no role in selection or the reference check.
  let shown;
  const animateCut = data.cut && found.candidates.length && !checked && !motion.matches;
  const trace = animateCut ? document.createElement("div") : null;
  if (trace) {
    trace.className = "live-steps";
    trace.setAttribute("aria-hidden", "true");
    q(".art").append(trace);
  }
  const b = q(".play");
  audio.currentTime = start;
  b.innerHTML = icon("pause") + tr("Parar", "Stop");
  audio.play().catch(() => {
    if (playback !== mediaURL) return;
    pause();
    setMessage(tr("Áudio indisponível.", "Audio unavailable."));
  });
  const step = () => {
    const t = audio.currentTime - start;
    if (t >= duration || audio.paused) return pause();
    const part = data.parts ? (t < loopSeconds ? (t < pickup + 4 * beat ? 0 : 1) : 2) : 0;
    const phase = (t - (part === 2 ? loopSeconds : 0) - pickup) / beat;
    if (trace) {
      const heard = Math.min(data.parts ? 8 : 4, Math.max(0, Math.floor(phase) + 1));
      const position = part * 10 + heard;
      if (position !== shown) {
        shown = position;
        const options = data.parts
          ? narrow(
              data.cut.seed,
              data.parts[0].map((n, i) =>
                part === 2 ? data.cut.word[i] : i + 4 < heard ? data.cut.word[i] : i < heard ? n : null,
              ),
            )
          : prefixMatches(data.cut, heard);
        trace.innerHTML =
          options.map((id) => pin(found.icons[id], "option")).join("") +
          `<span>${tr("Em jogo", "In play")} · ${options.length}</span>`;
      }
    }
    if (!motion.matches) {
      app
        .querySelectorAll(".line b i")
        .forEach((e, i) =>
          e.classList.toggle(
            "on",
            phase >= 0 &&
              phase < 8 &&
              (!data.parts || Math.floor(i / 4) === part) &&
              i % 4 === Math.floor(phase) % 4,
          ),
        );
      app
        .querySelectorAll(".chimes i")
        .forEach((e, i) =>
          e.classList.toggle(
            "on",
            !e.classList.contains("gap") && i === Math.floor(phase * (data.cut?.hard ? 4 : 2)),
          ),
        );
      app
        .querySelectorAll(".drum-taps i")
        .forEach((e, i) =>
          e.classList.toggle("on", phase >= 0 && phase < 8 && i === Math.floor(phase * 2) % 8),
        );
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
function setTrack() {
  dropAudio();
  const at = (i) => data.offset + Math.round(i * loopSeconds * data.hz);
  const pcm = data.suite ? data.pcm.subarray(at(data.scene), at(data.scene + 1)) : data.pcm;
  mediaURL = URL.createObjectURL(new Blob([waveFile(pcm, data.hz)], { type: "audio/wav" }));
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
    const next = locateSignal(original, { tracks });
    if (!next.suggested || next.candidates.some((c, i) => spell(c.heard) !== spell(words[i]))) throw Error();
    const confirmed = await checkMark(original.red, original.width, next);
    if (action !== job) return;
    result = confirmed;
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
    if (job !== id) return;
    const view = locateSignal(image, data, base.found.icons);
    const confirmed = await checkMark(image.red, image.width, view);
    if (job !== id) return;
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
  if (site && !working && ["demo", "listen-album", "listen-cut"].includes(id)) {
    const clip = id === "demo" ? "One-Wrong-Note" : id === "listen-cut" ? "Cut-Two" : "Hidden-Tracks";
    return open(
      fetch("./" + clip + ".wav").then((r) => {
        if (!r.ok) throw Error();
        return r.blob();
      }),
    );
  }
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
  if (/^scene(?:[0-3]|-next)$/.test(id) && data?.suite && !working) {
    const index = id === "scene-next" ? data.scene + 1 : Number(id.at(-1));
    if (index === data.scene) return;
    ++job;
    pause();
    useScene(index);
    render();
    q(".scene-list [aria-pressed=true]").focus({ preventScroll: true });
    return;
  }
  if (id === "play" && found) play();
  if (id.startsWith("crop") && found) {
    pause();
    const index = Number(id.at(-1));
    if (lab) return swapBass(found.candidates[index].id);
    selected = index;
    if (data.suite) data.scenes[data.scene].selected = selected;
    render();
  }
  if (id === "verify" && canVerify() && !checked && !working) {
    const idBefore = job;
    pause();
    try {
      const confirmed = await checkMark(original.red, original.width, found);
      if (idBefore !== job) return;
      result = confirmed;
      checked = true;
      if (result) selected = result.at ?? 0;
      if (data.suite) Object.assign(data.scenes[data.scene], { result, checked, selected });
      render();
    } catch {
      if (idBefore === job) setMessage(tr("Erro ao comparar.", "Could not check the reference."));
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
