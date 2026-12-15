import { albumPCM } from "../src/flight.mjs";
import { reward } from "./biti.js";
import { labels } from "../src/code.mjs";
import { voice, rate, waveFile } from "../src/music.mjs";
import { playlist, grade, performance as shuffleSet } from "../src/records.mjs";
import { record, recordHTML, two, colors } from "./record.js";
import { celebrate } from "./celebrate.js";

const fresh = () => ({
  seed: crypto.getRandomValues(new Uint32Array(1))[0],
  tracks: [],
  stars: [],
  miss: 0,
  replays: 0,
});
const spell = (w) => w.map((n) => labels[n]).join("");
const total = (d) => d.stars.reduce((a, b) => a + b, 0);
export function restoreEcho(saved, report) {
  const blank = fresh();
  if (!saved || !Number.isInteger(saved.seed) || saved.seed < 0 || saved.seed > 0xffffffff) return blank;
  const { seed, tracks, stars, miss, replays } = saved;
  if (!Array.isArray(tracks) || !Array.isArray(stars) || tracks.length > 9 || tracks.length !== stars.length)
    return blank;
  if (![miss, replays].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e5)) return blank;
  const set = playlist(report, seed);
  try {
    for (const [i, w] of tracks.entries()) {
      const g = grade(report.deck.rounds, set[i], w);
      if (!g.passed || ![1, 2, 3].includes(stars[i]) || stars[i] > 3 - g.changed.length) return blank;
    }
  } catch {
    return blank;
  }
  return { seed, tracks, stars, miss, replays };
}

export function echo(main, s, backup) {
  const { tr, btn, icon, report, audio, live } = s;
  const storage = "double-take.echo.v1." + report.seed;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storage));
  } catch {}
  let d = restoreEcho(backup?.d ?? saved, report),
    set = playlist(report, d.seed);
  let phase = backup?.phase ?? (d.tracks.length === 9 ? "album" : "ready"),
    input = backup?.input ?? [];
  let level = backup?.level ?? Math.min(8, d.tracks.length),
    ghost = backup?.ghost ?? false;
  let endDance,
    frame = 0,
    disposed = false,
    lit = -1,
    lastResult = backup?.lastResult ?? null,
    pulseTimer;
  const pads = [0, 1, 2].map((n) => voice(n)),
    q = (sel) => main.querySelector(sel);
  const score = () => total(d);
  function persist() {
    try {
      localStorage.setItem(storage, JSON.stringify(d));
    } catch {}
  }
  const save = tr("Salvar álbum", "Save album");
  const setLabel = tr("Caça ao disco", "Record hunt");
  const replay = tr("Repetir", "Replay");
  const pad = (id) =>
    `<button type="button" data-do="pad${id}" aria-label="${tr("Nota", "Note")} ${labels[id]}" style="--pitch:${colors[id]}" class="mx-key ec-pad"><span>${id + 1}</span><strong>${labels[id]}</strong><i aria-hidden="true"></i></button>`;
  main.innerHTML = `<section class="mx-stage ec-stage">
  <div class="mx-deck">
    ${recordHTML("", false)}
    <div class="ec-shelf" role="img"></div>
  </div>
  <div class="mx-panel ec-panel">
    <div class="ec-score"><span><i class="pulse"></i> <span class="ec-round"></span></span><span class="ec-total"></span></div>
    <div class="ec-speech" role="status" aria-live="polite" aria-atomic="true">
      <h2></h2><p class="mx-caption"></p>
    </div>
    <div class="ec-notes"></div>
    <div class="ec-pads">${[0, 1, 2].map(pad).join("")}</div>
    <div class="ec-actions mx-actions"></div>
    <div class="ec-low"></div>
    <div class="mx-toast" role="status"></div>
  </div>
 </section>`;
  const disc = record(main, s);
  const keys = [...main.querySelectorAll(".ec-pad")],
    slots = q(".ec-notes"),
    stage = q(".ec-stage");
  const current = () => set[level];
  const album = () => shuffleSet(report, d.seed, d.tracks);
  const nav = () => btn("mix", icon("disc") + tr("Remix", "Remix"), "plain");
  const speech = (a, b) => {
    q(".ec-speech h2").innerHTML = a;
    q(".ec-speech p").innerHTML = b;
  };
  function mark(j = -1, n = null) {
    keys.forEach((k, index) => k.classList.toggle("mx-on", n === index));
    disc.light(j, n);
    disc.reveal(n === null ? "" : labels[n]);
    slots.querySelectorAll(".ec-beat").forEach((e, index) => e.classList.toggle("ec-lit", index === j));
    lit = j;
  }
  function clear() {
    cancelAnimationFrame(frame);
    clearTimeout(pulseTimer);
    mark();
    disc.tick(0);
    audio.stop();
  }
  function row() {
    const finish = phase === "album";
    const n = d.tracks.length;
    const shelf = q(".ec-shelf");
    shelf.setAttribute("aria-label", n + tr(" de 9 discos", " of 9 records"));
    shelf.innerHTML = set
      .map(
        ({ id }, i) =>
          `<span style="--color:${disc.pieces[id].tone}" class="${i < n ? "ec-got" : i === level ? "ec-current" : ""}" aria-hidden="true">${i < n ? `<img src="${disc.pieces[id].url}" alt="">` : ""}</span>`,
      )
      .join("");
    const label = live && level === 0 ? tr("Jev · original", "Jev · original") : tr("Eco", "Echo");
    q(".ec-round").textContent = finish
      ? tr("Eco · Seu álbum", "Echo · Your album")
      : label + " · " + two(level) + " / 09";
    q(".ec-total").textContent = "★ " + score() + " / 27";
  }
  function progress() {
    const show = phase === "success" || phase === "retry";
    const word = current().word;
    let filled = phase === "answer" || show ? input : [];
    if (phase === "album") {
      slots.innerHTML = `<div class="ec-level">${d.stars.map((v, i) => `<span style="--color:${disc.pieces[set[i].id].tone}">${Array(v).fill("★").join("<br>")}</span>`).join("")}</div>`;
      return;
    }
    slots.innerHTML = word
      .map((v, i) => {
        const k = filled[i],
          diff = show && v !== k;
        return `<span class="ec-beat ${diff ? "ec-diff" : ""}" style="--pitch:${colors[k] || "#8d8497"}">
       ${k === undefined ? "·" : diff ? `<s>${labels[k]}</s> <strong>${labels[v]}</strong>` : labels[k]}</span>`;
      })
      .join("");
  }
  function draw(focus = false) {
    const before = main.contains(document.activeElement) ? document.activeElement : null;
    const target = current();
    const isReady = phase === "ready" || phase === "pause",
      finish = phase === "album";
    const first = level === 0 && !d.tracks.length && !d.miss;
    stage.dataset.phase = phase;
    endDance?.();
    q(".ec-mascot")?.remove();
    if (finish) {
      q(".mx-art").insertAdjacentHTML(
        "beforeend",
        `<button data-do="mix" class="ec-mascot"><img alt="" src="${s.packet.coach}"><span>${icon("disc")} Remix ${icon("next")}</span></button>`,
      );
      endDance = reward(q(".ec-mascot img"), s);
    }
    row();
    progress();
    disc.setGem(finish ? report.result.id : phase === "retry" ? lastResult.id : target.id);
    disc.draw(phase === "success" || phase === "retry" ? input : []);
    disc.light();
    keys.forEach((b) => {
      b.disabled = !["ready", "answer"].includes(phase);
    });
    let actions = "",
      low = "";
    const go = (action, title, kind = "primary", sym = "play") =>
      btn("ec-" + action, (sym ? icon(sym) : "") + title, kind);
    if (isReady) {
      speech(
        phase === "pause"
          ? tr("Pausa.", "Paused.")
          : first
            ? tr("Jogue o <em>Eco.</em>", "Play <em>Echo.</em>")
            : tr("De volta ao <em>palco.</em>", "Back on <em>stage.</em>"),
        first
          ? tr(
              "Veja quatro notas. Repita com A, B e C. Um erro tem conserto. Colecione os nove discos.",
              "Watch four notes. Repeat with A, B, C. One miss gets fixed. Collect all nine records.",
            )
          : tr(
              "Seu progresso está aqui. Repita as quatro notas e complete o álbum.",
              "Your progress is here. Repeat four notes to finish the album.",
            ),
      );
      actions =
        go("start", tr("Com som", "Sound on"), "primary", "sound") +
        go("silent", tr("Só luzes", "Lights only"), "outline", "eye");
      low = nav() + btn("dig", icon("scan") + setLabel);
    } else if (phase === "watch") {
      speech(
        ghost
          ? tr("De <em>ouvido.</em>", "By <em>ear.</em>")
          : tr("Preste <em>atenção.</em>", "Watch <em>closely.</em>"),
        tr("Espere as quatro notas. Depois é a sua vez.", "Let four notes play. Then it’s your turn."),
      );
      actions = go("pause", tr("Pausar", "Pause"), "outline", "pause");
      low = nav();
    } else if (phase === "answer") {
      speech(
        tr("Sua <em>vez.</em>", "Your <em>turn.</em>"),
        tr("Toque as quatro notas na ordem. Sem pressa.", "Tap the four notes in order. Take your time."),
      );
      actions =
        go("replay", replay, "outline", "redo") + go("undo", tr("Desfazer", "Undo"), "outline", "undo");
      low = nav() + btn("ec-pause", icon("pause") + tr("Pausar", "Pause"));
    } else if (phase === "success") {
      const changed = lastResult.changed.length,
        stars = d.stars[level];
      const headlines = tr(["No tom!", "Perfeito!", "Que ritmo!"], ["In tune!", "Perfect!", "On a roll!"]);
      speech(
        changed ? tr("Nota <em>salva!</em>", "Note <em>rescued!</em>") : `<em>${headlines[level % 3]}</em>`,
        `<span class="ec-stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span> ` +
          (changed
            ? tr(
                `Corrigimos a nota ${lastResult.changed[0] + 1}. O disco é seu.`,
                `Fixed beat ${lastResult.changed[0] + 1}. This record is yours.`,
              )
            : level === 0 && live
              ? tr("Você tocou as quatro escolhas do Jev!", "You just played Jev’s four picks!")
              : level === 8
                ? tr("Álbum completo. Seu som virou um enigma!", "Full set. Your music is now a puzzle!")
                : tr(
                    `Disco ${level + 1} de 9. ${[2, 5].includes(level) ? "Agora mais rápido!" : "Guarde o ritmo."}`,
                    `Record ${level + 1} of 9. ${[2, 5].includes(level) ? "Faster now!" : "Keep it going."}`,
                  )),
      );
      actions = go(
        "next",
        level === 8 ? tr("Abrir álbum", "Open album") : tr("Próximo disco", "Next record"),
        "primary",
        "next",
      );
      low =
        nav() +
        (audio.available ? btn("ec-audition", icon("sound") + tr("Ouvir jogada", "Hear my take")) : "");
    } else if (phase === "retry") {
      speech(
        tr("Quase <em>lá.</em>", "So <em>close.</em>"),
        tr(
          "Essa sequência levou a outro símbolo. Veja as trocas e tente de novo.",
          "That phrase led to a different symbol. Check the changes and try again.",
        ),
      );
      actions =
        go("again", tr("Tentar de novo", "Try again"), "primary", "redo") +
        go("practice", tr("Mais lento", "Slower"), "outline", "play");
      low = nav();
    } else if (finish) {
      const perfect = d.stars.filter((n) => n === 3).length;
      speech(
        tr("Seu <em>álbum.</em>", "Your <em>album.</em>"),
        tr(
          `${perfect} de 9 de primeira. Escondemos o logo entre suas gravações. Envie o WAV para um amigo abrir no Remix.`,
          `${perfect} of 9 first try. We hid the logo in your recordings. Send a friend the WAV to open in Remix.`,
        ),
      );
      actions = go("album", save, "primary", "save") + go("hunt", setLabel, "outline", "scan");
      low =
        btn("ec-share", icon("share") + tr("Desafiar", "Share")) +
        btn("ec-restart", icon("redo") + tr("Jogar de novo", "Play again"));
      if (audio.available) low += btn("ec-ear", icon("sound") + tr("De ouvido", "By ear"));
    }
    q(".ec-actions").innerHTML = actions;
    q(".ec-low").innerHTML = low;
    if (phase === "answer") q("[data-do=ec-undo]").disabled = !input.length;
    if (!audio.available && isReady) q("[data-do=ec-start]").disabled = true;
    if (focus && (!before?.isConnected || before.disabled)) {
      const el = phase === "answer" ? keys[0] : q(".ec-actions button");
      el?.focus({ preventScroll: true });
    }
  }
  function pause() {
    if (phase === "watch" || phase === "answer") {
      if (phase === "answer") {
        d.replays++;
        persist();
      }
      clear();
      phase = "pause";
      input = [];
      draw();
    } else clear();
  }
  function watch(practice = false) {
    clear();
    input = [];
    phase = "watch";
    q(".mx-toast").textContent = "";
    if (!audio.enabled) ghost = false;
    draw();
    const time = practice ? 0.81 : [0.64, 0.5, 0.385][Math.floor(level / 3)];
    const offset = 0.38;
    const word = current().word;
    let clock = null;
    if (audio.enabled)
      word.forEach((v, i) => {
        const a = audio.sample(pads[v], rate, 0.96, offset + i * time);
        if (i === 0) {
          clock = a;
          if (ghost && !a) ghost = false;
        }
      });
    const start = performance.now();
    function step(now) {
      if (disposed || phase !== "watch") return;
      const elapsed = (now - start) / 1000;
      let t = clock ? clock.time() : elapsed - offset;
      // A suspended audio device must never strand the player on beat one.
      if (clock && elapsed - offset - t > 0.28) {
        ghost = false;
        clock = null;
        if (audio.enabled) s.mute();
        watch(practice);
        q(".mx-toast").textContent = tr(
          "Sem saída de som. Siga as luzes.",
          "Audio unavailable. Follow the lights.",
        );
        return;
      }
      const pos = t / time;
      const at = Math.floor(pos);
      if (pos >= 4) {
        q(".mx-toast").textContent = "";
        mark();
        disc.tick(0);
        phase = "answer";
        draw(true);
        return;
      }
      const beat = pos >= 0 && pos - at < 0.73 ? at : -1;
      if (beat !== lit) mark(beat, beat >= 0 && !ghost ? word[beat] : null);
      if (!s.reduced) disc.tick(Math.max(0, pos / 4));
      frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }
  function hit(n) {
    if (phase === "ready") {
      if (audio.enabled) audio.sample(pads[n], rate);
      q(".mx-toast").textContent = tr(
        "Escolha Com som ou Só luzes para começar.",
        "Choose Sound on or Lights only to start.",
      );
      mark(n, n);
      clearTimeout(pulseTimer);
      pulseTimer = setTimeout(() => mark(), 250);
      return;
    }
    if (phase !== "answer") return;
    clearTimeout(pulseTimer);
    if (audio.enabled) audio.sample(pads[n], rate, 0.83);
    input.push(n);
    if (input.length < 4) {
      progress();
      mark(input.length - 1, n);
      pulseTimer = setTimeout(() => mark(), 185);
      q("[data-do=ec-undo]").disabled = false;
      return;
    }
    mark();
    lastResult = grade(report.deck.rounds, current(), input);
    if (lastResult.passed) {
      d.tracks.push([...input]);
      d.stars.push(d.miss ? 1 : lastResult.changed.length || d.replays ? 2 : 3);
      d.miss = 0;
      d.replays = 0;
      phase = "success";
      audio.play("hit");
    } else {
      phase = "retry";
      d.miss++;
    }
    persist();
    draw(true);
    if (lastResult.passed) celebrate(disc.root, s, level === 8 || level % 3 === 2);
  }
  function action(id) {
    if (/^pad[0-2]$/.test(id)) return hit(+id.at(-1));
    if (!id.startsWith("ec-")) return;
    const type = id.slice(3);
    if (["start", "silent"].includes(type) && (phase === "ready" || phase === "pause")) {
      if (type === "silent") {
        if (audio.enabled) s.mute();
        ghost = false;
      } else if (!s.listen()) ghost = false;
      watch();
    } else if (type === "pause") {
      pause();
    } else if (type === "replay" && phase === "answer") {
      d.replays++;
      persist();
      watch();
    } else if (type === "undo" && phase === "answer") {
      input.pop();
      mark();
      progress();
      q("[data-do=ec-undo]").disabled = !input.length;
    } else if (type === "next" && phase === "success") {
      if (level === 8) {
        clear();
        phase = "album";
        draw(true);
        celebrate(q(".ec-mascot"), s, true);
      } else {
        level++;
        watch();
      }
    } else if (type === "audition" && phase === "success") {
      if (!s.listen()) return;
      audio.stop();
      input.forEach((n, i) => audio.sample(pads[n], rate, 0.84, i * 0.45));
    } else if (["again", "practice"].includes(type) && phase === "retry") watch(type === "practice");
    else if (phase === "album") {
      if (type === "album") {
        s.download(
          "double-take-album.wav",
          new Blob([waveFile(albumPCM(album(), report.seed, report.result.word))], { type: "audio/wav" }),
        );
        q(".mx-toast").textContent = tr(
          "Para jogar, escolha Abrir GIF, WAV… no Remix.",
          "To play, choose Open GIF, WAV… in Remix.",
        );
      } else if (type === "hunt") {
        s.navigate("dig", { album: album() });
      } else if (type === "share") s.modal("sleeve", album());
      else if (type === "restart" || type === "ear") {
        d = fresh();
        persist();
        level = 0;
        input = [];
        lastResult = null;
        set = playlist(report, d.seed);
        q(".mx-toast").textContent = "";
        ghost = type === "ear" && s.listen();
        watch();
      }
    }
  }

  const hide = () => {
    if (document.hidden) pause();
  };
  document.addEventListener("visibilitychange", hide);
  draw();
  return {
    action,
    key(e) {
      if (e.target.closest("input")) return;
      const k = e.key.toLowerCase();
      if (/^[abc123]$/.test(k)) {
        e.preventDefault();
        hit("abc123".indexOf(k) % 3);
      }
      if (k === "backspace") {
        e.preventDefault();
        action("ec-undo");
      }
      if (k === "r" && phase === "answer") action("ec-replay");
      if ((k === "enter" || k === " ") && !e.target.closest("button")) {
        e.preventDefault();
        q(".ec-actions button:enabled")?.click();
      }
    },
    soundChanged(on) {
      if (!on && ghost) {
        ghost = false;
        pause();
      }
    },
    suspend() {
      if (phase === "watch") pause();
      else audio.stop();
    },
    snapshot() {
      return { d, phase: phase === "watch" ? "pause" : phase, input, level, lastResult, ghost };
    },
    destroy() {
      endDance?.();
      disposed = true;
      clear();
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
