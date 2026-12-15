import { readGuest } from "../src/guest.mjs";
import { labels } from "../src/code.mjs";
import { beat, pickup, rate, voice, compose, waveFile, loopSeconds } from "../src/music.mjs";
import { bits } from "../src/duet.mjs";
import { receive, formats } from "./receive.js";
import { isSet } from "../src/records.mjs";
import { recover } from "../src/remix.mjs";
import { colors, recordHTML, record, two } from "./record.js";

const letters = (word) => word.map((i) => labels[i]).join("");
const clamp = (t) => Math.max(0, Math.min(1, t));

export function mix(main, s, saved) {
  const { btn, icon, tr, audio, live, report } = s;
  const original = report.reading.rows;
  let fromMatch = !!saved?.fromMatch;
  let word = saved?.word?.slice() ?? [...original],
    imported = Boolean(saved?.imported);
  let destroyed = false,
    version = 0,
    frame = 0,
    source = null,
    playing = false,
    samples,
    current = -1,
    cursor = 0;
  const playLabel = tr("Tocar", "Play");
  const stopLabel = tr("Parar", "Stop");
  const change = tr("Trocar nota", "Change note");
  const q = (sel) => main.querySelector(sel);
  main.innerHTML = `<section class="mx-stage">
   <div class="mx-deck">
      ${recordHTML(playLabel)}
      <div class="mx-index"></div>
   </div>
   <div class="mx-panel">
     <div class="eyebrow"><i class="pulse"></i>${fromMatch ? tr("Sua jogada", "Your picks") : live ? tr("Remix do Jev", "Jev remix") : tr("Remix local", "Local remix")} <b>/</b> ${tr("4 escolhas", "4 choices")}</div>
     <h2>${tr("Uma nota <em>errada.</em>", "One wrong <em>note.</em>")}</h2>
     <p class="mx-caption">${fromMatch ? tr("Agora toque suas escolhas. Cada letra troca uma fileira. Consegue recuperar o logo?", "These are your row picks. Tap a note to switch rows. Can you recover the logo?") : live ? tr("Cada nota é uma fileira que o Jev escolheu. Toque numa letra. O logo vai mudar?", "Each note is a row Jev picked. Tap a letter to change the row. Will the logo change?") : tr("Cada nota é uma fileira. Troque qualquer letra para mudar a fileira.", "Each note is a row. Tap any letter to change the row.")}</p>
     <div class="mx-keys">
       ${word.map((_, i) => btn("note" + i, "", "mx-key", change + " " + (i + 1))).join("")}
     </div>
     <div class="mx-readout">
      <div class="mx-verdict" role="status"></div>
      ${btn("mx-reset", icon("redo") + tr("Zerar", "Reset"), "mx-reset")}
     </div>
     <div class="mx-actions">
       ${btn("mx-play", icon("play") + playLabel, "primary")}
       ${btn("echo", icon("game") + tr("Jogar Eco", "Play Echo") + icon("next"), "outline")}
     </div>
     <div class="mx-utils">
       ${btn("mx-save", icon("save") + tr("Salvar WAV", "Save WAV"))}
       ${btn("mx-open", icon("upload") + tr("Abrir GIF, WAV…", "Open GIF, WAV…"), "plain", tr("Abrir GIF, WAV, vídeo ou cartão do jogo", "Open GIF, WAV, video or puzzle card"))}
       ${btn("notes", icon("info") + tr("Como?", "How?"))}
       <input type="file" hidden accept="${formats}" aria-label="${tr("Ler faixa", "Read track")}">
     </div>
     <div class="mx-toast" role="status"></div>
   </div>
 </section>`;
  const disc = record(main, s);
  const keys = [...main.querySelectorAll(".mx-key")],
    playBtn = q("[data-do=mx-play]");
  const toast = q(".mx-toast"),
    file = q("input[type=file]");
  const stage = q(".mx-stage");
  keys.forEach((button, i) => {
    button.setAttribute("aria-keyshortcuts", `${i + 1} Shift+${i + 1} ArrowUp ArrowDown`);
    button.setAttribute(
      "aria-description",
      tr(
        `Tecle ${i + 1} para avançar ou Shift mais ${i + 1} para voltar uma nota.`,
        `Press ${i + 1} for the next note or Shift plus ${i + 1} for the previous note.`,
      ),
    );
  });
  disc.root.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight");
  disc.root.setAttribute(
    "aria-description",
    tr(
      "Use as setas esquerda e direita para passar pelas notas.",
      "Use the left and right arrows to step through the notes.",
    ),
  );
  let infoTimer;
  function say(text, timeout = 6000) {
    clearTimeout(infoTimer);
    toast.textContent = text;
    if (timeout)
      infoTimer = setTimeout(() => {
        toast.textContent = "";
      }, timeout);
  }
  function syncKeys() {
    const read = recover(report, word);
    samples = compose(word, report.seed);
    disc.setGem(read.id);
    disc.draw(word, samples);
    const accepted = read.accepted,
      fixed = read.corrected;
    const edited = word.some((v, j) => original[j] !== v);
    stage.dataset.result = !accepted ? "rejected" : fixed === null ? "exact" : "fixed";
    const feedback = q(".mx-verdict");
    for (let j = 0; j < 4; j++) {
      const b = keys[j],
        row = word[j];
      const changed = original[j] !== row;
      b.setAttribute("aria-label", `${change} ${j + 1}, ${labels[row]} → ${labels[(row + 1) % 3]}`);
      b.style.setProperty("--pitch", colors[row]);
      b.classList.toggle("mx-changed", changed);
      b.innerHTML = `<span aria-hidden="true" class="mx-num">${two(j)}</span><strong>${labels[row]}</strong>
     <span class="mx-pieces" aria-hidden="true">${report.deck.rounds[j][row].map((id) => `<img draggable="false" alt="" src="${disc.pieces[id].url}">`).join("")}</span>`;
    }
    const description =
      fixed !== null
        ? tr(`Nota ${fixed + 1} corrigida`, `Note ${fixed + 1} fixed`)
        : tr("Logo confirmado", "Logo confirmed");
    const text = !accepted ? tr("Posição não confere", "Position mismatch") : description;
    feedback.innerHTML = `${icon(accepted ? "check" : "close")} <span>${text}</span> <b>${letters(word)}${accepted && fixed !== null ? " → " + letters(read.word) : ""}</b>`;
    const loc = read.location;
    q(".mx-index").innerHTML =
      `<i class="led"></i>${accepted ? `${tr("Logo", "Logo")} · X ${loc.x} &nbsp; Y ${loc.y}` : tr("Candidato ", "Candidate ") + two(read.id) + " · " + tr("Recusado", "Rejected")}`;
    q(".mx-reset").disabled = !edited && !imported && !fromMatch;
    playBtn.setAttribute("aria-label", playLabel + " " + letters(word));
  }
  function mark(at, progress) {
    if (current !== at) {
      keys.forEach((k, i) => k.classList.toggle("mx-on", i === at));
      disc.light(at, word[at] ?? null);
      current = at;
    }
    if (!s.reduced) disc.tick(progress);
  }
  function stop() {
    source?.cancel();
    source = null;
    playing = false;
    cancelAnimationFrame(frame);
    stage.classList.remove("mx-playing");
    mark(-1, 0);
    playBtn.innerHTML = icon("play") + playLabel;
    playBtn.setAttribute("aria-label", playLabel + " " + letters(word));
    disc.root.setAttribute("aria-label", playLabel);
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    say("");
    audio.stop();
    if (s.listen()) source = audio.sample(samples, rate);
    else say(tr("Sem áudio neste navegador. Siga as letras.", "Audio unavailable. Follow the letters."));
    playing = true;
    stage.classList.add("mx-playing");
    playBtn.innerHTML = icon("pause") + stopLabel;
    playBtn.setAttribute("aria-label", stopLabel);
    disc.root.setAttribute("aria-label", stopLabel);
    const start = performance.now();
    function animate(now) {
      if (!playing || destroyed) return;
      const wall = (now - start) / 1000;
      if (source && wall - source.time() > 0.28) {
        source.cancel();
        source = null;
        say(tr("Sem saída de som. Siga as luzes.", "Audio unavailable. Follow the lights."));
      }
      const t = source?.time() ?? wall;
      if (t >= loopSeconds || wall >= loopSeconds + 1) {
        stop();
        return;
      }
      const pos = clamp((t - pickup) / (8 * beat)) * 2;
      const j = t < pickup || pos >= 2 ? -1 : Math.floor(pos * 4) % 4;
      mark(j, pos);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }
  const bump = (j, direction = 1) => {
    ++version;
    stop();
    say("");
    imported = false;
    word[j] = (word[j] + 3 + direction) % 3;
    syncKeys();
    if (audio.enabled) {
      audio.stop();
      audio.sample(voice(word[j]), rate);
    }
    if (!s.reduced && keys[j].animate)
      keys[j].animate(
        [
          { transform: "translateY(4px) scale(.96)" },
          { transform: "translateY(-3px)" },
          { transform: "none" },
        ],
        { duration: 245 },
      );
  };
  async function openClip(f) {
    if (!f || destroyed) return;
    const id = ++version;
    stop();
    say(tr("Lendo o som neste aparelho…", "Reading audio on this device…"), 0);
    try {
      const input = await receive(f, { cuts: true });
      if (destroyed || version !== id) return;
      if (input.cut || input.suite) {
        const { seed, word } = input.cut ?? input.suite.at(-1);
        if (seed !== report.seed) throw Error("shuffle");
        if (input.parts)
          return s.navigate("cut", { imported: word, parts: input.parts, rhythm: input.rhythm, via: "duet" });
        const playable = word.every((n, i) => n === null || n === report.result.word[i]);
        const via = input.suite ? "suite" : input.printed ? "score" : "clip";
        const rhythm = input.rhythm ?? null;
        return s.navigate(
          "cut",
          playable ? { cuts: bits(word), via, rhythm } : { imported: word, via, rhythm },
        );
      }
      const { tracks, card } = input;
      const result = tracks[0];
      if (destroyed || version !== id) return;
      if (tracks.some((track) => track.seed !== report.seed)) throw Error("shuffle");
      if (tracks.length > 1) {
        const album = tracks.map((r) => r.word);
        const low = tracks[0].bass;
        if (low && !recover(report, low).accepted) throw Error("bass");
        if (!isSet(report, album)) throw Error("invalid set");
        const pass = !input.pictureOnly && readGuest(report, input);
        if (pass) return s.navigate("show", pass);
        s.navigate("dig", {
          album,
          fromAudio: !card,
          fromCard: !!card,
          pictureOnly: input.pictureOnly,
          noBass: !low,
        });
        return;
      }
      if (fromMatch) return s.navigate("mix", { word: result.word, imported: true });
      stop();
      word = result.word;
      imported = true;
      syncKeys();
      say(
        tr(
          `Ouvi ${letters(word)} no clipe. Nenhum envio.`,
          `Heard ${letters(word)} in the clip. Nothing uploaded.`,
        ),
        9500,
      );
    } catch (e) {
      if (destroyed || version !== id) return;
      say(
        e.message === "bass"
          ? tr(
              "O baixo aponta outro símbolo. Teste o arquivo no leitor independente.",
              "The bass points to a different symbol. Try this file in the independent reader.",
            )
          : e.message === "shuffle"
            ? tr(
                "Este áudio não corresponde ao tabuleiro. Tente o WAV deste jogo.",
                "This audio doesn’t match this board. Try its own WAV.",
              )
            : e.message === "encore"
              ? tr(
                  "As vozes do dueto não conferem. Abra o WAV original de 8,64 s.",
                  "I couldn’t verify both voices. Try the original 8.64 s duet WAV.",
                )
              : e.message === "Too few intact beats"
                ? tr(
                    "Faltam sinos. Restaure pelo menos dois tempos inteiros.",
                    "Too few chimes. Keep at least two complete beats.",
                  )
                : e.message === "size"
                  ? tr("Use até 20 MB e 60 s.", "Use a clip under 20 MB and 60 s.")
                  : tr(
                      "Não consegui ler a música. Tente o WAV inteiro salvo no jogo.",
                      "Couldn’t hear the tune. Try the full WAV saved by this game.",
                    ),
        10000,
      );
    }
  }
  file.onchange = () => {
    openClip(file.files?.[0]);
    file.value = "";
  };
  stage.ondragover = (e) => {
    e.preventDefault();
    stage.classList.add("mx-dropping");
  };
  stage.ondragleave = (e) => {
    if (!stage.contains(e.relatedTarget)) stage.classList.remove("mx-dropping");
  };
  stage.ondrop = (e) => {
    e.preventDefault();
    stage.classList.remove("mx-dropping");
    openClip(e.dataTransfer.files?.[0]);
  };
  // The record is also a four-position scrubber. Drag through the notes
  // or use the arrow keys. A single press plays both bars.
  let drag = null,
    ignoreClick = false;
  function scrub(at) {
    const pos = ((at % 1) + 1) % 1,
      j = Math.floor(pos * 4);
    if (j !== current && audio.enabled) {
      audio.stop();
      audio.sample(voice(word[j]), rate);
    }
    cursor = j;
    mark(j, pos);
  }
  disc.root.onpointerdown = (e) => {
    if (e.button !== 0) return;
    ignoreClick = false;
    const r = disc.root.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, cx: r.x + r.width / 2, cy: r.y + r.height / 2, p: e.pointerId };
    disc.root.setPointerCapture(e.pointerId);
  };
  disc.root.onpointermove = (e) => {
    if (!drag || drag.p !== e.pointerId) return;
    if (!ignoreClick && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    if (!ignoreClick) {
      stop();
      ignoreClick = true;
    }
    scrub(Math.atan2(e.clientX - drag.cx, drag.cy - e.clientY) / (2 * Math.PI));
  };
  disc.root.onpointercancel = disc.root.onpointerup = () => {
    drag = null;
    if (ignoreClick) {
      mark(-1, 0);
      setTimeout(() => {
        ignoreClick = false;
      }, 330);
    }
  };
  const hide = () => {
    if (document.hidden) stop();
  };
  document.addEventListener("visibilitychange", hide);
  syncKeys();
  if (saved?.autoPlay) play();
  return {
    action(id) {
      if (id.startsWith("note") && /^note[0-3]$/.test(id)) bump(Number(id.at(-1)));
      if (id === "mx-play" || (id === "spin" && !ignoreClick)) play();
      if (id === "mx-reset") {
        if (fromMatch) return s.navigate("mix");
        ++version;
        stop();
        word = [...original];
        imported = false;
        say("");
        syncKeys();
      }
      if (id === "mx-save") {
        s.download("double-take.wav", new Blob([waveFile(samples)], { type: "audio/wav" }));
        say(
          tr(
            "Use Abrir GIF, WAV… para recuperar as notas do WAV.",
            "Use Open GIF, WAV… to read the notes back from the WAV.",
          ),
        );
      }
      if (id === "mx-open") {
        stop();
        file.click();
      }
    },
    key(e) {
      // Shift changes e.key to punctuation on many keyboard layouts.
      const digit = e.shiftKey && /^Digit[1-4]$/.test(e.code) ? e.code.at(-1) : e.key;
      if (/^[1-4]$/.test(digit)) {
        e.preventDefault();
        bump(+digit - 1, e.shiftKey ? -1 : 1);
      }
      if (e.key === " " && !e.target.closest("button")) {
        e.preventDefault();
        play();
      }
      if (["ArrowLeft", "ArrowRight"].includes(e.key) && e.target === disc.root) {
        e.preventDefault();
        if (playing) stop();
        scrub((cursor + (e.key === "ArrowLeft" ? -1 : 1) + 0.05) / 4);
        say(tr("Nota ", "Note ") + (cursor + 1) + " · " + labels[word[cursor]], 2200);
      }
      if (["ArrowUp", "ArrowDown"].includes(e.key) && keys.includes(e.target)) {
        e.preventDefault();
        bump(keys.indexOf(e.target), e.key === "ArrowDown" ? -1 : 1);
      }
    },
    suspend() {
      stop();
      audio.stop();
    },
    soundChanged(on) {
      if (!on) stop();
    },
    proof: () => ({ word: [...word] }),
    snapshot() {
      return { word, imported, fromMatch };
    },
    destroy() {
      destroyed = true;
      stop();
      audio.stop();
      clearTimeout(infoTimer);
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
