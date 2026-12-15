import { ticket, parseTicket, sharePuzzle } from "./invite.js";
import { icon, btn, soundEngine, escape, download } from "./ui.js";
import { sleeve } from "./sleeve.js";
import { mix } from "./mix.js";
import { echo } from "./echo.js";
import { show } from "./show.js";
import { unpass, pass } from "../src/stage.mjs";
import { cut } from "./cut.js";
import { beatSuffix, readInvite } from "../src/duet.mjs";
import { cutPanel } from "./cut-panel.js";
import { paradox } from "./paradox.js";
import { solo } from "./solo.js";
import { cinema as film } from "./cinema.js";
import { signal } from "./signal.js";
import { dig } from "./dig.js";
import { pack, unpack } from "../src/records.mjs";
import { cover } from "./cover.js";
import { match } from "./match.js";
import { duel } from "./duel.js";
import { game } from "./game.js";
import { showcase } from "./showcase.js";
import { modalBody } from "./proof.js";

const app = document.querySelector("#app");
const dialogs = ["about", "proof", "inputs", "original", "lab", "video", "notes"];
const packet = JSON.parse(document.querySelector("#packet").textContent);
if (packet.archive && document.getElementById("dt-film-en") && document.getElementById("dt-film-pt"))
  packet.cinema = true;
const { report } = packet,
  live = report.mode === "jev";
const photo = new Image();
// A direct film visit needs the MP4 first. Preserve the entire transfer
// budget for the movie and start the image when it arrives, or on exit.
let photoReady;
const ensurePhoto = () => photoReady ?? reloadPhoto();
if (!packet.cinema || location.hash !== "#film") ensurePhoto();
function reloadPhoto() {
  if (photoReady && !photo.complete) return photoReady;
  photo.removeAttribute("src");
  photo.src = packet.puzzle;
  photoReady = photo.decode().then(
    () => true,
    () => false,
  );
  return photoReady;
}
let token = 0,
  restoring = false;
const q = new URLSearchParams(location.search);
let lang = ["pt", "en"].includes(q.get("lang"))
  ? q.get("lang")
  : /^pt/i.test(navigator.language)
    ? "pt"
    : "en";
const tr = (pt, en) => (lang === "en" ? en : pt);
const count = () => report.count.toLocaleString(tr("pt-BR", "en-US"));
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = motion.matches;
const audio = soundEngine();
let invitation = null;
const state = {
  canLink:
    location.protocol === "https:" &&
    location.hostname === "ishb4r4.github.io" &&
    location.pathname.startsWith("/double-take-jev/"),
  invite(seed, answers) {
    navigate("duel", { invite: { seed, answers } });
  },
  packet,
  report,
  live,
  photo,
  reloadPhoto,
  ensurePhoto,
  tr,
  count,
  get reduced() {
    return motion.matches;
  },
  audio,
  mute() {
    if (audio.enabled) audio.toggle();
    replaceSoundButton();
  },
  listen() {
    try {
      audio.enable();
      replaceSoundButton();
      return true;
    } catch {
      return false;
    }
  },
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
function replaceSoundButton() {
  const current = app.querySelector("nav .sound");
  const focused = document.activeElement === current;
  if (current) current.outerHTML = soundButton();
  if (focused) app.querySelector("nav .sound").focus({ preventScroll: true });
}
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
      <h1>${tr("Quatro notas.", "Four notes.")}<br><em>${tr("Corte duas.", "Cut two.")}</em></h1>
      <p>${live ? tr(`De ${count()} formas, separamos nove. O Jev escolheu quatro fileiras. Transformamos as escolhas em música. O logo sobrevive com metade das notas?`, `From ${count()} shapes, we kept nine. Jev picked four rows. We turned the picks into music. Can half the notes still find the logo?`) : tr("As quatro pistas viraram música. Dá para achar o logo com duas notas?", "Four clues became music. Can you find the logo with just two notes?")}</p>
      <div class="actions">
      ${btn("cut", icon("note") + tr("Jogar dueto", "Play duet"), "primary")}
      ${packet.cinema ? btn("film", icon("play") + tr("Filme · 17 s", "17s film"), "outline") : btn("dig", icon("disc") + tr("Faixa secreta", "Hidden track"), "outline")}
      </div>
      <div class="side-games">
      ${btn("match", icon("scan") + (live ? tr("Você × Jev", "You vs Jev") : tr("Ache o logo", "Find logo")))}
      ${btn("mix", icon("vinyl") + "Remix")}
      ${btn("game", icon("game") + tr("Minta", "Lie to me"), "plain", tr("Minta pra mim", "Lie to me"))}
      ${btn("duel", icon("eye") + tr("Diário", "Daily"), "plain", tr("Diário · Caso do dia", "Daily case"))}
      ${btn("hunt", icon("play") + tr("A busca", "Replay"))}
      </div>
    </div>
    <div class="art">
      <div class="display" role="img" tabindex="0" aria-label="${tr("Logo 3D da TypeSafe. Arraste ou use as setas para girar.", "3D TypeSafe logo. Drag or use arrow keys to rotate.")}">
        <div class="halo"></div><canvas aria-hidden="true" class="particles"></canvas>
        <canvas aria-hidden="true" class="solid"></canvas><img hidden class="still" alt="">
      </div>
      <button type="button" data-do="show" class="secret-song"><img alt="" src="${packet.coach}" draggable="false"><span>${tr("Show do Biti", "Biti Live")}</span>${icon("next")}</button>
      <div class="drag">${icon("drag")}${tr("Arraste para girar", "Drag to rotate")}</div>
    </div>
  </section>`;
  return cover(main, packet, photo, reduced);
}
// Back takes players back to their duet. The address contains only the
// challenge. The tab holds at most twelve temporary snapshots in memory.
const recent = new Map();
let visitNumber = 0;
function remember(next) {
  if (restoring || !main || next === page || !["film", "cut"].includes(page)) return;
  const data = active?.snapshot?.();
  if (!data || data.imported) return;
  try {
    const index = ++visitNumber;
    history.replaceState({ dtRound: index }, "");
    recent.set(index, { page, data, hash: location.hash });
    if (recent.size > 12) recent.delete(recent.keys().next().value);
  } catch {}
}
function navigate(next = "home", data) {
  const ticketId = ++token;
  if (next !== "film") ensurePhoto();
  if (
    ["game", "mix", "echo", "match", "duel", "hunt"].includes(next) &&
    !(photo.complete && photo.naturalWidth)
  ) {
    main?.setAttribute("aria-busy", "true");
    (photo.complete && !photo.naturalWidth ? reloadPhoto() : photoReady).then((ok) => {
      if (token !== ticketId) return;
      if (ok) navigate(next, data);
      else failed();
    });
    return;
  }
  remember(next);
  active?.destroy?.();
  if (dialog?.open) {
    dialog.close();
    document.body.classList.remove("open");
  }
  page = next;
  if (next !== "duel" || !data) invitation = null;
  if (data?.invite) invitation = data.invite;
  const hash =
    next === "home"
      ? ""
      : "#" +
        (invitation
          ? ticket(invitation)
          : next === "dig" && data?.album
            ? data.ghost
              ? "dig-" + pass(data.album, data.ghost, data.ghostMode)
              : pack(data.album)
            : next === "cut" && data?.cuts
              ? "cut-" + data.cuts + beatSuffix(data.rhythm)
              : next === "show" && data?.album
                ? pass(data.album, data.ghost, data.ghostMode ?? data.mode)
                : next);
  if (location.hash !== hash) {
    try {
      const method = restoring || !main || app.dataset.page === next ? "replaceState" : "pushState";
      history[method](null, "", location.pathname + location.search + hash);
    } catch {}
  }
  app.dataset.page = next;
  frame();
  active =
    next === "home"
      ? home()
      : { game, duel, match, mix, echo, dig, show, cut, film, hunt: showcase }[next](main, state, data);
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
function modal(id, tracks) {
  ensurePhoto();
  if (!dialog.open) active?.suspend?.();
  dialog.innerHTML = `<article class="dialog-content ${id}">${btn("close", icon("close"), "close", tr("Fechar", "Close"))}<div class="modal-body"></div></article>`;
  if (id === "cut-info" || id === "cut-share")
    cutPanel(dialog.querySelector(".modal-body"), state, id, tracks);
  else if (id === "solo") solo(dialog.querySelector(".modal-body"), state, tracks);
  else if (id === "paradox") paradox(dialog.querySelector(".modal-body"), state, tracks);
  else if (id === "signal") signal(dialog.querySelector(".modal-body"), state, tracks);
  else if (id === "sleeve") sleeve(dialog.querySelector(".modal-body"), state, tracks);
  else modalBody(dialog.querySelector(".modal-body"), id, state, id === "proof" ? active?.proof?.() : null);
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector(".close").focus({ preventScroll: true });
  dialog.scrollTop = 0;
  document.body.classList.add("open");
}
// A fast second tap must not press an unrelated button that just
// appeared underneath the first. Repeated notes and keys stay responsive.
let lastTap = null,
  down;
app.addEventListener(
  "pointerdown",
  (e) => {
    down = { x: e.clientX, y: e.clientY, time: e.timeStamp };
  },
  true,
);
app.addEventListener(
  "click",
  (e) => {
    const action = e.target.closest("[data-do]")?.dataset.do;
    if (!e.detail || !action || !down) return;
    const now = down;
    down = null;
    if (
      lastTap &&
      now.time - lastTap.time < 340 &&
      Math.hypot(now.x - lastTap.x, now.y - lastTap.y) < 16 &&
      ((lastTap.action === "cut" && /^ct-(play|demo|pad\d)$/.test(action)) ||
        (/^ct-(demo|test|trade|retry|duo|reset)$/.test(lastTap.action) &&
          lastTap.action !== action &&
          /^(ct-(test|trade|retry|duo|tip|play|reset|choose\d)|dig)$/.test(action)) ||
        (lastTap.action === "film-verify" && action === "film-third") ||
        (lastTap.action === "film-third" && action === "film-twins") ||
        (lastTap.action === "th-pull" && /^(th-pull|ct-choose\d|ct-(play|tip))$/.test(action)) ||
        (lastTap.action === "film" && /^film-(pad\d|see\d|play|reset|save|vote)$/.test(action)) ||
        (lastTap.action === "dig-check" &&
          ["dig-stage", "dig-inspect", "echo", "dig-reveal"].includes(action)) ||
        (lastTap.action === "ready" && ["undo", "row0", "row1", "row2"].includes(action)) ||
        (/^sh-(play|calm|listen)$/.test(lastTap.action) && /^sh-(back|pick\d|tap|pause|hear)$/.test(action)))
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    lastTap = { ...now, action };
  },
  true,
);
app.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || b.disabled) return;
  const id = b.dataset.do;
  if (id.startsWith("sl-")) return;
  if (invitation && (id === "friend-card" || id === "friend-link")) {
    sharePuzzle(state, invitation, id === "friend-link");
    return;
  }
  if (["daily", "memory", "rematch"].includes(id) && invitation) {
    invitation = null;
    try {
      history.replaceState(null, "", "#duel");
    } catch {}
  }
  if (id === "sound") {
    try {
      audio.toggle();
    } catch {
      b.disabled = true;
      b.title = tr("Áudio indisponível", "Audio unavailable");
      return;
    }
    replaceSoundButton();
    active?.soundChanged?.(audio.enabled);
    return;
  }
  if (
    page !== "cut" &&
    page !== "film" &&
    page !== "mix" &&
    page !== "echo" &&
    page !== "dig" &&
    page !== "show" &&
    !id.startsWith("row") &&
    !id.startsWith("vs-row") &&
    !id.startsWith("cell")
  )
    audio.play(id === "game" || id === "hunt" ? "start" : "click");
  if (["home", "game", "hunt", "match", "duel", "mix", "echo", "dig", "show", "cut", "film"].includes(id))
    navigate(id);
  else if (id === "lang") {
    lang = tr("en", "pt");
    try {
      const url = new URL(location.href);
      url.searchParams.set("lang", lang);
      history.replaceState(null, "", url.href);
    } catch {}
    navigate(page, active?.snapshot?.());
  } else if (id === "close") dialog.close();
  else if (dialogs.includes(id)) modal(id);
  else if (id === "album-back") dialog.close();
  else if (id === "json")
    download(
      "double-take-" + report.mode + ".json",
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
  else active?.action?.(id);
});
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || dialog?.open || e.repeat) return;
  if (e.key === "Escape" && page !== "home") {
    if (!active?.escape?.()) navigate();
  } else active?.key?.(e);
});
function openRoute() {
  const route = location.hash.slice(1);
  const back = recent.get(history.state?.dtRound);
  if (back && back.hash === location.hash) return navigate(back.page, back.data);
  if (route.startsWith("cut-")) {
    const data = readInvite(route);
    if (data) return navigate("cut", data);
    navigate("cut");
    main.querySelector(".ct-live").textContent = tr(
      "Convite incompleto. Comece com quatro notas.",
      "Incomplete invitation. Start with four notes.",
    );
    return;
  }
  if (route.startsWith("show-")) {
    const info = unpass(report, route);
    if (info) return navigate("show", info);
    navigate();
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.textContent = tr(
      "O passe do show está incompleto. Peça outro link.",
      "This show pass is incomplete. Ask for a fresh link.",
    );
    main.querySelector(".intro").append(error);
    return;
  }
  if (route.startsWith("dig-show-")) {
    const info = unpass(report, route.slice(4));
    if (info?.ghost) return navigate("dig", { ...info, ghostMode: info.mode });
  }
  if (route.startsWith("dig-")) {
    const album = unpack(report, route);
    if (album) return navigate("dig", { album });
    navigate();
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.textContent = tr(
      "O link do disco está incompleto. Peça outro convite.",
      "This album link is incomplete. Ask for a new invitation.",
    );
    main.querySelector(".intro").append(error);
    return;
  }
  if (route.startsWith("lie-")) {
    const invite = parseTicket(route);
    if (invite) return navigate("duel", { invite, received: true });
    navigate();
    const error = document.createElement("p");
    error.setAttribute("role", "alert");
    error.textContent = tr(
      "Convite incompleto. Peça outro link ao seu amigo.",
      "Broken invite. Ask your friend for a fresh link.",
    );
    main.querySelector(".intro").append(error);
    return;
  }
  if (dialogs.includes(route)) {
    if (!main) navigate();
    modal(route);
  } else
    navigate(
      ["game", "hunt", "duel", "match", "mix", "echo", "dig", "show", "cut", "film"].includes(route)
        ? route
        : "home",
    );
}
function failed() {
  app.innerHTML =
    '<section class="vs-wait"><p>' +
    tr("Falha ao abrir o jogo.", "The game could not load.") +
    '</p><button class="primary">' +
    tr("Recarregar", "Reload") +
    "</button></section>";
  app.querySelector("button").onclick = () => location.reload();
}

function visit() {
  const currentLang = new URLSearchParams(location.search).get("lang");
  if (["pt", "en"].includes(currentLang)) lang = currentLang;
  restoring = true;
  try {
    openRoute();
  } finally {
    restoring = false;
  }
}
// The opening, turntable, stage and two-note experiment accept input even
// while the JPEG is in flight. Games that need its pixels wait for decode.
const initial = location.hash.slice(1);
window.addEventListener("hashchange", visit);
if (!initial || /^(show|dig|cut|proof|film)(-|$)/.test(initial)) {
  visit();
} else {
  const first = token;
  photoReady.then((ok) => {
    if (first === token) ok ? visit() : failed();
  });
}
