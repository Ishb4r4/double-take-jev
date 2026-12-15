import { labels } from "../src/code.mjs";
import { rate, voice } from "../src/music.mjs";
import { plane, overlap } from "../src/plane.mjs";
import { pictureNames } from "./match.js";
import { paintFace } from "./faces.js";

// A reversible, playable illustration of the four sets of rows.
// Nothing here can change the word in the game or the recorded answers.
const pulse = 0.198;
function phrase(notes) {
  const hop = Math.round(pulse * rate);
  const clip = new Float32Array(hop * (notes.length - 1) + Math.round(0.46 * rate));
  notes.forEach((n, i) => {
    const v = voice(n, 0.46);
    for (let j = 0; j < v.length; j++) clip[i * hop + j] += v[j] * 0.74;
  });
  return clip;
}

export function intersection(root, s, initial) {
  const { report, tr, audio, icon } = s;
  const { grid, lines } = plane(report.deck.rounds);
  const { names } = pictureNames(report, tr);
  const dialog = root.closest("dialog");
  const q = (sel) => root.querySelector(sel);
  const all = (sel) => [...root.querySelectorAll(sel)];
  const note = (r, n) => tr("Rodada ", "Round ") + (r + 1) + " · " + labels[n];
  const selected = initial.slice();
  const curves = lines.map((rows, r) =>
    rows.map(({ segments }) => {
      const d = segments.map(([x, y, a, b]) => `M${x} ${y}L${a} ${b}`).join("");
      return `<path d="${d}" class="is-r${r}"/>`;
    }),
  );
  root.innerHTML = `
    <div class="is-status">
      <div class="ct-overlap" role="status" aria-atomic="true"></div>
      <button class="is-undo" type="button">${icon("redo")}${tr("Voltar", "Restore")}</button>
    </div>
    <div class="is-stage">
      <div class="is-plane" role="group" aria-label="${tr("Toque em uma forma para ouvir as quatro notas", "Tap a shape to hear its four notes")}">
       <svg viewBox="0 0 6 6" aria-hidden="true"></svg>
       ${grid.map(({ id, word }) => `<button class="is-point" type="button" data-id="${id}" aria-label="${names[id]} · ${word.map((n) => labels[n]).join(" ")}"><canvas aria-hidden="true"></canvas></button>`).join("")}
      </div>
      <div class="is-keys">
        ${lines
          .map(
            (
              rows,
              r,
            ) => `<div role="group" class="is-r${r}" aria-label="${tr("Rodada ", "Round ") + (r + 1)}">
        <b aria-hidden="true">0${r + 1}</b>
        ${rows.map((_, n) => `<button type="button" aria-label="${note(r, n)}">${labels[n]}</button>`).join("")}
        </div>`,
          )
          .join("")}
      </div>
    </div>
    <div class="is-info">
      <div class="is-picked"></div>
      <button type="button" class="is-clear">${tr("Limpar", "Clear")}</button>
    </div>`;
  const dots = all(".is-point"),
    keys = all(".is-keys button");
  const paths = q(".is-plane svg"),
    status = q(".ct-overlap"),
    picked = q(".is-picked");
  let playing;
  const silence = () => {
    playing?.cancel();
    playing = null;
  };
  function listen(notes) {
    silence();
    if (!audio.enabled && audio.available && !audio.userMuted) s.listen();
    if (!audio.enabled) return;
    try {
      playing = audio.sample(phrase(notes), rate);
    } catch {
      s.mute();
    }
  }
  function show(riff = false) {
    let count = 0;
    paths.innerHTML = selected
      .map((n, i) => {
        if (n === null) return "";
        count++;
        return curves[i][n];
      })
      .join("");
    if (riff && !s.reduced)
      for (const [i, path] of [...paths.children].entries()) {
        path.animate?.([{ opacity: 0.14 }, { opacity: 1 }], {
          duration: pulse * 830,
          delay: i * pulse * 1000,
          fill: "backwards",
        });
      }
    const matches = overlap(grid, selected);
    dots.forEach((b, i) => {
      const yes = matches.includes(grid[i]);
      b.classList.toggle("is-match", yes);
      b.classList.toggle("is-alone", yes && matches.length === 1);
      b.setAttribute("aria-pressed", String(yes));
    });
    keys.forEach((b, i) => b.setAttribute("aria-pressed", String(selected[Math.floor(i / 3)] === i % 3)));
    const a = count === 1 ? tr("1 nota", "1 note") : count + tr(" notas", " notes");
    const b = matches.length === 1 ? tr("1 forma", "1 shape") : matches.length + tr(" formas", " shapes");
    status.innerHTML = a + icon("next") + b;
    status.setAttribute("aria-label", a + ", " + b + ". " + matches.map(({ id }) => names[id]).join(". "));
    q(".is-undo").disabled = selected.every((v, i) => v === initial[i]);
    q(".is-clear").disabled = !count;
    picked.textContent =
      matches.length === 1
        ? names[matches[0].id]
        : matches.length === 0
          ? tr("As notas não se cruzam", "The notes don't meet")
          : count === 0
            ? tr("Toque em uma letra", "Tap a letter")
            : tr("Escolha outra rodada", "Pick another round");
  }
  dots.forEach((b, i) => {
    const { id, word } = grid[i];
    paintFace(b.firstElementChild, s, id);
    b.onclick = () => {
      selected.splice(0, 4, ...word);
      listen(word);
      show(true);
    };
    b.onkeydown = (e) => {
      const delta = { ArrowRight: 1, ArrowLeft: 2, ArrowDown: 3, ArrowUp: 6 }[e.key];
      if (!delta) return;
      e.preventDefault();
      const x = Math.floor(i / 3) * 3 + ((i + delta) % 3);
      dots[delta > 2 ? (i + delta) % 9 : x].focus();
    };
  });
  keys.forEach(
    (b, k) =>
      (b.onclick = () => {
        const r = Math.floor(k / 3),
          n = k % 3;
        selected[r] = selected[r] === n ? null : n;
        if (selected[r] === null) silence();
        else listen([n]);
        show();
      }),
  );
  q(".is-undo").onclick = () => {
    silence();
    selected.splice(0, 4, ...initial);
    show();
  };
  q(".is-clear").onclick = () => {
    silence();
    selected.fill(null);
    show();
  };
  const off = () => {
    silence();
    document.removeEventListener("visibilitychange", silence);
    dialog.removeEventListener("close", off);
  };
  document.addEventListener("visibilitychange", silence);
  dialog.addEventListener("close", off);
  root.closest(".dialog-content").addEventListener("click", (e) => {
    if (e.target.closest("[data-do]")) off();
  });
  show();
}
