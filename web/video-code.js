import { deal, decode, labels } from "../src/code.mjs";
import { glass } from "./glass.js";
import { challengePoster } from "./challenge.js";

// Public layouts for the interactive film only. The standalone game and
// the Jev run each use their own deals. Replaying a reply needs no tracking.
export const audience = deal(20261214);

export function videoCode(root, s) {
  const { tr, icon, btn, photo, report, audio, download } = s;
  const pieces = glass(photo, report.candidates);
  root.innerHTML = `
    <div class="eyebrow"><i class="pulse"></i>${tr("Vídeo interativo", "Interactive film")}</div>
    <h2 id="dialog-title">${tr("Quatro letras.", "Four letters.")}</h2>
    <p>${tr("Digite as quatro letras do desafio em vídeo ou em imagem. A ordem é a mesma nos dois. Vale mentir uma vez.", "Enter your four letters from the film or the picture challenge. Both use the same rounds. One lie is allowed.")}</p>
    <form class="decoder" autocomplete="off">
      <input id="word" inputmode="text" aria-label="${tr("Código de quatro letras", "Four-letter code")}" placeholder="· · · ·" spellcheck="false" autocapitalize="characters">
      ${btn("clear", icon("redo"), "reset", tr("Limpar", "Clear"))}
    </form>
    <div class="keypad">${labels.map((k) => btn("letter" + k, k, "key")).join("")}</div>
    <div class="response" aria-live="polite"></div>
    <details><summary>${tr("Ver as quatro rodadas", "See all four rounds")}${icon("more")}</summary>
      <div class="layouts">${audience.rounds.map((rows, k) => `<div><b>0${k + 1}</b>${rows.map((row, i) => `<div><span>${labels[i]}</span>${row.map((id) => `<img alt="0${id + 1}" src="${pieces[id].url}">`).join("")}</div>`).join("")}</div>`).join("")}</div>
    </details>
    ${btn("challenge", icon("image") + tr("Salvar desafio em imagem", "Save the picture challenge") + icon("save"), "inspect")}`;
  const save = root.querySelector('[data-do="challenge"]');
  const images = pieces.map(({ tone }, i) => ({
    tone,
    img: root.querySelector('.layouts img[alt="0' + (i + 1) + '"]'),
  }));
  save.disabled = true;
  Promise.all([document.fonts.ready, ...images.map(({ img }) => img.decode())])
    .then(() => {
      save.disabled = false;
      save.onclick = () =>
        download(
          tr("Minta-uma-vez.png", "One-Lie-Allowed.png"),
          challengePoster(images, audience.rounds, tr),
        );
    })
    .catch(() => {
      save.hidden = true;
    });
  const input = root.querySelector("#word"),
    reply = root.querySelector(".response"),
    keys = [...root.querySelectorAll(".key")];
  root.querySelector("form").onsubmit = (e) => e.preventDefault();
  let previous = "";
  function update() {
    const text = input.value
      .toUpperCase()
      .replace(/[^ABC]/g, "")
      .slice(0, 4);
    input.value = text;
    keys.forEach((b) => (b.disabled = text.length === 4));
    if (text === previous) return;
    previous = text;
    if (text.length !== 4) {
      reply.innerHTML = "";
      return;
    }
    const values = Array.from(text, (v) => labels.indexOf(v));
    const { id, corrected, word } = decode(audience.rounds, values);
    const title = tr("Seu símbolo é o ", "Your symbol is ") + String(id + 1).padStart(2, "0") + ".";
    const msg =
      corrected === null
        ? tr("As quatro respostas eram verdadeiras.", "You told the truth every time.")
        : tr(
            `Você mentiu na ${corrected + 1}ª rodada. Respondeu ${text[corrected]}, e a linha certa era ${labels[word[corrected]]}.`,
            `You lied in round ${corrected + 1}. You said ${text[corrected]}. The right row was ${labels[word[corrected]]}.`,
          );
    audio.play("hit");
    reply.innerHTML = `<div class="reply"><img src="${pieces[id].url}" alt="0${id + 1}"><div><h3>${title}</h3><p>${msg}</p></div></div>
      <div class="links">${btn("copy", icon("code") + tr("Copiar resposta", "Copy reply"))}${btn("card", icon("save") + tr("Salvar cartão", "Save card"))}</div>`;
    const copy = reply.querySelector("[data-do=copy]");
    copy.onclick = async () => {
      const result = text + " → " + title + " " + msg;
      try {
        await navigator.clipboard.writeText(result);
        copy.textContent = tr("Copiado", "Copied");
      } catch {
        const t = document.createElement("textarea");
        t.readOnly = true;
        t.value = result;
        copy.replaceWith(t);
        t.select();
      }
    };
    reply.querySelector("[data-do=card]").onclick = () => {
      const c = document.createElement("canvas"),
        ctx = c.getContext("2d");
      c.width = 1200;
      c.height = 675;
      const color = "rgb(" + pieces[id].tone + ")";
      const g = ctx.createRadialGradient(921, 337, 24, 921, 337, 436);
      g.addColorStop(0, "rgb(" + pieces[id].tone + " / 0.25)");
      g.addColorStop(1, "#0b090e");
      ctx.fillStyle = "#0b090e";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = "rgb(" + pieces[id].tone + " / 0.28)";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(916, 337, 257 + i * 28, 213, 0.73 * i, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "white";
      ctx.font = "bold 36px Tight";
      ctx.fillText("Double Take", 70, 86);
      ctx.fillStyle = color;
      ctx.font = "500 36px Plex";
      ctx.fillText(text.split("").join(" "), 70, 245);
      ctx.fillStyle = "white";
      ctx.font = "660 74px Tight";
      ctx.fillText(title, 66, 348, 575);
      ctx.fillStyle = color;
      ctx.font = "550 42px Tight";
      ctx.fillText(msg.split(".")[0] + ".", 70, 433, 590);
      ctx.font = "500 23px Plex";
      ctx.fillStyle = "#b7aebe";
      ctx.fillText(
        corrected === null
          ? "4 / 4"
          : tr("RODADA ", "ROUND ") +
              (corrected + 1) +
              "      " +
              text[corrected] +
              " → " +
              labels[word[corrected]],
        70,
        592,
      );
      ctx.drawImage(reply.querySelector("img"), 718, 139, 396, 396);
      download("Double-Take-" + text + ".png", c);
    };
  }
  input.oninput = update;
  keys.forEach(
    (b, i) =>
      (b.onclick = () => {
        input.value += labels[i];
        update();
      }),
  );
  root.querySelector('[data-do="clear"]').onclick = () => {
    input.value = "";
    update();
    input.focus();
  };
  root.onkeydown = (e) => {
    if (e.target === input || e.metaKey || e.ctrlKey || e.altKey) return;
    if (labels.includes(e.key.toUpperCase())) {
      input.value += e.key;
      update();
    }
    if (e.key === "Backspace") {
      input.value = input.value.slice(0, -1);
      update();
    }
  };
}
