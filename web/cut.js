import { faces, paintFace } from "./faces.js";
import { audibleRows } from "../src/trace.mjs";
import { readWav } from "../src/listen.mjs";
import { hearCut } from "../src/cut.mjs";
import { playhead, statusFor } from "./playhead.js";
import { recordedFilm } from "../src/film.mjs";
import { beatCut } from "../src/beat.mjs";
import { beat, pickup, rate, waveFile, voice } from "../src/music.mjs";
import { labels } from "../src/code.mjs";
import { bits, cutLineup, addVoice, handoff } from "../src/duet.mjs";
import { colors } from "./record.js";
import { pictureNames } from "./match.js";
import { bridge } from "./bridge.js";
import { mapPhoto, coordinates, paintCrop } from "./lens.js";
import { celebrate } from "./celebrate.js";
import { ring } from "./pulse-ring.js";
import { encore } from "../src/encore.mjs";
import { bow } from "./encore.js";

const slots = [0, 1, 2, 3];
const missing = (w) => w.filter((n) => n === null).length;
const spell = (w) => w.map((n) => labels[n] ?? "·").join("");
const code = (w) => "cut" + (bits(w) ? "-" + bits(w) : "");
// Four original choices → two erasures → an ambiguous trio → a human note.
// None of the player's guesses or reference pixels enter the signal reader.
export function cut(main, s, state = {}) {
  const { tr, btn, icon, report, photo, audio } = s;
  let reader = bridge(photo);
  const original = report.result.word;
  const live = s.live && report.result.corrected === null;
  const shapes = pictureNames(report, tr);
  const ref = document.querySelector("link[rel=icon]").href;
  const q = (sel) => main.querySelector(sel);
  const find = (id) => q('[data-do="' + id + '"]');
  let imported = state.imported?.slice() ?? null;
  let parts = state.parts ?? null;
  let rhythm = state.rhythm ?? null,
    performanceBeat = state.performanceBeat === undefined ? rhythm : state.performanceBeat;
  let chosen = state.chosen ?? null,
    altered = !!state.altered,
    attempts = state.attempts ?? [];
  let base =
    state.base?.slice() ??
    imported?.slice() ??
    original.map((v, i) => (state.cuts?.includes(i + 1) ? null : v));
  let word,
    pcm,
    wav,
    view,
    generation = 0,
    closed = false,
    checking = false,
    checked = null;
  let running = null,
    raf,
    rendered = "",
    toFocus = false,
    guided = false,
    via = state.via;
  const pitch = (n) => colors[n] || "#bab1c8";
  const classic = () =>
    live
      ? tr(
          "Quatro escolhas do Jev viraram música. Toque em duas notas. O logo sobrevive?",
          "Jev’s four choices became music. Tap any two notes. Will the logo survive?",
        )
      : tr(
          "Quatro pistas viraram música. Toque em duas notas para apagá-las.",
          "Four clues became music. Tap any two notes to erase them.",
        );
  const displayTitle = tr("Corte <em>duas.</em>", "Cut <em>two.</em>");
  const savedId = "ct-save";
  const primary = (id, glyph, name) => btn(id, icon(glyph) + name, "ct-hot");
  const aux = (id, glyph, name) => btn(id, icon(glyph) + name, "ct-extra");
  const won = () => chosen && checked === true;
  const playerText = tr("Ouvir", "Listen");
  const playName = () => (won() || parts ? tr("Ouvir dueto", "Play duet") : playerText);
  const invite = () => aux("ct-share", "share", tr("Desafiar", "Challenge"));
  const remix = () => aux("mix", "vinyl", "Remix");
  main.innerHTML = `<section class="ct">
   <div class="ct-copy">
    <div class="eyebrow"><i class="pulse"></i><span>${tr("Dueto", "Duet")}</span><b>/</b><span class="ct-count"></span></div>
    <h2 tabindex="-1"></h2>
    <p class="ct-sub"></p>
   </div>
   <div class="ct-stage">
     <div class="ct-orbit" aria-hidden="true"></div>
     <div class="ct-surface">
       <div class="ct-shell"></div>
       <div class="ct-edge" aria-hidden="true"></div>
       <canvas aria-hidden="true" class="ct-wave"></canvas>
       <div aria-hidden="true" class="ct-hand" hidden></div>
       <div class="ct-core"></div>
     </div>
     <div class="ct-lab"></div><div class="ct-tag" role="status"></div>
   </div>
   <div class="ct-console">
     <div class="ct-pads" role="group" aria-label="${tr("Notas. Toque para apagar ou restaurar.", "Notes. Tap to cut or restore.")}">
       ${slots.map((i) => `<button type="button" data-do="ct-pad${i}" aria-keyshortcuts="${i + 1}" class="ct-pad"><i>0${i + 1}</i><strong></strong><span></span></button>`).join("")}
     </div>
     <div class="ct-controls">
       ${btn("ct-play", icon("play") + playerText, "ct-play")}
       <div class="ct-event"></div>
     </div>
     <div class="ct-tray">
       ${aux("ct-reset", "redo", tr("Reiniciar", "Reset"))}
       ${aux(savedId, "save", "WAV")}
       <span class="ct-destination">${invite()}</span>
       ${aux("ct-info", "info", tr("Regras", "Rules"))}
     </div>
     <div class="ct-live" role="status"></div>
   </div>
  </section>`;
  const surface = q(".ct-surface"),
    stage = q(".ct-stage"),
    core = q(".ct-core"),
    pad = slots.map((i) => find("ct-pad" + i));
  const heading = q("h2"),
    subtitle = q(".ct-sub"),
    tag = q(".ct-tag"),
    status = q(".ct-live");
  let verdictBadge = "";
  const setup = (title, sub, badge, actions, name) => {
    q(".ct").dataset.phase = name;
    const save = find(savedId);
    const saveTitle =
      name === "duet" || parts
        ? tr("Salvar dueto com a batida atual · WAV de 8,64 s", "Save duet with current beat · 8.64 s WAV")
        : tr("Salvar faixa · WAV de 4,32 s", "Save track · 4.32 s WAV");
    save.setAttribute("aria-label", saveTitle);
    save.title = saveTitle;
    heading.innerHTML = title;
    subtitle.innerHTML = sub;
    // A WAV can be verified while its two solos are playing. Keep
    // the latest verdict independent from the live phrase label.
    verdictBadge = badge;
    if (!running?.show) tag.innerHTML = verdictBadge;
    q(".ct-event").innerHTML = actions;
    if (!running) find("ct-play").innerHTML = icon("play") + playName();
    const dest = q(".ct-destination");
    if (!dest.querySelector(name === "duet" ? "[data-do=mix]" : "[data-do=ct-share]"))
      dest.innerHTML = name === "duet" ? remix() : invite();
  };
  function emit(n) {
    if (!audio.enabled || !audio.available) return;
    if (n === null) audio.play("click");
    else audio.sample(voice(n, 0.29), rate, 0.58);
  }
  let startShow;
  function stop() {
    clearTimeout(startShow);
    if (closed && !running) return;
    const previous = running;
    previous?.notify("stopped");
    running = null;
    if (previous?.show) {
      previous.show.close();
      tag.innerHTML = verdictBadge;
      ring(q(".ct-wave"), pcm, word);
    }
    cancelAnimationFrame(raf);
    audio.stop();
    const play = find("ct-play");
    if (play) {
      play.innerHTML = icon("play") + playName();
      play.setAttribute("aria-pressed", "false");
    }
    surface.classList.remove("ct-spin");
    q(".ct-hand").hidden = true;
    pad.forEach((el) => el.classList.remove("ct-onbeat", "ct-resting"));
  }
  function listen(offset = 0, allowSound = true) {
    clearTimeout(startShow);
    if (running) return stop();
    if (allowSound && audio.available && !audio.enabled && !s.listen()) {
      status.textContent = tr("Sem som. Acompanhe as luzes.", "No audio. Follow the lights.");
    }
    if (audio.enabled) audio.stop();
    const show =
      won() || parts
        ? bow(
            stage,
            s,
            parts?.[0] ?? base,
            word,
            performanceBeat,
            (beat) => {
              performanceBeat = beat;
            },
            !!parts,
          )
        : null;
    const music = show?.pcm ?? pcm;
    let src;
    try {
      src = audio.enabled ? audio.sample(music, rate, 0.84, 0, offset) : null;
      show?.begin(src);
    } catch {
      s.mute();
    }
    const notify = statusFor(tr, status);
    const time = playhead(s, src, offset, notify);
    running = { show, time, notify };
    const play = find("ct-play");
    play.innerHTML = icon("pause") + tr("Parar", "Stop");
    play.setAttribute("aria-pressed", "true");
    surface.classList.add("ct-spin");
    const hand = q(".ct-hand");
    hand.hidden = s.reduced;
    if (!src) status.textContent = tr("Sem som. Acompanhe as luzes.", "No audio. Follow the lights.");
    let last = -1;
    function tick() {
      if (!running || closed) return;
      const t = time();
      if (t >= music.length / rate) return stop();
      const live = show?.update(t);
      const progress = live ? live.progress : (t - pickup) / beat;
      if (!s.reduced) hand.style.transform = "rotate(" + Math.max(0, progress * 90) + "deg)";
      const current = progress >= 0 && progress < 8 ? Math.floor(progress) % 4 : -1;
      if (last !== current) {
        pad.forEach((el, i) => {
          el.classList.toggle("ct-onbeat", current === i && (!live || live.word[i] !== null));
          el.classList.toggle("ct-resting", !!live && live.word[i] === null);
        });
        last = current;
      }
      raf = requestAnimationFrame(tick);
    }
    tick();
  }
  function buttons() {
    pad.forEach((el, i) => {
      const n = word[i],
        on = n !== null;
      el.style.setProperty("--note", pitch(n));
      el.setAttribute("aria-pressed", String(!on));
      const fixed = !!imported || altered || (chosen && checked !== true);
      el.disabled = !!fixed;
      el.querySelector("strong").textContent = labels[n] ?? "–";
      const label = fixed
        ? on
          ? tr("Toca", "On")
          : tr("Pausa", "Rest")
        : on
          ? tr("Cortar", "Cut")
          : tr("Voltar", "Restore");
      const human = chosen && on && base[i] === null;
      const trade = altered && on && n !== base[i];
      el.classList.toggle("ct-custom", !!human || trade);
      el.querySelector("span").textContent = human ? tr("Você", "You") : trade ? tr("Troca", "Swap") : label;
      const author = human
        ? tr("sua nota, ", "your note, ")
        : trade
          ? tr("nota trocada, ", "swapped note, ")
          : "";
      el.setAttribute(
        "aria-label",
        tr("Nota ", "Note ") + (i + 1) + ", " + (labels[n] ?? tr("pausa", "rest")) + ", " + author + label,
      );
    });
    q(".ct-count").textContent = parts
      ? tr("Duas vozes", "Two voices")
      : rhythm && !chosen
        ? tr("Com batuque", "Custom drums")
        : via === "suite"
          ? tr("4 trechos", "4 takes")
          : via === "film"
            ? tr("Do filme", "From the film")
            : via === "score"
              ? tr("Do cartão", "From the card")
              : imported || via === "clip"
                ? tr("Clipe refeito", "Replayed clip")
                : chosen
                  ? tr("Com você", "Featuring you")
                  : altered
                    ? tr("Contraprova", "Control")
                    : live
                      ? tr("Jev × você", "Jev × you")
                      : tr("Quatro pistas", "Four clues");
  }
  function cover() {
    if (rendered === "cover") return;
    rendered = "cover";
    stage.dataset.face = "cover";
    core.innerHTML = `<div class="ct-record" aria-hidden="true"></div>
      <img class="ct-biti" src="${s.packet.coach}" alt="Biti" draggable="false">`;
  }
  const ask = () => primary("ct-test", "scan", tr("Conferir pixels", "Check pixels"));
  const reset = () => primary("ct-reset", "redo", tr("Jogar de novo", "Play again"));
  const enter = () => primary("ct-pass", "share", tr("Passar a vez", "Pass it on"));
  const hint = () => primary("ct-demo", "vinyl", tr("Sortear cortes", "Random cuts"));
  const pairPlay = () => primary("ct-duo", "next", tr("Cortar a terceira", "Cut a third"));
  function filmButton() {
    q(".ct-lab").innerHTML = primary(
      "film",
      "play",
      s.packet.cinema ? tr("Filme · 17 s", "17s film") : tr("Corte total", "Hard mute"),
    );
  }
  function prelude() {
    cover();
    const one = missing(word) === 1;
    filmButton();
    surface.title = tr(
      "Toque no centro para ouvir ou na borda para cortar.",
      "Tap the center to play or the rim to cut.",
    );
    setup(
      one ? tr("Mais <em>uma.</em>", "One <em>more.</em>") : displayTitle,
      one
        ? tr(
            "Corte qualquer outra nota. O leitor vai receber apenas o WAV e a foto do desafio.",
            "Cut any other note. The reader will get only the WAV and challenge photo.",
          )
        : classic(),
      icon("note") + tr(one ? "1 de 2 cortes" : "0 de 2 cortes", one ? "1 of 2 cuts" : "0 of 2 cuts"),
      hint(),
      one ? "one" : "ready",
    );
  }
  function yourNote() {
    if (missing(base) !== 3 || !chosen || altered) return "";
    const lineup = cutLineup(report.seed, base, audibleRows({ seed: report.seed, word: base }));
    const option = labels[lineup.findIndex((v) => v.id === chosen.id)];
    const note = labels[chosen.word.find((v, i) => base[i] === null && v !== null)];
    if (!option || !note) return "";
    return tr(
      "O disco " + option + " toca a nota " + note + ".",
      "Disc " + option + " plays note " + note + ".",
    );
  }
  function busy() {
    // A fresh deep link needs the full puzzle before a proposal. Keep
    // existing artwork when available, or show the actual record while
    // reading, without requesting a large poster that won't be displayed.
    if (chosen && rendered === "crowd") {
      const selected = find("ct-choose" + chosen.id);
      for (const b of core.querySelectorAll("button")) {
        b.disabled = true;
        b.classList.toggle("ct-chosen", b === selected);
      }
      setup(
        tr("Sua <em>nota.</em>", "Your <em>note.</em>"),
        (yourNote() + " " + tr("Conferindo a foto completa…", "Checking the full photo…")).trim(),
        icon("vinyl") + tr("Lendo o WAV…", "Reading WAV…"),
        "",
        "reading",
      );
      return;
    }
    if (!rendered) {
      rendered = "loading";
      stage.dataset.face = "cover";
      core.innerHTML = `<div class="ct-record" aria-hidden="true"></div><div class="ct-stamp" aria-hidden="true">${icon("logo")}</div>`;
    } else if (rendered !== "loading") cover();
    setup(
      tr("Lendo <em>o som.</em>", "Reading <em>sound.</em>"),
      tr(
        "A foto e o áudio vão para um leitor local. Ele não recebe a posição salva.",
        "The photo and audio go to a local reader. It doesn't get the saved location.",
      ),
      icon("vinyl") + tr("Lendo o WAV…", "Reading WAV…"),
      "",
      "reading",
    );
  }
  function fail() {
    if (closed) return;
    cover();
    setup(
      tr("Sem <em>leitura.</em>", "No <em>reading.</em>"),
      tr(
        "Não consegui conferir o WAV e a foto. Suas notas estão preservadas.",
        "The recording or photo couldn’t be read. Your notes are safe.",
      ),
      icon("close") + tr("Sem confirmação", "Unverified"),
      primary("ct-reload", "redo", tr("Tentar de novo", "Retry")),
      "error",
    );
  }
  function paintFound() {
    const c = view.suggested;
    const key = "map" + c.x + "-" + c.y;
    if (rendered === key) return;
    rendered = key;
    stage.dataset.face = "map";
    core.innerHTML = '<div class="sg-map"></div>';
    mapPhoto(core.firstElementChild, photo, c, tr);
  }
  function verdict() {
    paintFound();
    const c = view.suggested,
      valid = checked === true,
      bad = checked === false;
    const mark = valid ? icon("check") : bad ? icon("close") : icon("scan");
    const id = coordinates(c);
    const text = valid
      ? tr("Confirmado", "Confirmed")
      : bad
        ? tr("Recusado", "Vetoed")
        : tr("Proposta", "Proposed");
    const badge = mark + text + " " + id;
    const tamper = primary(
      "ct-trade",
      "redo",
      altered ? tr("Desfazer troca", "Undo swap") : tr("Troque uma nota", "Swap a note"),
    );
    if (parts) {
      const voice = parts
        .slice(0, 2)
        .map((w) => labels[w.find((n) => n !== null)])
        .join(" + ");
      setup(
        valid
          ? tr("Dueto <em>confirmado.</em>", "Duet <em>confirmed.</em>")
          : bad
            ? tr("Outro <em>símbolo.</em>", "Different <em>shape.</em>")
            : tr("Duas <em>vozes.</em>", "Two <em>voices.</em>"),
        valid
          ? tr(
              "O par confere com o logo. Passe a segunda nota para outra pessoa.",
              "The pair matches the logo. Pass the second note to a friend.",
            )
          : bad
            ? tr(
                "As duas vozes combinam, mas os pixels recusaram a proposta.",
                "The solos agree with the duet. The pixels vetoed the crop.",
              )
            : voice +
              tr(
                " · Os solos do WAV formam este par. O recorte confere?",
                " · The solos in this WAV make a pair. Does the crop match?",
              ),
        badge,
        valid ? enter() : bad ? reset() : ask(),
        valid ? "duet" : bad ? "rejected" : "proposed",
      );
    } else if (chosen) {
      const all = missing(base) === 4;
      buttons();
      if (checked === null) {
        setup(
          tr("Sua <em>vez.</em>", "Your <em>turn.</em>"),
          tr("Lendo a nota que você acrescentou…", "Reading the note you added…"),
          badge,
          "",
          "checking",
        );
      } else if (valid) {
        setup(
          tr("Belo <em>dueto!</em>", "Nice <em>duet!</em>"),
          all
            ? tr(
                "Nove opções, nenhuma nota. Você achou o logo e deu as duas notas ao leitor.",
                "Nine options. No notes. You found the logo and gave the reader two notes.",
              )
            : (
                yourNote() +
                " " +
                (live
                  ? tr(
                      "Junto com a nota do Jev, ela revela o logo.",
                      "Together with Jev’s note it reveals the logo.",
                    )
                  : tr("O recorte confere.", "The crop matches."))
              ).trim(),
          badge,
          enter(),
          "duet",
        );
      } else
        setup(
          tr("Quase <em>lá.</em>", "So <em>close.</em>"),
          (
            yourNote() +
            " " +
            tr("Quase! Procure os elos do logo.", "Look for the linked shapes and try again.")
          ).trim(),
          badge,
          primary("ct-retry", "back", tr("Tentar de novo", "Try again")),
          "miss",
        );
    } else if (altered || bad) {
      setup(
        tr("Outro <em>símbolo.</em>", "New <em>symbol.</em>"),
        bad
          ? tr(
              "Uma troca apontou para outro recorte. A referência acabou de rejeitá-lo.",
              "One swap pointed to a new crop. The reference just rejected it.",
            )
          : tr(
              "Você mudou uma das duas pistas. A referência vai aceitar a nova posição?",
              "You changed one of the two clues. Will the reference confirm this spot?",
            ),
        badge,
        bad ? (altered ? tamper : reset()) : ask(),
        bad ? "rejected" : "altered",
      );
    } else {
      const pair = missing(word) === 2;
      setup(
        valid
          ? tr("É o <em>logo!</em>", "It's <em>the logo!</em>")
          : pair
            ? tr("Só <em>duas.</em>", "Just <em>two.</em>")
            : tr("Uma <em>pista.</em>", "One <em>lead.</em>"),
        valid
          ? imported
            ? tr(
                "A foto confirma o recorte obtido da melodia reconstituída.",
                "The photo confirms the crop from the reconstructed tune.",
              )
            : tr(
                "Com mais um corte, a máquina precisa de você. Encare o dueto.",
                "Cut once more and the reader needs your help. Ready to play?",
              )
          : tr(
              "O WAV e a foto deram um único recorte. Confira os pixels ou corte mais uma nota.",
              "The WAV and photo gave one crop. Check the pixels or cut one more note.",
            ),
        badge,
        valid ? (imported ? reset() : pairPlay()) : ask(),
        valid ? "confirmed" : "proposed",
      );
      if (valid && !imported) q(".ct-lab").innerHTML = tamper;
    }
    stage.dataset.check = valid ? "pass" : bad ? "veto" : "";
  }
  function crowd(sheet = null) {
    const n = view.candidates.length;
    if (!n) {
      cover();
      setup(
        tr("Pistas <em>em conflito.</em>", "Clues <em>clash.</em>"),
        tr("Nenhum símbolo combina com todas as notas.", "No symbol matches every note."),
        tr("Sem proposta", "No proposal"),
        reset(),
        "empty",
      );
      return;
    }
    // This is the player's visual round. The receiver itself has stopped.
    // A pick restores one or two notes and is heard as a NEW performance.
    const trio = n === 3;
    const canPick = !imported;
    if (trio) filmButton();
    const lineup = cutLineup(view.seed, word, view.candidates);
    const decision = trio
      ? live
        ? tr(
            "Uma nota do Jev serve para três símbolos. Toque no logo da TypeSafe para somar a sua.",
            "One note from Jev fits three shapes. Tap the TypeSafe logo to add yours.",
          )
        : tr(
            "Uma nota serve para três símbolos. Toque no logo da TypeSafe para somar a sua.",
            "One note fits three shapes. Tap the TypeSafe logo to add yours.",
          )
      : tr(
          "Silêncio total. Toque no logo da TypeSafe e você toca as duas notas.",
          "All four notes are gone. Tap the TypeSafe logo to play both parts.",
        );
    const message = canPick
      ? rhythm
        ? tr(
            "Toque em Ouvir para ouvir a batida do convite. Qual é o logo da TypeSafe?",
            "Press Listen to hear your friend’s beat. Which is the TypeSafe logo?",
          )
        : decision
      : tr(
          "O leitor não tem pistas suficientes e não escolhe por você.",
          "There aren’t enough clues for a unique choice.",
        );
    setup(
      trio
        ? tr("Sua <em>vez.</em>", "Your <em>turn.</em>")
        : tr("É com <em>você.</em>", "Over to <em>you.</em>"),
      message,
      icon("eye") + n + tr(" possibilidades", " possibilities"),
      canPick ? primary("ct-tip", "eye", tr("Ver referência", "See reference")) : reset(),
      trio ? "trio" : "nine",
    );
    rendered = "crowd";
    stage.dataset.face = trio ? "trio" : "nine";
    core.innerHTML = `<div class="ct-options" role="group" aria-label="${s.escape(shapes.target)}">
     ${lineup.map((v, i) => `<button type="button" data-do="ct-choose${v.id}" aria-keyshortcuts="${String.fromCharCode(65 + i)}" aria-label="${String.fromCharCode(65 + i)} · ${s.escape(shapes.names[v.id])}" ${!canPick || attempts.includes(v.id) ? "disabled" : ""}><canvas aria-hidden="true"></canvas><i>${String.fromCharCode(65 + i)}</i></button>`).join("")}</div>`;
    core
      .querySelectorAll("canvas")
      .forEach((el, i) => (sheet ? paintFace(el, s, lineup[i].id, sheet) : paintCrop(el, photo, lineup[i])));
    if (!document.querySelector("dialog[open]") && (toFocus || pad.includes(document.activeElement)))
      q(".ct-options button:enabled")?.focus({ preventScroll: true });
    toFocus = false;
  }
  async function verify(perform = false) {
    if (!view?.suggested || checking || checked !== null) return;
    const now = generation;
    checking = true;
    const f = find("ct-test");
    if (f) f.disabled = true;
    try {
      const ok = await view.verify();
      if (now !== generation || closed || ok === null) return;
      checked = ok;
      verdict();
      if (ok) {
        celebrate(q(".sg-lens"), s, !!chosen);
        if (audio.enabled && !running) {
          audio.play("hit");
          // Show the verified crop first. Only a new pick after the player
          // opted into sound may start the encore. Back and language changes
          // must never restart a performance. Any other action cancels it.
          if (perform && won() && !s.reduced && !document.hidden && !document.querySelector("dialog[open]")) {
            startShow = setTimeout(() => {
              if (
                !closed &&
                now === generation &&
                !running &&
                audio.enabled &&
                !document.hidden &&
                !s.reduced &&
                !document.querySelector("dialog[open]")
              )
                listen(0, false);
            }, 760);
          }
        }
      } else if (audio.enabled && !running) audio.play(0);
      if (toFocus || f) (won() ? find("ct-play") : q(".ct-event button"))?.focus({ preventScroll: true });
      toFocus = false;
    } catch {
      if (now === generation) fail();
    } finally {
      if (now === generation) checking = false;
    }
  }
  function refresh(opts = {}) {
    const now = ++generation;
    stop();
    checked = null;
    view = null;
    checking = false;
    word = base.slice();
    if (chosen) word = chosen.word.slice();
    if (altered) {
      const index = word.findIndex((n) => n !== null);
      word[index] = (word[index] + 1) % 3;
    }
    buttons();
    pcm = parts ? encore(parts[0], word, report.seed, rhythm).pcm : beatCut(word, report.seed, rhythm);
    wav = waveFile(pcm);
    ring(q(".ct-wave"), pcm, word);
    status.textContent = "";
    stage.dataset.check = "";
    q(".ct-lab").innerHTML = "";
    surface.removeAttribute("title");
    guided = false;
    if (opts.resume > 0) listen(opts.resume, false);
    else if (opts.autoplay && audio.enabled) listen();
    const muted = missing(word);
    if (!imported && muted < 2) {
      prelude();
      if (muted) reader.ready().catch(() => {});
      return;
    }
    busy();
    // Early ballot on a cold connection. Decode the rendered WAV to
    // discover the row. Never make a proposal from the contact sheet.
    if (!imported && !chosen && muted >= 3 && !photo.complete && s.packet.faces) {
      faces(s)
        .then((sheet) => {
          if (closed || generation !== now || view || (photo.complete && photo.naturalWidth)) return;
          const samples = readWav(wav);
          const heard = hearCut(samples.pcm, samples.hz);
          if (heard.seed !== report.seed || spell(heard.word) !== spell(word)) return;
          const candidates = audibleRows(heard);
          if (candidates.length !== 3 && candidates.length !== 9) return;
          view = { ...heard, candidates, preview: true };
          crowd(sheet);
        })
        .catch(() => {}); // The full reader still runs if the preview fails.
    }
    reader
      .read(wav)
      .then((v) => {
        if (closed || generation !== now || !v) return;
        if (v.kind !== "cut" || spell(v.word) !== spell(word)) return fail();
        if (view?.preview) {
          if (
            v.suggested ||
            v.seed !== view.seed ||
            v.candidates.map((c) => c.id).join() !== view.candidates.map((c) => c.id).join()
          )
            return fail();
          view = v;
          const lineup = cutLineup(view.seed, word, view.candidates);
          core.querySelectorAll(".ct-options canvas").forEach((el, i) => paintCrop(el, photo, lineup[i]));
          return;
        }
        view = v;
        if (view.suggested) {
          verdict();
          if (chosen || opts.confirm) verify(!!opts.perform);
          else if (toFocus) {
            find("ct-test")?.focus({ preventScroll: true });
            toFocus = false;
          }
        } else crowd();
      })
      .catch(() => {
        if (generation === now) fail();
      });
  }
  function toggle(i) {
    if (pad[i].disabled) return;
    const resume = running?.show ? 0 : running?.time();
    const current = word[i];
    if (chosen && checked) base = word.slice();
    chosen = null;
    altered = false;
    attempts = [];
    via = null;
    base[i] = current === null ? original[i] : null;
    refresh({ autoplay: missing(base) === 2, resume: resume > 0 && resume < 4.1 ? resume : 0 });
    if (!running) emit(base[i]);
  }
  function choose(id) {
    const candidate = view?.candidates.find((v) => v.id === id);
    if (imported || !candidate || view.suggested || attempts.includes(id)) return;
    const next = addVoice(base, candidate);
    chosen = { id, word: next };
    via = null;
    attempts.push(id);
    toFocus = true;
    refresh({ perform: true });
  }
  function info() {
    s.modal("cut-info", { word, imported: !!imported, verified: checked, choices: view?.candidates.length });
  }
  function share() {
    // Only the mutes and optional taps travel. No answer, audio, or
    // imported material in a URL. A forged or imported clip gets a new game.
    const pass = !!won() || !!(parts && checked);
    const shareWord = pass ? (parts ? parts[1].slice() : handoff(base, word)[1]) : base.slice();
    if ((imported && !pass) || altered || missing(shareWord) < 3) {
      const voices = slots.filter((i) => base[i] !== null);
      const keep = voices.includes(2) || !voices.length ? 2 : voices.at(-1);
      for (let i = 0; i < 4; i++) shareWord[i] = i === keep ? original[i] : null;
    }
    const slug = code(shareWord);
    const trio = missing(shareWord) === 3;
    const lead =
      pass && parts
        ? tr(
            "A segunda nota é sua pista. Qual é o logo da TypeSafe? A, B ou C?",
            "The second note is your clue. Which is the TypeSafe logo? A, B or C?",
          )
        : pass
          ? tr(
              "Esta é a minha nota. Junte a sua. Qual é o logo da TypeSafe? A, B ou C?",
              "Here’s my note. Add yours. Which is the TypeSafe logo? A, B or C?",
            )
          : trio
            ? tr(
                "Uma nota, três opções. Qual é o logo da TypeSafe? A, B ou C? Complete meu dueto.",
                "One note, three choices. Which is the TypeSafe logo? A, B or C? Finish my duet.",
              )
            : tr(
                "Apaguei tudo. Qual dos nove símbolos é o logo da TypeSafe?",
                "I cut all four notes. Which of the nine shapes is the TypeSafe logo?",
              );
    // The portable copy of the original can create working invitations too.
    // Never copy a local path, private preview hostname or untrusted query.
    const url = recordedFilm(report)
      ? "https://ishb4r4.github.io/double-take-jev/?lang=" + tr("pt", "en") + "#" + slug
      : "";
    s.modal("cut-share", {
      url,
      lead,
      pass,
      slug,
      word: shareWord,
      rhythm: pass ? performanceBeat : rhythm,
      savePattern: (value) => {
        performanceBeat = value;
      },
    });
  }
  function action(id) {
    if (/^ct-pad[0-3]$/.test(id)) return toggle(+id.at(-1));
    if (/^ct-choose[0-8]$/.test(id)) return choose(+id.at(-1));
    if (id === "ct-demo" || id === "ct-duo") {
      toFocus = true;
      const howMany = id === "ct-duo" ? 3 : 2;
      let next;
      while (missing(base) < howMany) {
        const remaining = slots.filter((i) => base[i] !== null);
        next = remaining[Math.floor(Math.random() * remaining.length)];
        if (missing(base) + 1 === howMany) break;
        base[next] = null;
      }
      if (next !== undefined) toggle(next);
    }
    if (id === "ct-play") listen();
    if (id === "ct-reload") {
      // Rebuild the link while the replacement photo is loading. Every
      // newer edit is now queued behind the same decode, even mid-retry.
      reader.close();
      s.reloadPhoto();
      reader = bridge(s.photo);
      toFocus = true;
      refresh();
    }
    if (id === "ct-test") verify();
    if (id === "ct-save") {
      if (won() || parts) {
        // A finished arrangement with the current grid, not a recording
        // of the microphone or the latency of an individual touch.
        const output = encore(parts?.[0] ?? base, word, report.seed, performanceBeat);
        s.download("double-take-duet.wav", new Blob([waveFile(output.pcm)], { type: "audio/wav" }));
        status.textContent = tr(
          "Dueto com sua batida atual · 8,64 s",
          "Duet with your current beat · 8.64 s",
        );
        return;
      }
      s.download("double-take-cut.wav", new Blob([wav], { type: "audio/wav" }));
      status.textContent = tr(
        "Abra o WAV no leitor independente ou no Remix.",
        "Open the WAV in the blind receiver or Remix.",
      );
    }
    if (id === "ct-info") info();
    if (id === "ct-tip") {
      const b = find("ct-tip");
      guided = !guided;
      b.setAttribute("aria-pressed", String(guided));
      b.innerHTML = guided
        ? `<img class="ct-ref" src="${ref}" alt="${s.escape(shapes.target)}">${tr("Alvo", "Target")}`
        : icon("eye") + tr("Ver referência", "See reference");
    }
    if (id === "ct-share" || id === "ct-pass") share();
    if (id === "ct-trade") {
      altered = !altered;
      toFocus = true;
      refresh({ autoplay: true, confirm: !altered });
    }
    if (id === "ct-retry") {
      chosen = null;
      toFocus = true;
      refresh();
    }
    if (id === "ct-reset") {
      if (state.cuts) {
        s.navigate("cut");
        document.querySelector('[data-do="ct-pad0"]')?.focus({ preventScroll: true });
        return;
      }
      parts = imported = chosen = rhythm = performanceBeat = null;
      altered = false;
      attempts = [];
      via = null;
      base = original.slice();
      refresh();
      pad[0].focus({ preventScroll: true });
    }
  }
  function hide() {
    if (document.hidden) stop();
  }
  // The vinyl itself is also an input. Its centre plays the phrase.
  // Each quarter of the outer groove mirrors its matching accessible pad.
  surface.addEventListener("click", (event) => {
    if (stage.dataset.face !== "cover" || !surface.title || imported || event.target.closest("button"))
      return;
    const bounds = surface.getBoundingClientRect();
    const x = event.clientX - bounds.x - bounds.width / 2,
      y = event.clientY - bounds.y - bounds.height / 2;
    const radius = Math.hypot(x, y) / bounds.width;
    if (radius > 0.505) return;
    if (radius < 0.382) listen();
    else toggle(Math.floor(((Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1) * 4));
  });
  document.addEventListener("visibilitychange", hide);
  if (state.perform) toFocus = true;
  refresh({ confirm: state.confirm, perform: !!state.perform });
  return {
    action(id) {
      action(id);
    },
    key(e) {
      if (e.target.closest("input,textarea,select")) return;
      if (/^[1-4]$/.test(e.key) && !imported) {
        e.preventDefault();
        toggle(+e.key - 1);
      } else if (/^[a-i]$/i.test(e.key)) {
        const target = q(".ct-options")?.children[e.key.toUpperCase().charCodeAt(0) - 65];
        if (target) {
          e.preventDefault();
          target.click();
        }
      } else if (e.key === " " && !e.target.closest("button")) {
        e.preventDefault();
        listen();
      }
    },
    suspend: stop,
    soundChanged(on) {
      if (!on) stop();
    },
    snapshot: () => ({
      base,
      parts,
      imported,
      chosen,
      attempts,
      altered,
      via,
      rhythm,
      performanceBeat,
      confirm: checked !== null,
      cuts: state.cuts,
    }),
    destroy() {
      stop();
      closed = true;
      generation++;
      reader.close();
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
