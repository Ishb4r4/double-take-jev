import { mapPhoto, coordinates } from "./lens.js";
import { colors, two } from "./record.js";
import { labels } from "../src/code.mjs";

const letters = (w) => w.map((n) => labels[n]).join("");
// Bind the inspector to the report actually returned by the receiving
// worker. It has no dependency on the winning card or evidence archive.
export function signal(panel, s, getAlbum) {
  const { tr, btn, icon, photo } = s;
  const q = (sel) => panel.querySelector(sel);
  const run = s.live ? tr("Ver rodada do Jev", "View Jev’s run") : tr("Ver busca local", "View local run");
  const title = tr("Seu disco à prova", "Test your record");
  panel.innerHTML = `<div class="eyebrow"><i class="pulse"></i>WAV · ${tr("Seu álbum", "Your album")}</div>
   <h2 id="dialog-title">${title}</h2>
   <div class="sg-loading" role="status">${tr("Lendo o som e a foto…", "Reading the sound and photo…")}</div>`;
  const fail = () => {
    if (panel.isConnected)
      panel.innerHTML = `<h2 id="dialog-title">${title}</h2>
     <p role="alert">${tr("Não consegui comprovar este álbum. Confira o WAV no leitor independente.", "I couldn’t verify this album. Try the WAV in the standalone receiver.")}</p>
     <div class="links">${btn("album-back", icon("back") + tr("Voltar", "Back"))}${btn("proof", run)}</div>`;
  };
  getAlbum()
    .then((view) => {
      if (!panel.isConnected) return;
      if (!view?.suggested || view.kind !== "album") return fail();
      const item = view.suggested;
      const track = two(item.at);
      const label = tr("Faixa ", "Track ") + track;
      const notes = (w) => w.map((n) => `<b style="color:${colors[n]}">${labels[n]}</b>`).join("");
      panel.innerHTML = `<div class="eyebrow"><i class="pulse"></i>${tr("Seu WAV + foto original", "Your WAV + original photo")}</div>
    <h2 id="dialog-title">${label} <em>${coordinates(item)}</em></h2>
    <div class="sg-map"></div>
    <div class="sg-ribbon" aria-label="${tr("Ordem lida no WAV", "Order heard in WAV")}">
     ${view.candidates.map((c, i) => `<div class="${i === item.at ? "sg-chosen" : ""}"><i>${two(i)}</i><div>${notes(c.heard)}</div></div>`).join("")}
    </div>
    <div class="sg-split">
      <span>${tr("Baixo", "Bass")} <strong>${letters(view.bass)}</strong></span>
      <span>${label} <strong>${letters(item.heard)} → ${letters(item.word)}</strong></span>
    </div>
    <p role="status" class="sg-check">${tr("O áudio e a foto apontam para este símbolo. O leitor ainda não viu o logo de referência.", "The sound and photo point here. The reader hasn’t seen the reference logo yet.")}</p>
    <div class="links">
      ${btn("sg-confirm", icon("scan") + tr("Conferir pixels", "Check pixels"), "sg-confirm")}
      ${btn("dig-save", icon("save") + " WAV")}
      ${btn("proof", run + icon("next"))}
    </div>
    <details><summary>${tr("Como foi lido?", "How was it read?")}</summary>
     <p>${tr(
       `O leitor mediu o WAV desta partida. Dezesseis sinos identificam os arranjos. A foto revelou ${view.count.toLocaleString("pt-BR")} formas. As nove mais incomuns correspondem às nove melodias. O baixo escolheu a faixa antes da comparação visual. Em outra partida, a mesma forma pode mudar de faixa.`,
       `The reader measured this round’s WAV. Sixteen chimes identify the layouts. The photo yielded ${view.count.toLocaleString("en-US")} shapes. The nine most unusual ones correspond to the nine melodies. The bass picked a track before the visual check. In another round the same shape can change track.`,
     )}</p>
    </details>`;
      mapPhoto(q(".sg-map"), photo, item, tr);
      const check = q(".sg-confirm");
      check.onclick = async () => {
        check.disabled = true;
        try {
          const accepted = await view.verify();
          if (!panel.isConnected) return;
          if (accepted === null) return fail();
          panel.dataset.verdict = accepted ? "confirmed" : "rejected";
          q(".sg-check").textContent = accepted
            ? tr(
                "Confirmado. O recorte do WAV coincide com a referência da TypeSafe.",
                "Confirmed. The WAV’s crop matches the TypeSafe reference.",
              )
            : tr(
                "Recusado. A foto não confirma a proposta do áudio.",
                "Rejected. The photo does not confirm the audio proposal.",
              );
          check.innerHTML =
            icon(accepted ? "check" : "close") +
            (accepted ? tr("Confirmado", "Confirmed") : tr("Recusado", "Rejected"));
        } catch {
          fail();
        }
      };
    })
    .catch(fail);
}
