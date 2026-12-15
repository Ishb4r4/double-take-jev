import { film, stops, phase, duration, answered } from "./film.js";
import { labels } from "../src/code.mjs";

export function showcase(main, state, saved) {
  const { tr, count, icon, btn, report, audio, reduced, live, escape } = state;
  const { location, reading } = report;
  const name = live ? "Jev" : tr("O leitor local", "The local reader");
  const chapters = [
    [
      tr("Varredura", "Scan"),
      count() + " <em>" + tr("pistas.", "clues.") + "</em>",
      tr(
        "O código compara as silhuetas da imagem. Quanto menos um recorte se parece com os outros, mais ele se destaca.",
        "The code compares silhouettes across the image. Crops with fewer lookalikes rise to the top.",
      ),
    ],
    [
      tr("Seleção", "Shortlist"),
      tr("Nove <em>finalistas.</em>", "Nine <em>finalists.</em>"),
      tr(
        "Sobram os nove recortes mais incomuns. Cada um guarda sua posição na foto original.",
        "The nine most unusual shapes keep their coordinates in the original image.",
      ),
    ],
    [
      tr("Decodificação", "Decoding"),
      tr("Quatro <em>respostas.</em>", "Four <em>answers.</em>"),
      tr(
        name + " escolhe a linha do logo em cada arranjo. O código corrige até uma escolha errada.",
        name + " picks the row containing the logo in each layout. The code can correct one wrong pick.",
      ),
    ],
    [
      tr("Posição confirmada", "Position confirmed"),
      tr("Logo <em>encontrado.</em>", "Logo <em>found.</em>"),
      tr(
        "A leitura do código e a comparação com a referência apontam para o mesmo recorte.",
        "The decoded answers and a separate check against the reference point to the same crop.",
      ),
    ],
  ];
  main.innerHTML = `<section class="stage hunt">
    <div class="crumb">${btn("home", icon("back") + tr("Início", "Home"), "back")}</div>
    <div class="copy" aria-live="polite"></div>
    <div class="viewer">
      <div class="outset"><canvas width="1200" height="776" role="img"></canvas></div>
      <div class="player">
        ${btn("toggle", icon("pause"), "toggle", tr("Pausar", "Pause"))}
        <div class="track"><input type="range" min="0" max="${duration}" step=".01" value="0" aria-label="${tr("Posição no replay", "Replay position")}">
        ${stops
          .slice(1, -1)
          .map((t) => '<i style="left:' + (t * 100) / duration + '%"></i>')
          .join("")}</div>
        <span class="time"></span>
        ${btn("original", icon("expand"), "expand", tr("Imagem original", "Original image"))}
      </div>
    </div>
  </section>`;
  const copy = main.querySelector(".copy"),
    canvas = main.querySelector("canvas");
  const player = main.querySelector(".toggle"),
    track = main.querySelector("input"),
    time = main.querySelector(".time");
  const draw = film(state);
  let position = saved?.position ?? (reduced ? duration : 0),
    playing = saved?.playing ?? !reduced;
  let raf,
    prev = -1,
    old = -1,
    stamp = performance.now(),
    resume = false;
  function render() {
    const t = position,
      step = phase(t),
      n = answered(t);
    if (step !== prev) {
      const [label, title, body] = chapters[step];
      copy.innerHTML = `<div class="eyebrow"><i class="pulse"></i>0${step + 1} / 04 <b>·</b>${label}</div>
        <h2>${title}</h2><p class="description">${body}</p>
        ${step === 2 ? '<div class="progress signals"></div>' : ""}
        ${
          step === 3
            ? `<div class="coords">X ${location.x} <span>/</span> Y ${location.y} <span>/</span> ${location.w} × ${location.h} PX</div>
          <div class="actions">${btn("proof", icon("scan") + tr("Ver prova", "View proof"), "primary")}${btn("game", icon("game") + tr("Jogar", "Play"), "outline")}</div>`
            : btn("finish", tr("Ver resultado", "Skip to result") + icon("next"), "skip")
        }`;
      canvas.setAttribute("aria-label", label + " — " + body);
      if (prev !== -1 && playing) audio.play(step === 3 ? "hit" : "sweep");
      prev = step;
    }
    if (step === 2 && old !== n) {
      if (playing && n > 0 && n > old) audio.play(n - 1);
      copy.querySelector(".signals").innerHTML = reading.rows
        .map(
          (row, i) =>
            `<div class="${i < n ? "past" : i === n ? "now" : ""}"><span>${i + 1}</span>${i < n ? labels[row] : "·"}</div>`,
        )
        .join("");
    }
    old = n;
    draw(canvas, t);
    track.value = t;
    track.style.setProperty("--progress", (100 * t) / duration + "%");
    const ts = "0:" + String(Math.floor(t)).padStart(2, "0");
    if (ts !== time.textContent) time.textContent = ts;
    track.setAttribute("aria-valuetext", ts + " / 0:16");
  }
  function tick(now) {
    if (!playing) return;
    position = Math.min(duration, position + Math.max(0, Math.min(300, now - stamp)) / 1000);
    stamp = now;
    render();
    if (position === duration) set(false);
    else raf = requestAnimationFrame(tick);
  }
  function set(on) {
    cancelAnimationFrame(raf);
    playing = on;
    if (on && position >= duration) {
      position = 0;
      render();
    }
    const key = on ? "pause" : position >= duration ? "redo" : "play";
    const a = on
      ? tr("Pausar", "Pause")
      : position >= duration
        ? tr("Rever", "Replay")
        : tr("Reproduzir", "Play");
    player.innerHTML = icon(key);
    player.title = a;
    player.setAttribute("aria-label", a);
    stamp = performance.now();
    if (on) raf = requestAnimationFrame(tick);
  }
  function seek(t) {
    position = Math.max(0, Math.min(duration, t));
    set(false);
    render();
  }
  function action(id) {
    if (id === "toggle") set(!playing);
    if (id === "finish") {
      seek(duration);
      audio.play("hit");
    }
  }
  track.oninput = () => seek(+track.value);
  render();
  set(playing);
  return {
    action,
    destroy: () => cancelAnimationFrame(raf),
    snapshot: () => ({ position, playing }),
    key(e) {
      if (e.target.closest("button,input")) return;
      if (e.code === "Space") {
        e.preventDefault();
        action("toggle");
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") seek(position + (e.key === "ArrowLeft" ? -1 : 1));
    },
    suspend() {
      resume = playing;
      set(false);
    },
    dismiss() {
      if (resume) set(true);
    },
  };
}
