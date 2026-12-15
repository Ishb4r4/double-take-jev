import { decode, labels } from "../src/code.mjs";
import { celebrate } from "./celebrate.js";
import { archiveFor, loadError } from "./archive.js";

// Describe silhouette and relative position, never the right row or cell.
// The supplied board has nine distinct crop sizes. Use its descriptions
// only for this photo, even if a new deal rearranges all the strips.
export function pictureNames(report, tr) {
  if (report.input.puzzle === "2b374ae7a68eebcf6bbe798e197581b2d5b959a2c551b59e192a7306f60dc56b") {
    const shapes = {
      "19x19": tr("dois anéis ao lado de uma barra", "two rings beside a bar"),
      "21x30": tr("elos verticais com um cubo no meio", "upright links with a cube between them"),
      "26x23": tr("coração com ponta de losango", "heart with a diamond tip"),
      "29x32": tr("arco sobre um cubo à esquerda", "arch above a cube on the left"),
      "23x24": tr("hexágono com dois ganchos", "hexagon with two hooks"),
      "26x21": tr("nuvem com alça à direita", "cloud with a loop on the right"),
      "31x32": tr("cubo largo com círculo no meio", "wide cube with a circle in the middle"),
      "29x26": tr("arco com ponto e elo inclinado", "arch with a dot and a slanted link"),
      "30x28": tr("dois elos ovais com pontos", "two oval links with dots"),
    };
    const names = report.candidates.map(({ w, h }) => shapes[w + "x" + h]);
    if (names.every(Boolean))
      return {
        target: tr(
          "cubo pequeno entre dois elos angulares, um acima do outro",
          "small cube between two angular links, one above the other",
        ),
        names,
      };
  }
  // A different board can have different shapes. Give comparable proportions,
  // relative to a height of ten, without identifying a candidate as the logo.
  return {
    target: tr(
      "cubo entre dois elos, cerca de 7 de largura por 10 de altura",
      "cube between two links, about 7 wide by 10 high",
    ),
    names: report.candidates.map(({ w, h }, i) => {
      const width = Math.round((10 * w) / h);
      return tr(
        `símbolo ${i + 1}, largura ${width} e altura 10`,
        `symbol ${i + 1}, ${width} wide by 10 high`,
      );
    }),
  };
}

// A blind human run on the same strips. No prior answer or coordinate is shown.
export function match(main, s, saved) {
  const { tr, report, btn, icon, audio, live, packet } = s;
  const { result, reading, deck } = report;
  const opponent = live ? "Jev" : tr("Leitor", "Reader");
  const you = tr("Você", "You");
  let data,
    dead = false,
    lock = 0;
  let rows = saved?.rows?.slice() || [],
    cell = saved?.cell ?? -1,
    lab = saved?.lab?.slice() ?? null;
  const home = () => btn("home", icon("back") + tr("Início", "Home"), "vs-back");
  const shot = (path, alt = "") => `<img src="${data.url(path)}" alt="${alt}" draggable="false">`;
  const pictures = pictureNames(report, tr);
  const target = () =>
    shot(data.plan.state.target, tr("Logo da TypeSafe", "TypeSafe symbol") + ", " + pictures.target);
  const code = (a) => a.map((v) => labels[v]).join("");

  const pitch = () =>
    live ? tr("Você × Jev", "You × Jev") : tr("Você × leitor local", "You × local reader");
  function render() {
    if (dead || !data) return;
    if (window.scrollY > 0) window.scrollTo(0, 0);
    const step = rows.length;
    const grid = step === 4;
    const k = step + 1;
    const title = grid
      ? tr("Marque o <em>logo.</em>", "Pin the <em>logo.</em>")
      : tr("Qual é a <em>linha?</em>", "Which <em>row?</em>");
    const tip = grid
      ? tr(
          "Última checagem. Toque no símbolo exato. A posição confirma ou veta o código.",
          "Final check. Tap the exact symbol. Its position confirms or vetoes your code.",
        )
      : tr(
          "Ache o símbolo ao lado e toque na linha dele. Procure o cubo no centro.",
          "Tap the row with this symbol. Look for the little cube in the middle.",
        );
    const strip = (v, i) =>
      btn(
        "vs-row" + i,
        `<b>${v}</b>` + shot(data.plan.questions["row" + k].criteria[v]) + icon("next"),
        "vs-row",
        tr("Linha ", "Row ") + v,
      );
    const atlas = () =>
      `<div class="vs-atlas">${shot(data.plan.state.atlas)}${deck.atlas.map((_, i) => btn("cell" + i, `<span>${i + 1}</span>`, "vs-cell", tr("Posição ", "Position ") + (i + 1))).join("")}</div>`;
    if (cell >= 0) {
      results();
      return;
    }
    main.innerHTML = `<section class="vs">
   <div class="vs-copy">
    <div id="vs-step" class="eyebrow"><i class="pulse"></i>${pitch()} <b>/</b> 0${k} &nbsp;·&nbsp; 05</div>
    <h2 tabindex="-1" aria-describedby="vs-step vs-ref">${title}</h2>
    <div id="vs-ref" class="vs-ref">${target()}<p>${tip}</p></div>
    <div class="vs-progress" role="img" aria-label="${rows.length ? tr("Respostas", "Answers") + ", " + rows.map((v) => labels[v]).join(", ") : tr("Nenhuma resposta", "No answers yet")}">${[0, 1, 2, 3, 4].map((i) => `<b class="${i === step ? "here" : ""}">${i === 4 ? icon("scan") : (labels[rows[i]] ?? "·")}</b>`).join("")}</div>
    <div class="vs-caption">${live ? tr("Imagens originais da requisição ao Jev.", "Original images from the Jev request.") : tr("Imagens da execução local.", "Images from the local run.")}</div>
   </div>
   <div class="vs-play">${grid ? atlas() : labels.map(strip).join("")}</div>
   <div class="vs-nav">${home()}${step ? btn("vs-undo", icon("redo") + tr("Desfazer", "Undo"), "vs-back") : ""}</div></section>`;
    main.querySelectorAll(".vs-play button").forEach((button, i) => {
      const ids = grid ? [deck.atlas[i]] : deck.rounds[step][i];
      const key = grid ? String(i + 1) : labels[i];
      button.setAttribute("aria-label", button.title + ", " + ids.map((id) => pictures.names[id]).join(", "));
      button.setAttribute("aria-keyshortcuts", key);
      button.title = tr("Tecle ", "Press ") + key;
    });
    main.querySelector("h2").focus({ preventScroll: true });
  }
  function results() {
    const truth = result.word;
    const score = (a) => a.filter((v, i) => v === truth[i]).length;
    const hit = deck.atlas[cell] === result.id;
    const exact = score(rows) === 4 && hit;
    const solved = score(rows) >= 3 && hit;
    const title = exact
      ? tr("Na <em>mosca.</em>", "<em>Spot on.</em>")
      : solved
        ? tr("Erro <em>corrigido.</em>", "Error <em>fixed.</em>")
        : tr("Sinal <em>vetado.</em>", "Match <em>vetoed.</em>");
    const desc = exact
      ? tr("Quatro linhas e a posição exata na grade.", "All four rows and the exact tile.")
      : !hit
        ? tr(
            "A posição que você marcou não bate com o recorte original.",
            "Your tile doesn’t match the original crop.",
          )
        : solved
          ? tr(
              "A posição confirmou o logo mesmo com um erro na rodada ",
              "The tile confirmed the logo despite a miss in round ",
            ) +
            (decode(deck.rounds, rows).corrected + 1) +
            "."
          : tr(
              "A posição está certa, mas duas ou mais linhas erradas apontam para outro símbolo.",
              "Right tile, but two or more misses point to another symbol.",
            );
    const line = (label, a, pos) => {
      const hits = score(a) + Number(pos === result.id);
      const choices = a.map((v, k) => labels[v] + (v === truth[k] ? "" : tr(" errada", " wrong"))).join(", ");
      const place =
        pos === result.id ? tr("posição certa", "correct tile") : tr("posição errada", "wrong tile");
      return `<div class="vs-line" role="img" aria-label="${label}, ${choices}, ${place}, ${hits}/5"><span>${label}</span>${a.map((v, k) => `<b class="${v === truth[k] ? "yes" : "no"}">${labels[v]}</b>`).join("")}<b class="${pos === result.id ? "yes" : "no"}">${icon(pos === result.id ? "check" : "close")}</b><strong>${hits}/5</strong></div>`;
    };
    const actions = `<div class="vs-options">${btn("vs-song", icon("vinyl") + tr("Ouvir jogada", "Play my picks"), "primary")}${btn("vs-again", icon("redo") + tr("Repetir", "Retry"), "outline")}</div>`;
    main.innerHTML = `<section class="vs vs-end"><div class="vs-copy">
   <div class="eyebrow"><i class="pulse"></i>${pitch()} <b>/</b> ${tr("Resultado", "Result")}</div>
   <h2 tabindex="-1" aria-describedby="vs-outcome vs-score">${title}</h2><p id="vs-outcome" class="vs-text">${desc}</p>
   <div id="vs-score" class="vs-score">${line(you, rows, deck.atlas[cell])}${line(opponent, reading.rows, reading.spatial)}</div>
   <div class="vs-caption">${tr("4 linhas + posição · comparação com o registro salvo", "4 rows + tile · compared with the saved run")}</div>
   ${actions}</div>
   <div class="vs-machine">
    <div class="vs-meter"><span>${tr("Simule as linhas", "Test the rows")}</span>${btn("vs-reset", icon("redo") + tr("Usar alvo", "Use target"), "vs-back")}</div>
    <canvas width="860" height="420" aria-hidden="true"></canvas>
    <div class="vs-feedback" role="status"></div>
    <div class="vs-lab"></div>
    <p>${tr("Comece com suas quatro letras e troque uma de cada vez. A posição na grade só conta no placar.", "Start with your four letters and change one at a time. Your tile only counts on the scoreboard.")}</p>
   </div>
   <div class="vs-nav">${home()}${btn("duel", icon("scan") + tr("Caso do dia", "Daily case"), "vs-back")}${btn("proof", icon("eye") + tr("Ver prova", "View proof"), "vs-back")}</div>
   </section>`;
    simulate();
    main.querySelector("h2").focus({ preventScroll: true });
  }
  function simulate() {
    // Keep the player's score and the editable experiment independent.
    lab ??= rows.slice();
    const decoded = decode(deck.rounds, lab);
    const pos = report.candidates[decoded.id],
      ok = decoded.id === result.id;
    const box = main.querySelector(".vs-machine");
    box.classList.toggle("vs-reject", !ok);
    const coords = "X " + pos.x + " · Y " + pos.y;
    box.querySelector(".vs-lab").innerHTML = lab
      .map((v, i) =>
        btn(
          "bit" + i,
          labels[v],
          v === result.word[i] ? "" : "alter",
          tr("Trocar letra ", "Change letter ") + (i + 1) + " · " + labels[v],
        ),
      )
      .join("");
    const verdict = ok
      ? decoded.corrected === null
        ? tr("Confirmado", "Confirmed")
        : tr("Corrigido", "Repaired")
      : tr("Vetado", "Vetoed");
    box.querySelector(".vs-feedback").innerHTML =
      `<b>${icon(ok ? "check" : "close")}${verdict}</b><span>${code(lab)} → ${code(decoded.word)}</span><span class="vs-detail">${pictures.names[decoded.id]}, ${coords}</span>`;
    const canvas = box.querySelector("canvas");
    const c = canvas.getContext("2d");
    if (!c) {
      canvas.hidden = true;
      box.querySelector(".vs-detail").classList.remove("vs-detail");
      return;
    }
    c.fillStyle = "#08060b";
    c.fillRect(0, 0, 860, 420);
    const scale = Math.min(548 / s.photo.width, 372 / s.photo.height);
    const W = s.photo.width * scale,
      H = s.photo.height * scale,
      Y = (420 - H) / 2;
    c.imageSmoothingEnabled = true;
    c.drawImage(s.photo, 16, Y, W, H);
    const u = 16 + (pos.x + pos.w / 2) * scale,
      v = Y + (pos.y + pos.h / 2) * scale;
    c.strokeStyle = c.fillStyle = ok ? "#dcff81" : "#ff75ab";
    c.lineWidth = 3;
    c.strokeRect(u - 18, v - 18, 36, 36);
    c.beginPath();
    c.moveTo(u + 18, v);
    c.lineTo(584, v);
    c.lineTo(604, 210);
    c.stroke();
    c.fillStyle = "#000";
    c.fillRect(604, 86, 244, 244);
    c.strokeRect(604, 86, 244, 244);
    c.imageSmoothingEnabled = false;
    const z = 202 / Math.max(pos.w, pos.h);
    c.drawImage(
      s.photo,
      pos.x,
      pos.y,
      pos.w,
      pos.h,
      726 - (pos.w * z) / 2,
      208 - (pos.h * z) / 2,
      pos.w * z,
      pos.h * z,
    );
    c.fillStyle = "#eee";
    c.font = "32px Plex,monospace";
    c.textAlign = "center";
    c.fillText("X " + pos.x + "   Y " + pos.y, 726, 376, 241);
  }
  function action(id, fromKey = false) {
    if (!data || dead) return;
    if (id === "vs-again") {
      rows = [];
      cell = -1;
      lab = null;
      lock = 0;
      render();
      return;
    }
    if (id === "vs-undo" && rows.length && cell < 0) {
      rows.pop();
      lock = 0;
      render();
      return;
    }
    if (cell >= 0) {
      if (id === "vs-song") return s.navigate("mix", { word: rows, fromMatch: true, autoPlay: true });
      if (id === "vs-reset") {
        lab = result.word.slice();
        simulate();
      }
      if (/^bit[0-3]$/.test(id)) {
        const i = Number(id.at(-1));
        lab[i] = (lab[i] + 1) % 3;
        simulate();
        main.querySelector('[data-do="' + id + '"]').focus({ preventScroll: true });
      }
      return;
    }
    if (!fromKey && performance.now() < lock) return;
    if (/^vs-row[012]$/.test(id) && rows.length < 4) {
      audio.play(rows.length);
      rows.push(Number(id.at(-1)));
    } else if (/^cell[0-8]$/.test(id) && rows.length === 4) {
      cell = Number(id.at(-1));
      audio.play(
        deck.atlas[cell] === result.id && decode(deck.rounds, rows).id === result.id ? "hit" : "sweep",
      );
    } else return;
    lock = performance.now() + 175;
    render();
    if (cell >= 0 && deck.atlas[cell] === result.id && decode(deck.rounds, rows).id === result.id)
      celebrate(main.querySelector(".vs-score"), s, true);
  }
  async function init() {
    main.innerHTML = `<section class="vs-wait"><p role="status">${tr("Conferindo as 14 imagens…", "Checking the 14 images…")}</p>${home()}</section>`;
    try {
      data = await archiveFor(packet);
      if (dead) return;
      render();
    } catch {
      if (!dead) {
        data = null;
        main.innerHTML = '<section class="vs-wait"></section>';
        loadError(main.firstChild, s, init);
      }
    }
  }
  init();
  return {
    action,
    proof: () => (lab ? { word: lab.slice(), simulation: true } : null),
    destroy() {
      dead = true;
    },
    snapshot: () => ({ cell, rows, lab }),
    key(e) {
      const k = labels.indexOf(e.key.toUpperCase());
      if (rows.length < 4 && k !== -1) action("vs-row" + k, true);
      if (rows.length === 4 && /^[1-9]$/.test(e.key)) action("cell" + (Number(e.key) - 1), true);
      if (e.key === "Backspace") {
        e.preventDefault();
        action("vs-undo");
      }
    },
  };
}
