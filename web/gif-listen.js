import { labels } from "../src/code.mjs";
import { beat, pickup } from "../src/music.mjs";
import { playhead, statusFor } from "./playhead.js";

// Play only the signal reconstructed from the GIF. The modal owns its
// playback, so it can release the animation even on Escape or page hide.
export function projectGIF(s, button, blob, read, alt, save) {
  const { audio, icon, tr } = s;
  const panel = button.closest(".modal-body"),
    dialog = panel.closest("dialog");
  const shell = dialog.firstElementChild,
    savedScroll = shell.scrollTop;
  const { cut, rhythm, pcm, hz } = read;
  const spell = cut.word.map((n) => labels[n] ?? "–").join(" ");
  const call = tr("Sua batida", "Your beat");
  const reply = tr("Resposta de Biti", "Biti answers");
  const plain = tr("Notas lidas da imagem", "Notes read from the picture");
  const back = tr("Voltar ao convite", "Back to invite");
  const screen = document.createElement("div");
  screen.className = "gf-screen";
  screen.innerHTML = `
   <div class="gf-top">
    <button class="gf-exit" type="button">${icon("back")}${back}</button>
    <button class="gf-save" type="button" aria-label="${tr("Baixar GIF", "Download GIF")}">${icon("save")}GIF</button>
   </div>
   <div class="gf-player">
    <div class="gf-image" role="img"><canvas width="576" height="720"></canvas></div>
    <div class="gf-controls">
     <h2 id="gf-title">${tr("Ouça o <em>GIF.</em>", "Hear the <em>GIF.</em>")}</h2>
     <p>${tr("O Remix leu os sinais da imagem e recriou o som.", "Remix read the marks in the picture and rebuilt the sound.")}</p>
     <div class="gf-meter" role="img" aria-label="${spell + (rhythm ? " · " + rhythm : "")}">
      ${cut.word.map((n) => `<b>${labels[n] ?? "–"}</b>`).join("")}
      ${rhythm ? [...rhythm].map((n) => `<i class="${n === "1" ? "gf-hit" : ""}"></i>`).join("") : ""}
     </div>
     <span class="gf-read" role="status"></span>
     <button class="gf-play primary" type="button"></button>
    </div>
   </div>`;
  const q = (sel) => screen.querySelector(sel);
  const notes = [...screen.querySelectorAll(".gf-meter b")],
    drums = [...screen.querySelectorAll(".gf-meter i")];
  const image = q(".gf-image"),
    play = q(".gf-play"),
    status = q(".gf-read");
  const notify = statusFor(tr, status);
  image.setAttribute("aria-label", alt);
  let active = true,
    frame,
    current = null,
    timer = null,
    preview = null;
  function resetImage() {
    if (preview) {
      preview.onload = preview.onerror = null;
      URL.revokeObjectURL(preview.src);
      preview.remove();
      preview = null;
    }
  }
  function draw() {
    resetImage();
    const art = new Image();
    preview = art;
    art.setAttribute("alt", "");
    art.onload = () => {
      if (preview !== art) return;
      q("canvas").getContext("2d").drawImage(art, 0, 0);
      if (!s.reduced && timer) image.append(art);
    };
    art.src = URL.createObjectURL(blob);
  }
  function stop() {
    timer = null;
    cancelAnimationFrame(frame);
    current?.cancel();
    current = null;
    resetImage();
    notes.concat(drums).forEach((n) => n.classList.remove("gf-now"));
    play.innerHTML = icon("play") + tr("De novo", "Replay");
    play.setAttribute("aria-pressed", "false");
    status.textContent = plain;
  }
  function start() {
    if (timer) return stop();
    if (!audio.enabled && audio.available) s.listen();
    try {
      current = audio.enabled ? audio.sample(pcm, hz, 0.83) : null;
    } catch {
      s.mute();
    }
    timer = playhead(s, current, 0, notify);
    play.innerHTML = icon("pause") + tr("Parar", "Stop");
    play.setAttribute("aria-pressed", "true");
    status.textContent = current
      ? rhythm
        ? call
        : plain
      : tr("Sem áudio. Siga as luzes.", "Sound off. Follow the lights.");
    let prev = -2;
    const tick = () => {
      if (!timer || !active) return;
      const t = timer();
      if (t >= pcm.length / hz) return stop();
      const step = Math.floor(((t - pickup) * 2) / beat);
      if (step !== prev) {
        const live = step >= 0 && step < 16;
        notes.forEach((n, i) => n.classList.toggle("gf-now", live && Math.floor(step / 2) % 4 === i));
        drums.forEach((n, i) => n.classList.toggle("gf-now", live && step % 8 === i));
        if (step >= 8 && prev < 8 && rhythm && audio.enabled && current) status.textContent = reply;
        prev = step;
      }
      frame = requestAnimationFrame(tick);
    };
    draw();
    tick();
  }
  function hide() {
    if (document.hidden) stop();
  }
  function close() {
    if (!active) return;
    active = false;
    stop();
    document.removeEventListener("visibilitychange", hide);
    dialog.removeEventListener("cancel", cancel);
    dialog.removeEventListener("close", close);
    shell.classList.remove("gf-mode");
    dialog.setAttribute("aria-labelledby", "dialog-title");
    screen.remove();
    if (dialog.open && button.isConnected) {
      shell.scrollTop = savedScroll;
      button.focus({ preventScroll: true });
    }
  }
  function cancel(e) {
    e.preventDefault();
    close();
  }
  dialog.addEventListener("cancel", cancel);
  dialog.addEventListener("close", close);
  document.addEventListener("visibilitychange", hide);
  panel.append(screen);
  shell.classList.add("gf-mode");
  dialog.setAttribute("aria-labelledby", "gf-title");
  q(".gf-save").onclick = save;
  q(".gf-exit").onclick = close;
  play.onclick = start;
  shell.scrollTop = 0;
  play.focus({ preventScroll: true });
  start();
  return close;
}
