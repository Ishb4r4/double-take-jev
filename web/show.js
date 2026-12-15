import { receive } from "./receive.js";
import { readGuest } from "../src/guest.mjs";
// Biti Live. A show plays the same 9 x 4.32 seconds as the video.
// All audio rendering is local. Crossfades affect only what the player hears.
import { chart, judge, recap, windowSize, pass, unpass } from "../src/stage.mjs";
import { hiddenAlbum } from "../src/records.mjs";
import { labels } from "../src/code.mjs";
import { movement, size, mono } from "../src/flight.mjs";
import { voice, beat, loopSeconds, rate, pickup, waveFile } from "../src/music.mjs";
import { colors, two } from "./record.js";
import { glass } from "./glass.js";
import { celebrate } from "./celebrate.js";
import { reward } from "./biti.js";
import { passCard } from "./show-card.js";

const clamp = (x) => Math.max(0, Math.min(1, x));
const word = (a) => a.map((v) => labels[v]).join("");
const elapsed = (t) => "0:" + String(Math.min(39, Math.floor(Math.max(0, t)))).padStart(2, "0");

export function show(main, s, backup = {}) {
  const { report, tr, btn, icon, audio } = s;
  const pieces = glass(s.photo, report.candidates);
  const album = backup.album ?? hiddenAlbum(report, report.seed ^ 9);
  const program = chart(report, album);
  const played = program.map((m) => m.raw);
  const ghost = backup.ghost,
    ghostMode = backup.ghostMode ?? backup.mode;
  const at = (el) => main.querySelector(el),
    all = (el) => main.querySelectorAll(el);
  const scoreKey = "double-take.show.v1.";
  let phase = backup.phase ?? "ready",
    mode = backup.mode ?? "play",
    grades = backup.grades?.slice() ?? [];
  let index = backup.index ?? 0,
    best = backup.best ?? 0;
  let cancelled = false,
    stageId = 0,
    warming = 0,
    frame,
    timer,
    playing,
    endDance;
  let lastTick = -1,
    lastState = "",
    lastBeat = -2,
    lastIndex = -1,
    waitFor = 0,
    done = false;
  const takes = Array.from({ length: 2 }, () => [new Float32Array(9 * size), new Float32Array(9 * size)]);
  let warmed = 0;
  const against = () => ghost && mode === ghostMode;
  const promo = tr("Show do Biti", "Biti Live");
  const title = tr("Voo <em>Duplo.</em>", "Double <em>Flight.</em>");

  const readBest = () => {
    try {
      const points = Number(localStorage.getItem(scoreKey + mode) || 0);
      return Number.isInteger(points) && points >= 0 && points <= 990 ? points : 0;
    } catch {
      return 0;
    }
  };
  const previous = () => tr("Recorde local", "Local best") + " · " + readBest();
  const albumArt = () => `<div class="sh-art">
   <div class="sh-orbit" aria-hidden="true">${Array.from({ length: 52 }, (_, i) => `<i style="--deg:${(i * 360) / 52}deg;--power:${(Math.cos(i * 7.27) + 1.61) * 0.33}"></i>`).join("")}</div>
   <img class="sh-biti" src="${s.packet.coach}" alt="${tr("Biti com seus fones cor-de-rosa", "Biti in hot pink headphones")}" draggable="false">
   <span class="sh-tag">${icon("vinyl")}Voo Duplo <i>·</i> 125 BPM</span>
 </div>`;
  let pending;
  function warm() {
    clearTimeout(warming);
    if (cancelled || warmed === 9) return;
    const r = program[warmed];
    for (let n = 0; n < 2; n++) {
      const channels = movement(n === 0 ? r.raw : r.word, report.seed, report.reading.rows, warmed);
      for (let i = 0; i < 2; i++) takes[n][i].set(channels[i], size * warmed);
    }
    warmed++;
    const text = at(".sh-preparing");
    if (text) text.textContent = tr("Afinando o disco ", "Tuning record ") + two(warmed - 1) + " / 09";
    const save = at("[data-do=sh-save]");
    if (save && warmed === 9) save.disabled = false;
    if (warmed < 9) warming = setTimeout(warm, phase === "warming" ? 0 : 31);
    else if (pending) {
      const callback = pending;
      pending = null;
      callback();
    }
  }
  function release() {
    stageId++;
    pending = null;
    endDance?.();
    endDance = null;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    audio.stop();
    playing = null;
  }
  const eachDot = (value, i, on) =>
    `<b class="sh-dot ${value === 2 ? "star" : value === 1 ? "hit" : value === 0 ? "miss" : on && i === index ? "select" : ""}">${value === 2 ? "★" : value === 1 ? "✓" : value === 0 ? "×" : two(i)}</b>`;
  const row = (g, on = false) =>
    `<div class="sh-strip" aria-label="${tr("Discos corrigidos", "Records fixed")}">${program.map((_, i) => eachDot(g[i], i, on)).join("")}</div>`;
  function landing() {
    release();
    phase = "ready";
    grades = [];
    index = 0;
    const goal = ghost ? recap(ghost) : null;
    const titleText = goal
      ? tr("Você bate <em>" + goal.hits + "/9?</em>", "Can you beat <em>" + goal.hits + "/9?</em>")
      : title;
    const normal = s.reduced
      ? tr(
          "Observe a contagem. Toque quando aparecer Agora! para corrigir a nota. Uma chance por disco.",
          "Watch the countdown. Tap on Now! to fix the note. One try per record.",
        )
      : tr(
          "O aro rosa vai encolher. Quando encostar no branco, toque para corrigir a nota. Uma chance por disco.",
          "The pink ring shrinks. When it meets the white one, tap to fix the note. One try per record.",
        );
    const compare = tr(
      "Em cada disco, compare as duas linhas e toque na nota que mudou. Jogue no seu tempo.",
      "On each record, compare the two lines and tap the changed note. Take your time.",
    );
    const calmFirst = ghost && ghostMode === "calm";
    const play = btn(
      "sh-play",
      icon("play") + tr("Jogar no ritmo", "Play live"),
      calmFirst ? "outline" : "primary",
    );
    const calm = btn("sh-calm", icon("eye") + tr("Sem pressa", "Untimed"), calmFirst ? "primary" : "outline");
    main.innerHTML = `<section class="sh sh-home" data-show="ready">
   ${albumArt()}
   <div class="sh-content">
   <div class="sh-kicker"><i></i>${promo} · ${goal ? tr("Duelo", "Challenge") : tr("9 discos", "9 records")}</div>
   <h2>${titleText}</h2>
   <p>${calmFirst ? compare : normal}</p>
   ${goal ? `<div class="sh-rival">${row(ghost)}<span>${tr("Rival", "Rival")} · ${goal.points} pts · ${calmFirst ? tr("sem pressa", "untimed") : tr("ao vivo", "live")}</span></div>` : ""}
   <div class="sh-actions">${calmFirst ? calm + play : play + calm}</div>
   <div class="sh-aux">${btn("sh-listen", icon("sound") + tr("Só ouvir", "Just listen"))}${btn("sh-dig", icon("disc") + tr("Enigma", "Puzzle")) + btn("sh-enter", icon("code") + tr("Abrir passe", "Enter pass"))}</div>
   <div class="sh-tip" role="status">${audio.available ? tr("39 segundos · Toque, clique ou use Espaço", "39 seconds · Tap, click or press Space") : tr("Siga as luzes, mesmo sem áudio.", "Follow the lights, even without audio.")}</div>
   </div></section>`;
    if (!audio.available) at("[data-do=sh-listen]").disabled = true;
  }
  function begin(next, resume = false) {
    release();
    mode = next;
    if (!resume) {
      grades = [];
      index = 0;
    }
    if (mode === "calm") {
      if (!audio.userMuted && audio.available) s.listen();
      return calmRound();
    }
    if ((!audio.userMuted || mode === "listen") && audio.available) s.listen();
    if (!audio.enabled && mode === "listen") {
      landing();
      at(".sh-tip").textContent = tr(
        "Não há saída de áudio. Tente jogar sem pressa.",
        "No audio available. Try an untimed round.",
      );
      return;
    }
    if (index >= 9) return finish();
    if (warmed < 9) {
      phase = "warming";
      main.innerHTML = `<section class="sh sh-home" data-show="warming">${albumArt()}<div class="sh-content"><div class="sh-kicker">${promo}</div><h2>${title}</h2><p role="status" class="sh-preparing">${tr("Afinando os discos…", "Tuning the records…")}</p><div class="sh-actions">${btn("sh-back", icon("back") + tr("Voltar", "Back"), "outline")}</div></div></section>`;
      pending = start;
    } else start();
  }
  const notes = (w, button = false) =>
    w
      .map((v, i) => {
        const cls = 'class="sh-note" style="--c:' + colors[v] + '"';
        return button
          ? `<button ${cls} type="button" data-do="sh-pick${i}" aria-label="${tr("Nota ", "Note ")}${i + 1} · ${labels[v]}">${labels[v]}</button>`
          : `<b ${cls}>${labels[v]}</b>`;
      })
      .join("");
  function stats() {
    const score = recap(grades),
      rival = against() ? recap(ghost.slice(0, grades.length)) : null;
    const status =
      mode === "listen"
        ? tr("Só ouvir", "Listening")
        : rival
          ? tr("Você ", "You ") + score.points + " × " + rival.points
          : tr("Acertos ", "Hits ") + score.hits + " / 9";
    const other = at(".sh-stats");
    other.innerHTML = `<span>${status}</span><b>${mode === "listen" ? "125 BPM" : rival ? tr("Rival", "Rival") : mode === "calm" ? score.points + " pts" : score.streak + "× " + tr("seguidos", "combo")}</b>`;
    if (at(".sh-resultline")) at(".sh-resultline").innerHTML = row(grades, true);
  }
  function start() {
    if (cancelled) return;
    if (document.hidden) return pause();
    const radio = mode === "listen";
    phase = "concert";
    lastState = "";
    lastIndex = -1;
    lastTick = -1;
    lastBeat = -2;
    const label = radio ? tr("Pausar música", "Pause song") : tr("Toque para corrigir", "Tap to fix");
    main.innerHTML = `<section class="sh sh-show" data-show="concert" data-mode="${mode}">
     <div class="sh-visual" aria-hidden="true">
       <div class="sh-speaker"><div class="sh-wave"></div><div class="sh-scale"></div>
       <div class="sh-track"><i></i><img alt="" draggable="false"><span></span></div></div>
     </div>
     <div class="sh-content">
       <div class="sh-stats"></div>
       <div class="sh-resultline"></div>
       <h2 class="sh-msg" role="status"></h2>
       <div class="sh-keys"></div>
       <div class="sh-meta"></div>
       <div class="sh-hit">${btn(radio ? "sh-pause" : "sh-tap", icon(radio ? "pause" : "vinyl") + (radio ? tr("Pausar", "Pause") : tr("Tocar", "Tap")), "primary", label)}</div>
       <div class="sh-aux">
       ${radio ? btn("sh-save", icon("save") + tr("Salvar WAV", "Save WAV")) : btn("sh-pause", icon("pause") + tr("Pausa", "Pause"))}
       <b class="sh-time">0:00 / 0:39</b>
       ${btn("sh-back", icon("close") + tr("Sair", "Exit"))}</div>
     </div>
   </section>`;
    const stage = at(".sh-show"),
      art = at(".sh-track img"),
      name = at(".sh-track span"),
      ring = at(".sh-scale");
    const msg = at(".sh-msg"),
      count = at(".sh-meta"),
      keyrow = at(".sh-keys"),
      watch = at(".sh-time"),
      pad = at(".sh-hit button");
    if (!radio) {
      pad.addEventListener("click", (e) => {
        if (e.detail) e.stopPropagation();
      });
      stage.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !e.isPrimary || e.target.closest(".sh-aux")) return;
        if (e.cancelable) e.preventDefault();
        strike();
      });
    }
    pad.focus({ preventScroll: true });
    const offset = index * loopSeconds;
    let origin = performance.now() + 45;
    if (audio.enabled) {
      try {
        playing = audio.takes(radio ? [takes[0]] : takes, rate, offset);
      } catch {
        playing = null;
      }
    }
    if (!playing && radio) {
      landing();
      at(".sh-tip").textContent = tr("Não consegui iniciar o som.", "Couldn’t start audio.");
      return;
    }
    const time = () => {
      const wall = (performance.now() - origin) / 1000 + offset;
      if (playing) {
        const t = playing.time();
        if (wall - t < 0.5) return t;
        playing.cancel();
        playing = null;
      }
      return wall;
    };
    const paint = (text, code) => {
      if (lastState === code) return;
      msg.textContent = text;
      stage.dataset.beat = code;
      lastState = code;
    };
    function enter(i) {
      const r = program[i];
      index = i;
      lastIndex = i;
      lastBeat = -2;
      lastState = "";
      waitFor = 0;
      lastTick = -1;
      art.src = pieces[r.id].url;
      stage.style.setProperty("--rgb", pieces[r.id].tone);
      stage.dataset.record = String(i + 1);
      name.textContent = tr("Disco ", "Track ") + two(i);
      keyrow.innerHTML = notes(r.raw);
      done = grades.length > i;
      stats();
    }
    function result(grade, delta) {
      if (done || radio) return;
      done = true;
      const r = program[index];
      grades.push(grade);
      if (grade) {
        playing?.fix((index + 1) * loopSeconds - 0.035);
        const note = keyrow.children[r.slip];
        note.style.setProperty("--c", colors[r.word[r.slip]]);
        note.textContent = labels[r.word[r.slip]];
        celebrate(art, s);
      }

      const feedback =
        grade === 2
          ? tr("Perfeita!", "Perfect!")
          : grade === 1
            ? tr("Corrigiu!", "Fixed it!")
            : delta < 0
              ? tr("Cedo demais", "Too soon")
              : tr("Passou!", "Missed it!");
      paint(feedback, grade > 0 ? "win" : "lost");
      count.textContent = grade
        ? labels[r.raw[r.slip]] +
          " → " +
          labels[r.word[r.slip]] +
          " · " +
          (delta > 0 ? "+" : "") +
          String(Math.round(delta * 1000)) +
          " ms"
        : index === 8
          ? tr("Fim da apresentação", "That’s the show!")
          : tr("Outra chance no próximo disco.", "Another record, another chance.");
      stats();
    }
    function strike() {
      if (done || radio || phase !== "concert" || lastIndex < 0) return;
      const now = time(),
        delta = now - program[index].cue;
      const grade = judge(delta);
      if (grade === null) {
        waitFor = now + 0.22;
        return;
      }
      result(grade, delta);
    }
    const id = stageId;
    hitAction = strike;
    function tick() {
      if (cancelled || id !== stageId || phase !== "concert") return;
      const t = Math.max(offset, time()),
        i = Math.floor(t / loopSeconds);
      if (i > lastIndex && i >= index) {
        if (!radio) while (grades.length < Math.min(i, 9)) grades.push(0);
        if (i >= 9) return finish();
        enter(i);
      }
      const r = program[index],
        until = r.cue - t,
        b = (t - index * loopSeconds - pickup) / beat,
        k = Math.floor(b);
      const active = k < 0 || k >= 8 ? -1 : k % 4;
      if (!radio && !done && until < -windowSize) result(0, -until);
      if (lastBeat !== k) {
        lastBeat = k;
        for (let j = 0; j < 4; j++) {
          keyrow.children[j].classList.toggle("on", active === j);
          keyrow.children[j].classList.toggle("wanted", !radio && !done && r.slip === j && k >= 0);
        }
      }
      if (lastTick !== Math.floor(t)) {
        lastTick = Math.floor(t);
        watch.textContent = elapsed(t) + " / 0:39";
      }
      const closing = clamp(until / 1.86);
      if (!s.reduced) {
        ring.style.transform = "scale(" + (1 + closing * 0.71) + ")";
        ring.style.opacity = done ? 0 : radio ? 0.35 : 1;
        stage.querySelector(".sh-wave").style.transform = "scale(" + (1 + 0.06 * (1 - (b % 1)) ** 3) + ")";
      }
      if (radio) {
        paint(word(r.raw), "song");
        count.textContent = tr("Baixo", "Bass") + " · " + word(report.reading.rows).split("").join(" ");
      } else if (!done) {
        const hot = until <= windowSize;
        if (hot) paint(tr("Agora!", "Now!"), "now");
        else if (t < waitFor && until > 0.52) paint(tr("Espere…", "Wait…"), "wait");
        else if (until < 1.45) paint(tr("Prepare…", "Get ready…"), "soon");
        else paint(tr("Observe", "Watch"), "watch");
        const hint = hot
          ? tr("Toque uma vez", "Tap once")
          : until < 1.45
            ? tr("Faltam ", "Beats left · ") + Math.ceil(until / beat)
            : s.reduced
              ? tr("Toque em “Agora!”", "Tap on “Now!”")
              : tr("Toque quando os aros se alinharem", "Tap when the rings line up");
        if (hint !== count.textContent) count.textContent = hint;
      }
      frame = requestAnimationFrame(tick);
    }
    tick();
  }
  let hitAction;

  function calmRound() {
    if (index === 9) return finish();
    phase = "calm";
    mode = "calm";
    const r = program[index],
      answered = index < grades.length;
    const guide = answered
      ? grades[index]
        ? tr("É isso!", "That’s it!")
        : tr("Era a " + (r.slip + 1) + "ª.", "It was #" + (r.slip + 1) + ".")
      : tr("Qual mudou?", "Which changed?");
    main.innerHTML = `<section class="sh sh-calm" data-show="calm" data-record="${index + 1}">
      <div class="sh-visual" style="--rgb:${pieces[r.id].tone}" aria-hidden="true"><div class="sh-speaker"><div class="sh-wave"></div><div class="sh-track"><i></i>
      <img src="${pieces[r.id].url}" alt="" draggable="false"><span>${tr("Disco ", "Record ")}${two(index)}</span></div></div></div>
      <div class="sh-content">
      <div class="sh-stats"></div><div class="sh-resultline"></div>
      <h2 class="sh-msg" role="status">${guide}</h2>
      <p class="sh-slim">${answered ? word(r.raw) + " → " + word(r.word) : tr("Toque na diferença na segunda linha.", "Tap the difference in the second row.")}</p>
      <div class="sh-scale-pair">
       <div class="sh-keys" aria-label="${tr("Original", "Original")}">${notes(r.word)}</div>
       <div class="sh-keys sh-compare" aria-label="${tr("Disco", "Record")}">${notes(r.raw, true)}</div>
      </div>
      <div class="sh-hit">${answered ? btn("sh-next", (index === 8 ? tr("Ver placar", "See results") : tr("Próximo", "Next")) + icon("next"), "primary") : btn("sh-hear", icon("sound") + tr("Ouvir as duas", "Hear both"), "outline")}</div>
      <div class="sh-aux">${btn("sh-back", icon("close") + tr("Sair", "Exit"))}<b>${tr("Sem pressa", "Untimed")}</b></div>
     </div></section>`;
    stats();
    if (answered) {
      all(".sh-compare button").forEach((b, i) => {
        b.disabled = true;
        b.classList.toggle("wanted", i === r.slip);
      });
      at("[data-do=sh-next]").focus({ preventScroll: true });
    } else {
      at("[data-do=sh-hear]").disabled = !audio.available;
      at(".sh-compare button").focus({ preventScroll: true });
    }
  }
  function hear() {
    if (!s.listen()) return;
    audio.stop();
    clearTimeout(timer);
    const r = program[index],
      words = [...r.word, ...r.raw];
    words.forEach((v, j) => audio.sample(voice(v), rate, 0.75, (j + (j >= 4 ? 0.7 : 0)) * beat));
    const now = performance.now(),
      keys = all(".sh-keys .sh-note");
    function tick() {
      const pos = (performance.now() - now) / 1000 / beat,
        which = pos < 4 ? Math.floor(pos) : pos < 4.7 ? -1 : Math.floor(pos - 0.7);
      keys.forEach((k, j) => k.classList.toggle("on", j === which));
      if (pos < 8.8) timer = setTimeout(tick, 38);
    }
    tick();
  }
  function pause() {
    if (phase !== "concert" && phase !== "warming") return;
    release();
    phase = "paused";
    if (mode === "play") index = grades.length;
    if (index >= 9) return finish();
    main.innerHTML = `<section class="sh sh-home" data-show="paused">${albumArt()}
      <div class="sh-content"><div class="sh-kicker">${promo}</div>
      <h2>${tr("Pausa.", "Paused.")}</h2>
      <p>${tr("Retome do início do disco ", "Resume from the start of record ") + two(index) + "."}</p>
      <div class="sh-actions">${btn("sh-resume", icon("play") + tr("Continuar", "Resume"), "primary") + btn("sh-back", icon("close") + tr("Sair", "Exit"), "outline")}</div></div></section>`;
    at("[data-do=sh-resume]").focus({ preventScroll: true });
  }
  function finish(restored = false) {
    release();
    if (mode === "listen") return landing();
    phase = "final";
    index = 9;
    const { points, hits, perfect, best: combo } = recap(grades);
    const rival = against() ? recap(ghost) : null;
    const highlight = hits >= 8;
    if (!restored) {
      best = readBest();
      if (points > best)
        try {
          localStorage.setItem(scoreKey + mode, String(points));
        } catch {}
    }
    const verdict = rival
      ? points === rival.points
        ? tr("Empate!", "A tie!")
        : points > rival.points
          ? tr("Você venceu!", "You won!")
          : tr("Quase lá!", "Try again?")
      : hits === 9
        ? tr("Que show!", "Flawless!")
        : highlight
          ? tr("Mandou bem!", "Great show!")
          : tr("Mais uma?", "One more?");
    const line =
      mode === "play" ? tr(perfect + " no tempo exato", perfect + " perfect") : tr("Sem pressa", "Untimed");
    const highlighted = program.find((x) => x.accepted);
    main.innerHTML = `<section class="sh sh-home sh-final" data-show="final">
      ${albumArt()}<div class="sh-content">
      <div class="sh-kicker"><i></i>${promo} · ${verdict}</div>
      <h2>${hits}<em>/9</em></h2>
      <div class="sh-standings">${row(grades)}
        <div><b>${points} pts</b><span>${line}</span><span>${combo}× ${tr("seguidos", "combo")}</span></div>
        ${rival ? row(ghost) + `<small>${tr("Rival", "Rival")} · ${rival.points} pts</small>` : `<small>${points > best ? tr("Novo recorde!", "New best!") : previous()}</small>`}
      </div>
      <p>${tr("O disco " + two(highlighted.i) + " esconde o logo. Você ouviu " + word(highlighted.raw) + ". A correção leva a " + word(highlighted.word) + ".", "Record " + two(highlighted.i) + " hides the logo. You heard " + word(highlighted.raw) + ". It resolves to " + word(highlighted.word) + ".")}</p>
      <div class="sh-actions">${btn("sh-again", icon("redo") + tr("Repetir", "Replay"), "primary") + btn("sh-challenge", icon("share") + tr("Desafiar", "Challenge"), "outline")}</div>
      <div class="sh-aux">${btn("sh-save", icon("save") + tr("Salvar WAV", "Save WAV")) + btn("proof", icon("scan") + tr("Ver prova", "View proof")) + btn("echo", icon("game") + tr("Criar álbum", "Make album"))}</div>
      <div class="sh-tip" role="status"></div>
    </div></section>`;
    at("[data-do=sh-save]").disabled = warmed < 9;
    if (highlight && !restored) {
      endDance = reward(at(".sh-biti"), s);
      celebrate(at(".sh-biti"), s, true);
    }
    at("[data-do=sh-again]").focus({ preventScroll: true });
  }
  function challenge() {
    release();
    phase = "challenge";
    const { hits, points } = recap(grades);
    const slug = pass(played, grades, mode);
    const link = s.canLink ? location.origin + location.pathname + "#" + slug : "";
    const caption = mode === "play" ? tr("no ritmo", "on beat") : tr("sem cronômetro", "untimed");
    const title = tr(
      "Fiz " + hits + "/9 " + caption + " no show do Biti. Você bate meus " + points + " pontos?",
      "I got " + hits + "/9 " + caption + " at Biti Live. Can you beat " + points + " points?",
    );
    const message = title + (link ? "\n" + link : "");
    main.innerHTML = `<section class="sh sh-home sh-share" data-show="challenge">
     <div class="sh-frame"></div>
     <div class="sh-content">
       <div class="sh-kicker">${tr("Passe de duelo", "Duel pass")}</div>
       <h2>${tr("Sua <em>vez.</em>", "Your <em>turn.</em>")}</h2>
       <p>${title}</p>
       <div class="sh-actions">${
         btn("sh-card", icon("image") + tr("Salvar cartão", "Save card"), "primary") +
         (link
           ? btn("sh-copy", icon("share") + tr("Copiar link", "Copy link"), "outline")
           : btn("sh-pass", icon("code") + tr("Copiar passe", "Copy pass"), "outline"))
       }</div>
       <p class="sh-small">${link ? tr("O link leva o mesmo álbum e o seu placar, sem seu nome.", "The link carries your album and scores without your name.") : tr("O cartão guarda seu placar e os nove discos. Mande a imagem e peça para abri-la no Remix.", "Your card carries all nine records and your score. Send the image to a friend to open in Remix.")}</p>
       <div class="sh-aux">${btn("sh-close", icon("back") + tr("Placar", "Results")) + btn("sh-enter", icon("code") + tr("Abrir passe", "Enter pass"))}</div>
       <div class="sh-tip" role="status"></div>
     </div></section>`;
    const canvas = passCard(s, played, grades, mode, slug, title);
    at(".sh-frame").appendChild(canvas);
    at("[data-do=sh-card]").onclick = () => s.download("Double-Take-" + hits + "-9.png", canvas);
    const copy = at("[data-do=sh-copy]") || at("[data-do=sh-pass]");
    copy.onclick = async () => {
      const data = link ? message : slug;
      try {
        await navigator.clipboard.writeText(data);
        at(".sh-tip").textContent = tr("Copiado!", "Copied!");
      } catch {
        const slot = at(".sh-tip");
        if (!slot) return;
        const field = document.createElement("textarea");
        field.value = data;
        field.readOnly = true;
        field.setAttribute("aria-label", tr("Copie o convite", "Copy invite"));
        slot.replaceChildren(field);
        field.focus();
        field.select();
      }
    };
    copy.focus({ preventScroll: true });
  }
  function entry() {
    release();
    const back = phase === "challenge";
    phase = "enter";
    main.innerHTML = `<section class="sh sh-home" data-show="enter">${albumArt()}
      <div class="sh-content"><div class="sh-kicker">${tr("Duelo · 9 discos", "Duel · 9 records")}</div>
      <h2>${tr("Seu <em>passe.</em>", "Your <em>pass.</em>")}</h2>
      <p>${tr("Escolha o cartão de um amigo ou cole o código que começa com show-.", "Choose a friend’s card or paste a code starting with show-.")}</p>
      <label class="sh-import">${icon("image")}${tr("Escolher cartão", "Choose card")}<input type="file" accept="image/jpeg,image/png,image/webp" /></label>
      <input class="sh-code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="560" placeholder="show-…" aria-label="${tr("Passe do show", "Concert pass")}">
      <div class="sh-actions">${btn("sh-submit", icon("play") + tr("Abrir", "Open"), "primary") + btn(back ? "sh-challenge" : "sh-back", icon("close") + tr("Voltar", "Back"), "outline")}</div>
      <div class="sh-tip" role="status"></div>
      </div></section>`;
    const input = at(".sh-import input");
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const id = stageId;
      at(".sh-tip").textContent = tr("Lendo o passe…", "Reading pass…");
      try {
        const data = readGuest(report, await receive(file));
        if (cancelled || id !== stageId) return;
        if (!data) throw Error("pass");
        s.navigate("show", data);
      } catch {
        if (cancelled || id !== stageId) return;
        at(".sh-tip").textContent = tr(
          "Use o cartão inteiro ou cole o código.",
          "Use the whole card or paste the code.",
        );
        input.value = "";
      }
    };
    input.focus({ preventScroll: true });
  }
  function accept() {
    const slug = at(".sh-code")
      .value.toLowerCase()
      .match(/(?:^|[\s#])(show-[0-9a-z-]+)(?=$|[\s.!?,])/i)?.[1];
    const data = slug && unpass(report, slug);
    if (!data) {
      at(".sh-tip").textContent = tr(
        "Confira o passe completo, inclusive o final.",
        "Check your whole pass, including the end.",
      );
      return;
    }
    s.navigate("show", data);
  }
  function action(name) {
    if (name === "sh-back") return landing();
    if (name === "sh-pause") return pause();
    if (name === "sh-resume" && phase === "paused") return begin(mode, true);
    if (name === "sh-dig") return s.navigate("dig", { album });
    if (name === "sh-enter") return entry();
    if (name === "sh-submit" && phase === "enter") return accept();
    if (name === "sh-play") return begin("play");
    if (name === "sh-listen") return begin("listen");
    if (name === "sh-calm") return begin("calm");
    if (name === "sh-again") return begin(mode);
    if (name === "sh-close" && phase === "challenge") return finish(true);
    if (name === "sh-challenge" && grades.length === 9) return challenge();
    if (name === "sh-tap" && phase === "concert") return hitAction?.();
    if (name === "sh-save" && warmed === 9) {
      const pcm = mono(takes[0]);
      s.download("Voo-Duplo.wav", new Blob([waveFile(pcm, rate)], { type: "audio/wav" }));
      const toast = at(".sh-tip");
      if (toast)
        toast.textContent = tr(
          "Álbum original salvo, com as nove trocas.",
          "Original album saved, with all nine changes.",
        );
    }
    if (phase === "calm") {
      if (name === "sh-hear") return hear();
      if (name === "sh-next" && grades.length > index) {
        release();
        index++;
        return calmRound();
      }
      if (/^sh-pick[0-3]$/.test(name) && index === grades.length) {
        release();
        const choice = +name.at(-1),
          r = program[index];
        const win = r.slip === choice;
        grades.push(win ? 1 : 0);
        calmRound();
        const key = all(".sh-compare button")[r.slip];
        if (win) celebrate(key, s);
        if (audio.enabled) audio.sample(voice(r.word[r.slip]), rate);
      }
    }
  }
  function hidden() {
    if (document.hidden) {
      pause();
      audio.stop();
      clearTimeout(timer);
      all(".sh-keys .on").forEach((el) => el.classList.remove("on"));
    }
  }
  const snapshot = () => {
    const running = phase === "concert" || phase === "warming";
    return {
      album,
      mode,
      grades: [...grades],
      index: running && mode === "play" ? grades.length : index,
      phase: running ? "paused" : phase,
      ghost,
      ghostMode,
      best,
    };
  };
  document.addEventListener("visibilitychange", hidden);
  if (phase === "final") finish(true);
  else if (phase === "challenge") challenge();
  else if (phase === "calm") calmRound();
  else if (phase === "paused") {
    phase = "warming";
    pause();
  } else if (phase === "enter") entry();
  else landing();
  warming = setTimeout(warm, 35);
  return {
    action,
    snapshot,
    proof() {
      if (grades.length < 9) return null;
      const r = program.find((x) => x.accepted);
      return { word: r.raw, track: two(r.i) };
    },
    key(e) {
      if (e.target.closest("textarea,input")) {
        if (phase === "enter" && e.key === "Enter") {
          e.preventDefault();
          accept();
        }
        return;
      }
      if (phase === "concert" && e.code === "Space" && mode === "play" && !e.target.closest(".sh-aux")) {
        e.preventDefault();
        hitAction?.();
      } else if (phase === "calm" && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        action("sh-pick" + (+e.key - 1));
      } else if (phase === "concert" && /^p$/i.test(e.key)) {
        e.preventDefault();
        pause();
      }
    },
    suspend() {
      pause();
      audio.stop();
      clearTimeout(timer);
      all(".sh-keys .on").forEach((el) => el.classList.remove("on"));
    },
    soundChanged() {
      pause();
    },
    destroy() {
      cancelled = true;
      clearTimeout(warming);
      release();
      document.removeEventListener("visibilitychange", hidden);
    },
  };
}
