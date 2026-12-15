import { deal, decode, labels, rng } from "../src/code.mjs";
import { glass } from "./glass.js";

export function game(main, s, saved) {
  const { tr, icon, btn, audio, photo, report, reduced } = s;
  const pieces = glass(photo, report.candidates);
  let seed = saved?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  let deck = deal(seed),
    begun = saved?.begun ?? false,
    answers = saved?.answers ?? [];
  let lock = 0;
  const keyName = (i) => tr("Símbolo ", "Symbol ") + (i + 1);
  function piece(i) {
    const { url, tone } = pieces[i];
    return `<span class="piece" data-piece="${i}" style="--tint:${tone}"><span class="number">0${i + 1}</span><img alt="${keyName(i)}" draggable="false" src="${url}"></span>`;
  }
  function board() {
    return `<div class="grid-pick">${deck.atlas.map(piece).join("")}</div>`;
  }
  function rows() {
    return `<div class="rows">${deck.rounds[answers.length]
      .map((row, k) =>
        btn(
          "row" + k,
          `<strong>${labels[k]}</strong><span class="row-inner">${row.map(piece).join("")}</span>${icon("next")}`,
          "pick",
          tr("Linha ", "Row ") + labels[k] + ", " + row.map((i) => i + 1).join(", "),
        ),
      )
      .join("")}</div>`;
  }
  function progress() {
    return `<div class="progress" aria-label="${tr("Respostas", "Answers")}">${[0, 1, 2, 3].map((k) => `<div class="${k === answers.length ? "now" : k < answers.length ? "past" : ""}"><span>${k + 1}</span>${labels[answers[k]] ?? "·"}</div>`).join("")}</div>`;
  }
  const back = () => btn("home", icon("back") + tr("Início", "Home"), "back");
  const notice = tr("Uma mentira permitida", "One lie allowed");
  function stage(leading, title, description, actions, art, kind) {
    return `<section class="game stage ${kind}">
      <div class="copy">
        <div class="eyebrow"><i class="pulse"></i>${leading}</div>
        <h2>${title}</h2>
        <p class="description">${description}</p>
        ${actions}
      </div>
      <div class="game-art">${art}</div>
      <div class="crumb">${back()}</div>
    </section>`;
  }
  function reveal() {
    const { id, corrected, word } = decode(deck.rounds, answers);
    const colored = (k) => `<em>${k}</em>`;
    const msg =
      corrected === null
        ? tr("Você disse a verdade nas quatro rodadas.", "You told the truth in all four rounds.")
        : tr(
            `Você mentiu na ${colored(corrected + 1 + "ª rodada")}. Escolheu ${labels[answers[corrected]]}, mas seu símbolo estava na linha ${labels[word[corrected]]}.`,
            `You lied in ${colored("round " + (corrected + 1))}. You chose ${labels[answers[corrected]]}, but your symbol was in row ${labels[word[corrected]]}.`,
          );
    const trace = `<div class="progress result-code">${answers.map((v, i) => `<div class="${i === corrected ? "changed" : "past"}"><span>${i + 1}</span>${i === corrected ? "<del>" + labels[v] + "</del>" : ""}${labels[word[i]]}</div>`).join("")}</div>`;
    const random = rng(seed);
    const dots = Array.from(
      { length: 68 },
      () =>
        `<i style="--a:${360 * random()}deg;--r:${29 + 17 * random()}%;--s:${1 + random() * 3}px;--d:${-random() * 3}s"></i>`,
    ).join("");
    const art = `<div class="prize" style="--tint:${pieces[id].tone}"><div class="burst">${dots}</div>${piece(id)}<div class="stamp">${tr("Símbolo", "Symbol")} 0${id + 1}</div></div>`;
    const actions =
      trace +
      `<div class="actions">${btn("again", icon("redo") + tr("De novo", "Play again"), "primary")}${btn("hunt", icon("play") + tr("Ver a busca", "Watch the hunt"), "outline")}</div>`;
    return stage(
      tr("Leitura completa", "Reading complete"),
      tr("Era <em>este.</em>", "You picked <wbr><em>this one.</em>"),
      msg,
      actions,
      art,
      "won",
    );
  }
  function render(flip = false) {
    const before = new Map();
    if (flip && !reduced)
      for (const p of main.querySelectorAll("[data-piece]"))
        before.set(p.dataset.piece, p.getBoundingClientRect());
    if (!begun) {
      main.innerHTML = stage(
        notice,
        tr("Pense em um <wbr><em>símbolo.</em>", "Pick a <wbr><em>symbol.</em>"),
        tr(
          "Escolha um dos nove em segredo, sem clicar. Vou fazer quatro perguntas e descobrir qual é, mesmo que você minta uma vez.",
          "Choose one in your head. Don’t click it. I’ll ask four questions and find your symbol, even if you lie once.",
        ),
        `<div class="actions">${btn("ready", tr("Memorizei", "Got it") + icon("next"), "primary")}</div>`,
        board(),
        "memorize",
      );
    } else if (answers.length < 4) {
      main.innerHTML = stage(
        tr("Rodada ", "Round ") + (answers.length + 1) + " / 4",
        tr("Em qual <wbr><em>linha?</em>", "Which <wbr><em>row?</em>"),
        tr(
          "Toque na linha do seu símbolo. Em uma rodada, se quiser, escolha uma linha falsa.",
          "Tap the row with your symbol. Once, if you like, pick a false row.",
        ),
        progress() +
          btn(
            "undo",
            icon("back") + (answers.length ? tr("Desfazer", "Undo") : tr("Ver os nove", "See all nine")),
            "undo",
          ),
        rows(),
        "question",
      );
    } else main.innerHTML = reveal();
    if (!reduced && before.size) {
      for (const p of main.querySelectorAll("[data-piece]")) {
        const from = before.get(p.dataset.piece),
          to = p.getBoundingClientRect();
        if (!from || !to.width) continue;
        const x = from.left + from.width * 0.5 - to.left - to.width * 0.5,
          y = from.top + from.height * 0.5 - to.top - to.height * 0.5;
        const a = p.animate(
          [
            { transform: `translate(${x}px,${y}px) scale(${from.width / to.width})`, opacity: 0.85 },
            { transform: "none", opacity: 1 },
          ],
          { duration: answers.length === 4 ? 600 : 415, easing: "cubic-bezier(.22,.78,.2,1)" },
        );
        p.style.zIndex = 2;
        a.onfinish = () => (p.style.zIndex = "");
      }
    }
    const heading = main.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  function action(id) {
    if (performance.now() < lock && id.startsWith("row")) return;
    if (id === "again") {
      seed = crypto.getRandomValues(new Uint32Array(1))[0];
      deck = deal(seed);
      begun = false;
      answers = [];
      render();
      return;
    }
    if (id === "ready" && !begun) {
      begun = true;
      audio.play("start");
    } else if (id === "undo" && answers.length < 4) {
      if (answers.length) answers.pop();
      else begun = false;
    } else if (/^row[0-2]$/.test(id) && begun && answers.length < 4) {
      audio.play(answers.length);
      answers.push(Number(id.at(-1)));
      if (answers.length === 4) audio.play("hit");
    } else return;
    lock = performance.now() + (reduced ? 120 : 390);
    render(true);
  }
  render();
  return {
    action,
    snapshot: () => ({ seed, begun, answers }),
    key(e) {
      const k = labels.indexOf(e.key.toUpperCase());
      if (begun && k >= 0) action("row" + k);
      if (e.key === "Backspace" && begun) {
        e.preventDefault();
        action("undo");
      }
      if ((e.key === "Enter" || e.code === "Space") && !e.target.closest("button")) {
        e.preventDefault();
        if (!begun) action("ready");
        else if (answers.length === 4) action("again");
      }
    },
  };
}
