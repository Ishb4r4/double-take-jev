import { icon, btn, soundEngine, escape, download } from "./ui.js";
import { cover } from "./cover.js";
import { game } from "./game.js";
import { showcase } from "./showcase.js";
import { modalBody } from "./proof.js";

const app = document.querySelector("#app");
const dialogs = ["about", "proof", "inputs", "original", "lab", "video"];
const packet = JSON.parse(document.querySelector("#packet").textContent);
const { report } = packet,
  live = report.mode === "jev";
const photo = new Image();
photo.src = packet.puzzle;
const q = new URLSearchParams(location.search);
let lang = q.get("lang") === "en" ? "en" : "pt";
const tr = (pt, en) => (lang === "en" ? en : pt);
const count = () => report.count.toLocaleString(tr("pt-BR", "en-US"));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const audio = soundEngine();
const state = {
  packet,
  report,
  live,
  photo,
  tr,
  count,
  reduced,
  audio,
  icon,
  btn,
  escape,
  download,
  modal,
  navigate,
};
let page = "home",
  active = null,
  dialog,
  main;
function soundButton() {
  const title = audio.enabled ? tr("Desligar som", "Turn sound off") : tr("Ligar som", "Turn sound on");
  return btn(
    "sound",
    icon(audio.enabled ? "sound" : "mute") +
      "<span>" +
      (audio.enabled ? tr("Som ligado", "Sound on") : tr("Som desligado", "Sound off")) +
      "</span>",
    "sound" + (audio.enabled ? " playing" : ""),
    title,
  );
}
function frame() {
  document.documentElement.lang = tr("pt-BR", "en");
  app.innerHTML = `<header>
    ${btn("home", icon("logo") + "<span>Double Take</span>", "brand", tr("Início", "Home"))}
    <nav>
      ${btn("lab", icon("flask") + "<span>" + tr("Laboratório", "Lab") + "</span>", "lab-link", tr("Laboratório", "Lab"))}
      ${btn("about", icon("info") + "<span>" + tr("Como funciona", "How it works") + "</span>", "info", tr("Como funciona", "How it works"))}
      <div class="split"></div>
      ${soundButton()}
      ${btn("lang", icon("globe") + tr("PT", "EN"), "lang", tr("Switch to English", "Mudar para português"))}
    </nav>
    </header>
    <main tabindex="-1"></main>
    <footer>
    ${btn("proof", '<i class="led"></i>' + (live ? tr("Replay Jev", "Jev replay") : tr("Visão local", "Local vision")) + icon("more"), "status")}
    <div class="line"></div>
    ${btn("video", icon("code") + tr("Código do vídeo", "Video code"), "video-code")}
    ${btn("original", icon("image") + "<span>" + tr("Imagem original", "Original image") + "</span>", "source", tr("Imagem original", "Original image"))}
    </footer>
    <dialog aria-labelledby="dialog-title"></dialog>`;
  main = app.querySelector("main");
  dialog = app.querySelector("dialog");
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  const localDialog = dialog;
  dialog.onclose = () => {
    if (localDialog === dialog) {
      active?.dismiss?.();
      document.body.classList.remove("open");
    }
  };
}
function home() {
  main.innerHTML = `<section class="cover">
    <div class="intro">
      <div class="eyebrow"><i class="pulse"></i>${tr("Desafio Jev", "Jev challenge")}<b>/</b>TypeSafe AI</div>
      <h1>${tr("Um logo.", "One logo.")}<br><em>${count()} ${tr("pistas.", "clues.")}</em></h1>
      <p>${tr("Quatro perguntas para achar o símbolo da TypeSafe. Uma das respostas pode estar errada.", "Four questions to find the TypeSafe symbol. One answer can be wrong.")}</p>
      <div class="actions">
      ${btn("hunt", icon("play") + tr("Ver a busca", "Watch the hunt"), "primary")}
      ${btn("game", icon("game") + tr("Jogar", "Play"), "outline")}
      </div>
    </div>
    <div class="art">
      <div class="display" role="img" tabindex="0" aria-label="${tr("Logo 3D da TypeSafe. Arraste ou use as setas para girar.", "3D TypeSafe logo. Drag or use arrow keys to rotate.")}">
        <div class="halo"></div><canvas aria-hidden="true" class="particles"></canvas>
        <canvas aria-hidden="true" class="solid"></canvas><img hidden class="still" alt="">
      </div>
      <div class="drag">${icon("drag")}${tr("Arraste para girar", "Drag to rotate")}</div>
    </div>
  </section>`;
  return cover(main, packet, photo, reduced);
}
function navigate(next = "home", data) {
  active?.destroy?.();
  if (dialog?.open) {
    dialog.close();
    document.body.classList.remove("open");
  }
  page = next;
  app.dataset.page = next;
  frame();
  active = next === "home" ? home() : next === "game" ? game(main, state, data) : showcase(main, state, data);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
function modal(id) {
  if (!dialog.open) active?.suspend?.();
  dialog.innerHTML = `<article class="dialog-content ${id}">${btn("close", icon("close"), "close", tr("Fechar", "Close"))}<div class="modal-body"></div></article>`;
  modalBody(dialog.querySelector(".modal-body"), id, state);
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector(".close").focus({ preventScroll: true });
  dialog.scrollTop = 0;
  document.body.classList.add("open");
}
app.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || b.disabled) return;
  const id = b.dataset.do;
  if (id === "sound") {
    audio.toggle();
    b.outerHTML = soundButton();
    return;
  }
  if (!id.startsWith("row")) audio.play(id === "game" || id === "hunt" ? "start" : "click");
  if (id === "home" || id === "game" || id === "hunt") navigate(id);
  else if (id === "lang") {
    lang = tr("en", "pt");
    navigate(page, active?.snapshot?.());
  } else if (id === "close") dialog.close();
  else if (dialogs.includes(id)) modal(id);
  else if (id === "json")
    download(
      "double-take-" + report.mode + ".json",
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
  else active?.action?.(id);
});
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || dialog?.open || e.repeat) return;
  if (e.key === "Escape" && page !== "home") navigate();
  else active?.key?.(e);
});
function openRoute() {
  const route = location.hash.slice(1);
  if (dialogs.includes(route)) {
    if (!main) navigate();
    modal(route);
  } else navigate(route === "game" || route === "hunt" ? route : "home");
}
photo
  .decode()
  .then(() => {
    openRoute();
    window.addEventListener("hashchange", openRoute);
  })
  .catch((error) => {
    app.textContent = error.message;
    console.error(error);
  });
