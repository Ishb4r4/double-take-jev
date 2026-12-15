// Keep the same media element alive. The large view never fetches the
// movie again. Extracting a take sends only a WAV and the photo to a fresh
// receiver, independently of the edit being made on the main deck.
import { playhead } from "./playhead.js";
import { bridge } from "./bridge.js";
import { waveFile, rate, loopSeconds } from "../src/music.mjs";
import { labels } from "../src/code.mjs";
import { mapPhoto, coordinates } from "./lens.js";
import { colors } from "./record.js";

const chapters = 4;
const seconds = chapters * loopSeconds;
const clock = (t) => "0:" + String(Math.floor(Math.max(0, t))).padStart(2, "0");
const number = (i) => "0" + (i + 1);

export function theater(main, s, options) {
  const { tr, btn, icon, audio } = s;
  const q = (sel) => main.querySelector(sel);
  const display = q(".fm-display"),
    screen = q(".fm-screen"),
    video = q("video");
  const rail = q(".fm-timeline");
  const labelsText = options.lines;
  let open = false,
    closed = false,
    chapter = -1,
    active,
    generation = 0,
    reader;
  let restore = () => {},
    pausedForDrag = false,
    still,
    ear,
    soundRAF,
    held;
  const at = () => Math.min(3, Math.floor(video.currentTime / loopSeconds));
  const title = tr("Filme interativo", "Interactive film");
  const expand = tr("Ampliar filme", "Enlarge film");
  const bar = tr("Posição no filme", "Movie position");
  const back = tr("Voltar aos cortes", "Back to editor");
  const pull = tr("Extrair cena", "Extract scene");
  const filmTime = () => Math.max(0, Math.min(seconds, video.currentTime));
  rail.insertAdjacentHTML(
    "beforeend",
    btn("film-expand", icon("expand") + "<span>" + tr("Ampliar", "Enlarge") + "</span>", "fm-expand", expand),
  );
  display.insertAdjacentHTML(
    "afterbegin",
    `<div class="th-heading">
    <span>${icon("logo")} Double Take</span>
    ${btn("th-leave", icon("close") + back, "th-leave")}
  </div>`,
  );
  screen.insertAdjacentHTML("beforeend", `<div class="th-result" hidden></div>`);
  display.insertAdjacentHTML(
    "beforeend",
    `<div class="th-bottom">
    <p class="th-caption"></p>
    <div class="th-range"><span>0:00</span><input type="range" step=".01" min="0" max="${seconds}" value="0" aria-label="${bar}"><span>${clock(seconds)}</span></div>
    <div class="th-transport">
      ${btn("th-toggle", icon("play"), "th-round", tr("Reproduzir", "Play"))}
      ${btn("th-audio", icon("mute"), "th-round", tr("Ligar som", "Turn sound on"))}
      ${btn("th-pull", pull, "primary th-primary")}
    </div>
  </div>`,
  );
  const button = (id) => display.querySelector('[data-do="' + id + '"]');
  const result = q(".th-result"),
    caption = q(".th-caption"),
    out = q(".th-range span"),
    range = q(".th-range input");
  const launch = button("film-expand"),
    leave = button("th-leave"),
    toggle = button("th-toggle"),
    sound = button("th-audio"),
    grab = button("th-pull");
  const controls = [...display.querySelectorAll(".fm-seek")];
  const titleButton = (el, name, symbol) => {
    if (el.getAttribute("aria-label") === name) return;
    el.title = name;
    el.setAttribute("aria-label", name);
    el.innerHTML = icon(symbol);
  };
  function muteLabel() {
    const muted = video.muted || video.volume === 0;
    titleButton(
      sound,
      muted ? tr("Ligar som", "Turn sound on") : tr("Desligar som", "Turn sound off"),
      muted ? "mute" : "sound",
    );
  }
  function label() {
    const playing = still ? !!ear : !video.paused;
    const name = playing
      ? tr("Pausar", "Pause")
      : still
        ? tr("Tocar WAV", "Play WAV")
        : tr("Reproduzir", "Play");
    titleButton(toggle, name, playing ? "pause" : "play");
    toggle.setAttribute("aria-pressed", String(playing));
    muteLabel();
  }
  const update = () => {
    if (!open || still) return;
    const i = at();
    const t = filmTime();
    out.textContent = clock(t);
    range.value = t;
    range.setAttribute("aria-valuetext", clock(t));
    range.style.setProperty("--done", (100 * t) / seconds + "%");
    if (i !== chapter) {
      chapter = i;
      caption.textContent =
        i === 3 && options.take(i)
          ? tr("Toque em um disco no filme. Qual é o logo?", "Tap a disc in the film. Which one is the logo?")
          : labelsText[i];
      controls.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      grab.innerHTML =
        icon(i === 3 ? "game" : "scan") +
        (i === 3 ? tr("Jogar a final", "Play the finale") : pull + " " + number(i));
    }
    grab.disabled = i !== 3 && !options.take(i);
    label();
  };
  function stopSample() {
    cancelAnimationFrame(soundRAF);
    if (ear) audio.stop();
    ear = null;
    label();
  }
  function resume() {
    if (!open || still) return;
    video.play().catch(() => {
      if (open) label();
    });
  }
  function replay() {
    if (!still) {
      if (video.paused) resume();
      else video.pause();
      return;
    }
    if (ear) return stopSample();
    if (!audio.enabled && !s.listen()) return;
    if (video.muted) video.muted = false;
    try {
      ear = audio.sample(still.pcm, rate, 0.87);
    } catch {
      s.mute();
      video.muted = true;
      return;
    }
    label();
    const time = playhead(s, ear, 0, (state) => {
      if (state === "silent") {
        video.muted = true;
        stopSample();
      }
    });
    const step = () => {
      if (!ear || !open) return;
      if (time() >= loopSeconds || !ear) return stopSample();
      soundRAF = requestAnimationFrame(step);
    };
    step();
  }
  function drop() {
    stopSample();
    generation++;
    reader?.close();
    reader = null;
    still = null;
    chapter = -1;
    result.hidden = true;
    result.replaceChildren();
    display.classList.remove("th-check");
    range.disabled = false;
    update();
  }
  function enter() {
    if (open || closed || video.hidden || rail.hidden) return;
    options.prepare();
    open = true;
    const siblings = [main.previousElementSibling, main.nextElementSibling, q(".fm-board")];
    const initial = siblings.map((el) => el.inert);
    siblings.forEach((el) => (el.inert = true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    restore = () => {
      siblings.forEach((el, i) => (el.inert = initial[i]));
      document.body.style.overflow = prev;
    };
    display.classList.add("fm-wide");
    display.setAttribute("role", "dialog");
    display.setAttribute("aria-modal", "true");
    display.setAttribute("aria-label", title);
    video.controls = false;
    video.tabIndex = -1;
    chapter = -1;
    held = null;
    update();
    toggle.focus({ preventScroll: true });
  }
  function exit(focus = true) {
    if (!open) return;
    open = false;
    held = null;
    drop();
    video.pause();
    video.controls = true;
    video.removeAttribute("tabindex");
    display.classList.remove("fm-wide");
    for (const k of ["role", "aria-modal", "aria-label"]) display.removeAttribute(k);
    restore();
    options.restore();
    if (focus) launch.focus({ preventScroll: true });
  }
  function accept() {
    if (!still) return;
    if (!still.view?.suggested || still.confirmed !== undefined) {
      drop();
      toggle.focus({ preventScroll: true });
      return;
    }
    const id = generation,
      view = still.view;
    grab.disabled = true;
    view
      .verify()
      .then((ok) => {
        if (id !== generation || !open || ok === null) return;
        still.confirmed = ok;
        result.dataset.verdict = ok ? "yes" : "no";
        result.querySelector("strong").textContent = ok
          ? tr("Logo confirmado", "Logo confirmed")
          : tr("Recorte recusado", "Crop vetoed");
        caption.textContent = ok
          ? tr(
              "A referência confirmou o recorte proposto pelo WAV.",
              "The reference matched the crop proposed by the WAV.",
            )
          : tr(
              "Os pixels vetaram a proposta. O leitor parou sem escolher outra.",
              "The pixels vetoed the proposal. The reader stopped here.",
            );
        grab.innerHTML = icon("back") + tr("Voltar ao filme", "Back to film");
        grab.disabled = false;
        grab.focus({ preventScroll: true });
      })
      .catch(() => {
        if (id === generation) noReading();
      });
  }
  function noReading() {
    caption.textContent = tr("Não consegui conferir esta cena.", "Couldn’t check this scene.");
    result.textContent = tr("Leitura inconclusiva", "Inconclusive reading");
    if (still) still.view = null;
    grab.innerHTML = icon("back") + tr("Voltar ao filme", "Back to film");
    grab.disabled = false;
  }
  async function extract(index) {
    if (still) return accept();
    if (index === 3) {
      exit(false);
      options.finale();
      return;
    }
    const pcm = options.take(index);
    if (!pcm) return;
    video.pause();
    const id = ++generation;
    const bytes = waveFile(pcm);
    still = { index, pcm, bytes };
    range.disabled = true;
    grab.disabled = true;
    display.classList.add("th-check");
    controls.forEach((b, j) => b.setAttribute("aria-pressed", String(j === index)));
    result.hidden = false;
    result.dataset.verdict = "";
    result.textContent = tr("Lendo o WAV…", "Reading the WAV…");
    caption.textContent = tr(
      "O leitor recebeu a foto e o som do filme.",
      "The reader got the source photo and the film audio.",
    );
    reader = bridge(s.photo);
    label();
    try {
      const view = await reader.read(bytes);
      if (!open || id !== generation) return;
      if (!view?.suggested) throw Error("No single proposal");
      still.view = view;
      const mark = view.suggested;
      result.innerHTML = `<small>MP4 · ${tr("Cena", "Scene")} ${number(index)} · 4.32 s</small>
       <div class="th-notes">${view.word.map((n) => `<i style="--tone:${colors[n] ?? "#bdadbf"}">${labels[n] ?? "–"}</i>`).join("")}</div>
       <div class="sg-map"></div><strong role="status">${tr("Proposta", "Proposed crop")}</strong>
       <code>${coordinates(mark)}</code>
       ${btn("th-wav", icon("save") + tr("Salvar WAV", "Save WAV"), "outline th-wav")}`;
      mapPhoto(result.querySelector(".sg-map"), s.photo, mark, tr);
      caption.textContent = tr(
        "A música aponta para este recorte. A referência vai concordar?",
        "The music points here. Will the reference agree?",
      );
      grab.innerHTML = icon("scan") + tr("Conferir pixels", "Check pixels");
      grab.disabled = false;
      grab.focus({ preventScroll: true });
    } catch {
      if (id === generation) noReading();
    }
  }
  function action(id) {
    if (id === "film-expand") {
      enter();
      return true;
    }
    if (!open) return false;
    if (id === "th-leave") exit();
    if (id === "th-toggle") replay();
    if (id === "th-pull") {
      const n = held != null ? held : at();
      held = null;
      extract(n);
    }
    if (id === "th-wav" && still)
      s.download(
        "double-take-" + number(still.index) + ".wav",
        new Blob([still.bytes], { type: "audio/wav" }),
      );
    if (id === "th-audio") {
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) video.volume = 1;
        if (!audio.enabled) s.listen();
      } else {
        stopSample();
        video.muted = true;
        s.mute();
      }
      muteLabel();
    }
    if (/^film-see[0-3]$/.test(id)) {
      drop();
      video.currentTime = Number(id.at(-1)) * loopSeconds;
      resume();
      update();
    }
    return true;
  }
  function key(e) {
    if (!open) return false;
    if (e.key === "Tab") {
      const list = [...display.querySelectorAll("button:enabled,input:enabled")].filter(
        (el) => el.getClientRects().length,
      );
      if (!list.length) return true;
      const dest = e.shiftKey ? list.at(-1) : list[0];
      if (
        document.activeElement === (e.shiftKey ? list[0] : list.at(-1)) ||
        !display.contains(document.activeElement)
      ) {
        e.preventDefault();
        dest.focus({ preventScroll: true });
      }
    } else if (e.key === " " && !e.target.closest("button,input")) {
      e.preventDefault();
      replay();
    } else if (/^[1-4]$/.test(e.key) && e.target !== range) {
      e.preventDefault();
      action("film-see" + (Number(e.key) - 1));
    }
    return true;
  }
  // Hold the frame selected at touch-down across the chapter boundary.
  grab.onpointerdown = () => {
    held = at();
  };
  grab.onpointercancel =
    grab.onblur =
    grab.onkeydown =
      () => {
        held = null;
      };
  video.onclick = () => {
    if (open && !still) replay();
  };
  range.onpointerdown = () => {
    pausedForDrag = !video.paused;
    video.pause();
  };
  range.onpointercancel =
    range.onchange =
    range.onpointerup =
      () => {
        if (pausedForDrag) resume();
        pausedForDrag = false;
      };
  range.oninput = () => {
    video.currentTime = +range.value;
    update();
  };
  const observe = ["timeupdate", "seeked", "ended", "volumechange", "play", "pause", "playing"];
  for (const name of observe) video.addEventListener(name, update);
  return {
    action,
    key,
    update,
    exit,
    escape() {
      if (!open) return false;
      exit();
      return true;
    },
    stopSample,
    close() {
      closed = true;
      exit(false);
      for (const name of observe) video.removeEventListener(name, update);
    },
  };
}
