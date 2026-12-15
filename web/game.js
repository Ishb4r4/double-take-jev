import { deal, decode, encode, labels, rng } from "../src/code.mjs";
import { glass } from "./glass.js";

// Only the shuffle and 1–3 answers are kept. Never record the secret symbol.
// An in-memory copy lets Home → Classic work even if storage is unavailable.
const sessionKey = "double-take:classic:1";
let pending;
function readRound() {
  let data = pending;
  try {
    if (data === undefined) data = JSON.parse(sessionStorage.getItem(sessionKey));
    if (
      Number.isInteger(data?.seed) &&
      data.seed >>> 0 === data.seed &&
      Array.isArray(data.answers) &&
      data.answers.length > 0 &&
      data.answers.length < 4 &&
      data.answers.every((v) => v === 0 || v === 1 || v === 2)
    )
      return { seed: data.seed, begun: true, answers: data.answers };
  } catch {
    /* Private browsing or a local file can disable session storage. */
  }
}
function saveRound(data) {
  pending = data;
  try {
    if (data) sessionStorage.setItem(sessionKey, JSON.stringify(data));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    /* Always keep the in-memory round playable. */
  }
}
export function pendingClassic() {
  return !!readRound();
}

export function game(main, s, saved) {
  const { tr, icon, btn, audio, photo, report, reduced } = s;
  const pieces = glass(photo, report.candidates);
  const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const state = saved ?? readRound();
  let seed = state?.seed ?? freshSeed();
  let deck = deal(seed),
    begun = state?.begun ?? false,
    answers = state?.answers?.slice() ?? [],
    checking = state?.checking ?? false,
    actual = state?.actual ?? null,
    lock = 0;
  const keyName = (i) => tr("Símbolo ", "Symbol ") + (i + 1);
  function piece(i) {
    const { url, tone } = pieces[i];
    return `<span class="piece" data-piece="${i}" style="--tint:${tone}"><span class="number" aria-hidden="true">0${i + 1}</span><img alt="${keyName(i)}" draggable="false" src="${url}"></span>`;
  }
  function board() {
    const cards = deck.atlas.map((i) =>
      checking ? btn("actual" + i, piece(i), "classic-card", keyName(i)) : piece(i),
    );
    return `<div class="grid-pick">${cards.join("")}</div>`;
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
    const summary = answers.length
      ? tr("Respostas", "Answers") + ", " + answers.map((v) => labels[v]).join(", ")
      : tr("Nenhuma resposta", "No answers yet");
    return `<div class="progress" role="img" aria-label="${summary}">${[0, 1, 2, 3].map((k) => `<div class="${k === answers.length ? "now" : k < answers.length ? "past" : ""}"><span>${k + 1}</span>${labels[answers[k]] ?? "·"}</div>`).join("")}</div>`;
  }
  const back = () => btn("home", icon("back") + tr("Início", "Home"), "back", tr("Início", "Home"));
  const notice = tr("Uma mentira permitida", "One lie allowed");
  function stage(leading, title, description, actions, art, kind) {
    return `<section class="game stage ${kind}">
      <div class="copy">
        <div class="eyebrow" id="classic-step"><i class="pulse"></i>${leading}</div>
        <h2 aria-describedby="classic-step classic-detail">${title}</h2>
        <p class="description" id="classic-detail">${description}</p>
        ${actions}
      </div>
      <div class="game-art">${art}</div>
      <div class="crumb">${back()}</div>
    </section>`;
  }
  function canInvite(guess) {
    return (
      typeof s.invite === "function" && guess.corrected !== null && (actual === null || actual === guess.id)
    );
  }
  function reveal() {
    const guess = decode(deck.rounds, answers);
    const invite = canInvite(guess);
    // Beyond one discrepancy, four letters alone cannot reveal the intended symbol.
    // Compare against the player's explicit choice without altering the original answers.
    const id = actual ?? guess.id;
    const word = actual === null ? guess.word : encode(deck.rounds, id);
    const errors = word.flatMap((v, i) => (v === answers[i] ? [] : [i]));
    const [k] = errors,
      missed = errors.length > 1;
    const msg = missed
      ? tr(
          `Apontei o 0${guess.id + 1}. Para o 0${id + 1}, <em>${errors.length} respostas</em> não batem. Só consigo corrigir uma.`,
          `I guessed 0${guess.id + 1}. For 0${id + 1}, <em>${errors.length} answers</em> differ. I can correct only one.`,
        )
      : k === undefined
        ? tr(
            "As quatro respostas batem. Na próxima, tente me enganar uma vez.",
            "All four answers match. Try slipping in a lie next time.",
          )
        : tr(
            `Na <em>${k + 1}ª rodada</em>, você marcou ${labels[answers[k]]} em vez de ${labels[word[k]]}.`,
            `You chose ${labels[answers[k]]} instead of ${labels[word[k]]} in <em>round ${k + 1}</em>.`,
          ) +
          (invite ? tr(" Abra o desafio e passe o celular.", " Start a challenge and pass the phone.") : "");
    const trace = `<div class="progress result-code">${answers
      .map((v, i) => {
        const changed = word[i] !== v;
        const text =
          tr("Rodada ", "Round ") +
          (i + 1) +
          ", " +
          labels[v] +
          (changed ? tr(" em vez de ", " instead of ") + labels[word[i]] : "");
        return `<div role="img" aria-label="${text}" class="${changed ? "changed" : "past"}"><span>${i + 1}</span>${changed ? "<del>" + labels[v] + "</del>" : ""}${labels[word[i]]}</div>`;
      })
      .join("")}</div>`;
    const random = rng(seed);
    const dots = Array.from(
      { length: reduced ? 15 : 38 },
      () =>
        `<i style="--a:${360 * random()}deg;--r:${29 + 17 * random()}%;--s:${1 + random() * 3}px;--d:${-random() * 3}s"></i>`,
    ).join("");
    const art = `<div class="prize" style="--tint:${pieces[id].tone}"><div class="burst" aria-hidden="true">${dots}</div>${piece(id)}<div class="stamp">${tr("Símbolo", "Symbol")} 0${id + 1}</div></div>`;
    const primaryAction = invite
      ? btn("invite", tr("Desafiar amigo", "Challenge a friend"), "primary")
      : missed
        ? btn(
            "retry",
            icon("redo") + tr("Refazer", "Retry"),
            "primary",
            tr("Repetir a mesma partida", "Retry the same deal"),
          )
        : btn("again", icon("redo") + tr("De novo", "Play again"), "primary");
    const actions =
      trace +
      `<div class="actions">${primaryAction}${btn("duel", icon("eye") + tr("Pegue minha mentira", "Catch my lie"), "outline")}</div>
      <div class="classic-links">
        ${btn("check-pick", actual === null ? tr("Errei o símbolo?", "Wrong symbol?") : tr("Conferir outro", "Check another"))}
        ${btn("undo", tr("Desfazer", "Undo"), "plain", tr("Refazer a quarta rodada", "Redo round four"))}
        ${invite ? btn("again", tr("De novo", "Play again")) : btn("hunt", tr("Ver a busca", "Watch hunt"))}
      </div>`;
    return stage(
      missed ? tr("Limite da correção", "Correction limit") : tr("Leitura completa", "Reading complete"),
      (actual === null ? tr("Era o ", "I see ") : tr("Era o ", "You chose ")) + `<em>0${id + 1}.</em>`,
      msg,
      actions,
      art,
      invite ? "won classic-invite" : "won",
    );
  }
  function render(flip = false) {
    saveRound(begun && answers.length > 0 && answers.length < 4 ? { seed, answers: answers.slice() } : null);
    const before = new Map();
    if (flip && !reduced)
      for (const p of main.querySelectorAll("[data-piece]"))
        before.set(p.dataset.piece, p.getBoundingClientRect());
    if (checking) {
      main.innerHTML = stage(
        tr("Conferir respostas", "Check answers"),
        tr("Qual era <em>o seu?</em>", "Which was <em>yours?</em>"),
        tr(
          "Toque no símbolo que você escolheu. Vou comparar as quatro respostas.",
          "Tap your secret symbol. I’ll check all four answers against it.",
        ),
        `<div class="actions">${btn("cancel-check", icon("back") + tr("Voltar", "Back"), "outline")}</div>`,
        board(),
        "memorize checking",
      );
    } else if (!begun) {
      main.innerHTML = stage(
        notice,
        tr("Pense em um <wbr><em>símbolo.</em>", "Pick a <wbr><em>symbol.</em>"),
        tr(
          "Guarde o número em segredo, sem tocar. Em quatro rodadas vou descobri-lo, mesmo se você mentir uma vez.",
          "Remember its number. Don’t tap it. I’ll find it in four rounds, even if you lie once.",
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
          "Toque na linha do seu símbolo ou tecle A, B ou C. Só vale mentir uma vez.",
          "Tap the row with your symbol or press A, B or C. You can lie once in total.",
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
      // Read all geometry before applying any transforms.
      const after = Array.from(main.querySelectorAll("[data-piece]"), (p) => [p, p.getBoundingClientRect()]);
      for (const [p, to] of after) {
        const from = before.get(p.dataset.piece);
        if (!from || !to.width || !p.animate) continue;
        const x = from.left + from.width * 0.5 - to.left - to.width * 0.5,
          y = from.top + from.height * 0.5 - to.top - to.height * 0.5;
        const a = p.animate(
          [
            { transform: `translate(${x}px,${y}px) scale(${from.width / to.width})`, opacity: 0.85 },
            { transform: "none", opacity: 1 },
          ],
          { duration: answers.length === 4 ? 510 : 320, easing: "cubic-bezier(.22,.78,.2,1)" },
        );
        p.style.zIndex = 2;
        a.onfinish = () => (p.style.zIndex = "");
      }
    }
    const heading = main.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  function action(id, keyboard = false) {
    if (!keyboard && performance.now() < lock && id.startsWith("row")) return;
    if (id === "invite") {
      if (!checking && answers.length === 4 && canInvite(decode(deck.rounds, answers))) {
        s.invite(seed, answers.slice());
      }
      return;
    }
    if (id === "again" || id === "retry") {
      if (id === "again") {
        seed = freshSeed();
        deck = deal(seed);
      }
      begun = false;
      answers = [];
      checking = false;
      actual = null;
      render();
      return;
    }
    if (id === "ready" && !begun) {
      begun = true;
      audio.play("start");
    } else if (id === "check-pick" && answers.length === 4) {
      checking = true;
    } else if (id === "cancel-check" && checking) {
      checking = false;
    } else if (checking && /^actual[0-8]$/.test(id)) {
      actual = Number(id.at(-1));
      checking = false;
    } else if (id === "undo" && begun) {
      if (checking) checking = false;
      else {
        actual = null;
        if (answers.length) answers.pop();
        else begun = false;
      }
    } else if (/^row[0-2]$/.test(id) && begun && answers.length < 4) {
      audio.play(answers.length);
      answers.push(Number(id.at(-1)));
      if (answers.length === 4) audio.play("hit");
    } else return;
    lock = performance.now() + (reduced ? 110 : 260);
    render(true);
  }
  render();
  return {
    action,
    snapshot: () => ({ seed, begun, answers: answers.slice(), checking, actual }),
    key(e) {
      const k = labels.indexOf(e.key.toUpperCase());
      if (checking && /^[1-9]$/.test(e.key)) action("actual" + (Number(e.key) - 1));
      else if (begun && k >= 0) action("row" + k, true);
      if (e.key === "Backspace" && begun) {
        e.preventDefault();
        action("undo");
      }
      if ((e.key === "Enter" || e.code === "Space") && !e.target.closest("button")) {
        const primary = main.querySelector("button.primary:not(:disabled)");
        if (primary) {
          e.preventDefault();
          primary.click();
        }
      }
    },
  };
}
