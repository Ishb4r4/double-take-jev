import { albumPCM, mono, movement } from "../src/flight.mjs";
import { labels } from "../src/code.mjs";
import { waveFile, rate, voice, beat, pickup, pluck } from "../src/music.mjs";
import { recover } from "../src/remix.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { colors, two } from "./record.js";
import { glass } from "./glass.js";
import { reward } from "./biti.js";
import { celebrate } from "./celebrate.js";
const spell = (word) => word.map((n) => labels[n]).join("");
export function dig(main, s, backup) {
  const { report, tr, btn, icon, live, audio } = s;
  const tracks = backup?.album ?? hiddenAlbum(report, report.seed ^ 9);
  const fromAudio = backup?.fromAudio,
    fromCard = backup?.fromCard;
  const pieces = glass(s.photo, report.candidates);
  let tries = backup?.tries ?? [],
    pick = backup?.pick ?? -1,
    won = Boolean(backup?.won),
    byEar = Boolean(backup?.byEar);
  let hints = backup?.hints ?? 0,
    show = backup?.show ?? true,
    endDance;
  const target = report.result.word,
    q = (sel) => main.querySelector(sel);
  const answer = tracks.find((w) => recover(report, w).accepted);
  const clues = [0, 3, 1, 2].filter((i) => answer[i] === target[i]).slice(0, 2);
  const score = () => Math.max(1, 4 - tries.length);
  const possible = (w) => clues.slice(0, hints).every((i) => w[i] === target[i]);
  const song = (word, goal = false) =>
    word
      .map(
        (n, k) =>
          `<b class="${goal && !won && clues.slice(0, hints).includes(k) ? "dg-lit" : ""}" style="--pitch:${colors[n]}">${labels[n]}</b>`,
      )
      .join("");
  const audition = tr("Ouvir alvo", "Hear target");
  const check = tr("Conferir", "Check");
  const open = (i) => won || tries.includes(i);
  const ear = () =>
    btn(
      "dig-ear",
      icon(byEar ? "eye" : "sound") +
        (byEar ? tr("Mostrar letras", "Show letters") : tr("De ouvido", "By ear")),
    );
  let timer,
    active = -1,
    frame;
  const duetTitle = tr("Ouvir o erro e a correção", "Hear the mistake and the fix");
  const singing = () => q("[data-do=dig-duet]");
  function duetButton(run) {
    const button = singing();
    if (!button) return;
    button.setAttribute("aria-pressed", String(run));
    button.setAttribute("aria-label", run ? tr("Parar dueto", "Stop duet") : duetTitle);
    button.innerHTML = icon(run ? "pause" : "play");
  }
  function stop() {
    clearTimeout(timer);
    audio.stop();
    cancelAnimationFrame(frame);
    if (active === -3 && won && q(".dg-target")) {
      q(".dg-target").innerHTML = song(target, true);
      duetButton(false);
      readout();
    }
    main.querySelectorAll(".dg-beat").forEach((el) => el.classList.remove("dg-beat"));
    main.querySelectorAll(".dg-audible").forEach((b) => b.classList.remove("dg-audible"));
    active = -1;
  }
  // A short, playable before/after. The saved file still repeats the
  // unaltered performance twice so an independent reader can verify it.
  function duet() {
    const again = active === -3;
    stop();
    if (again || !s.listen() || !won) return;
    const bass = report.reading.rows;
    const lead = mono(movement(tracks[pick], report.seed, bass, pick)),
      fixed = mono(movement(target, report.seed, bass, pick));
    const at = Math.round(rate * (pickup + 4 * beat));
    for (let i = at; i < lead.length; i++) lead[i] += (fixed[i] - lead[i]) * Math.min(1, (i - at) / 240);
    const src = audio.sample(lead, rate);
    if (!src) return;
    active = -3;
    duetButton(true);
    let current = -3;
    const began = performance.now();
    function step() {
      if (active !== -3) return;
      const t = src.time(),
        j = Math.floor((t - pickup) / beat);
      if (t >= lead.length / rate || performance.now() - began > 5400) {
        stop();
        return;
      }
      if (current !== j) {
        current = j;
        const w = j < 4 ? tracks[pick] : target;
        q(".dg-target").innerHTML = song(w);
        if (j >= 0 && j < 8) q(".dg-target").children[j % 4].classList.add("dg-beat");
        q(".dg-hint").textContent =
          (j < 4 ? tr("Sua faixa", "Your track") : tr("Depois da correção", "After the fix")) +
          " · " +
          spell(w);
      }
      frame = requestAnimationFrame(step);
    }
    step();
  }
  function play(i) {
    if (active === i) {
      stop();
      return;
    }
    stop();
    const targetSound = i === -2;
    if ((targetSound || (!audio.enabled && !audio.userMuted)) && !s.listen()) return;
    if (!audio.enabled) return;
    active = i;
    const name = targetSound ? '[data-do="dig-hear"]' : `[data-do="disc${i}"]`;
    q(name)?.classList.add("dg-audible");
    if (targetSound) {
      target.forEach((n, j) => {
        audio.sample(voice(n), rate, 0.74, j * beat);
        audio.sample(pluck(n), rate, 0.84, j * beat + 0.065);
      });
      const start = performance.now();
      let last = -1;
      function tick() {
        if (active !== -2) return;
        const n = Math.floor((performance.now() - start) / 1000 / beat);
        if (n !== last) {
          last = n;
          main.querySelectorAll(".dg-target b").forEach((b, j) => b.classList.toggle("dg-beat", j === n));
        }
        if (n < 4) frame = requestAnimationFrame(tick);
      }
      tick();
    } else
      audio.sample(
        mono(movement(tracks[i], report.seed, report.reading.rows, i)).subarray(0, Math.round(rate * 2.21)),
        rate,
      );
    timer = setTimeout(stop, 2300);
  }
  function readout() {
    const bad = tries.includes(pick);
    const ready = pick !== -1;
    const number = ready ? two(pick) : "—";
    const info = q(".dg-hint");
    if (won) {
      const result = recover(report, tracks[pick]);
      const repaired =
        result.corrected === null
          ? tr("Sem erros", "Exact match")
          : tr("Nota " + (result.corrected + 1) + " corrigida", "Beat " + (result.corrected + 1) + " fixed");
      info.innerHTML = `<span class="ec-stars">${"★".repeat(score())}</span> ${repaired} · ${spell(tracks[pick])} → ${spell(result.word)}`;
    } else {
      q("[data-do=dig-check]").disabled = !ready || bad;
      const diff = ready ? tracks[pick].filter((v, i) => target[i] !== v).length : 0;
      if (hints && !ready) {
        const n = tracks.filter((w, i) => possible(w) && !tries.includes(i)).length;
        info.textContent = tr(
          "Biti · Siga as notas marcadas. Restam " + n + ".",
          "Biti · Match the marked notes. " + n + " left.",
        );
        return;
      }
      info.textContent = !ready
        ? tr("Escolha um disco e confira.", "Pick a record, then check it.")
        : bad
          ? tr(
              "Faixa " + number + " · " + diff + " trocas. Tente outra!",
              "Track " + number + " · " + diff + " changes. Try again!",
            )
          : tr("Faixa " + number + " selecionada.", "Track " + number + " selected.");
    }
  }
  function draw() {
    endDance?.();
    const solved = won;
    const victory = tr("Disco encontrado!", "Found the record!");
    const title = solved
      ? tr("É a faixa <em>" + two(pick) + ".</em>", "It’s track <em>" + two(pick) + ".</em>")
      : tr("Faixa <em>secreta.</em>", "Hidden <em>track.</em>");
    const lead =
      solved && !audio.available
        ? tr("Agora você pode criar seu próprio álbum no Eco.", "Now you can record your own album in Echo.")
        : solved
          ? tr(
              "As notas revelaram o logo em (" +
                report.location.x +
                ", " +
                report.location.y +
                "). Agora corrija uma nota de cada disco no show do Biti.",
              "The notes point to the logo at (" +
                report.location.x +
                ", " +
                report.location.y +
                "). Now fix one note per record at Biti’s show.",
            )
          : live && spell(answer) !== spell(target) && spell(target) === spell(report.reading.rows)
            ? tr(
                "As quatro escolhas do Jev viraram notas. Qual disco troca só uma delas?",
                "Jev’s four picks became four notes. Which record changes just one?",
              )
            : tr(
                "Só uma faixa repete estas notas com no máximo um erro. Qual delas esconde o logo?",
                "One track matches these notes with at most one mistake. Which one hides the logo?",
              );
    const controls = solved
      ? (audio.available
          ? btn("dig-stage", icon("vinyl") + tr("Show do Biti", "Biti Live"), "primary")
          : btn("echo", icon("game") + tr("Criar álbum", "Make an album"), "primary")) +
        btn("proof", icon("scan") + tr("Ver prova", "View proof"), "outline")
      : btn("dig-check", icon("check") + check, "primary") +
        btn("dig-hear", icon("sound") + audition, "outline");
    const guide = won
      ? tr("Rever comemoração do Biti", "Replay Biti’s celebration")
      : hints === 2
        ? tr("Pistas do Biti ativadas", "Biti’s hints are active")
        : tr("Pedir uma pista grátis ao Biti", "Ask Biti for a free hint");
    const coach = `<button data-do="dig-hint" class="dg-coach" title="${guide}" aria-label="${guide}" ${(won && show) || (!won && hints === 2) ? "disabled" : ""}><img draggable="false" alt="" src="${s.packet.coach}"><i>${won ? "♪" : hints === 2 ? "✓" : "?"}</i></button>`;
    const spotlight = won && show;
    const replay = `<button class="dg-duet" type="button" data-do="dig-duet" aria-pressed="false" title="${duetTitle}" aria-label="${duetTitle}">${icon("play")}</button>`;
    main.innerHTML = `<section class="dg ${solved ? "dg-win" : ""}">
      <div class="dg-copy">
        <div class="eyebrow"><i class="pulse"></i>${solved ? victory : fromCard ? tr("9 faixas lidas do cartão", "9 tracks from the card") : fromAudio ? tr("9 faixas lidas do áudio", "9 tracks read from audio") : live ? tr("Onde está o logo da TypeSafe?", "Find the TypeSafe logo") : tr("Caça ao disco", "Record hunt")}</div>
        <h2>${title}</h2>
        <p class="mx-caption">${lead}</p>
        <div class="dg-guide"><div class="dg-target" aria-label="${spell(target)}">${song(target, true)}</div>${spotlight && audio.available ? replay : (!spotlight && !byEar) || (won && !show) ? coach : ""}</div>
      </div>
      <div class="dg-records ${spotlight ? "dg-finale" : ""}">
      ${
        spotlight
          ? `<button type="button" data-do="dig-reveal" class="dg-hero">
      <img class="dg-biti" draggable="false" src="${s.packet.coach}" alt="${tr("Biti, o bem-te-vi DJ", "Biti the songbird DJ")}">
      <span><img draggable="false" src="${pieces[report.result.id].url}" alt="">${tr("Ver os 9 símbolos", "See all 9 symbols")}${icon("next")}</span></button>`
          : tracks
              .map((word, i) => {
                const id = recover(report, word).id,
                  visible = open(i);
                return `<button class="dg-disc ${!won && !possible(word) ? "dg-out" : ""} ${visible ? "dg-exposed" : ""} ${tries.includes(i) ? "dg-tried" : ""}" data-do="disc${i}" aria-pressed="${pick === i}"
          aria-label="${tr("Faixa ", "Track ")}${i + 1}${byEar && !visible ? "" : " " + spell(word)}${tries.includes(i) ? (won && pick === i ? tr(", certa", ", correct") : tr(", descartada", ", ruled out")) : ""}"
          style="--h:${(337 + i * 42) % 360};--tint:${pieces[id].tone}">
          <span class="dg-sleeve">${visible ? `<img alt="" draggable="false" src="${pieces[id].url}">` : two(i)}</span>
          <span class="dg-word">${byEar && !visible ? icon("vinyl") : song(word)}</span>
        </button>`;
              })
              .join("")
      }
      </div>
      <div class="dg-foot">
        <div role="status" class="dg-hint"></div>
        <div class="mx-actions">${controls}</div>
        <div class="ec-low">
           ${won ? btn("dig-more", icon("redo") + tr("Novo enigma", "New puzzle")) : ear()}
           ${btn("dig-save", icon("save") + tr("Salvar WAV", "Save WAV"))}
           ${btn("dig-link", icon("share") + tr("Desafiar", "Share"))}
        </div>
        <div class="mx-toast" role="status"></div>
      </div>
    </section>`;
    readout();
    if (spotlight) endDance = reward(q(".dg-biti"), s);
    if (!audio.available && !won) {
      q("[data-do=dig-ear]").disabled = true;
      q("[data-do=dig-hear]").disabled = true;
    }
  }
  function select(i) {
    if (won && show) return;
    if (!won) {
      pick = i;
      main.querySelectorAll(".dg-disc").forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
      readout();
    }
    play(i);
  }
  function action(name) {
    if (/^disc[0-8]$/.test(name)) return select(+name.at(-1));
    if (name === "dig-duet" && won) return duet();
    if (name === "dig-reveal" && won) {
      stop();
      show = false;
      draw();
      q(`[data-do="disc${pick}"]`).focus({ preventScroll: true });
      return;
    }
    if (name === "dig-hint") {
      stop();
      if (won) {
        show = true;
        draw();
        q(".dg-hero").focus({ preventScroll: true });
        if (audio.enabled) duet();
        return;
      }
      if (hints === 2 || byEar) return;
      hints++;
      pick = -1;
      draw();
      q(".dg-records button:not(.dg-out):not(.dg-tried)")?.focus({ preventScroll: true });
      if (audio.enabled) audio.sample(voice(target[clues[hints - 1]]), rate, 0.82);
      return;
    }
    if (name === "dig-hear") return play(-2);
    if (name === "dig-check" && pick >= 0 && !won && !tries.includes(pick)) {
      stop();
      tries.push(pick);
      won = recover(report, tracks[pick]).accepted;
      draw();
      const chosen = won ? q(".dg-hero") : q(`[data-do="disc${pick}"]`);
      chosen.focus({ preventScroll: true });
      if (won) {
        celebrate(chosen, s, true);
        if (audio.enabled) duet();
      } else if (!s.reduced && chosen.animate)
        chosen.animate(
          [{ transform: "translateX(-5px)" }, { transform: "translateX(4px)" }, { transform: "none" }],
          { duration: 225 },
        );
    }
    if (name === "dig-ear" && !won) {
      if (!byEar && !s.listen()) return;
      byEar = !byEar;
      stop();
      draw();
      if (byEar) play(-2);
    }
    if (name === "dig-stage" && won) return s.navigate("show", { album: tracks });
    if (name === "dig-more")
      s.navigate("dig", { album: hiddenAlbum(report, crypto.getRandomValues(new Uint32Array(1))[0]) });
    if (name === "dig-save") {
      s.download(
        "double-take-album.wav",
        new Blob([waveFile(albumPCM(tracks, report.seed, report.reading.rows))], { type: "audio/wav" }),
      );
      q(".mx-toast").textContent = tr(
        "Reabra o WAV em Remix → Ler clipe.",
        "Reopen the WAV in Remix → Open clip.",
      );
    }
    if (name === "dig-link") s.modal("sleeve", tracks);
  }
  const hide = () => {
    if (document.hidden) stop();
  };
  document.addEventListener("visibilitychange", hide);
  draw();
  return {
    action,
    proof: () => (won ? { word: [...tracks[pick]], track: two(pick) } : null),
    key(e) {
      if (e.target.closest("input")) return;
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        select(+e.key - 1);
      }
      if (e.key === "Enter" && !e.target.closest("button")) {
        e.preventDefault();
        action("dig-check");
      }
    },
    snapshot: () => ({ album: tracks, pick, tries, won, byEar, fromAudio, fromCard, hints, show }),
    suspend: stop,
    soundChanged(on) {
      if (!on) {
        stop();
        if (byEar) {
          byEar = false;
          draw();
        }
      }
    },
    destroy() {
      endDance?.();
      stop();
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
