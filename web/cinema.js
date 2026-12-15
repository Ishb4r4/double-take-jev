// A playable movie. The hosted editor uses the samples decoded from the
// MP4 itself. Offline or unavailable movie audio gets an explicitly
// labelled local master. A muted poster can never supply the master.
import { beat, pickup, rate, loopSeconds, waveFile } from "../src/music.mjs";
import { includedMovie } from "./portable.js";
import { recordedFilm } from "../src/film.mjs";
import { bits, replayPhrases } from "../src/duet.mjs";
import { suiteStart } from "../src/suite.mjs";
import { mosaicPCM, muteBeats, hearMosaic } from "../src/mosaic.mjs";
import { labels } from "../src/code.mjs";
import { colors } from "./record.js";
import { receive } from "./receive.js";
import { bridge } from "./bridge.js";
import { playhead, statusFor } from "./playhead.js";
import { filmVote } from "./film-vote.js";
import { theater } from "./theater.js";
import { mapPhoto, coordinates, paintCrop } from "./lens.js";
import { celebrate } from "./celebrate.js";

const span = Math.round(loopSeconds * rate);
const positions = [0, 1, 2, 3];
const count = (mask) => positions.filter((i) => mask & (1 << i)).length;
const spell = (w) => w.map((n) => labels[n] ?? "–").join("");
function peaks(canvas, master, slot) {
  const g = canvas.getContext("2d");
  const n = 27;
  const size = Math.round((rate * beat) / n);
  const off = Math.round(rate * (pickup + beat * slot));
  g.fillStyle = "white";
  for (let i = 0; i < n; i++) {
    let high = 0;
    for (let k = 0; k < size; k++) high = Math.max(high, Math.abs(master[off + size * i + k]));
    const h = Math.max(4, Math.min(54, 86 * high));
    g.beginPath();
    g.roundRect(1 + i * 6, 28 - h / 2, 4, h, 3);
    g.fill();
  }
}

function subtitles(tr) {
  return [
    tr(
      "Sinos. Quatro escolhas do Jev viram notas. A, A, B, A.",
      "Chimes. Jev’s four row picks become notes. A, A, B, A.",
    ),
    tr(
      "Segundo e quarto tempos em silêncio. A, pausa, B, pausa.",
      "Beats two and four go silent. A, rest, B, rest.",
    ),
    tr("Troquei a primeira nota. B, pausa, B, pausa.", "I change the first note. B, rest, B, rest."),
    tr(
      "A banda volta. Só uma nota guia. Qual é o logo?",
      "The band returns. One lead note. Which is the logo?",
    ),
  ];
}
function captions(tr) {
  const text = subtitles(tr);
  const stamp = (i) => "00:00:" + (i * loopSeconds).toFixed(3).padStart(6, "0");
  return (
    "WEBVTT\n\n" + text.map((line, i) => stamp(i) + " --> " + stamp(i + 1) + "\n" + line + "\n").join("\n")
  );
}

export function cinema(main, s, state = {}) {
  const { tr, btn, icon, packet, audio, report } = s;
  const original = recordedFilm(report);
  const live = original && !!packet.cinema;
  const q = (sel) => main.querySelector(sel);
  const button = (id) => q('[data-do="film-' + id + '"]');
  const words = report.result.word;
  const lang = tr("pt", "en");
  const controller = new AbortController();
  const objects = [];
  const keep = (blob) => {
    const url = URL.createObjectURL(blob);
    objects.push(url);
    return url;
  };
  let takes;
  let reader = bridge(s.photo),
    master = null,
    cut = null,
    wav = null,
    version = 0,
    closed = false,
    origin = "local",
    media = null;
  let mask = state.mask ?? 0,
    view = null,
    selected = state.final ?? bits(replayPhrases(words).at(-1)),
    playing = false,
    raf,
    last = -1;
  const line = (n, title) =>
    btn(
      "film-pad" + n,
      `<span>0${n + 1}</span><strong>${labels[words[n]]}</strong><canvas width="162" height="56" aria-hidden="true"></canvas><em>${tr("Cortar", "Mute")}</em>`,
      "fm-key",
      title,
    );
  main.innerHTML = `<section class="fm" aria-label="${tr("Estúdio de cortes", "Beat editor")}">
    <div class="fm-display">
      <div class="fm-screen">
       <video playsinline preload="metadata" controls aria-label="${tr("Double Take, filme de quatro cenas", "Double Take, four-part film")}" hidden></video>
       <div class="fm-poster"><img src="${packet.coach}" alt="Biti" draggable="false"><span>${live ? tr("Abrindo o filme…", "Opening the film…") : tr("Faixa local", "Local track")}</span></div>
       <div class="fm-still" hidden><div></div></div>
      </div>
      <div class="fm-timeline" hidden>${[tr("Original", "Master"), tr("Corte", "Mute"), tr("Troca", "Swap"), tr("Vote", "Vote")].map((v, i) => btn("film-see" + i, `<b>0${i + 1}</b>${v}`, "fm-seek")).join("")}</div>
    </div>
    <div class="fm-board">
      <div class="eyebrow"><i class="pulse"></i><span class="fm-source">${live ? tr("Lendo o MP4", "Reading MP4") : tr("Ensaio local", "Local take")}</span></div>
      <h2>${tr("Corte <em>o som.</em>", "Cut <em>the sound.</em>")}</h2>
      <p class="fm-lede">${tr("Escolha dois tempos. Até a bateria vai sumir. O leitor ainda acha o logo?", "Mute two beats, drums and all. Can the reader still find the logo?")}</p>
      <div class="fm-pads" role="group" aria-label="${tr("Tempos para silenciar", "Beats to mute")}">${positions.map((i) => line(i, tr("Tempo ", "Beat ") + (i + 1))).join("")}</div>
      <div class="fm-result" role="status"></div>
      <div class="fm-controls">
        ${btn("film-play", icon("play") + tr("Ouvir corte", "Play edit"), "primary")}
        ${btn("film-save", icon("save") + "WAV", "outline")}
        ${btn("film-reset", icon("redo"), "outline", tr("Restaurar a música", "Restore the track"))}
      </div>
      <div class="fm-bottom">
        ${btn("film-vote", tr("Cena final", "Play finale") + icon("next"))}
        <button type="button" hidden data-do="film-solo" class="fm-solo">${icon("disc")}${tr("Trocar solista", "Swap soloist")}</button>
        ${btn("film-info", icon("info") + tr("Regras", "Rules"))}
      </div>
    </div>
  </section>`;
  const video = q("video"),
    display = q(".fm-display"),
    result = q(".fm-result"),
    cover = q(".fm-still");
  const pads = positions.map((i) => button("pad" + i));
  const source = q(".fm-source");
  pads.forEach((el, i) => {
    el.setAttribute("aria-keyshortcuts", String(i + 1));
    el.style.setProperty("--tone", colors[words[i]]);
  });
  const play = button("play");
  play.disabled = button("save").disabled = button("reset").disabled = true;
  const vote = button("vote");
  vote.disabled = false;
  const notify = statusFor(tr, source);
  function end() {
    if (!playing) return;
    notify("stopped");
    playing = false;
    audio.stop();
    cancelAnimationFrame(raf);
    play.innerHTML = icon("play") + tr("Ouvir corte", "Play edit");
    play.setAttribute("aria-pressed", "false");
    pads.forEach((el) => el.classList.remove("live"));
  }
  function listen() {
    if (!master) return;
    showEdit();
    if (playing) return end();
    video.pause();
    if (!audio.enabled && audio.available) s.listen();
    let sound;
    try {
      if (audio.enabled) sound = audio.sample(cut, rate, 0.83);
    } catch {
      s.mute();
    }
    playing = true;
    play.innerHTML = icon("pause") + tr("Parar", "Stop");
    play.setAttribute("aria-pressed", "true");
    last = -1;
    const time = playhead(s, sound, 0, notify);
    function tick() {
      if (!playing || closed) return;
      const t = time();
      if (t >= loopSeconds) return end();
      const n = Math.floor((t - pickup) / beat);
      if (n !== last) {
        pads.forEach((el, i) => el.classList.toggle("live", n >= 0 && n < 8 && n % 4 === i));
        last = n;
      }
      raf = requestAnimationFrame(tick);
    }
    tick();
  }
  const stop = () => {
    end();
    video.pause();
  };
  const summary = (html) => {
    result.innerHTML = html;
  };
  const showMovie = () => {
    cover.hidden = true;
    display.classList.remove("fm-photo");
  };
  const propose = (v) => {
    const spot = v.suggested;
    if (!spot) throw Error("Expected one crop");
    view = v;
    summary(
      `<span>${icon("scan")}${spell(v.word)} · ${coordinates(spot)}</span>` +
        btn("film-verify", tr("Conferir pixels", "Check pixels") + icon("next")),
    );
    const place = cover.firstElementChild;
    place.removeAttribute("style");
    place.className = "sg-map";
    mapPhoto(place, s.photo, spot, tr);
    cover.hidden = false;
    display.classList.add("fm-photo");
    cover.dataset.check = "";
  };
  // Don't leave a paused movie over a new edit. The last scene's
  // three options assume that the backing still exists. Here it does not.
  function editing(n) {
    const useGrid = n === 3 && original && s.photo.complete && s.photo.naturalWidth > 0;
    const notes = words.map((v, i) => (mask & (1 << i) ? null : v));
    const title =
      n === 4
        ? tr("Todo o compasso em silêncio", "All beats muted")
        : n === 3
          ? tr("Sem os sinos", "Too few chimes")
          : tr("Seu corte", "Your edit");
    const note =
      n === 4
        ? tr("Restaure dois tempos.", "Restore two beats.")
        : useGrid
          ? tr("9 símbolos possíveis", "9 possible symbols")
          : n === 3
            ? tr("Restaure mais um tempo.", "Restore another beat.")
            : n === 1
              ? tr("Corte mais um tempo.", "Mute one more beat.")
              : tr("Lendo o WAV…", "Reading WAV…");
    const place = cover.firstElementChild;
    place.removeAttribute("role");
    place.removeAttribute("aria-label");
    place.className = "fm-edit";
    place.innerHTML = `<span>${title}</span>
       ${
         useGrid
           ? '<div class="fm-nine" aria-hidden="true">' +
             report.candidates.map(() => "<canvas></canvas>").join("") +
             "</div>"
           : '<div class="fm-peaks" aria-hidden="true">' +
             notes.map((n) => '<canvas width="162" height="56"></canvas>').join("") +
             "</div>"
       }
       <div class="fm-edit-notes">${notes.map((n) => `<i style="color:${colors[n] ?? "#9c899e"}">${labels[n] ?? "–"}</i>`).join("")}</div>
       <strong>${note}</strong>`;
    if (useGrid)
      place
        .querySelectorAll("canvas")
        .forEach((canvas, i) => paintCrop(canvas, s.photo, report.candidates[i]));
    else place.querySelectorAll("canvas").forEach((canvas, i) => peaks(canvas, cut, i));
    cover.hidden = false;
    cover.dataset.check = "";
    display.classList.remove("fm-photo");
  }
  const showEdit = () => {
    if (!mask) return showMovie();
    cover.hidden = false;
    display.classList.toggle("fm-photo", !!view);
  };
  const finale = () => s.navigate("cut", { cuts: selected, via: origin === "film" ? "film" : null });
  const room = theater(main, s, {
    lines: subtitles(tr),
    take: (i) => takes?.[i],
    finale,
    restore: showEdit,
    prepare() {
      end();
      showMovie();
    },
  });
  const ballot = filmVote(main, s, () => room.exit(false));
  function sync() {
    const current = ++version;
    end();
    view = null;
    const erased = count(mask);
    q(".fm").dataset.count = erased;
    pads.forEach((el, i) => {
      const silent = !!(mask & (1 << i)),
        op = silent ? tr("Voltar", "Restore") : tr("Cortar", "Mute");
      el.setAttribute("aria-pressed", String(silent));
      el.setAttribute("aria-label", tr("Tempo ", "Beat ") + (i + 1) + ", " + labels[words[i]] + ", " + op);
      el.title = op;
      el.disabled = false;
      el.querySelector("em").textContent = op;
    });
    button("reset").disabled = !mask;
    // The mask is an editing choice, never a source of samples. Accept it
    // during transfer, but wait for validated audio before editing or reading.
    if (!master) {
      const plan = words.map((n, i) => (mask & (1 << i) ? null : n));
      const prompt = erased
        ? tr("Vou aplicar os cortes ao receber o áudio.", "Cuts queued until the audio arrives.")
        : tr("Marque os cortes enquanto o filme carrega.", "Mark your cuts while the film loads.");
      summary(`<span>${spell(plan)}</span>` + prompt);
      return;
    }
    cut = muteBeats(master, rate, mask);
    wav = waveFile(cut);
    play.disabled = button("save").disabled = false;
    showMovie();
    if (!erased) {
      summary(
        tr(
          "Cada tecla corta o mesmo tempo nas duas repetições.",
          "Each key mutes the same beat in both repeats.",
        ),
      );
      return;
    }
    editing(erased);
    if (erased === 1) {
      summary(tr("Primeiro corte feito. Escolha outro tempo.", "First cut made. Now choose one more beat."));
      return;
    }
    summary(tr("O leitor independente está ouvindo…", "The independent reader is listening…"));
    reader
      .read(wav)
      .then((v) => {
        if (!v || current !== version || closed) return;
        if (
          !v.hard ||
          erased !== 2 ||
          v.seed !== report.seed ||
          v.word.some((n, i) => n !== (mask & (1 << i) ? null : words[i]))
        )
          throw Error("Inconsistent read");
        propose(v);
      })
      .catch((e) => {
        if (current !== version || closed) return;
        if (e.message === "Too few intact beats" && erased >= 3) {
          if (erased === 3 && original && !cover.querySelector(".fm-nine")) editing(erased);
          summary(
            erased === 3
              ? original
                ? `<span>${tr("A banda faz diferença.", "The backing matters.")}</span>` +
                  btn("film-twins", tr("Ver prova", "See why") + icon("next"))
                : tr("Só um tempo. Restaure mais um.", "One beat. Bring back one more.")
              : tr("Não sobrou nenhum tempo. Restaure dois.", "No beats remain. Bring back two."),
          );
        } else {
          summary(
            tr("Não consegui verificar o corte.", "I couldn’t verify that edit.") +
              btn("film-retry", tr("Tentar de novo", "Retry")),
          );
        }
      });
  }
  async function verify() {
    const local = view,
      el = button("verify");
    video.pause();
    cover.hidden = false;
    display.classList.add("fm-photo");
    if (!local || !el || el.disabled) return;
    el.disabled = true;
    try {
      const ok = await local.verify();
      if (closed || local !== view || ok === null) return;
      cover.dataset.check = ok ? "yes" : "no";
      const tag =
        icon(ok ? "check" : "close") +
        tr(ok ? "Confirmado" : "Recusado", ok ? "Confirmed" : "Rejected") +
        " " +
        coordinates(local.suggested);
      summary(
        `<span>${tag}</span>` + btn("film-third", tr("Cortar o terceiro", "Mute a third") + icon("next")),
      );
      if (ok) celebrate(cover.querySelector(".sg-lens"), s);
      button("third").focus({ preventScroll: true });
    } catch {
      if (!closed && local === view)
        summary(tr("Faltou a referência.", "Reference missing.") + btn("film-retry", tr("Repetir", "Retry")));
    }
  }
  function turn(maskButton) {
    stop();
    mask ^= 1 << maskButton;
    sync();
    if (master && count(mask) === 2 && audio.enabled) listen();
  }
  function ready(pcm, kind) {
    if (closed) return;
    origin = kind;
    const check = hearMosaic(pcm, rate);
    if (check.seed !== report.seed || spell(check.word) !== spell(words)) throw Error("Different take");
    master = pcm;
    button("solo").hidden = origin !== "film";
    pads.forEach((el, i) => peaks(el.querySelector("canvas"), pcm, i));
    vote.disabled = false;
    source.textContent =
      origin === "film"
        ? tr("Áudio do filme · 17 s", "Film audio · 17 s")
        : tr("WAV recriado no aparelho", "Locally recreated WAV");
    sync();
  }
  function local() {
    if (closed) return;
    s.ensurePhoto();
    q(".fm-poster span").textContent = tr("Faixa local · sem vídeo", "Local track · no video");
    ready(mosaicPCM(words, report.seed), "local");
  }
  async function load() {
    if (!live) return local();
    const timeout = setTimeout(() => controller.abort(), 18000);
    try {
      if (packet.archive) {
        media = includedMovie(lang);
        if (!media) throw Error("Film unavailable");
      } else {
        const response = await fetch("assets/duet-" + lang + ".mp4", { signal: controller.signal });
        if (!response.ok) throw Error("Film unavailable");
        media = await response.blob();
      }
      if (closed) return;
      s.ensurePhoto();
      if (media.size > 20 * 1024 ** 2) throw Error("Invalid file");
      video.defaultMuted = video.muted = !audio.enabled;
      const track = document.createElement("track");
      track.kind = "captions";
      track.label = tr("Português", "English");
      track.srclang = lang;
      track.src = keep(new Blob([captions(tr)], { type: "text/vtt" }));
      video.append(track);
      // Metadata may arrive without a decoded first frame in low-power
      // modes. Keep the native play affordance in layout in either case.
      video.onloadedmetadata = () => {
        if (closed) return;
        q(".fm-poster").hidden = true;
        q(".fm-timeline").hidden = false;
        button("see0").setAttribute("aria-pressed", "true");
        // Keep metadata preload until the MP4 header has been parsed.
        // Eager play can make WebKit/GStreamer misread larger blob URLs.
        if (!s.reduced && !mask && !playing && !document.hidden) video.play().catch(() => {});
      };
      video.onerror = () => {
        if (closed) return;
        room.exit(false);
        video.hidden = true;
        q(".fm-timeline").hidden = true;
        q(".fm-poster").hidden = false;
        q(".fm-poster span").textContent = tr("Sem imagem neste navegador", "Video unavailable here");
      };
      video.onplay = () => {
        end();
        showMovie();
      };
      video.ontimeupdate = () => {
        const at = Math.min(3, Math.floor(video.currentTime / loopSeconds));
        positions.forEach((i) => button("see" + i).setAttribute("aria-pressed", String(i === at)));
        if (video.ended) vote.classList.add("fm-prompt");
      };
      video.hidden = false;
      video.src = keep(media);
      const file = await receive(media, { cuts: true });
      if (closed) return;
      if (file.printed || file.pictureOnly || !file.suite?.[0]?.hard || file.hz !== rate) return local();
      const start = suiteStart(file.pcm, file.hz);
      const last = file.suite.at(-1);
      if (
        last.seed !== report.seed ||
        last.word.filter((v) => v !== null).length !== 1 ||
        last.word.some((v, i) => v !== null && v !== words[i])
      )
        throw Error("Unexpected finale");
      selected = bits(last.word);
      ballot.bind(last);
      const parts = positions.map((i) => file.pcm.slice(start + i * span, start + (i + 1) * span));
      ready(parts[0], "film");
      takes = parts;
      room.update();
    } catch {
      local();
    } finally {
      clearTimeout(timeout);
    }
  }
  function hide() {
    if (document.hidden) {
      stop();
      room.stopSample();
    }
  }
  document.addEventListener("visibilitychange", hide);
  if (live) sync();
  load();
  function action(id) {
    if (room.action(id)) return;
    if (/^film-pad[0-3]$/.test(id)) turn(+id.at(-1));
    if (/^film-see[0-3]$/.test(id)) {
      end();
      showMovie();
      video.currentTime = +id.at(-1) * loopSeconds;
      video.play().catch(() => {});
    }
    if (id === "film-verify") verify();
    if (id === "film-retry") {
      reader.close();
      s.reloadPhoto();
      reader = bridge(s.photo);
      sync();
    }
    if (id === "film-play") listen();
    if (id === "film-save" && wav)
      s.download("double-take-hard-mute.wav", new Blob([wav], { type: "audio/wav" }));
    if (id === "film-solo" && origin === "film" && master && media)
      s.modal("solo", { movie: media, pcm: master, hz: rate });
    if (id === "film-info")
      s.modal("cut-info", { word: words.map((n, i) => (mask & (1 << i) ? null : n)), hard: true, origin });
    if (id === "film-vote") finale();
    if (id === "film-twins" && original && count(mask) === 3)
      s.modal("paradox", { keep: positions.find((i) => !(mask & (1 << i))) });
    if (id === "film-reset") {
      mask = 0;
      stop();
      sync();
      pads[0].focus({ preventScroll: true });
    }
    if (id === "film-third" && count(mask) === 2) turn(positions.find((i) => !(mask & (1 << i))));
  }
  return {
    action,
    suspend: stop,
    escape: room.escape,
    key(e) {
      if (ballot.key(e) || room.key(e)) return;
      if (!e.target.closest("video,button,input,textarea") && e.key === " ") {
        e.preventDefault();
        listen();
      } else if (!e.target.closest("video") && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        turn(+e.key - 1);
      }
    },
    snapshot: () => ({ mask, final: selected }),
    soundChanged(on) {
      video.muted = !on;
      if (!on) end();
    },
    destroy() {
      closed = true;
      version++;
      ballot.close();
      controller.abort();
      reader.close();
      stop();
      room.close();
      takes = null;
      video.onplay = video.ontimeupdate = video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      objects.forEach((url) => URL.revokeObjectURL(url));
      document.removeEventListener("visibilitychange", hide);
    },
  };
}
