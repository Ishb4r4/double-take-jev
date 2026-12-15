import { unzipSync } from "fflate";
import { labels } from "../src/code.mjs";

// Use the embedded, byte-for-byte PNG files. The comparison marks are
// separate layers. No coordinate or answer label is baked into any image.
function unpack(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const raw = atob(text),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
async function compareFiles(files, report) {
  if (!globalThis.crypto?.subtle) return null;
  const items = Object.entries(report.assets);
  if (items.length !== 14) return false;
  const matches = await Promise.all(
    items.map(async ([key, expected]) => {
      const hash = await crypto.subtle.digest("SHA-256", files["plates/" + key + ".png"]);
      return Array.from(new Uint8Array(hash), (c) => c.toString(16).padStart(2, "0")).join("") === expected;
    }),
  );
  return matches.every(Boolean);
}

export function inputs(root, s) {
  const { tr, icon, btn, escape, packet, report, live, download } = s;
  const { result, reading, evidence, deck } = report;
  const archive = unpack(packet.archive);
  const files = unzipSync(archive);
  const plan = JSON.parse(new TextDecoder().decode(files["request.json"])).plan;
  const urls = new Map();
  function image(path, alt) {
    if (!urls.has(path)) {
      const arr = files[path];
      let str = "";
      for (let i = 0; i < arr.length; i += 16384) str += String.fromCharCode(...arr.subarray(i, i + 16384));
      urls.set(path, "data:image/png;base64," + btoa(str));
    }
    return `<img src="${urls.get(path)}" alt="${escape(alt)}" draggable="false">`;
  }
  const name = live ? "Jev" : tr("Visão local", "Local vision");
  const items = [1, 2, 3, 4, tr("Grade", "Atlas")];
  root.innerHTML = `
    <div class="eyebrow"><i class="led"></i>${name} <b>/</b> ${live ? tr("1 requisição", "1 request") : tr("Sem API", "Zero API calls")}</div>
    <h2 id="dialog-title">${tr("Imagens da busca", "Search images")}</h2>
    <div class="inspect-layout">
      <div class="inspect-text">
        <div class="ref-image">${image(plan.state.target, tr("Logo de referência", "Reference symbol"))}<div><span>${tr("Referência", "Reference")}</span><b>TypeSafe</b></div></div>
        <div class="inspect-tabs" role="group" aria-label="${tr("Rodadas e grade", "Rounds and atlas")}">
          ${items.map((v, k) => btn("sheet" + k, v, "sheet", k < 4 ? tr("Rodada ", "Round ") + v : v)).join("")}
        </div>
        <div class="inspect-note" aria-live="polite"></div>
        ${btn("mask", icon("eye") + "<span></span>", "mask")}
      </div>
      <div class="evidence-board"></div>
    </div>
    <details class="actual"><summary>${tr("Pergunta original", "Original question")}${icon("more")}</summary><div></div></details>
    <div class="links">${btn("proof", icon("back") + tr("Ver prova", "View proof"))}<span class="file-match">14 PNG</span>${btn("archive", icon("save") + tr("Baixar ZIP", "Save ZIP"))}</div>`;
  const board = root.querySelector(".evidence-board"),
    info = root.querySelector(".inspect-note"),
    source = root.querySelector(".actual div"),
    mask = root.querySelector(".mask"),
    verification = root.querySelector(".file-match"),
    tabs = [...root.querySelectorAll(".sheet")];
  let k = 0,
    hidden = false;
  function render() {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === k)));
    mask.querySelector("span").textContent = hidden
      ? tr("Ver marcação", "Show overlay")
      : tr("Ocultar marcação", "Hide overlay");
    mask.setAttribute("aria-pressed", String(hidden));
    const q = plan.questions;
    let title, copy, questions;
    if (k < 4) {
      const row = reading.rows[k],
        right = result.word[k],
        match = row === right;
      const query = q["row" + (k + 1)];
      const strip = (
        l,
        i,
      ) => `<div class="strip ${hidden ? "" : i === right ? "right" : i === row ? "off" : ""}">
        <b>${l}</b><div>${image(query.criteria[l], tr("Linha ", "Row ") + l)}</div></div>`;
      board.innerHTML = labels.map(strip).join("");
      title = hidden
        ? tr("Qual linha?", "Which row?")
        : tr("Linha ", "Row ") + labels[row] + (match ? "" : " → " + labels[right]);
      copy = hidden
        ? tr("Na rodada ", "For round ") +
          (k + 1) +
          tr(", encontre o logo entre as três faixas.", ", find the logo in the three strips.")
        : !match
          ? tr(
              "O código corrigiu esta escolha usando as outras três respostas.",
              "The code corrected this choice using the other three answers.",
            )
          : live
            ? tr(
                "A escolha salva do Jev coincide com a linha do logo.",
                "Jev’s saved choice matches the row containing the logo.",
              )
            : tr(
                "O leitor local escolheu esta linha pela semelhança das silhuetas.",
                "The local reader picked this row by comparing silhouettes.",
              );
      questions = [query];
    } else {
      let styles = "";
      const pos = deck.atlas.indexOf(reading.spatial);
      if (live) {
        const { top, left, bottom, right } = evidence.answers.where.box;
        styles = `top:${top * 100}%;left:${left * 100}%;width:${(right - left) * 100}%;height:${(bottom - top) * 100}%`;
      } else {
        styles = `top:${(Math.floor(pos / 3) * 100) / 3}%;left:${((pos % 3) * 100) / 3}%;width:33.333%;height:33.333%`;
      }
      board.innerHTML = `<div class="atlas-sheet">${image(plan.state.atlas, tr("Grade de nove símbolos", "Nine-symbol atlas"))}${hidden ? "" : `<i style="${styles}"></i>`}</div>`;
      title = hidden
        ? tr("Onde está?", "Where is it?")
        : live
          ? "Box + Noul"
          : tr("Posição local", "Local position");
      copy = hidden
        ? tr("Encontre o logo na grade embaralhada.", "Find the logo in the shuffled atlas.")
        : live
          ? tr(
              "O contorno mostra a caixa devolvida pelo Jev. Presença (Noul) ",
              "The outline is Jev’s returned box. Presence (Noul) ",
            ) +
            evidence.answers.present.noul.toLocaleString(tr("pt-BR", "en-US"), {
              minimumFractionDigits: 3,
              maximumFractionDigits: 3,
            }) +
            "."
          : tr(
              "A célula marcada corresponde ao recorte com maior correlação na imagem original.",
              "The marked cell holds the crop with the highest correlation in the original image.",
            );
      questions = [q.where, q.present];
    }
    info.innerHTML = `<h3>${title}</h3><p>${copy}</p>`;
    source.innerHTML =
      questions
        .map(
          (q) =>
            `<p lang="en"><strong>${escape(q.type.toUpperCase())}</strong> ${escape(q.instructions)}</p>`,
        )
        .join("") +
      `<p class="small">${live ? tr("Os destaques foram adicionados ao replay após a requisição.", "Highlights were added to the replay after the request.") : tr("Estas imagens e perguntas foram preparadas para o Jev. Nesta execução, nada foi enviado.", "These questions and images were prepared for Jev. This run sent nothing.")}</p>`;
  }
  const select = (i) => {
    k = (i + 5) % 5;
    render();
  };
  tabs.forEach((t, i) => (t.onclick = () => select(i)));
  mask.onclick = () => {
    hidden = !hidden;
    render();
  };
  root.onkeydown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    select(k + (e.key === "ArrowLeft" ? -1 : 1));
    tabs[k].focus({ preventScroll: true });
  };
  root.querySelector("[data-do=archive]").onclick = () =>
    download("double-take-" + report.mode + "-inputs.zip", new Blob([archive], { type: "application/zip" }));
  render();
  compareFiles(files, report)
    .catch(() => false)
    .then((valid) => {
      if (valid === null || !root.isConnected) return;
      verification.classList.toggle("good", valid);
      verification.textContent = valid ? "14/14 PNG · SHA-256" : tr("Imagens divergentes", "Image mismatch");
      if (!valid) board.replaceChildren();
    });
}
