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
    <div class="eyebrow"><i class="pulse"></i>${tr("Desafio original · 3.0", "Original challenge · 3.0")}</div>
    <h2 id="dialog-title">${tr("Quatro letras.", "Four letters.")}</h2>
    <p id="word-help">${tr("Use as quatro rodadas de “Minta uma vez”. As linhas mudam no jogo livre. Uma mentira pode ser corrigida. Duas podem apontar outro símbolo.", "Use the four rounds from “One Lie Allowed”. Free play shuffles the rows. One lie can be corrected. Two may give you the wrong symbol.")}</p>
    <form class="decoder" autocomplete="off">
      <input id="word" inputmode="text" autocorrect="off" aria-describedby="word-help word-error" aria-label="${tr("Código de quatro letras", "Four-letter code")}" placeholder="· · · ·" spellcheck="false" autocapitalize="characters">
      ${btn("clear", icon("redo"), "reset", tr("Limpar", "Clear"))}
    </form>
    <p id="word-error" role="status"></p>
    <div class="keypad">${labels.map((k) => btn("letter" + k, k, "key")).join("")}${btn("erase", icon("back"), "key", tr("Apagar última letra", "Delete last letter"))}</div>
    <div class="response" aria-live="polite"></div>
    <details><summary>${tr("Ver as quatro rodadas", "See all four rounds")}${icon("more")}</summary>
      <div class="layouts">${audience.rounds.map((rows, k) => `<div><b>0${k + 1}</b>${rows.map((row, i) => `<div><span>${labels[i]}</span>${row.map((id) => `<img alt="0${id + 1}" src="${pieces[id].url}">`).join("")}</div>`).join("")}</div>`).join("")}</div>
    </details>
    ${btn("challenge", icon("image") + tr("Salvar desafio em imagem", "Save the picture challenge") + icon("save"), "inspect")}`;
  function exportImage(button, name, render) {
    try {
      download(name, render());
    } catch {
      button.textContent = tr("Falha ao salvar. Tentar de novo", "Save failed. Try again");
    }
  }
  const save = root.querySelector('[data-do="challenge"]');
  const images = pieces.map(({ tone }, i) => ({
    tone,
    img: root.querySelector('.layouts img[alt="0' + (i + 1) + '"]'),
  }));
  save.disabled = true;
  // Prepare the assets before the gesture. A delayed click can be dropped on mobile.
  const ready = Promise.all([document.fonts?.ready, ...images.map(({ img }) => img.decode())])
    .then(() => {
      save.disabled = false;
      save.onclick = () =>
        exportImage(save, tr("Minta-uma-vez.png", "One-Lie-Allowed.png"), () =>
          challengePoster(images, audience.rounds, tr),
        );
      return true;
    })
    .catch(() => {
      save.textContent = tr(
        "Imagem indisponível. Reabra o desafio.",
        "Image unavailable. Reopen the challenge.",
      );
      return false;
    });
  const input = root.querySelector("#word"),
    reply = root.querySelector(".response"),
    error = root.querySelector("#word-error"),
    erase = root.querySelector("[data-do=erase]"),
    keys = [...root.querySelectorAll("[data-do^=letter]")];
  root.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    if (previous.length === 4) input.blur();
  };
  let previous = "";
  // All 81 four-letter words decode. Never silently turn a longer message
  // or a typo into another player's perfectly plausible answer.
  const compact = (value) => value.replace(/[\s.,·/–—-]/g, "").toUpperCase();
  function update() {
    const raw = input.value;
    const text = compact(raw);
    const invalid = /[^ABC]/.test(text) || text.length > 4;
    input.setAttribute("aria-invalid", String(invalid));
    error.textContent = invalid
      ? tr(
          "Use só quatro letras de A a C, sem comentários.",
          "Use only four letters from A to C, without comments.",
        )
      : "";
    if (!invalid && raw !== text) {
      const caret = compact(raw.slice(0, input.selectionStart)).length;
      input.value = text;
      input.setSelectionRange(caret, caret);
    }
    erase.disabled = input.value.length === 0;
    keys.forEach((b) => (b.disabled = invalid || text.length === 4));
    if (invalid || text.length !== 4) {
      previous = "";
      reply.replaceChildren();
      return;
    }
    if (text === previous) return;
    previous = text;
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
        if (!copy.isConnected) return;
        const label = document.createElement("label");
        label.className = "manual-copy";
        label.textContent = tr("Selecione e copie a resposta.", "Select and copy the reply.");
        const t = document.createElement("textarea");
        t.readOnly = true;
        t.rows = 4;
        t.value = result;
        label.append(t);
        reply.append(label);
        copy.hidden = true;
        t.focus();
        t.select();
      }
    };
    const card = reply.querySelector("[data-do=card]");
    card.disabled = true;
    ready.then((ok) => {
      card.disabled = !ok;
      if (!ok) card.textContent = tr("Cartão indisponível", "Card unavailable");
    });
    card.onclick = () =>
      exportImage(card, "Double-Take-" + text + ".png", () => {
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
        ctx.drawImage(images[id].img, 718, 139, 396, 396);
        return c;
      });
  }
  input.oninput = (e) => {
    if (!e.isComposing) update();
  };
  input.oncompositionend = update;
  erase.onclick = () => {
    input.value = input.value.slice(0, -1);
    update();
  };
  update();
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
  // The close button holds focus when the dialog first opens.
  (root.closest(".dialog-content") ?? root).onkeydown = (e) => {
    if (e.target.closest("input,textarea") || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      erase.onclick();
    } else if (e.key.length === 1 && e.key !== " " && !e.repeat) {
      e.preventDefault();
      input.value += e.key;
      update();
    }
  };
}
