import { deal, encode, decode, rng } from "../src/code.mjs";
import { glass } from "./glass.js";

// Every puzzle is derived from a valid codeword and exactly one substitution.
// The player sees the four reported rows. Only the hidden symbol occurs three times.
export function duelCase(seed) {
  const random = rng(seed ^ 0x7fc30a99);
  const { rounds } = deal(seed);
  const answers = encode(rounds, Math.floor(random() * 9));
  const altered = Math.floor(random() * 4);
  answers[altered] = (answers[altered] + (random() < 0.5 ? 1 : 2)) % 3;
  return evidence(rounds, answers);
}

function evidence(rounds, answers) {
  const { id, corrected } = decode(rounds, answers);
  return { id, lie: corrected, clues: rounds.map((rows, i) => rows[answers[i]]) };
}

const today = () => new Date().toISOString().slice(0, 10);
const daySeed = (date) => (Number(date.replaceAll("-", "")) ^ 0x2a3d8e41) >>> 0;
const fresh = (mode, givenSeed) => {
  const date = today();
  const seed =
    givenSeed ?? (mode === "daily" ? daySeed(date) : crypto.getRandomValues(new Uint32Array(1))[0]);
  return {
    mode,
    date,
    seed,
    pick: -1,
    bluff: -1,
    hint: 0,
    misses: 0,
    error: false,
    won: false,
    face: -1,
    flips: 0,
  };
};

export function duel(main, s, saved) {
  const { tr, audio, icon, btn, photo, report } = s;
  const pieces = glass(photo, report.candidates);
  const storageKey = "double-take.duel.v1";
  function daily() {
    const blank = fresh("daily");
    try {
      const record = JSON.parse(localStorage.getItem(storageKey));
      if (record?.date !== blank.date) return blank;
      for (const [key, lo, hi] of [
        ["pick", -1, 8],
        ["bluff", -1, 3],
        ["hint", 0, 2],
        ["misses", 0, 100000],
      ]) {
        const value = record[key];
        if (Number.isInteger(value) && value >= lo && value <= hi) blank[key] = value;
      }
      const puzzle = duelCase(blank.seed);
      blank.won = !!record.won && puzzle.id === blank.pick && puzzle.lie === blank.bluff;
    } catch {
      /* Private windows can block storage. Play still works. */
    }
    return blank;
  }
  // Preserve both the sender's reported rows and unseal state across language changes.
  // An invite and its solution never enter the daily save.
  let d = saved?.invite
    ? {
        ...fresh("friend", saved.invite.seed),
        answers: [...saved.invite.answers],
        sealed: true,
        received: Boolean(saved.received),
      }
    : saved
      ? { ...saved }
      : daily();
  let puzzle = d.mode === "friend" ? evidence(deal(d.seed).rounds, d.answers) : duelCase(d.seed);
  const n = (i) => "0" + (i + 1);
  const symbol = tr("Símbolo", "Symbol");
  const round = tr("Rodada", "Round");
  const gameType = () =>
    d.mode === "friend"
      ? tr("Desafio de amigo", "Friend challenge")
      : d.mode === "daily"
        ? tr("Caso do dia", "Daily case")
        : d.mode === "memory"
          ? tr("Memória", "Memory")
          : tr("Caso livre", "Free play");
  const stars = () => Math.max(1, 3 - d.hint - d.misses - Math.max(0, d.flips - 4));
  const matches = () => puzzle.clues.filter((row) => row.includes(d.pick)).length;
  const selected = () => d.pick >= 0 && d.bluff >= 0;
  const clue = () => {
    if (d.won && d.mode === "friend")
      return tr(
        `Seu amigo escolheu o ${n(puzzle.id)}. Só faltou na ${puzzle.lie + 1}ª rodada. Agora é sua vez de blefar!`,
        `Your friend picked ${n(puzzle.id)}. It’s missing only in round ${puzzle.lie + 1}. Your turn to bluff!`,
      );
    if (d.won)
      return tr(
        `O ${n(puzzle.id)} aparece em todas, menos na ${puzzle.lie + 1}ª. Você me pegou!`,
        `${n(puzzle.id)} is in every round except ${puzzle.lie + 1}. You caught me!`,
      );
    if (d.error) {
      const count = matches();
      if (d.pick === puzzle.id)
        return tr(
          "Símbolo certo! Marque a rodada em que ele falta.",
          "Right symbol! Mark the round where it’s missing.",
        );
      return tr(
        `O ${n(d.pick)} aparece em ${count} de 4. Procure um que apareça em 3.`,
        `${n(d.pick)} appears in ${count} of 4. Look for one in 3.`,
      );
    }
    if (d.hint === 2)
      return tr(
        `É o ${n(puzzle.id)}. Em qual rodada ele falta?`,
        `It’s ${n(puzzle.id)}. Which round is missing it?`,
      );
    if (d.hint === 1)
      return tr(
        "Descartei os símbolos que só aparecem uma vez. Procure três iguais.",
        "I dimmed the symbols that appear only once. Look for three matches.",
      );
    if (d.mode === "memory")
      return tr(
        "Vire até quatro vezes para ganhar 3 estrelas. Qual símbolo aparece em três rodadas?",
        "Aim for four flips. Pick the symbol in three rounds and mark the lie.",
      );
    return tr(
      "Toque no símbolo que aparece três vezes. Marque a mentira na rodada em que ele falta.",
      "Tap the symbol you see in three rounds. Mark the one where it’s missing as the lie.",
    );
  };
  function render() {
    if (d.sealed) {
      main.innerHTML = `<section class="dt-sealed dt-lead">
        <div class="eyebrow"><i class="pulse"></i>${gameType()}</div>
        <div class="dt-hand" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span style="--tilt:${i * 13 - 19.5}deg">${icon("logo")}</span>`).join("")}</div>
        <h2>${tr("Quatro pistas. <em>Uma mentira.</em>", "Four clues. <em>One lie.</em>")}</h2>
        <p class="dt-clue">${d.received ? tr("Um símbolo aparece em três cartas. Descubra qual é e em qual carta ele sumiu.", "One symbol appears on three cards. Find it and the one card where it’s missing.") : tr("Passe o celular a quem vai investigar ou envie o enigma. Sua resposta está escondida.", "Pass the phone to a detective or send the puzzle. Your answer stays hidden.")}</p>
        <div class="dt-actions">
          ${btn("unseal", tr("Abrir desafio", "Open challenge") + icon("next"), "primary")}
          ${btn("friend-card", icon("save") + tr("Salvar enigma", "Save puzzle"), "outline")}
        </div>
        ${d.received ? btn("mix", icon("vinyl") + tr("Conhecer o remix", "Try the remix"), "plain") : s.canLink ? btn("friend-link", icon("external") + tr("Copiar link", "Copy link"), "plain") : ""}
        <div class="dt-share" role="status" data-friend-status></div>
      </section>`;
      return;
    }
    const { pick, bluff, hint, won, mode } = d;
    const memory = mode === "memory" && !won && !hint;
    const heart = main.contains(document.activeElement) ? document.activeElement : null;
    const index = heart?.dataset.slot;
    const focus = heart?.dataset.do;
    const rows = puzzle.clues
      .map((row, i) => {
        const hidden = memory && d.face !== i;
        const marked = bluff === i;
        const cells = hidden
          ? `<button class="dt-back" data-do="flip${i}" aria-label="${tr("Virar rodada", "Flip round")} ${i + 1}">${icon("eye")}${tr("Revelar", "Reveal")}</button>`
          : row
              .map((k, j) => {
                const { url, tone } = pieces[k];
                const dim = hint && puzzle.clues.filter((r) => r.includes(k)).length < 2;
                return `<button class="dt-gem${dim ? " dt-dim" : ""}" style="--tint:${tone}"
            data-do="pick${k}" data-slot="${i * 3 + j}" aria-pressed="${k === pick}"
            aria-label="${symbol} ${n(k)}" ${won ? "disabled" : ""}>
            <img src="${url}" alt="" draggable="false"><span>${n(k)}</span>
            ${k === pick ? icon("check") : ""}</button>`;
              })
              .join("");
        return `<div class="dt-row${marked ? " dt-bluff" : ""}" role="group" aria-label="${round} ${i + 1}">
        <span class="dt-index">${i + 1}</span>${cells}
        <button class="dt-mark" data-do="bluff${i}" aria-pressed="${marked}" aria-label="${tr("Mentira na rodada", "Lie in round")} ${i + 1}" ${won ? "disabled" : ""}>
          ${icon(marked ? "check" : "scan")}${tr("Mentira", "Lie")}
        </button></div>`;
      })
      .join("");
    const modeLabel =
      gameType() +
      (mode === "daily"
        ? " · " + d.date + " UTC"
        : mode === "memory"
          ? ` · ${d.flips} ${d.flips === 1 ? tr("virada", "flip") : tr("viradas", "flips")}`
          : "");
    const button = (action, title, style, extra = "") =>
      `<button class="${style}" data-do="${action}" ${extra}>${title}</button>`;
    const controls = won
      ? (mode === "friend"
          ? btn("game", icon("redo") + tr("Desafiar de volta", "Challenge back"), "primary")
          : btn("rematch", icon("redo") + tr("Novo caso", "New case"), "primary")) +
        (mode === "friend"
          ? btn("mix", icon("vinyl") + tr("Remixar", "Remix"), "outline")
          : btn("memory", icon("eye") + tr("Memória", "Memory"), "outline"))
      : button(
          "accuse",
          tr("Conferir", "Check") + icon("next"),
          "primary",
          selected() && !d.error ? "" : "disabled",
        ) +
        (hint < 2
          ? btn(
              "clue",
              icon("flask") +
                (hint ? tr("Outra dica", "Another hint") : tr("Dica", "Hint")) +
                (stars() > 1 ? " −1★" : ""),
              "outline",
            )
          : "");
    const secondary =
      (mode !== "daily"
        ? btn("daily", tr("Caso do dia", "Daily case")) +
          (won && mode === "friend" ? btn("memory", icon("eye") + tr("Memória", "Memory")) : "")
        : won
          ? btn("sharecase", icon("external") + tr("Compartilhar resultado", "Share result"))
          : "") + (won && mode !== "friend" ? btn("game", tr("Trocar papéis", "Switch roles")) : "");
    main.innerHTML = `<section class="dt-duel ${won ? "dt-win" : ""}">
      <div class="dt-lead">
        <div class="eyebrow"><i class="pulse"></i>${modeLabel}</div>
        <h2 tabindex="-1">${
          won
            ? tr("Caso <em>resolvido.</em>", "Case <em>closed.</em>")
            : tr("Qual é a <em>mentira?</em>", "Spot the <em>lie.</em>")
        }</h2>
        <p class="dt-clue" role="status">${clue()}</p>
      </div>
      <div class="dt-board">${rows}</div>
      <div class="dt-controls">
        <div class="dt-readout" aria-live="polite">
          <span>${symbol} <b>${pick >= 0 ? n(pick) : "—"}</b></span>
          <span>${tr("Mentira", "Lie")} <b>${bluff >= 0 ? bluff + 1 : "—"}</b></span>
          <span class="dt-score" aria-label="${stars()} / 3">${"★".repeat(stars())}<i>${"☆".repeat(3 - stars())}</i></span>
        </div>
        <div class="dt-actions">${controls}</div>
        ${secondary ? `<div class="dt-extra">${secondary}</div>` : ""}
        <div class="dt-share" role="status"></div>
      </div>
    </section>`;
    const refocus =
      won || d.error
        ? main.querySelector("h2")
        : focus?.startsWith("flip")
          ? main.querySelector(`[data-slot="${d.face * 3}"]`)
          : index != null
            ? main.querySelector(`[data-slot="${index}"]`)
            : focus && main.querySelector(`[data-do="${focus}"]`);
    if (heart) {
      const replacement = refocus && !refocus.disabled ? refocus : main.querySelector("h2");
      replacement.focus({ preventScroll: true });
    }
    if (mode === "daily") {
      try {
        localStorage.setItem(storageKey, JSON.stringify(d));
      } catch {
        /* optional */
      }
    }
  }

  async function share() {
    const status = main.querySelector(".dt-share");
    const canonical = "https://ishb4r4.github.io/double-take-jev/";
    const url = location.href.startsWith(canonical)
      ? "\n" + canonical + "?lang=" + tr("pt", "en") + "#duel"
      : "";
    const text =
      `Double Take · ${gameType()} · ${d.date} UTC\n${"★".repeat(stars())}${"☆".repeat(3 - stars())} ` +
      tr("Achei a mentira. E você?", "I caught the lie. Can you?") +
      url;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      status.textContent = tr("Resultado copiado!", "Result copied!");
    } catch (error) {
      if (error.name === "AbortError" || !status.isConnected) return;
      const copy = document.createElement("textarea");
      copy.readOnly = true;
      copy.value = text;
      copy.setAttribute("aria-label", tr("Copiar resultado", "Copy result"));
      status.replaceChildren(copy);
      copy.select();
    }
  }

  function action(id) {
    if (d.sealed) {
      if (id !== "unseal") return;
      d.sealed = false;
      audio.play("start");
      render();
      main.querySelector("h2").focus({ preventScroll: true });
      return;
    }
    if (d.won && d.mode === "daily" && id === "sharecase") return share();
    if ((d.won && ["rematch", "memory"].includes(id)) || id === "daily") {
      d = id === "daily" ? daily() : fresh(id);
      puzzle = duelCase(d.seed);
      audio.play("start");
    } else if (d.won) return;
    else if (/^pick[0-8]$/.test(id)) {
      d.pick = +id.at(-1);
      d.error = false;
    } else if (/^bluff[0-3]$/.test(id)) {
      d.bluff = +id.at(-1);
      d.error = false;
    } else if (/^flip[0-3]$/.test(id) && d.mode === "memory") {
      d.face = +id.at(-1);
      d.flips++;
      audio.play(d.face);
    } else if (id === "accuse" && selected() && !d.error) {
      if (d.pick === puzzle.id && d.bluff === puzzle.lie) {
        d.won = true;
        audio.play("hit");
      } else {
        d.misses++;
        d.error = true;
        audio.play("sweep");
      }
    } else if (id === "clue" && d.hint < 2) {
      d.error = false;
      d.hint++;
      if (d.hint === 2) d.pick = puzzle.id;
    } else return;
    render();
  }
  render();
  return {
    action,
    snapshot: () => (d.mode === "friend" ? { ...d, answers: [...d.answers] } : { ...d }),
    key(e) {
      if (e.target.closest("textarea,input") || d.won || d.sealed) return;
      if (/^[1-9]$/.test(e.key)) {
        const k = Number(e.key) - 1;
        if (
          (d.mode !== "memory" || d.hint || puzzle.clues[d.face]?.includes(k)) &&
          puzzle.clues.some((row) => row.includes(k))
        )
          action("pick" + k);
      } else if (/^[a-d]$/i.test(e.key)) action("bluff" + "abcd".indexOf(e.key.toLowerCase()));
      else if (e.key === "Enter" && !e.target.closest("button")) action("accuse");
      else return;
      e.preventDefault();
    },
  };
}
